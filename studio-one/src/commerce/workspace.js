import {localStorage,sessionStorage} from '../../../shared/lrf-3d/demo-session.js';
import {DRAFT_KEY,TRANSFER_KEY} from './guided.js';
import {ACTIVE_ID,CURRENT_KEY,SAVED_KEY,QUOTE_KEY,QUOTE_CONTEXT,FLOW_KEY,clone,readStored,checkedProject} from './flow.js';
import {projectRequest} from './client.js';
import {projectSignature,reconcileProject} from './project-sync.js';
import {createProjectAccountSync} from '../../../shared/lrf-3d/commerce/project-account-sync.js';
import {normalizeProjectOwner} from '../../../shared/lrf-3d/commerce/project-storage.js';
import {projectCardMarkup,projectPlan,validThumbnail} from './project-card.js';
import {bathroomProjectFields,readBathroomProjectDetails,projectDisplayTitle,finalCustomerName} from '../../../shared/lrf-3d/commerce/randal-project-details.js';
import {mountSharedProjectHistory,sharedProjectHistoryMarkup,verifiedProjectKey} from '../../../shared/lrf-3d/commerce/randal-project-history.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=> 'project-'+crypto.randomUUID();
export function readProjects(storage=localStorage){const rows=readStored(storage,SAVED_KEY,[]);return Array.isArray(rows)?rows:[];}
export function putProject(record,storage=localStorage){
 const {projectDetails,serverCopy,...plain}=record;
 const {projectDetails:serverDetails,...plainCopy}=serverCopy||{};
 const all=readProjects(storage),i=all.findIndex(p=>p.id===record.id);
 if(i>=0)all.splice(i,1);
 all.unshift({...plain,...(serverCopy?{serverCopy:plainCopy}:{})});storage.setItem(SAVED_KEY,JSON.stringify(all));return record;
}
function checked(data,kind){if(kind==='house'){if(data?.schema!==2||!data.rooms||!data.layout||!data.exterior)throw Error('Fichier de maison incompatible.');return clone(data);}return checkedProject(data);}
export function portableProject(record){const {ownerKey,account,serverCopy,legacyId,conflict,deletedOnAccount,pendingSync,projectDetails,...portable}=clone(record);return {format:'lrf-project',version:1,variant:VARIANT,record:{...portable,status:'draft',revision:0,remote:false,dirty:true}};}
const VARIANT='studio-one';
const randalProjectTools=!VARIANT.startsWith('neobath-');
export function createWorkspace({getProject,onOpen=()=>{},onUpdate=null,onLock=()=>{},status=()=>{},kind='bathroom',getThumbnail=()=>null,onDeletedActive=()=>{},readonly=()=>false,onPublicCompositions=null,onNewProject=null,getOrderRows=null,getOrderSnapshot=null}){
 let account=globalThis.LRF_VERIFIED_IDENTITY||null,lastFingerprint='',starting=false,disposed=false,suspended=false;
 let scope={owner:'',id:0,adviser:''}, target=null, canAdvise=false, cloudTimer;
 const privateDetails=new Map();
 function withPrivateDetails(record){
  const details=ready()?privateDetails.get(record.id):null;
  return {...record,...(details?.record?{projectDetails:details.record}:{}),...(record.serverCopy&&details?.serverCopy?{serverCopy:{...record.serverCopy,projectDetails:details.serverCopy}}:{})};
 }
 function writeProject(record){
  if(randalProjectTools&&ready()&&(record.ownerKey||'')===owner()){
   const prev=privateDetails.get(record.id)||{};
   privateDetails.set(record.id,{
    record:Object.hasOwn(record,'projectDetails')?record.projectDetails:prev.record,
    serverCopy:record.serverCopy?(Object.hasOwn(record.serverCopy,'projectDetails')?record.serverCopy.projectDetails:prev.serverCopy):undefined
   });
  }
  return putProject(record);
 }
 const owner=()=>scope.owner;
 const realOwner=()=>!account?.isAdmin&&account?.known&&!account?.pending&&!account?.error&&(account.client?.randalAllowed??account.randalAllowed)!==false?normalizeProjectOwner(account.client?.codeClient):'';
 const ready=()=>!readonly()&&!disposed&&(scope.adviser?!!target&&canAdvise&&account?.known&&!account?.pending&&!account?.error:!!realOwner()&&scope.owner===realOwner());
 const all=()=>readProjects().filter(r=>(r.ownerKey||'')===owner()).map(withPrivateDetails);
 const read=id=>all().find(r=>r.id===id);
 const erase=id=>{localStorage.setItem(SAVED_KEY,JSON.stringify(readProjects().filter(row=>row.id!==id)));privateDetails.delete(id);if(localStorage.getItem(ACTIVE_ID)===id)forgetActive();};
 const adviserKey=VARIANT+':adviser-target';
 function rememberTarget(value){try{if(value)sessionStorage.setItem(adviserKey,JSON.stringify({code:value.code,expires:Date.now()+3600000}));else sessionStorage.removeItem(adviserKey);}catch{}}
 function savedTarget(){try{const row=JSON.parse(sessionStorage.getItem(adviserKey)||'null');return row?.expires>Date.now()&&normalizeProjectOwner(row.code)||'';}catch{return '';}}
 const projectCall=(action,body,epoch=scope)=>projectRequest(action,{...body,...(randalProjectTools?{detailsVersion:1}:{}),...(epoch.adviser?{adviserClientCode:epoch.adviser}:{})});
 const cloud=createProjectAccountSync({request:projectCall,scope:()=>scope,ready,list:all,erase,read,write:writeProject,reconcile:reconcileProject,signature:projectSignature,show:()=>{lock();}});
 const active=()=>all().find(p=>p.id===localStorage.getItem(ACTIVE_ID))||null;
 const sameKind=r=>(r?.kind||'bathroom')===kind;
 const locked=()=>readonly()||sameKind(active())&&['validated','sending'].includes(active()?.status);
 function lock(){const r=active();document.body.classList.toggle('project-validated',locked());onLock(locked(),r);renderBadge();}
 const style=document.createElement('style');style.textContent=`.lrf-project-dialog{width:720px;max-width:calc(100% - 24px);max-height:calc(100dvh - 24px);overflow:auto;padding:clamp(20px,4vw,36px);border:1px solid #d9d3c5;border-radius:18px;background:#fffef9;color:#29382f;box-shadow:0 30px 100px #1d2c2644}.lrf-project-dialog::backdrop{background:#16261e88;backdrop-filter:blur(6px)}.lrf-project-dialog h2{font:400 30px/1.1 Georgia,serif;margin:10px 0 20px}.lrf-project-dialog h3{font:600 12px Arial,sans-serif;text-transform:uppercase;letter-spacing:1.5px;margin:26px 0 12px}.lrf-project-dialog p{font:13px/1.6 Arial,sans-serif}.lrf-project-dialog label{display:grid;gap:7px;font:500 12px Arial,sans-serif;margin:15px 0}.lrf-project-dialog input{box-sizing:border-box;width:100%;min-height:45px;padding:11px;border:1px solid #cbcfc2;border-radius:8px;background:white;color:#28342d;font:14px Arial,sans-serif}.lrf-project-dialog button,.lrf-project-dialog .file-button{display:inline-flex;justify-content:center;align-items:center;min-height:42px;box-sizing:border-box;padding:10px 13px;margin:0;border:1px solid #cfd1c5;border-radius:8px;background:#fffef9;color:#29382f;font:600 12px Arial,sans-serif;cursor:pointer}.lrf-project-dialog .primary{background:#28493f;color:white;border-color:#28493f}.lrf-project-dialog .danger{background:#963f30;color:white;border-color:#963f30}.lrf-dialog-actions{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:20px}.lrf-project-close{float:right;background:transparent!important;border:0!important;font-size:24px!important}.lrf-project-row{display:grid;grid-template-columns:1fr auto;gap:12px;padding:18px;margin:10px 0;border:1px solid #d9d8c9;border-left:4px solid #b79561;border-radius:12px;background:#f8f5ed}.lrf-project-row.validated{background:#edf3ed;border-color:#ccd9cd;border-left-color:#3c765b}.lrf-project-row small{display:block;margin-top:6px;color:#697166;font:11px/1.5 Arial,sans-serif}.lrf-project-row strong{font:600 14px Arial,sans-serif;overflow-wrap:anywhere}.lrf-project-actions{display:flex;gap:6px;flex-wrap:wrap;align-content:center;max-width:260px}.lrf-project-row .remove{color:#963f30}.lrf-dialog-message{color:#915334;min-height:20px}.lrf-project-badge{font:11px/1.5 Arial,sans-serif;padding:8px 12px;border-radius:8px;background:#f0ecdf;color:#59604f;display:block;margin:10px 0}.lrf-project-badge.validated{background:#e4efe5;color:#28543a}.lrf-admin-send{width:100%;min-height:45px;border:1px solid #bbb69f;border-radius:9px;background:#f7f3e8;color:#2b4437;padding:12px;font:600 12px Arial,sans-serif;margin:16px 0 8px;cursor:pointer}.lrf-project-fields{display:grid;grid-template-columns:1fr 1fr;gap:0 16px}@media(max-width:620px){.lrf-project-row{grid-template-columns:1fr}.lrf-project-actions{max-width:none}.lrf-project-fields{grid-template-columns:1fr}.lrf-project-dialog h2{font-size:26px}}`;
 style.textContent+=`.lrf-project-dialog{width:960px}.lrf-project-row{grid-template-columns:128px minmax(0,1fr) auto;align-items:center;padding:16px}.lrf-project-visual{align-self:stretch;min-height:110px;display:grid;place-items:center;overflow:hidden;border-radius:8px;background:#e9e5da}.lrf-project-visual img{width:100%;height:100%;min-height:110px;max-height:180px;object-fit:contain}.lrf-project-information>strong{display:block;margin:8px 0 3px}.lrf-project-status{display:inline-block;padding:5px 8px;border-radius:6px;background:#ece0c7;color:#785824;font:600 10px Arial,sans-serif}.lrf-project-status.is-validated{background:#cee3d2;color:#25553d}.lrf-project-amount{display:block;margin-top:10px;font:600 18px Arial,sans-serif}.lrf-project-actions{max-width:248px}@media(max-width:620px){.lrf-project-row{grid-template-columns:88px minmax(0,1fr);padding:12px}.lrf-project-actions{grid-column:1/-1;max-width:none}.lrf-project-amount{font-size:17px}.lrf-project-visual img{max-height:150px}.lrf-project-dialog{padding:18px}}`;
 style.textContent+='.lrf-project-dialog textarea[data-order-comment]{box-sizing:border-box;width:100%;min-height:90px;padding:11px;border:1px solid #cbcfc2;border-radius:8px;background:white;color:#28342d;font:14px Arial,sans-serif;resize:vertical}';
 style.textContent+='@media print{.lrf-admin-send,.lrf-project-dialog{display:none!important}}';document.head.append(style);
 const adviserStyle=document.createElement('style');adviserStyle.textContent=`
 #lrf-adviser-rail{position:fixed;z-index:1400;bottom:max(12px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);width:max-content;max-width:calc(100% - 24px);box-sizing:border-box;padding:.6rem .8rem;border:1px solid #d5b474;border-radius:12px;background:#fff2d6;color:#42341b;font:600 .9rem/1.35 system-ui;display:flex;justify-content:center;align-items:center;gap:.45rem .8rem;flex-wrap:wrap;text-align:center;box-shadow:0 6px 20px #0003}
 #lrf-adviser-rail button{min-height:44px;background:#493921;color:#fff4db;border:0;border-radius:7px;padding:0 12px;font:inherit;cursor:pointer}
 #lrf-adviser-rail[hidden],#lrf-adviser-start[hidden]{display:none}

 #lrf-adviser-start{background:#e8c984;color:#302410;border:1px solid #dcb661;font-weight:750}
 .lrf-adviser-results{display:grid;gap:8px;margin:12px 0}
 .lrf-project-dialog .lrf-adviser-candidate{width:100%;display:flex;justify-content:space-between;align-items:center;text-align:left;gap:12px;min-height:48px;line-height:1.35}
 .lrf-adviser-candidate small,.lrf-adviser-confirm small{display:block;color:#546153;overflow-wrap:anywhere}
 .lrf-adviser-candidate span{min-width:0;overflow-wrap:anywhere}
 .lrf-adviser-disabled{background:#f2eee5;border:1px solid #e4dac3;border-radius:8px;padding:8px 11px;color:#43463a}
 .lrf-adviser-disabled em{font-size:.77rem;flex:none;color:#614713;background:#f9e4b7;padding:3px 6px;border-radius:5px;font-style:normal}
 .lrf-adviser-project-controls{display:grid;grid-template-columns:2fr 1fr 1fr;gap:10px;align-items:end;margin:12px 0}
 .lrf-project-dialog .lrf-adviser-project-controls label{min-width:0;margin:0}
 .lrf-project-dialog .lrf-adviser-project-controls input,.lrf-project-dialog .lrf-adviser-project-controls select{box-sizing:border-box;width:100%;margin-top:5px;border:1px solid #b1b8aa;background:#fffdf8;color:#27372e;border-radius:8px;min-height:44px;padding:8px;font-size:16px}
 .lrf-adviser-project-status{margin:8px 0;color:#435148;font-weight:650}
 .lrf-adviser-project-directory{display:grid;gap:1px}
 .lrf-project-dialog:has([data-adviser-project-directory]) h2{margin-bottom:5px}
 .lrf-bathroom-project-fields{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:start;gap:14px}
 .lrf-project-private-options{margin:12px 0;border:1px solid #d5dacd;border-radius:9px;padding:0 12px}
 .lrf-project-private-options>summary{cursor:pointer;min-height:44px;padding:12px 0;font:650 13px/1.5 Arial,sans-serif}
 @media(max-width:620px){.lrf-bathroom-project-fields{grid-template-columns:1fr;gap:0}}
 .lrf-shared-project-filters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:12px;align-items:end}
 .lrf-project-dialog .lrf-shared-project-filters label{margin:6px 0}
 .lrf-project-dialog .lrf-shared-project-filters select{min-height:45px;padding:8px;width:100%;border:1px solid #cbcfc2;border-radius:8px;background:#fff;color:#29382f}
 .lrf-shared-project-list{list-style:none;padding:0;display:grid;gap:8px}
 .lrf-shared-project-row{display:flex;justify-content:space-between;gap:12px;padding:12px;border:1px solid #d5dacd;border-radius:10px;background:#f8f6ed}
 .lrf-shared-project-row>div{display:grid;gap:5px;align-content:start;min-width:0;overflow-wrap:anywhere}
 .lrf-shared-project-row span{color:#516258;font-size:.81rem}
 .lrf-shared-project-origin{max-width:38%;text-align:right}
 .lrf-project-dialog button[hidden]{display:none}
 @media(max-width:620px){.lrf-shared-project-filters{grid-template-columns:1fr}.lrf-shared-project-row{flex-wrap:wrap}.lrf-shared-project-origin{max-width:none;text-align:left}}
 .lrf-adviser-account{margin:0 0 14px;color:#516258;overflow-wrap:anywhere}
 .lrf-adviser-create{display:flex;margin:0 0 12px}.lrf-project-dialog .lrf-adviser-create button{min-height:44px}
 @media(max-width:620px){.lrf-adviser-create button{width:100%}}
 .lrf-adviser-views{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0}
 .lrf-project-dialog .lrf-adviser-views button[aria-pressed=true]{background:#28493f;color:white;border-color:#28493f}
 .lrf-adviser-tools{border-top:1px solid #e3ded2;margin-top:12px;padding-top:8px}
 .lrf-adviser-tools summary,.lrf-adviser-card-tools summary{cursor:pointer;min-height:44px;display:list-item;padding:12px 3px;box-sizing:border-box;font:600 13px Arial,sans-serif}
 .lrf-adviser-card-tools>div{display:flex;gap:6px;flex-wrap:wrap}
 .lrf-adviser-project-directory h3{margin:14px 0 3px;color:#516258}
 .lrf-adviser-project-directory .lrf-project-actions{align-items:center}
 .lrf-adviser-project-directory .lrf-project-actions>.primary{min-height:44px}
 .lrf-adviser-tools .lrf-dialog-actions{justify-content:flex-start;margin:5px 0}
 .lrf-project-dialog[data-randal-adviser]{background:#fffdfa;color:#292722;border-color:#d8d0c0}
 .lrf-project-dialog[data-randal-adviser] h2{color:#25231f;margin-bottom:8px}.lrf-project-dialog[data-randal-adviser] h3,.lrf-project-dialog[data-randal-adviser] .lrf-adviser-account,.lrf-project-dialog[data-randal-adviser] .lrf-adviser-project-status{color:#3f382f}
 .lrf-project-dialog[data-randal-adviser] p,.lrf-project-dialog[data-randal-adviser] small,.lrf-project-dialog[data-randal-adviser] summary{color:#554b40}
 .lrf-adviser-directory-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}
 .lrf-adviser-directory-head .lrf-adviser-account{margin:0;min-width:0;font:700 14px/1.45 Arial,sans-serif}
 .lrf-adviser-directory-head .lrf-adviser-account span{display:inline-block;margin-left:4px;padding:2px 6px;border:1px solid #d5c7ae;border-radius:4px;color:#62513a;font-weight:600}
 .lrf-adviser-directory-head .lrf-adviser-create{gap:7px;flex-wrap:wrap;margin:0}
 .lrf-project-dialog[data-randal-adviser] button,.lrf-project-dialog[data-randal-adviser] .file-button,.lrf-project-dialog[data-randal-adviser] input,.lrf-project-dialog[data-randal-adviser] select{background:#fffdf9;color:#292722;border-color:#d5c8b3}
 .lrf-project-dialog[data-randal-adviser] button.primary,.lrf-project-dialog[data-randal-adviser] .lrf-adviser-views button[aria-pressed=true]{background:#292722;color:#fffdfa;border-color:#292722}
 .lrf-project-dialog[data-randal-adviser] :is(button,input,select,summary):focus-visible{outline:2px solid #987641;outline-offset:3px}
 .lrf-project-dialog[data-randal-adviser] .lrf-project-row{background:#f8f5ee;border-color:#ddd3bf;border-left-color:#ac8b52}
 .lrf-project-dialog[data-randal-adviser] .lrf-project-row.validated{background:#f5f2eb;border-color:#d9cebb;border-left-color:#726453}
 .lrf-project-dialog[data-randal-adviser] .lrf-project-visual{background:#eee9df}
 .lrf-project-dialog[data-randal-adviser] .lrf-project-status,.lrf-project-dialog[data-randal-adviser] .lrf-project-status.is-validated{background:#eee5d5;color:#5a472d}
 .lrf-adviser-project-origin{display:inline-block;width:fit-content;margin-top:8px;padding:3px 7px;border-radius:4px;border:1px solid #d9cdb7;color:#62513a;background:#fffdfa;font:650 11px/1.2 Arial,sans-serif}
 .lrf-adviser-lookup-filters{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:12px}
 .lrf-adviser-lookup-filters input{min-height:44px}
 @media(max-width:620px){.lrf-adviser-lookup-filters{grid-template-columns:1fr;gap:0}}
 .lrf-adviser-project-summary .lrf-project-visual>span{padding:8px;text-align:center;color:#554b40;font-size:.75rem}
 .lrf-adviser-project-sync{margin:12px 0;padding:7px 10px;background:#f8f4ec;border:1px solid #e6dece;border-radius:6px}
 .lrf-project-dialog[data-randal-adviser] .lrf-adviser-project-controls{grid-template-columns:repeat(3,minmax(0,1fr))}
 @media(max-width:620px){.lrf-project-dialog[data-randal-adviser] .lrf-adviser-project-controls{grid-template-columns:repeat(2,minmax(0,1fr))}.lrf-adviser-directory-head,.lrf-adviser-directory-head .lrf-adviser-create{width:100%}.lrf-adviser-directory-head .lrf-adviser-create .primary{width:auto;flex:1}.lrf-adviser-project-summary .lrf-project-actions{grid-column:1/-1}}

 @media(max-width:620px){.lrf-adviser-project-directory .lrf-project-actions>.primary{flex:1}.lrf-adviser-project-directory .lrf-project-row{margin:5px 0}}
 @media(max-width:620px){.lrf-adviser-project-controls{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.lrf-adviser-project-controls label:first-child{grid-column:1/-1}}
 @media(max-width:420px){.lrf-project-dialog .lrf-adviser-candidate{flex-wrap:wrap;gap:5px}}
 `;document.head.append(adviserStyle);
 const dialog=document.createElement('dialog');dialog.className='lrf-project-dialog';dialog.id='lrf-project-workspace';dialog.setAttribute('aria-label','Gestion des projets');document.body.append(dialog);
 let cancelModal=null,modalVersion=0,transmittingOrder=false;
 function closeModal(){if(transmittingOrder)return;modalVersion++;dialog.close();cancelModal?.();cancelModal=null;}
 function clearPrivateDialog(){
  if(!dialog.querySelector('.lrf-bathroom-project-fields,.lrf-adviser-project-directory,[data-project-groups],.lrf-shared-project-list'))return;
  if(dialog.open)closeModal();
  if(!dialog.open)dialog.replaceChildren();
 }
 dialog.addEventListener('cancel',e=>{e.preventDefault();closeModal();});
 function modal(title,content){if(dialog.open)closeModal();modalVersion++;delete dialog.dataset.randalAdviser;dialog.innerHTML='<button class="lrf-project-close" aria-label="Fermer">×</button><h2>'+esc(title)+'</h2>'+content+'<p class="lrf-dialog-message" role="status" aria-live="polite"></p>';dialog.querySelector('.lrf-project-close').onclick=closeModal;dialog.showModal();}
 function message(s){dialog.querySelector('.lrf-dialog-message').textContent=s;}
 function fields(record,importing=false){if(randalProjectTools&&kind==='bathroom'&&record.kind!=='house')return bathroomProjectFields(record,esc,{importing,privateEnabled:ready()});return '<label>Nom du projet<input name="title" maxlength="120" required value="'+esc(record.title||'Mon projet RANDAL')+'"></label><div class="lrf-project-fields"><label>Nom du client / chantier<input name="name" maxlength="160" '+(importing?'':'required')+' value="'+esc(record.customer?.name||'')+'"></label><label>E-mail du client<input name="email" type="email" maxlength="254" value="'+esc(record.customer?.email||'')+'"></label><label>Téléphone<input name="telephone" type="tel" maxlength="40" value="'+esc(record.customer?.telephone||'')+'"></label><label>Référence chantier<input name="site" maxlength="200" value="'+esc(record.customer?.site||record.data?.siteReference||'')+'"></label></div>';}
 function editDetails(record,{importing=false}={}){return new Promise(resolve=>{modal(importing?'Nommer le projet à importer':'Enregistrer le projet','<p>'+ (importing?'Une nouvelle copie sera créée. Le projet d’origine reste conservé.':'Le même dossier suit votre composition, de la sélection à l’atelier 3D.')+'</p><form>'+fields(record,importing)+'<div class="lrf-dialog-actions"><button type="button" data-cancel>Annuler</button><button class="primary" type="submit">'+(importing?'Importer ce projet':'Enregistrer')+'</button></div></form>');cancelModal=()=>resolve(null);dialog.querySelector('[data-cancel]').onclick=closeModal;const form=dialog.querySelector('form');form.addEventListener('invalid',e=>{const panel=e.target.closest('details');if(panel)panel.open=true;},true);form.onsubmit=e=>{e.preventDefault();const f=new FormData(e.target),result=randalProjectTools&&kind==='bathroom'&&record.kind!=='house'?readBathroomProjectDetails(record,f):{...record,title:String(f.get('title')||'').trim(),customer:Object.fromEntries(['name','email','telephone','site'].map(k=>[k,String(f.get(k)||'').trim()]))};if(!result?.title)return;cancelModal=null;dialog.close();resolve(result);};});}
 function renderBadge(){let badge=document.querySelector('#lrf-project-badge');if(!badge){const anchor=document.querySelector('.studio-commerce')||document.querySelector('#quote-private')||document.querySelector('#house-toolbar');if(!anchor)return;badge=document.createElement('div');badge.id='lrf-project-badge';badge.className='lrf-project-badge';anchor.after(badge);}const r=active();badge.hidden=!r&&!readonly();badge.classList.toggle('validated',readonly()||r?.status==='validated');badge.innerHTML=readonly()?'Composition Le Roy FACTORY · lecture seule':r?(r.number?'<span translate="no">'+esc(r.number)+'</span>':'Projet local')+' · '+(r.status==='validated'?'Validé · lecture seule':r.status==='sending'?'Commande en cours de transmission':(r.remote&&!r.dirty?'Enregistré sur votre compte LRF':r.conflict?'Deux versions · ouvrez Mes projets':r.dirty?'Synchronisation en attente':'Enregistré sur cet appareil'))+(r.customer?.name?' · <span translate="no">'+esc(r.customer.name)+'</span>':''):'';}
 function fingerprint(data){return JSON.stringify(data);}
 function checkpoint({create=true,capture=false}={}){
  if(readonly())return null;if(suspended)return null;if(starting||disposed||locked())return active();const data=getProject();if(!data)return active();const fp=fingerprint(data),old=active();if(old&&!sameKind(old))return null;if(old&&fp===lastFingerprint&&(!capture||validThumbnail(old.thumbnail)))return old;if(!old&&!create)return null;
  const nextThumbnail=(()=>{try{return validThumbnail(getThumbnail());}catch{return null;}})();
  if(old&&fp===lastFingerprint&&!nextThumbnail)return old;
  const now=new Date().toISOString(),record={...(old||{}),ownerKey:old?.ownerKey||owner(),id:old?.id||uid(),number:old?.number||'LOCAL-'+new Date().toISOString().slice(0,10).replaceAll('-','')+'-'+crypto.randomUUID().slice(0,8).toUpperCase(),kind,title:data.title||data.name||'Mon projet RANDAL',customer:old?.customer||{name:'',email:'',telephone:'',site:data.siteReference||''},...(!old&&randalProjectTools&&kind==='bathroom'?{projectDetails:{referenceAsTitle:true}}:{}),date:now,updatedAt:now,createdAt:old?.createdAt||now,status:'draft',revision:old?.revision||0,dirty:!!owner(),remote:old?.remote===true,data:checked(data,kind),thumbnail:nextThumbnail||old?.thumbnail||null};
  writeProject(record);localStorage.setItem(ACTIVE_ID,record.id);if(kind==='bathroom')localStorage.setItem(CURRENT_KEY,JSON.stringify(data));lastFingerprint=fp;renderBadge();return record;
 }
 async function save({prompt=true,details=null}={}){const epoch=scope;let r=checkpoint({capture:true});if(!r){status('Choisissez d’abord votre meuble ou un plan.');return null;}if(locked()){status('Projet validé : dupliquez-le pour le modifier.');return r;}if(prompt||details&&randalProjectTools&&kind==='bathroom'){const hasPrivate=details?.has('followedBy');const edited=details?readBathroomProjectDetails(r,details):await editDetails(r);if(!edited||scope!==epoch||((epoch.adviser||hasPrivate)&&!ready()))return null;r={...edited,dirty:!!owner(),ownerKey:owner()};if(kind==='bathroom'){r.data.title=r.title;r.data.siteReference=r.customer.site;}else{r.data.name=r.title;r.data.client=r.customer.name;}writeProject(r);localStorage.setItem(ACTIVE_ID,r.id);lastFingerprint='';starting=true;try{await (onUpdate||onOpen)(r.data,r.id,r);}finally{starting=false;}}else if(account?.client&&!r.ownerKey){r.ownerKey=owner();writeProject(r);}
  const saved=await cloud.push(r);if(saved&&!saved.dirty){status('Projet enregistré sur votre compte LRF.');lock();return saved;}status(owner()?'Projet enregistré sur cet appareil · synchronisation en attente.'+(randalProjectTools&&r.projectDetails?' Les coordonnées privées sont conservées seulement après synchronisation.':''):'Projet enregistré sur cet appareil.');lock();return r;
 }
 function download(r){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(portableProject(r),null,2)],{type:'application/json'}));a.href=url;a.download=(r.number||'projet-randal')+'.lrf3d.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 function forgetActive(){suspended=true;for(const key of [ACTIVE_ID,CURRENT_KEY,QUOTE_KEY,QUOTE_CONTEXT,FLOW_KEY,DRAFT_KEY,TRANSFER_KEY])localStorage.removeItem(key);lock();onDeletedActive();}
 async function refreshCloud(){await cloud.refresh();lock();return all();}

 async function open(r){checkpoint();suspended=false;localStorage.setItem(ACTIVE_ID,r.id);lastFingerprint=JSON.stringify(r.data);starting=true;try{const data=checked(r.data,r.kind);if(randalProjectTools&&r.kind==='bathroom'){if(r.customer?.site)data.siteReference=r.customer.site;if(r.title)data.title=r.title;}await onOpen(data,r.id,r);}finally{starting=false;}lock();dialog.close();}
 async function duplicate(r){checkpoint();const copy={...clone(r),id:uid(),title:r.title+' · copie',number:'LOCAL-'+crypto.randomUUID().slice(0,8).toUpperCase(),status:'draft',revision:0,remote:false,dirty:false,ownerKey:owner(),date:new Date().toISOString(),updatedAt:new Date().toISOString()};delete copy.projectDetails;delete copy.validatedAt;delete copy.orderMessageId;delete copy.serverCopy;delete copy.conflict;if(copy.kind==='house')copy.data.name=copy.title;else copy.data.title=copy.title;writeProject(copy);await open(copy);void cloud.push({...copy,dirty:!!owner()});status('Copie créée. Le projet validé est conservé.');}
 async function remove(r){modal('Supprimer définitivement ce projet ?',`<p><strong translate="no">${esc(r.title)}</strong> · ${esc(r.number)}</p><p>Cette suppression est définitive. Une fois le projet effacé, il sera impossible de revenir en arrière.</p><div class="lrf-dialog-actions"><button data-cancel>Conserver le projet</button><button class="danger" data-confirm>Supprimer définitivement</button></div>`);dialog.querySelector('[data-cancel]').onclick=()=>showProjects(false);dialog.querySelector('[data-confirm]').onclick=async e=>{e.target.disabled=true;try{if(r.status!=='draft'||scope.adviser)throw Error('Ce projet ne peut pas être supprimé dans ce mode.');if(!await cloud.remove(r))return;erase(r.id);lock();showProjects(false);}catch(err){message(err.message);e.target.disabled=false;}};}
 const projectSearchText=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const projectDate=row=>Date.parse(row.updatedAt||row.date||row.createdAt)||0;
 async function showAdviserProjects(refresh){
  if(!ready()||!scope.adviser||!target)return;
  const epoch=scope;
  modal('Projets du client',`<div class="lrf-adviser-directory-head"><p class="lrf-adviser-account" translate="no">${esc(target.store)} <span>${esc(target.code)}</span></p>
   <div class="lrf-adviser-create">${onNewProject?'<button type="button" class="primary" data-adviser-new-project>Nouveau projet</button>':''}<button type="button" data-adviser-refresh>Actualiser</button></div></div>
   <p class="lrf-adviser-project-sync" data-adviser-sync role="status" aria-live="polite"></p>
   <div class="lrf-adviser-views" aria-label="État des projets"><button type="button" data-adviser-view="" aria-pressed="true" autofocus>Tous</button><button type="button" data-adviser-view="draft" aria-pressed="false">En cours</button><button type="button" data-adviser-view="validated" aria-pressed="false">Validés</button></div>
   <details class="lrf-adviser-tools"><summary>Rechercher ou trier</summary><form class="lrf-adviser-project-controls">
    <label>Rechercher un projet<input data-adviser-project-search type="search" placeholder="Réf. chantier, numéro ou ancien titre" maxlength="160" autocomplete="off"></label>
    <label>Suivi par<input data-adviser-followed-by type="search" maxlength="120" autocomplete="off"></label>
    <label>Client final<input data-adviser-final-customer type="search" maxlength="120" autocomplete="off"></label>
    <label>Source<select data-adviser-source><option value="">Tous les configurateurs</option><option value="studio-one">STUDIO ONE</option><option value="randal-general">Catalogue général</option></select></label>
    <label>Trier par date<select data-adviser-project-sort><option value="desc">Plus récents</option><option value="asc">Plus anciens</option></select></label>
    <button type="submit">Appliquer les filtres</button>
   </form></details>
   <p class="lrf-adviser-project-status" data-adviser-project-status role="status" aria-live="polite"></p>
   <div class="lrf-adviser-project-directory" data-adviser-project-directory></div>
   <div class="lrf-dialog-actions"><button type="button" data-adviser-more hidden>Afficher la suite</button></div>
   <details class="lrf-adviser-tools"><summary>Autres actions</summary><div class="lrf-dialog-actions"><label class="file-button">Importer un projet<input type="file" accept=".json" hidden data-adviser-import></label></div><p>Un brouillon non synchronisé se récupère sur l’appareil d’origine, depuis le compte du client.</p></details>
   <div class="lrf-dialog-actions"><button type="button" data-adviser-exit>Quitter le dossier client</button></div>`);
  dialog.dataset.randalAdviser='true';
  const version=modalVersion,$=selector=>dialog.querySelector(selector);
  const search=$('[data-adviser-project-search]'),sort=$('[data-adviser-project-sort]'),source=$('[data-adviser-source]'),
   followedBy=$('[data-adviser-followed-by]'),finalCustomer=$('[data-adviser-final-customer]'),list=$('[data-adviser-project-directory]'),
   summary=$('[data-adviser-project-status]'),refreshBtn=$('[data-adviser-refresh]'),sync=$('[data-adviser-sync]'),more=$('[data-adviser-more]'),
   views=[...dialog.querySelectorAll('[data-adviser-view]')];
  const current=()=>dialog.open&&modalVersion===version&&scope===epoch&&ready()&&!!scope.adviser;
  const newProject=$('[data-adviser-new-project]');
  if(newProject)newProject.onclick=async()=>{
   const actor=adviserActor, identityEpoch=adviserIdentityEpoch;
   const canStart=()=>current()&&adviserReady()&&target?.code===epoch.adviser&&actor===adviserActor&&identityEpoch===adviserIdentityEpoch;
   if(!canStart()||newProject.disabled)return;
   newProject.disabled=true;
   try{await finish();if(!canStart())return;closeModal();suspended=false;lastFingerprint='';onNewProject();lock();}
   catch(error){if(current())message(error.message||'Impossible de démarrer le projet.');else status(error.message||'Impossible de démarrer le projet.');}
   finally{newProject.disabled=false;}
  };
  const labels={'studio-one':'STUDIO ONE','randal-general':'Catalogue général'};
  let loaded=false,statusKey='',pageCursor='',busy=false,requestId=0;
  let liveFilter={},sharedRows=new Map();
  const isValidated=row=>row.status==='validated';
  function paintProjects(){
   if(!current())return;
   const q=projectSearchText(search.value),seeking=q.split(' ').filter(Boolean);
   const scoped=new Map(sharedRows);
   for(const row of all()){const key=verifiedProjectKey({id:row.id,variant:VARIANT});if(key)scoped.set(key,{...row,variant:VARIANT,inWorkspace:true});}
   const advisorFilter=projectSearchText(followedBy.value),contactFilter=projectSearchText(finalCustomer.value);
   const rows=[...scoped.values()].filter(row=>{
    if((statusKey&&(statusKey==='validated'? !isValidated(row):isValidated(row)))||(source.value&&source.value!==row.variant))return false;
    const tracker=row.projectDetails?.followedBy||row.followedBy||'', contact=finalCustomerName(row)||row.finalCustomerName||row.customer?.name||'';
    if(advisorFilter&&!projectSearchText(tracker).includes(advisorFilter)||contactFilter&&!projectSearchText(contact).includes(contactFilter))return false;
    if(!q)return true;
    const fields=[row.title,row.number,row.siteReference,row.customer?.name,row.customer?.site,row.data?.siteReference,row.data?.client,row.data?.name,tracker,contact].map(projectSearchText);
    const details=fields.join(' ');
    return seeking.every(token=>details.includes(token))||fields[1].replace(/ /g,'').includes(q.replace(/ /g,''));
   }).sort((a,b)=>Number(isValidated(a))-Number(isValidated(b))||(projectDate(a)-projectDate(b))*(sort.value==='asc'?1:-1)||String(a.title).localeCompare(String(b.title),'fr'));
   list.replaceChildren();
   summary.textContent=rows.length?rows.length+' projet'+(rows.length===1?'':'s')+' affiché'+(rows.length===1?'':'s'):!loaded?'Chargement des projets…':q||advisorFilter||contactFilter||source.value?'Aucun projet ne correspond à la recherche.':!scoped.size?'Aucun projet synchronisé sur ce compte.':statusKey==='draft'?'Aucun projet en cours.':'Aucun projet validé.';
   let lastGroup;
   for(const row of rows){
    const group=isValidated(row)?'Validés':'En cours';
    if(group!==lastGroup){const heading=document.createElement('h3');heading.textContent=group;list.append(heading);lastGroup=group;}
    const card=document.createElement('article');
    card.className='lrf-project-row '+(row.status==='validated'?'validated':'');
    if(row.inWorkspace&&row.variant===VARIANT){
     card.innerHTML=projectCardMarkup({...row,date:row.updatedAt||row.date||row.createdAt});
     const sourceBadge=document.createElement('span');sourceBadge.className='lrf-adviser-project-origin';sourceBadge.textContent=labels[row.variant];card.querySelector('.lrf-project-information').append(sourceBadge);
    }else{
     card.classList.add('lrf-adviser-project-summary');
     const ref=row.siteReference||row.title, status=group==='Validés'?'Projet validé':'Projet en cours';
     const refLabel=ref||'Projet RANDAL';
     const saved=validThumbnail(row.thumbnail), outline=row.previewRoomOutline;
     const plan=Array.isArray(outline)&&outline.length>=3&&outline.length<=12?projectPlan({data:{room:{points:outline}}}):'';
     const visual=document.createElement('div');visual.className='lrf-project-visual';
     const missing=()=>{const label=document.createElement('span');label.textContent='Aperçu non enregistré';visual.replaceChildren(label);};
     if(saved||plan){const img=document.createElement('img');img.alt=(saved?'Aperçu du projet ':'Plan schématique de ')+refLabel;img.loading='lazy';img.decoding='async';img.addEventListener('error',missing,{once:true});img.src=saved||plan;visual.append(img);}else missing();
     card.innerHTML='<div class="lrf-project-information"><span class="lrf-project-status">'+esc(status)+'</span><strong translate="no">'+esc(ref)+'</strong><small>'+esc(row.number||'Projet existant')+(row.title&&row.title!==ref?' · '+esc(row.title):'')+'</small>'+(row.followedBy?'<small>Suivi par : '+esc(row.followedBy)+'</small>':'')+(row.finalCustomerName?'<small>Client final : '+esc(row.finalCustomerName)+'</small>':'')+'<span class="lrf-adviser-project-origin">'+esc(labels[row.variant])+'</span></div><div class="lrf-project-actions"></div>';
     card.prepend(visual);
    }
    const actions=card.querySelector('.lrf-project-actions'), action=document.createElement('button');
    action.type='button';action.className='primary';
    action.textContent=row.inWorkspace?(isValidated(row)?'Consulter':'Reprendre'):'Ouvrir';
    if(!row.inWorkspace)action.setAttribute('aria-label','Ouvrir '+(row.siteReference||row.title||'le projet')+' dans '+labels[row.variant]);
    action.onclick=async()=>{
     if(!current()||action.disabled)return;
     action.disabled=true;
     try{
      if(row.inWorkspace){await open(row);return;}
      if(row.variant===VARIANT){await openSharedRecord(row,epoch);return;}
      if(!officialParent){message('Ouvrez ce configurateur depuis le site Le Roy Factory pour passer à l’autre atelier.');return;}
      await finish();
      if(!current())return;
      message('Ouverture du configurateur d’origine…');
      parent.postMessage({type:'lrf-open-randal-project',variant:row.variant,id:row.id,adviserCode:epoch.adviser},officialParent);
     }catch{if(current())message('Ce projet ne peut pas être ouvert pour le moment.');}
     finally{if(current())action.disabled=false;}
    };
    actions.append(action);
    if(row.inWorkspace){
     const details=document.createElement('details');details.className='lrf-adviser-card-tools';
     const tools=document.createElement('summary');tools.textContent='Actions';details.append(tools);
     const secondary=document.createElement('div');details.append(secondary);
     for(const [label,operation] of [['Dupliquer',()=>duplicate(row)],['Exporter',()=>download(row)]]){
      const button=document.createElement('button');button.type='button';button.textContent=label;button.onclick=()=>{if(current())operation();};secondary.append(button);
     }
     actions.append(details);
    }
    list.append(card);
   }
   more.hidden=!pageCursor;more.disabled=busy;
  }
  async function load(reset=true,{own=true}={}){
   if(!current()||(!reset&&busy))return;
   const turn=++requestId;
   if(reset)pageCursor='';
   refreshBtn.disabled=true;busy=true;more.disabled=true;
   sync.textContent=reset?'Synchronisation de STUDIO ONE et Catalogue général…':'Chargement de la suite…';
   const [local,remote]=await Promise.allSettled([own?cloud.refresh():Promise.resolve(true),
    projectCall('list-shared',{...liveFilter,limit:8,includePreviews:true,...(pageCursor?{cursor:pageCursor}:{})},epoch)]);
   if(!current()||turn!==requestId)return;
   loaded=true;refreshBtn.disabled=false;busy=false;
   const available=remote.status==='fulfilled'&&Array.isArray(remote.value?.projects);
   if(available){
    if(reset)sharedRows=new Map();
    for(const row of remote.value.projects){const key=verifiedProjectKey(row);if(key&&row.kind!=='house')sharedRows.set(key,row);}
    pageCursor=typeof remote.value.nextCursor==='string'?remote.value.nextCursor:'';
   }
   sync.textContent=available?(pageCursor?'Les deux configurateurs sont synchronisés. D’autres projets sont disponibles plus bas.':'Historique synchronisé · STUDIO ONE et Catalogue général.'):
    'Historique des deux configurateurs indisponible. Les projets déjà chargés restent affichés.';
   if((local.status!=='fulfilled'||local.value===false)&&available&&own)sync.textContent+=' Les brouillons locaux n’ont pas été actualisés.';
   paintProjects();
  }
  search.oninput=followedBy.oninput=finalCustomer.oninput=sort.onchange=source.onchange=paintProjects;
  for(const view of views)view.onclick=()=>{statusKey=view.dataset.adviserView;for(const peer of views)peer.setAttribute('aria-pressed',String(peer===view));paintProjects();};
  dialog.querySelector('.lrf-adviser-project-controls').onsubmit=event=>{event.preventDefault();liveFilter={query:search.value.trim(),filters:{variant:source.value,followedBy:followedBy.value.trim(),finalCustomer:finalCustomer.value.trim()}};void load(true,{own:false});};
  refreshBtn.onclick=()=>load(true);more.onclick=()=>load(false,{own:false});
  $('[data-adviser-exit]').onclick=endAdviser;
  $('[data-adviser-import]').onchange=event=>{if(current())void importFile(event.target.files?.[0]);};
  paintProjects();void load(true,{own:refresh});
 }
 async function openSharedRecord(row,epoch) {
  if(scope!==epoch||!ready()||!verifiedProjectKey(row)||row.variant!==VARIANT)throw Error('Le dossier a changé.');
  const result=await projectCall('get',{id:row.id},epoch);
  const found=result?.record;
  if(scope!==epoch||!ready()||!found||found.id!==row.id||found.variant!==VARIANT||(found.kind||'bathroom')!==kind)throw Error('Projet inaccessible.');
  const current=read(found.id);
  const record=await reconcileProject(current,found,epoch.owner);
  if(scope!==epoch||!ready())throw Error('Le dossier a changé.');
  writeProject(record);await open(record);
 }
 const officialParent=(()=>{try{const p=new URL(document.referrer).origin;return parent!==window&&['https://leroyfactory.fr','https://www.leroyfactory.fr'].includes(p)?p:'';}catch{return '';}})();
 function showSharedProjects(){
  if(!randalProjectTools||!ready()||kind!=='bathroom')return;
  const epoch=scope;
  modal('Historique RANDAL',`<p>STUDIO ONE et Catalogue général · ${esc(target?.store||account.client?.societe||'Compte LRF')}</p>
    <div class="lrf-adviser-project-directory" data-adviser-project-directory>${sharedProjectHistoryMarkup}</div>
    <div class="lrf-dialog-actions"><button type="button" data-shared-back>Retour aux projets de ce configurateur</button></div>`);
  const version=modalVersion,current=()=>dialog.open&&version===modalVersion&&epoch===scope&&ready();
  dialog.querySelector('[data-shared-back]').onclick=()=>{if(current())void showProjects(false);};
  mountSharedProjectHistory(dialog,{
    current,requestPage:payload=>projectCall('list-shared',payload,epoch),
    openProject:async row=>{
     if(!current())return;
     if(row.variant===VARIANT){await openSharedRecord(row,epoch);return;}
     if(!officialParent){message('Ouvrez ce configurateur depuis le site Le Roy Factory pour passer à l’autre atelier.');return;}
     await finish();
     if(!current())return;
     message('Ouverture du configurateur d’origine…');
     parent.postMessage({type:'lrf-open-randal-project',variant:row.variant,id:row.id,adviserCode:epoch.adviser},officialParent);
    }
  });
 }
 let openingHandoff=false;
 const receiveHandoff=async event=>{
  const data=event.data;
  if(!officialParent||event.origin!==officialParent||event.source!==parent)return;
  if(data?.type==='lrf-project-handoff-failed'){
   if(dialog.open&&dialog.querySelector('.lrf-shared-project-list'))message('Le navigateur n’a pas autorisé le passage vers l’autre atelier.');
   return;
  }
  if(openingHandoff||data?.type!=='lrf-project-handoff'||data.variant!==VARIANT||!verifiedProjectKey(data)||kind!=='bathroom')return;
  openingHandoff=true;
  parent.postMessage({type:'lrf-project-handoff-received',variant:VARIANT},officialParent);
  const adviserCode=normalizeProjectOwner(data.adviserCode);
  if(data.adviserCode&&!adviserCode){status('Dossier projet non reconnu.');return;}
  try{
   if(!account?.known||account.pending)await new Promise(resolve=>{
    const settled=()=>{if(account?.known&&!account.pending)done();},done=()=>{clearTimeout(timer);removeEventListener('lrf-identity',settled);resolve();};
    const timer=setTimeout(done,5000);addEventListener('lrf-identity',settled);
   });
   if(adviserCheck)await adviserCheck;
   if(adviserCode){
    const actor=adviserActor, identityEpoch=adviserIdentityEpoch;
    if(!actor||!adviserReady())throw Error('Reconnectez votre session conseiller pour ouvrir le dossier.');
    if(scope.adviser!==adviserCode||target?.code!==adviserCode){
     const result=await projectRequest('adviser-lookup',{query:adviserCode});
     const candidate=adviserCandidates(result).find(row=>row.code===adviserCode&&row.allowed);
     if(!candidate||!adviserReady()||actor!==adviserActor||identityEpoch!==adviserIdentityEpoch)throw Error('Dossier client indisponible.');
     target=candidate;rememberTarget(target);selectScope('adviser:'+adviserCode,adviserCode);
    }
   }else if(scope.adviser||account?.isAdmin)throw Error('Le compte initial n’est plus actif.');
   await openSharedRecord(data,scope);
  }catch(error){if(!disposed)modal('Projet indisponible','<p>'+esc(error.message||'Impossible de reprendre le projet.')+'</p>');}
 };
 if(randalProjectTools&&officialParent&&kind==='bathroom')queueMicrotask(()=>{
  addEventListener('message',receiveHandoff);
  parent.postMessage({type:'lrf-project-handoff-ready',variant:VARIANT},officialParent);
 });
 async function showProjects(refresh=true){checkpoint();if(scope.adviser)return showAdviserProjects(refresh);if(refresh){const epoch=scope;await Promise.race([Promise.all([refreshCloud(),adviserCheck]),new Promise(resolve=>setTimeout(resolve,1500))]);if(scope!==epoch)return;}modal('Mes projets','<div class="lrf-dialog-actions" style="justify-content:flex-start"><label class="file-button">Importer un projet<input type="file" accept=".json" hidden data-import></label></div><div data-project-groups></div>');const publicButton=document.createElement('button');publicButton.type='button';publicButton.dataset.publicCompositions='true';publicButton.textContent='Composition Le Roy FACTORY';publicButton.onclick=()=>{closeModal();onPublicCompositions?.();};dialog.querySelector('.lrf-dialog-actions').append(publicButton);const body=dialog.querySelector('[data-project-groups]');for(const [state,label]of [['draft','Devis en cours'],['validated','Commandes validées · lecture seule']]){const h=document.createElement('h3');h.textContent=label;body.append(h);const rows=all().filter(r=>state==='draft'?r.status!=='validated':r.status==='validated');if(!rows.length){const p=document.createElement('p');p.textContent=state==='draft'?'Aucun projet en cours.':'Aucun projet validé.';body.append(p);}for(const r of rows){const card=document.createElement('article');card.className='lrf-project-row '+(r.status==='validated'?'validated':'');card.innerHTML=projectCardMarkup(r);const actions=card.querySelector('.lrf-project-actions');for(const [label,fn,css]of [['Ouvrir',()=>open(r),'primary'],['Dupliquer',()=>duplicate(r),''],['Exporter',()=>download(r),''],...(!scope.adviser?[['Transférer par e-mail',()=>email(r),'']]:[]),...(!scope.adviser&&(r.status==='draft'||!r.status)?[['Supprimer',()=>remove({...r,status:'draft'}),'remove']]:[])]){const b=document.createElement('button');b.textContent=label;b.className=css;b.onclick=fn;actions.append(b);}if(r.conflict&&r.serverCopy){const b=document.createElement('button');b.textContent='Ouvrir la version du compte';b.onclick=()=>{const latest={...r.serverCopy,remote:true,dirty:false,ownerKey:owner()};const copy={...r,id:uid(),number:'LOCAL-'+crypto.randomUUID().slice(0,8).toUpperCase(),title:r.title+' · copie locale',remote:false,dirty:false,revision:0,conflict:false,serverCopy:undefined};writeProject(copy);writeProject(latest);open(latest);};actions.append(b);}body.append(card);}}
 dialog.querySelector('[data-import]').onchange=e=>importFile(e.target.files?.[0]);
 const actionsBar=dialog.querySelector('.lrf-dialog-actions');
 if(randalProjectTools&&ready()&&kind==='bathroom'){const history=document.createElement('button');history.type='button';history.className='primary';history.textContent='Historique des deux configurateurs';history.onclick=showSharedProjects;actionsBar.prepend(history);}
 const recoverable=ready()&&!scope.adviser?(localStorage.ownedLegacy?.(SAVED_KEY,owner())||[]).filter(row=>/^project-[a-zA-Z0-9-]{6,80}$/.test(row.id)&&!all().some(p=>p.id===row.id||p.legacyId===row.id)):[];
 if(recoverable.length){
  const migrate=document.createElement('button');migrate.type='button';migrate.textContent='Récupérer mes anciens brouillons ('+recoverable.length+')';actionsBar.append(migrate);
  migrate.onclick=()=>{const epoch=scope;modal('Récupérer mes anciens brouillons ?','<p>Seuls les brouillons déjà attribués à votre code LRF sur cet appareil seront copiés dans votre compte. Les originaux seront conservés.</p><div class="lrf-dialog-actions"><button data-cancel>Annuler</button><button data-restore>Copier sur mon compte</button></div>');
   dialog.querySelector('[data-cancel]').onclick=()=>showProjects(false);
   dialog.querySelector('[data-restore]').onclick=async()=>{if(scope!==epoch||!ready())return;const existing=new Set(all().map(r=>r.legacyId));for(const original of localStorage.ownedLegacy(SAVED_KEY,owner())){if(!/^project-[a-zA-Z0-9-]{6,80}$/.test(original.id)||existing.has(original.id)||all().some(p=>p.id===original.id))continue;writeProject({...original,id:original.id,legacyId:original.id,ownerKey:owner(),status:'draft',dirty:true,remote:false,revision:0,conflict:false,serverCopy:undefined});}await cloud.syncPending();if(epoch===scope)await showProjects(false);};
  };
 }
 if(ready()){const reload=document.createElement('button');reload.type='button';reload.textContent='Actualiser les projets du compte';actionsBar.append(reload);reload.onclick=async()=>{const epoch=scope;reload.disabled=true;const ok=await cloud.refresh();if(scope===epoch&&dialog.open){if(ok)await showProjects(false);else{reload.disabled=false;message('Compte indisponible. Vos projets sur cet appareil sont conservés.');}}};}

 }
 async function importFile(file){if(!file)return;try{if(file.size>700000)throw Error('Fichier trop volumineux.');const raw=JSON.parse(await file.text());if(raw.format==='lrf-project'&&raw.variant!==VARIANT)throw Error('Ce projet appartient à l’autre configurateur RANDAL. Ouvrez-le dans son configurateur d’origine.');const source=raw.format==='lrf-project'?raw.record:{data:raw,title:raw.title||raw.name,kind:raw.schema===2?'house':'bathroom'};const k=source.kind==='house'?'house':'bathroom';const data=checked(source.data,k),named=await editDetails({kind:k,title:source.title||'Projet importé',customer:source.customer||{},data},{importing:true});if(!named)return;checkpoint();const r={...named,id:uid(),number:'LOCAL-'+crypto.randomUUID().slice(0,8).toUpperCase(),kind:k,status:'draft',revision:0,dirty:false,remote:false,ownerKey:owner(),date:new Date().toISOString()};if(k==='house')r.data.name=r.title;else r.data.title=r.title;writeProject(r);await open(r);void cloud.push({...r,dirty:!!owner()});status('Projet importé sous son nouveau nom.');}catch(e){status(e.message);if(dialog.open)message(e.message);}}
 function sendFailure(text){modal('Le projet n’a pas été envoyé','<p>Votre composition reste sauvegardée. Vous pouvez reprendre l’envoi après avoir rétabli votre connexion LRF.</p>');message(text);}
 async function email(record=null,administrator=false){const sendScope=scope;if(scope.adviser){status('Quittez le mode conseiller pour transmettre un projet.');return;}let r=record||await save({prompt:!(active()?.customer?.name||randalProjectTools&&active()?.customer?.site)});if(!r)return;if(!account?.client){sendFailure('Connectez votre compte LRF pour envoyer le projet. Vous pouvez déjà exporter son fichier.');return;}if(administrator&&r.status==='validated'){status('La commande a déjà été envoyée à l’administrateur.');return;}if(administrator){modal('Transmettre un brouillon à l’administrateur',`<p><strong translate="no">${esc(account.client.societe)} · ${esc(account.client.codeClient||'Administrateur')}</strong></p><p>${esc(projectDisplayTitle(r))} sera envoyé à jerome@leroyfactory.fr avec son numéro et son fichier de configuration.</p><div class="lrf-dialog-actions"><button data-cancel>Annuler</button><button class="primary" data-send>Envoyer le projet</button></div>`);}else modal(randalProjectTools?'Préparer le partage de ce devis':'Transférer ce projet par e-mail',(randalProjectTools?'<p><strong>'+esc(projectDisplayTitle(r))+'</strong> · '+esc(r.number||'Projet local')+'</p><p>Vérifiez l’adresse. Le destinataire recevra une copie du projet uniquement après votre confirmation.</p>':'<p>Le destinataire recevra le fichier complet pour le nommer et l’importer sur un autre poste.</p>')+'<form><label>Adresse du destinataire<input type="email" required name="recipient" value="'+esc(r.projectDetails?.finalCustomer?.email||r.customer?.email||account.client.email||'')+'"></label><div class="lrf-dialog-actions"><button data-cancel type="button">Annuler</button><button class="primary" type="submit">Envoyer le projet</button></div></form>');dialog.querySelector('[data-cancel]').onclick=closeModal;const send=async e=>{e.preventDefault();const button=dialog.querySelector('.primary');button.disabled=true;button.textContent='Envoi en cours…';message('Transmission sécurisée du projet…');try{if(scope!==sendScope||scope.adviser||!ready())throw Error('Le compte LRF a changé.');const receipt=await projectRequest(administrator?'local-administrator':'local-email',{record:randalProjectTools?portableProject(r).record:r,recipient:dialog.querySelector('[name=recipient]')?.value});if(receipt.delivered!==true)throw Error('L’envoi n’a pas été confirmé par le service LRF.');message(receipt.alreadyDelivered==='order'?'La commande a déjà été transmise à ce destinataire.':receipt.alreadyDelivered==='project'?'Cette version du projet a déjà été transmise.':'Projet envoyé. Le destinataire peut l’importer sur un autre poste.');button.hidden=true;}catch(err){message(err.status===429?err.message:'Envoi non confirmé. Votre projet reste enregistré sur cet appareil.');button.disabled=false;button.textContent='Réessayer l’envoi';}};if(administrator)dialog.querySelector('[data-send]').onclick=send;else dialog.querySelector('form').onsubmit=send;}
 async function order(){
  if(transmittingOrder||scope.adviser)return;
  const orderScope=scope;
  let r;
  try{r=await save({prompt:!(active()?.customer?.name||randalProjectTools&&active()?.customer?.site)});}catch(error){status(error.message);return;}
  if(!r||scope!==orderScope)return;
  if(!account?.client){status('Connectez votre compte LRF pour transmettre la commande.');return;}
  if(r.dirty||r.conflict){status('Attendez la synchronisation du dossier avant de transmettre la commande.');return;}
  if(r.status!=='draft'){status('Ce projet est déjà validé ou en cours de transmission.');return;}
  const studioOrder=VARIANT==='studio-one';
  const rows=studioOrder?(getOrderRows?.(r.data)||[]):[];
  const attachment=rows.length?'<p>La confirmation comprend un PDF avec les articles, les références et le visuel 3D du mobilier.</p>':'';
  const commentField=studioOrder?'<label>Commentaire de commande (facultatif)<textarea data-order-comment maxlength="1000" rows="4" placeholder="Par exemple, précisez les consignes de livraison ou de pose."></textarea></label>':'';
  modal('Envoyer et valider la commande ?',`<p><strong>${esc(r.title)} · ${esc(r.number)}</strong></p>${attachment}<p>Après transmission, le projet sera en lecture seule. Vous pourrez le dupliquer pour une nouvelle composition.</p>${commentField}<div class="lrf-dialog-actions"><button data-cancel>Continuer à modifier</button><button class="primary" data-order>Envoyer et valider</button></div>`);
  const button=dialog.querySelector('[data-order]');
  const comment=dialog.querySelector('[data-order-comment]');
  const dismiss=[dialog.querySelector('[data-cancel]'),dialog.querySelector('.lrf-project-close')];
  dismiss[0].onclick=closeModal;
  button.onclick=async ()=>{
   transmittingOrder=true;
   button.disabled=true;
   if(comment)comment.disabled=true;
   for(const control of dismiss)control.disabled=true;
   let confirmation='';
   try{
    let orderSummary;
    if(rows.length){
     message('Préparation du PDF avec le visuel 3D…');
     const snapshot=await getOrderSnapshot(r.data);
     orderSummary={rows,snapshot};
    }
    if(scope!==orderScope||!ready()||scope.adviser)throw Error('Le compte LRF a changé. La commande n’a pas été envoyée.');
    message('Transmission de la commande…');
    const result=await projectRequest(r.remote?'order':orderSummary?'local-order-with-document':'local-order',{...(r.remote?{id:r.id,revision:r.revision}:{record:r}),...(orderSummary?{orderSummary}:{}),...(comment?{orderComment:comment.value.trim()}:{})});
    if(result.delivered!==true)throw Error('Le service LRF n’a pas confirmé l’envoi.');
    r=result.record?{...result.record,remote:true,dirty:false,ownerKey:owner()}:{...r,status:'validated',remote:false,dirty:false,validatedAt:new Date().toISOString(),revision:(r.revision||0)+1};
    writeProject(r);
    lock();
    if(orderSummary&&!result.documentAttached)confirmation='Commande transmise. Le service LRF n’a pas confirmé la pièce jointe PDF.';
    else if(result.alreadyDelivered==='order')confirmation='Cette commande a déjà été transmise. Projet validé sur cet appareil.';
    else confirmation=orderSummary?'Commande transmise avec le PDF. Projet validé sur cet appareil.':'Commande transmise. Projet validé sur cet appareil.';
   }catch(error){
    message(error.message||'Transmission non confirmée. Votre projet reste enregistré.');
    button.disabled=false;
   }finally{
    transmittingOrder=false;
    if(comment)comment.disabled=false;
    for(const control of dismiss)control.disabled=false;
    if(confirmation&&comment){comment.value='';closeModal();status(confirmation);}
    else if(confirmation){message(confirmation);button.hidden=true;dismiss[0].textContent='Fermer';}
   }
  };
 }
 const adviserReady=()=>!disposed&&canAdvise&&account?.known&&account?.isAdmin&&!account.pending&&!account.error;
 const landingProjects=document.querySelector('#landing #saved-projects');
 let adviserButton;
 if(landingProjects){adviserButton=document.createElement('button');adviserButton.id='lrf-adviser-start';adviserButton.type='button';adviserButton.hidden=true;adviserButton.innerHTML='<span>Intervenir pour un client</span><span aria-hidden="true">↗</span>';adviserButton.onclick=()=>adviserDialog();landingProjects.after(adviserButton);}
 function paintAdviser(){const verified=adviserReady();if(adviserButton)adviserButton.hidden=!verified||!!target;if(!verified&&dialog.open&&dialog.querySelector('.lrf-adviser-results,.lrf-adviser-confirm,.lrf-adviser-project-directory'))closeModal();let rail=document.querySelector('#lrf-adviser-rail');if(!rail){rail=document.createElement('aside');rail.id='lrf-adviser-rail';document.body.prepend(rail);}
  rail.replaceChildren();rail.hidden=!verified||!target;if(rail.hidden)return;
  rail.append(document.createTextNode('Dossier client · '+target.store+' · '+target.code));const projects=document.createElement('button');projects.type='button';projects.textContent='Projets';projects.onclick=()=>void showProjects();rail.append(projects);const exit=document.createElement('button');exit.type='button';exit.textContent='Quitter le dossier client';exit.onclick=endAdviser;rail.append(exit);
 }
 function selectScope(next,adviser=''){if(scope.owner===next&&scope.adviser===adviser)return;
  const previous=scope,hadEditor=!!active()||!!previous.adviser;
  clearTimeout(cloudTimer);privateDetails.clear();scope={owner:next,id:previous.id+1,adviser};localStorage.setProjectScope?.(adviser?'adviser:'+adviser:next?'client:'+next:'');lastFingerprint='';
  if(dialog.open)closeModal();
  clearPrivateDialog();
  if (hadEditor || previous.owner) {suspended=true;onDeletedActive();}
  paintAdviser();lock();
 }
 document.addEventListener('click',e=>{if(scope.adviser&&e.target.closest?.('#prepare-order,#send-project-administrator,#house-order,#house-send')){e.preventDefault();e.stopImmediatePropagation();status('Le mode conseiller permet la modification, pas la transmission.');}},true);
 function adviserCandidates(result){
  const values=Array.isArray(result?.clients)?result.clients:result?.client?[result.client]:[];
  return values.map(row=>({code:normalizeProjectOwner(row?.code),store:String(row?.store||''),city:String(row?.city||''),department:String(row?.department||''),allowed:row?.randalAllowed!==false})).filter(row=>row.code&&row.store);
 }
 function adviserDialog(initialQuery=''){
  if(!adviserReady()||target)return;
  const actorAtOpen=adviserActor,epochAtOpen=adviserIdentityEpoch;
  const valid=()=>!!actorAtOpen&&actorAtOpen===adviserActor&&epochAtOpen===adviserIdentityEpoch&&adviserReady()&&!target;
  const detail=row=>'<span translate="no"><strong>'+esc(row.store)+'</strong><small>'+[row.city,row.department?'Dép. '+row.department:'',row.code].filter(Boolean).map(esc).join(' · ')+'</small></span>';
  modal('Intervenir pour un client','<p>Recherchez parmi les clients qui ont accès à RANDAL. Combinez le nom, la ville ou le code LRF avec un département. Le mode conseiller ne permet pas de transmettre une commande.</p><form class="lrf-adviser-lookup-form"><div class="lrf-adviser-lookup-filters"><label>Nom du négoce, ville ou code LRF<input name="query" maxlength="120" autocomplete="off" placeholder="Nom, ville, LRF-00000"></label><label>Département<input name="department" maxlength="3" autocomplete="off" autocapitalize="characters" placeholder="34, 2A, 974"></label></div><div class="lrf-dialog-actions"><button class="primary" type="submit">Rechercher</button></div></form><div class="lrf-adviser-results" aria-label="Résultats de la recherche"></div><div class="lrf-dialog-actions"><button type="button" data-adviser-next hidden>Afficher la suite</button></div>');
  const form=dialog.querySelector('form'),input=form.elements.query,department=form.elements.department,submit=form.querySelector('button'),results=dialog.querySelector('.lrf-adviser-results'),more=dialog.querySelector('[data-adviser-next]');
  let nextOffset=null, searchId=0;
  input.value=initialQuery;input.focus();
  input.oninput=department.oninput=()=>{searchId++;nextOffset=null;results.replaceChildren();more.hidden=true;more.disabled=false;submit.disabled=false;message('');};
  async function search(offset=0){
   if(!valid())return;
   const modalId=modalVersion, requestId=++searchId,query=input.value.trim(),dep=department.value.trim().toUpperCase();
   const current=()=>valid()&&modalId===modalVersion&&requestId===searchId;
   if(!dep&&query.trim().length<3){message('Saisissez au moins trois caractères ou un département.');return;}
   if(dep&&!/^(?:0[1-9]|[1-8][0-9]|9[0-5]|2[AB]|97[1-8]|98[4-9])$/.test(dep)||dep==='20'){message('Saisissez un département valide : par exemple 34, 2A ou 974.');return;}
   if(!offset){results.replaceChildren();nextOffset=null;more.hidden=true;}
   submit.disabled=more.disabled=true;message('Recherche en cours…');
   try{
    const response=await projectRequest('adviser-lookup',{query,department:dep,filterVersion:1,offset});
    if(!current())return;
    if(response.filterVersion!==1)throw Error('Les filtres sont temporairement indisponibles. Réessayez dans un instant.');
    nextOffset=Number.isInteger(response.nextOffset)&&response.nextOffset>offset?response.nextOffset:null;
    more.hidden=nextOffset===null;
    const matches=adviserCandidates(response).filter(row=>row.allowed);
    for(const entry of matches){
     const row=document.createElement('button');row.type='button';row.className='lrf-adviser-candidate';
     row.innerHTML=detail(entry)+'<span aria-hidden="true">→</span>';
     row.onclick=()=>{if(!valid()||modalId!==modalVersion||query!==input.value.trim()||dep!==department.value.trim().toUpperCase())return;target=entry;rememberTarget(target);selectScope('adviser:'+target.code,target.code);void showProjects();};
     results.append(row);
    }
    const total=Number(response.total)||0;
    message(total?results.childElementCount+' sur '+total+' client'+(total===1?'':'s')+' avec accès RANDAL.':'Aucun client avec accès RANDAL ne correspond à ces filtres.');
   }catch(error){if(current())message(error.status===404?'Aucun dossier client trouvé.':error.message);}
   finally{if(current())submit.disabled=more.disabled=false;}
  }
  form.onsubmit=e=>{e.preventDefault();void search();};
  more.onclick=()=>{if(nextOffset!==null)void search(nextOffset);};
 }
 function endAdviser(){rememberTarget(null);target=null;selectScope(realOwner());}
 let adviserCheck=null,adviserActor='',adviserIdentityEpoch=0;
 function applyIdentity(value){
  const actor=value?.isAdmin&&value.known&&!value.error?String(value.client?.email||'').trim().toLowerCase():'';
  if(actor!==adviserActor){adviserActor=actor;adviserIdentityEpoch++;}
  account=value;
  if(scope.owner&&(!account?.client||account.error||(scope.adviser&&account.known&&!account.isAdmin))){
   privateDetails.clear();clearPrivateDialog();
  }
  paintAdviser();if(!account?.known||account.pending){if(!account?.client){canAdvise=false;target=null;selectScope('');}lock();return;}
  if(account.isAdmin&&!account.error){
   if(!adviserCheck&&!canAdvise)adviserCheck=projectRequest('adviser-access',{}).then(async ok=>{if(!account?.isAdmin||!account.known||account.pending||account.error)return;canAdvise=ok?.adviser===true;paintAdviser();
    const code=canAdvise&&!target?savedTarget():'';
    if(code){try{const result=await projectRequest('adviser-lookup',{query:code});const candidate=adviserCandidates(result).find(row=>row.code===code&&row.allowed);if(!adviserReady()||!candidate){rememberTarget(null);return;}target=candidate;selectScope('adviser:'+code,code);void showProjects();}catch{rememberTarget(null);}}
   }).catch(()=>{canAdvise=false;paintAdviser();}).finally(()=>{adviserCheck=null;});
   if(!target)selectScope('');
  }else{
   if(account.error&&account.client){lock();return;}
   canAdvise=false;target=null;rememberTarget(null);selectScope(realOwner());
  }
 }
 const onIdentity=e=>applyIdentity(e.detail);addEventListener('lrf-identity',onIdentity);applyIdentity(account);
 const flush=()=>{try{const row=checkpoint();if(row?.dirty&&ready()){const epoch=scope;clearTimeout(cloudTimer);cloudTimer=setTimeout(()=>{if(scope===epoch)void cloud.push(read(row.id));},700);}}catch(e){status('Enregistrement automatique indisponible : '+e.message);}};
 addEventListener('online',()=>{if(ready())void cloud.syncPending();});
 addEventListener('lrf-project-checkpoint',flush);addEventListener('pagehide',flush);addEventListener('beforeunload',flush);document.addEventListener('visibilitychange',()=>{if(document.hidden){const r=checkpoint();if(r?.dirty&&ready())void cloud.push(r);}});
 // Capture navigation while the current composition is still in memory.
 document.addEventListener('click',e=>{if(e.target.closest('#quit-configurator,#new-project,#project-new,#project-reset,#reset,#back-to-quote,#brand-home,#return-home'))flush();},true);
 let autoTimer;for(const type of ['input','change'])document.addEventListener(type,e=>{if(dialog.contains(e.target)||e.target.closest?.('.lrf-language,.lrf-quote-project-details'))return;clearTimeout(autoTimer);autoTimer=setTimeout(flush,350);});
 const menu=document.querySelector('#project-menu');document.addEventListener('pointerdown',e=>{if(!menu||menu.contains(e.target)||e.target.closest('#project-menu-toggle'))return;menu.open=false;document.querySelector('#project-menu-toggle')?.setAttribute('aria-expanded','false');});addEventListener('keydown',e=>{if(e.key==='Escape'&&menu){menu.open=false;document.querySelector('#project-menu-toggle')?.setAttribute('aria-expanded','false');}});
 addEventListener('lrf-project-activated',()=>{if(suspended&&!localStorage.getItem(ACTIVE_ID)&&getProject())suspended=false;lock();});lock();const finish=async()=>{const r=checkpoint();if(r?.dirty&&ready())await Promise.race([cloud.push(r),new Promise(resolve=>setTimeout(resolve,1400))]);};window.LRF_PROJECT_WORKSPACE={flush:finish};return {refreshLock:lock,save,checkpoint,flush:finish,showProjects,importFile,download:()=>{const r=checkpoint();if(r)download(r);},sendAdministrator:()=>email(null,true),order,duplicate:()=>active()&&duplicate(active()),refresh:refreshCloud,async awaitScope(){if(adviserCheck)await adviserCheck;},supportsInlineQuote:randalProjectTools&&kind==='bathroom',quoteContext(){const r=active(),valid=randalProjectTools&&kind==='bathroom'&&ready();return {key:scope.id+':'+(r?.id||''),enabled:valid,locked:locked(),site:r?.customer?.site||'',details:valid?r?.projectDetails||null:null,adviser:valid&&scope.adviser&&target?{societe:target.store,codeClient:target.code,ville:target.city}:null};},get adviser(){return scope.adviser;},get active(){return active();},get locked(){return locked();},setAccount(s){applyIdentity(s);lock();},dispose(){disposed=true;adviserButton?.remove();adviserStyle.remove();removeEventListener('lrf-identity',onIdentity);removeEventListener('message',receiveHandoff);}};
}
