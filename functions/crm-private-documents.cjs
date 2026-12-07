'use strict';

const { randomUUID } = require('node:crypto');
const PRIVATE_SCOPES = new Set(['client-documents', 'usine-documents']);
const PROTOCOL = 2;
const MAX_BYTES = 20 * 1024 * 1024;
const SAFE_PARENT = /^[a-zA-Z0-9_-]{1,120}$/;
const SAFE_PRIVATE_NAME = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const SAFE_LEGACY_NAME = /^\d{10,16}-[a-f0-9]{6}-[a-zA-Z0-9._-]{1,113}$/;
const SAFE_MEDIA_TYPE = /^[a-z0-9!#$&^_.+-]{1,64}\/[a-z0-9!#$&^_.+-]{1,112}$/i;

function documentRef(scope, parentId, path) {
  if (!PRIVATE_SCOPES.has(scope) || typeof parentId !== 'string' || !SAFE_PARENT.test(parentId)
      || typeof path !== 'string' || path.length > 300) return null;
  const segments = path.split('/');
  if (segments.length === 4 && segments[0] === 'crm-private-v2' && segments[1] === scope
      && segments[2] === parentId && SAFE_PRIVATE_NAME.test(segments[3])) return { path, legacy: false };
  if (segments.length === 3 && segments[0] === scope && segments[1] === parentId
      && SAFE_LEGACY_NAME.test(segments[2])) return { path, legacy: true };
  return null;
}
function nameForDownload(value) {
  return String(value || 'Document').toWellFormed().replace(/[\x00-\x1f\x7f/\\]/g, '_').slice(0, 180).toWellFormed() || 'Document';
}
function contentType(value) {
  const type = String(value || '');
  return SAFE_MEDIA_TYPE.test(type) ? type.toLowerCase() : 'application/octet-stream';
}
function disposition(value) {
  const name = nameForDownload(value);
  return 'attachment; filename="' + name.replace(/[^a-zA-Z0-9._ -]/g, '_') + '"; filename*=UTF-8\'\''
    + encodeURIComponent(name).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}
function fail(res, status, error) {
  return res.status(status).json({ success: false, error });
}

function makePrivateDocumentHandler({ applyCors, requireAgent, bucket, makeId = randomUUID }) {
  return async (req, res) => {
    res.set('Cache-Control', 'private, no-store, max-age=0, no-transform');
    if (applyCors(req, res)) return;
    res.set('Cache-Control', 'private, no-store, max-age=0, no-transform');
    res.set('X-Content-Type-Options', 'nosniff');
    if (req.method !== 'POST') return fail(res, 405, 'Méthode non autorisée.');
    const agent = await requireAgent(req, res);
    if (!agent) return;
    const { protocol, action, scope, parentId, path, fileName, base64 } = req.body || {};
    if (protocol !== PROTOCOL) return fail(res, 409, 'Actualisez le CRM pour utiliser le stockage sécurisé.');
    if (!PRIVATE_SCOPES.has(scope) || typeof parentId !== 'string' || !SAFE_PARENT.test(parentId)) {
      return fail(res, 400, 'Dossier de destination invalide.');
    }

    try {
      if (action === 'upload') {
        if (typeof base64 !== 'string' || !base64.length) return fail(res, 400, 'Fichier vide.');
        if (base64.length > 4 * Math.ceil(MAX_BYTES / 3)) return fail(res, 413, '20 Mo maximum par fichier.');
        const bytes = Buffer.from(base64, 'base64');
        if (bytes.length > MAX_BYTES) return fail(res, 413, '20 Mo maximum par fichier.');
        if (!bytes.length || bytes.toString('base64') !== base64) return fail(res, 400, 'Fichier illisible.');
        const name = nameForDownload(fileName);
        const type = contentType(req.body.contentType);
        const path = `crm-private-v2/${scope}/${parentId}/${makeId()}`;
        // No download token, public ACL, or signed URL. Only the authenticated
        // server delivery below serves these bytes.
        await bucket().file(path).save(bytes, {
          resumable: false, validation: 'md5',
          preconditionOpts: { ifGenerationMatch: 0 },
          metadata: {
            contentType: type,
            contentDisposition: disposition(name),
            cacheControl: 'private, no-store, max-age=0, no-transform',
            metadata: { crmPrivateProtocol: String(PROTOCOL), crmScope: scope, crmParentId: parentId, crmName: name, uploadedBy: agent.email }
          }
        });
        return res.status(200).json({ success: true, file: {
          documentProtocol: PROTOCOL, name, type, path, size: bytes.length,
          uploadedAt: new Date().toISOString(), uploadedBy: agent.email
        }});
      }
      if (action === 'download') {
        const ref = documentRef(scope, parentId, path);
        if (!ref) return fail(res, 400, 'Référence de document invalide.');
        const storage = bucket();
        const [meta] = await storage.file(ref.path).getMetadata();
        const custom = meta.metadata || {};
        if (!ref.legacy && (custom.crmPrivateProtocol !== String(PROTOCOL) || custom.crmScope !== scope || custom.crmParentId !== parentId
            || custom.firebaseStorageDownloadTokens || custom.firebaseStorageDownloadToken)) {
          return fail(res, 404, 'Document indisponible.');
        }
        const size = Number(meta.size);
        if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_BYTES || !/^\d+$/.test(String(meta.generation || ''))) {
          return fail(res, 404, 'Document indisponible.');
        }
        // Pin bytes to the generation whose metadata and bounds were checked.
        const [bytes] = await storage.file(ref.path, { generation: String(meta.generation) }).download();
        if (bytes.length !== size) return fail(res, 404, 'Document indisponible.');
        res.set('Content-Type', contentType(meta.contentType));
        res.set('Content-Disposition', disposition(ref.legacy ? ref.path.split('/').pop().split('-').slice(2).join('-') : custom.crmName));
        res.set('Content-Security-Policy', "default-src 'none'; sandbox");
        return res.status(200).end(bytes);
      }
      return fail(res, 400, 'Action inconnue.');
    } catch (error) {
      if (Number(error?.code) === 404) return fail(res, 404, 'Document indisponible.');
      // Do not log filenames, references, or legacy URL tokens.
      console.error('crmFilesPrivate storage error:', Number(error?.code) || 'unknown');
      return fail(res, 500, 'Impossible de traiter le document.');
    }
  };
}
module.exports = { PRIVATE_SCOPES, documentRef, makePrivateDocumentHandler };
