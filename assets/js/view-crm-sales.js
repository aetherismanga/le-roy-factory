import {auth, db, verifiedAgentProfile} from './firebase.js';
import {doc, getDocFromServer, runTransaction} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';
import {readViewReport} from './view-releve.mjs';

const reportDoc = () => doc(db,'parametres','statistiques-view-2026');
async function requireAgent() {
  await auth.authStateReady();
  const user=auth.currentUser;
  if (!user || !await verifiedAgentProfile(user) || auth.currentUser !== user) return null;
  return user;
}
export async function loadViewSales(){
  const user=await requireAgent();
  if (!user) return null;
  const snap=await getDocFromServer(reportDoc());
  return auth.currentUser === user && snap.exists() ? readViewReport(snap.data()) : null;
}
async function saveViewSales(report){
  const user=await requireAgent();
  if (!user) throw Error('Connexion agent requise.');
  const ref=reportDoc(), fingerprint=r=>JSON.stringify(r);
  await runTransaction(db,async tx=>{
    const current=await tx.get(ref);
    if(auth.currentUser!==user) throw Error('La session agent a changé.');
    const saved=current.exists() ? readViewReport(current.data()) : null;
    if(current.exists() && !saved) throw Error('Le relevé existant doit être vérifié avant de le remplacer.');
    if(saved?.dateTo > report.dateTo) throw Error('Un relevé plus récent existe déjà.');
    if(!saved || fingerprint(saved)!==fingerprint(report)) tx.set(ref,report);
  });
  const result=await loadViewSales();
  if (!result || fingerprint(result)!==fingerprint(report)) throw Error('La relecture du relevé ne correspond pas à l’import.');
  return result;
}

export async function enableViewSalesImport(onSaved){
  if (!await requireAgent()) return;
  const panel=document.getElementById('view-sales-import');
  if(!panel)return;
  panel.hidden=false;
  const input=panel.querySelector('textarea'), button=panel.querySelector('button'), status=panel.querySelector('[role=status]');
  button.addEventListener('click',async ()=>{
    let data;
    try{if(input.value.length>450000)throw Error();data=readViewReport(JSON.parse(input.value));}catch{data=null;}
    if(!data){status.textContent='Relevé VIEW invalide : vérifiez la période, les codes et les totaux.';return;}
    button.disabled=true;
    status.textContent='Enregistrement et contrôle du relevé…';
    try{
      const saved=await saveViewSales(data);
      onSaved(saved);
      input.value='';
      status.textContent='Relevé vérifié : '+saved.rows.length+' comptes au '+saved.dateTo.split('-').reverse().join('/')+'.';
    }catch(error){status.textContent=error instanceof Error && !error.code ? error.message : 'Le relevé n’a pas pu être vérifié. Réessayez depuis la session agent.';}
    finally{button.disabled=false;}
  });
}
