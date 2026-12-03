import {PRICING_VERSION,sampleTileMatches,sampleFacetValues,sampleChargesSummary,printSampleRecap} from './elios-samples-options.mjs?v=20261203-elios-socles';
import {directBoxQuantity,combinedSampleLines,API,ELIOS_ORIGIN,esc,money,norm,boxStore,download,linesForBox,merchandisingChoices,merchandisingBaseChoices,selectMerchandisingWithBase,merchandisingValue,availableSampleFormats,samplePieceStyle,selectionStorageKey,readSampleSelection,boxDraftKey,boxBridgeMatches,MAX_BOX_VISUAL_CHARS,sampleRequestDetails,sampleMailFiles,sampleMailto,sampleReviewTable,sampleIsEligible,restoreSampleItems,BOX_MINIMUM,LABEL_AVAILABLE} from './elios-samples-core.mjs?v=20261203-elios-socles';
import {isMerchandisingSupport,merchandisingPresentation} from './elios-merchandising-supports.mjs';
import {getApps,getApp,initializeApp} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js';
import {getAuth,onIdTokenChanged} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import {verifiedAgentProfile} from './agent-identity.mjs';
const config={apiKey:'AIzaSyA3iuK5Ua8kFccURSqLihLshHnhA4rm2is',authDomain:'le-roy-factory.firebaseapp.com',projectId:'le-roy-factory',storageBucket:'le-roy-factory.firebasestorage.app',messagingSenderId:'249878619253',appId:'1:249878619253:web:05f051710b6251dbfa843c'};
const auth=getAuth(getApps().length?getApp():initializeApp(config));
const $=s=>document.querySelector(s),frame=$('#es-box-frame'),state={mode:'vrac',limit:30,catalogue:null,items:[],box:null,customer:null,owner:'guest',installationRequested:false,quote:null,requestId:crypto.randomUUID(),reviewRevision:null,revision:0,details:null,prepared:null,removedItems:[]};
let catalogueFlight=null,clientTurn=0,clientTimer=null,projectBusy=false,projectTurn=0,pendingDraft=null,saveProjectContext=null,deleteProjectContext=null;
let agent=null,identityTurn=0,boxDraft=null,boxSession=null,draftWrites=Promise.resolve(),archiveWrites=Promise.resolve(),sendPending=false,quoteTurn=0,merchChoices=[],merchPickedKey=null,merchBases=[];
const storageKey=()=>selectionStorageKey(state.owner);
const allItems=()=>combinedSampleLines([...state.items,...(state.box?.items||[])]);
const hasBox=()=>allItems().some(item=>item.type==='box');
function status(text){$('#es-status').textContent=text;}
function clearPrepared(){state.prepared=null;$('#es-mail-handoff').hidden=true;}
function markChanged(){if(!hasBox())state.installationRequested=false;clearPrepared();state.revision++;state.requestId=crypto.randomUUID();state.quote=null;state.reviewRevision=null;quoteTurn++;persist();renderCart();}
function persist(){try{localStorage.setItem(storageKey(),JSON.stringify({version:1,items:state.items,boxId:state.box?.id||null,details:state.details,detailsUpdatedAt:state.detailsUpdatedAt||'',installationRequested:state.installationRequested,removedItems:state.removedItems}));return true;}catch{status('La sauvegarde n’a pas abouti. Exportez votre sélection avant de quitter.');return false;}}
async function loadSelection(){const owner=state.owner;let saved;try{const restored=readSampleSelection(localStorage,state);saved=restored.selection;if(restored.legacyKey)localStorage.setItem(selectionStorageKey(owner),JSON.stringify(saved));}catch{}const [box,draft]=await Promise.all([saved?.boxId?boxStore('get',saved.boxId).catch(()=>null):null,boxStore('get',boxDraftKey(owner)).catch(()=>null)]);if(owner!==state.owner)return;const restored=restoreSampleItems(Array.isArray(saved?.items)?saved.items.slice(0,200):[],state.catalogue);
 state.items=restored.items;state.box=box?.owner===owner?box:null;state.selectionOwner=owner;
 state.removedItems=[...new Set([...(Array.isArray(saved?.removedItems)?saved.removedItems:[]),...restored.removed])].slice(0,200);
 renderRestorationWarning();state.installationRequested=saved?.installationRequested===true&&hasBox();const useLocal=saved?.details&&(!state.remoteDetails||(saved.detailsUpdatedAt||'')>=(state.remoteDetailsUpdatedAt||''));state.details=sampleRequestDetails(useLocal?saved.details:state.remoteDetails,state.customer);state.detailsUpdatedAt=useLocal?saved.detailsUpdatedAt:state.remoteDetailsUpdatedAt;clearPrepared();state.draft=draft?.owner===owner?draft:null;state.quote=null;state.requestId=crypto.randomUUID();state.revision++;render();if(saved)persist();refreshProjects().catch(error=>projectStatus(error.message));}
