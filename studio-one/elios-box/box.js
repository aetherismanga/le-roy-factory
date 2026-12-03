import {mountBoxMobileControls} from './mobile-controls.js';
import {setBoxLoading} from './box-loading.js';
import {mountBoxSetup} from './box-setup.js';
import {mountBoxExports} from '../src/box-pose-transfer.js';
import {COLLECTIONS} from '../../shared/lrf-3d/surface-catalog.js';
import data from '../../shared/lrf-3d/commercial-surfaces.json' with {type:'json'};
import {createIdentity} from '../src/commerce/identity.js';
import {localStorage} from '../../shared/lrf-3d/demo-session.js';
import {API,esc,money,linesForBox,MAX_BOX_VISUAL_CHARS} from '../../assets/js/elios-samples-core.mjs';

const PARENTS=new Set(['https://leroyfactory.fr','https://www.leroyfactory.fr']);
const projectSignature=project=>JSON.stringify(project,(key,value)=>key==='tileCompositionReport'?undefined:value);

function collapseRoomActions(actions, label) {
 const options=document.createElement('details'), summary=document.createElement('summary');
 options.className='eb-room-options';
 summary.textContent=label;
 actions.before(options);
 options.append(summary,actions);
}

function simplifyRoomSidebar() {
 const start=document.querySelector('#room-open'), intro=start?.closest('.setting-section');
 if(start&&intro){
  start.textContent='Dimensions du box';
  intro.classList.add('eb-room-start');
 }
 const layout=document.querySelector('#room-layout-controls'), layoutActions=layout?.querySelector('.renovation-actions');
 if(layoutActions)collapseRoomActions(layoutActions,'Réglages de pose');
 const room=document.querySelector('#room-open-panel')?.closest('.room-section'), inserts=room?.querySelector('.room-inserts');
 if(inserts)collapseRoomActions(inserts,'Ouvertures et cloisons');
}

