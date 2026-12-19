import {itemDimensions,isFloorItem} from '../composition.js';
import {PAIRED_FIXING_NOTE} from '../../../shared/lrf-3d/paired-basin-placement.js';
import {mountTileComposition} from '../../../shared/lrf-3d/tile-composition-ui.js';
import {getSessionCredential} from './client.js';
import {FINISHES as PRESENTATION_FINISHES} from '../finishes.js';
import {isRandalPresentation} from '../../../shared/lrf-3d/randal-client-access.js';
import {createRandalPresentation} from '../../../shared/lrf-3d/randal-presentation-ui.js';
import {initI18n,onLocaleChange,translateText as t,translateDOM} from '../../../shared/lrf-3d/i18n/index.js';
import {localStorage,demoRoute,setDemoVariant} from '../../../shared/lrf-3d/demo-session.js';
initI18n();setDemoVariant('randal-general');
import {PUBLIC_COMPOSITIONS} from '../../../shared/lrf-3d/public-compositions.js';
import {mountPublicCompositionsGallery} from '../../../shared/lrf-3d/public-compositions-ui.js';
import {publicCompositionURL,navigatePublicComposition} from '../../../shared/lrf-3d/public-composition-routes.js';
import {fullTopDrawerAvailable,drawerDescription} from '../../../shared/lrf-3d/drawer-options.js';
import {createWorkspace} from './workspace.js';
import {mountQuoteProjectDetails} from '../../../shared/lrf-3d/commerce/randal-quote-project-details.js';
let quoteProjectContext=()=>({key:'public',enabled:false,details:null,adviser:null});
let quoteProjectFields=null;
import {createProjectDeletion} from './project-deletion.js';
import {panelThickness,handleChoices,handleFinish,finishForHandle,columnHandleChoices} from '../general-specs.js';
import {createProjectNavigation} from './navigation.js';
import '../viewport.js';
import {validWidth,configurationWidths,cabinetWidthLabel,pairedCabinet} from '../configuration.js';
import {CATALOG as C} from './catalog.js';
import {money,quoteProject,finish} from './pricing.js';
import {furnitureOrderRows} from './order-summary.js';
import {initialDraft,normalizeDraft,updateDraft,draftProject,columnsForGuidedCollection,DRAFT_KEY,TRANSFER_KEY} from './guided.js';
import {createIdentity,privateMarkup,existingAdministrator} from './identity.js';
import {chipStyle,APPEARANCE} from './appearance.js';
import {basinChoices,renderBasinPlacement} from '../basin-selector.js';
import {solidPlan,defaultBasinColor} from '../../../shared/lrf-3d/solid-surface-catalog.js';
import {basinColors} from '../basins.js';
import {cabinetDrawing,bevelSection,columnDrawing} from './visuals.js';
import {FLOW_KEY,QUOTE_KEY,QUOTE_CONTEXT,ACTIVE_ID,CURRENT_KEY,SAVED_KEY,ORDER_TO,readStored,checkedProject,storeQuote,saveComposition,orderText,composeLinks} from './flow.js';
const homePublicGallery=mountPublicCompositionsGallery({getCompositions:()=>PUBLIC_COMPOSITIONS,getCurrentVariant:()=>'randal-general',onPreview:c=>{navigatePublicComposition(c,'preview');},onCopy:c=>{navigatePublicComposition(c,'copy');},onNavigate:({composition,mode})=>{navigatePublicComposition(composition,mode);}});
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
if(new URLSearchParams(location.hash.slice(1)).has('projet'))location.replace(demoRoute('atelier.html'+location.hash));
const read=(key,fallback=null)=>{try{return readStored(localStorage,key,fallback);}catch{return fallback;}};
const routeParams=new URLSearchParams(location.search);
if(routeParams.get('new')==='1'){for(const key of [DRAFT_KEY,TRANSFER_KEY,CURRENT_KEY,QUOTE_KEY,QUOTE_CONTEXT,FLOW_KEY,ACTIVE_ID])localStorage.removeItem(key);routeParams.delete('new');history.replaceState({},'',location.pathname+'?'+routeParams+location.hash);}
let draft=initialDraft(),view='home',step=0,project=null,projectTitle=t('Ma salle de bains'),siteReference='',quoteMode='guided',session=null,guest=null,orderPurpose='send';
let preview=null,previewPromise=null,previewFailed=false,previewTurn=0,lastPreviewProject=null,identityStarted=false;
const identity=createIdentity(()=>currentComposition(),state=>{session=state;renderAccount();});
let tileComposition=null;
function furnitureDocument(){const q=quoteProject(project);return {brand:'RANDAL GÉNÉRAL',title:project?.title,siteReference:project?.siteReference,customer:documentClient()||documentGuest()||{},notes:[...new Set(q.rows.map(row=>row.note).filter(Boolean))],rows:q.rows.map(row=>({name:row.name,reference:row.ref,detail:row.detail+drawerDescription(project,q.rows,row),total:Number.isInteger(row.publicTTC)?row.publicTTC/100:null})),total:Number.isInteger(q.publicTTC)?q.publicTTC/100:null,subtotal:q.subtotal/100,privateCode:session?.client?session.privateCode||'':''};}
tileComposition=mountTileComposition({getProject:()=>project,getCredential:getSessionCredential,getCustomer:()=>documentClient()||documentGuest()||{},getFurnitureDocument:furnitureDocument,getIdentity:()=>session,changed:()=>{const tiles=tileComposition?.isTiles;document.querySelector('.quote-photoreal').hidden=tiles;document.querySelector('#quote-status').textContent='';}});
let presentationActive=false;
const randalPresentation=createRandalPresentation({products:{catalog:C,finishes:PRESENTATION_FINISHES,normalizeDraft,draftProject,initialDraft},onVisibility:active=>{presentationActive=active;previewTurn++;preview?.setActive(!active);if(!active&&view==='quote')updatePreview(project);},getIdentity:()=>identity.state,getProject:currentComposition,createPreview:(host,options)=>import('./live-preview.js').then(m=>m.createPreview(host,options)),onChange:data=>{project=checkedProject(data);storeQuote(localStorage,project,quoteMode);if(view==='quote'&&!presentationActive)updatePreview(project);projectWorkspace.checkpoint();}});
document.body.classList.add('randal-access-pending');
const routeCollection=C.collections.find(c=>c.id===routeParams.get('collection')||c.name.toLowerCase()===(routeParams.get('collection')||'').toLowerCase());
try{draft=normalizeDraft(read(DRAFT_KEY,initialDraft(routeCollection?.id)));const prior=read(QUOTE_KEY);if(prior){projectTitle=prior.title||projectTitle;siteReference=prior.siteReference||'';}}catch{}
function navigationProject(){try{if(view==='quote'&&project)return project;if(view==='wizard')return draft.engaged||step>0?{...draftProject(draft),title:projectTitle,siteReference}:null;const prior=read(FLOW_KEY);if(prior?.view==='atelier'||prior?.view==='quote')return read(CURRENT_KEY)||read(QUOTE_KEY);if(read(DRAFT_KEY)&&(draft.engaged||prior?.step>0))return {...draftProject(draft),title:projectTitle,siteReference};}catch{}return null;}
const projectNavigation=createProjectNavigation({getProject:navigationProject,save:p=>saveComposition(localStorage,p,{id:localStorage.getItem(ACTIVE_ID)||null})});
function currentComposition(){try{if(view==='quote')return project;if(view==='wizard'&&step>0)return {...draftProject(draft),title:projectTitle,siteReference};}catch{}return null;}
function commercialChanged(){if(!identityStarted){identityStarted=true;identity.load();}else identity.schedule();}
function documentGuest(){if(!guest)return null;const c=session?.client;return c?guest.forClient===(c.codeClient||c.email)?guest:null:guest.forClient?null:guest;}
function documentClient(){const dossier=quoteProjectContext().adviser;if(dossier)return dossier;const c=session?.client;if(!c)return null;return guest?.forClient===(c.codeClient||c.email)?{...c,contact:guest.name||c.contact,email:guest.email||c.email,telephone:guest.telephone||c.telephone,adresse:guest.adresse||c.adresse,codePostal:guest.codePostal||c.codePostal,ville:guest.ville||c.ville}:c;}
function customerMarkup(c){if(!c)return '';return '<strong translate="no">'+esc(c.societe||c.name||c.contact||'')+'</strong><span translate="no">'+[c.codeClient,c.contact,c.adresse,[c.codePostal,c.ville].filter(Boolean).join(' '),c.email,c.telephone].filter(Boolean).map(esc).join('<br>')+'</span>';}
function renderLiveQuote(){const p=currentComposition();if(!p)return;const q=quoteProject(p);$('#estimate-total').textContent=money(q.publicTTC);$('#estimate-lines').innerHTML=q.rows.map(r=>`<article><div><strong>${esc(r.name)}</strong><small>${esc(r.detail+drawerDescription(p,q.rows,r))}<br>Réf. ${esc(r.ref)}${r.note?'<br>'+esc(r.note):''}</small></div><b>${money(r.publicTTC)}</b></article>`).join('');}
function onBasinSelect(itemId){
 if(view==='quote'&&quoteMode==='scene'){persistQuote();launch(project,{editBasin:itemId});return;}
 if(view==='wizard'||view==='quote'){switchView('wizard',2);$('#basinLayout')?.focus({preventScroll:true});}
}
async function updatePreview(p){lastPreviewProject=p;const ticket=++previewTurn,host=$('#preview-canvas'),status=$('#preview-status');host.dataset.configuration=JSON.stringify(p.items.map(i=>({type:i.type,settings:i.settings})));$('#preview-label').textContent=p.items.filter(i=>['cabinet','column','mirror'].includes(i.type)).length+' élément(s) · aperçu du mobilier';
 if(previewFailed)return;try{if(!previewPromise){status.hidden=false;status.querySelector('span').textContent='Préparation de votre composition 3D…';previewPromise=import('./live-preview.js').then(m=>{preview=m.createPreview(host,{onBasinSelect});return preview;});}const engine=await previewPromise;if(ticket!==previewTurn)return;engine.setActive(true);const ready=await engine.update(p);if(ticket===previewTurn&&ready){status.hidden=true;$('#preview-retry').hidden=true;return true;}}
 catch(e){previewFailed=true;if(!preview){previewPromise=null;host.querySelector('canvas')?.remove();}status.hidden=false;status.dataset.reason=e.message;status.querySelector('span').textContent='La composition 3D ne peut pas s’afficher. Vérifiez WebGL et votre connexion. Vos choix sont conservés.';$('#preview-retry').hidden=false;}
}
function attachPreview(){const on=view==='quote'||view==='wizard'&&step>0,shell=$('#preview-shell');shell.hidden=!on;$('#live-estimate').hidden=!(view==='wizard'&&step>0);if(!on){preview?.setActive(false);return;}const parent=view==='quote'?$('#quote-layout'):$('#wizard-body');if(shell.parentElement!==parent)parent.prepend(shell);const p=currentComposition();if(p){updatePreview(p);if(view==='wizard')renderLiveQuote();commercialChanged();}}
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
function officialPhoto(model){return `<img class="product-photo general-model-photo" data-thumbnail-model="${esc(model.id)}" src="${esc(model.image)}" alt="Dessin fabricant RANDAL — ${esc(model.name)}" loading="lazy">`;}
function productCard(id,title,detail,url,selected,extra=''){return `<button type="button" class="product-card" data-choice="${esc(id)}" aria-pressed="${selected}">${url?image(url,title):extra||'<div class="empty-product">Sans</div>'}<strong>${esc(title)}</strong><small>${esc(detail)}</small></button>`;}
function field(id,label,value,values){return `<label>${esc(label)}<select id="${id}">${values.map(([v,name])=>`<option value="${esc(v)}" ${String(v)===String(value)?'selected':''}>${esc(name)}</option>`).join('')}</select></label>`;}
function swatches(key,values,value,label='Finition'){
 const material=key==='finish'||key==='columnFinish';
 const color=key==='basinColor'?basinColors(draft.top):[];
 return `<div class="swatches" role="group" aria-label="${esc(label)}">${values.map(f=>{
  const id=f.id||f.code,style=material?chipStyle(f.id):'background:'+esc(color.find(c=>c.id===id)?.hex||f.hex);
  return `<button type="button" data-swatch="${key}" data-value="${esc(id)}" aria-pressed="${id===value}"><span class="chip" style="${style}"></span>${esc(f.name)}</button>`;
 }).join('')}</div>`;
}
function updateURL(next,nextStep,replace=false){const url=new URL(location.href);url.hash='';url.searchParams.delete('step');if(next==='home')url.searchParams.delete('view');else url.searchParams.set('view',next==='wizard'?'configure':next==='collections'?'collections':'quote');if(next==='wizard')url.searchParams.set('step',String(nextStep));history[replace?'replaceState':'pushState']({view:next,step:nextStep},'',url);}
function switchView(next,nextStep=step,{history=true,replace=false}={}){
 view=next;step=Math.min(4,Math.max(0,Number.isInteger(nextStep)?nextStep:0));
 if(view==='quote'&&!project){try{project=checkedProject(read(QUOTE_KEY)||read(CURRENT_KEY));projectTitle=project.title||projectTitle;quoteMode=read(QUOTE_CONTEXT,{mode:'scene'}).mode;}catch{view='home';}}
 document.body.dataset.view=view;dispatchEvent(new Event('lrf-project-activated'));document.body.dataset.step=String(step);$('#landing').hidden=view!=='home';$('#wizard-panel').hidden=view!=='wizard';$('#quote-panel').hidden=view!=='quote';$('#general-collections').hidden=view!=='collections';$('#app-main').scrollTop=0;$('#return-home').hidden=view==='home';$('#beta-label').hidden=false;$('#open-3d').hidden=view!=='quote';
 if(history)updateURL(view,step,replace);
 if(view==='wizard'){renderWizard();persistDraft();}
 if(view==='quote'){renderQuote();$('#quote-heading').focus({preventScroll:true});}if(view==='home'||view==='collections')attachPreview();
}
function patchDraft(patch){
 try{draft=updateDraft(draft,patch);project=null;renderWizard();persistDraft();}catch(e){error(e.message);}
}
const modelThumbnailCache=new Map();
async function renderModelCards(){
 const cards=Array.from(document.querySelectorAll('[data-thumbnail-model]'));if(!cards.length)return;
 try{if(!previewPromise)previewPromise=import('./live-preview.js').then(m=>{preview=m.createPreview($('#preview-canvas'),{onBasinSelect});preview.setActive(false);return preview;});const engine=await previewPromise;
  for(const img of cards){if(!img.isConnected)return;const m=C.models.find(m=>m.id===img.dataset.thumbnailModel),settings={format:m.id,width:validWidth(draft.width,m.id)?draft.width:m.widths[0],finish:m.finishes.includes(draft.finish)?draft.finish:m.finishes[0]},key=JSON.stringify(settings);let url=modelThumbnailCache.get(key);if(!url){url=await engine.thumbnail('cabinet',settings);modelThumbnailCache.set(key,url);}if(img.isConnected){img.src=url;img.alt=m.collectionName+' · '+m.name+' · aperçu du modèle 3D';img.dataset.rendered3d='true';}await new Promise(resolve=>requestAnimationFrame(resolve));}
 }catch{/* Preserve the catalogue drawing if WebGL or a material is unavailable. */}
}
function hardwareMarkup(model){const choices=handleChoices(model);if(!choices.length)return '';const selected=handleFinish(model,draft.finish);return '<label>Finition des poignées</label><div class="handle-swatches" role="group" aria-label="Couleur des poignées">'+choices.map(c=>`<button type="button" data-handle-color="${c.id}" aria-pressed="${selected===c.id}"><span style="background:${c.hex}"></span>${esc(c.name)}</button>`).join('')+'</div>'+(model.collection==='less'?'<p class="selection-note">La couleur du bouton est associée à la finition du meuble dans la référence fabricant.</p>':'');}
function renderWizard(){
 const names=['Le modèle','Dimensions & finition','Le plan & la vasque','La colonne','Le miroir'];
 const hints=['Les modèles de votre collection, avec leurs dimensions fabricant.','Les dimensions et finitions de votre collection.','Uniquement les vasques compatibles avec votre meuble.','Ajoutez un rangement, ou continuez sans colonne.','La touche finale, avec ou sans éclairage LED.'];
 $('#step-count').textContent=`0${step+1} / 06`;$('#step-title').textContent=names[step];$('#step-description').textContent=hints[step];$('#progress-dots').innerHTML=Array.from({length:6},(_,i)=>`<span class="${i===step?'active':i<step?'done':''}"></span>`).join('');$('#bevel-open').hidden=true;$('#previous').textContent=step===0?'← Accueil':'← Précédent';$('#next').textContent=step===4?'Voir mon récapitulatif →':'Continuer →';
 const content=$('#step-content');content.className='step-content'+(step===0?' model-step':'');let html='';
 if(step===0){html='<div class="model-backdrop" aria-hidden="true">'+image(C.collections.find(c=>c.id===draft.collection).image,draft.collection)+'</div><div class="model-grid">'+C.models.filter(m=>m.collection===draft.collection).map(m=>`<button type="button" class="model-card" data-model="${m.id}" aria-label="Choisir ${esc(m.name)}" aria-pressed="${m.id===draft.format}"><span class="official-photo">${officialPhoto(m)}</span><span class="model-art">${cabinetDrawing(m,{range:true})}</span><span class="model-caption"><strong>${esc(m.name)}</strong><small>H ${String(m.height).replace('.',',')} · P ${m.depth} · ${Math.round(panelThickness(m)*1000)} mm</small></span>${m.id===draft.format?'<span class="selected-mark" aria-hidden="true">✓</span>':''}</button>`).join('')+'</div>';}
 else if(step===1){const m=C.models.find(m=>m.id===draft.format),f=finish(draft.finish);html=`<div class="dimension-layout"><p class="selected-finish-name">${esc(m.collectionName)} · ${esc(m.name)} · ${esc(f.name)}</p><div class="dimension-fields">${field('width','Largeur du meuble',draft.width,configurationWidths(m).map(w=>[w,cabinetWidthLabel(m,w)]))}<div class="preset-widths" aria-label="Largeurs fabricant">${configurationWidths(m).map(n=>`<button type="button" data-width="${n}" aria-pressed="${n===draft.width}">${cabinetWidthLabel(m,n)}</button>`).join('')}</div>${pairedCabinet(m,draft.width)?'<p class="selection-note" role="status"><strong>'+esc(PAIRED_FIXING_NOTE)+'</strong></p>':''}<label>Finition du meuble</label>${swatches('finish',C.finishes.filter(f=>m.finishes.includes(f.id)),draft.finish)}${hardwareMarkup(m)}<p class="selection-note">Dimensions fabricant · H ${m.height} cm · P ${m.depth} cm · panneaux ${Math.round(panelThickness(m)*1000)} mm. Les finitions choisies s’appliquent réellement en 3D.</p></div></div>`;}
 else if(step===2){
  const model=C.models.find(m=>m.id===draft.format),choices=basinChoices(draft);
  html='<div class="product-grid">'+choices.map(o=>{
   const photo=o.image||(o.id==='compact'?model.hero:['sella','tampa','neris','torne'].includes(o.id)?C.media+'accessories/hd/basin-'+o.id+'.webp':null);
   const name=model.counter?(o.id==='plain'?'Plateau SIMA seul':o.name.replace('Plan + ','Vasque ')):o.name;
   const detail=o.id==='sella'?'Céramique blanc brillant':o.id==='plain'&&model.counter?'Plateau de 10 cm':o.description;
   return productCard(o.id,name,detail+(Number.isInteger(o.price)?' · '+money(o.price):''),photo,o.id===draft.top);
  }).join('')+'</div><div id="guided-basin-placement"></div>';
  const colors=basinColors(draft.top,draft.width,draft.format,draft.basinLayout);
  if(colors.length)html+='<label>Couleur de la vasque</label>'+swatches('basinColor',colors,draft.basinColor,'Couleur de la vasque');
  if(['plain','neris','torne'].includes(draft.top)&&!model.counter)html+=field('topFinish','Finition du plan',draft.topFinish,C.topFinishes.map(f=>[f.id,f.name]));
  if(fullTopDrawerAvailable(draft.top)&&model.drawers)html+='<label class="top-drawer-choice"><input id="guided-top-drawer" type="checkbox" '+(draft.topDrawer==='full'?'checked':'')+'> Tiroir supérieur plein (sans découpe siphon)</label>';
 }
 else if(step===3){
  const columns=columnsForGuidedCollection(draft.collection);
  html='<div class="column-grid">'+productCard('none','Sans colonne','Continuer sans rangement supplémentaire',null,!draft.column)+columns.map(c=>productCard(c.id,draft.collection==='aruba-rainure'?'Colonne Aruba lisse':c.name,c.width+' × '+c.height+' × '+c.depth+' cm',c.image,draft.column&&draft.columnModel===c.id)).join('')+'</div>';
  if(!columns.length)html+='<p class="selection-note">Le catalogue ne propose pas de colonne assortie à cette collection.</p>';
  if(draft.column){
   const col=columns.find(c=>c.id===draft.columnModel),handles=columnHandleChoices(col);
   html+='<label>Finition de la colonne</label>'+swatches('columnFinish',C.finishes.filter(f=>col.finishes.includes(f.id)),draft.columnFinish);
   if(handles.length){
    const label='Finition de la poignée latérale';
    html+='<label>'+label+'</label>'+swatches('columnHandleColor',handles,draft.columnHandleColor,label);
    html+=field('columnHingeSide','Côté de la poignée (vue de face)',draft.columnHingeSide,[['right','À gauche'],['left','À droite']]);
   }
  }
 }
 else{html='<div class="product-grid mirror-grid">'+productCard('none','Sans miroir','Continuer sans miroir',null,draft.mirror===null)+C.mirrors.map(m=>productCard(m.id,m.name,m.sizes.length+' format'+(m.sizes.length>1?'s':''),m.image,m.id===draft.mirror)).join('')+'</div>';if(draft.mirror){const m=C.mirrors.find(m=>m.id===draft.mirror);html+='<div class="fields">'+field('mirrorSize','Dimensions du miroir',draft.mirrorSize,m.sizes.map((s,i)=>[i,s.label]))+(m.metal?field('mirrorFinish','Finition du cadre',draft.mirrorFinish,['Noir','Doré','Bronze','Argent'].map(s=>[s,s])):'')+'</div><p class="selection-note">Prix catalogue RANDAL.</p>';}}
 content.innerHTML=html;error('');
 if(step===2)renderBasinPlacement($('#guided-basin-placement'),draft,{id:'basinLayout',onModel:top=>patchDraft({top,basinColor:defaultBasinColor(top)}),onLayout:basinLayout=>patchDraft({basinLayout})});
 content.querySelectorAll('[data-model]').forEach(b=>b.onclick=()=>patchDraft({format:b.dataset.model}));
 content.querySelectorAll('[data-handle-color]').forEach(b=>b.onclick=()=>{const m=C.models.find(m=>m.id===draft.format),finish=finishForHandle(m,draft.finish,b.dataset.handleColor);if(finish)patchDraft({finish});});
 content.querySelectorAll('[data-width]').forEach(b=>b.onclick=()=>patchDraft({width:Number(b.dataset.width)}));
 content.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>{const id=b.dataset.choice;patchDraft(step===2?{top:id,basinColor:defaultBasinColor(id)}:step===3?{column:id!=='none',columnModel:id==='none'?draft.columnModel:id}:{mirror:id==='none'?null:id,mirrorSize:0});});
 const topDrawer=$('#guided-top-drawer');if(topDrawer)topDrawer.onchange=()=>patchDraft({topDrawer:topDrawer.checked?'full':'siphon'});
 content.querySelectorAll('[data-swatch]').forEach(b=>b.onclick=()=>patchDraft({[b.dataset.swatch]:b.dataset.value}));
 for(const key of ['width','topFinish','columnFinish','columnHingeSide','mirrorSize','mirrorFinish']){const field=$('#'+key);if(field)field.onchange=()=>{if(!field.checkValidity()){field.reportValidity();return;}patchDraft({[key]:key==='width'||key==='mirrorSize'?Number(field.value):field.value});};}
 content.querySelectorAll('img').forEach(img=>img.onerror=()=>{img.alt='Photo indisponible — vérifiez la connexion';});for(const svg of content.querySelectorAll('svg.product-photo')){const picture=new Image();picture.src=svg.querySelector('image').getAttribute('href');picture.decode().then(()=>svg.parentElement.dataset.photoReady='true').catch(()=>svg.parentElement.dataset.photoReady='error');}attachPreview();if(step===0)renderModelCards();
}
function validateCurrentStep(){const width=$('#width');if(width&&!width.checkValidity()){width.reportValidity();return false;}return true;}
function reviewGuided(){project={...draftProject(draft),title:projectTitle,siteReference};quoteMode='guided';try{storeQuote(localStorage,project,quoteMode);}catch{error('Impossible de conserver le récapitulatif sur cet appareil. Autorisez le stockage local.');return;}switchView('quote');}
function rowVisual(row){const item=project.items.find(i=>i.id===row.itemId);if(!item)return '';
 if(row.name.startsWith('Vasque ')){const s=item.settings,plan=solidPlan(s.top,s.width,s.basinLayout);return image(plan?.image||C.media+'accessories/hd/basin-'+s.top+'.webp',row.name);}
 if(item.type==='cabinet')return cabinetDrawing(item.settings.format,{width:row.name.includes(' · caisson ')?70:item.settings.width,color:finish(item.settings.finish)?.hex,dimensions:false});
 if(item.type==='column')return columnDrawing(finish(item.settings.finish)?.hex);
 if(item.type==='mirror'){const m=C.mirrors.find(m=>m.id===item.settings.mirrorModel);return m?image(m.image,m.name):'';}return '';
}
function renderAccount(){const connected=!!session?.client,dossier=quoteProjectContext().adviser;$('#account-form').hidden=connected;$('#account-dialog .admin-login').hidden=connected;$('#account-connected').hidden=!connected;$('#account-connected').innerHTML=connected?privateMarkup(session):'';$('#account-dialog>.muted').textContent=connected?'Votre session LRF du site est reconnue. Aucun identifiant à ressaisir.':'Identifiez votre compte existant. Votre code client reste identique.';$('#account-status').innerHTML=session?.error?esc(session.error):session?.isAdmin?'Administrateur — <span translate="no">'+esc(session.client.societe)+'</span>':connected?'Compte <span translate="no">'+esc(session.client.codeClient)+' · '+esc(session.client.societe)+'</span>':'Connectez votre compte client LRF existant.';$('#account-open').textContent=connected?'Mon compte client LRF':'Identifier mon compte existant';$('#logout').hidden=!connected;$('#estimate-account').innerHTML=privateMarkup(session);$('#quote-private').innerHTML=connected&&!dossier?privateMarkup(session):'';$('#quote-private').hidden=!connected||!!dossier;if(dossier)$('#account-status').innerHTML='Négoce sélectionné — <span translate="no">'+esc(dossier.societe+' · '+dossier.codeClient)+'</span>';$('#quote-customer').innerHTML=customerMarkup(documentClient()||documentGuest());$('#prepare-order').textContent=connected?'Envoyer la commande':'Être recontacté';document.body.classList.toggle('verified-administrator',session?.isAdmin===true);randalPresentation.sync();tileComposition?.identityChanged();}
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
const projectDeletion=createProjectDeletion({storage:localStorage,onDeleted:()=>showProjects()});
function showProjects(){return projectWorkspace.showProjects();}

