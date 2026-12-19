'use strict';
const crypto = require('node:crypto');
const VERSION = '20261219-randal-project-previews';
const RANDAL_VARIANTS = Object.freeze({
  'studio-one': {title: 'Studio One', filename: 'Studio-One'},
  'randal-general': {title: 'Catalogue Général', filename: 'Catalogue-General'},
});
const text = (value, max = 160) => String(value || '').trim().slice(0, max);
function failure(message, status = 400) { return Object.assign(new Error(message), {status}); }
function checkedOrderComment(value) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw failure('Le commentaire de commande est invalide.', 422);
  return value.replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '').trim().slice(0, 1000).trimEnd();
}
function checkedData(raw, kind) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw failure('Composition manquante.');
  const encoded = JSON.stringify(raw);
  if (Buffer.byteLength(encoded) > 650000 || /"(?:sessionToken|accessToken|password|idToken)"\s*:/.test(encoded)) throw failure('Fichier de projet non autorisé ou trop volumineux.');
  const data = JSON.parse(encoded);
  if (kind === 'house') {
    if (data.schema !== 2 || !data.layout || !data.rooms || !data.exterior) throw failure('Plan de maison incompatible.');
  } else if (![1, 2].includes(data.version) || !Array.isArray(data.room?.points) || data.room.points.length < 3 || data.room.points.length > 12 || !Array.isArray(data.items) || data.items.length > 32) throw failure('Plan de salle de bains incompatible.');
  return data;
}
function thumbnail(value) { if (value === undefined || value === null || value === '') return null; if (typeof value !== 'string' || value.length > 120000 || !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) throw failure('Aperçu du projet invalide.'); return value; }
function checkedInput(raw) {
  if (!raw || !/^project-[a-zA-Z0-9-]{6,80}$/.test(raw.id || '')) throw failure('Identifiant de projet invalide.');
  const kind = raw.kind === 'house' ? 'house' : 'bathroom';
  const customer = {name: text(raw.customer?.name), email: text(raw.customer?.email, 254), telephone: text(raw.customer?.telephone, 40), site: text(raw.customer?.site, 200)};
  if (customer.email && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(customer.email)) throw failure('Adresse du client invalide.');
  const projectDetails = kind === 'bathroom' ? checkedProjectDetails(raw.projectDetails) : undefined;
  return {...(projectDetails === undefined ? {} : {projectDetails}), id: raw.id, title: text(raw.title, 120) || 'Mon projet RANDAL', kind, customer, thumbnail: thumbnail(raw.thumbnail), data: checkedData(raw.data, kind), revision: Number.isInteger(raw.revision) ? raw.revision : 0};
}
function assertEditable(record) {
  if (record && record.status !== 'draft') throw failure(record.status === 'validated' ? 'Projet validé : dupliquez-le pour créer une nouvelle composition.' : 'Envoi de commande en cours. Le projet est protégé.', 409);
}
function assertRevision(old, revision) {
  if (old && old.revision !== revision) throw failure('Ce projet a changé sur un autre poste. Ouvrez sa dernière version ou dupliquez votre travail.', 409);
}
function keyFor(owner, variant, id) { return crypto.createHash('sha256').update(owner + ':' + variant + ':' + id).digest('hex'); }
function publicRecord(record) { const {owner, sendOperation, sendStartedAt, ...safe} = record; return safe; }

