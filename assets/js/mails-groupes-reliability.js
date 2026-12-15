import { db } from './firebase.js';
import { collection, getDocs } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

const SEND_URL='https://us-central1-le-roy-factory.cloudfunctions.net/sendGroupEmail';
const originalFetch=window.fetch.bind(window);
const RECOVERED_GMAIL=[
  {gmailMessageId:'1a00f2bfea3bc399',date:'2026-08-17T10:00:42.000Z',expediteur:'jerome@leroyfactory.fr & coryne@leroyfactory.fr',objet:'CERSAIE 2026 – Serez-vous présent ?',nbDestinataires:null,statut:'Récupéré depuis Gmail'},
  {gmailMessageId:'1a010a1f01a6333c',date:'2026-08-17T16:50:40.000Z',expediteur:'jerome@leroyfactory.fr & coryne@leroyfactory.fr',objet:'Ouverture de votre compte LE ROY FACTORY',nbDestinataires:null,statut:'Récupéré depuis Gmail'}
];

function selectedClientIds(){
  const ids=new Set();
  document.querySelectorAll('#recipients-tbody .contact-checkbox:checked').forEach(cb=>{
    const key=cb.dataset.key||'';
    const id=key.split('|')[0];
    if(id)ids.add(id);
  });
  return [...ids];
}

window.fetch=async function(input,init={}){
  const url=typeof input==='string'?input:(input?.url||'');
  if(url===SEND_URL&&String(init?.method||'GET').toUpperCase()==='POST'&&init?.body){
    try{
      const payload=JSON.parse(init.body);
      if(!Array.isArray(payload.clientIds)||!payload.clientIds.length)payload.clientIds=selectedClientIds();
      init={...init,body:JSON.stringify(payload)};
    }catch(e){console.warn('Ajout clientIds impossible',e)}
  }
  return originalFetch(input,init);
};

const esc=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function asDate(v){
  if(!v)return null;
  if(v?.toDate)return v.toDate();
  if(v?.seconds)return new Date(v.seconds*1000);
  const d=new Date(v);return Number.isNaN(d.getTime())?null:d;
}
function messageKey(row) {
  const gmailId=String(row.gmailMessageId||'').trim();
  if(gmailId)return 'gmail:'+gmailId;
  const messageId=String(row.messageId||'').trim();
  if(!messageId)return '';
  const format=String(row.messageFormat||row.format||(/^<[^<>\s]+@[^<>\s]+>$/.test(messageId)?'rfc5322':'')).trim().toLowerCase();
  return format?'message:'+JSON.stringify([format,messageId]):'';
}
function uniqueRows(rows) {
  const seenDocs=new Set(),seenMessages=new Set();
  return rows.filter(row=>{
    // Firestore document IDs are namespaced by collection. Do not equate copied
    // subject lines or nearby times with the same send.
    const doc=row._firestoreId?row._source+':'+row._firestoreId:'';
    const message=messageKey(row);
    if((doc&&seenDocs.has(doc))||(message&&seenMessages.has(message)))return false;
    if(doc)seenDocs.add(doc);
    if(message)seenMessages.add(message);
    return true;
  });
}
function historyCell(label,value) {
  return `<td role="cell"><span class="history-field-label" aria-hidden="true">${label}</span><span class="history-field-value">${value}</span></td>`;
}
const reportReceipts=new Map([
  ['smtp_accepted','Accusé pris en charge pour les deux agents'],
  ['partial','Accusé pris en charge pour un seul agent'],
  ['failed','Accusé interne non confirmé']
]);
function badgeClass(status=''){
  const s=status.toLowerCase();
  if(s.includes('erreur'))return 'background:#FDECEC;color:#B42318;border:1px solid #F4B8B4';
  if(s.includes('récupéré'))return 'background:#F2ECFF;color:#6542A5;border:1px solid #CDBBEF';
  if(s.includes('partielle'))return 'background:#FFF7DF;color:#8A6500;border:1px solid #E9CF76';
  if(s.includes('program'))return 'background:#FFF7DF;color:#8A6500;border:1px solid #E9CF76';
  if(s.includes('cours')||s.includes('tentative'))return 'background:#EAF2FD;color:#245A9B;border:1px solid #B8D2EF';
  return 'background:#E8F7EF;color:#08734A;border:1px solid #B7E2CC';
}