$('#landing-image').src=C.media+'hero-meuble-hd.webp';
$('#resume-project').onclick=()=>{const flow=read(FLOW_KEY,{view:'wizard',step:0});if(flow.view==='wizard'){project=null;switchView('wizard',flow.step);return;}const data=read(CURRENT_KEY)||read(QUOTE_KEY);if(data){if(flow.view==='atelier'){launch(data);return;}try{project=checkedProject(data);quoteMode=read(QUOTE_CONTEXT,{mode:'scene'}).mode;switchView('quote');return;}catch{}}switchView('wizard',0);};
$('#saved-projects').onclick=showProjects;
$('#direct-atelier').onclick=async()=>{await identity.load();if(isRandalPresentation(identity.state))return;try{localStorage.setItem(FLOW_KEY,JSON.stringify({view:'atelier',step}));}catch{}location.href=demoRoute('atelier.html');};
$('#brand-home').onclick=e=>{e.preventDefault();switchView('home');};$('#return-home').onclick=()=>switchView('home');
$('#previous').onclick=()=>{if(!validateCurrentStep())return;error('');switchView(step===0?'home':'wizard',step-1);};
$('#next').onclick=()=>{if(!validateCurrentStep())return;if(step===4)reviewGuided();else switchView('wizard',step+1);};
$('#edit-choices').onclick=()=>switchView('wizard',4);
$('#open-3d').onclick=async()=>{try{await identity.load();persistQuote();if(isRandalPresentation(identity.state))await randalPresentation.open(project);else launch(project);}catch(e){error(e.message,'#quote-status');}};
$('#photoreal-quote').onclick=()=>{try{persistQuote();launch(project,{photoreal:true});}catch(e){error(e.message,'#quote-status');}};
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
  const docs={brand:'CATALOGUE GÉNÉRAL',siteReference:reference,number:record?.remote?record.number:null,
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
 const img=$('#quote-render');let snapshot='';try{snapshot=await preview?.snapshot();if(snapshot){img.src=snapshot;img.hidden=false;await img.decode();}}catch(cause){error('L’image de la composition n’a pas pu être préparée.','#quote-status');return;}
 renderAccount();if(orderPurpose==='download'){try{const {downloadCompositionPDF}=await import('../../../shared/lrf-3d/composition-document.js');await downloadCompositionPDF({...furnitureDocument(),kind:'furniture',snapshot});}catch(cause){error(cause.message,'#quote-status');}return;}translateDOM(document);window.print();
}
async function beginDocument(purpose){if(quoteProjectFields&&purpose!=='send'&&!tileComposition.isTiles&&(identity.state.client||documentGuest()))return exportRandalCommercial(purpose);try{persistQuote();if(tileComposition.isTiles)await tileComposition.ensureQuote({allowUnpriced:true});if(identity.state.client){await identity.refresh();if(!identity.state.client)throw Error('Votre session a expiré. Identifiez à nouveau le compte LRF.');}orderPurpose=purpose;if(purpose!=='send'&&session?.client&&['email','telephone','codePostal','ville'].every(k=>documentClient()?.[k])){if(!$('#quote-site').reportValidity())return;printDocument();return;}if(purpose!=='send'&&documentGuest()&&!session?.client){if(!$('#quote-site').reportValidity())return;printDocument();return;}const form=$('#order-form'),c=documentClient()||documentGuest()||{};for(const key of ['name','email','telephone','adresse','codePostal','ville'])form.elements[key].value=c[key]||(key==='name'?c.societe||c.contact||'':'');form.elements.siteReference.value=project.siteReference||'';form.elements.consent.required=purpose==='send'&&!session?.client;form.elements.consent.closest('label').hidden=purpose!=='send'||!!session?.client;for(const key of ['telephone','codePostal','ville'])form.elements[key].required=!session?.client||purpose!=='send';$('#order-dialog h2').textContent=session?.client?'Envoyer ma composition':purpose!=='send'?'Coordonnées du projet':'Être recontacté pour mon projet';$('#order-dialog .muted').textContent=purpose!=='send'?'Ces informations apparaîtront sur votre document.':'Votre demande sera préparée pour Jérôme et Coryne. Vérifiez puis envoyez-la dans votre messagerie.';$('#order-to').textContent='Destinataires : '+ORDER_TO.join(' · ');updateOrderPreview();$('#order-dialog').showModal();}catch(e){error(e.message,'#quote-status');}}
function updateOrderPreview(){const form=$('#order-form'),data=Object.fromEntries(new FormData(form));$('#order-body').value=tileComposition.isTiles?tileComposition.orderText({...documentData(),...data,kind:session?.client?'order':'callback'}):orderText(project,{...documentData(),...data,kind:session?.client?'order':'callback'});$('#compose-options').hidden=true;$('#order-prepare').hidden=false;$('#order-prepare').textContent=orderPurpose==='download'?'Télécharger le PDF':orderPurpose==='print'?'Imprimer mon projet':'Préparer l’envoi';$('#order-status').textContent='';}
$('#prepare-order').onclick=()=>beginDocument('send');$('#order-close').onclick=()=>$('#order-dialog').close();$('#order-form').addEventListener('input',e=>{if(e.target.id!=='order-body')updateOrderPreview();});
$('#order-form').onsubmit=e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.target));siteReference=data.siteReference.trim();project.siteReference=siteReference;$('#quote-site').value=siteReference;guest={...data,forClient:session?.client?(session.client.codeClient||session.client.email):null};persistQuote();renderAccount();if(orderPurpose!=='send'){$('#order-dialog').close();printDocument();return;}const links=composeLinks($('#order-body').value,(session?.client?'Demande de commande':'Demande de rappel')+' RANDAL GÉNÉRAL — '+siteReference);$('#order-gmail').href=links.gmail;$('#order-outlook').href=links.outlook;$('#order-mailto').href=links.mailto;$('#compose-options').hidden=false;$('#order-prepare').hidden=true;$('#order-status').textContent='Choisissez votre messagerie, puis vérifiez et envoyez le message.';};
$('#preview-retry').onclick=()=>{previewFailed=false;if(lastPreviewProject)updatePreview(lastPreviewProject);};$('#preview-reset').onclick=()=>preview?.reset();$('#estimate-toggle').onclick=()=>{const open=$('#live-estimate').classList.toggle('expanded');$('#estimate-toggle').setAttribute('aria-expanded',String(open));};
$('#order-copy').onclick=async()=>{try{await navigator.clipboard.writeText($('#order-body').value);$('#order-status').textContent='Message copié.';}catch{$('#order-body').focus();$('#order-body').select();$('#order-status').textContent='Sélectionnez et copiez le message.';}};
const connectivity=()=>{$('#connection-status').hidden=navigator.onLine;};addEventListener('offline',connectivity);addEventListener('online',connectivity);connectivity();
function readRoute(){const params=new URLSearchParams(location.search),target=params.get('view');switchView(target==='configure'?'wizard':target==='quote'?'quote':target==='collections'?'collections':'home',Number(params.get('step')||0),{history:false});}
addEventListener('popstate',readRoute);readRoute();if(new URLSearchParams(location.search).has('account'))openAccount();addEventListener('focus',()=>{if(identityStarted)identity.refresh();});