function renderRestorationWarning(){
 const warning=$('#es-restoration-warning');
 warning.hidden=!state.removedItems.length;
 warning.querySelector('span').textContent=state.removedItems.length
  ? 'Références retirées de la sélection précédente : '+state.removedItems.join(', ')+'. Retrouvez les carreaux encore commercialisés dans Box Expo.'
  : '';
}
$('#es-dismiss-restoration').onclick=()=>{state.removedItems=[];renderRestorationWarning();persist();};
function saveDraft(project,metadata={}){
 const owner=state.owner,session=boxSession;
 const projectTitle=String(metadata.title??project.title??session?.projectTitle??'').slice(0,100),title=projectTitle||'Mon box expo';
 const record={id:boxDraftKey(owner),owner,project:{...project,title:projectTitle},title,projectId:metadata.projectId??(session?session.projectId:state.draft?.projectId)??null,sourceBoxId:metadata.sourceBoxId??(session?session.sourceBoxId:state.draft?.sourceBoxId)??null,...(typeof metadata.dirty==='boolean'?{dirty:metadata.dirty}:{}),updatedAt:new Date().toISOString()};
 state.draft=record;$('#es-save-box-draft').textContent='Sauvegarder';renderDraftButton();draftWrites=draftWrites.catch(()=>{}).then(()=>boxStore('put',record.id,record)).then(()=>record).catch(()=>{if(state.owner===owner)projectStatus('Le brouillon n’a pas pu être sauvegardé. Sauvegardez le projet avant de quitter.');return null;});return draftWrites;
}
function renderDraftButton(){const current=!!(state.draft?.project||state.box?.project);$('#es-open-box').textContent=current?'Reprendre mon box expo':'Créer mon box expo';$('#es-save-box-project').disabled=projectBusy||!current;$('#es-new-box').disabled=projectBusy;$('#es-new-box').hidden=!current;$('#es-box-projects').disabled=projectBusy;}
function projectStatus(text){status(text);$('#es-project-status').textContent=text;$('#es-box-save-status').textContent=text;}
function resetProjectDialogs(){projectTurn++;pendingDraft?.reject(Error('Le compte ou le projet a changé.'));pendingDraft=null;saveProjectContext=null;deleteProjectContext=null;state.projects=[];for(const id of ['es-projects-dialog','es-project-save-dialog','es-project-delete-dialog'])$('#'+id).close();}
async function refreshProjects(){
 const owner=state.owner,turn=++projectTurn,rows=await boxStore('list',owner);if(owner!==state.owner||turn!==projectTurn)return;
 const archivedSources=new Set(rows.filter(r=>r.kind==='saved-box').map(r=>r.sourceBoxId).filter(Boolean));state.projects=rows.filter(r=>!archivedSources.has(r.id)).sort((a,b)=>(b.updatedAt||'').localeCompare(a.updatedAt||''));
 $('#es-box-projects').textContent='Mes projets'+(state.projects.length?' ('+state.projects.length+')':'');renderProjects();
}
function renderProjects(){
 const host=$('#es-project-list');host.replaceChildren();const records=[...(state.projects||[])];
 if(state.draft?.project&&!records.some(r=>r.id===state.draft.projectId))records.unshift({...state.draft,isDraft:true});
 for(const record of records){
  const card=document.createElement('article');card.className='es-project-card';const date=record.updatedAt?new Date(record.updatedAt).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'}):'',walls=record.project.room?.expoWalls?.filter(w=>w.enabled).length;
  card.innerHTML=`${record.visual?`<img src="${esc(record.visual)}" alt="Aperçu du box" loading="lazy">`:''}<div><h3>${esc(record.title||record.project.title||'Mon box expo')}</h3><p>${record.isDraft?'Brouillon en cours':record.project.room?.expoComplete?'Projet sauvegardé':'Projet en cours · sauvegardé'}${walls?' · '+walls+' pan(s)':''}${date?' · '+esc(date):''}</p><div class="es-box-project-actions"><button type="button" class="es-button es-primary" data-open>Reprendre</button><button type="button" class="es-button es-danger" data-delete>Supprimer</button></div></div>`;
  card.querySelector('[data-open]').onclick=()=>runProjectAction(async()=>{const active=record.id===state.draft?.projectId,project=active?state.draft.project:record.project;if(!record.isDraft&&!active&&!await confirmChangingBox('Les modifications non sauvegardées seront perdues si vous ouvrez un autre box. Continuer ?'))return;$('#es-projects-dialog').close();await openBox({project,projectId:record.kind==='saved-box'?record.id:record.projectId||null,sourceBoxId:record.kind==='saved-box'?record.sourceBoxId:record.isDraft?record.sourceBoxId:record.id});});
  card.querySelector('[data-delete]').onclick=()=>{deleteProjectContext={owner:state.owner,record};$('#es-project-delete-name').textContent=record.title||record.project.title||'Mon box expo';$('#es-project-delete-status').textContent='';$('#es-project-delete-dialog').showModal();};host.append(card);
 }
 $('#es-project-list-status').textContent=records.length?'':'Aucun projet sauvegardé pour ce compte sur cet appareil.';
}
async function runProjectAction(action){if(projectBusy)return;projectBusy=true;renderDraftButton();try{await action();}catch(error){projectStatus(error.message);if($('#es-projects-dialog').open)$('#es-project-list-status').textContent=error.message;}finally{projectBusy=false;renderDraftButton();}}
function currentBoxProject(){
 if(!boxSession||!frame.src)return Promise.resolve(state.draft?.project||state.box?.project||null);
 if(pendingDraft)return pendingDraft.promise;
 const session=boxSession;let timer,resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
 pendingDraft={session,promise,resolve:project=>{clearTimeout(timer);pendingDraft=null;resolve(project);},reject:error=>{clearTimeout(timer);pendingDraft=null;reject(error);}};
 timer=setTimeout(()=>pendingDraft?.session===session&&pendingDraft.reject(Error('Le box n’a pas répondu. Attendez la fin de son chargement puis réessayez.')),10000);requestDraft();return promise;
}
const sameProject=(a,b)=>a&&b&&JSON.stringify({...a,title:''})===JSON.stringify({...b,title:''});
function archiveProject(project,title=project.title){
 const owner=state.owner,session=boxSession;
 const write=archiveWrites.catch(()=>{}).then(async()=>{
  if(owner!==state.owner||session!==boxSession)throw Error('Le compte ou le box a changé. Recommencez.');
  const draft=state.draft,id=(session?session.projectId:draft?.projectId||(!draft?state.box?.projectId:null))||'project:'+crypto.randomUUID();
  const sourceBoxId=(session?session.sourceBoxId:draft?.sourceBoxId||(!draft?state.box?.id:null))||null,previous=await boxStore('get',id);
  if(owner!==state.owner||session!==boxSession)throw Error('Le compte ou le box a changé. Recommencez.');if(previous&&previous.owner!==owner)throw Error('Ce projet appartient à un autre compte.');
  const name=String(title||'Mon box expo').trim().slice(0,100),snapshot={...project,title:name},selected=state.box;
  const visual=sameProject(previous?.project,snapshot)?previous.visual:sameProject(selected?.project,snapshot)?selected.visual:'';
  const record={id,owner,kind:'saved-box',title:name,project:snapshot,sourceBoxId,visual:visual||'',createdAt:previous?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};
  await boxStore('put',id,record);
  if(owner!==state.owner||session!==boxSession)throw Error('Le projet a été sauvegardé pour le compte précédent.');
  if(session){session.projectId=id;session.projectTitle=name;session.sourceBoxId=sourceBoxId;}
  const newerDraft=state.draft!==draft?state.draft:null;
  await saveDraft(newerDraft?.project||snapshot,{projectId:id,sourceBoxId,...(newerDraft?{dirty:newerDraft.dirty}:{title:name,dirty:false})});
  if(owner!==state.owner||session!==boxSession)throw Error('Le projet a été sauvegardé pour le compte précédent.');
  await refreshProjects();return record;
 });
 archiveWrites=write;return write;
}
function postBox(type,session,fields={}){
 if(session&&session===boxSession&&session.owner===state.owner)frame.contentWindow.postMessage({type,bridgeId:session.bridgeId,...fields},ELIOS_ORIGIN);
}
function confirmBoxSave(session,record,{requestId,review=false}={}){
 postBox('lrf-elios-box-saved',session,{requestId,review,title:record.title,project:record.project});
}
async function savedBoxProject(owner,source){
 const archived=source?.projectId?await boxStore('get',source.projectId):null;
 if(archived?.owner===owner)return archived.project;
 return source?.sourceBoxId&&source.sourceBoxId===state.box?.id?state.box.project:null;
}
async function confirmChangingBox(question){
 const owner=state.owner,session=boxSession,project=await currentBoxProject();
 if(!project)return true;
 const source=session||state.draft||(state.box?{projectId:state.box.projectId,sourceBoxId:state.box.id}:null);
 const saved=await savedBoxProject(owner,source);
 if(owner!==state.owner||session!==boxSession)throw Error('Le compte ou le box a changé.');
 const dirty=saved?project.title!==saved.title||!sameProject(project,saved):state.draft?.dirty!==false;
 return !dirty||window.confirm(question);
}
$('#es-new-box').onclick=()=>runProjectAction(async()=>{
 if(!await confirmChangingBox('Les modifications non sauvegardées seront perdues si vous créez un nouveau box. Continuer ?'))return;
 await openBox({fresh:true});projectStatus('Nouveau box créé.');
});
$('#es-box-projects').onclick=()=>runProjectAction(async()=>{await refreshProjects();$('#es-projects-dialog').showModal();});
function showProjectSave(){if(!state.draft?.project&&!state.box?.project&&!$('#es-box-dialog').open)return;saveProjectContext={owner:state.owner,session:boxSession};$('#es-project-name').value=state.draft?.project?.title??state.box?.title??'';$('#es-project-save-status').textContent='';$('#es-project-save-dialog').showModal();}
$('#es-save-box-project').onclick=showProjectSave;$('#es-save-box-draft').onclick=showProjectSave;
$('#es-project-save-form').onsubmit=async event=>{
 event.preventDefault();const button=$('#es-project-save-submit'),context=saveProjectContext;button.disabled=true;$('#es-project-save-status').textContent='Sauvegarde…';
 try{if(!context||context.owner!==state.owner||context.session!==boxSession)throw Error('Le compte ou le box a changé.');const name=$('#es-project-name').value.trim();if(!name)throw Error('Donnez un nom au projet.');const project=await currentBoxProject();if(!project)throw Error('Créez un box avant de le sauvegarder.');if(context.owner!==state.owner||context.session!==boxSession)throw Error('Le compte ou le box a changé.');const record=await archiveProject(project,name);confirmBoxSave(context.session,record);$('#es-project-save-dialog').close();$('#es-save-box-draft').textContent='Sauvegardé';projectStatus('Projet « '+name+' » sauvegardé dans Mes projets sur cet appareil.');}
 catch(error){$('#es-project-save-status').textContent=error.message;}finally{button.disabled=false;}
};
$('#es-project-delete-confirm').onclick=async()=>{
 const context=deleteProjectContext,button=$('#es-project-delete-confirm');if(!context||context.owner!==state.owner)return;button.disabled=true;$('#es-project-delete-status').textContent='Suppression…';
 try{
  const {record,owner}=context,current=await boxStore('get',record.id);if(!current||current.owner!==owner)throw Error('Ce projet n’est plus disponible.');if(owner!==state.owner)return;
  const draft=state.draft,selected=state.box,removeDraft=record.isDraft||draft?.projectId===record.id||draft?.sourceBoxId===record.id||!!record.sourceBoxId&&draft?.sourceBoxId===record.sourceBoxId,removeSelection=selected?.id===record.id||selected?.projectId===record.id||!!record.sourceBoxId&&selected?.id===record.sourceBoxId;
  if(removeDraft||boxSession?.projectId===record.id){boxSession=null;boxDraft=null;pendingDraft?.reject(Error('Le projet a été supprimé.'));$('#es-box-dialog').close();}
  await draftWrites;const keys=new Set([record.id,...(record.sourceBoxId?[record.sourceBoxId]:[]),...(removeDraft?[boxDraftKey(owner)]:[]),...(removeSelection?[selected.id]:[])]);
  for(const key of keys){const value=await boxStore('get',key);if(value?.owner===owner)await boxStore('delete',key);}
  if(owner!==state.owner)return;if(removeDraft)state.draft=null;if(removeSelection){state.box=null;markChanged();}renderDraftButton();await refreshProjects();$('#es-project-delete-dialog').close();projectStatus('Projet supprimé de cet appareil.');
 }catch(error){$('#es-project-delete-status').textContent=error.message;}finally{button.disabled=false;}
};
async function credential(){await auth.authStateReady();agent=await verifiedAgentProfile(auth.currentUser);if(agent)return {idToken:await auth.currentUser.getIdToken()};const session=window.LRF_PRO_SESSION?.read?.();const token=session?.sessionToken||sessionStorage.getItem('lrfProSessionToken')||'';return token?{sessionToken:token}:{};}
async function api(action,payload={}){const owner=state.owner,targetClientId=state.targetClientId,c=await credential();if(owner!==state.owner)throw Error('Le compte a changé. Recommencez depuis votre sélection.');const timeoutController=new AbortController(),timeoutId=setTimeout(()=>timeoutController.abort(),action==='prepare'?115000:30000);try{const response=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json',...(c.idToken?{Authorization:'Bearer '+c.idToken}:{})},body:JSON.stringify({action,...(targetClientId?{targetClientId}:{}),...(['quote','prepare'].includes(action)?{catalogueVersion:state.catalogue?.version}:{}),...payload,...(c.sessionToken?{sessionToken:c.sessionToken}:{})}),signal:timeoutController.signal,cache:'no-store'});const result=await response.json().catch(()=>({}));if(!response.ok||result.success!==true)throw Object.assign(Error(result.error||'Le service Elios est momentanément indisponible.'),{status:response.status});const serviceVersion=response.headers.get('X-LRF-Elios-Catalogue-Version');if(action!=='context'&&serviceVersion&&state.catalogue&&state.catalogue.version!==serviceVersion)throw Error('La mise à jour Elios est en cours. Rechargez la page avant de continuer.');return {...result,serviceVersion};}finally{clearTimeout(timeoutId);}}
function beginAccessCheck(){document.body.dataset.esAccess='checking';$('#es-workspace').hidden=true;$('#es-access').hidden=true;$('#es-loading').hidden=false;$('#es-box-dialog').close();$('#es-review-dialog').close();}
function setAccess(allowed,message='Connectez-vous avec votre code LRF pour accéder à cet espace.'){document.body.dataset.esAccess=allowed?'ready':'locked';$('#es-loading').hidden=true;$('#es-workspace').hidden=!allowed;$('#es-access').hidden=allowed;$('#es-access-status').textContent=message;if(!allowed){$('#es-box-dialog').close();$('#es-review-dialog').close();}}
async function ensureCatalogue(serviceVersion){
 if(state.catalogue&&(!serviceVersion||state.catalogue.version===serviceVersion))return;
 if(!catalogueFlight)catalogueFlight=(async()=>{
  const legacy=serviceVersion==='20261124-elios-v9-cersaie';
  const url=legacy?'assets/data/elios-samples-20261124.json':'assets/data/elios-samples.json?v=20261203-elios-socles';
  const response=await fetch(url);if(!response.ok)throw Error('Les références Elios ne peuvent pas être chargées.');
  const catalogue=await response.json();
  if(serviceVersion&&catalogue.version!==serviceVersion)throw Error('La mise à jour Elios est en cours. Rechargez la page avant de continuer.');
  state.catalogue=catalogue;
  mode(new URLSearchParams(location.search).get('mode')==='box'?'box':'vrac');
 })().finally(()=>{catalogueFlight=null;});
 return catalogueFlight;
}
async function findClients(){const turn=++clientTurn;try{const result=await api('clients',{query:$('#es-client-search').value});if(turn!==clientTurn||!state.isAgent)return;const select=$('#es-client-select'),selected=state.targetClientId||'',current=[...select.options].find(o=>o.value===selected);select.replaceChildren(new Option('Mon compte agent',''));if(current?.value)select.append(current);for(const c of result.clients){if(c.id===selected)continue;select.append(new Option([c.societe,c.codeClient,c.ville].filter(Boolean).join(' · '),c.id));}select.value=selected;$('#es-client-status').textContent=result.clients.length?'Choisissez le client avant de commencer sa sélection.':'Aucun client correspondant.';}catch(error){$('#es-client-status').textContent=error.message;}}
async function refreshIdentity(){const turn=++identityTurn;try{const credentials=await credential();if(!credentials.idToken&&!credentials.sessionToken)throw Object.assign(Error('Connectez-vous avec votre code LRF pour accéder à cet espace.'),{status:401});const result=await api('context');if(turn!==identityTurn)return false;await ensureCatalogue(result.serviceVersion);if(turn!==identityTurn)return false;if(result.serviceVersion&&result.serviceVersion!==state.catalogue.version)throw Error('La mise à jour Elios est en cours. Rechargez la page avant de continuer.');const old=state.owner;state.isAgent=result.isAgent===true;state.customer=result.customer;state.remoteDetails=result.requestDetails;state.remoteDetailsUpdatedAt=result.requestDetailsUpdatedAt||'';state.owner=result.owner||result.customer.codeClient||'agent-'+result.customer.email;$('#es-account').textContent=result.customer.societe;$('#es-identity').textContent=result.customer.societe+' · '+(result.customer.codeClient||'Compte agent');$('#es-client-panel').hidden=!state.isAgent;if(old!==state.owner||state.selectionOwner!==state.owner){resetProjectDialogs();boxSession=null;boxDraft=null;await loadSelection();}if(turn!==identityTurn)return false;setAccess(true);if(state.isAgent)findClients();return true;}catch(error){if(turn!==identityTurn)return false;state.customer=null;state.details=null;state.remoteDetails=null;clearPrepared();state.isAgent=false;state.targetClientId='';state.owner='guest';state.selectionOwner=null;state.items=[];state.box=null;state.removedItems=[];renderRestorationWarning();state.installationRequested=false;state.draft=null;resetProjectDialogs();boxSession=null;boxDraft=null;state.quote=null;quoteTurn++;$('#es-account').textContent='Mon compte LRF';$('#es-client-panel').hidden=true;setAccess(false,error.message);return false;}}
function lookup(item){return item.type==='merchandising'?merchandisingPresentation(state.catalogue.merchandising.find(p=>p.id===item.key)):state.catalogue.products.find(p=>p.key===item.key);}
function imageURL(p){const image=p.thumbnail||p.image||p.images?.[0]?.thumbnail;return image?new URL(image,location.href).href:'';}
function preview(p){$('#es-preview-image').className=p.color?'es-preview-piece'+(p.shape==='chevron'?' es-preview-chevron':''):'';$('#es-preview-image').setAttribute('style',samplePieceStyle(p));const src=p.image||p.images?.[0]?.image;if(!src){status('Le visuel de cette référence n’est pas encore disponible.');return;}$('#es-preview-image').src=new URL(src,location.href).href;$('#es-preview-image').alt=[p.collection,p.color||p.description,p.format].filter(Boolean).join(' · ');$('#es-preview-caption').textContent=$('#es-preview-image').alt+(p.definitionLimited?' · Définition native limitée':'')+(p.reconstructed?' · Reconstitution visuelle LRF':'')+(p.images?.length?' · Planche fabricant':'');$('#es-preview').showModal();}

function renderMerchandisingBase(){
 const selected=merchBases.find(item=>item.id===$('#es-merch-base').value),visible=selected||merchBases[0];
 $('#es-merch-base-quantity-label').hidden=!selected;
 $('#es-merch-base-quantity').disabled=!selected;
 if(!visible){$('#es-merch-base-image').removeAttribute('src');return;}
 const picture=$('#es-merch-base-image');
 picture.src=new URL(visible.image,location.href).href;
 picture.alt=visible.supportLabel+' · '+visible.reference;
 $('#es-merch-base-photo').onclick=()=>preview(visible);
 $('#es-merch-base-caption').textContent=selected?'Socle choisi':'Socle conseillé';
 $('#es-merch-base-name').textContent=visible.supportLabel;
 $('#es-merch-base-details').textContent=visible.supportDetails;
 $('#es-merch-base-reference').textContent='Réf. '+visible.reference+' · '+money(visible.valueUnitHT)+' HT';
}
function setMerchandisingBases(){
 merchBases=merchandisingBaseChoices(state.catalogue,merchPickedKey);
 $('#es-merch-base-panel').hidden=!merchBases.length;
 const select=$('#es-merch-base');
 select.replaceChildren(new Option('Sans socle supplémentaire',''),...merchBases.map(item=>new Option(item.reference+' · '+item.supportLabel,item.id)));
 $('#es-merch-base-quantity').value=1;
 renderMerchandisingBase();
}
function chooseMerchandising(product){
 merchChoices=merchandisingChoices(state.catalogue,product).map(merchandisingPresentation);merchPickedKey=null;
 const dialog=$('#es-merch-dialog'),options=$('#es-merch-options'),image=isMerchandisingSupport(product)?product.image:product.images?.[0]?.image;
 $('#es-merch-title').textContent=product.collection+' · choisir une référence';
 $('#es-merch-status').textContent='';$('#es-merch-add').disabled=true;$('#es-merch-quantity').value=1;
 setMerchandisingBases();
 $('#es-merch-preview').hidden=!image;
 if(image){$('#es-merch-image').src=new URL(image,location.href).href;$('#es-merch-image').alt=isMerchandisingSupport(product)?product.description:'Planche fabricant '+product.collection;$('#es-merch-preview').querySelector('span').textContent=isMerchandisingSupport(product)?'Agrandir le visuel ↗':'Agrandir la planche ↗';$('#es-merch-preview').onclick=()=>preview(product);}
 options.replaceChildren();const legend=document.createElement('legend');legend.textContent=merchChoices.length>1?'Références de cette planche':'Référence à demander';options.append(legend);
 for(const choice of merchChoices){
  const label=document.createElement('label');label.className='es-merch-option';
  const existing=state.items.find(item=>item.type==='merchandising'&&item.key===choice.id);
  label.innerHTML=`<input type="radio" name="merch-reference" value="${esc(choice.id)}" required><span><strong>${esc(choice.reference||'Code à confirmer')}</strong><span>${esc(choice.description)}</span><small>Valeur unitaire HT : ${money(choice.valueUnitHT)}${existing?' · Déjà sélectionné : '+existing.quantity:''}</small></span>`;
  label.querySelector('input').onchange=()=>{merchPickedKey=choice.id;$('#es-merch-quantity').value=existing?.quantity||1;$('#es-merch-add').disabled=false;$('#es-merch-add').textContent=existing?'Mettre à jour le choix':'Ajouter mon choix';$('#es-merch-status').textContent='';setMerchandisingBases();};options.append(label);
 }
 dialog.showModal();
}
$('#es-merch-form').onsubmit=event=>{
 event.preventDefault();
 try{
  if(!merchChoices.some(product=>product.id===merchPickedKey))throw Error('Choisissez une référence sur cette planche.');
  const product=merchChoices.find(product=>product.id===merchPickedKey);
  const baseKey=$('#es-merch-base-panel').hidden?'':$('#es-merch-base').value;
  state.items=selectMerchandisingWithBase(state.items,merchPickedKey,Number($('#es-merch-quantity').value),state.catalogue,baseKey,Number($('#es-merch-base-quantity').value));
  markChanged();renderGrid();$('#es-merch-dialog').close();status((product.reference||product.description)+(baseKey?' et son socle':'')+' · sélection enregistrée.');
 }catch(error){$('#es-merch-status').textContent=error.message;}
};
$('#es-merch-base').onchange=renderMerchandisingBase;
let directProduct=null;
function directValues(){return directBoxQuantity(directProduct,$('#es-direct-quantity').value,$('#es-direct-unit').value,$('#es-direct-loss').value);}
function updateDirect(){try{const line=directValues();$('#es-direct-result').textContent=Number(line.netArea).toLocaleString('fr-FR')+' m² nets'+(line.inputUnit==='boxes'?'':' + '+line.loss+' % de pertes')+' → '+line.boxes+' boîte(s), soit '+line.orderArea.toLocaleString('fr-FR')+' m² ('+(line.boxes*directProduct.packPieces)+' pièces).';$('#es-direct-add').disabled=false;}catch(error){$('#es-direct-result').textContent=error.message;$('#es-direct-add').disabled=true;}}
function chooseDirectBox(p){directProduct=p;const existing=state.items.find(i=>i.type==='box'&&i.key===p.key);$('#es-direct-product').textContent=[p.collection,p.color,p.format,p.finish,p.reference].filter(Boolean).join(' · ');$('#es-direct-pack').textContent=p.packVerified?BOX_MINIMUM+'. Boîtage fabricant : '+p.packPieces+' pièces / boîte · '+p.packArea+' m² / boîte.':'Boîtage fabricant à confirmer : commande directe indisponible pour cette référence.';$('#es-direct-quantity').value=existing?.inputQuantity||1;$('#es-direct-unit').value=existing?.inputUnit||'m2';$('#es-direct-loss').value=existing?.loss??10;const boxes=$('#es-direct-unit').value==='boxes';$('#es-direct-quantity').min=boxes?'1':'0.01';$('#es-direct-quantity').step=boxes?'1':'0.01';$('#es-direct-loss').disabled=boxes;$('#es-direct-add').textContent=existing?'Enregistrer la quantité':'Ajouter à ma sélection';updateDirect();$('#es-direct-dialog').showModal();}
$('#es-direct-form').oninput=updateDirect;
$('#es-direct-unit').onchange=()=>{const boxes=$('#es-direct-unit').value==='boxes',q=$('#es-direct-quantity');q.min=boxes?'1':'0.01';q.step=boxes?'1':'0.01';$('#es-direct-loss').disabled=boxes;updateDirect();};
$('#es-direct-form').onsubmit=event=>{event.preventDefault();try{const line=directValues(),index=state.items.findIndex(i=>i.type==='box'&&i.key===line.key);if(index<0){if(allItems().length>=200)throw Error('La sélection contient déjà 200 références.');state.items.push(line);}else state.items[index]=line;markChanged();renderGrid();$('#es-direct-dialog').close();status('Référence ajoutée à votre sélection · '+line.boxes+' boîte(s) · '+Number(line.orderArea).toLocaleString('fr-FR')+' m² à commander.');}catch(error){$('#es-direct-result').textContent=error.message;}};
function filterValues(){return {mode:state.mode,query:$('#es-search').value,collection:$('#es-collection').value,format:$('#es-format').value,color:$('#es-color').value,finish:$('#es-finish').value,slip:$('#es-slip').value,thickness:$('#es-thickness').value};}
function filtered(){const filters=filterValues();if(state.mode==='merchandising'){const query=norm(filters.query);return state.catalogue.merchandising.filter(p=>p.orderable!==false&&(!filters.collection||p.collection===filters.collection||p.relatedCollections?.includes(filters.collection))&&(!query||norm([p.reference,p.collection,p.description,/\bBASE\b/i.test(p.description)?'socle support':''].join(' ')).includes(query)));}return state.catalogue.products.filter(p=>sampleTileMatches(p,filters));}
function fillFormats(){if(state.mode==='merchandising')return;for(let pass=0;pass<2;pass++)for(const [key,label] of [['format','Tous les formats'],['color','Toutes les couleurs'],['finish','Toutes les finitions'],['slip','Toutes'],['thickness','Toutes les épaisseurs']]){const select=$('#es-'+key),prior=select.value,values=sampleFacetValues(state.catalogue.products,filterValues(),key);select.replaceChildren(new Option(label,''),...values.map(value=>new Option(value,value)));select.value=values.includes(prior)?prior:'';}}
function fillFilters(){const source=state.mode==='merchandising'?state.catalogue.merchandising.filter(p=>p.orderable!==false):state.catalogue.products.filter(p=>!p.legacy&&(state.mode==='box'||sampleIsEligible(p)));$('#es-collection').replaceChildren(new Option('Toutes les collections',''),...[...new Set(source.flatMap(p=>[p.collection,...(p.relatedCollections||[])]))].sort((a,b)=>a.localeCompare(b,'fr')).map(value=>new Option(value,value)));for(const key of ['format','color','finish','slip','thickness']){$('#es-'+key).value='';$('#es-'+key+'-label').hidden=state.mode==='merchandising';}fillFormats();}
function renderGrid(){if(!state.catalogue)return;const rows=filtered();$('#es-count').textContent=rows.length+' référence'+(rows.length===1?'':'s')+(state.mode==='box'?' Elios · bibliothèque de matières':'');$('#es-grid').replaceChildren();for(const item of rows.slice(0,state.limit)){
 const p=state.mode==='merchandising'?merchandisingPresentation(item):item;
 const key=p.key||p.id,merch=state.mode==='merchandising',selected=state.items.some(i=>i.type===state.mode&&i.key===key),card=document.createElement('article');card.className='es-card'+(merch?' es-card-merchandising':'')+(selected?' selected':'');const src=imageURL(p),title=p.color?p.collection+' · '+p.color:p.collection,details=p.color?[p.format,p.finish].filter(Boolean).join(' · '):[p.description,p.dimensions].filter(Boolean).join(' · ');
 const choices=merch?merchandisingChoices(state.catalogue,p):[],multiple=choices.length>1;
 const photoLabel=merch?'Choisir une référence de '+title:'Agrandir '+title;
 card.innerHTML=`<button class="es-photo" aria-label="${esc(photoLabel)}">${src?`<span class="es-piece ${p.shape==='chevron'?'es-piece-chevron':''} ${merch?'es-piece-sheet':''}" style="${samplePieceStyle(p)}"><img src="${esc(src)}" alt="${esc(title+(p.shape==='chevron'?' · Chevron':''))}" loading="lazy" decoding="async"></span>`:'Visuel à venir'}${p.definitionLimited?'<span>Définition native</span>':merch&&multiple?'<span>'+choices.length+' références · choisir ↗</span>':p.images?.length?'<span>Planche fabricant ↗</span>':''}</button><div class="es-card-body"><h3>${esc(title)}</h3><p>${esc(details)}</p><span class="es-ref">${esc(p.reference?'Réf. '+p.reference:'Code en cours de création')}</span>${merch?'<small class="es-merch-card-note">Attribution soumise à l’accord Elios · hors total à payer</small>':''}<div class="es-card-bottom"><strong>${state.mode==='vrac'?LABEL_AVAILABLE:state.mode==='box'?(p.packVerified?BOX_MINIMUM:'Boîtage à confirmer'):'Valeur HT : '+money(p.valueUnitHT)}</strong><button class="es-add" aria-pressed="${selected}">${state.mode==='box'?(selected?'Modifier la quantité':'Commander directement'):merch?(multiple?'Choisir la référence':selected?'Modifier le choix':'Choisir cet article'):selected?'Retirer':'Ajouter +'}</button></div></div>`;
 if(state.mode==='vrac'){const label=document.createElement('label');label.className='es-vrac-choice';label.textContent='Quantité avec étiquette';const select=document.createElement('select');select.setAttribute('aria-label','Quantité '+p.reference);select.append(new Option('1 pièce','1'),new Option('2 pièces','2'));select.value=String(state.items.find(i=>i.type==='vrac'&&i.key===key)?.quantity||1);select.onchange=()=>{const item=state.items.find(i=>i.type==='vrac'&&i.key===key);if(item){item.quantity=Number(select.value);markChanged();}};label.append(select);card.querySelector('.es-card-body').insertBefore(label,card.querySelector('.es-card-bottom'));}
 if(state.mode==='box'&&p.available3d){const compose=document.createElement('button');compose.type='button';compose.className='es-add es-compose';compose.textContent='Composer en 3D ↗';compose.onclick=()=>openBox({productKey:key});card.querySelector('.es-card-body').append(compose);}
 card.querySelector('.es-photo').onclick=()=>merch?chooseMerchandising(p):preview(p);card.querySelector('.es-add').onclick=()=>{if(state.mode==='box'){chooseDirectBox(p);return;}if(merch){chooseMerchandising(p);return;}if(selected)state.items=state.items.filter(i=>!(i.type===state.mode&&i.key===key));else{if(allItems().length>=200){status('La sélection contient déjà 200 références.');return;}state.items.push({type:state.mode,key,quantity:Number(card.querySelector('.es-vrac-choice select')?.value||1)});}markChanged();renderGrid();};card.querySelector('img')?.addEventListener('error',event=>{event.target.replaceWith(document.createTextNode('Visuel indisponible'));});$('#es-grid').append(card);
 }$('#es-more').hidden=rows.length<=state.limit;}
function renderCart(){const cart=$('#es-cart');cart.replaceChildren();if(!state.items.length&&!state.box)cart.innerHTML='<p class="es-empty">Les matières choisies<br>se retrouvent ici.</p>';for(const item of state.items){const p=lookup(item);if(!p)continue;const row=document.createElement('div');row.className='es-cart-row';const src=imageURL(p);row.innerHTML=`${src?`<span class="es-cart-piece"><span class="es-piece ${p.shape==='chevron'?'es-piece-chevron':''}" style="${samplePieceStyle(p)}"><img src="${esc(src)}" alt=""></span></span>`:'<span></span>'}<div><strong>${esc(p.collection)}${p.color?' · '+esc(p.color):''}</strong><small>${esc(p.reference||'Code à confirmer')} · ${esc(p.format||p.description)}${p.finish?' · '+esc(p.finish):''}</small>${item.type==='box'?'<small>'+Number(item.netArea??item.quantity).toLocaleString('fr-FR')+' m² nets · pertes '+Number(item.loss||0)+' %</small><small>'+item.boxes+' boîte(s) · '+Number(item.orderArea).toLocaleString('fr-FR')+' m² à commander</small><button class="es-add" data-edit-direct>Modifier la quantité</button>':item.type==='vrac'?'<small>'+LABEL_AVAILABLE+'</small><label>Quantité (1 ou 2 pièces)<input type="number" min="1" max="2" step="1" value="'+item.quantity+'" aria-label="Quantité '+esc(p.reference)+'"></label>':'<small>Valeur unitaire HT : '+money(p.valueUnitHT)+' · hors montant à payer</small><label>Quantité<input type="number" min="1" max="50" step="1" value="'+item.quantity+'"></label>'}</div><button class="es-remove" aria-label="Retirer ${esc(p.reference||p.description)}">×</button>`;row.querySelector('[data-edit-direct]')?.addEventListener('click',()=>chooseDirectBox(p));row.querySelector('.es-remove').onclick=()=>{state.items=state.items.filter(x=>x!==item);markChanged();renderGrid();};row.querySelector('input')?.addEventListener('change',e=>{const v=Number(e.target.value);if(!Number.isInteger(v)||v<1||v>(item.type==='vrac'?2:50)){e.target.value=item.quantity;return;}item.quantity=v;markChanged();renderGrid();});cart.append(row);}
 if(state.box){const row=document.createElement('div');row.className='es-cart-row';row.innerHTML=`<img src="${esc(state.box.visual||'')}" alt="Votre box"><div><strong>${esc(state.box.title||'Mon box expo')}</strong><small>${state.box.items.length} références · remise expo 50 %</small><button class="es-add">Reprendre en 3D</button><button class="es-add" data-download>Visuel HD ↓</button></div><button class="es-remove" aria-label="Retirer le box">×</button>`;row.querySelector('.es-add').onclick=()=>runProjectAction(async()=>{await preserveCurrentProject();await openBox({project:state.box.project,projectId:state.box.projectId||null,sourceBoxId:state.box.id});});row.querySelector('[data-download]').onclick=async()=>download(await(await fetch(state.box.visual)).blob(),'ELIOS-box-visuel-HD.png');row.querySelector('.es-remove').onclick=()=>{state.box=null;markChanged();};cart.append(row);}
 const merch=merchandisingValue(state.items,state.catalogue),count=allItems().length;
 $('.es-total').hidden=!hasBox();$('#es-merch-value').hidden=!merch.references;$('#es-merch-value-label').textContent=merch.incomplete&&merch.knownValueHT>0?'Valeur merchandising HT connue':'Valeur merchandising HT';$('#es-merch-value-amount').textContent=merch.incomplete&&merch.knownValueHT===0?'À confirmer':money(merch.knownValueHT)+(merch.incomplete?' + à confirmer':'');
 $('#es-cart-count').textContent=count+' article'+(count===1?'':'s');$('#es-review').disabled=!count;$('#es-total-label').textContent=state.quote?.incomplete?'Sous-total à payer HT connu':'À payer HT';$('#es-total').textContent=state.quote?money(state.quote.subtotalHT):count&&!hasBox()?money(0):'À chiffrer';$('#es-total-note').textContent=state.quote?.incomplete?'Certains tarifs de carrelage ou profilés restent à confirmer. Le merchandising est exclu du montant à payer.':'Le merchandising reste hors montant à payer, sous réserve d’attribution par Elios. Les box sont vérifiés avec votre compte LRF et arrondis aux boîtes complètes.';if(state.quote?.energyTax&&hasBox())$('#es-total-note').textContent+=' Taxe énergétique incluse : '+money(state.quote.energyTax.amountHT)+'.'+(state.quote.installation?.requested?' Pose LRF incluse : '+money(state.quote.installation.amountHT)+' HT, règlement séparé.':'');
}
function render(){if(!state.catalogue)return;renderGrid();renderCart();renderDraftButton();}
function mode(mode){state.mode=mode;state.limit=30;$('#es-search').value='';document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));$('#es-mode-title').textContent={vrac:'Les échantillons en vrac',box:'Votre exposition, sur mesure',merchandising:'Les outils pour votre magasin'}[mode];$('#es-mode-description').textContent={vrac:'Choisissez le format, l’antidérapance, l’épaisseur et la finition. Sélectionnez 1 ou 2 pièces dans le programme V9 avec étiquette.',box:'Commande par boîte complète — minimum 1 boîte. Retrouvez ici les références commerciales et l’atelier 3D.',merchandising:'Choisissez vos panneaux, kits, présentoirs et socles. Ajoutez un socle séparément avec sa quantité. Leur valeur HT est affichée pour information, hors montant à payer ; Elios décidera de leur attribution.'}[mode];$('#es-box-start').hidden=mode!=='box';$('#es-merch-catalogue').hidden=mode!=='merchandising';$('#es-merch-update').hidden=mode!=='merchandising'||Boolean(state.catalogue.merchandisingCatalogue);fillFilters();renderGrid();}
async function quote(){const turn=++quoteTurn,revision=state.revision,payload={items:allItems(),profiles:state.box?.profiles||0,installationRequested:state.installationRequested===true};const result=await api('quote',payload);if(turn!==quoteTurn||revision!==state.revision)throw Error('Votre sélection a changé. Vérifiez-la à nouveau.');if(result.quote?.catalogueVersion!==state.catalogue.version)throw Error('Rechargez la page pour utiliser le catalogue Elios en vigueur.');if(result.quote?.pricingVersion!==PRICING_VERSION)throw Error('Le service de chiffrage doit être actualisé pour calculer la taxe et la pose. Réessayez avant tout envoi.');state.quote=result.quote;renderCart();return result.quote;}
$('#es-installation-request').onchange=async event=>{state.installationRequested=event.target.checked&&hasBox();markChanged();$('#es-send-form').querySelector('[type=checkbox]').checked=false;await review();};
$('#es-print').onclick=async()=>{if(!state.quote||state.reviewRevision!==state.revision){$('#es-send-status').textContent='Vérifiez à nouveau le chiffrage avant d’imprimer.';return;}const button=$('#es-print');button.disabled=true;try{await printSampleRecap({customer:state.customer,details:formDetails(),quote:state.quote,visual:state.box?.visual||'',title:state.box?.title||'Votre récapitulatif Elios'});}catch(error){$('#es-send-status').textContent=error.message;}finally{button.disabled=false;}};
const reviewTable=sampleReviewTable;
function selectionPictures(){
 const cards=state.items.map(item=>{const p=lookup(item);if(!p)return '';const src=imageURL(p);return `<article class="es-recap-item">${src?`<span class="es-recap-photo"><span class="es-piece ${p.shape==='chevron'?'es-piece-chevron':''}" style="${samplePieceStyle(p)}"><img src="${esc(src)}" alt="${esc(p.collection+' · '+(p.color||p.description))}"></span></span>`:'<span class="es-recap-photo">Visuel à confirmer</span>'}<div><small>${item.type==='box'?'Box expo · '+item.boxes+' boîte(s) · '+Number(item.orderArea).toLocaleString('fr-FR')+' m² · pertes '+item.loss+' %':item.type==='vrac'?'Vrac · '+item.quantity+' pièce(s) avec étiquette':'Merchandising · '+item.quantity+' pièce(s)'}</small><strong>${esc(p.collection+' · '+(p.color||p.description))}</strong><span>${esc(p.reference||'Code à confirmer')}${p.format?' · '+esc(p.format):''}${p.finish?' · '+esc(p.finish):''}</span></div></article>`;}).join('');
 const project=state.box?.project,pans=project?.room?.expoWalls?.filter(w=>w.enabled).length;
 return `${state.box?`<section class="es-recap-box"><h3>${esc(state.box.title)}</h3><p>${pans?pans+' pan(s) · ':''}${project.floor?.expoEnabled===false?'Sans sol':'Avec sol'} · ${state.box.items.length} référence(s)</p><img src="${esc(state.box.visual)}" alt="Visuel HD de votre box expo"><small>Visuel HD enregistré avec le projet.</small></section>`:''}${cards?'<section class="es-recap-items"><h3>Références sélectionnées</h3>'+cards+'</section>':''}`;
}
async function review(){
 if(!state.customer){$('#es-login').showModal();return;}persist();const b=$('#es-review'),dialog=$('#es-review-dialog'),form=$('#es-send-form');b.disabled=true;state.reviewRevision=null;$('#es-send').disabled=true;$('#es-print').disabled=true;$('#es-installation-panel').hidden=!hasBox();$('#es-installation-request').checked=state.installationRequested===true;
 if(!dialog.open){for(const [key,value]of Object.entries(sampleRequestDetails(state.details,state.customer)))form.elements[key].value=value;clearPrepared();$('#es-info-status').textContent='';form.querySelector('[type=checkbox]').checked=false;$('#es-review-summary').innerHTML=selectionPictures()+'<p class="es-recap-total">Vérification des références et du chiffrage…</p>';dialog.showModal();}
 $('#es-send-status').textContent='Le projet est enregistré. Calcul du récapitulatif complet…';$('#es-retry-quote').hidden=true;
 try{const q=await quote();state.reviewRevision=state.revision;$('#es-review-summary').innerHTML=selectionPictures()+`${sampleChargesSummary(q)}${q.incomplete?'<p>Certains tarifs restent à confirmer par Elios.</p>':''}<details class="es-recap-details"><summary>Détail des ${q.rows.length} références${hasBox()?' et du chiffrage':''}</summary>${reviewTable(q)}</details>`;$('#es-send-status').textContent='';$('#es-send').disabled=false;$('#es-print').disabled=false;$('#es-send').textContent='Préparer le mail depuis mon compte';status('Projet et sélection enregistrés.');}
 catch(error){$('#es-send-status').textContent=error.message+' Votre projet et vos choix sont conservés.';$('#es-retry-quote').hidden=false;status('Projet enregistré · chiffrage à réessayer.');}finally{b.disabled=!allItems().length;}
}
function newBoxSession(owner){return {owner,bridgeId:crypto.randomUUID(),projectId:null,sourceBoxId:null,projectTitle:''};}
async function clearBoxDraft(owner,session){
 if(session?.restarting)throw Error('Un nouveau box est déjà en cours de création.');
 if(session)session.restarting=true;
 try{
  await draftWrites;
  if(owner!==state.owner||session!==boxSession)throw Error('Le compte ou le box a changé.');
  await boxStore('delete',boxDraftKey(owner));
  if(owner!==state.owner||session!==boxSession)throw Error('Le compte ou le box a changé.');
  pendingDraft?.reject(Error('Un nouveau box a été créé.'));
  state.draft=null;renderDraftButton();
 }finally{if(session)session.restarting=false;}
}
const boxDialog=$('#es-box-dialog');
const boxMobile=matchMedia('(max-width:760px), (pointer:coarse) and (max-width:1024px)');
let boxViewportFrame=0;
function fitBoxViewport(){
 boxViewportFrame=0;
 if(!boxDialog.open||!boxMobile.matches){
  boxDialog.style.removeProperty('--es-box-viewport-height');
  boxDialog.style.removeProperty('--es-box-viewport-top');
  return;
 }
 const viewport=window.visualViewport;
 if(viewport&&Math.abs(viewport.scale-1)>.01)return;
 const height=Math.floor(viewport?.height||innerHeight);
 if(!Number.isFinite(height)||height<=0)return;
 const top=Math.max(0,Math.round(viewport?.offsetTop||0));
 boxDialog.style.setProperty('--es-box-viewport-height',height+'px');
 boxDialog.style.setProperty('--es-box-viewport-top',top+'px');
}
function scheduleBoxViewport(){
 if(boxDialog.open&&!boxViewportFrame)boxViewportFrame=requestAnimationFrame(fitBoxViewport);
}
addEventListener('resize',scheduleBoxViewport);
addEventListener('pageshow',scheduleBoxViewport);
window.visualViewport?.addEventListener('resize',scheduleBoxViewport);
window.visualViewport?.addEventListener('scroll',scheduleBoxViewport);
boxMobile.addEventListener('change',scheduleBoxViewport);
boxDialog.addEventListener('close',fitBoxViewport);
async function openBox(options={}){
 if(!state.customer||!await refreshIdentity()){ $('#es-login').showModal();return;}
 const owner=state.owner,c=await credential();if(owner!==state.owner)return;
 const source=options.project?options:state.draft||state.box||{},session=newBoxSession(owner);
 const project=options.fresh?null:options.project||state.draft?.project||state.box?.project;
 if(options.fresh)await clearBoxDraft(owner,boxSession);
 else{
  session.projectId=source.projectId||null;
  session.sourceBoxId=source.sourceBoxId||(!options.project&&!state.draft?state.box?.id:null)||null;
  session.projectTitle=project?.title||source.title||'';
 }
 boxSession=session;
 if(project)await saveDraft(project,{dirty:source.dirty});
 const savedProject=await savedBoxProject(owner,session);
 if(owner!==state.owner||session!==boxSession)return;
 boxDraft={...(project?{project}:{}),...(savedProject?{savedProject}:{}),...(typeof source.dirty==='boolean'?{dirty:source.dirty}:{}),targetClientId:state.targetClientId||'',bridgeId:session.bridgeId,fresh:!project,...(options.productKey?{productKey:options.productKey}:{})};
 boxDialog.showModal();fitBoxViewport();if(!frame.src)frame.src=ELIOS_ORIGIN+'/elios-box.html?lang=fr';else{frame.contentWindow.postMessage({type:'lrf-configurator-session',...c},ELIOS_ORIGIN);postBox('lrf-elios-box-load',session,boxDraft);}
}
async function createBoxFromMenu(session,requestId){
 const owner=session.owner;
 await clearBoxDraft(owner,session);
 boxSession=newBoxSession(owner);
 boxDraft={bridgeId:boxSession.bridgeId,fresh:true,targetClientId:state.targetClientId||'',requestId};
 postBox('lrf-elios-box-load',boxSession,boxDraft);
 projectStatus('Nouveau box créé.');
}
async function saveBoxFromMenu(message,session){
 const owner=session.owner,b=message.box,project=b?.project;
 if(project?.version!==2||!Array.isArray(project.items)||!Array.isArray(project.room?.points))throw Error('Ce box n’est pas compatible.');
 const title=String(project.title||'').trim();
 if(message.review===false&&!b.visual){
  if(!title)throw Error('Donnez un nom au projet.');
  const record=await archiveProject(project,title);
  if(owner!==state.owner||session!==boxSession)return;
  $('#es-save-box-draft').textContent='Sauvegardé';
  projectStatus('Projet « '+record.title+' » sauvegardé dans Mes projets sur cet appareil.');
  confirmBoxSave(session,record,{requestId:message.requestId});
  return;
 }
 if(typeof b.visual!=='string'||b.visual.length>MAX_BOX_VISUAL_CHARS||!b.visual.startsWith('data:image/png;base64,'))throw Error('Le visuel HD du box n’a pas été transmis.');
 const legacyTitle=message.requestId?'':session.projectTitle;
 const items=linesForBox(b.report),saved=await archiveProject(project,legacyTitle||title||b.title),record={id:state.box?.projectId===saved.id?state.box.id:crypto.randomUUID(),projectId:saved.id,owner,title:saved.title,project:saved.project,visual:b.visual,items,profiles:b.report.profiles||0};
 await boxStore('put',record.id,record);
 await boxStore('put',saved.id,{...saved,sourceBoxId:record.id,visual:b.visual});
 if(owner!==state.owner||session!==boxSession)return;
 session.sourceBoxId=record.id;state.box=record;await saveDraft(saved.project);await refreshProjects();
 if(owner!==state.owner||session!==boxSession)return;
 markChanged();$('#es-box-dialog').close();status('Box et visuel HD enregistrés dans votre sélection.');
 confirmBoxSave(session,saved,{requestId:message.requestId,review:message.review===true});
 if(message.review)await review();else quote().catch(error=>status('Projet enregistré · '+error.message));
}
addEventListener('message',async event=>{
 if(event.source!==frame.contentWindow||event.origin!==ELIOS_ORIGIN)return;
 const message=event.data;
 if(['lrf-configurator-session-needed','lrf-configurator-ready'].includes(message?.type)){const session=boxSession,c=await credential();frame.contentWindow.postMessage(session&&session===boxSession&&session.owner===state.owner&&(c.idToken||c.sessionToken)?{type:'lrf-configurator-session',...c}:{type:'lrf-configurator-session-absent'},ELIOS_ORIGIN);}
 if(message?.type==='lrf-elios-box-ready'&&boxSession?.owner===state.owner)postBox('lrf-elios-box-load',boxSession,boxDraft||{});
 const session=boxSession;
 if(!boxBridgeMatches(message,session,state.owner)||session.restarting)return;
 if(message.type==='lrf-elios-box-draft'&&message.project?.version===2&&Array.isArray(message.project.items)){
  const pending=pendingDraft,legacyTitle=typeof message.dirty!=='boolean'?session.projectTitle:undefined;
  await saveDraft(message.project,{dirty:message.dirty,...(legacyTitle?{title:legacyTitle}:{})});if(pending&&pendingDraft===pending&&pending.session===session&&session===boxSession)pending.resolve(state.draft.project);
 }
 if(message.type==='lrf-elios-box-close')$('#es-box-dialog').close();
 if(message.type==='lrf-elios-box-save'||message.type==='lrf-elios-box-new'){
  try{
   if(message.type==='lrf-elios-box-new')await createBoxFromMenu(session,message.requestId);
   else await saveBoxFromMenu(message,session);
  }catch(error){
   postBox('lrf-elios-box-error',session,{error:error.message,requestId:message.requestId});
   if(session.owner===state.owner)projectStatus(error.message);
  }
 }
});
function requestDraft(){if(boxSession?.owner===state.owner)frame.contentWindow.postMessage({type:'lrf-elios-box-draft-request',bridgeId:boxSession.bridgeId},ELIOS_ORIGIN);}
$('#es-close-box').onclick=()=>{requestDraft();$('#es-box-dialog').close();};$('#es-box-dialog').addEventListener('cancel',requestDraft);
$('#es-open-box').onclick=()=>runProjectAction(()=>openBox());
function formDetails(){const form=$('#es-send-form');return sampleRequestDetails(Object.fromEntries(['name','email','telephone','address','note'].map(k=>[k,form.elements[k].value])));}
function rememberDetails(){state.details=formDetails();state.detailsUpdatedAt=new Date().toISOString();state.requestId=crypto.randomUUID();clearPrepared();const saved=persist();$('#es-info-status').textContent=saved?'Modifications conservées sur cet appareil. Cliquez sur Enregistrer pour les retrouver sur votre compte.':'Enregistrement local impossible. Cliquez sur Enregistrer mes informations.';return saved;}
$('#es-send-form').addEventListener('input',event=>{if(['name','email','telephone','address','note'].includes(event.target.name))rememberDetails();});
$('#es-save-info').onclick=async()=>{const owner=state.owner,details=formDetails(),button=$('#es-save-info');state.details=details;persist();button.disabled=true;$('#es-info-status').textContent='Enregistrement…';try{const result=await api('saveInfo',{details});if(owner===state.owner&&JSON.stringify(details)===JSON.stringify(formDetails())){state.detailsUpdatedAt=result.updatedAt||new Date().toISOString();persist();}if(owner===state.owner)$('#es-info-status').textContent=JSON.stringify(details)===JSON.stringify(formDetails())?'Informations enregistrées sur votre compte.':'Informations enregistrées. De nouvelles modifications restent à enregistrer.';}catch(error){if(owner===state.owner)$('#es-info-status').textContent=error.message+' Les modifications restent sur cet appareil si la sauvegarde locale a abouti.';}finally{button.disabled=false;}};
$('#es-send-form').onsubmit=async e=>{
 e.preventDefault();if(sendPending)return;if(state.reviewRevision!==state.revision){$('#es-send-status').textContent='La sélection a changé. Vérifiez à nouveau la demande.';return;}
 state.details=formDetails();if(!persist())return;
 sendPending=true;const owner=state.owner,id=state.requestId,revision=state.revision,button=$('#es-send');button.disabled=true;$('#es-send-status').textContent='Préparation du message et de ses visuels…';
 try{
  const {note,...contact}=state.details;await api('saveInfo',{details:state.details,detailsUpdatedAt:state.detailsUpdatedAt||''});
  if(owner!==state.owner||id!==state.requestId||revision!==state.revision)throw Error('Les informations ont changé. Préparez à nouveau le mail.');
  const result=await api('prepare',{requestId:id,title:state.box?.title||'Ma sélection d’échantillons Elios',items:allItems(),profiles:state.box?.profiles||0,installationRequested:state.installationRequested===true,project:state.box?.project,visual:state.box?.visual,contact,note});
  if(owner!==state.owner||id!==state.requestId||revision!==state.revision)return;
  if(result.prepared!==true||!result.mail)throw Error('La préparation du mail n’a pas été confirmée.');
  const files=sampleMailFiles(result.mail);state.prepared={...result,files,id};
  $('#es-mail-from').textContent=result.mail.from;$('#es-mail-to').textContent=result.mail.to.join(', ');$('#es-mail-cc').textContent=result.mail.cc.join(', ');
  $('#es-open-mail').href=sampleMailto(result.mail);$('#es-share-mail').hidden=!files.attachments.length||!navigator.canShare?.({files:files.attachments});$('#es-share-help').hidden=$('#es-share-mail').hidden;
  $('#es-confirm-sent').disabled=false;$('#es-mail-handoff').hidden=false;$('#es-send-status').textContent='Mail prêt · '+result.reference+'. Validez son envoi dans votre messagerie.';$('#es-mail-handoff').scrollIntoView({block:'nearest'});status('Mail préparé · envoi à terminer dans votre messagerie.');
 }catch(error){if(owner===state.owner)$('#es-send-status').textContent=error.message;}finally{button.disabled=false;sendPending=false;}
};
$('#es-download-mail').onclick=()=>{if(state.prepared)download(state.prepared.files.message,state.prepared.mail.filename);};
$('#es-share-mail').onclick=async()=>{
 const prepared=state.prepared;if(!prepared)return;
 try{await navigator.share({files:prepared.files.attachments,title:prepared.mail.subject,text:'À : '+prepared.mail.to.join(', ')+'\nCopie : '+prepared.mail.cc.join(', ')+'\n\n'+prepared.mail.subject+'\n\n'+prepared.mail.text});if(state.prepared===prepared)$('#es-send-status').textContent='Visuels partagés. Vérifiez À, Copie et le compte expéditeur dans votre messagerie, puis envoyez le mail.';}catch(error){if(error.name!=='AbortError')$('#es-send-status').textContent='Le partage n’a pas abouti. Utilisez le message complet ou téléchargez les visuels.';}
};
$('#es-download-pictures').onclick=()=>{if(state.prepared)for(const file of state.prepared.files.attachments)download(file,file.name);};
$('#es-copy-recipients').onclick=async()=>{if(!state.prepared)return;try{await navigator.clipboard.writeText('À : '+state.prepared.mail.to.join(', ')+'\nCopie : '+state.prepared.mail.cc.join(', '));$('#es-send-status').textContent='Destinataires copiés.';}catch{$('#es-send-status').textContent='Sélectionnez et copiez les adresses affichées ci-dessus.';}};
$('#es-confirm-sent').onclick=async()=>{
 const prepared=state.prepared;if(!prepared)return;const button=$('#es-confirm-sent');button.disabled=true;
 try{const result=await api('confirmClientSent',{requestId:prepared.id});if(state.prepared!==prepared)return;if(!result.reportedByClient)throw Error('Confirmation non enregistrée.');$('#es-send-status').textContent='Envoi déclaré par vos soins et enregistré · '+result.reference+'. Vérifiez le mail dans les messages envoyés de votre messagerie.';button.textContent='Envoi déclaré enregistré ✓';status('Envoi déclaré par le client · '+result.reference);}catch(error){if(state.prepared===prepared){$('#es-send-status').textContent=error.message;button.disabled=false;}}
};