async function loadReliableHistory(){
  const tbody=document.getElementById('history-tbody');if(!tbody)return;
  try{
    const [historySnap,scheduledSnap]=await Promise.all([
      getDocs(collection(db,'historique_mails')),
      getDocs(collection(db,'scheduled_mails')).catch(error=>{console.warn('Envois programmés indisponibles',error);return null;})
    ]);
    const rows=[];
    historySnap.forEach(d=>rows.push({...d.data(),_firestoreId:d.id,_source:'history'}));
    // These known messages remain visible without creating new CRM records when the list is opened.
    for(const item of RECOVERED_GMAIL)if(!rows.some(row=>messageKey(row)===messageKey(item)))rows.push({...item,_source:'gmail-recovery'});
    const historyScheduledIds=new Set(rows.map(x=>x.scheduledMailId).filter(Boolean));
    scheduledSnap?.forEach(d=>{
      if(historyScheduledIds.has(d.id))return;
      const x=d.data();
      rows.push({
        _firestoreId:d.id,
        messageId:x.messageId,
        messageFormat:x.messageFormat,
        reportCount:x.reportCount,
        reportReceipt:x.reportReceipt,
        objet:x.subject||'',
        expediteur:x.senderMode==='coryne'?'coryne@leroyfactory.fr':x.senderMode==='both'?'jerome@leroyfactory.fr & coryne@leroyfactory.fr':'jerome@leroyfactory.fr',
        nbDestinataires:x.nbDestinataires||0,
        date:x.sentAt||x.scheduledAt||x.createdAt,
        scheduledAt:x.scheduledAt,
        statut:x.status==='envoye'?'Succès — programmé':x.status==='erreur'?'Erreur — programmé':x.status==='en_cours'?'Envoi en cours':'Programmé',
        erreur:x.error||x.lastError||'',
        _source:'scheduled'
      });
    });

    rows.sort((a,b)=>(asDate(b.date)?.getTime()||0)-(asDate(a.date)?.getTime()||0));
    const unique=uniqueRows(rows);
    if(!unique.length){tbody.innerHTML='<tr role="row"><td role="cell" colspan="5" style="text-align:center;padding:20px">Aucun envoi enregistré.</td></tr>';return}
    tbody.innerHTML=unique.map(i=>{
      const d=asDate(i.date)||asDate(i.scheduledAt);
      const status=String(i.statut||'Statut indisponible');
      const scheduled=asDate(i.scheduledAt);
      const detail=scheduled&&status.toLowerCase().includes('programm')?`<small style="display:block;color:#777;margin-top:3px">Prévu : ${scheduled.toLocaleString('fr-FR')}</small>`:'';
      const gmail=i.sentCopy?.gmail;
      const gmailTrace=gmail ? (gmail.status==='saved'?' · Copie vérifiée dans Envoyés Gmail':' · Copie Gmail non confirmée') : '';
      const trace=i.sentCopy?`<small style="display:block;margin-top:3px">${i.sentCopy.status==='saved'?'Copie dans Envoyés OVH':'Copie OVH non confirmée'}${gmailTrace}</small>`:'';
      const refused=i.rejected?.length?`<small style="display:block;color:#B42318">Adresses refusées : ${esc(i.rejected.join(', '))}</small>`:'';
      const err=i.erreur?`<small style="display:block;color:#B42318;margin-top:3px">${esc(i.erreur)}</small>`:'';
      const count=i.nbDestinataires==null?'Non récupérable':`${Number(i.nbDestinataires||0)} contact(s)`;
      const reports=i.reportCount;
      const reportCount=Number.isSafeInteger(reports)&&reports>0?`<small class="history-note">${reports} compte${reports>1?'s':''} rendu${reports>1?'s':''}</small>`:'';
      const reportReceipt=reportReceipts.get(i.reportReceipt?.status);
      const reportStatus=reportReceipt?`<small class="history-note">${esc(reportReceipt)}</small>`:'';
      const badge=`<span class="history-status-badge" style="display:inline-flex;padding:.3rem .5rem;border-radius:999px;font-size:.72rem;font-weight:800;${badgeClass(status)}">${esc(status)}</span>`;
      return `<tr role="row">${historyCell('Date / Heure',(d?d.toLocaleString('fr-FR'):'—')+detail)}${historyCell('Expéditeur',esc(i.expediteur||'—'))}${historyCell('Objet',`<strong>${esc(i.objet||'')}</strong>${err}${trace}${refused}${reportCount}`)}${historyCell('Destinataires',count)}${historyCell('Statut',badge+reportStatus)}</tr>`;
    }).join('');
  }catch(e){
    console.error('Historique mails fiable',e);
    tbody.innerHTML='<tr role="row"><td role="cell" colspan="5" style="text-align:center;padding:20px">Impossible de charger l’historique.</td></tr>';
  }
}

window.LRF_RELIABLE_MAIL_HISTORY=loadReliableHistory;

function init(){
  const tab=document.getElementById('tab-history-btn');
  tab?.addEventListener('click',()=>setTimeout(loadReliableHistory,80));
  setTimeout(loadReliableHistory,600);
  setInterval(()=>{if(document.getElementById('section-history')?.style.display!=='none')loadReliableHistory()},30000);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
