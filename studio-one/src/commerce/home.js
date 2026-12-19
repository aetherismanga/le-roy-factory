import {itemDimensions,isFloorItem} from '../composition.js';
import {PAIRED_FIXING_NOTE} from '../../../shared/lrf-3d/paired-basin-placement.js';
import {mountTileComposition} from '../../../shared/lrf-3d/tile-composition-ui.js';
import {getSessionCredential} from './client.js';
import {FINISHES as PRESENTATION_FINISHES} from '../finishes.js';
import {isRandalPresentation} from '../../../shared/lrf-3d/randal-client-access.js';
import {createRandalPresentation} from '../../../shared/lrf-3d/randal-presentation-ui.js';
import '../facade-i18n.js';
import {initI18n,onLocaleChange,translateText as t,translateDOM} from '../../../shared/lrf-3d/i18n/index.js';
import {localStorage,demoRoute,setDemoVariant} from '../../../shared/lrf-3d/demo-session.js';
initI18n();setDemoVariant('studio-one');
import {PUBLIC_COMPOSITIONS} from '../../../shared/lrf-3d/public-compositions.js';
import {mountPublicCompositionsGallery} from '../../../shared/lrf-3d/public-compositions-ui.js';
import {publicCompositionURL,navigatePublicComposition} from '../../../shared/lrf-3d/public-composition-routes.js';
import {resumeStudioEntry} from './start-entry.js';
import {fullTopDrawerAvailable,drawerDescription} from '../../../shared/lrf-3d/drawer-options.js';
import '../viewport.js';
import {partnerForProject,callbackRecipients,mountPartnerReturn} from './partner-context.js';
import {createWorkspace} from './workspace.js';
import {mountQuoteProjectDetails} from '../../../shared/lrf-3d/commerce/randal-quote-project-details.js';
let quoteProjectContext=()=>({key:'public',enabled:false,details:null,adviser:null});
let quoteProjectFields=null;
import {createProjectNavigation} from './navigation.js';
import {CATALOG as C} from './catalog.js';
import {money,quoteProject,finish} from './pricing.js';
import {COLUMN_HANDLE_CHOICES,COLUMN_HANDLE_SIDES} from '../column-handle.js';
import {furnitureOrderRows} from './order-summary.js';
import {initialDraft,normalizeDraft,draftProject,DRAFT_KEY,TRANSFER_KEY} from './guided.js';
import {createIdentity,privateMarkup,existingAdministrator} from './identity.js';
import {chipStyle,APPEARANCE} from './appearance.js';
import {PAIRED_WIDTH,WIDTH_PRESETS,validCompositionWidth,topAvailable,cabinetUnitWidth} from '../configuration.js';
import {mountBasinPlacement} from '../../../shared/lrf-3d/basin-placement.js';
import {SOLID_FAMILIES,solidPlan,solidDescription,integratedTop,defaultBasinColor} from '../solid-surface-catalog.js';
import {basinColors,basinLayouts,basinEntry,resolveBasinLayout} from '../basins.js';
import {cabinetDrawing,bevelSection,columnDrawing} from './visuals.js';
import {FLOW_KEY,QUOTE_KEY,QUOTE_CONTEXT,ACTIVE_ID,CURRENT_KEY,SAVED_KEY,ORDER_TO,readStored,checkedProject,storeQuote,saveComposition,orderText,composeLinks} from './flow.js';
const homePublicGallery=mountPublicCompositionsGallery({getCompositions:()=>PUBLIC_COMPOSITIONS,getCurrentVariant:()=>'studio-one',onPreview:c=>{navigatePublicComposition(c,'preview');},onCopy:c=>{navigatePublicComposition(c,'copy');},onNavigate:({composition,mode})=>{navigatePublicComposition(composition,mode);}});
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
if(new URLSearchParams(location.hash.slice(1)).has('projet'))location.replace(demoRoute('atelier.html'+location.hash));
const read=(key,fallback=null)=>{try{return readStored(localStorage,key,fallback);}catch{return fallback;}};
const routeParams=new URLSearchParams(location.search);
if(routeParams.get('new')==='1'){for(const key of [DRAFT_KEY,TRANSFER_KEY,CURRENT_KEY,QUOTE_KEY,QUOTE_CONTEXT,FLOW_KEY,ACTIVE_ID])localStorage.removeItem(key);routeParams.delete('new');history.replaceState({},'',location.pathname+'?'+routeParams+location.hash);}
let draft=initialDraft(),view='home',step=0,project=null,projectTitle=t('Ma salle de bains'),siteReference='',quoteMode='guided',session=null,guest=null,orderPurpose='send';
let preview=null,previewPromise=null,previewModulePromise=null,previewFailed=false,previewTurn=0,lastPreviewProject=null,identityStarted=false,previewScope='composition',previewCapture=0,cachedThumbnail=null,cachedThumbnailConfiguration='';
const columnThumbnails=new Map();
const columnThumbnailKey=()=>JSON.stringify([draft.columnFinish,draft.columnHandleColor,draft.columnHandleSide]);
const warmPreview=()=>{if(!previewModulePromise)previewModulePromise=import('./live-preview.js').catch(()=>{previewModulePromise=null;return null;});};
const identity=createIdentity(()=>currentComposition(),state=>{session=state;renderAccount();});
let tileComposition=null;
function furnitureDocument(){const q=quoteProject(project);return {brand:'STUDIO ONE',title:project?.title,siteReference:project?.siteReference,customer:documentClient()||documentGuest()||{},rows:q.rows.map(row=>({name:row.name,reference:row.ref,detail:row.detail+drawerDescription(project,q.rows,row),total:Number.isInteger(row.publicTTC)?row.publicTTC/100:null})),total:Number.isInteger(q.publicTTC)?q.publicTTC/100:null,subtotal:q.subtotal/100,privateCode:session?.client?session.privateCode||'':''};}
tileComposition=mountTileComposition({getProject:()=>project,getCredential:getSessionCredential,getCustomer:()=>documentClient()||documentGuest()||{},getFurnitureDocument:furnitureDocument,getIdentity:()=>session,changed:()=>{const tiles=tileComposition?.isTiles;document.querySelector('.quote-photoreal').hidden=tiles;document.querySelector('#quote-status').textContent='';}});
let presentationActive=false;
const randalPresentation=createRandalPresentation({products:{catalog:C,finishes:PRESENTATION_FINISHES,normalizeDraft,draftProject,initialDraft},onVisibility:active=>{presentationActive=active;previewTurn++;preview?.setActive(!active);if(!active&&view==='quote')updatePreview(project);},getIdentity:()=>identity.state,getProject:currentComposition,createPreview:(host,options)=>import('./live-preview.js').then(m=>m.createPreview(host,options)),onChange:data=>{project=checkedProject(data);storeQuote(localStorage,project,quoteMode);if(view==='quote'&&!presentationActive)updatePreview(project);projectWorkspace.checkpoint();}});
document.body.classList.add('randal-access-pending');
try{draft=normalizeDraft(read(DRAFT_KEY,initialDraft()));const prior=read(QUOTE_KEY);if(prior){projectTitle=prior.title||projectTitle;siteReference=prior.siteReference||'';}}catch{}
function navigationProject(){try{if(view==='quote'&&project)return project;if(view==='wizard')return {...draftProject(draft),title:projectTitle,siteReference};const prior=read(FLOW_KEY);if(prior?.view==='atelier'||prior?.view==='quote')return read(CURRENT_KEY)||read(QUOTE_KEY);if(read(DRAFT_KEY))return {...draftProject(draft),title:projectTitle,siteReference};}catch{}return null;}
const projectNavigation=createProjectNavigation({getProject:navigationProject,save:p=>saveComposition(localStorage,p,{id:localStorage.getItem(ACTIVE_ID)||null})});
mountPartnerReturn(projectNavigation);
function currentComposition(){try{if(view==='quote')return project;if(view==='wizard'&&step>0)return {...draftProject(draft),title:projectTitle,siteReference};}catch{}return null;}
function commercialChanged(){if(!identityStarted){identityStarted=true;identity.load();}else identity.schedule();}
function documentGuest(){if(!guest)return null;const c=session?.client;return c?guest.forClient===(c.codeClient||c.email)?guest:null:guest.forClient?null:guest;}
function documentClient(){const dossier=quoteProjectContext().adviser;if(dossier)return dossier;const c=session?.client;if(!c)return null;return guest?.forClient===(c.codeClient||c.email)?{...c,contact:guest.name||c.contact,email:guest.email||c.email,telephone:guest.telephone||c.telephone,adresse:guest.adresse||c.adresse,codePostal:guest.codePostal||c.codePostal,ville:guest.ville||c.ville}:c;}
function customerMarkup(c){if(!c)return '';return '<strong translate="no">'+esc(c.societe||c.name||c.contact||'')+'</strong><span translate="no">'+[c.codeClient,c.contact,c.adresse,[c.codePostal,c.ville].filter(Boolean).join(' '),c.email,c.telephone].filter(Boolean).map(esc).join('<br>')+'</span>';}
function renderLiveQuote(){const p=currentComposition();if(!p)return;const q=quoteProject(p);$('#estimate-total').textContent=money(q.publicTTC);$('#estimate-lines').innerHTML=q.rows.map(r=>`<article><div><strong>${esc(r.name)}</strong><small>${esc(r.detail+drawerDescription(p,q.rows,r))}<br>Réf. ${esc(r.ref)}</small></div><b>${money(r.publicTTC)}</b></article>`).join('');}
function onBasinSelect(itemId){
 if(view==='quote'&&quoteMode==='scene'){persistQuote();launch(project,{editBasin:itemId});return;}
 if(view==='wizard'||view==='quote'){switchView('wizard',2);$('#basinLayout')?.focus({preventScroll:true});}
}
async function updatePreview(p){
 const canIsolate=view==='wizard'&&step===3&&draft.column;if(!canIsolate)previewScope='composition';
 const displayed=previewScope==='column'?{...p,items:p.items.filter(i=>i.type==='column')}:p;
 lastPreviewProject=displayed;const ticket=++previewTurn,host=$('#preview-canvas'),status=$('#preview-status');host.dataset.configuration=JSON.stringify(displayed.items.map(i=>({type:i.type,settings:i.settings})));host.dataset.scope=previewScope;
 $('#preview-views').hidden=!canIsolate;$('#preview-composition').setAttribute('aria-pressed',String(previewScope==='composition'));$('#preview-column').setAttribute('aria-pressed',String(previewScope==='column'));
 $('#preview-label').textContent=previewScope==='column'?'Colonne STUDIO ONE · réf. 14177':p.items.filter(i=>['cabinet','column','mirror'].includes(i.type)).length+' élément(s) · aperçu du mobilier';
 if(previewFailed)return;
 try{
  // Paint the selected control before preparing the next 3D image; rapid choices
  // collapse to the latest request instead of blocking the pointer interaction.
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));if(ticket!==previewTurn)return;
  if(!previewPromise){status.hidden=false;status.querySelector('span').textContent='Préparation de votre composition 3D…';previewPromise=(previewModulePromise||import('./live-preview.js')).then(m=>{if(!m)throw Error('Aperçu indisponible');preview=m.createPreview(host,{onBasinSelect});return preview;});}
  const engine=await previewPromise;if(ticket!==previewTurn)return;engine.setActive(true);await engine.update(displayed);
  if(ticket!==previewTurn)return;status.hidden=true;$('#preview-retry').hidden=true;
  clearTimeout(previewCapture);if(previewScope==='composition')previewCapture=setTimeout(()=>{if(ticket!==previewTurn||!currentComposition())return;cachedThumbnail=engine.snapshot({thumbnail:true});cachedThumbnailConfiguration=JSON.stringify(currentComposition().items);checkpointHome({create:false,capture:true});},220);
  if(view==='wizard'&&step===3){
   const png=await engine.thumbnail(draftProject({...draft,column:true}));
   if(ticket===previewTurn&&png&&$('#column-thumbnail')){columnThumbnails.set(columnThumbnailKey(),png);const img=document.createElement('img');img.src=png;img.alt='Colonne STUDIO ONE 14177 en 3D · '+finish(draft.columnFinish).name;$('#column-thumbnail').replaceChildren(img);}
  }
  return ticket===previewTurn;
 }catch(e){if(ticket!==previewTurn)return;previewFailed=true;if(!preview){previewPromise=null;host.querySelector('canvas')?.remove();}status.hidden=false;status.dataset.reason=e.message;status.querySelector('span').textContent='La composition 3D ne peut pas s’afficher. Vérifiez WebGL et votre connexion. Vos choix sont conservés.';$('#preview-retry').hidden=false;}
}
function attachPreview(){const on=view==='quote'||view==='wizard'&&step>0,shell=$('#preview-shell');shell.hidden=!on;$('#live-estimate').hidden=!(view==='wizard'&&step>0);if(!on){previewTurn++;clearTimeout(previewCapture);preview?.setActive(false);return;}const parent=view==='quote'?$('#quote-layout'):$('#wizard-body');if(shell.parentElement!==parent)parent.prepend(shell);const p=currentComposition();if(p){updatePreview(p);if(view==='wizard')renderLiveQuote();commercialChanged();}}
function error(message,target='#form-status'){const element=$(target);if(element)element.textContent=message;}
function reportDraftSaveError(cause){
 const message=['QuotaExceededError','SecurityError'].includes(cause?.name)
  ? 'Le stockage est indisponible. Gardez cette page ouverte.'
  : cause?.message||'L’enregistrement du brouillon a échoué.';
 error(message);
}
function persistDraft(){
 try{
  localStorage.setItem(DRAFT_KEY,JSON.stringify(draft));
  localStorage.setItem(FLOW_KEY,JSON.stringify({view:'wizard',step}));
 }catch(cause){reportDraftSaveError(cause);}
}
function image(url,alt){return `<img src="${esc(url)}" alt="${esc(alt)}" loading="lazy" decoding="async">`;}
// Viewport crops only: keep the official files intact and exclude their old
// embedded dimension drawings, bevel insets and fragments of neighbouring rows.
function officialPhoto(model){if(model.photoImage)return `<img class="product-photo model-photo" src="${esc(model.photoImage)}" alt="Photographie RANDAL STUDIO ONE — ${esc(model.name)}, caisson ${model.bodyHeight} cm et pieds ${model.legHeight} cm" width="1695" height="1696" decoding="async">`;const y={two:4,three:15,'one-xl':49,'two-xl':30}[model.id];return `<svg class="product-photo" viewBox="8 ${y} 437 ${316-y}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Photographie RANDAL — ${esc(model.name)}"><image href="${esc(model.image)}" width="978" height="318"/></svg>`;}
function productCard(id,title,detail,url,selected,extra=''){return `<button type="button" class="product-card" data-choice="${esc(id)}" aria-pressed="${selected}">${url?image(url,title):extra||'<div class="empty-product">Sans</div>'}<strong>${esc(title)}</strong><small>${esc(detail)}</small></button>`;}
function field(id,label,value,values){return `<label>${esc(label)}<select id="${id}">${values.map(([v,name])=>`<option value="${esc(v)}" ${String(v)===String(value)?'selected':''}>${esc(name)}</option>`).join('')}</select></label>`;}
function swatches(key,values,value){return `<div class="swatches" role="group" aria-label="${key==='basinColor'?'Couleur de la vasque':'Finition'}">${values.map(f=>`<button type="button" data-swatch="${key}" data-value="${esc(f.id||f.code)}" aria-pressed="${(f.id||f.code)===value}"><span class="chip" style="${key==='finish'||key==='columnFinish'?chipStyle(f.id):'background:'+esc(basinColors(draft.top).find(c=>c.id===(f.id||f.code))?.hex||f.hex)}"></span>${esc(f.name)}</button>`).join('')}</div>`;}
function facadeChoice(){return `<label class="facade-choice"><input id="guided-facade-mode" type="checkbox" aria-label="Façade encastrée" aria-describedby="guided-facade-note" ${draft.facadeMode==='inset'?'checked':''}><span><strong>Façade encastrée</strong><small id="guided-facade-note">Chants gauche et droit visibles de 19 mm, dans la finition du meuble.</small></span></label>`;}
function updateURL(next,nextStep,replace=false){const url=new URL(location.href);url.hash='';url.searchParams.delete('step');if(next==='home')url.searchParams.delete('view');else url.searchParams.set('view',next==='wizard'?'configure':'quote');if(next==='wizard')url.searchParams.set('step',String(nextStep));history[replace?'replaceState':'pushState']({view:next,step:nextStep},'',url);}
function switchView(next,nextStep=step,{history=true,replace=false}={}){
 view=next;step=Math.min(4,Math.max(0,Number.isInteger(nextStep)?nextStep:0));
 if(view==='quote'&&!project){try{project=checkedProject(read(QUOTE_KEY)||read(CURRENT_KEY));projectTitle=project.title||projectTitle;quoteMode=read(QUOTE_CONTEXT,{mode:'scene'}).mode;}catch{view='home';}}
 document.body.dataset.view=view;dispatchEvent(new Event('lrf-project-activated'));document.body.dataset.step=String(step);$('#landing').hidden=view!=='home';$('#wizard-panel').hidden=view!=='wizard';$('#quote-panel').hidden=view!=='quote';$('#return-home').hidden=view==='home';$('#open-3d').hidden=view!=='quote';
 if(history)updateURL(view,step,replace);
 if(view==='wizard'){renderWizard();persistDraft();}
 if(view==='quote'){renderQuote();$('#quote-heading').focus({preventScroll:true});}if(view==='home'){if(!$('#landing-image').getAttribute('src'))$('#landing-image').src=C.media+'hero-meuble-hd.webp';attachPreview();}
 document.documentElement.removeAttribute('data-initial-view');
 if(view==='wizard'&&step===0){if('requestIdleCallback'in window)requestIdleCallback(warmPreview,{timeout:1200});else setTimeout(warmPreview,120);}
}
function patchDraft(patch){
 const next={...draft,...patch};let note='';
 if(Object.hasOwn(patch,'width')&&(!topAvailable(next.top,next.width)||next.width===PAIRED_WIDTH&&next.top==='bare')){
  next.top=next.width===PAIRED_WIDTH?'tampa':'plain';next.basinColor=defaultBasinColor(next.top);
  note=next.width===PAIRED_WIDTH?'Deux caissons de 70 cm sous un plan double vasque.':'Le plan assorti est sélectionné pour cette largeur.';
 }
 if(integratedTop(next.top)||['neris','torne'].includes(next.top)){
  next.basinLayout=resolveBasinLayout(next.top,next.width,next.format,next.basinLayout,draft);
  if(!basinEntry(next.top,next.basinColor,next.width,next.format,next.basinLayout))next.basinColor=defaultBasinColor(next.top);
 }
 try{const normalized=normalizeDraft(next);if(JSON.stringify(normalized)===JSON.stringify(draft))return;draft=normalized;project=null;
  if(step===0){if(Object.hasOwn(patch,'facadeMode')){renderWizard();$('#guided-facade-mode')?.focus({preventScroll:true});}for(const card of document.querySelectorAll('[data-model]')){const selected=card.dataset.model===draft.format;card.setAttribute('aria-pressed',String(selected));if(selected&&!card.querySelector('.selected-mark')){const mark=document.createElement('span');mark.className='selected-mark';mark.setAttribute('aria-hidden','true');mark.textContent='✓';card.append(mark);}else if(!selected)card.querySelector('.selected-mark')?.remove();}}
  else{const scroll=$('#step-content').scrollTop;renderWizard();$('#step-content').scrollTop=scroll;}error(note);persistDraft();
 }catch(e){error(e.message);}
}
function basinPhoto(id,width,layout){
 if(id==='tampa'&&width===PAIRED_WIDTH)return 'assets/tampa-double.webp';
 return solidPlan(id,width,layout)?.image||C.media+'accessories/hd/basin-'+id+'.webp';
}
function basinChoice(id){
 const names={sella:'Sella encastrée',tampa:'Tampa encastrée',neris:'Plan + Neris',torne:'Plan + Torne'};
 const color=id===draft.top?draft.basinColor:defaultBasinColor(id);
 const entry=basinEntry(id,color,draft.width,draft.format,id===draft.top?draft.basinLayout:undefined);
 const plan=solidPlan(id,draft.width,entry?.layout);
 const description=plan?solidDescription(plan):integratedTop(id)?draft.width+' cm · '+(entry?.name||'vasque intégrée'):'Vasque à poser + plan assorti';
 return {id,name:plan?plan.name+(plan.layout==='double'?' double':'')+' · Solid Surface':names[id],price:entry?.ttc,detail:description+(entry?.ttc?' · '+money(entry.ttc)+(plan?' TTC':''):''),url:basinPhoto(id,draft.width,entry?.layout)};
}
function renderWizard(){
 const names=['Le modèle','Dimensions & finition','Le plan & la vasque','La colonne','Le miroir'];
 const hints=['Choisissez l’un des quatre formats STUDIO ONE.','Votre largeur exacte, votre finition.','Uniquement les vasques compatibles avec votre meuble.','Ajoutez un rangement, ou continuez sans colonne.','La touche finale, avec ou sans éclairage LED.'];
 $('#step-count').textContent=`0${step+1} / 06`;$('#step-title').textContent=names[step];$('#step-description').textContent=hints[step];$('#progress-dots').innerHTML=Array.from({length:6},(_,i)=>`<span class="${i===step?'active':i<step?'done':''}"></span>`).join('');$('#bevel-open').hidden=step>1;$('#previous').textContent=step===0?'← Accueil':'← Précédent';$('#next').textContent=step===4?'Voir mon récapitulatif →':'Continuer →';
 const content=$('#step-content');content.className='step-content'+(step===0?' model-step':'');let html='';
 if(step===0){html='<div class="model-backdrop" aria-hidden="true">'+officialPhoto(C.models[2])+'</div>'+facadeChoice()+'<div class="model-grid">'+C.models.map(m=>`<button type="button" class="model-card" data-model="${m.id}" aria-label="Choisir ${esc(m.name)}" aria-pressed="${m.id===draft.format}"><span class="official-photo">${officialPhoto(m)}</span><span class="model-art">${cabinetDrawing(m,{range:true,facadeMode:draft.facadeMode})}</span><span class="model-caption"><strong>${esc(m.name)}</strong><small>H ${String(m.height).replace('.',',')} · P 46</small></span>${m.id===draft.format?'<span class="selected-mark" aria-hidden="true">✓</span>':''}</button>`).join('')+'</div>';}
 else if(step===1){const m=C.models.find(m=>m.id===draft.format),f=finish(draft.finish);html=`<div class="dimension-layout"><p class="selected-finish-name">${esc(m.name)} · ${esc(f.name)}</p><div class="dimension-fields">${facadeChoice()}<label>Largeur du meuble en cm<input id="width" type="number" inputmode="numeric" min="40" max="140" step="1" value="${draft.width}" required></label><div class="preset-widths" aria-label="Largeurs courantes">${WIDTH_PRESETS.map(n=>`<button type="button" data-width="${n}" aria-pressed="${n===draft.width}">${n===PAIRED_WIDTH?'140 cm (2 × 70 cm)':n}</button>`).join('')}</div>${draft.width===PAIRED_WIDTH?'<p class="selection-note" role="status"><strong>'+esc(PAIRED_FIXING_NOTE)+'</strong></p>':''}<label>Finition du meuble</label>${swatches('finish',C.finishes,draft.finish)}<p class="selection-note">De 40 à 120 cm au centimètre. En 140 cm, deux caissons de 70 cm. ${m.legHeight?'Caisson '+m.bodyHeight+' cm + pieds '+m.legHeight+' cm · hauteur totale '+m.height+' cm':'Hauteur '+String(m.height).replace('.',',')+' cm'} · profondeur 46 cm.${draft.width===40?' La largeur 40 cm est à confirmer usine.':''}</p></div></div>`;}
 else if(step===2){const choices=[{id:'bare',name:'Meuble seul — sans plan',detail:'Caisson seul · sans plan ni vasque',url:null},{id:'plain',name:'Plan assorti seul',detail:'Sans vasque · finition du meuble',url:null},...['sella','tampa',...Object.keys(SOLID_FAMILIES),'neris','torne'].filter(id=>topAvailable(id,draft.width)).map(basinChoice)].filter(option=>topAvailable(option.id,draft.width));html='<div class="product-grid">'+choices.map(c=>productCard(c.id,c.name,c.detail,c.url,c.id===draft.top,c.id==='bare'?'<div class="empty-product">Meuble seul<br>Sans plan</div>':c.id==='plain'?'<div class="empty-product">Plan seul</div>':'')).join('')+'</div>';if(!['plain','bare'].includes(draft.top)){const colors=integratedTop(draft.top)?basinColors(draft.top,draft.width,draft.format,draft.basinLayout):C.vesselColors;html+='<label>Couleur de la vasque</label>'+swatches('basinColor',colors,draft.basinColor);}html+='<div id="guided-basin-placement"></div>';if(fullTopDrawerAvailable(draft.top))html+='<label class="top-drawer-choice"><input id="guided-top-drawer" type="checkbox" '+(draft.topDrawer==='full'?'checked':'')+'> Tiroir supérieur plein (sans découpe siphon)</label>';html+='<p class="selection-note">La photo présente le modèle ; la couleur sélectionnée est appliquée à votre composition 3D.</p>';}
 else if(step===3){html='<div class="column-grid">'+productCard('none','Sans colonne','Poursuivre sans rangement supplémentaire',null,!draft.column)+productCard('column','Colonne STUDIO ONE','38 × 132 × 27 cm · réf. 14177',null,draft.column,'<span id="column-thumbnail" class="column-thumbnail">'+(columnThumbnails.has(columnThumbnailKey())?image(columnThumbnails.get(columnThumbnailKey()),'Colonne STUDIO ONE 14177 en 3D'):'<span>Préparation du visuel…</span>')+'</span>')+'</div>';if(draft.column)html+='<div class="column-settings">'+'<label>Finition de la colonne</label>'+swatches('columnFinish',C.finishes,draft.columnFinish)+'<div class="fields">'+field('columnHandleColor','Poignée de la colonne',draft.columnHandleColor,COLUMN_HANDLE_CHOICES)+field('columnHandleSide','Côté de la prise en main (vue de face)',draft.columnHandleSide,COLUMN_HANDLE_SIDES)+'</div>'+(draft.columnHandleColor==='black'?'<p class="selection-note">Poignée noire latérale demandée, à confirmer par RANDAL.</p>':'')+'</div>';}
 else{html='<div class="product-grid mirror-grid">'+productCard('none','Sans miroir','Continuer sans miroir',null,draft.mirror===null)+C.mirrors.map(m=>productCard(m.id,m.name,m.sizes.length+' format'+(m.sizes.length>1?'s':''),m.image,m.id===draft.mirror)).join('')+'</div>';if(draft.mirror){const m=C.mirrors.find(m=>m.id===draft.mirror);html+='<div class="fields">'+field('mirrorSize','Dimensions du miroir',draft.mirrorSize,m.sizes.map((s,i)=>[i,s.label]))+(m.metal?field('mirrorFinish','Finition du cadre',draft.mirrorFinish,['Noir','Doré','Bronze','Argent'].map(s=>[s,s])):'')+'</div><p class="selection-note">Prix catalogue RANDAL.</p>';}}
 content.innerHTML=html;error('');
 if(step===2){
  const alternatives=['sella','tampa',...Object.keys(SOLID_FAMILIES),'neris','torne'].filter(id=>id!==draft.top&&topAvailable(id,draft.width)).map(basinChoice);
  mountBasinPlacement($('#guided-basin-placement'),draft,{id:'basinLayout',layouts:basinLayouts(draft.top,draft.width,draft.format,draft.basinColor),alternatives,money,onModel:top=>patchDraft({top,basinColor:defaultBasinColor(top)}),onLayout:basinLayout=>patchDraft({basinLayout})});
 }
 content.querySelectorAll('[data-model]').forEach(b=>b.onclick=()=>patchDraft({format:b.dataset.model}));
 content.querySelectorAll('[data-width]').forEach(b=>b.onclick=()=>patchDraft({width:Number(b.dataset.width)}));
 content.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>{const id=b.dataset.choice;patchDraft(step===2?{top:id,basinColor:defaultBasinColor(id)}:step===3?{column:id==='column'}:{mirror:id==='none'?null:id,mirrorSize:0});});
 const facadeMode=$('#guided-facade-mode');if(facadeMode)facadeMode.onchange=()=>{patchDraft({facadeMode:facadeMode.checked?'inset':'overlay'});checkpointHome();};
 const topDrawer=$('#guided-top-drawer');if(topDrawer)topDrawer.onchange=()=>patchDraft({topDrawer:topDrawer.checked?'full':'siphon'});
 content.querySelectorAll('[data-swatch]').forEach(b=>b.onclick=()=>patchDraft({[b.dataset.swatch]:b.dataset.value}));
 for(const key of ['width','columnFinish','columnHandleColor','columnHandleSide','mirrorSize','mirrorFinish']){const field=$('#'+key);if(field)field.onchange=()=>{if(key==='width')field.setCustomValidity(validCompositionWidth(Number(field.value))?'':'Choisissez de 40 à 120 cm ou 140 cm.');if(!field.checkValidity()){field.reportValidity();return;}patchDraft({[key]:key==='width'||key==='mirrorSize'?Number(field.value):field.value});};}
 content.querySelectorAll('img').forEach(img=>img.onerror=()=>{img.alt='Photo indisponible — vérifiez la connexion';});for(const visual of content.querySelectorAll('.product-photo')){const holder=visual.parentElement,picture=visual.localName==='img'?visual:new Image();if(picture!==visual)picture.src=visual.querySelector('image').getAttribute('href');picture.decode().then(()=>holder.dataset.photoReady='true').catch(()=>holder.dataset.photoReady='error');}attachPreview();
}
function validateCurrentStep(){const width=$('#width');if(width)width.setCustomValidity(validCompositionWidth(Number(width.value))?'':'Choisissez de 40 à 120 cm ou 140 cm.');if(width&&!width.checkValidity()){width.reportValidity();return false;}return true;}
function reviewGuided(){project={...draftProject(draft),title:projectTitle,siteReference};quoteMode='guided';try{storeQuote(localStorage,project,quoteMode);}catch{error('Impossible de conserver le récapitulatif sur cet appareil. Autorisez le stockage local.');return;}switchView('quote');}
function rowVisual(row){const item=project.items.find(i=>i.id===row.itemId);if(!item)return '';
 if(row.name.startsWith('Vasque '))return image(basinPhoto(item.settings.top,item.settings.width,item.settings.basinLayout),row.name);
 if(item.type==='cabinet')return cabinetDrawing(item.settings.format,{width:cabinetUnitWidth(item.settings.width),color:finish(item.settings.finish)?.hex,dimensions:false,facadeMode:item.settings.facadeMode});
 if(item.type==='column')return columnDrawing(finish(item.settings.finish)?.hex);
 if(item.type==='mirror'){const m=C.mirrors.find(m=>m.id===item.settings.mirrorModel);return m?image(m.image,m.name):'';}return '';
}
function renderAccount(){const connected=!!session?.client,dossier=quoteProjectContext().adviser;$('#account-form').hidden=connected;$('#account-dialog .admin-login').hidden=connected;$('#account-connected').hidden=!connected;$('#account-connected').innerHTML=connected?privateMarkup(session):'';$('#account-dialog>.muted').textContent=connected?'Votre session LRF du site est reconnue. Aucun identifiant à ressaisir.':'Identifiez votre compte existant. Votre code client reste identique.';$('#account-status').innerHTML=session?.error?esc(session.error):session?.isAdmin?'Administrateur — <span translate="no">'+esc(session.client.societe)+'</span>':connected?'Compte <span translate="no">'+esc(session.client.codeClient)+' · '+esc(session.client.societe)+'</span>':'Connectez votre compte client LRF existant.';$('#account-open').textContent=connected?'Mon compte client LRF':'Identifier mon compte existant';$('#logout').hidden=!connected;$('#estimate-account').innerHTML=privateMarkup(session);$('#quote-private').innerHTML=connected&&!dossier?privateMarkup(session):'';$('#quote-private').hidden=!connected||!!dossier;if(dossier)$('#account-status').innerHTML='Négoce sélectionné — <span translate="no">'+esc(dossier.societe+' · '+dossier.codeClient)+'</span>';$('#quote-customer').innerHTML=customerMarkup(documentClient()||documentGuest());$('#prepare-order').textContent=partnerForProject(project)?'Être recontacté · CeraStone':connected?'Envoyer la commande':'Être recontacté';document.body.classList.toggle('verified-administrator',session?.isAdmin===true);randalPresentation.sync();tileComposition?.identityChanged();}
function renderQuote(){
 const q=quoteProject(project);projectTitle=project.title||projectTitle;$('#quote-title').value=projectTitle;siteReference=quoteProjectContext().site||project.siteReference||'';$('#quote-site').value=siteReference;quoteProjectFields?.paint(quoteProjectContext(),quoteProjectContext().locked);$('#quote-origin').textContent=quoteMode==='scene'?'Votre composition complète, mise à jour depuis l’atelier 3D.':'Vérifiez vos choix avant de passer dans l’atelier 3D.';
 $('#quote-lines').innerHTML=q.rows.map(r=>`<article class="quote-line"><div><strong>${esc(r.name)}</strong><small>${esc(r.detail+drawerDescription(project,q.rows,r))}<br>Réf. ${esc(r.ref)}${r.note?'<br>'+esc(r.note):''}</small></div><b>${money(r.publicTTC)}</b></article>`).join('')||'<p class="muted">Aucun meuble RANDAL chiffré dans ce projet. Ajoutez votre mobilier dans l’atelier 3D.</p>';
 $('#quote-total').textContent=money(q.publicTTC);$('#quote-tax').hidden=!q.missing.length;$('#quote-tax').textContent=q.missing.length?'Sous-total renseigné : '+money(q.subtotal):'';
 const labels={bath:'Baignoire',shower:'Douche / receveur',tap:'Robinetterie',screen:'Paroi',towel:'Sèche-serviettes',toilet:'WC',washstand:'Lave-mains',window:'Fenêtre',door:'Porte','attached-tap':'Robinetterie associée'};
 $('#quote-caveats').innerHTML=(q.indicative?'<p>Les confirmations usine signalées sur les articles restent nécessaires.</p>':'')+(q.excluded.length?`<details><summary>${q.excluded.length} élément(s) sans tarif intégré, hors total mobilier</summary><ul>${q.excluded.map(i=>`<li>${esc(labels[i.type]||i.type)}${i.reference?' · '+esc(i.reference):''}</li>`).join('')}</ul></details>`:'');
 tileComposition.render();$('#edit-choices').hidden=quoteMode!=='guided';$('#open-3d').textContent='Voir ma composition 3D ↗';error('','#quote-status');renderAccount();attachPreview();$('#quote-panel').scrollTop=0;
}
function persistQuote(){if(!quoteProjectFields)project.title=$('#quote-title').value.trim().slice(0,80)||'Ma salle de bains';projectTitle=project.title;siteReference=$('#quote-site').value.trim().slice(0,quoteProjectFields?200:100);project.siteReference=siteReference;storeQuote(localStorage,project,quoteMode);}
async function launch(input,{photoreal=false,editBasin=null}={}){await identity.load();if(isRandalPresentation(identity.state)){if(editBasin)await randalPresentation.open(input,editBasin);else openSaved(input);return;}try{const p=checkedProject(input);localStorage.setItem(TRANSFER_KEY,JSON.stringify(p));localStorage.setItem(CURRENT_KEY,JSON.stringify(p));localStorage.setItem(FLOW_KEY,JSON.stringify({view:'atelier',step}));location.href=demoRoute('atelier.html?guided=1'+(photoreal?'&photoreal=1':'')+(editBasin?'&editBasin='+encodeURIComponent(editBasin):''));}catch(e){error(e.message||'Le transfert ne peut pas être enregistré sur cet appareil.','#quote-status');}}
function openSaved(projectData,id=null){try{project=checkedProject(projectData);quoteMode='scene';projectTitle=project.title||'Ma salle de bains';if(id)localStorage.setItem(ACTIVE_ID,id);else localStorage.removeItem(ACTIVE_ID);storeQuote(localStorage,project,quoteMode);$('#projects-dialog').close();switchView('quote');}catch(e){error(e.message,'#projects-status');}}
function downloadProject(p){const blob=new Blob([JSON.stringify(checkedProject(p),null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='studio-one-projet.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
function showProjects(){return projectWorkspace.showProjects();}

function resetNewProject(){for(const key of [DRAFT_KEY,TRANSFER_KEY,CURRENT_KEY,QUOTE_KEY,QUOTE_CONTEXT,FLOW_KEY,ACTIVE_ID])localStorage.removeItem(key);draft=initialDraft();project=null;projectTitle=t('Ma salle de bains');siteReference='';guest=null;quoteMode='guided';}
function startNewProject(){resetNewProject();switchView('wizard',0);}
$('#new-project').onclick=()=>projectNavigation.request(()=>{resetNewProject();switchView('wizard',0);},'new');
$('#resume-project').onclick=()=>{const previous=resumeStudioEntry(localStorage);if(previous){launch(previous);return;}const flow=read(FLOW_KEY,{view:'wizard',step:0});if(flow.view==='wizard'){project=null;switchView('wizard',flow.step);return;}const data=read(CURRENT_KEY)||read(QUOTE_KEY);if(data){if(flow.view==='atelier'){launch(data);return;}try{project=checkedProject(data);quoteMode=read(QUOTE_CONTEXT,{mode:'scene'}).mode;switchView('quote');return;}catch{}}switchView('wizard',0);};
$('#saved-projects').onclick=showProjects;
$('#direct-atelier').onclick=async()=>{await identity.load();if(isRandalPresentation(identity.state))return;try{localStorage.setItem(FLOW_KEY,JSON.stringify({view:'atelier',step}));}catch{}location.href=demoRoute('atelier.html');};
$('#brand-home').onclick=e=>{e.preventDefault();switchView('home');};$('#return-home').onclick=()=>switchView('home');
$('#previous').onclick=()=>{if(!validateCurrentStep())return;error('');switchView(step===0?'home':'wizard',step-1);};
$('#next').onclick=()=>{if(!validateCurrentStep())return;if(step===4)reviewGuided();else switchView('wizard',step+1);};
$('#edit-choices').onclick=()=>switchView('wizard',4);
$('#quote-photoreal').onclick=()=>{try{persistQuote();launch(project,{photoreal:true});}catch(e){error(e.message,'#quote-status');}};
$('#open-3d').onclick=async()=>{try{await identity.load();persistQuote();if(isRandalPresentation(identity.state))await randalPresentation.open(project);else launch(project);}catch(e){error(e.message,'#quote-status');}};
$('#quote-title').onchange=()=>{try{persistQuote();}catch(e){error(e.message,'#quote-status');}};
$('#save-composition').onclick=()=>{try{persistQuote();const saved=saveComposition(localStorage,project,{id:localStorage.getItem(ACTIVE_ID)||null});project=saved.data;error('Projet enregistré. Retrouvez-le dans « Mes projets enregistrés ».','#quote-status');}catch(e){error('Enregistrement indisponible : '+e.message,'#quote-status');}};
$('#print-quote').onclick=()=>beginDocument('print');
$('#download-quote').onclick=()=>beginDocument('download');
$('#quote-site').onchange=()=>{try{persistQuote();}catch(e){error(e.message,'#quote-status');}};
$('#projects-close').onclick=()=>$('#projects-dialog').close();
$('#project-import').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>100000)throw Error('Projet trop volumineux.');openSaved(JSON.parse(await file.text()));}catch(e){error(e.message,'#projects-status');}e.target.value='';};
async function openAccount(){await (identity.state.client?identity.load():identity.reconnect());$('#account-dialog').showModal();$('#login-status').textContent=session?.client?'Compte vérifié : '+(session.client.codeClient||session.client.societe):'';if(!session?.client){existingAdministrator().then(token=>token&&identity.authenticate('admin-token',{idToken:token})).then(()=>{if(session?.isAdmin)$('#login-status').textContent='Administrateur — '+session.client.societe;}).catch(()=>{});}}
$('#account-open').onclick=openAccount;$('#estimate-account').onclick=openAccount;$('#account-close').onclick=()=>$('#account-dialog').close();
$('#account-form').onsubmit=async e=>{e.preventDefault();const button=e.target.querySelector('button');button.disabled=true;$('#login-status').textContent='Vérification…';try{const result=await identity.authenticate('identify',Object.fromEntries(new FormData(e.target)));$('#login-status').textContent=result.error||'Compte vérifié : '+result.client.codeClient;renderAccount();}finally{button.disabled=false;}};
$('#admin-form').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;try{const result=await identity.authenticate('admin',Object.fromEntries(new FormData(e.target)));$('#login-status').innerHTML=result.error?esc(result.error):'Administrateur — <span translate="no">'+esc(result.client.societe)+'</span>';}finally{e.target.elements.password.value='';b.disabled=false;}};
$('#logout').onclick=async()=>{try{await identity.logout();guest=null;renderAccount();$('#login-status').textContent='Vous êtes déconnecté.';}catch(e){$('#login-status').textContent=e.message;}};
$('#bevel-illustration').innerHTML=bevelSection();$('#bevel-open').onclick=()=>$('#bevel-dialog').showModal();$('#bevel-close').onclick=()=>$('#bevel-dialog').close();
function documentData(){return {client:documentClient(),proHT:session?.proHT,privateCode:session?.privateCode,isAdmin:session?.isAdmin,...(documentGuest()||{}),siteReference:project.siteReference};}
let generatingRandalDocument=false;
async function exportRandalCommercial(purpose){
 if(generatingRandalDocument)return;
 if(!$('#quote-site').reportValidity())return;
 const initialContext=quoteProjectContext(),initialProject=project,reference=$('#quote-site').value.trim(),finalCustomer={};
  if(initialContext.enabled){
   const form=document.querySelector('.lrf-quote-project-details');
   for(const field of ['firstName','lastName','company','address','postcode','city','email','telephone']){
    const el=form?.elements['final_'+field];
    if(el?.willValidate&&!el.checkValidity()){form.querySelector('details').open=true;el.reportValidity();return;}
    finalCustomer[field]=el?.value?.trim()||'';
   }
  }

 generatingRandalDocument=true;
 const buttons=[$('#print-quote'),$('#download-quote')];
 for(const button of buttons)button.disabled=true;
 try{
  if(identity.state.client){await identity.refresh();if(!identity.state.client)throw Error('Votre session a expiré. Identifiez à nouveau le compte LRF.');}
  const [{buildRandalTechnicalPlans},{previewRandalCommercialDocument,downloadRandalCommercialDocument}]=await Promise.all([
   import('../../../shared/lrf-3d/commerce/randal-technical-plans.js'),
   import('../../../shared/lrf-3d/commerce/randal-commercial-document.js')
  ]);
  const context=quoteProjectContext();
  if(initialProject!==project||initialContext.key!==context.key||initialContext.enabled!==context.enabled)throw Error('Le dossier a changé. Relancez la préparation du document.');
  const q=quoteProject(project);
  const record=projectWorkspace.active;
  const docs={brand:'STUDIO ONE',siteReference:reference,number:record?.remote?record.number:null,
   negoce:context.adviser||(!session?.isAdmin&&session?.client)||{},finalCustomer,guest:session?.client?{}:documentGuest()||{},
   rows:q.rows.map(row=>({name:row.name,reference:row.ref,detail:row.detail+drawerDescription(project,q.rows,row),note:row.note,quantity:1,total:Number.isInteger(row.publicTTC)?row.publicTTC/100:null})),
   subtotal:q.subtotal/100,total:Number.isInteger(q.publicTTC)?q.publicTTC/100:null,
   plans:buildRandalTechnicalPlans(project,{itemDimensions,isFloorItem})
  };
  if(purpose==='download')await downloadRandalCommercialDocument(docs);else previewRandalCommercialDocument(docs,{returnFocus:$('#print-quote'),canPrint:()=>{
   const current=quoteProjectContext();
   return project===initialProject&&current.key===initialContext.key&&current.enabled===initialContext.enabled;
  }});
  error('','#quote-status');
 }catch(cause){error(cause.message||'Le devis ne peut pas être préparé.','#quote-status');}
 finally{generatingRandalDocument=false;for(const button of buttons)button.disabled=false;}
}
async function printDocument(){
 if(quoteProjectFields&&!tileComposition.isTiles&&orderPurpose!=='send')return exportRandalCommercial(orderPurpose);
 if(tileComposition.isTiles){try{await tileComposition.ensureQuote({allowUnpriced:true});if(orderPurpose==='download'){await tileComposition.download();return;}$('#quote-render').hidden=true;translateDOM(document);window.print();}catch(cause){error(cause.message,'#quote-status');}return;}
 const img=$('#quote-render');let snapshot='';try{snapshot=await preview?.snapshot();if(snapshot){img.src=snapshot;img.hidden=false;await img.decode();}}catch(cause){error('Image HD indisponible. '+cause.message,'#quote-status');return;}
 renderAccount();if(orderPurpose==='download'){try{const {downloadCompositionPDF}=await import('../../../shared/lrf-3d/composition-document.js');await downloadCompositionPDF({...furnitureDocument(),kind:'furniture',snapshot});}catch(cause){error(cause.message,'#quote-status');}return;}translateDOM(document);window.print();
}
async function beginDocument(purpose){if(quoteProjectFields&&purpose!=='send'&&!tileComposition.isTiles&&(identity.state.client||documentGuest()))return exportRandalCommercial(purpose);try{persistQuote();if(tileComposition.isTiles)await tileComposition.ensureQuote({allowUnpriced:true});if(identity.state.client){await identity.refresh();if(!identity.state.client)throw Error('Votre session a expiré. Identifiez à nouveau le compte LRF.');}orderPurpose=purpose;if(purpose!=='send'&&session?.client&&['email','telephone','codePostal','ville'].every(k=>documentClient()?.[k])){if(!$('#quote-site').reportValidity())return;printDocument();return;}if(purpose!=='send'&&documentGuest()&&!session?.client){if(!$('#quote-site').reportValidity())return;printDocument();return;}const form=$('#order-form'),c=documentClient()||documentGuest()||{};for(const key of ['name','email','telephone','adresse','codePostal','ville'])form.elements[key].value=c[key]||(key==='name'?c.societe||c.contact||'':'');form.elements.siteReference.value=project.siteReference||'';form.elements.consent.required=purpose==='send'&&!session?.client;form.elements.consent.closest('label').hidden=purpose!=='send'||!!session?.client;for(const key of ['telephone','codePostal','ville'])form.elements[key].required=!session?.client||purpose!=='send';$('#order-dialog h2').textContent=session?.client?'Envoyer ma composition':purpose!=='send'?'Coordonnées du projet':'Être recontacté pour mon projet';$('#order-dialog .muted').textContent=purpose!=='send'?'Ces informations apparaîtront sur votre document.':partnerForProject(project)?'CeraStone vous accompagne dans votre projet. Votre demande sera préparée pour Jérôme avec la mention CeraStone. Vérifiez puis envoyez-la dans votre messagerie.':'Votre demande sera préparée pour Jérôme et Coryne. Vérifiez puis envoyez-la dans votre messagerie.';$('#order-to').textContent='Destinataires : '+callbackRecipients(project,ORDER_TO).join(' · ');updateOrderPreview();$('#order-dialog').showModal();}catch(e){error(e.message,'#quote-status');}}
function updateOrderPreview(){const form=$('#order-form'),data=Object.fromEntries(new FormData(form));$('#order-body').value=tileComposition.isTiles?tileComposition.orderText({...documentData(),...data,kind:session?.client?'order':'callback'}):orderText(project,{...documentData(),...data,kind:session?.client?'order':'callback'});$('#compose-options').hidden=true;$('#order-prepare').hidden=false;$('#order-prepare').textContent=orderPurpose==='download'?'Télécharger le PDF':orderPurpose==='print'?'Imprimer mon projet':'Préparer l’envoi';$('#order-status').textContent='';}
$('#prepare-order').onclick=()=>beginDocument('send');$('#order-close').onclick=()=>$('#order-dialog').close();$('#order-form').addEventListener('input',e=>{if(e.target.id!=='order-body')updateOrderPreview();});
$('#order-form').onsubmit=e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.target));siteReference=data.siteReference.trim();project.siteReference=siteReference;$('#quote-site').value=siteReference;guest={...data,forClient:session?.client?(session.client.codeClient||session.client.email):null};persistQuote();renderAccount();if(orderPurpose!=='send'){$('#order-dialog').close();printDocument();return;}const links=composeLinks($('#order-body').value,(session?.client?'Demande de commande':'Demande de rappel')+' STUDIO ONE — '+siteReference,{project});$('#order-gmail').href=links.gmail;$('#order-outlook').href=links.outlook;$('#order-mailto').href=links.mailto;$('#compose-options').hidden=false;$('#order-prepare').hidden=true;$('#order-status').textContent='Choisissez votre messagerie, puis vérifiez et envoyez le message.';};
$('#preview-retry').onclick=()=>{previewFailed=false;if(lastPreviewProject)updatePreview(lastPreviewProject);};$('#preview-reset').onclick=()=>preview?.reset();$('#estimate-toggle').onclick=()=>{const open=$('#live-estimate').classList.toggle('expanded');$('#estimate-toggle').setAttribute('aria-expanded',String(open));};
$('#order-copy').onclick=async()=>{try{await navigator.clipboard.writeText($('#order-body').value);$('#order-status').textContent='Message copié.';}catch{$('#order-body').focus();$('#order-body').select();$('#order-status').textContent='Sélectionnez et copiez le message.';}};
const connectivity=()=>{$('#connection-status').hidden=navigator.onLine;};addEventListener('offline',connectivity);addEventListener('online',connectivity);connectivity();
function readRoute(){const params=new URLSearchParams(location.search),target=params.get('view');switchView(target==='configure'?'wizard':target==='quote'?'quote':'home',Number(params.get('step')||0),{history:false});}
addEventListener('popstate',readRoute);readRoute();if(new URLSearchParams(location.search).has('account'))openAccount();addEventListener('focus',()=>{if(identityStarted)identity.refresh();});

