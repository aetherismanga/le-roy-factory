import {topSelection} from '../anima-data.js';
import {basinColors,basinLayouts} from '../basins.js';
import {MATERIAL_FAMILIES,surfaceOptions,surfaceFamilyForSelection,normalizeTopSurface} from '../premium-materials.js';
import {guidedTopMode,guidedModePatch,guidedPlanChoices,guidedBasinChoices,guidedPlanPatch,guidedBasinPatch} from './guided.js';

const MODES=[
 ['plain','Plan sans vasque','Une surface seule, sans cuve visible.'],
 ['countertop','Plan + vasque à poser','La cuve repose au-dessus du plan.'],
 ['recessed','Plan + vasque à encastrer','Vasque semi-encastrée ou intégrée, selon le plan.'],
 ['bare','Sans plan','Conserver le meuble seul.']
];
const CM=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2});
const TPC='https://leroyfactory.fr/assets/img/neobath-anima-2026/product-photos/tpc-cover.webp';
const planType=p=>p?.subtype==='cover'?'Finition du meuble':MATERIAL_FAMILIES.find(f=>f.id===surfaceFamilyForSelection({top:p}))?.name||(p?.label||'');
const bin=(draft,plan)=>topSelection(draft.top,draft.width,draft.format,draft.basinLayout,draft.width,plan?.id||undefined,draft.width,draft);
const patchOnClick=(node,selector,handler)=>node.querySelectorAll(selector).forEach(button=>button.onclick=()=>handler(button));
const planChosen=(d,plans)=>plans.find(p=>p.id===d.topPlanId)||plans.find(p=>p.id===d.top)||null;
const swatchColor=color=>/^#[\da-f]{3,8}$/i.test(color||'')?color:'#e6e1d8';
function colorControls(colors,selected,kind,esc){
 return '<div class="swatches" role="group" aria-label="'+(kind==='top'?'Couleur du plan':'Finition de la vasque')+'">'+colors.map(c=>'<button type="button" data-anima-'+kind+'-color data-value="'+esc(c.id)+'" aria-pressed="'+(c.id===selected)+'"><span class="chip" style="background:'+swatchColor(c.swatchHex||c.hex)+'"></span>'+esc(c.name||c.label)+'</button>').join('')+'</div>';
}
const asHttps=value=>{
 try{const u=new URL(value,'https://leroyfactory.fr');return u.protocol==='https:'&&u.hostname==='leroyfactory.fr'?u.href:'';}catch{return '';}
};
function planVisual(p,esc){
 if(p.subtype==='cover')return '<img class="product-photo" src="'+TPC+'" alt="Plan de finition seul, visuel fabricant" width="343" height="53" loading="lazy">';
 const surface=surfaceOptions({}, {top:p}).find(s=>!s.customNcs);
 const sample=asHttps(surface?.swatch||surface?.texture);
 return '<span class="empty-product" role="img" aria-label="Schéma : plan seul sans vasque">'+
   '<svg viewBox="0 0 170 64" width="132" height="50" aria-hidden="true"><path d="M12 37 37 20H158L133 37Z" fill="'+swatchColor(surface?.hex)+'" stroke="#7d776d"/><path d="M12 37H133L158 20V28L133 45H12Z" fill="#c6bdab" stroke="#7d776d"/></svg>'+
   (sample?'<img src="'+esc(sample)+'" alt="Échantillon fabricant : '+esc(surface.name||surface.id)+'" width="30" height="20" loading="lazy">':'')+'<small>Plan seul · schéma'+(sample?' et échantillon fabricant':'')+'</small></span>';
}
export function renderGuidedTopStep({draft,productCard,field,esc,productImage}){
 const mode=guidedTopMode(draft);
 const restrictedWithout=draft.siphonChoice==='without';
 const planList=guidedPlanChoices(draft),plan=planChosen(draft,planList),picked=bin(draft,plan);
 let html='<fieldset class="anima-plumbing"><legend>Choisissez le type de plan</legend><div class="anima-plumbing-options">'+
 MODES.map(([id,name,desc])=>{
  const disabled=restrictedWithout&&['countertop','recessed'].includes(id);
  return '<button type="button" data-anima-top-mode="'+id+'" aria-pressed="'+(id===mode)+'"'+(disabled?' disabled':'')+'><strong>'+esc(name)+'</strong><small>'+esc(desc)+'</small></button>';
 }).join('')+'</div>'+
 (restrictedWithout?'<p>Pour ajouter une vasque sur ce caisson, choisissez « Avec passage du siphon » à l’étape du meuble.</p>':'')+'</fieldset>';
 if(mode==='bare')return html+'<p class="selection-note">Aucun plan ni vasque n’est ajouté à ce meuble.</p>';
 if(!planList.length)return html+'<p class="selection-note">Aucune référence de plan n’est vérifiée pour ce format et ce type de pose.</p>';
 html+='<h3>1. Modèle, matière et épaisseur du plan</h3><div class="product-grid">'+planList.map(p=>{
  const integrated=p.subtype==='integrated';
  const extraHeights=(p.allowedHeights||[]).filter(h=>h!==p.height);
  const detail='Réf. '+(p.ref||'à confirmer')+' · '+(p.height!=null?'H '+CM.format(p.height)+' cm · ':'')+(integrated?'vasque intégrée d’usine':p.configurableWidth?'sur mesure':'largeur '+p.width+' cm')+(extraHeights.length?' · H '+extraHeights.map(h=>CM.format(h)).join(' / ')+' cm sur consultation':'');
  return productCard(p.id,planType(p),detail,integrated?productImage(p):null,p.id===plan?.id,integrated?'<div class="empty-product">Plan-vasque intégré</div>':planVisual(p,esc));
 }).join('')+'</div>';
 if(!plan)return html;
 if(plan.subtype!=='integrated')html+='<h3>2. Finition et couleur du plan</h3>';
 const surfaces=surfaceOptions(draft,{top:plan});
 const surface=normalizeTopSurface(draft,{top:plan});
 if(surfaces.length){
   html+=colorControls(surfaces,surface?.id,'top',esc);
   if(surface?.surface?.customNcs)html+='<label>Code NCS du plan<input data-anima-plan-ncs maxlength="40" value="'+esc(draft.topSurfaceNcs||'')+'" placeholder="S 2010-G10Y"></label>';
 }else if(plan.subtype==='cover'){
   html+='<p class="selection-note">Le plan de finition reprend la couleur du meuble.</p>';
 }else if(plan.subtype!=='integrated'){
   html+='<p class="selection-note">Aucun autre coloris n’est référencé pour ce plan.</p>';
 }
 if(mode==='plain')return html+'<p class="selection-note">Le plan est montré sans cuve, bonde ni robinetterie de vasque.</p>';
 if(plan.subtype==='integrated'){
  html+='<p class="selection-note">La cuve est fabriquée avec ce plan. Elle n’est pas à choisir séparément.</p>';
 }else{
  const bowls=guidedBasinChoices(draft);
  html+='<h3>3. Modèle de vasque</h3>';
  html+=bowls.length?'<div class="product-grid">'+bowls.map(p=>productCard(p.id,p.label,(p.ref?'Réf. '+p.ref+' · ':'')+(p.subtype==='countertop'?'À poser':p.subtype==='semi-recessed'?'Semi-encastrée':'Intégrée au plan'),productImage(p),p.id===draft.top,'<div class="empty-product">Visuel non disponible</div>')).join('')+'</div>':'<p class="selection-note">Aucune vasque compatible avec ce plan et cette largeur. Choisissez un autre plan.</p>';
  if(!picked?.basin)return html;
 }
 const colors=basinColors(draft.top,draft.width,draft.format,draft.basinLayout,draft.width,plan.id,draft.width,draft);
 if(colors.length){
  html+='<h3>'+(plan.subtype==='integrated'?'Finition du plan-vasque':'4. Finition et couleur de la vasque')+'</h3>'+colorControls(colors,draft.basinColor,'basin',esc);
  const c=colors.find(o=>o.id===draft.basinColor);
  if(c?.colorNote)html+='<p class="selection-note">'+esc(c.colorNote)+'</p>';
 }
 if(/ncs/i.test(draft.basinColor||''))html+='<label>Code NCS de la vasque<input data-anima-basin-ncs maxlength="40" value="'+esc(draft.ncsCode||'')+'" placeholder="S 2010-G10Y"></label>';
 const layouts=basinLayouts(draft.top,draft.width,draft.format,draft.basinColor,draft.width,plan.id,draft.width,draft);
 if(layouts.length>1)html+=field('basinLayout','Implantation de la vasque',draft.basinLayout,layouts.map(o=>[o.layout,o.name]));
 return html;
}

