import {parse} from 'acorn';

// This module changes the original Studio One source at build time. It keeps
// its DOM, five-step wizard, quote, project workspace and live-preview engine.
function officialPhoto(model) {
  const url=model?.photoImage||model?.image;
  return url?`<img class="product-photo model-photo" src="${esc(url)}" width="${model.photoWidth||242}" height="${model.photoHeight||167}" alt="Visuel NEOBATH ANIMA · ${esc(model.name)}" decoding="async">`:'<span class="empty-product">Visuel fabricant en cours de chargement</span>';
}
function animaModelFamilyName(m) {
  return m.doors===1?'1 porte':m.doors===2?'2 portes':m.trueDrawers===1?'1 tiroir':'2 tiroirs';
}
function animaModelLifestyle(m) {
  const storage=m.doors===1&&m.subtype==='base';
  if(storage){const rib=m.facade==='RIBELLE',file=rib?'anima-ribelle-1-porte-comp01-detail.webp':'anima-pura-1-porte-comp12.webp',src=new URL('/assets/img/neobath-anima-2026/guided-hd/'+file,window.__ANIMA_ROUTE_URL__||'https://leroyfactory.fr/').href;return '<img class="product-photo model-photo anima-lifestyle-photo anima-storage-photo" src="'+esc(src)+'" alt="Détail fabricant du meuble 1 porte '+esc(m.facade)+'" decoding="async"><span class="anima-photo-caption">Détail fabricant · 40 cm</span>';}
  const photos={two:[13,60], 'pura-doors':[11,80], 'pura-one':[7,120,true],
    'ribelle-two':[12,80], 'ribelle-doors':[2,80], 'ribelle-one':[5,100]};
  const entry=photos[m.id];
  if(!entry)return officialPhoto(m);
  const number=String(entry[0]).padStart(2,'0');
  const src=new URL('/assets/img/neobath-anima-2026/gallery-hd/composition-'+number+'-native.webp',window.__ANIMA_ROUTE_URL__||'https://leroyfactory.fr/').href;
  const label=entry[2]?'Exemple de finition Pura · '+entry[1]+' cm':'Composition Neobath · '+entry[1]+' cm';
  return `<img class="product-photo model-photo anima-lifestyle-photo" src="${esc(src)}" alt="${esc(label)}" decoding="async"><span class="anima-photo-caption">${esc(label)}</span>`;
}
function animaPlumbingChoice(model,draft) {
  const storageOnly=model?.doors===1;
  if(storageOnly){
    const ref=animaModelProduct(model.id,draft.width)?.ref||'Référence à confirmer';
    return '<fieldset class="anima-plumbing"><legend>Dessus du caisson bas 1 porte</legend><div class="anima-plumbing-options"><button type="button" aria-pressed="true" data-anima-siphon="without"><strong>Dessus fermé</strong><small>Sans passage de siphon · '+esc(ref)+'</small></button><button type="button" aria-pressed="false" disabled data-anima-siphon="with"><strong>Dessus ouvert</strong><small>Passage du siphon · référence non confirmée</small></button></div><p>Le catalogue confirme le caisson fermé de 40 × H 52 × P 46 cm avec une tablette en verre. Aucune variante ouverte de ces dimensions n’est confirmée : elle ne peut pas être ajoutée au devis.</p></fieldset>';
  }
  const picked=draft.siphonChoice||(guidedSiphonChoice(draft)==='with'?'with':null);
  return `<fieldset class="anima-plumbing"><legend>Passage du siphon</legend><div class="anima-plumbing-options">
    <button type="button" aria-pressed="${picked==='with'}" data-anima-siphon="with" ${storageOnly?'disabled':''}><strong>Avec passage de siphon</strong><small>Dessus ouvert pour recevoir le plan ou la vasque</small></button>
    <button type="button" aria-pressed="${picked==='without'}" data-anima-siphon="without"><strong>Sans passage de siphon</strong><small>Dessus fermé · meuble de rangement</small></button>
  </div><p>Le choix concerne le passage dans le meuble, pas l’ajout d’un siphon au devis.</p></fieldset>`;
}
function facadeChoice(draft) {
  const selected=C.models.find(m=>m.id===draft.format)?.facade||'PURA';
  return '<div class="facade-choice anima-facade-choice"><label>Façade ANIMA</label><div class="preset-widths" role="group" aria-label="Façade Anima">'+[['PURA','Pura · lisse'],['RIBELLE','Ribelle · cannelée']].map(([id,label])=>`<button type="button" data-anima-facade="${id}" aria-pressed="${selected===id}">${label}</button>`).join('')+'</div></div>';
}
function patchDraft(patch) {
  const base=guidedUnitView(draft),working=step<=2;
  const next={...(working?base:draft),...patch},m=C.models.find(m=>m.id===next.format);let note='';
  if(!m){error('Choisissez un meuble Anima.');return;}
  if(!m.allowedWidths.includes(next.width))next.width=m.allowedWidths.includes(80)?80:m.allowedWidths[0];
  if(!animaTopAvailable(next.top,next.width,next.format)){next.top='bare';next.basinLayout=null;note='Choisissez un plan et une vasque disponibles pour ce nouveau format.';}
  if(Object.hasOwn(patch,'format')&&m.doors===1)Object.assign(next,guidedModePatch('bare'),{siphonChoice:'without'});
  if(next.top!=='bare'&&!animaTopSelection(next.top,next.width,next.format,next.basinLayout,next.width,next.topPlanId||undefined)){Object.assign(next,guidedModePatch('bare'));note='Choisissez un nouveau plan et une vasque compatibles avec ce format.';}
  const colors=basinColors(next.top,next.width,next.format,next.basinLayout,next.width,next.topPlanId||undefined);
  if(colors.length&&!colors.some(c=>c.id===next.basinColor))next.basinColor=colors[0].id;
  if((!working||!draft.unitIndex)&&!Object.hasOwn(patch,'columnModel')&&Object.hasOwn(patch,'format'))next.columnModel=m.facade==='RIBELLE'?'ribelle-column':'pura-column';
  try {
    const normalized=normalizeDraft(working&&draft.unitIndex?setGuidedUnit(draft,draft.unitIndex,next):next);if(JSON.stringify(normalized)===JSON.stringify(draft))return;
    draft=normalized;project=null;persistDraft();const scroll=$('#step-content').scrollTop;
    renderWizard();$('#step-content').scrollTop=scroll;error(note);
  } catch(e){error(e.message);}
}
function animaStandaloneSection(){
  const p=suspendedPlanPhoto;
  return '<section class="anima-plumbing"><h3>Plans-vasques suspendus (sans meuble)</h3><p>Le plan et la cuve sont solidaires et fixés au mur. Aucune vasque ANIMA vendue seule n’est confirmée pour une fixation murale.</p><div class="anima-plumbing-options"><button type="button" data-anima-wall-plan aria-pressed="'+draft.suspendedPlan+'"><strong>'+esc(p.label)+'</strong><small>140,5 × H 12 × P 46,5 cm · '+esc(p.reference)+'</small></button></div></section>';
}
function animaStandaloneDetails(){
 const p=suspendedPlanPhoto;
 return '<p class="selection-note">Plan Fenix Blu Shaba avec cuve VASCA A50 centrée. Composition fabricant 06. Fixation sur équerres, sans meuble porteur.</p><img class="anima-suspended-photo" src="'+esc(p.image)+'" alt="Détail de la photo fabricant : plan avec vasque Fenix suspendu" loading="lazy"><p class="selection-note">La composition prévoit deux supports STF40. Le tarif et le support mural sont à confirmer avant commande. Le schéma de face ne représente pas les ancrages.</p>';
}
function animaCabinetAccessories(draft){
  if(!furnitureAccessoryOptions(draft).towel)return '';
  return `<fieldset class="anima-plumbing"><legend>Porte-serviettes SideBar · 40 cm</legend><div class="anima-plumbing-options">${[['none','Sans'],['left','À gauche'],['right','À droite']].map(([id,label])=>`<button type="button" data-anima-towel="${id}" aria-pressed="${draft.towelSide===id}">${label}</button>`).join('')}</div>${draft.towelSide==='none'?'':field('towelFinish','Finition du porte-serviettes',draft.towelFinish,TOWEL_FINISHES.map(f=>[f.id,f.name+(f.pricePublicHT===null?' · tarif à confirmer':'')]))}</fieldset>`;
}
function animaCabinetList(state){
  const order=unitOrder(state);
  const rows=order.length===1?'':order.map((index,pos)=>{
    const unit=guidedUnitView(state,index),m=C.models.find(m=>m.id===unit.format);
    const label=unit.suspendedPlan?'Plan-vasque suspendu':animaModelFamilyName(m)+' · '+m.facade+' · '+unit.width+' cm';
    const detail=unit.suspendedPlan?suspendedPlanPhoto.reference:finish(unit.finish).name+(unit.top==='bare'?' · sans plan':' · plan sélectionné');
    const active=index===state.unitIndex;
    return '<li><button type="button" class="anima-edit-unit" data-anima-edit-unit="'+index+'" aria-pressed="'+active+'"><strong>'+esc(label)+'</strong><small>'+esc(detail)+'</small></button><div class="anima-unit-actions"><button type="button" data-anima-move-unit="'+index+'" data-direction="-1" aria-label="Déplacer '+esc(label)+' à gauche" '+(pos===0?'disabled':'')+'>←</button><button type="button" data-anima-move-unit="'+index+'" data-direction="1" aria-label="Déplacer '+esc(label)+' à droite" '+(pos===order.length-1?'disabled':'')+'>→</button>'+(order.length>1?'<button type="button" data-anima-remove-cabinet="'+index+'" aria-label="Retirer '+esc(label)+'">Retirer</button>':'')+'</div></li>';
  }).join('');
  return '<section class="anima-plumbing anima-guided-units"><h3>Ma composition'+(rows?' · de gauche à droite':'')+'</h3>'+(rows?'<p>Sélectionnez un élément pour modifier ses choix. Utilisez les flèches pour changer sa place.</p><ol class="anima-extra-units">'+rows+'</ol>':'')+'<button type="button" data-anima-add-cabinet '+(order.length>=5?'disabled':'')+'>Ajouter un caisson</button></section>';
}
function currentAnimaDraft(){return draft;}
function changeAnimaUnits(patch,newStep=step,focus=null){
 try{
  draft=normalizeDraft(patch);project=null;persistDraft();
  if(step!==newStep)switchView('wizard',newStep);
  else renderWizard();
  if(focus)$('#step-content').querySelector(focus)?.focus({preventScroll:true});
  checkpointHome({create:false});
 }catch(cause){error(cause.message);}
}
function renderWizard() {
  const state=currentAnimaDraft(),draft=step<=2?guidedUnitView(state):state;
  const names=['Le modèle',draft.suspendedPlan?'Dimensions du plan suspendu':'Dimensions & finition',draft.suspendedPlan?'Le plan-vasque suspendu':draft.siphonChoice==='without'?'Le plan (sans vasque)':'Le plan & la vasque','Les rangements','Le miroir'];
  const hints=['Choisissez votre façade et votre format ANIMA.',draft.suspendedPlan?'Dimensions et finition exactes de la composition fabricant.':'Les dimensions et les six finitions du fabricant.',draft.suspendedPlan?'Plan et cuve de la composition fabricant 06, sans meuble porteur.':'Uniquement les plans et vasques compatibles avec votre meuble.','Ajoutez un rangement compatible ou continuez sans rangement.','Les miroirs Neobath, avec ou sans éclairage LED.'];
  $('#step-count').textContent=`0${step+1} / 06`;$('#step-title').textContent=names[step];$('#step-description').textContent=hints[step];
  $('#progress-dots').innerHTML=Array.from({length:6},(_,i)=>`<span class="${i===step?'active':i<step?'done':''}"></span>`).join('');
  $('#bevel-open').hidden=true;$('#previous').textContent=step===0?'← Accueil':'← Précédent';$('#next').textContent=step===4?'Voir mon récapitulatif →':'Continuer →';
  const content=$('#step-content');content.className='step-content'+(step===0?' model-step':'');let html='';
  const selectedModel=C.models.find(m=>m.id===draft.format);
  if(step===0) {
    const model=matchingGuidedModel(selectedModel);
    const models=guidedModelCards(C,{includeStorage:state.unitIndex>0}).filter(m=>m.facade===model.facade);
    const legacy=selectedModel.subtype==='wall'||selectedModel.doors===1&&!state.unitIndex||selectedModel.subtype==='base'&&!guidedModelCards(C,{includeStorage:true}).some(m=>m.facade===selectedModel.facade&&m.trueDrawers===selectedModel.trueDrawers&&m.doors===selectedModel.doors&&m.height===selectedModel.height);
    html=facadeChoice(draft)+(draft.suspendedPlan?'':animaPlumbingChoice(model,draft))+(legacy?'<p class="selection-note">Votre ancien rangement est conservé. Choisissez un nouveau modèle uniquement pour le remplacer.</p>':'')+'<div class="model-grid anima-family-grid">'+models.map(m=>`<button type="button" class="model-card" data-model="${esc(m.id)}" aria-label="Choisir ${esc(animaModelFamilyName(m))}" aria-pressed="${!draft.suspendedPlan&&!legacy&&m.id===model.id}"><span class="official-photo">${animaModelLifestyle(m)}</span><span class="model-art">${cabinetDrawing(m,{range:true,facadeMode:'overlay'})}</span><span class="model-caption"><strong>${esc(animaModelFamilyName(m))}</strong>${m.doors===1?'<small>Caisson bas complémentaire</small>':''}<small>H ${m.height} · P ${m.depth} · L ${m.allowedWidths.join(' / ')} cm</small></span>${!draft.suspendedPlan&&!legacy&&m.id===model.id?'<span class="selected-mark" aria-hidden="true">✓</span>':''}</button>`).join('')+'</div>'+(!state.unitIndex?animaStandaloneSection():'');
  } else if((step===1||step===2)&&draft.suspendedPlan){
    html=animaStandaloneDetails();
  } else if(step===1) {
    const m=selectedModel,f=finish(draft.finish),p=draft.siphonChoice==='with'&&m.subtype!=='vanity'?null:animaModelProduct(draft.format,draft.width);
    html=`<div class="dimension-layout"><p class="selected-finish-name">${esc(m.name)} · ${esc(f.name)}</p><div class="dimension-fields"><label>Largeur du meuble en cm<input id="width" type="number" inputmode="numeric" min="${Math.min(...m.allowedWidths)}" max="${Math.max(...m.allowedWidths)}" step="20" value="${draft.width}" required></label><div class="preset-widths" aria-label="Largeurs disponibles">${m.allowedWidths.map(n=>`<button type="button" data-width="${n}" aria-pressed="${n===draft.width}">${n}</button>`).join('')}</div><label>Finition du meuble</label>${swatches('finish',C.finishes,draft.finish)}${m.trueDrawers?'<label class="top-drawer-choice"><input id="anima-grass" type="checkbox" '+(draft.grass?'checked':'')+'> Coulisses GRASS · supplément '+(m.height===26?'15':'20')+' %</label>':''}<p class="selection-note">${esc(p?.ref||(draft.siphonChoice==='with'?'Référence après choix de la vasque':'Référence fabricant à confirmer'))} · ${draft.width} × ${m.height} × ${m.depth} cm · ${m.facade==='RIBELLE'?'façade cannelée Ribelle':'façade lisse Pura'}. Les dimensions proposées sont celles du catalogue Neobath.</p></div></div>`+animaCabinetAccessories(draft);
  } else if(step===2) {
    html=renderGuidedTopStep({draft,productCard,field,swatches,esc,productImage:animaProductImage});
  } else if(step===3) {
    html='<div class="column-grid">'+productCard('none','Sans rangement','Poursuivre sans rangement supplémentaire',null,!draft.column)+C.columns.filter(c=>c.subtype!=='wall'||guidedSiphonChoice(draft)==='without'||draft.column&&draft.columnModel===c.id).map(c=>productCard(c.id,c.subtype==='wall'?'Meuble haut · '+c.name:c.name,c.width+' × '+c.height+' × '+c.depth+' cm · réf. '+c.ref,c.image,draft.column&&draft.columnModel===c.id)).join('')+'</div>';
    html+='<p class="selection-note">Pour ajouter ou déplacer un caisson bas, utilisez la liste de composition dans les premières étapes.</p>';
    if(draft.column){const column=C.columns.find(c=>c.id===draft.columnModel);html+='<div class="column-settings"><label>Finition de la colonne</label>'+swatches('columnFinish',C.finishes,draft.columnFinish)+field('columnSide','Place du rangement',draft.columnSide,[['left','À gauche'],['right','À droite']])+'<p class="selection-note">'+esc(column.name)+' avec porte réversible et '+column.glassShelves+(column.glassShelves===1?' étagère en verre.':' étagères en verre.')+'</p></div>';}
  } else {
    html='<div class="product-grid mirror-grid">'+productCard('none','Sans miroir','Continuer sans miroir',null,draft.mirror===null)+C.mirrors.map(m=>productCard(m.id,m.name,m.sizes[0].label,m.image,m.id===draft.mirror)).join('')+'</div>';
    if(draft.mirror){const m=C.mirrors.find(m=>m.id===draft.mirror);html+='<div class="fields">'+field('mirrorSize','Dimensions du miroir',draft.mirrorSize,m.sizes.map((s,i)=>[i,s.label]))+'</div><p class="selection-note">Tarif catalogue NEOBATH ANIMA.</p>';}
  }
  content.innerHTML=(step<=2?animaCabinetList(state):'')+html;error('');
  content.querySelectorAll('[data-anima-facade]').forEach(b=>b.onclick=()=>{const m=matchingGuidedModel(selectedModel,b.dataset.animaFacade);if(m)patchDraft({format:m.id});});
  content.querySelectorAll('[data-anima-siphon]').forEach(b=>b.onclick=()=>{try{patchDraft(guidedSiphonPatch(draft,b.dataset.animaSiphon));}catch(e){error(e.message);}});
  content.querySelectorAll('[data-anima-storage]').forEach(b=>b.onclick=()=>patchDraft({lowStorage:b.dataset.animaStorage||null}));
  content.querySelectorAll('[data-model]').forEach(b=>b.onclick=()=>patchDraft({format:b.dataset.model,suspendedPlan:false}));
  content.querySelectorAll('[data-anima-wall-plan]').forEach(b=>b.onclick=()=>patchDraft({suspendedPlan:true,lowStorage:null}));
  content.querySelectorAll('[data-width]').forEach(b=>b.onclick=()=>patchDraft({width:Number(b.dataset.width)}));
  content.querySelectorAll('[data-anima-towel]').forEach(b=>b.onclick=()=>patchDraft({towelSide:b.dataset.animaTowel}));
  content.querySelectorAll('[data-anima-add-cabinet]').forEach(b=>b.onclick=()=>changeAnimaUnits(addGuidedUnit(state),0,'[data-anima-facade]'));
  content.querySelectorAll('[data-anima-edit-unit]').forEach(b=>b.onclick=()=>changeAnimaUnits({...state,unitIndex:Number(b.dataset.animaEditUnit)},step,'[data-anima-edit-unit="'+b.dataset.animaEditUnit+'"]'));
  content.querySelectorAll('[data-anima-move-unit]').forEach(b=>b.onclick=()=>changeAnimaUnits(moveGuidedUnit(state,Number(b.dataset.animaMoveUnit),Number(b.dataset.direction)),step,'[data-anima-edit-unit="'+b.dataset.animaMoveUnit+'"]'));
  content.querySelectorAll('[data-anima-remove-cabinet]').forEach(b=>b.onclick=()=>changeAnimaUnits(removeGuidedUnit(state,Number(b.dataset.animaRemoveCabinet))));
  if(step===2&&!draft.suspendedPlan)bindGuidedTopStep(content,draft,patchDraft);
  if(step!==2)content.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>{const id=b.dataset.choice;patchDraft(step===2?{top:id,basinColor:animaTopSelection(id,draft.width,draft.format)?.product?.prices?.[0]?.key||'standard'}:step===3?{column:id!=='none',columnModel:id==='none'?draft.columnModel:id}:{mirror:id==='none'?null:id,mirrorSize:0});});
  if(step!==2)content.querySelectorAll('[data-swatch]').forEach(b=>b.onclick=()=>patchDraft({[b.dataset.swatch]:b.dataset.value}));
  if(step!==2)for(const key of ['width','towelFinish','columnFinish','columnSide','mirrorSize','mirrorFinish']){const field=$('#'+key);if(field)field.onchange=()=>{if(!field.checkValidity()){field.reportValidity();return;}patchDraft({[key]:key==='width'||key==='mirrorSize'?Number(field.value):field.value});};}
  if(step===2){const layout=$('#basinLayout');if(layout)layout.onchange=()=>patchDraft({basinLayout:layout.value});}
  const grass=$('#anima-grass');if(grass)grass.onchange=()=>patchDraft({grass:grass.checked});
  content.querySelectorAll('img').forEach(img=>{img.onerror=()=>{img.alt='Visuel fabricant indisponible — vérifiez la connexion';};if(img.classList.contains('product-photo'))img.decode().then(()=>img.parentElement.dataset.photoReady='true').catch(()=>img.parentElement.dataset.photoReady='error');});
  attachPreview();
}
function rowVisual(row) {
  if(row.image)return image(row.image,row.name);
  const item=project.items.find(i=>i.id===row.itemId);if(!item)return '';
  if(item.type==='cabinet')return officialPhoto(C.models.find(m=>m.id===item.settings.format));
  if(item.type==='column')return image(C.columns.find(c=>c.id===item.settings.columnModel)?.image||'',row.name);
  if(item.type==='mirror'){const m=C.mirrors.find(m=>m.id===item.settings.mirrorModel);return m?image(m.image,m.name):'';}return '';
}