$('#es-login-form').onsubmit=async event=>{event.preventDefault();const form=event.target,button=form.querySelector('button');button.disabled=true;try{const raw=form.elements.code.value.toUpperCase().replace(/\s/g,''),codeClient=/^\d{1,5}$/.test(raw)?'LRF-'+raw.padStart(5,'0'):raw;const response=await fetch('https://us-central1-le-roy-factory.cloudfunctions.net/createProSession',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({codeClient,departement:form.elements.key.value.trim()})});const data=await response.json();if(!response.ok||!data.success||!data.sessionToken)throw Error(data.error||'Code d’accès ou clé incorrect.');sessionStorage.setItem('lrfProSessionToken',data.sessionToken);window.LRF_PRO_SESSION?.write({...data.client,sessionToken:data.sessionToken});if(await refreshIdentity()){$('#es-login').close();status('Votre compte est connecté.');}else throw Error('L’accès Elios n’a pas été confirmé.');}catch(error){$('#es-login-status').textContent=error.message;}finally{button.disabled=false;}};
$('#es-account').onclick=()=>$('#es-login').showModal();$('#es-review').onclick=review;$('#es-retry-quote').onclick=review;$('#es-more').onclick=()=>{state.limit+=30;renderGrid();};for(const id of ['es-search','es-collection','es-format','es-color','es-finish','es-slip','es-thickness'])$('#'+id).addEventListener(id==='es-search'?'input':'change',()=>{state.limit=30;if(id==='es-slip'){$('#es-finish').value='';$('#es-thickness').value='';}if(id==='es-thickness')$('#es-finish').value='';if(id==='es-collection')for(const key of ['format','color','finish','slip','thickness'])$('#es-'+key).value='';fillFormats();renderGrid();});document.querySelectorAll('[data-mode]').forEach(button=>button.onclick=()=>mode(button.dataset.mode));document.querySelectorAll('[data-close]').forEach(button=>button.onclick=()=>button.closest('dialog').close());
addEventListener('lrf-pro-session-changed',()=>{state.quote=null;quoteTurn++;refreshIdentity();});
$('#es-connect').onclick=()=>$('#es-login').showModal();
$('#es-client-search').oninput=()=>{clearTimeout(clientTimer);clientTimer=setTimeout(findClients,250);};
$('#es-client-select').onchange=async event=>{persist();resetProjectDialogs();boxSession=null;boxDraft=null;frame.contentWindow?.postMessage({type:'lrf-configurator-session-absent'},ELIOS_ORIGIN);beginAccessCheck();state.targetClientId=event.target.value;state.quote=null;state.revision++;quoteTurn++;if(await refreshIdentity()){render();status('Création pour '+state.customer.societe+'.');}};
onIdTokenChanged(auth,()=>{refreshIdentity();});
try{await window.LRF_PRO_SESSION?.restore?.();await refreshIdentity();}catch(error){setAccess(false,error.message);}
