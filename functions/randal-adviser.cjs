'use strict';

const {verifiedAgentClaims} = require('./agent-policy.cjs');
const {eligibleProClient, depFromCp} = require('./pro-client-access.cjs');
const {failure, text, keyFor} = require('./configurator-projects-core');

const CODE = /^LRF-\d{5}$/;
const ADVISER_PROJECT_ACTIONS = new Set(['list', 'save']);

function adviserIdentity(agent) {
  if (!agent?.uid || agent.token?.uid !== agent.uid || !verifiedAgentClaims(agent.token)
      || String(agent.token.email).trim().toLowerCase() !== agent.email) return null;
  return {uid: agent.uid, email: agent.email};
}

function hasRandal(c) {
  return Array.isArray(c?.partenaires) && c.partenaires.some(p =>
    ['randal', 'randalpro'].includes(String(p).toLowerCase().replace(/[^a-z]/g, '')));
}

function checkedTarget(doc) {
  if (!doc?.exists) return null;
  const data = doc.data();
  if (!data || !doc.id) return null;
  const department = String(data.departement || depFromCp(data.codePostal || data.code_postal)).trim().toUpperCase();
  const client = eligibleProClient({...data, id: doc.id}, department);
  return hasRandal(client) ? client : null;
}

function rejectedTarget() {
  return failure('Aucun client RANDAL actif ne correspond exactement à cette recherche.', 404);
}

async function findTarget(db, raw, {codeOnly = false} = {}) {
  if (typeof raw !== 'string' || raw.length > 120 || /[\x00-\x1f\x7f]/.test(raw)) throw failure('Saisissez un code LRF ou un nom exact.', 400);
  const query = raw.trim();
  const code = query.toUpperCase();
  const byCode = CODE.test(code);
  if (!query || query.length < 3 || (codeOnly && !byCode)) throw failure('Saisissez un code LRF valide ou un nom exact.', 400);
  const clients = db.collection('clients');
  const matches = await clients.where(byCode ? 'codeClient' : 'societe', '==', byCode ? code : query).limit(2).get();
  if (matches.docs.length > 1) throw failure('Plusieurs comptes correspondent. Utilisez le code client LRF.', 409);
  const selected = checkedTarget(matches.docs[0]);
  if (!selected) throw rejectedTarget();
  if (byCode) return selected;
  // A code must also be unique: the next request will use only this code.
  const verified = await findTarget(db, selected.codeClient, {codeOnly: true});
  if (verified.id !== selected.id) throw rejectedTarget();
  return verified;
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
  const current = checkedTarget(await tx.get(db.collection('clients').doc(account.targetClientId)));
  if (!current || account.owner !== 'client:' + current.id || current.codeClient !== account.code) throw rejectedTarget();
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

module.exports = {adviserIdentity, hasRandal, findTarget, scopeFor, accountForTarget, verifyWriteScope, auditSave};