export function bindGuidedTopStep(content,draft,patchDraft){
 patchOnClick(content,'[data-anima-top-mode]',b=>patchDraft(guidedModePatch(b.dataset.animaTopMode)));
 const plans=guidedPlanChoices(draft),plan=planChosen(draft,plans),basins=guidedBasinChoices(draft);
 patchOnClick(content,'[data-choice]',b=>{
  const id=b.dataset.choice;
  if(plans.some(p=>p.id===id))patchDraft(guidedPlanPatch(draft,id));
  else if(basins.some(p=>p.id===id))patchDraft(guidedBasinPatch(draft,id));
 });
 patchOnClick(content,'[data-anima-top-color]',b=>{
  const material=surfaceOptions(draft,{top:plan}).find(s=>s.id===b.dataset.value);if(!material)return;
  patchDraft({topSurfaceId:material.id,...(!material.customNcs?{topSurfaceNcs:''}:{})});
 });
 patchOnClick(content,'[data-anima-basin-color]',b=>patchDraft({basinColor:b.dataset.value,...(!/ncs/i.test(b.dataset.value)?{ncsCode:''}:{})}));
 const ncstop=content.querySelector('[data-anima-plan-ncs]');
 if(ncstop)ncstop.onchange=()=>patchDraft({topSurfaceNcs:ncstop.value});
 const ncsbasin=content.querySelector('[data-anima-basin-ncs]');
 if(ncsbasin)ncsbasin.onchange=()=>patchDraft({ncsCode:ncsbasin.value});
}
