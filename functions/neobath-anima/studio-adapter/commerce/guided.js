import {cabinetSettingsForRole,hasAnimaBasin} from '../cabinet-role.js';
import {openingBathroomProject} from '../../../../shared/lrf-3d/opening-project.js';
import {basinColors,basinLayouts,resolveBasinLayout,topSelection} from '../basins.js';
import {topAvailable,cabinetFormat,animaColumnDimensions} from '../configuration.js';
import {TOP_PRODUCTS,BASIN_PRODUCTS,PRODUCT_BY_ID,firstPriceKey} from '../anima-data.js';
import {normalizeTopSurface,settingsTopSelection,normalizeNcsCode} from '../premium-materials.js';
import {resolveFurnitureAccessories} from '../furniture-accessories.js';
import {normalizeStandaloneSettings} from '../standalone-worktop-data.js';
import {CATALOG as C} from './catalog.js';

export const DRAFT_KEY='neobath-anima-studio-guided-v1';
export const TRANSFER_KEY='neobath-anima-studio-guided-transfer-v1';
export const initialDraft=()=>({version:1,step:0,format:'pura-base-two',facadeMode:'overlay',width:80,finish:'rovere-alba',top:'bare',basinColor:'standard',topDrawer:'full',siphonChoice:null,lowStorage:null,suspendedPlan:false,additionalCabinets:[],unitOrder:[0],unitIndex:0,towelSide:'none',towelFinish:'black-matte',topMode:null,topPlanId:'',topSurfaceId:'',topSurfaceNcs:'',grass:false,ncsCode:'',column:false,columnSide:'right',columnModel:'pura-column',columnFinish:'rovere-alba',mirror:null,mirrorSize:0,mirrorFinish:'standard'});
export function normalizeDraft(input,{single=false}={}) {
  let d={...initialDraft(),...input};d=cabinetSettingsForRole(d,hasAnimaBasin(d)||d.siphonChoice==='with');const m=C.models.find(m=>m.id===d.format);
  if(d.version!==1||!m||!C.finishes.some(f=>f.id===d.finish)||!Number.isInteger(d.width)||!m.allowedWidths.includes(d.width))throw Error('Choisissez une largeur disponible pour ce meuble Anima.');
  if (d.siphonChoice!=='with'&&d.siphonChoice!=='without') d.siphonChoice=null;
  d.facadeMode='overlay';d.suspendedPlan=d.suspendedPlan===true;
  if(d.topSpan!==undefined&&d.topSpan!==d.width||d.topOffset!==undefined&&d.topOffset!==0)throw Error('Configurez le plan continu dans l’atelier, sur des meubles juxtaposés.');
  if(d.top==='bare'&&d.topPlanId&&!guidedPlanChoices(d).some(p=>p.id===d.topPlanId))d.topPlanId='';
  if(!topSelection(d.top,d.width,d.format,d.basinLayout,d.width,d.top==='bare'?undefined:d.topPlanId||undefined))throw Error('Ce plan / cette vasque ne correspond pas au meuble choisi.');
  const plan=d.top==='bare'?undefined:d.topPlanId||undefined;
  const selection=topSelection(d.top,d.width,d.format,d.basinLayout,d.width,plan);
  const basinChoices=basinColors(d.top,d.width,d.format,d.basinLayout,d.width,plan);
  const colors=basinChoices.length?basinChoices:(selection?.product?.prices||[]).map(p=>({id:p.key}));
  if(colors.length&&!colors.some(c=>c.id===d.basinColor))d.basinColor=colors[0].id;
  const layouts=basinLayouts(d.top,d.width,d.format,d.basinColor,d.width,plan);
  d.basinLayout=layouts.length?(layouts.some(o=>o.layout===d.basinLayout)?d.basinLayout:resolveBasinLayout(d.top,d.width,d.format,d.basinLayout,d.width,plan)):null;
  d.topSurfaceNcs=normalizeNcsCode(d.topSurfaceNcs);
  const surface=normalizeTopSurface(d,selection);
  if(selection?.top&&surface&&d.topSurfaceId){
    d.topSurfaceId=surface.id;
    if(selection.basin?.subtype==='integrated'&&selection.basin.prices?.some(p=>p.key===surface.priceKey))d.basinColor=surface.priceKey;
  }else if(selection?.top){d.topSurfaceId='';d.topSurfaceNcs='';}
  d.topDrawer=d.format===m.id&&m.subtype==='base'?'full':'siphon';
  resolveFurnitureAccessories(d);
  if(!Array.isArray(d.additionalCabinets))d.additionalCabinets=[];
  d.additionalCabinets=single?[]:d.additionalCabinets.slice(0,4).map(added=>cabinetUnitFields(normalizeDraft({...initialDraft(),...cabinetUnitFields(added),siphonChoice:added.siphonChoice??(added.plumbingOpening===true?'with':null)},{single:true})));
  d.unitOrder=unitOrder(d);
  d.unitIndex=Number.isInteger(d.unitIndex)&&d.unitIndex>=0&&d.unitIndex<=d.additionalCabinets.length?d.unitIndex:0;
  d.grass=d.grass===true&&m.trueDrawers>0;d.ncsCode=String(d.ncsCode||'').replace(/[\u0000-\u001f]/g,'').toUpperCase().slice(0,40);
  if(!C.finishes.some(f=>f.id===d.columnFinish))throw Error('Finition de colonne Anima inconnue.');
  if(!C.columns.some(c=>c.id===d.columnModel))throw Error('Façade de colonne Anima inconnue.');
  if(d.mirror!==null){const m=C.mirrors.find(m=>m.id===d.mirror);if(!m?.sizes[d.mirrorSize])throw Error('Miroir Anima non reconnu.');}
  if (d.siphonChoice==='without'&&hasAnimaBasin(d)) throw Error('Choisissez un plan sans vasque pour un meuble sans siphon.');
  if (d.lowStorage!==null&&!guidedLowStorageModels().some(m=>m.id===d.lowStorage)) d.lowStorage=null;
  d.column=!!d.column;d.columnSide=d.columnSide==='left'?'left':'right';d.step=Math.min(4,Math.max(0,Number.isInteger(d.step)?d.step:0));return d;
}
// The wizard groups a verified vanity and its same-dimension base as one card.
export const canonicalGuidedModels=(catalog=C)=>catalog.models.filter(m=>m.subtype==='vanity');
export const guidedModelCards=(catalog=C,{includeStorage=false}={})=>[...canonicalGuidedModels(catalog),...(includeStorage?guidedLowStorageModels(catalog):[])];
export function matchingGuidedModel(model,facade=model?.facade,catalog=C) {
  const options=guidedModelCards(catalog,{includeStorage:true}).filter(m=>m.facade===facade);
  return options.find(m=>model&&m.height===model.height&&m.depth===model.depth&&m.trueDrawers===model.trueDrawers&&m.doors===model.doors)||options[0];
}
export const guidedLowStorageModels=(catalog=C)=>catalog.models.filter(m=>m.subtype==='base'&&m.doors===1&&m.trueDrawers===0&&m.allowedWidths.includes(40)&&!!m.productsByWidth[40]);
export function guidedSiphonChoice(settings) {
  return settings.siphonChoice ?? (hasAnimaBasin(settings)?'with':'without');
}
export function guidedSiphonPatch(settings,choice) {
  if (choice!=='with'&&choice!=='without') throw Error('Option siphon invalide.');
  // Do not silently add an item. Removing the passage also removes the basin.
  if(choice==='with')cabinetSettingsForRole(settings,true);
  return choice==='without'&&hasAnimaBasin(settings)
    ? {...guidedModePatch('plain'),siphonChoice:choice}
    : {siphonChoice:choice};
}
export function guidedTopPermitted(settings,top) {
  if (!topAvailable(top,settings.width,settings.format)) return false;
  const basin = hasAnimaBasin({...settings,top});
  // A plan without a basin is valid even on an open service cabinet.
  if (settings.siphonChoice==='without'&&basin) return false;
  try {
    const role=cabinetSettingsForRole({...settings,top},basin);
    return topAvailable(top,settings.width,role.format);
  } catch { return false; }
}
export function guidedTopMode(settings) {
  if(['bare','plain','countertop','recessed'].includes(settings.topMode))return settings.topMode;
  const product=PRODUCT_BY_ID.get(settings.top);
  if(product?.subtype==='countertop')return 'countertop';
  if(hasAnimaBasin(settings))return 'recessed';
  return settings.top==='bare'?'bare':'plain';
}
export const guidedModePatch=mode=>({topMode:mode,top:'bare',topPlanId:'',basinLayout:null,basinColor:'standard',ncsCode:'',topSurfaceId:'',topSurfaceNcs:''});
const suitable=(settings,top,plan)=>!!topSelection(top,settings.width,settings.format,'center',settings.width,plan,settings.width);
export function guidedBasinChoices(settings) {
  const mode=guidedTopMode(settings),plan=PRODUCT_BY_ID.get(settings.topPlanId);
  if(!plan||plan.subtype==='integrated'||settings.siphonChoice==='without'||!['countertop','recessed'].includes(mode))return [];
  try{cabinetSettingsForRole(settings,true);}catch{return [];}
  return BASIN_PRODUCTS.filter(p=>(mode==='countertop'?p.subtype==='countertop':['integrated','semi-recessed'].includes(p.subtype))&&p.compatibleTopIds?.includes(plan.id)&&suitable(settings,p.id,plan.id));
}
export function guidedPlanChoices(settings) {
  const mode=guidedTopMode(settings);
  if(mode==='bare')return [];
  return TOP_PRODUCTS.filter(p=>{
    if(!suitable(settings,p.id,p.id))return false;
    if(mode==='plain')return ['cover','linear'].includes(p.subtype);
    if(p.subtype==='integrated')return mode==='recessed'&&guidedTopPermitted(settings,p.id);
    return p.subtype==='linear'&&guidedBasinChoices({...settings,topPlanId:p.id}).length>0;
  });
}
export function guidedPlanPatch(settings,planId){
  const plan=guidedPlanChoices(settings).find(p=>p.id===planId);if(!plan)throw Error('Plan incompatible avec ce meuble ou ce type de pose.');
  const mode=guidedTopMode(settings),top=mode==='plain'||plan.subtype==='integrated'?plan.id:'bare';
  return {...guidedModePatch(mode),top,topPlanId:plan.id,basinColor:firstPriceKey(plan)};
}
export function guidedBasinPatch(settings,basinId){
  const basin=guidedBasinChoices(settings).find(p=>p.id===basinId);if(!basin)throw Error('Cette vasque ne correspond pas au plan choisi.');
  return {top:basin.id,basinColor:firstPriceKey(basin),basinLayout:null,ncsCode:''};
}
export function guidedPlumbingNotice(settings) {
  if(settings.suspendedPlan)return '';
  const mode=guidedTopMode(settings),selection=settingsTopSelection(settings),surface=normalizeTopSurface(settings,selection);
  if(mode!=='bare'&&!selection?.top)return mode==='plain'?'Sélectionnez un plan compatible.':'Sélectionnez un plan puis une vasque compatible.';
  if(['countertop','recessed'].includes(mode)&&!hasAnimaBasin(settings))return 'Sélectionnez la vasque compatible avec ce plan.';
  if((surface?.surface?.customNcs&&!validNcs(settings.topSurfaceNcs))||(/ncs/i.test(settings.basinColor)&&!validNcs(settings.ncsCode||settings.topSurfaceNcs)))return 'Renseignez le code NCS de la finition choisie.';
  return '';
}
const validNcs=value=>/^(?:S\s*)?\d{4}-(?:[YRGB](?:\d{2}[YRGB])?|N)$/i.test(value||'');
const UNIT_FIELDS=['format','width','finish','top','topMode','topPlanId','topSurfaceId','topSurfaceNcs','basinColor','basinLayout','siphonChoice','suspendedPlan','towelSide','towelFinish','grass','ncsCode'];
export function cabinetUnitFields(unit={}) {
 return Object.fromEntries(UNIT_FIELDS.filter(k=>Object.hasOwn(unit,k)).map(k=>[k,unit[k]]));
}
export function unitOrder(draft){
 const size=1+(draft.additionalCabinets?.length||0),order=Array.isArray(draft.unitOrder)?draft.unitOrder.filter((v,i,a)=>Number.isInteger(v)&&v>=0&&v<size&&a.indexOf(v)===i):[];
 return [...order,...Array.from({length:size},(_,i)=>i).filter(i=>!order.includes(i))];
}
export function guidedUnitView(draft,index=draft.unitIndex||0) {
 return index?{...draft,...draft.additionalCabinets[index-1],suspendedPlan:false}:draft;
}
export function setGuidedUnit(draft,index,unit){
 if(!index)return {...draft,...cabinetUnitFields(unit)};
 const additionalCabinets=[...draft.additionalCabinets];additionalCabinets[index-1]={...cabinetUnitFields(unit),suspendedPlan:false};
 return {...draft,additionalCabinets};
}
export function moveGuidedUnit(draft,index,direction){
 if(direction!==-1&&direction!==1)return draft;
 const order=unitOrder(draft),from=order.indexOf(index),to=from+direction;
 if(from<0||to<0||to>=order.length)return draft;
 [order[from],order[to]]=[order[to],order[from]];
 return {...draft,unitOrder:order};
}
export function removeGuidedUnit(draft,index){
 if(!index&&!draft.additionalCabinets.length)return draft;
 const order=unitOrder(draft);
 if(!order.includes(index))return draft;
 const units=[cabinetUnitFields(draft),...draft.additionalCabinets],promoted=index===0?order.find(i=>i!==0):0;
 const kept=[promoted,...units.map((_,i)=>i).filter(i=>i!==index&&i!==promoted)];
 return {...draft,...units[promoted],additionalCabinets:kept.slice(1).map(i=>units[i]),unitIndex:0,unitOrder:order.filter(i=>i!==index).map(i=>kept.indexOf(i))};
}
export function addGuidedUnit(draft) {
 if(draft.additionalCabinets.length>=4)return draft;
 const index=draft.additionalCabinets.length+1;
 return {...draft,additionalCabinets:[...draft.additionalCabinets,cabinetUnitFields(initialDraft())],unitIndex:index,unitOrder:[...unitOrder(draft),index]};
}
export function firstIncompleteUnit(draft){
 for(const index of unitOrder(draft)){
  const note=guidedPlumbingNotice(guidedUnitView(draft,index));
  if(note)return {index,note};
 }
 return null;
}
export function guidedAdditionalCabinet(input){
  if(!input||typeof input!=='object')throw Error('Caisson supplémentaire invalide.');
  const {format,width,finish,towelSide='none',towelFinish='black-matte'}=input;
  const actual=C.models.find(m=>m.id===format);
  if(!actual?.allowedWidths.includes(width)||!C.finishes.some(f=>f.id===finish))throw Error('Format ou finition du caisson supplémentaire indisponible.');
  const settings=cabinetSettingsForRole({format,width,finish,towelSide,towelFinish,top:'bare',facadeMode:'overlay',...(input.siphonChoice==='with'||input.plumbingOpening===true?{plumbingOpening:true}:{}),topDrawer:'full',basinLayout:null,basinColor:'standard',grass:input.grass===true&&actual.trueDrawers>0,ncsCode:'',decor:false,tap:null});
  resolveFurnitureAccessories(settings);return settings;
}
export const suspendedPlanPhoto=Object.freeze({
 reference:'TFX12 + VASCA A50',label:'Plan-vasque Fenix Blu Shaba',width:140.5,depth:46.5,height:12,
 image:'https://leroyfactory.fr/assets/img/neobath-anima-2026/gallery-hd/composition-06-native.webp'
});
export function documentedSuspendedPlan(){
 return normalizeStandaloneSettings({width:140.5,top:'vasca-a50',topPlanId:'tfx12-linear-top',topDepth:46.5,topSurfaceId:'fenix-blu-shaba',topPriceKey:'fenix',basinColor:'standard',basinPriceKey:'standard',basinLayout:'center',tapMode:'auto',documentedWallFixing:'anima-composition-06'});
}
export function editableGuidedDraft(input){
 const d=normalizeDraft(input);
 if(d.lowStorage&&d.additionalCabinets.length<4){
  const old=d.lowStorage,index=d.additionalCabinets.length+1;
  return normalizeDraft({...d,lowStorage:null,additionalCabinets:[...d.additionalCabinets,{...cabinetUnitFields(initialDraft()),format:old,width:40,finish:d.finish,siphonChoice:'without'}],unitOrder:[index,...unitOrder(d)]});
 }
 return d;
}
export function guidedDraftFromProject(project){
 if(project?.animaGuidedDraft)return editableGuidedDraft(project.animaGuidedDraft);
 if(project?.manufacturer!=='neobath-anima'||!Array.isArray(project.items))return null;
 const cabinets=project.items.filter(i=>i.type==='cabinet'||i.id==='guided-suspended-plan');
 const main=cabinets.find(i=>['guided-cabinet','guided-suspended-plan'].includes(i.id));
 const knownAccessory=new Set(['guided-column','guided-mirror','opening-door','opening-window']);
 if(!main||cabinets.length>5||project.items.some(i=>!cabinets.includes(i)&&!knownAccessory.has(i.id))||
  cabinets.some(i=>i!==main&&!/^guided-(?:extra-[1-4]|low-storage)$/.test(i.id)||i.settings?.supportId||i.settings?.topDepth||i.settings?.topLength&&i.settings.topLength!==i.settings.width||i.settings?.basinOffsetX||i.settings?.basinOffsetZ||i.settings?.topShift||i.settings?.tapWallIds?.length||i.settings?.topSpan&&i.settings.topSpan!==i.settings.width||i.settings?.topOffset||i.settings?.basinBottom&&i.settings.basinBottom!=='none'||i.settings?.basinSupport))return null;
 const fromItem=i=>({...cabinetUnitFields(i.settings),siphonChoice:i.settings.plumbingOpening||hasAnimaBasin(i.settings)?'with':'without'});
 const column=project.items.find(i=>i.id==='guided-column'),mirror=project.items.find(i=>i.id==='guided-mirror'),
 size=mirror?C.mirrors.find(m=>m.id===mirror.settings.mirrorModel)?.sizes.findIndex(s=>s.width===mirror.settings.width&&s.height===mirror.settings.height):0;
 if(mirror&&!(size>=0))return null;
 const extras=cabinets.filter(i=>i!==main),ordered=[main,...extras];
 return normalizeDraft({...initialDraft(),...(main.type==='worktop'?{suspendedPlan:true}:fromItem(main)),additionalCabinets:extras.map(fromItem),unitOrder:cabinets.map(i=>ordered.indexOf(i)),column:!!column,
  ...(column?{columnModel:column.settings.columnModel,columnFinish:column.settings.finish,columnSide:column.placement?.u<main.placement.u?'left':'right'}:{}),
  ...(mirror?{mirror:mirror.settings.mirrorModel,mirrorSize:size}:{}),step:4});
}
export function draftProject(input) {
  const d=normalizeDraft(input),m=C.models.find(m=>m.id===d.format),form=cabinetFormat(d.format);
  function cabinet(d,id){
   const f=cabinetFormat(d.format),b=Math.round(f.base*100),model=C.models.find(m=>m.id===d.format);
   const selection=settingsTopSelection({...d,topPlanId:d.top==='bare'?undefined:d.topPlanId||undefined}),surface=normalizeTopSurface(d,selection);
   return {id,type:'cabinet',settings:{format:d.format,facadeMode:'overlay',width:d.width,finish:d.finish,top:d.top,topDrawer:d.topDrawer,
    basinLayout:d.basinLayout,basinColor:d.basinColor,...(d.siphonChoice==='with'?{plumbingOpening:true}:{}),towelSide:d.towelSide,towelFinish:d.towelFinish,
    ...(selection?.top?{topPlanId:selection.top.id,topPriceKey:surface?.priceKey||(selection.basin?firstPriceKey(selection.top):d.basinColor)}:{}),
    ...(surface&&d.topSurfaceId?{topSurfaceId:surface.id,topSurfaceNcs:d.topSurfaceNcs}:{}),...(selection?.basin?{basinPriceKey:d.basinColor}:{}),tampaColor:d.basinColor,vesselColor:d.basinColor,grass:d.grass,ncsCode:d.ncsCode,
    drawers:Array(model.drawers||0).fill(0),decor:id==='guided-cabinet',tap:null},placement:{wall:0,u:125,height:b}};
  }
  const bottom=Math.round((form.base??(m.height===26?.56:.30))*100);
  const items=[cabinet(d,'guided-cabinet')];
  const activeWidth=d.suspendedPlan?suspendedPlanPhoto.width:d.width;
  if(d.suspendedPlan)items.splice(0,1,{id:'guided-suspended-plan',type:'worktop',settings:documentedSuspendedPlan(),placement:{wall:0,u:125,height:80}});
  const storage=guidedLowStorageModels().find(m=>m.id===d.lowStorage);
  if(!d.suspendedPlan&&storage&&guidedSiphonChoice(d)==='without'){
    items.push({id:'guided-low-storage',type:'cabinet',settings:{format:storage.id,facadeMode:'overlay',width:40,finish:d.finish,top:'bare',topDrawer:'full',basinLayout:null,basinColor:'standard',grass:false,ncsCode:'',drawers:[],decor:false,tap:null},
      placement:{wall:0,u:125-d.width/2-31,height:Math.round((cabinetFormat(storage.id).base??.30)*100)}});
  }
  const mirror=d.mirror?C.mirrors.find(m=>m.id===d.mirror):null,size=mirror?.sizes[d.mirrorSize];
  if(d.column)items.push({id:'guided-column',type:'column',settings:{finish:d.columnFinish,columnModel:d.columnModel,facade:d.columnModel.startsWith('ribelle')?'RIBELLE':'PURA',hingeSide:'left',doorOpen:false},placement:{wall:0,u:125+(d.columnSide==='left'?-1:1)*(Math.max(activeWidth,size?.width||0)/2+31),height:Math.round(animaColumnDimensions({columnModel:d.columnModel}).base*100)}});
  if(mirror)items.push({id:'guided-mirror',type:'mirror',settings:{mirrorModel:d.mirror,width:size.width,height:size.height,mirrorFinish:'standard',led:mirror.led},placement:{wall:0,u:125,height:Math.max(109,d.suspendedPlan?104:m.height+bottom+12)+size.height/2}});
  // Start beside the main unit when the room actually has space, preserving
  // the rail and corner clearance. Additional walls are a real layout, not a
  // preview-only rearrangement. All positions remain native and movable.
  const main=items[0],stored=items.filter(item=>item!==main),arranged=unitOrder(d).map(index=>index?cabinet(d.additionalCabinets[index-1],'guided-extra-'+index):main);
  if(arranged.length>1){
   // The array itself is the durable left-to-right sequence. If all real
   // products cannot share one wall, maintain conservative room placements
   // without changing that saved sequence or clipping a product.
   const wallStarts=[d.column&&d.columnSide==='left'?70:45,65,65],rightEdge=390;
   let wall=0;
   for(const item of arranged){
    const width=item.settings.width;
    if(wallStarts[wall]+width+5>rightEdge)wall++;
    item.placement.wall=wall;
    item.placement.u=wallStarts[wall]+width/2;
    wallStarts[wall]+=width+12;
   }
   for(const item of stored){
    if(item.type==='mirror')Object.assign(item.placement,{wall:main.placement.wall,u:main.placement.u});
    else if(item.id==='guided-low-storage')Object.assign(item.placement,{wall:3,u:60});
    else if(item.type==='column'){
     const first=arranged[0],last=arranged.at(-1),anchor=d.columnSide==='left'?first:last;
     const proposed=anchor.placement.u+(d.columnSide==='left'?-1:1)*(anchor.settings.width/2+32);
     Object.assign(item.placement,proposed>=23&&proposed<=427?{wall:anchor.placement.wall,u:proposed}:{wall:3,u:d.columnSide==='left'?80:360});
    }
   }
  }
  items.splice(0,items.length,...arranged,...stored);
  const opening=openingBathroomProject();
  return {...opening,animaGuidedDraft:d,manufacturer:'neobath-anima',title:'Ma composition NEOBATH ANIMA',items:[...items,...opening.items]};
}
