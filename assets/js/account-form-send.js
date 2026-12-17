import { db, auth } from './firebase.js';
import { collection,onSnapshot } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

const SEND='https://us-central1-le-roy-factory.cloudfunctions.net/sendGroupEmail';
const FORM='https://leroyfactory.fr/ouverture-compte.html';
let clients=[];
let emailLookupTimer=null;
let sendingForm=false;
let formSent=false;
let confirmationTimer=null;
let returnFocus=null;
let generatedSubject='',generatedMessage='';
const norm=v=>String(v||'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const normEmail=v=>String(v||'').trim().toLowerCase();
const esc=v=>String(v||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const depFromCp=cp=>{const s=String(cp||'').replace(/\s/g,'');if(!/^\d{5}$/.test(s))return'';if(s.startsWith('97')||s.startsWith('98'))return s.slice(0,3);if(s.startsWith('20'))return Number(s)>=20200?'2B':'2A';return s.slice(0,2)};
const clientDep=c=>String(c?.departement||depFromCp(c?.codePostal||c?.code_postal)||'').trim().toUpperCase();

function clientEmails(c){
  const out=[];
  const add=v=>{const e=normEmail(v);if(e&&/^\S+@\S+\.\S+$/.test(e)&&!out.includes(e))out.push(e)};
  add(c?.email);add(c?.mail);add(c?.eMail);
  (Array.isArray(c?.emails)?c.emails:[]).forEach(add);
  (Array.isArray(c?.emailsAutres)?c.emailsAutres:[]).forEach(add);
  (Array.isArray(c?.interlocuteurs)?c.interlocuteurs:[]).forEach(i=>add(i?.email));
  return out;
}
function findClientByEmail(email){
  const e=normEmail(email);if(!/^\S+@\S+\.\S+$/.test(e))return null;
  const matches=clients.filter(c=>!c.archived&&!c.archive&&clientEmails(c).includes(e));return matches.length===1?matches[0]:null;
}
function currentClient(){
  const id=document.getElementById('client-modal')?.dataset.clientId;
  if(id)return clients.find(c=>c.id===id&&!c.archived&&!c.archive)||null;
  return null;
}
// The composer and its confirmation must sit above the CRM client sheet (z-index 200000).
function injectStyles(){if(document.getElementById('account-send-style'))return;const s=document.createElement('style');s.id='account-send-style';s.textContent=`
.account-send-confirmation{position:fixed;top:max(1rem,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:200011;width:min(34rem,calc(100vw - 2rem));padding:.85rem 1rem;background:#edf8f1;color:#15462d;border:1px solid #63917a;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.2);box-sizing:border-box;font:inherit;pointer-events:none}.account-send-confirmation:empty{opacity:0}.account-send-confirmation strong{display:block}.account-send-confirmation small{display:block;margin-top:.25rem}#account-send-status[data-error="true"]{color:#8e2719}.account-send-actions button:disabled{opacity:.65;cursor:wait}
.account-send-overlay{position:fixed;inset:0;background:rgba(0,0,0,.58);z-index:200010;display:none;align-items:center;justify-content:center;padding:1rem}.account-send-box{width:min(620px,95vw);background:#fff;border-radius:14px;padding:1.35rem;box-shadow:0 20px 60px rgba(0,0,0,.3);border:1px solid rgba(212,175,55,.45);max-height:calc(100dvh - 24px);overflow:auto;box-sizing:border-box}.account-send-box h3{margin:0 0 .8rem}.account-send-grid{display:grid;grid-template-columns:1fr 180px;gap:.75rem}.account-send-box label{display:block;font-size:.78rem;font-weight:800;margin:.65rem 0 .3rem}.account-send-box input,.account-send-box select,.account-send-box textarea{width:100%;box-sizing:border-box;padding:.7rem;border:1px solid #d8d1c5;border-radius:8px;font:inherit}.account-send-box textarea{min-height:170px;resize:vertical}.account-send-actions{display:flex;gap:.65rem;justify-content:flex-end;margin-top:1rem;flex-wrap:wrap}.account-send-btn{border:1px solid #D4AF37;background:#111;color:#FFD700;border-radius:8px;padding:.7rem 1rem;font-weight:800;cursor:pointer}.account-send-cancel{border:1px solid #d8d1c5;background:#fff;border-radius:8px;padding:.7rem 1rem;font-weight:700;cursor:pointer}#btn-send-account-form{width:auto!important;max-width:max-content!important;flex:0 0 auto!important;display:inline-flex!important;align-items:center;justify-content:center;white-space:nowrap;padding:.72rem 1.15rem!important}#btn-send-account-form-client{width:auto!important;flex:0 0 auto!important;white-space:nowrap}@media(max-width:620px){.account-send-grid{grid-template-columns:1fr}#btn-send-account-form{max-width:100%!important;white-space:normal}}
`;document.head.appendChild(s)}
function ensureDialog(){
  if(document.getElementById('account-send-overlay'))return;
  const d=document.createElement('div');d.id='account-send-overlay';d.className='account-send-overlay';
  d.innerHTML=`<div class="account-send-box" role="dialog" aria-modal="true" aria-labelledby="account-send-title"><h3 id="account-send-title" tabindex="-1">✉ Envoyer ouverture / mise à jour</h3><div class="account-send-grid"><div><label for="account-send-email">E-mail du client</label><input id="account-send-email" type="email" placeholder="client@entreprise.fr"></div><div><label for="account-send-type">Type de demande</label><select id="account-send-type"><option value="ouverture">Ouverture de compte</option><option value="mise_a_jour">Mise à jour</option></select></div></div><p>Envoi direct au client, avec une copie dans les messages envoyés de la messagerie OVH.</p><label for="account-send-subject">Objet</label><input id="account-send-subject"><label for="account-send-message">Message</label><textarea id="account-send-message"></textarea><p id="account-send-status" role="status" aria-live="polite"></p><div class="account-send-actions"><button type="button" class="account-send-cancel" id="account-send-cancel">Annuler</button><button type="button" class="account-send-btn" id="account-send-submit">Envoyer au client</button></div></div>`;
  document.body.appendChild(d);d.addEventListener('click',e=>{if(e.target===d)closeDialog()});
  document.getElementById('account-send-cancel').onclick=closeDialog;
  document.getElementById('account-send-type').onchange=syncDialogClient;
  document.getElementById('account-send-email').addEventListener('input',()=>{clearTimeout(emailLookupTimer);emailLookupTimer=setTimeout(syncDialogClient,180)});
  document.getElementById('account-send-email').addEventListener('change',syncDialogClient);
  document.getElementById('account-send-submit').onclick=sendForm;
}
function closeDialog(){
  if(sendingForm)return;
  clearTimeout(emailLookupTimer);
  document.getElementById('account-send-overlay').style.display='none';
  window.__ACCOUNT_SEND_CLIENT=null;
  returnFocus?.focus?.({preventScroll:true});returnFocus=null;
}
function ensureConfirmation(){
  let confirmation=document.getElementById('account-send-confirmation');
  if(confirmation)return confirmation;
  confirmation=document.createElement('div');
  confirmation.id='account-send-confirmation';confirmation.className='account-send-confirmation';
  confirmation.setAttribute('role','status');confirmation.setAttribute('aria-live','polite');confirmation.setAttribute('aria-atomic','true');
  document.body.appendChild(confirmation);
  return confirmation;
}
function showConfirmation(email,sentCopy){
  const confirmation=ensureConfirmation();
  const title=document.createElement('strong');title.textContent='✓ Demande envoyée';
  const details=document.createElement('small');
  details.textContent='Prise en charge pour '+email+'. '+(sentCopy?.status==='saved'?'Copie enregistrée dans les messages envoyés OVH.':'Copie OVH non confirmée : ne renvoyez pas le message pour cette seule raison.');
  confirmation.replaceChildren(title,details);
  clearTimeout(confirmationTimer);
  confirmationTimer=setTimeout(()=>confirmation.replaceChildren(),9000);
}
function setSendStatus(message='',error=false){
  const status=document.getElementById('account-send-status');
  status.textContent=message;
  status.dataset.error=String(error);
}
function fillMessage(c,force=false){
  const subjectField=document.getElementById('account-send-subject'),messageField=document.getElementById('account-send-message');
  const subjectDraft=subjectField.value,messageDraft=messageField.value;
  const type=document.getElementById('account-send-type').value;const update=type==='mise_a_jour';const code=c?.codeClient||'';const dep=clientDep(c);
  const link=update?`${FORM}?type=mise_a_jour${code&&dep?`&code=${encodeURIComponent(code)}&dep=${encodeURIComponent(dep)}`:''}`:FORM;
  document.getElementById('account-send-subject').value=update?'Mise à jour de votre compte LE ROY FACTORY':'Ouverture de votre compte LE ROY FACTORY';
  document.getElementById('account-send-message').value=update?`Bonjour,\n\nAfin de mettre à jour votre compte professionnel LE ROY FACTORY, merci de compléter le formulaire suivant :\n\n${link}\n\nVos identifiants :\nCode client : ${code||'LRF-xxxxx'}\nDépartement : ${dep||'--'}\n\nEn ouvrant ce lien, vos informations existantes seront automatiquement chargées. Le code client et le département restent verrouillés ; vous pouvez uniquement corriger ou compléter les autres informations. Merci de joindre obligatoirement votre RIB et votre Kbis.\n\nCordialement,\nLE ROY FACTORY`:`Bonjour,\n\nAfin de procéder à l'ouverture de votre compte professionnel LE ROY FACTORY, merci de compléter le formulaire suivant :\n\n${link}\n\nMerci de renseigner l'ensemble des informations demandées et de joindre obligatoirement votre RIB et votre Kbis.\n\nCordialement,\nLE ROY FACTORY`;
  const nextSubject=subjectField.value,nextMessage=messageField.value;
  if(!force&&subjectDraft!==generatedSubject)subjectField.value=subjectDraft;
  if(!force&&messageDraft!==generatedMessage)messageField.value=messageDraft;
  generatedSubject=nextSubject;generatedMessage=nextMessage;
}
function syncDialogClient(){
  if(sendingForm||formSent)return;
  const type=document.getElementById('account-send-type')?.value;
  if(type!=='mise_a_jour'){window.__ACCOUNT_SEND_CLIENT=null;fillMessage(null);return}
  const email=document.getElementById('account-send-email')?.value||'';
  let c=window.__ACCOUNT_SEND_CLIENT||null;
  if(!c||!clientEmails(c).includes(normEmail(email)))c=findClientByEmail(email);
  window.__ACCOUNT_SEND_CLIENT=c||null;
  fillMessage(c||null);
}
function openDialog(c=null){
  if(sendingForm||document.getElementById('account-send-overlay')?.style.display==='flex')return;
  ensureDialog();clearTimeout(emailLookupTimer);formSent=false;window.__ACCOUNT_SEND_CLIENT=c;
  returnFocus=document.activeElement;
  clearTimeout(confirmationTimer);ensureConfirmation().replaceChildren();
  for(const id of ['account-send-email','account-send-type','account-send-subject','account-send-message','account-send-submit','account-send-cancel'])document.getElementById(id).disabled=false;
  document.getElementById('account-send-submit').textContent='Envoyer au client';document.getElementById('account-send-cancel').textContent='Annuler';
  setSendStatus();
  document.getElementById('account-send-email').value=c?.email||'';
  document.getElementById('account-send-type').value=c?.codeClient&&c?.type!=='prospect'?'mise_a_jour':'ouverture';
  fillMessage(c,true);
  document.getElementById('account-send-overlay').style.display='flex';
  document.getElementById('account-send-title').focus?.({preventScroll:true});
}
async function sendForm(){
  if(sendingForm||formSent)return;
  clearTimeout(emailLookupTimer);
  const email=document.getElementById('account-send-email').value.trim(),subject=document.getElementById('account-send-subject').value.trim(),text=document.getElementById('account-send-message').value.trim();
  if(!/^\S+@\S+\.\S+$/.test(email)||!subject||!text){setSendStatus('E-mail valide, objet et message sont obligatoires.',true);return;}
  const selected=window.__ACCOUNT_SEND_CLIENT,client=selected&&clientEmails(selected).includes(normEmail(email))?selected:findClientByEmail(email),btn=document.getElementById('account-send-submit');sendingForm=true;btn.disabled=true;btn.textContent='Envoi…';
  const fields=['account-send-email','account-send-type','account-send-subject','account-send-message'].map(id=>document.getElementById(id));fields.forEach(field=>field.disabled=true);
  const cancel=document.getElementById('account-send-cancel');cancel.disabled=true;
  setSendStatus('Envoi de la demande en cours…');
  let deliveryFinished=false,couldHaveBeenSent=false;
  try{
    const token=await auth.currentUser?.getIdToken();
    if(!token)throw new Error('Votre session a expiré. Reconnectez-vous au CRM avant d’envoyer le formulaire.');
    const html=`<div style="font-family:Arial,sans-serif;white-space:pre-line;line-height:1.6">${esc(text).replace(/\n/g,'<br>')}</div>`;
    couldHaveBeenSent=true;
    const r=await fetch(SEND,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({mailKind:'account-invitation',senderMode:'both',bccRecipients:[email],subject,textContent:text,htmlContent:html,attachments:[],clientIds:client?.id?[client.id]:[]})});
    const result=await r.json().catch(()=>null);
    if(result&&typeof result.success==='boolean')deliveryFinished=true;
    if(r.status===401){deliveryFinished=true;throw new Error('Votre session a expiré. Reconnectez-vous au CRM avant d’envoyer le formulaire.');}
    if(!r.ok||!result?.success)throw new Error(result?.error||'Échec de l’envoi.');
    formSent=true;
    sendingForm=false;
    closeDialog();
    showConfirmation(email,result.sentCopy);
  }catch(e){
    console.error(e);
    setSendStatus(couldHaveBeenSent&&!deliveryFinished
      ? 'L’envoi n’a pas pu être confirmé. Vérifiez l’historique ou les messages envoyés avant de réessayer.'
      : (e.message||'Impossible d’envoyer le formulaire.'),true);
  }finally{
    sendingForm=false;
    fields.forEach(field=>field.disabled=formSent);
    cancel.disabled=false;
    btn.disabled=formSent;
    btn.textContent=formSent?'Demande envoyée ✓':'Envoyer au client';
  }
}

function injectButtons(){
  const toolbar=document.querySelector('.crm-toolbar');if(toolbar&&!document.getElementById('btn-send-account-form')){const b=document.createElement('button');b.id='btn-send-account-form';b.type='button';b.className='btn-primary-gold';b.style.cssText='width:auto!important;max-width:max-content!important;flex:0 0 auto!important;display:inline-flex!important;align-items:center;justify-content:center;white-space:nowrap;padding:.72rem 1.15rem!important';b.textContent='✉ Envoyer ouverture / mise à jour';b.onclick=()=>openDialog(null);toolbar.insertBefore(b,toolbar.children[1]||null)}
  const footer=document.querySelector('#client-modal .modal-footer');if(footer&&!document.getElementById('btn-send-account-form-client')){const b=document.createElement('button');b.id='btn-send-account-form-client';b.type='button';b.className='filter-btn';b.textContent='✉ Envoyer ouverture / mise à jour';b.onclick=()=>openDialog(currentClient());footer.insertBefore(b,footer.firstChild)}
}
function init(){
  injectStyles();ensureDialog();ensureConfirmation();injectButtons();
  onSnapshot(collection(db,'clients'),s=>{clients=[];s.forEach(d=>clients.push({...d.data(),id:d.id}));injectButtons();const overlay=document.getElementById('account-send-overlay');if(overlay?.style.display==='flex'&&document.getElementById('account-send-type')?.value==='mise_a_jour')syncDialogClient()})
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
