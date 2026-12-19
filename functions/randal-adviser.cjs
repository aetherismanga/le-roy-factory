'use strict';

const {verifiedAgentClaims} = require('./agent-policy.cjs');
const {eligibleProClient, depFromCp} = require('./pro-client-access.cjs');
const {failure, text, keyFor} = require('./configurator-projects-core');

const CODE = /^LRF-\d{5}$/;
const ADVISER_PROJECT_ACTIONS = new Set(['list', 'list-shared', 'get', 'save']);

function adviserIdentity(agent) {
  if (!agent?.uid || agent.token?.uid !== agent.uid || !verifiedAgentClaims(agent.token)
      || String(agent.token.email).trim().toLowerCase() !== agent.email) return null;
  return {uid: agent.uid, email: agent.email};
}

function hasRandal(c) {
  return Array.isArray(c?.partenaires) && c.partenaires.some(p =>
    ['randal', 'randalpro'].includes(String(p).toLowerCase().replace(/[^a-z]/g, '')));
}

const DIRECTORY_LIMIT = 1000;
const RESULT_LIMIT = 8;
const CACHE_MS = 30000;
const LOOKUP_FIELDS = ['codeClient', 'societe', 'ville', 'city', 'commune', 'departement', 'codePostal', 'code_postal',
  'partenaires', 'proAccessDisabled', 'archived', 'archive', 'isArchived', 'archivedAt', 'deletedAt', 'inactive', 'active',
  'actif', 'status', 'statut'];
const directoryCache = new WeakMap();

