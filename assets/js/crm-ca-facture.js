import {auth,db,verifiedAgentProfile} from './firebase.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import {doc,getDocFromServer,runTransaction} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';
import {caFactoryIds,caFactoryName,caDocId,readCaDocument,caComparable} from './crm-ca-facture-core.mjs';
const fmt=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'});
const money=n=>n===null?'Non documenté':fmt.format(n/100);
const months=Array.from({length:12},(_,i)=>new Intl.DateTimeFormat('fr-FR',{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2020,i,1))));
const ident=d=>JSON.stringify(d);
const ref=(factory,year)=>doc(db,'parametres',caDocId(factory,year));
async function getReport(factory,year,user) {
  if (auth.currentUser!==user) throw new Error('Session agent requise.');
  const result=await getDocFromServer(ref(factory,year));
  if (auth.currentUser!==user) throw new Error('Session agent requise.');
  if (!result.exists()) return null;
  const data=readCaDocument(result.data());
  if (data.factory!==factory || data.year!==year) throw new Error('Document incohérent.');
  return data;
}
async function saveReports(reports,user) {
  if (auth.currentUser!==user || !await verifiedAgentProfile(user) || auth.currentUser!==user) throw new Error('Session agent requise.');
  await runTransaction(db,async tx=>{
    const docs=await Promise.all(reports.map(d=>tx.get(ref(d.factory,d.year))));
    if (auth.currentUser!==user) throw new Error('La session agent a changé.');
    for (let i=0;i<reports.length;i++) {
      const current=reports[i], snap=docs[i];
      if (!snap.exists()) {tx.set(ref(current.factory,current.year),current); continue;}
      if (ident(readCaDocument(snap.data()))!==ident(current)) throw new Error('Un relevé différent existe déjà pour cette usine et cette année. Rien n’a été remplacé.');
    }
  });
  const result=await Promise.all(reports.map(d=>getReport(d.factory,d.year,user)));
  if (result.some((d,i)=>ident(d)!==ident(reports[i]))) throw new Error('La relecture ne correspond pas à l’import.');
}
const box=document.getElementById('crm-ca-facture');
const filter=document.getElementById('stats-year');
const content=box.querySelector('[data-ca-reports]');
const status=box.querySelector('[role=status]');
const entry=box.querySelector('textarea');
const submit=box.querySelector('button');
const add=(el,tag,text)=>{
  const e=document.createElement(tag); if (text!==undefined) e.textContent=text; el.append(e); return e;
};
function show(reports) {
  content.replaceChildren();
  if (!reports.length) return add(content,'p','Aucun nouveau relevé vérifié pour cette année.');
  for (const d of reports) {
    add(content,'h3',caFactoryName(d.factory)+' • '+d.year);
    const exact=caComparable(d);
    if (exact.monthCount) add(content,'p','Période comparable · '+exact.monthCount+' mois : '+money(exact.current)+' / '+money(exact.prior)+'.');
    else add(content,'p','Période documentée • '+d.months.length+' mois • '+money(d.months.reduce((sum,m)=>sum+(m.current??0),0))+'. Pas de bilan annuel établi.');
    const table=add(content,'table');
    const header=add(add(table,'thead'),'tr');
    ['Mois',String(d.year),String(d.year-1),'Justificatif'].forEach(h=>add(header,'th',h));
    const body=add(table,'tbody');
    for (const m of d.months) {
      const tr=add(body,'tr');
      [months[m.month-1],money(m.current),money(m.prior),m.evidence].forEach(t=>add(tr,'td',t));
    }
  }
}
let agent=null, sequence=0;
async function refresh() {
  const user=agent, target=Number(filter.value), run=++sequence;
  if (!user || !Number.isInteger(target) || target<2000 || target>2100) {content.replaceChildren(); return;}
  try {
    const data=await Promise.all(caFactoryIds.map(id=>getReport(id,target,user)));
    if (run===sequence && auth.currentUser===user) show(data.filter(Boolean));
  } catch {
    if (run===sequence && auth.currentUser===user) {content.replaceChildren();add(content,'p','Les données privées n’ont pas pu être relues.');}
  }
}
onAuthStateChanged(auth,async user=>{
  ++sequence; agent=null; box.hidden=true; content.replaceChildren(); entry.value='';status.textContent='';
  try {
    if (!user || !await verifiedAgentProfile(user) || auth.currentUser!==user) return;
    agent=user; box.hidden=false; await refresh();
  } catch { /* Fail closed. */ }
});
filter.addEventListener('change',()=>{content.replaceChildren();void refresh();});
submit.addEventListener('click',async ()=>{
  const user=agent;
  if (!user || auth.currentUser!==user) return;
  let records;
  try {
    if (entry.value.length>20000) throw new Error('Relevé trop volumineux.');
    records=JSON.parse(entry.value);
    if (!Array.isArray(records) || !records.length || records.length>6) throw new Error('Liste de relevés invalide.');
    records=records.map(readCaDocument);
    if (new Set(records.map(d=>caDocId(d.factory,d.year))).size!==records.length) throw new Error('Relevé usine–année en double.');
  } catch {status.textContent='Format refusé : utiliser seulement les relevés de facturation validés.'; return;}
  submit.disabled=true;
  try {
    await saveReports(records,user);
    if (auth.currentUser!==user) return;
    entry.value='';status.textContent='Import relu et vérifié.';
    await refresh();
  } catch (e) {
    if (auth.currentUser===user) status.textContent=e.code?'Import ou relecture impossible.':e.message;
  } finally {submit.disabled=false;}
});
