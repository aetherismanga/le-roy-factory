import {auth,db,verifiedAgentProfile} from './firebase.js';
import {doc,getDocFromServer,collection,getDocsFromServer,runTransaction} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import {privatePeriodsId,verifiedPrivatePeriods,names} from './crm-client-periods-private.mjs?v=1';
const ref=()=>doc(db,'parametres',privatePeriodsId);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export async function loadPrivateClientPeriods(user=auth.currentUser) {
 if(!user||auth.currentUser!==user||!await verifiedAgentProfile(user)||auth.currentUser!==user)return null;
 const x=await getDocFromServer(ref());
 return auth.currentUser===user&&x.exists()?verifiedPrivatePeriods(x.data()):null;
}
async function save(value,user) {
 if(!user||auth.currentUser!==user||!await verifiedAgentProfile(user)||auth.currentUser!==user)throw Error('Session agent requise.');
 await runTransaction(db,async tx=>{
  const x=await tx.get(ref());
  if(auth.currentUser!==user)throw Error('Session agent modifiée.');
  if(!x.exists())tx.set(ref(),value);
  else if(!same(verifiedPrivatePeriods(x.data()),value))throw Error('Un relevé différent existe : rien n’a été remplacé.');
 });
 if(!same(await loadPrivateClientPeriods(user),value))throw Error('Relecture différente : vérification nécessaire.');
}
export function mountPrivateClientPeriods() {
 const panel=document.querySelector('#ca-fiches-prive');if(!panel)return;
 const file=panel.querySelector('input[type=file]');
 const box=panel.querySelector('[data-fiche-results]'),status=panel.querySelector('[role=status]'),input=panel.querySelector('textarea'),button=panel.querySelector('button');
 const fmt=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}),format=v=>v===null?'non documenté':fmt.format(v/100);
 let current=null;
 let audit=null;
 function p(text){const e=document.createElement('p');e.textContent=text;box.append(e);}
 async function coverage(d,user){
  try {
   const [{privatePeriodCoverage},cs,mp]=await Promise.all([import('./crm-client-turnover-data.mjs?v=20261215-periodes2'),getDocsFromServer(collection(db,'clients')),getDocsFromServer(collection(db,'statistiques_lrf_mappings'))]);
   if(auth.currentUser!==user)return null;
   const unpack=s=>s.docs.map(x=>({...x.data(),id:x.id}));
   return new Map(d.reports.map(r=>[r.f,privatePeriodCoverage(r,unpack(cs),unpack(mp))]));
  }catch{return null;}
 }
 function render(d){box.replaceChildren();if(!d){p('Aucun relevé complémentaire importé.');return;}
  for(const x of d.declared){p(names[x.f]+' · '+d.year+' · '+x.period+' : '+format(x.amount)+' communiqué ; base du relevé : '+format(x.sourceBase)+'. Hors CA vérifié et sans ventilation par client.');}
  for(const r of d.reports){const valid=r.rows.filter(z=>z[3]!==null),prior=r.rows.filter(z=>z[4]!==null);p(names[r.f]+' · '+r.label+' : '+(valid.length?format(valid.reduce((s,z)=>s+z[3],0)):'non documenté')+' en 2026'+(prior.length?' / '+format(prior.reduce((s,z)=>s+z[4],0))+' en 2025':'')+' ; '+r.rows.length+' lignes source.');const result=audit?.get(r.f);
   if(result){p(result.matched+' / '+result.total+' lignes rattachées à une fiche.');
    if(result.unmatched.length){const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Comptes non rattachés · '+names[r.f];details.append(summary);const list=document.createElement('ul');for(const name of result.unmatched){const el=document.createElement('li');el.textContent=name;list.append(el);}details.append(list);box.append(details);}
   }
  }
 }
 onAuthStateChanged(auth,async user=>{
  current=null;audit=null;panel.hidden=true;box.replaceChildren();input.value='';file.value='';status.textContent='';
  try{if(!user||!await verifiedAgentProfile(user)||auth.currentUser!==user)return;current=user;panel.hidden=false;const d=await loadPrivateClientPeriods(user);if(d)audit=await coverage(d,user);if(current===user)render(d);}
  catch{if(current===user)p('Impossible de relire les relevés privés.');}
 });
 file.addEventListener('change',async ()=>{
  const user=current, selected=file.files[0];
  if(!user||auth.currentUser!==user||!selected)return;
  try { if(selected.size>110000)throw Error('Fichier trop volumineux.'); const value=await selected.text(); if(current===user&&auth.currentUser===user){input.value=value;status.textContent='Fichier chargé, prêt à vérifier.';} }
  catch(e){if(current===user)status.textContent=e.message;}finally{file.value='';}
 });
 button.addEventListener('click',async ()=>{
  const user=current;if(!user||auth.currentUser!==user)return;
  button.disabled=true;status.textContent='';
  try{if(input.value.length>110000)throw Error('Import trop volumineux.');const data=verifiedPrivatePeriods(JSON.parse(input.value));await save(data,user);audit=await coverage(data,user);if(current===user){input.value='';render(data);status.textContent='Enregistré et relu dans le CRM.';}}
  catch(e){if(current===user)status.textContent=e.code?'Import ou relecture impossible.':e.message;}
  finally{button.disabled=false;}
 });
}