addEventListener('storage',e=>{if(e.key==='studio-one-auth-revision'&&identityStarted)identity.resync();});

function chooseCollection(id){const collection=C.collections.find(c=>c.id===id);if(!collection)return;return (()=>{for(const key of [DRAFT_KEY,TRANSFER_KEY,CURRENT_KEY,QUOTE_KEY,QUOTE_CONTEXT,FLOW_KEY,ACTIVE_ID])localStorage.removeItem(key);draft=initialDraft(id);project=null;projectTitle='Ma salle de bains · '+collection.name;siteReference='';guest=null;quoteMode='guided';const url=new URL(location.href);url.searchParams.set('collection',collection.name);history.replaceState({},'',url);switchView('wizard',0);})();}
const collections=$('#general-collections');
collections.innerHTML='<div class="collection-intro"><div><p class="eyebrow">01 / VOTRE COLLECTION</p><h2 id="collections-title" tabindex="-1">Trouvez votre signature.</h2><p>Onze collections, des personnalités singulières.<br>Choisissez votre univers, puis composez votre meuble.</p></div><span class="collection-count">RANDAL<br><strong>2026</strong></span></div><div class="collection-grid">'+C.collections.map((c,index)=>{const models=C.models.filter(m=>m.collection===c.id),widths=models.flatMap(configurationWidths),max=Math.max(...widths);return `<button type="button" data-collection="${c.id}" aria-label="Choisir la collection ${esc(c.name)}"><span class="collection-image"><img src="${esc(c.image)}" alt="Salle de bains de la collection ${esc(c.name)}" loading="${index<3?'eager':'lazy'}" decoding="async" width="960" height="720"><span class="collection-index">${String(index+1).padStart(2,'0')}</span></span><span class="collection-card-label"><strong>${esc(c.name)}</strong><b aria-hidden="true">↗</b></span><small>${Math.min(...widths)}–${c.id==='harmony'&&max===120?119:max} cm · ${models.length} modèle${models.length>1?'s':''}</small></button>`;}).join('')+'</div><p class="collections-note">Photographies officielles RANDAL · Vos dimensions, finitions et options fabricant, réunies dans une seule expérience 3D.</p>';
collections.querySelectorAll('[data-collection]').forEach(b=>b.onclick=()=>chooseCollection(b.dataset.collection));
function startNewProject(){switchView('collections');$('#collections-title').focus({preventScroll:true});}
$('#new-project').onclick=()=>projectNavigation.request(startNewProject,'new');
$('#change-collection').onclick=()=>projectNavigation.request(()=>switchView('collections'),'new');
const requested=new URLSearchParams(location.search).get('collection');if(requested){const clean=v=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();const col=C.collections.find(c=>clean(c.name)===clean(requested)||c.id===requested);if(col&&view!=='quote'&&view!=='collections'&&new URLSearchParams(location.search).get('view')!=='configure')chooseCollection(col.id);}