function onBasinSelect(){if(view==='wizard'||view==='quote')switchView('wizard',2);}
async function updatePreview(p){
 const host=$('#preview-canvas');
 host.innerHTML=renderGuided2dPreview(p,{catalog:C,esc,image});
 host.dataset.configuration=JSON.stringify(p.items.map(i=>({type:i.type,settings:i.settings})));
 host.dataset.scope='composition';
 const count=p.items.filter(i=>['cabinet','column','mirror','worktop','basin-unit'].includes(i.type)).length;
 $('#preview-label').textContent=count+' '+(count===1?'élément':'éléments')+' · schéma de face';
 return !!host.querySelector('svg');
}
function attachPreview(){
 const on=view==='quote'||view==='wizard'&&step>0,shell=$('#preview-shell');
 shell.hidden=!on;$('#live-estimate').hidden=!(view==='wizard'&&step>0);
 if(!on)return;
 const parent=view==='quote'?$('#quote-layout'):$('#wizard-body');if(shell.parentElement!==parent)parent.prepend(shell);
 const p=currentComposition();if(p){void updatePreview(p);if(view==='wizard')renderLiveQuote();commercialChanged();}
}
function openSaved(projectData,id=null){
 try{
  project=checkedProject(projectData);
  const saved=guidedDraftFromProject(project);
  if(saved){draft=normalizeDraft(saved);quoteMode='guided';}
  else {quoteMode='scene';}
  projectTitle=project.title||'Ma salle de bains';
  if(id)localStorage.setItem(ACTIVE_ID,id);else localStorage.removeItem(ACTIVE_ID);
  storeQuote(localStorage,project,quoteMode);
  if(saved)localStorage.setItem(DRAFT_KEY,JSON.stringify(draft));
  localStorage.setItem(FLOW_KEY,JSON.stringify({view:'quote',step:4}));
  $('#projects-dialog').close();switchView('quote');
 }catch(e){error(e.message,'#projects-status');}
}
async function captureAnima2D(){
 const svgs=Array.from($('#preview-canvas').querySelectorAll('svg'));if(!svgs.length)return '';
 const parts=await Promise.all(svgs.map(async svg=>{
  const xml=new XMLSerializer().serializeToString(svg),url=URL.createObjectURL(new Blob([xml],{type:'image/svg+xml;charset=utf-8'}));
  try{
   const bitmap=new Image();bitmap.src=url;await bitmap.decode();
   const v=svg.viewBox.baseVal;
   return {bitmap,h:Math.round(1000*(v.height||320)/(v.width||700))};
  }finally{URL.revokeObjectURL(url);}
 }));
 const height=parts.reduce((sum,p)=>sum+p.h,0),scale=Math.min(1,1800/height),canvas=document.createElement('canvas');
 canvas.width=1000*scale;canvas.height=height*scale;
 const ctx=canvas.getContext('2d');ctx.fillStyle='#fffdf9';ctx.fillRect(0,0,canvas.width,canvas.height);
 let y=0;for(const {bitmap,h} of parts){ctx.drawImage(bitmap,0,y,canvas.width,h*scale);y+=h*scale;}
 return canvas.toDataURL('image/jpeg',.84);
}
const replacements={officialPhoto,facadeChoice,patchDraft,renderWizard,rowVisual,onBasinSelect,updatePreview,attachPreview,openSaved};
export function transformHomeSource(source) {
  const ast=parse(source,{ecmaVersion:'latest',sourceType:'module'});
  const edits=[];
  for(const node of ast.body)if(node.type==='FunctionDeclaration'&&replacements[node.id?.name])edits.push({start:node.start,end:node.end,text:replacements[node.id.name].toString()});
  if(edits.length!==Object.keys(replacements).length)throw Error('Studio One home source changed: Anima adaptation anchors no longer match.');
  for(const edit of edits.sort((a,b)=>b.start-a.start))source=source.slice(0,edit.start)+edit.text+source.slice(edit.end);
  source=source.replace("['cabinet','column','mirror'].includes(i.type)).length+' élément(s) · aperçu du mobilier'","['cabinet','column','mirror','worktop','basin-unit'].includes(i.type)).length+' élément(s) · aperçu de la composition'");
  source=source.replace("C.media+'hero-meuble-hd.webp'",'C.hero');
  source=source.replace("'Colonne STUDIO ONE · réf. 14177'","'Colonne NEOBATH ANIMA · 40 × 140 × 22 cm'");
  source=source.replace("if(view==='wizard'&&step===3){","if(false&&view==='wizard'&&step===3){");
  // Keep the original Studio One "Nouveau projet" handler. Resume a draft
  // at its step; already built projects open on their recap, never in a room.
  const resume="$('#resume-project').onclick=()=>{const previous=resumeStudioEntry(localStorage);if(previous){launch(previous);return;}const flow=read(FLOW_KEY,{view:'wizard',step:0});if(flow.view==='wizard'){project=null;switchView('wizard',flow.step);return;}const data=read(CURRENT_KEY)||read(QUOTE_KEY);if(data){if(flow.view==='atelier'){launch(data);return;}try{project=checkedProject(data);quoteMode=read(QUOTE_CONTEXT,{mode:'scene'}).mode;switchView('quote');return;}catch{}}switchView('wizard',0);};";
  if(!source.includes(resume)||!source.includes("switchView('wizard',0);},'new');"))throw Error('Studio One project entry controls changed.');
  source=source.replace(resume,"$('#resume-project').onclick=()=>{const flow=read(FLOW_KEY,{view:'wizard',step:0});if(flow.view==='wizard'){project=null;switchView('wizard',flow.step);return;}const data=resumeStudioEntry(localStorage)||read(CURRENT_KEY)||read(QUOTE_KEY);if(data)openSaved(data,localStorage.getItem(ACTIVE_ID));else switchView('wizard',0);};");
  const next=`$('#next').onclick=()=>{if(!validateCurrentStep())return;if(step===4)reviewGuided();else switchView('wizard',step+1);};`;
  if(!source.includes(next))throw Error('Studio One next-step handler changed.');
  source=source.replace(next,`$('#next').onclick=()=>{if(!validateCurrentStep())return;if(step===2||step===4){const notice=step===4?firstIncompleteUnit(draft):{index:draft.unitIndex,note:guidedPlumbingNotice(guidedUnitView(draft))};if(notice?.note){if(step===4)changeAnimaUnits({...draft,unitIndex:notice.index},2);error(notice.note);return;}}if(step===4)reviewGuided();else switchView('wizard',step+1);};`);
  source=source.replace("if(width)width.setCustomValidity(validCompositionWidth(Number(width.value))?'':'Choisissez de 40 à 120 cm ou 140 cm.');",'');
  source=source.replace('draft=normalizeDraft(read(DRAFT_KEY,initialDraft()))','draft=editableGuidedDraft(read(DRAFT_KEY,initialDraft()))');
  source=source.replace(/^const warmPreview=.*$/m,'const warmPreview=()=>{};');
  source=source.replace(/^const randalPresentation=.*$/m,'const randalPresentation={sync(){}};');
  source=source.replace("$('#open-3d').hidden=view!=='quote';","$('#open-3d').hidden=true;");
  source=source.replace(/^\$\('#(?:open-3d|direct-atelier|quote-photoreal)'\)\.onclick=.*$/gm,line=>line.split('.onclick=')[0]+'.onclick=null;');
  source=source.replace(/quoteMode==='scene'\?'Votre composition complète,[^'\n]*'[^;\n]*?3D\.'/,"quoteMode==='scene'?'Votre composition enregistrée.':'Vérifiez vos choix et leur ordre avant d’enregistrer votre projet.'");
  source=source.replace('Aucun meuble RANDAL chiffré dans ce projet. Ajoutez votre mobilier dans l’atelier 3D.','Aucun meuble ANIMA dans ce projet. Ajoutez du mobilier dans la composition guidée.');
  source=source.replace("$('#edit-choices').onclick=()=>switchView('wizard',4);","$('#edit-choices').onclick=()=>switchView('wizard',0);");
  source=source.replace("snapshot=await preview?.snapshot();","snapshot=await captureAnima2D();");
  source=source.replace(/async getOrderSnapshot\(data\)\{[\s\S]*?\r?\n \},/,"async getOrderSnapshot(data){await updatePreview(data);return captureAnima2D();},");
  source="window.ANIMA_PROJECT_COMPOSITION_ONLY=true;\n"+source;
  const imports="import {installDnaGuided} from '@anima-adapter/dna-guided.js';\nimport {canonicalGuidedModels,matchingGuidedModel,guidedSiphonChoice,guidedSiphonPatch,guidedTopPermitted,guidedPlumbingNotice,guidedLowStorageModels,guidedModelCards,guidedModePatch,guidedAdditionalCabinet,suspendedPlanPhoto,unitOrder,guidedUnitView,setGuidedUnit,moveGuidedUnit,removeGuidedUnit,addGuidedUnit,firstIncompleteUnit,guidedDraftFromProject,editableGuidedDraft} from './guided.js';\nimport {renderGuided2dPreview} from '@anima-adapter/commerce/guided-2d-preview.js';\nimport {renderGuidedTopStep,bindGuidedTopStep} from '@anima-adapter/commerce/guided-top-ui.js';\nimport {TOWEL_FINISHES,furnitureAccessoryOptions} from '@anima-adapter/furniture-accessories.js';\nimport {topAvailable as animaTopAvailable} from '../configuration.js';\nimport {TOP_OPTIONS as ANIMA_TOP_OPTIONS,topSelection as animaTopSelection,modelProduct as animaModelProduct,productImage as animaProductImage} from './catalog.js';\n";
  return imports+[animaStandaloneSection,animaStandaloneDetails,animaCabinetAccessories,animaCabinetList,currentAnimaDraft,changeAnimaUnits,captureAnima2D,animaModelFamilyName,animaModelLifestyle,animaPlumbingChoice].map(f=>f.toString()).join('\n')+'\n'+source+'\ninstallDnaGuided();\n';
}
