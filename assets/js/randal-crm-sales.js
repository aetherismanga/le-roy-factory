import {auth, db, verifiedAgentProfile} from './firebase.js';
import {doc, getDocFromServer, collection, getDocsFromServer} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';
import {checkRandalReport} from './randal-releve.mjs';

let owner, pending;
export async function loadRandalSales() {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (owner !== user) { owner = user; pending = null; }
  if (!user || !await verifiedAgentProfile(user) || auth.currentUser !== user) return null;
  if (!pending) pending = getDocFromServer(doc(db,'parametres','statistiques-randal'))
    .then(snapshot => snapshot.exists() ? checkRandalReport(snapshot.data()) : null)
    .catch(() => null);
  const request = pending, report = await request;
  if (!report && pending === request) pending = null;
  return auth.currentUser === user ? report : null;
}

export async function loadRandalClientFigures() {
  const report = await loadRandalSales();
  const user = auth.currentUser;
  if (!report || !user) return null;
  const [customers, mappings, module] = await Promise.all([
    getDocsFromServer(collection(db,'clients')), getDocsFromServer(collection(db,'statistiques_lrf_mappings')),
    import('./crm-client-turnover-data.mjs?v=20261204-randal')
  ]);
  if (auth.currentUser !== user) return null;
  const clients = customers.docs.map(d => ({...d.data(),id:d.id}));
  return module.randalClientFigures(report,clients,mappings.docs.map(d => d.data()));
}
