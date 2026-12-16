'use strict';

const {eligibleProClient, depFromCp} = require('./pro-client-access.cjs');
const CODE = /^LRF-\d{5}$/;
const FIELDS = ['codeClient','societe','ville','city','commune','departement','codePostal','code_postal','partenaires','type','proAccessDisabled','archived','archive','isArchived','archivedAt','deletedAt','inactive','active','actif','status','statut','categorieActivite','sousCategorie'];
const LIMIT = 1500;
const cache = new WeakMap();
const norm = v => String(v ?? '').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/œ/g,'oe').replace(/[^a-z0-9]+/g,' ').trim();
const codeFor = v => String(v ?? '').trim().toUpperCase();
const error = (status,message) => Object.assign(new Error(message), {status});
const hasAccess = c => Array.isArray(c?.partenaires) && c.partenaires.some(p => ['bilt','biltbuildingsolutions'].includes(norm(p).replace(/ /g,'')));
function active(doc) {
  if (!doc?.exists) return null;
  const d = doc.data();
  if (!d || !CODE.test(codeFor(d.codeClient)) || [d.archived,d.archive,d.isArchived,d.inactive].includes(true)
      || d.archivedAt || d.deletedAt || d.active === false || d.actif === false
      || [d.status,d.statut].some(x => /^(?:archivee?s?|archived|supprimee?s?|deleted|inactifs?|inactives?)$/.test(norm(x)))) return null;
  const departement = String(d.departement || depFromCp(d.codePostal || d.code_postal)).trim().toUpperCase();
  return eligibleProClient({...d, id: doc.id}, departement);
}
const stub = c => ({code:c.codeClient, company:String(c.societe || 'Magasin').slice(0,140), city:String(c.ville || c.city || c.commune || '').slice(0,80)});
async function findTarget(db, rawCode) {
  const code = codeFor(rawCode);
  if (!CODE.test(code)) throw error(400,'Saisissez un code client LRF valide.');
  const result = await db.collection('clients').where('codeClient','==',code).limit(2).get();
  if (result.docs.length > 1) throw error(409,'Ce code LRF correspond à plusieurs dossiers. Vérifiez le CRM.');
  const client = active(result.docs[0]);
  if (!client || !hasAccess(client)) throw error(404,'Aucun compte actif autorisé BILT ne correspond à ce code.');
  return client;
}
async function scan(db) {
  const old = cache.get(db);
  if (old?.until > Date.now()) return old.value;
  const value = (async ()=>{
    const {docs} = await db.collection('clients').select(...FIELDS).limit(LIMIT+1).get();
    if (docs.length > LIMIT) throw error(409,'Affinez la recherche avec le code client LRF.');
    const counts = new Map(), rows = [];
    for (const doc of docs) {
      const code = codeFor(doc.data()?.codeClient);
      if (CODE.test(code)) counts.set(code,(counts.get(code)||0)+1);
      const c = active(doc);
      if (c && hasAccess(c)) rows.push(stub(c));
    }
    return rows.filter(x=>counts.get(codeFor(x.code))===1);
  })();
  const entry = {until:Date.now()+30000,value}; cache.set(db,entry);
  try { return await value; } catch(e) { if(cache.get(db)===entry)cache.delete(db); throw e; }
}
async function lookupTargets(db, query) {
  if (typeof query !== 'string' || query.length > 100 || norm(query).replace(/ /g,'').length < 3)
    throw error(400,'Saisissez au moins trois caractères ou le code LRF.');
  if (CODE.test(codeFor(query))) return [stub(await findTarget(db,query))];
  const words = norm(query).split(' ');
  return (await scan(db)).filter(c=>words.every(w=>norm(c.company+' '+c.city).includes(w)))
    .sort((a,b)=>a.company.localeCompare(b.company,'fr')||a.city.localeCompare(b.city,'fr')||a.code.localeCompare(b.code)).slice(0,12);
}
const profiles = Object.freeze({
  net:{percent:0,source:'none'},
  groupe:{percent:5,source:'segment_group'},
  negoce:{percent:10,source:'segment_negoce'}
});
function previewProfile(key) {
  if (!Object.hasOwn(profiles,key)) throw error(400,'Profil de remise inconnu.');
  return profiles[key];
}
function checkConfirmation(p, client, cents) {
  if (p.confirmOrder !== true || typeof p.requestId !== 'string' || !/^[a-f0-9-]{36}$/.test(p.requestId)
      || typeof p.expectedClientId !== 'string' || p.expectedClientId !== client.id)
    throw error(400,'Vérifiez le compte client puis confirmez la commande.');
  if (!Number.isSafeInteger(p.expectedTotalCents) || p.expectedTotalCents !== cents)
    throw error(409,'Le tarif a changé. Rechargez la fiche du client et vérifiez le panier avant de confirmer.');
}
module.exports = {findTarget,lookupTargets,previewProfile,checkConfirmation};
