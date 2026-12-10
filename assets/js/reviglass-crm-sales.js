import {auth,db,verifiedAgentProfile} from './firebase.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import {doc,getDocFromServer,runTransaction} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';
import {readReviglassReport} from './reviglass-releve.mjs';

const ref=()=>doc(db,'parametres','statistiques-reviglass-mensuel');
async function requireAgent(){
  await auth.authStateReady();
  const user=auth.currentUser;
  return user&&await verifiedAgentProfile(user)&&auth.currentUser===user ? user:null;
}
export async function loadReviglassSales(){
  const user=await requireAgent();
  if(!user)return null;
  const snap=await getDocFromServer(ref());
  return auth.currentUser===user&&snap.exists()?readReviglassReport(snap.data()):null;
}
async function saveReviglassSales(report){
  const user=await requireAgent();
  if(!user)throw Error('Connexion agent requise.');
  const fingerprint=JSON.stringify;
  await runTransaction(db,async tx=>{
    const snap=await tx.get(ref());
    if(auth.currentUser!==user)throw Error('La session agent a changé.');
    const saved=snap.exists()?readReviglassReport(snap.data()):null;
    if(snap.exists()&&!saved)throw Error('Le relevé enregistré doit être vérifié avant tout remplacement.');
    if(saved?.month>report.month)throw Error('Un relevé plus récent existe déjà.');
    if(fingerprint(saved)!==fingerprint(report))tx.set(ref(),report);
  });
  const result=await loadReviglassSales();
  if(fingerprint(result)!==fingerprint(report))throw Error('La relecture ne correspond pas au relevé importé.');
  return result;
}
const euro=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'});
const fmt=n=>n===null?'Non renseigné':euro.format(n);
const monthLabel=(month,offset=0)=>{
  const [y,m]=month.split('-').map(Number);
  return new Intl.DateTimeFormat('fr-FR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(y+offset,m-1,1)));
};
function renderReport(box,report){
  const table=box.querySelector('table');
  table.hidden=!report;
  const info=box.querySelector('[data-reviglass-summary]');
  info.textContent=report?`${monthLabel(report.month)} : ${fmt(report.totalCurrent)} · ${monthLabel(report.month,-1)} : ${fmt(report.totalPrevious)}. Relevés mensuels, sans cumul annuel.`:'Aucun relevé mensuel enregistré.';
  const tbody=table.querySelector('tbody');tbody.replaceChildren();
  if(!report)return;
  table.querySelector('[data-current]').textContent=monthLabel(report.month);
  table.querySelector('[data-previous]').textContent=monthLabel(report.month,-1);
  for(const row of report.rows){
    const tr=document.createElement('tr');
    for(const text of [row.name,fmt(row.ca2026),fmt(row.ca2025),row.codeLRF??'À vérifier']){
      const td=document.createElement('td');td.textContent=text;tr.append(td);
    }
    tbody.append(tr);
  }
}
export async function mountReviglassStats(){
  const box=document.getElementById('reviglass-sales-panel');
  if(!box)return;
  const agent=await requireAgent();
  if(!agent)return;
  box.hidden=false;
  onAuthStateChanged(auth,user=>{
    if(user===agent)return;
    box.hidden=true;renderReport(box,null);
    box.querySelector('textarea').value='';
  });
  const input=box.querySelector('textarea'),button=box.querySelector('button'),status=box.querySelector('[role=status]');
  try{renderReport(box,await loadReviglassSales());}catch{status.textContent='Impossible de lire le relevé privé.';}
  button.addEventListener('click',async ()=>{
    let data;
    try{if(input.value.length>450000)throw Error();data=readReviglassReport(JSON.parse(input.value));}catch{data=null;}
    if(!data){status.textContent='Relevé invalide : vérifiez la période, les lignes, les codes et les totaux.';return;}
    button.disabled=true;status.textContent='Enregistrement puis relecture du relevé…';
    try{const saved=await saveReviglassSales(data);renderReport(box,saved);input.value='';status.textContent=`Relevé vérifié : ${saved.rows.length} lignes pour ${monthLabel(saved.month)}.`;}
    catch(error){status.textContent=error instanceof Error&&!error.code?error.message:'Le relevé n’a pas pu être enregistré et vérifié.';}
    finally{button.disabled=false;}
  });
}
