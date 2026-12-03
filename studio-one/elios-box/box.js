import {mountBoxMobileControls} from './mobile-controls.js';
import {mountBoxSetup} from './box-setup.js';
import {mountBoxExports} from '../src/box-pose-transfer.js';
import {COLLECTIONS} from '../../shared/lrf-3d/surface-catalog.js';
import data from '../../shared/lrf-3d/commercial-surfaces.json' with {type:'json'};
import {createIdentity} from '../src/commerce/identity.js';
import {getSessionCredential} from '../src/commerce/client.js';
import {localStorage} from '../../shared/lrf-3d/demo-session.js';
import {API,esc,money,linesForBox,MAX_BOX_VISUAL_CHARS} from '../../assets/js/elios-samples-core.mjs';

const PARENTS=new Set(['https://leroyfactory.fr','https://www.leroyfactory.fr']);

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
 return {version:2,title:'Mon box expo Elios',room:{height:240,points:[[0,0],[240,0],[240,200],[0,200]]},floor:{...floor,zones:[],jointProfiles:[]},walls:[{...wall},{...paint},{...paint},{...paint}],items:[],renovation:{locked:false},plinths:{enabled:false},profiles:{enabled:false,internalCorners:false,color:'Argent',walls:[]},tileLoss:10,lighting:'day',brightness:115,temperature:4700,layouts:{floor:{...layout},walls:[{...layout,width:.9},layout,layout,layout]}};
}
export function mountEliosBox(api,{closeInspector=()=>{}}={}){
 document.body.classList.add('elios-box');
 document.body.dataset.lrfHoverPreviews='off';
 const $=s=>document.querySelector(s),panel=document.createElement('section');let prior='',quote=null,flight=0,parentOrigin='',ready=false,sampleCredential={},targetClientId='',verified=false,setup=null,accessTurn=0,bridgeId='',draftTimer=null,pendingSave=null,saveBusy=false;
 try{const origin=new URL(document.referrer).origin;if(PARENTS.has(origin))parentOrigin=origin;}catch{}
 panel.id='elios-box-panel';panel.className='setting-section';panel.innerHTML='<h2>Votre box expo</h2><strong id="elios-box-total">Chiffrage au récapitulatif</strong><small id="elios-box-price-note"></small><div class="elios-box-actions"><button class="primary" id="elios-box-save">Enregistrer le projet et voir le récapitulatif →</button></div><details class="eb-edit-base"><summary>Modifier les dimensions et les revêtements de base</summary><button type="button" id="elios-box-edit">Modifier la base du box</button></details><p id="elios-box-status" role="status"></p>';
 $('#settings .panel-heading').after(panel);
 const status=text=>{$('#elios-box-status').textContent=text;};
 const post=message=>{if(parentOrigin)parent.postMessage(message.type.startsWith('lrf-elios-box-')?{...message,bridgeId}:message,parentOrigin);};
 function publishDraft(immediate=false){clearTimeout(draftTimer);if(!verified||!bridgeId)return;const current=bridgeId,send=()=>{if(verified&&current===bridgeId)post({type:'lrf-elios-box-draft',project:api.exportProject()});};if(immediate)send();else draftTimer=setTimeout(send,250);}
 const gate=$('#elios-box-auth')||document.createElement('section');gate.id='elios-box-auth';gate.innerHTML='<h2>Votre espace exposition</h2><p role="status">Vérification de votre connexion LRF…</p><a href="https://leroyfactory.fr/echantillons-elios.html?mode=box" target="_top">Me connecter avec mon code LRF</a>';document.body.append(gate);
 const identity=createIdentity(()=>null);identity.load().catch(()=>{});
 const report=()=>{const r=api.quantityReport();return {groups:r.groups.map(g=>Object.fromEntries(Object.entries(g).filter(([k])=>!/purchase|price|cost/i.test(k)))),profiles:r.profiles};};
 function save(){const project=api.exportProject();localStorage.setItem('elios-box-current',JSON.stringify(project));publishDraft(true);status('Box enregistré sur cet appareil.');return project;}
 function changed(){if(!ready)return;const project=api.exportProject(),signature=JSON.stringify(project);if(signature!==prior){prior=signature;quote=null;flight++;$('#elios-box-total').textContent='Chiffrage à vérifier';$('#elios-box-price-note').textContent='';try{localStorage.setItem('elios-box-current',signature);publishDraft();}catch{status('Mémoire locale pleine. Exportez le box avant de quitter.');}}}
 async function capture(){if(!verified)throw Error('Connectez-vous avec votre code LRF.');status('Préparation du visuel HD…');const view=api.boxScene?.snapshot();try{api.boxScene?.frame('all',null,{aspect:16/9});const image=await api.captureHD({width:1920});if(typeof image!=='string'||!image.startsWith('data:image/png;base64,'))throw Error('La capture HD n’a pas pu être enregistrée.');if(image.length>MAX_BOX_VISUAL_CHARS)throw Error('Le visuel HD est trop volumineux. Votre brouillon est conservé.');return image;}finally{if(view)api.boxScene.restore(view);}}
 async function requestQuote(){if(!verified)throw Error('Connectez-vous avec votre code LRF.');const turn=++flight,snapshot=JSON.stringify(api.exportProject()),r=report(),token=sampleCredential.idToken;const response=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({action:'quote',items:linesForBox(r),profiles:r.profiles,...(sampleCredential.sessionToken?{sessionToken:sampleCredential.sessionToken}:{}),...(targetClientId?{targetClientId}:{})}),signal:AbortSignal.timeout(30000),cache:'no-store'}),value=await response.json();if(!response.ok||value.success!==true)throw Error(value.error||'Le chiffrage est indisponible.');if(turn!==flight||snapshot!==JSON.stringify(api.exportProject()))throw Error('Le box a changé. Relancez le chiffrage.');quote=value.quote;$('#elios-box-total').textContent=(quote.incomplete?'Sous-total : ':'Total : ')+money(quote.subtotalHT)+' HT';$('#elios-box-price-note').textContent=quote.incomplete?'Certaines lignes ou les profilés restent à confirmer.':'Hors pose et transport.';status(quote.rows.length+' références · remise expo 50 % appliquée.');return quote;}
 async function saveToSelection(){
  if(saveBusy)return;if(setup?.isActive())throw Error('Terminez le choix du sol et des murs avant d’enregistrer le projet.');if(!verified)throw Error('Connectez-vous avec votre code LRF.');if(!parentOrigin||!bridgeId)throw Error('Ouvrez le box depuis votre sélection Elios.');
  saveBusy=true;const button=$('#elios-box-save');button.disabled=true;button.textContent='Préparation du visuel HD…';
  try{const r=report();linesForBox(r);const project=save(),signature=JSON.stringify(project),visual=await capture();if(signature!==JSON.stringify(api.exportProject()))throw Error('Le box a changé pendant la capture. Recommencez.');button.textContent='Enregistrement du projet…';await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pendingSave=null;reject(Error('La confirmation d’enregistrement tarde. Votre brouillon est conservé ; revenez à votre sélection pour vérifier le projet.'));},30000);pendingSave={resolve:()=>{clearTimeout(timer);pendingSave=null;resolve();},reject:error=>{clearTimeout(timer);pendingSave=null;reject(error);}};post({type:'lrf-elios-box-save',review:true,box:{title:project.title,project,visual,report:r}});});status('Projet enregistré. Votre récapitulatif regroupe le box, le vrac et le merchandising.');}
  finally{saveBusy=false;button.disabled=false;button.textContent='Enregistrer le projet et voir le récapitulatif →';}
 }
 const saveClick=()=>saveToSelection().catch(error=>status(error.message));$('#elios-box-save').onclick=saveClick;
 function load(project){const check=value=>{if(Array.isArray(value))return value.forEach(check);if(value&&typeof value==='object'){if(typeof value.collection==='string'&&value.collection!=='Peinture'&&COLLECTIONS[value.collection]?.brand!=='ELIOS')throw Error('Le box expo accepte uniquement les carrelages Elios et la peinture.');Object.values(value).forEach(check);}};check(project);if(!api.restoreProject(project))throw Error('Ce box n’est pas compatible.');prior=JSON.stringify(api.exportProject());quote=null;$('#elios-box-total').textContent='Chiffrage à vérifier';api.boxScene?.sync();ready=true;save();return true;}
 function chooseProduct(key){if(setup?.isActive()){setup.chooseProduct(key);return;}const p=data.products.find(p=>p.key===key&&p.brand==='ELIOS');if(!p)return;const c=COLLECTIONS[p.collection],color=c?.colors.find(c=>c.id===p.colorId);if(!color?.available3d){status('Ce visuel est disponible au catalogue ; sa matière 3D reste à confirmer.');return;}const kind=c.surfaces?.includes('floor')?'floor':'wall';if(kind==='wall')api.selectWall(0);api.setSurfaceCollection(kind,p.collection);api.setSurface(kind,p.colorId);api.setTileFormat(kind,p.format);api.selectSurfaceReference(kind,p.key);changed();}
 addEventListener('message',event=>{if(event.source!==parent||!PARENTS.has(event.origin))return;parentOrigin=event.origin;if(event.data?.type==='lrf-configurator-session'){sampleCredential={...(typeof event.data.idToken==='string'?{idToken:event.data.idToken}:{}),...(typeof event.data.sessionToken==='string'?{sessionToken:event.data.sessionToken}:{})};verifyAccess();}if(event.data?.type==='lrf-configurator-session-absent'){accessTurn++;verified=false;gate.hidden=false;document.body.classList.add('elios-auth-locked');gate.querySelector('p').textContent='Connectez-vous avec votre code LRF pour accéder au box.';}if(event.data?.type==='lrf-elios-box-load'){try{bridgeId=typeof event.data.bridgeId==='string'?event.data.bridgeId:'';clearTimeout(draftTimer);targetClientId=String(event.data.targetClientId||'');if(event.data.fresh){load(defaultBox());setup?.start(null);}if(event.data.project){load(event.data.project);if(!event.data.project.room?.expoComplete)setup?.start(event.data.project);else setup?.finish();}if(event.data.productKey)chooseProduct(event.data.productKey);}catch(error){status(error.message);}}if(event.data?.type==='lrf-elios-box-draft-request'&&event.data.bridgeId===bridgeId)publishDraft(true);if(event.data?.type==='lrf-elios-box-saved'&&event.data.bridgeId===bridgeId){pendingSave?.resolve();status('Box et visuel HD enregistrés dans votre sélection.');}if(event.data?.type==='lrf-elios-box-error'&&event.data.bridgeId===bridgeId){const error=Error(event.data.error||'L’enregistrement a échoué.');pendingSave?.reject(error);status(error.message);}});
 for(const selector of ['#back-to-quote','#quit-configurator','#share-project','#save-project','#export-project']){const el=$(selector);if(!el)continue;el.onclick=event=>{event.preventDefault();if(selector==='#quit-configurator'||selector==='#back-to-quote'){save();if(parentOrigin)post({type:'lrf-elios-box-close'});else location.href='https://leroyfactory.fr/echantillons-elios.html?mode=box';}else saveClick();};}
 const brand=$('header .brand');if(brand){brand.href='https://leroyfactory.fr/echantillons-elios.html';brand.innerHTML='<img class="elios-lrf-logo" src="assets/showroom/lrf-logo.png" alt="LE ROY FACTORY"><span>ELIOS<br><small>BOX EXPO</small></span>';}
 const heading=$('.project-name>span');if(heading)heading.textContent='VOTRE BOX D’EXPOSITION';
 try{load(defaultBox());}catch(error){status(error.message);ready=true;}
 for(const [key,c] of Object.entries(COLLECTIONS))if(c.brand!=='ELIOS'&&key!=='Peinture')delete COLLECTIONS[key];
 // These controls remain native Studio One controls. Remove supplier choices
 // and furniture entry points only in this dedicated compiled variant.
 for(const select of [$('#floor-brand'),$('#wall-brand')])if(select)for(const option of [...select.options])if(!['ELIOS','Peinture'].includes(option.value))option.remove();
 simplifyRoomSidebar();
 const start=$('#room-open');if(start)start.onclick=()=>setup?.start(api.exportProject());
 document.addEventListener('click',event=>{const link=event.target.closest('a');if(!link||link.classList.contains('brand'))return;const href=link.getAttribute('href')||'';if(/^(index|accueil|maison)\.html/.test(href)){event.preventDefault();save();if(parentOrigin)post({type:'lrf-elios-box-close'});else location.href='https://leroyfactory.fr/echantillons-elios.html?mode=box';}},true);
 setup=mountBoxSetup({api,load,requestQuote,onFocus:closeInspector,onFinish(){const project=api.exportProject();project.room.expoComplete=true;load(project);document.querySelector('.workspace-nav [data-workspace=room]')?.click();api.boxScene?.frame('all');}});
 mountBoxExports($('#project-menu .project-menu-content'),{status,getProject:()=>{
  if(!verified)throw Error('Connectez-vous avec votre code LRF.');
  return api.exportProject();
 }});
 const reset=$('#reset');if(reset)reset.onclick=()=>{load(defaultBox());setup.start(null);};
 $('#elios-box-edit').onclick=()=>setup.start(api.exportProject());
 const mobile=mountBoxMobileControls(api);
 document.addEventListener('elios-setup-change',()=>{$('#elios-box-save').disabled=saveBusy||!!setup?.isActive();});
 $('#room-view').onclick=()=>api.boxScene?.frame('all');
 async function verifyAccess(){const turn=++accessTurn;try{const response=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json',...(sampleCredential.idToken?{Authorization:'Bearer '+sampleCredential.idToken}:{})},body:JSON.stringify({action:'context',...(sampleCredential.sessionToken?{sessionToken:sampleCredential.sessionToken}:{})}),cache:'no-store',signal:AbortSignal.timeout(30000)}),result=await response.json();if(!response.ok||!result.success)throw Error(result.error||'Connexion LRF requise.');if(turn!==accessTurn)return;verified=true;gate.hidden=true;document.body.classList.remove('elios-auth-locked');const project=api.exportProject();if(!project.room?.expoComplete&&!setup.isActive())setup.start(project.room?.expoWalls?project:null);publishDraft(true);}catch(error){if(turn!==accessTurn)return;verified=false;gate.hidden=false;document.body.classList.add('elios-auth-locked');gate.querySelector('p').textContent=error.message;}}
 post({type:'lrf-configurator-session-needed'});post({type:'lrf-elios-box-ready'});api.elios={changed,save,saveToSelection,quote:requestQuote,report,defaultBox,load,chooseProduct,inspectSurface:target=>setup?.inspectSurface(target)||false};return api.elios;
}