const projectWorkspace=createWorkspace({onNewProject:startNewProject,onPublicCompositions:()=>homePublicGallery.show(),getProject:currentComposition,getThumbnail:()=>$('#preview-status').hidden?preview?.snapshot({thumbnail:true}):null,onDeletedActive:()=>{project=null;draft=initialDraft();projectTitle=t('Ma salle de bains');siteReference='';switchView('home');},onUpdate:data=>{project=data;projectTitle=data.title;siteReference=data.siteReference||'';storeQuote(localStorage,data,quoteMode);renderQuote();},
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
$('#prepare-order').onclick=()=>projectWorkspace.order();
const adminSend=document.createElement('button');adminSend.type='button';adminSend.className='lrf-admin-send';adminSend.id='send-project-administrator';adminSend.textContent='Transmettre un brouillon à l’administrateur';adminSend.onclick=()=>projectWorkspace.sendAdministrator();$('#quote-panel').append(adminSend);projectWorkspace.refreshLock();
// A draft starts being checkpointed after the model step; choosing a model never opens a save dialog.
function checkpointHome(options){
 if(!currentComposition())return;
 try{projectWorkspace.checkpoint(options);}catch(cause){reportDraftSaveError(cause);}
}
$('#next').addEventListener('click',()=>checkpointHome());document.addEventListener('click',e=>{if(e.target.closest('[data-choice],[data-swatch],[data-width],[data-model],[data-collection]'))queueMicrotask(checkpointHome);});
identityStarted=true;identity.load();

onLocaleChange(()=>{renderAccount();if(document.querySelector('#order-dialog')?.open)updateOrderPreview();});