function normalized(value) {
  return String(value || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

function activeTarget(doc) {
  if (!doc?.exists || !doc.id) return null;
  const data = doc.data();
  if (!data || [data.archived, data.archive, data.isArchived, data.inactive].includes(true)
      || data.deletedAt || data.archivedAt || data.active === false || data.actif === false
      || /^(?:archivee?s?|archived|supprimee?s?|deleted|inactifs?|inactives?)$/.test(normalized(data.status))
      || /^(?:archivee?s?|archived|supprimee?s?|deleted|inactifs?|inactives?)$/.test(normalized(data.statut))) return null;
  const department = String(data.departement || depFromCp(data.codePostal || data.code_postal)).trim().toUpperCase();
  return eligibleProClient({...data, id: doc.id}, department);
}

function rejectedTarget() {
  return failure('Aucun client actif ne correspond à cette recherche.', 404);
}

function noEntitlement() {
  return failure('Ce client ne dispose pas de l’accès RANDAL.', 403);
}

function checkedQuery(raw) {
  if (typeof raw !== 'string' || raw.length > 120 || /[\x00-\x1f\x7f]/.test(raw)) throw failure('Saisissez un code LRF ou un nom.', 400);
  const query = raw.trim();
  if (normalized(query).replace(/ /g, '').length < 3) throw failure('Saisissez au moins trois caractères ou un code LRF.', 400);
  return query;
}

async function findCode(db, code) {
  const matches = await db.collection('clients').where('codeClient', '==', code).select(...LOOKUP_FIELDS).limit(2).get();
  if (matches.docs.length > 1) throw failure('Ce code LRF correspond à plusieurs dossiers. Vérifiez le code dans le CRM.', 409);
  const client = activeTarget(matches.docs[0]);
  if (!client) throw rejectedTarget();
  return {...client, lookupDepartment: knownDepartmentFromDocument(matches.docs[0], client)};
}

// An adviser target is always re-resolved by exact code. The name directory
// below is for discovery alone; no project ownership derives from its cache.
async function findTarget(db, raw) {
  const code = checkedQuery(raw).toUpperCase();
  if (!CODE.test(code)) throw failure('Saisissez un code client LRF valide.', 400);
  const client = await findCode(db, code);
  if (!hasRandal(client)) throw noEntitlement();
  return client;
}

function safeMatch(client) {
  return {code: client.codeClient, store: text(client.societe) || 'Magasin',
    city: text(client.ville || client.city || client.commune, 80), randalAllowed: hasRandal(client)};
}

async function scanDirectory(db) {
  const now = Date.now(), prior = directoryCache.get(db);
  if (prior?.until > now) return prior.promise;
  const promise = (async () => {
    const {docs} = await db.collection('clients').select(...LOOKUP_FIELDS).limit(DIRECTORY_LIMIT + 1).get();
    if (docs.length > DIRECTORY_LIMIT) {
      // Do not interpret absence in a partial directory as absence in the CRM.
      return null;
    }
    const codeCounts = new Map(), rows = [];
    for (const doc of docs) {
      const code = text(doc.data()?.codeClient, 20).toUpperCase();
      if (CODE.test(code)) codeCounts.set(code, (codeCounts.get(code) || 0) + 1);
      const active = activeTarget(doc);
      if (active) rows.push({...safeMatch(active), department: knownDepartmentFromDocument(doc, active)});
    }
    return {rows, codeCounts};
  })();
  const entry = {until: now + CACHE_MS, promise};
  directoryCache.set(db, entry);
  try { return await promise; }
  catch (error) { if (directoryCache.get(db) === entry) directoryCache.delete(db); throw error; }
}

const DEPARTMENT = /^(?:0[1-9]|[1-8][0-9]|9[0-5]|2[AB]|97[1-8]|98[4-9])$/;
function knownDepartmentFromDocument(doc, client) {
  const data = doc.data();
  const explicit = String(data.departement || '').trim().toUpperCase();
  if (!explicit && String(data.codePostal || data.code_postal || '').replace(/\s/g,'').startsWith('20')) return '';
  return knownDepartment(client);
}
function knownDepartment(client) {
  const d = String(client.departement || '').trim().toUpperCase();
  // CRM's 20 is not an authoritative split between Corse-du-Sud and Haute-Corse.
  return DEPARTMENT.test(d) && d !== '20' ? d : '';
}
async function lookupFilteredTargets(db, raw, options) {
  if (typeof raw !== 'string' || raw.length > 120 || /[\x00-\x1f\x7f]/.test(raw)) throw failure('Recherche client invalide.', 400);
  const scope = options.department ?? '';
  if (typeof scope !== 'string' || scope.length > 3) throw failure('Code département invalide.', 400);
  const department = scope.trim().toUpperCase();
  if (department && (!DEPARTMENT.test(department) || department === '20')) throw failure('Code département invalide. Saisissez par exemple 34, 2A ou 974.', 400);
  const offset = options.offset ?? 0;
  if (!Number.isInteger(offset) || offset < 0 || offset > DIRECTORY_LIMIT || offset % RESULT_LIMIT !== 0) throw failure('Page clients invalide.', 400);
  const query = raw.trim(), code = query.toUpperCase(), norm = normalized(query);
  if (!department && norm.replace(/ /g, '').length < 3) throw failure('Saisissez au moins trois caractères ou choisissez un département.', 400);
  const result = (matches, total) => ({filterVersion: 1, clients: matches, total, nextOffset: offset + RESULT_LIMIT < total ? offset + RESULT_LIMIT : null});
  if (CODE.test(code)) {
    const client = await findCode(db, code);
    const dep = client.lookupDepartment;
    const matches = hasRandal(client) && (!department || department === dep) ? [{...safeMatch(client), department:dep}] : [];
    return result(offset ? [] : matches, matches.length);
  }
  const directory = await scanDirectory(db);
  if (!directory) throw failure('Le répertoire dépasse la limite de recherche. Utilisez le code client LRF.', 409);
  const words = norm.split(' ').filter(Boolean);
  const matching = directory.rows.filter(row => row.randalAllowed && directory.codeCounts.get(row.code) === 1 &&
    (!department || row.department === department) &&
    words.every(word => [normalized(row.store), normalized(row.city), normalized(row.code)].some(value => value.includes(word))))
    .sort((a,b) => a.store.localeCompare(b.store,'fr') || a.city.localeCompare(b.city,'fr') || a.code.localeCompare(b.code));
  return result(matching.slice(offset,offset+RESULT_LIMIT), matching.length);
}

async function lookupTargets(db, raw, options) {
  if (options?.filterVersion === 1) return lookupFilteredTargets(db, raw, options);
  const query = checkedQuery(raw), code = query.toUpperCase();
  if (CODE.test(code)) return {client: safeMatch(await findCode(db, code))};
  const directory = await scanDirectory(db);
  if (!directory) throw failure('Le répertoire dépasse la limite de recherche par nom. Utilisez le code client LRF.', 409);
  const norm = normalized(query);
  const compact = norm.replace(/ /g, '');
  const matching = directory.rows.map(row => {
    const name = normalized(row.store);
    const joined = name.replace(/ /g, '');
    const city = normalized(row.city);
    const words = (name + ' ' + city).split(' ');
    const score = joined === compact ? 3 : joined.includes(compact) ? 2 :
      norm.split(' ').every(word => words.some(field => field.startsWith(word))) ? 1 : 0;
    return {row, score};
  }).filter(x => x.score).sort((a,b) => b.score - a.score
    || a.row.store.localeCompare(b.row.store, 'fr') || a.row.city.localeCompare(b.row.city, 'fr')
    || a.row.code.localeCompare(b.row.code));
  if (!matching.length) throw rejectedTarget();
  const unique = matching.filter(({row}) => directory.codeCounts.get(row.code) === 1);
  if (!unique.length) throw failure('Les dossiers trouvés ont un code LRF ambigu. Vérifiez le code dans le CRM.', 409);
  // Never authorize from cached discovery, and never list more than the response cap.
  const clients = unique.slice(0, RESULT_LIMIT).map(({row:{department, ...row}}) => row);
  if (clients.length === 1) return {client: clients[0]};
  return {clients, ...(unique.length > RESULT_LIMIT ? {more: true} : {})};
}

function scopeFor(body, actor) {
  const hasScope = Object.hasOwn(body, 'adviserClientCode');
  const control = body.action === 'adviser-access' || body.action === 'adviser-lookup';
  if (!hasScope && !control) return 'direct';
  if (!actor) throw failure('Connexion agent LRF vérifiée requise.', 403);
  if (control) {
    if (hasScope) throw failure('Sélection conseiller invalide.', 400);
    return body.action;
  }
  if (!ADVISER_PROJECT_ACTIONS.has(body.action)) throw failure('Le mode conseiller ne peut ni supprimer, ni envoyer, ni commander pour le client.', 403);
  return 'adviser-project';
}

function accountForTarget(c, actor) {
  return {owner: 'client:' + c.id, store: text(c.societe) || 'Magasin', code: c.codeClient,
    adviser: actor, targetClientId: c.id};
}

async function verifyWriteScope(db, tx, account) {
  if (!account.adviser) return;
  const current = activeTarget(await tx.get(db.collection('clients').doc(account.targetClientId)));
  if (!current || account.owner !== 'client:' + current.id || current.codeClient !== account.code) throw rejectedTarget();
  if (!hasRandal(current)) throw noEntitlement();
}

function auditSave(db, tx, account, variant, record, previousRevision) {
  if (!account.adviser) return;
  const ref = db.collection('configurator_project_adviser_audit').doc(keyFor(account.owner, variant, record.id + ':' + record.revision));
  tx.create(ref, {
    action: 'adviser-save', actorUid: account.adviser.uid, actorEmail: account.adviser.email,
    clientId: account.targetClientId, clientCode: account.code, variant, projectId: record.id,
    projectNumber: record.number, previousRevision, revision: record.revision, at: record.updatedAt,
  });
}

async function findHistoryTarget(db, raw) {
  const code = checkedQuery(raw).toUpperCase();
  if (!CODE.test(code)) throw failure('Sélectionnez un client LRF.', 400);
  return findCode(db, code);
}
module.exports = {findHistoryTarget,adviserIdentity, hasRandal, findTarget, lookupTargets, scopeFor, accountForTarget, verifyWriteScope, auditSave};