const DETAIL_LIMITS = Object.freeze({firstName: 100, lastName: 120, company: 160, address: 240, postcode: 20, city: 100, telephone: 40, email: 254});
function checkedDetailText(value, max) {
  if (typeof value !== 'string' || value.length > max || /[\x00-\x1f\x7f]/.test(value)) throw failure('Coordonnées de projet invalides ou trop longues.', 422);
  return value.trim();
}
function checkedProjectDetails(value) {
  if (value === undefined || value === null) return value;
  if (typeof value !== 'object' || Array.isArray(value)) throw failure('Informations de projet invalides.', 422);
  const out = {};
  if (Object.hasOwn(value, 'followedBy')) out.followedBy = checkedDetailText(value.followedBy, 120);
  if (Object.hasOwn(value, 'referenceAsTitle')) {
    if (typeof value.referenceAsTitle !== 'boolean') throw failure('Option de nom du projet invalide.', 422);
    out.referenceAsTitle = value.referenceAsTitle;
  }
  if (Object.hasOwn(value, 'finalCustomer')) {
    const customer = value.finalCustomer;
    if (customer === null) out.finalCustomer = null;
    else {
      if (!customer || typeof customer !== 'object' || Array.isArray(customer)) throw failure('Coordonnées du client final invalides.', 422);
      out.finalCustomer = {};
      for (const [field, max] of Object.entries(DETAIL_LIMITS)) if (Object.hasOwn(customer, field)) out.finalCustomer[field] = checkedDetailText(customer[field], max);
      if (out.finalCustomer.email && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(out.finalCustomer.email)) throw failure('Adresse e-mail du client final invalide.', 422);
      if (Object.keys(customer).length && !Object.keys(out.finalCustomer).length) delete out.finalCustomer;
    }
  }
  if (Object.keys(value).length && !Object.keys(out).length) return undefined;
  return out;
}
function mergeProjectDetails(old, patch) {
  if (patch === null || patch && !Object.keys(patch).length) return null;
  const next = {...(old || {}), ...(patch || {})};
  if (patch && Object.hasOwn(patch, 'finalCustomer')) {
    const value = patch.finalCustomer;
    if (!value || !Object.keys(value).length) delete next.finalCustomer;
    else {
      const customer = {...(old?.finalCustomer || {}), ...value};
      for (const key of Object.keys(customer)) if (!customer[key]) delete customer[key];
      if (Object.keys(customer).length) next.finalCustomer = customer;
      else delete next.finalCustomer;
    }
  }
  if (!next.followedBy) delete next.followedBy;
  return Object.keys(next).length ? next : null;
}
function sharedProjectSummary(record, {previews = false} = {}) {
  const {finalCustomer, followedBy} = record.projectDetails || {};
  const name = finalCustomer && [text(finalCustomer.firstName, 100), text(finalCustomer.lastName, 120)].filter(Boolean).join(' ');
  return {
    id: record.id, variant: record.variant, kind: record.kind || 'bathroom', number: record.number || '',
    title: record.title || '', status: record.status || 'draft', revision: record.revision || 0,
    updatedAt: record.updatedAt || record.date || '', siteReference: text(record.customer?.site, 200),
    followedBy: text(followedBy, 120), finalCustomerName: name || text(finalCustomer?.company, 160),
    ...(previews ? sharedProjectPreview(record) : {}),
  };
}
function sharedProjectPreview(record) {
  if ((record.kind || 'bathroom') !== 'bathroom') return {};
  try {
    const saved = thumbnail(record.thumbnail);
    if (saved && /^data:image\/png;base64,iVBORw0KGgo|^data:image\/jpeg;base64,\/9j\/|^data:image\/webp;base64,UklGR/.test(saved)) return {thumbnail: saved};
  } catch { /* Older records may contain an unsupported or oversized preview. */ }
  const points = record.data?.room?.points;
  if (!Array.isArray(points) || points.length < 3 || points.length > 12 ||
      points.some(p => !Array.isArray(p) || p.length !== 2 || p.some(n => !Number.isFinite(n) || Math.abs(n) > 10000))) return {};
  const twiceArea = points.reduce((sum, [x, y], i) => {const [nx, ny] = points[(i + 1) % points.length]; return sum + x * ny - nx * y;}, 0);
  return Math.abs(twiceArea) > 0 ? {previewRoomOutline: points} : {};
}
const sharedSearchValue = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g,' ').trim();
function sharedProjectMatches(summary, query, filters = {}) {
  if (filters.variant && summary.variant !== filters.variant) return false;
  if (filters.followedBy && !sharedSearchValue(summary.followedBy).includes(filters.followedBy)) return false;
  if (filters.finalCustomer && !sharedSearchValue(summary.finalCustomerName).includes(filters.finalCustomer)) return false;
  if (!query) return true;
  const haystack = sharedSearchValue([summary.title, summary.number, summary.siteReference, summary.followedBy,
    summary.finalCustomerName, RANDAL_VARIANTS[summary.variant]?.title].join(' '));
  return query.split(' ').every(term => haystack.includes(term));
}
function encodeSharedCursor(id) { return Buffer.from('lrf1:'+id).toString('base64url'); }
function checkedSharedList(input) {
  const previews = input.includePreviews === true;
  const requestedLimit = input.limit ?? 30;
  if (!Number.isInteger(requestedLimit) || requestedLimit < 1 || requestedLimit > 50) throw failure('Taille de page invalide.', 422);
  const query = input.query === undefined || input.query === null ? '' : sharedSearchValue(checkedDetailText(input.query, 120));
  const rawFilters = input.filters ?? {};
  if (typeof rawFilters !== 'object' || Array.isArray(rawFilters)) throw failure('Filtres de projets invalides.', 422);
  const filters = {};
  if (rawFilters.variant !== undefined && rawFilters.variant !== null && rawFilters.variant !== '') {
    if (typeof rawFilters.variant !== 'string' || !Object.hasOwn(RANDAL_VARIANTS, rawFilters.variant)) throw failure('Configurateur inconnu.', 422);
    filters.variant = rawFilters.variant;
  }
  for (const field of ['followedBy', 'finalCustomer']) {
    if (rawFilters[field] !== undefined && rawFilters[field] !== null) filters[field] = sharedSearchValue(checkedDetailText(rawFilters[field], 120));
  }
  let after = '';
  if (input.cursor !== undefined && input.cursor !== null) {
    const token=input.cursor;
    if (typeof token !== 'string' || !/^[a-zA-Z0-9_-]{92}$/.test(token)) throw failure('Curseur de projets invalide.', 422);
    const decoded=Buffer.from(token,'base64url').toString('utf8');
    if (!/^lrf1:[a-f0-9]{64}$/.test(decoded) || encodeSharedCursor(decoded.slice(5)) !== token) throw failure('Curseur de projets invalide.', 422);
    after=decoded.slice(5);
  }
  return {limit: previews ? Math.min(requestedLimit, 8) : requestedLimit,query,after,filters,previews};
}
function portableRecord(record) {
  const {projectDetails, ...portable} = publicRecord(record);
  return portable;
}
module.exports = {VERSION, RANDAL_VARIANTS, text, failure, checkedOrderComment, checkedInput, assertEditable, assertRevision, keyFor, publicRecord, mergeProjectDetails, sharedProjectSummary, sharedProjectMatches, encodeSharedCursor, checkedSharedList, portableRecord};