export function defaultBox(){
 const pick=(collection,color,format)=>{const p=data.products.find(p=>p.brand==='ELIOS'&&p.collection===collection&&p.colorId===color&&p.format===format);if(!p)throw Error('La référence de départ du box est indisponible.');return {collection,color,format,catalogueKey:p.key,reference:p.reference,finish:p.finish,groutColor:'Beige'};};
 const floor=pick('Creta','caramello','60x120'),wall=pick('Stone Icon','leccese','60x90'),paint={collection:'Peinture',color:'white',paintHex:'#eeeae0'},layout={width:1.2,height:.6,direction:'horizontal',pattern:'straight',x:0,y:0,groutWidth:2,shape:'rectangle'};
 return {version:2,title:'',room:{height:240,points:[[0,0],[240,0],[240,200],[0,200]]},floor:{...floor,zones:[],jointProfiles:[]},walls:[{...wall},{...paint},{...paint},{...paint}],items:[],renovation:{locked:false},plinths:{enabled:false},profiles:{enabled:false,internalCorners:false,color:'Argent',walls:[]},tileLoss:10,lighting:'day',brightness:115,temperature:4700,layouts:{floor:{...layout},walls:[{...layout,width:.9},layout,layout,layout]}};
}
export function mountEliosBox(api,{closeInspector=()=>{},resetHistory=()=>{}}={}){
 document.body.classList.add('elios-box');
 document.body.dataset.lrfHoverPreviews='off';
 const $=s=>document.querySelector(s),panel=document.createElement('section');let prior='',quote=null,flight=0,parentOrigin='',ready=false,sampleCredential={},targetClientId='',verified=false,setup=null,accessTurn=0,bridgeId='',draftTimer=null,pendingAction=null,saveBusy=false,baseline=null;
 let queuedProject=null,projectOpen=false,openingFrame=0,bridgeTimer,credentialCheck=null;
 try{const origin=new URL(document.referrer).origin;if(PARENTS.has(origin))parentOrigin=origin;}catch{}
 panel.id='elios-box-panel';panel.className='setting-section';panel.innerHTML='<h2>Votre box expo</h2><strong id="elios-box-total">Chiffrage au récapitulatif</strong><small id="elios-box-price-note"></small><div class="elios-box-actions"><button class="primary" id="elios-box-save">Enregistrer le projet et voir le récapitulatif →</button></div><details class="eb-edit-base"><summary>Modifier les dimensions et les revêtements de base</summary><button type="button" id="elios-box-edit">Modifier la base du box</button></details><p id="elios-box-status" role="status"></p>';
 $('#settings .panel-heading').after(panel);
 const projectMenu=$('#project-menu .project-menu-content'), saveButton=$('#save-project'), newButton=$('#reset'), titleInput=$('#project-title');
 const menuStatus=document.createElement('p');menuStatus.id='eb-project-status';menuStatus.setAttribute('role','status');menuStatus.className='eb-project-status';
 saveButton.textContent='Sauvegarder le projet';newButton.textContent='Nouveau projet';projectMenu.prepend(saveButton,newButton);projectMenu.append(menuStatus);
 titleInput.placeholder='Nom du projet';
 const getTitle=()=>titleInput.value;
 function setTitle(value){if(titleInput.value!==value){titleInput.value=value;titleInput.dispatchEvent(new Event('input',{bubbles:true}));}}
 titleInput.addEventListener('input',()=>setup?.syncTitle());
 const getProject=()=>({...api.exportProject(),title:getTitle().trim()});
 const hasUnsavedChanges=project=>projectSignature(project)!==baseline||!setup?.validDimensions();
 const status=text=>{$('#elios-box-status').textContent=text;};
 const projectStatus=text=>{menuStatus.textContent=text;status(text);};
 const post=message=>{if(parentOrigin)parent.postMessage(message.type.startsWith('lrf-elios-box-')?{...message,bridgeId}:message,parentOrigin);};
 function publishDraft(immediate=false){
  clearTimeout(draftTimer);
  if(!verified||!bridgeId||pendingAction?.type==='new')return;
  const current=bridgeId,send=()=>{
   if(!verified||current!==bridgeId)return;
   const project=getProject();post({type:'lrf-elios-box-draft',project,dirty:hasUnsavedChanges(project)});
  };
  if(immediate)send();else draftTimer=setTimeout(send,250);
 }
 function checkConnection(){
  if(!verified)throw Error('Connectez-vous avec votre code LRF.');
  if(!parentOrigin||!bridgeId)throw Error('Ouvrez le box depuis votre sélection Elios.');
 }
 function refreshProjectActions(){
  saveButton.disabled=newButton.disabled=saveBusy||!!pendingAction;
  $('#elios-box-save').disabled=saveBusy||!!pendingAction||!!setup?.isActive();
 }
 function requestParent(type,payload={}){
  if(pendingAction)throw Error('Une action est déjà en cours.');
  const requestId=crypto.randomUUID();
  const wait=new Promise((resolve,reject)=>{
   const settle=(fn,value)=>{clearTimeout(timer);pendingAction=null;refreshProjectActions();fn(value);};
   const timer=setTimeout(()=>settle(reject,Error('Le site n’a pas confirmé cette action. Réessayez.')),30000);
   pendingAction={type,requestId,resolve:value=>settle(resolve,value),reject:error=>settle(reject,error)};
  });
  refreshProjectActions();post({type:'lrf-elios-box-'+type,requestId,...payload});return wait;
 }
 function showOpeningError(message){
  clearTimeout(bridgeTimer);
  setBoxLoading('error',message,requestOpening);
 }
 function waitForBridge(){
  clearTimeout(bridgeTimer);
  bridgeTimer=setTimeout(()=>{
   if(!credentialCheck&&$('#elios-box-auth').dataset.state==='loading')showOpeningError('Le box n’a pas pu être ouvert. Réessayez.');
  },15000);
 }
 function requestOpening(){
  if(parent===window){askForLogin();return;}
  setBoxLoading('loading','Préparation de votre box…');
  post({type:'lrf-configurator-session-needed'});
  post({type:'lrf-elios-box-ready'});
  waitForBridge();
 }
 function askForLogin(){
  accessTurn++;verified=false;credentialCheck=null;sampleCredential={};
  clearTimeout(bridgeTimer);
  pendingAction?.reject(Error('Connectez-vous avec votre code LRF.'));
  setBoxLoading('login','Connectez-vous avec votre code LRF pour accéder au box.');
 }
 function hideLoading(){clearTimeout(bridgeTimer);setBoxLoading('ready');}
 function openingMessage(message){return message.fresh?'Création de votre box…':'Ouverture de votre projet…';}
 const identity=createIdentity(()=>null);identity.load().catch(()=>{});
 const report=()=>{const r=api.quantityReport();return {groups:r.groups.map(g=>Object.fromEntries(Object.entries(g).filter(([k])=>!/purchase|price|cost/i.test(k)))),profiles:r.profiles};};
 function rememberDraft(project=getProject()){
  try{localStorage.setItem('elios-box-current',JSON.stringify(project));}
  catch{status('Mémoire locale pleine. Pensez à exporter votre box.');}
  publishDraft(true);return project;
 }
 function changed(){
  if(!ready)return;
  const project=getProject(),signature=JSON.stringify(project);
  if(signature===prior)return;
  prior=signature;quote=null;flight++;
  setup?.syncTitle();
  $('#elios-box-total').textContent='Chiffrage à vérifier';$('#elios-box-price-note').textContent='';
  try{localStorage.setItem('elios-box-current',signature);}
  catch{status('Mémoire locale pleine. Pensez à exporter votre box.');}
  publishDraft();
 }
 function requireProjectName(){
  if(!getTitle().trim()){
   if(setup.isActive()){mobile.close();setup.focusTitle();}
   else{mobile.open();titleInput.focus();}
   throw Error('Indiquez le nom du projet.');
  }
  if(!setup.validDimensions())throw Error('Vérifiez les dimensions du box avant de le sauvegarder.');
  setTitle(getTitle().trim());
 }
 async function saveNamedProject(){
  checkConnection();requireProjectName();
  const project=rememberDraft();
  projectStatus('Sauvegarde du projet…');
  await requestParent('save',{review:false,box:{project}});
  projectStatus('Projet « '+project.title+' » sauvegardé.');
  return true;
 }
 async function capture(){if(!verified)throw Error('Connectez-vous avec votre code LRF.');status('Préparation du visuel HD…');const view=api.boxScene?.snapshot();try{api.boxScene?.frame('all',null,{aspect:16/9});const image=await api.captureHD({width:1920});if(typeof image!=='string'||!image.startsWith('data:image/png;base64,'))throw Error('La capture HD n’a pas pu être enregistrée.');if(image.length>MAX_BOX_VISUAL_CHARS)throw Error('Le visuel HD est trop volumineux. Votre brouillon est conservé.');return image;}finally{if(view)api.boxScene.restore(view);}}
 async function requestQuote(){if(!verified)throw Error('Connectez-vous avec votre code LRF.');const turn=++flight,snapshot=JSON.stringify(api.exportProject()),r=report(),token=sampleCredential.idToken;const response=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({action:'quote',items:linesForBox(r),profiles:r.profiles,...(sampleCredential.sessionToken?{sessionToken:sampleCredential.sessionToken}:{}),...(targetClientId?{targetClientId}:{})}),signal:AbortSignal.timeout(30000),cache:'no-store'}),value=await response.json();if(!response.ok||value.success!==true)throw Error(value.error||'Le chiffrage est indisponible.');if(turn!==flight||snapshot!==JSON.stringify(api.exportProject()))throw Error('Le box a changé. Relancez le chiffrage.');quote=value.quote;$('#elios-box-total').textContent=(quote.incomplete?'Sous-total : ':'Total : ')+money(quote.subtotalHT)+' HT';$('#elios-box-price-note').textContent=quote.incomplete?'Certaines lignes ou les profilés restent à confirmer.':'Hors pose et transport.';status(quote.rows.length+' références · remise expo 50 % appliquée.');return quote;}
 async function saveToSelection(){
  if(saveBusy||pendingAction)return;
  if(setup?.isActive())throw Error('Terminez le choix du sol et des murs avant d’enregistrer le projet.');
  checkConnection();requireProjectName();
  saveBusy=true;refreshProjectActions();const button=$('#elios-box-save');button.textContent='Préparation du visuel HD…';
  try{
   const r=report();linesForBox(r);const project=rememberDraft(),signature=projectSignature(project),visual=await capture();
   if(signature!==projectSignature(getProject()))throw Error('Le box a changé pendant la capture. Recommencez.');
   button.textContent='Enregistrement du projet…';
   await requestParent('save',{review:true,box:{title:project.title,project,visual,report:r}});
   status('Projet enregistré. Votre récapitulatif regroupe le box, le vrac et le merchandising.');
  }finally{saveBusy=false;refreshProjectActions();button.textContent='Enregistrer le projet et voir le récapitulatif →';}
 }
 const saveClick=()=>saveToSelection().catch(error=>status(error.message));$('#elios-box-save').onclick=saveClick;
 function load(project){
  const check=value=>{if(Array.isArray(value))return value.forEach(check);if(value&&typeof value==='object'){if(typeof value.collection==='string'&&value.collection!=='Peinture'&&COLLECTIONS[value.collection]?.brand!=='ELIOS')throw Error('Le box expo accepte uniquement les carrelages Elios et la peinture.');Object.values(value).forEach(check);}};
  check(project);if(!api.restoreProject(project))throw Error('Ce box n’est pas compatible.');
  prior=JSON.stringify(getProject());quote=null;$('#elios-box-total').textContent='Chiffrage à vérifier';api.boxScene?.sync();ready=true;rememberDraft();return true;
 }
 function chooseProduct(key){if(setup?.isActive()){setup.chooseProduct(key);return;}const p=data.products.find(p=>p.key===key&&p.brand==='ELIOS');if(!p)return;const c=COLLECTIONS[p.collection],color=c?.colors.find(c=>c.id===p.colorId);if(!color?.available3d){status('Ce visuel est disponible au catalogue ; sa matière 3D reste à confirmer.');return;}const kind=c.surfaces?.includes('floor')?'floor':'wall';if(kind==='wall')api.selectWall(0);api.setSurfaceCollection(kind,p.collection);api.setSurface(kind,p.colorId);api.setTileFormat(kind,p.format);api.selectSurfaceReference(kind,p.key);changed();}
 function loadSession(message){
  const action=pendingAction;
  if(action&&action.type!=='new')action.reject(Error('Le projet a changé pendant la sauvegarde.'));
  const previousBridge=bridgeId;
  bridgeId=typeof message.bridgeId==='string'?message.bridgeId:'';
  clearTimeout(draftTimer);targetClientId=String(message.targetClientId||'');
  try{
   if(message.fresh){load(defaultBox());setup.start(null);baseline=projectSignature(getProject());}
   else if(message.project){
    const clean=message.dirty===false||message.savedProject&&projectSignature(message.project)===projectSignature(message.savedProject);
    load(message.project);
    if(!message.project.room?.expoComplete)setup.start(message.project);else setup.finish();
    baseline=clean?projectSignature(getProject()):message.savedProject?projectSignature(message.savedProject):null;
   }
   if(message.productKey)chooseProduct(message.productKey);
   resetHistory();projectStatus('');projectOpen=true;hideLoading();
   if(action?.type==='new')action.resolve(message);
   publishDraft(true);
  }catch(error){
   bridgeId=previousBridge;action?.reject(error);projectStatus(error.message);
   if(action?.type!=='new')showOpeningError(error.message);
  }
 }
 function openQueuedProject(){
  if(!verified||!queuedProject||openingFrame)return;
  setBoxLoading('loading',openingMessage(queuedProject));
  // Paint the loading screen before restoring a project on an already-open iframe.
  openingFrame=requestAnimationFrame(()=>{
   openingFrame=requestAnimationFrame(()=>{
    openingFrame=0;
    if(!verified||!queuedProject)return;
    const message=queuedProject;queuedProject=null;loadSession(message);
   });
  });
 }
 addEventListener('message',event=>{
  if(event.source!==parent||!PARENTS.has(event.origin))return;
  const message=event.data;if(!message||typeof message!=='object')return;
  parentOrigin=event.origin;
  if(message.type==='lrf-configurator-session'){
   sampleCredential={...(typeof message.idToken==='string'?{idToken:message.idToken}:{}),...(typeof message.sessionToken==='string'?{sessionToken:message.sessionToken}:{})};verifyAccess();return;
  }
  if(message.type==='lrf-configurator-session-absent'){askForLogin();return;}
  if(message.type==='lrf-elios-box-load'){
   if(!message.fresh&&!message.project||pendingAction?.type==='new'&&(!message.fresh||message.requestId!==pendingAction.requestId))return;
   queuedProject=message;openQueuedProject();return;
  }
  if(message.bridgeId!==bridgeId)return;
  if(message.type==='lrf-elios-box-draft-request'){publishDraft(true);return;}
  const action=pendingAction;
  if(action&&message.requestId!==action.requestId)return;
  if(message.type==='lrf-elios-box-saved'){
   if(message.project){baseline=projectSignature(message.project);if(!action&&typeof message.title==='string')setTitle(message.title);}
   if(action?.type==='save')action.resolve(message);
   if(hasUnsavedChanges(getProject()))publishDraft(true);
  }
  if(message.type==='lrf-elios-box-error')action?.reject(Error(message.error||'L’action n’a pas abouti.'));
 });
 for(const selector of ['#back-to-quote','#quit-configurator']){
  const link=$(selector);if(!link)continue;
  link.onclick=event=>{event.preventDefault();rememberDraft();if(parentOrigin)post({type:'lrf-elios-box-close'});else location.href='https://leroyfactory.fr/echantillons-elios.html?mode=box';};
 }
 const brand=$('header .brand');if(brand){brand.href='https://leroyfactory.fr/echantillons-elios.html';brand.innerHTML='<img class="elios-lrf-logo" src="assets/showroom/lrf-logo.png" alt="LE ROY FACTORY"><span>ELIOS<br><small>BOX EXPO</small></span>';}
 const heading=$('.project-name>span');if(heading)heading.textContent='VOTRE BOX D’EXPOSITION';
 try{load(defaultBox());}catch(error){status(error.message);ready=true;}
 for(const [key,c] of Object.entries(COLLECTIONS))if(c.brand!=='ELIOS'&&key!=='Peinture')delete COLLECTIONS[key];
 // These controls remain native Studio One controls. Remove supplier choices
 // and furniture entry points only in this dedicated compiled variant.
 for(const select of [$('#floor-brand'),$('#wall-brand')])if(select)for(const option of [...select.options])if(!['ELIOS','Peinture'].includes(option.value))option.remove();
 simplifyRoomSidebar();
 const start=$('#room-open');if(start)start.onclick=()=>setup?.start(api.exportProject());
 document.addEventListener('click',event=>{const link=event.target.closest('a');if(!link||link.classList.contains('brand'))return;const href=link.getAttribute('href')||'';if(/^(index|accueil|maison)\.html/.test(href)){event.preventDefault();rememberDraft();if(parentOrigin)post({type:'lrf-elios-box-close'});else location.href='https://leroyfactory.fr/echantillons-elios.html?mode=box';}},true);
 setup=mountBoxSetup({api,load,requestQuote,getTitle,setTitle,onFocus:closeInspector,onFinish(){const project=api.exportProject();project.room.expoComplete=true;load(project);document.querySelector('.workspace-nav [data-workspace=room]')?.click();api.boxScene?.frame('all');}});
 mountBoxExports($('#project-menu .project-menu-content'),{status,getProject:()=>{
  if(!verified)throw Error('Connectez-vous avec votre code LRF.');
  return api.exportProject();
 }});
 const confirmNew=document.createElement('dialog');
 confirmNew.id='eb-new-project';confirmNew.className='eb-project-dialog';confirmNew.setAttribute('aria-labelledby','eb-new-project-title');
 confirmNew.innerHTML='<h2 id="eb-new-project-title">Nouveau projet</h2><p>Les modifications non sauvegardées du projet en cours seront perdues. Créer un nouveau box&nbsp;?</p><form method="dialog"><button type="submit" value="cancel" autofocus>Annuler</button><button type="submit" value="create">Créer le nouveau projet</button></form>';
 document.body.append(confirmNew);
 async function createNew(){
  checkConnection();clearTimeout(draftTimer);mobile.close();
  setBoxLoading('loading','Création de votre box…');
  try{await requestParent('new');}
  catch(error){
   if(verified){hideLoading();mobile.open();publishDraft();}
   throw error;
  }
 }
 const requestNew=()=>createNew().catch(error=>projectStatus(error.message));
 confirmNew.addEventListener('close',()=>{if(confirmNew.returnValue==='create')requestNew();});
 newButton.onclick=event=>{
  event.stopPropagation();
  if(!hasUnsavedChanges(getProject()))requestNew();
  else{confirmNew.returnValue='';confirmNew.showModal();}
 };
 saveButton.onclick=event=>{event.stopPropagation();saveNamedProject().catch(error=>projectStatus(error.message));};
 $('#elios-box-edit').onclick=()=>setup.start(api.exportProject());
 const mobile=mountBoxMobileControls(api);
 document.addEventListener('elios-setup-change',refreshProjectActions);refreshProjectActions();
 $('#room-view').onclick=()=>api.boxScene?.frame('all');
 async function verifyAccess(){
  const credentials=sampleCredential;
  if(!credentials.idToken&&!credentials.sessionToken){askForLogin();return;}
  const signature=JSON.stringify(credentials);
  if(credentialCheck===signature)return;
  credentialCheck=signature;
  const turn=++accessTurn;
  verified=false;
  setBoxLoading('loading','Vérification de votre session…');
  try{
   const response=await fetch(API,{
    method:'POST',headers:{'Content-Type':'application/json',...(credentials.idToken?{Authorization:'Bearer '+credentials.idToken}:{})},
    body:JSON.stringify({action:'context',...(credentials.sessionToken?{sessionToken:credentials.sessionToken}:{})}),
    cache:'no-store',signal:AbortSignal.timeout(30000)
   });
   if(turn!==accessTurn)return;
   if(response.status===401){askForLogin();return;}
   if(response.status===403){
    const result=await response.json().catch(()=>null);
    if(turn===accessTurn)showOpeningError(typeof result?.error==='string'&&result.error||'L’accès à Box Expo n’est pas activé pour ce compte.');
    return;
   }
   if(!response.ok||!(await response.json()).success)throw Error('Vérification indisponible');
   if(turn!==accessTurn)return;
   verified=true;
   if(queuedProject)openQueuedProject();
   else if(projectOpen&&pendingAction?.type!=='new'){hideLoading();publishDraft(true);}
   else if(!projectOpen)waitForBridge();
  }catch{
   if(turn!==accessTurn)return;
   showOpeningError('La vérification de votre session est indisponible. Réessayez.');
  }finally{if(turn===accessTurn)credentialCheck=null;}
 }
 requestOpening();
 api.elios={changed,save:()=>saveNamedProject().catch(error=>{projectStatus(error.message);return false;}),saveToSelection,quote:requestQuote,report,defaultBox,load,chooseProduct,inspectSurface:target=>setup?.inspectSurface(target)||false};return api.elios;
}
