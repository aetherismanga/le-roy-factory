const PRIVATE_ENDPOINT = 'https://us-central1-le-roy-factory.cloudfunctions.net/crmFilesPrivate';
const PROTOCOL = 2;
const MAX_BYTES = 20 * 1024 * 1024;
const SCOPES = new Set(['client-documents', 'usine-documents']);
const PARENT = /^[a-zA-Z0-9_-]{1,120}$/;
const PRIVATE_NAME = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const LEGACY_NAME = /^\d{10,16}-[a-f0-9]{6}-[a-zA-Z0-9._-]{1,113}$/;
const SAFE_PREVIEW = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);

export function crmDocumentReference(record, scope, parentId) {
  if (!SCOPES.has(scope) || typeof parentId !== 'string' || !PARENT.test(parentId)) return null;
  const path = record?.path;
  if (typeof path !== 'string' || path.length > 300) return null;
  const bits = path.split('/');
  if (bits.length === 4 && bits[0] === 'crm-private-v2' && bits[1] === scope && bits[2] === parentId
      && PRIVATE_NAME.test(bits[3])) return { scope, parentId, path, isPrivate: true };
  if (bits.length === 3 && bits[0] === scope && bits[1] === parentId && LEGACY_NAME.test(bits[2])
      && record.documentProtocol == null) return { scope, parentId, path, isPrivate: false };
  return null;
}

export function crmLegacyDocumentUrl(record) {
  // Managed references, including malformed ones, must not fall back to their
  // old bearer links. Preserve historical external references only.
  if (record?.documentProtocol != null || /^(?:(?:crm-private-v2\/)?(?:client-documents|usine-documents))(?:\/|$)/.test(String(record?.path || ''))) return '';
  try {
    const url = new URL(String(record?.url || ''));
    // Existing records sometimes keep only the old Firebase URL. Do not follow
    // old tokens from our two protected namespaces without a reference.
    if (url.hostname === 'firebasestorage.googleapis.com' && /(?:\/o\/|%2Fo%2F)(?:crm-private-v2|client-documents|usine-documents)(?:%2F|\/)/i.test(url.pathname)) return '';
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

export function crmResolvedDocument(record, scope, parentId) {
  const direct = crmDocumentReference(record, scope, parentId);
  if (direct) return direct;
  // Recover a scoped path from historical Firebase URLs with no path field.
  // Never send the token to the private endpoint or use it as navigation.
  if (record?.path || record?.documentProtocol != null) return null;
  try {
    const url = new URL(String(record?.url || ''));
    const stem = '/v0/b/le-roy-factory.firebasestorage.app/o/';
    if (url.protocol !== 'https:' || url.hostname !== 'firebasestorage.googleapis.com' || !url.pathname.startsWith(stem)) return null;
    return crmDocumentReference({ path: decodeURIComponent(url.pathname.slice(stem.length)) }, scope, parentId);
  } catch { return null; }
}

function toBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(new Error('Impossible de lire le fichier.'));
    reader.readAsDataURL(file);
  });
}
async function request(auth, body, options = {}) {
  const user = auth.currentUser;
  if (!user) throw new Error('Reconnectez-vous au CRM.');
  const token = await user.getIdToken();
  if (auth.currentUser !== user) throw new Error('Session CRM modifiée. Reconnectez-vous.');
  return (options.fetch || fetch)(PRIVATE_ENDPOINT, {
    method: 'POST', cache: 'no-store', credentials: 'omit', redirect: 'error',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ protocol: PROTOCOL, ...body }), signal: options.signal
  });
}
export async function uploadCrmDocument(auth, scope, parentId, file, options = {}) {
  if (!SCOPES.has(scope) || typeof parentId !== 'string' || !PARENT.test(parentId)) throw new Error('Dossier invalide.');
  if (!file?.size || file.size > MAX_BYTES) throw new Error('Le fichier doit faire entre 1 octet et 20 Mo.');
  const response = await request(auth, {
    action: 'upload', scope, parentId, fileName: options.fileName || file.name,
    contentType: file.type || 'application/octet-stream',
    base64: await (options.encode || toBase64)(file)
  }, options);
  const payload = await response.json().catch(() => ({}));
  const result = payload.file;
  if (!response.ok || !payload.success || result?.documentProtocol !== PROTOCOL
      || !crmDocumentReference(result, scope, parentId)?.isPrivate || 'url' in result) {
    throw new Error(payload.error || 'Stockage sécurisé indisponible. Aucun ancien mode de dépôt n’est utilisé.');
  }
  return {
    documentProtocol: PROTOCOL, path: result.path, name: result.name,
    type: result.type, size: result.size, uploadedAt: result.uploadedAt
  };
}

export async function getCrmDocumentBlob(auth, scope, parentId, record, options = {}) {
  const ref = crmResolvedDocument(record, scope, parentId);
  if (!ref) throw new Error('Référence de document invalide.');
  const response = await request(auth, { action: 'download', scope, parentId, path: ref.path }, options);
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || 'Document sécurisé indisponible.');
  }
  const blob = await response.blob();
  if (!blob.size || blob.size > MAX_BYTES) throw new Error('Taille de document non valide.');
  return blob;
}

export async function downloadCrmDocument(auth, scope, parentId, record) {
  const blob = await getCrmDocumentBlob(auth, scope, parentId, record);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = record.name || record.nom || 'Document';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function getCrmDocumentPreview(auth, scope, parentId, record, options = {}) {
  const blob = await getCrmDocumentBlob(auth, scope, parentId, record, options);
  if (!SAFE_PREVIEW.has(blob.type)) throw new Error('Format d’image non pris en charge.');
  return URL.createObjectURL(blob);
}