addEventListener('storage',e=>{if(e.key==='studio-one-auth-revision'&&identityStarted)identity.resync();});

$('#preview-composition').onclick=()=>{previewScope='composition';const p=currentComposition();if(p)updatePreview(p);};
$('#preview-column').onclick=()=>{if(!draft.column)return;previewScope='column';const p=currentComposition();if(p)updatePreview(p);};

const projectWorkspace=createWorkspace({onNewProject:startNewProject,onPublicCompositions:()=>homePublicGallery.show(),getProject:currentComposition,getThumbnail:()=>previewScope==='composition'&&cachedThumbnailConfiguration===JSON.stringify(currentComposition()?.items)?cachedThumbnail:null,onDeletedActive:()=>{project=null;draft=initialDraft();projectTitle=t('Ma salle de bains');siteReference='';switchView('home');},onUpdate:data=>{project=data;projectTitle=data.title;siteReference=data.siteReference||'';storeQuote(localStorage,data,quoteMode);renderQuote();},
 getOrderRows:furnitureOrderRows,
 async getOrderSnapshot(data){
  const error='Le visuel 3D du PDF ne peut pas être préparé. Vérifiez que l’aperçu du mobilier s’affiche, puis réessayez.';
  if(!await updatePreview(data))throw Error(error);
  let snapshot;
  try{snapshot=await preview.snapshot({width:1200,format:'image/jpeg',frameFurniture:true});}catch{throw Error(error);}
  if(!snapshot?.startsWith('data:image/jpeg;base64,')||snapshot.length>400000)throw Error(error);
  return snapshot;
 },
 onOpen:(data,id,record)=>{if(record?.kind==='house'){if(isRandalPresentation(identity.state)){error('Les plans maison ne sont pas disponibles dans cet espace.','#quote-status');return;}location.href=demoRoute('maison.html?project='+encodeURIComponent(id));return;}openSaved(data,id);},
 onLock:(locked)=>{quoteProjectFields?.paint(quoteProjectContext(),locked);for(const selector of ['#quote-title','#quote-site','#edit-choices','#save-composition','#prepare-order']){const el=$(selector);if(el)el.disabled=locked;}const send=$('#send-project-administrator');if(send)send.hidden=locked;},status:text=>error(text,'#quote-status')});
quoteProjectContext=()=>projectWorkspace.quoteContext();
if(projectWorkspace.supportsInlineQuote){
 quoteProjectFields=mountQuoteProjectDetails($('#quote-paper'),esc,()=>$('#save-composition').click());
 quoteProjectFields.paint(quoteProjectContext(),quoteProjectContext().locked);
}
projectWorkspace.setAccount(identity.state);
$('#saved-projects').onclick=()=>projectWorkspace.showProjects();
$('#save-composition').onclick=async()=>{try{persistQuote();if(!quoteProjectFields){await projectWorkspace.save();return;}const details=quoteProjectFields.read();if(details)await projectWorkspace.save({prompt:false,details});}catch(e){error(e.message,'#quote-status');}};
$('#project-import').onchange=e=>{projectWorkspace.importFile(e.target.files?.[0]);e.target.value='';};
$('#prepare-order').onclick=()=>partnerForProject(project)?beginDocument('send'):projectWorkspace.order();
const adminSend=document.createElement('button');adminSend.type='button';adminSend.className='lrf-admin-send';adminSend.id='send-project-administrator';adminSend.textContent='Transmettre un brouillon à l’administrateur';adminSend.onclick=()=>projectWorkspace.sendAdministrator();$('#quote-panel').append(adminSend);projectWorkspace.refreshLock();
// A draft starts being checkpointed after the model step; choosing a model never opens a save dialog.
function checkpointHome(options){
 if(!currentComposition())return;
 try{projectWorkspace.checkpoint(options);}catch(cause){reportDraftSaveError(cause);}
}
$('#next').addEventListener('click',()=>checkpointHome());document.addEventListener('click',e=>{if(e.target.closest('[data-choice],[data-swatch],[data-width],[data-model],[data-collection]'))queueMicrotask(checkpointHome);});
identityStarted=true;identity.load();


onLocaleChange(()=>{renderAccount();if(document.querySelector('#order-dialog')?.open)updateOrderPreview();});
