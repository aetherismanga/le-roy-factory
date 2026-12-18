import {normalizeStandaloneSettings,standaloneSelection} from '../standalone-worktop-data.js';
import {resolveFurnitureAccessories} from '../furniture-accessories.js';
import {CATALOG as C,PRODUCTS,modelProduct,publicPrice,sourceNote,productImage} from './catalog.js';
import {topSelection} from '../anima-data.js';
import {continuousTopContext,continuousTopCompatible} from '../projects.js';
import {normalizeTopSurface} from '../premium-materials.js';
import {resolveBasinAccessories} from '../basin-accessories.js';
import {planFabricationOperations} from '../fabrication-operations.js';
import {normalizeBasinUnitSettings} from '../basin-unit-data.js';

export const money = cents => Number.isInteger(cents) ? new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(cents/100) : 'Prix sur demande';
export const finish = id => C.finishes.find(f=>f.id===id);
const variantKey = (product,key) => product?.prices?.some(p=>p.key===key) ? key : product?.prices?.[0]?.key;
// Room openings and construction geometry are context for the 3D scene. They
// are not unpriced furniture articles in the manufacturer's recap.
const UNPRICED_EQUIPMENT_TYPES=new Set(['bath','shower','tap','screen','towel','toilet','washstand']);
export function lineItems(item,project=null) {
  const s=item.settings||{},f=finish(s.finish),rows=[];
  const row=(product,name,detail='',key,width,extra=0)=>{
    const price=publicPrice(product,variantKey(product,key),width);
    rows.push({itemId:item.id,productId:product?.id,name,ref:product?.ref||'À confirmer',detail,
      publicTTC:Number.isInteger(price)?Math.round(price*(1+extra)):null,note:sourceNote(product),image:productImage(product)});
  };
  const fabrication=selection=>{for(const operation of planFabricationOperations(selection))for(let index=0;index<operation.quantity;index++)row(operation.product,'Percement robinet du plan',operation.planReference+' · '+(operation.quantity>1?'percement '+(index+1)+' / '+operation.quantity:'1 percement')+' · hors robinetterie');};
  if(item.type==='cabinet') {
    try{resolveBasinAccessories(PRODUCTS.get(s.top),s);}catch(error){rows.push({itemId:item.id,name:'Option de fond de vasque incompatible',ref:'À confirmer',detail:error.message,publicTTC:null,note:'Choisissez une tablette et une vasque compatibles avant de chiffrer le projet.'});return rows;}
    const m=C.models.find(m=>m.id===s.format),p=modelProduct(s.format,s.width);
    if(!m||!p||!f){rows.push({itemId:item.id,name:'Meuble NEOBATH ANIMA',ref:'À confirmer',detail:'Configuration à vérifier',publicTTC:null,note:'Choisissez une référence Anima valide.'});return rows;}
    const grass=s.grass===true&&p.drawers?(p.height===26?.15:.20):0;
    row(p,'ANIMA · '+m.name,`${p.width} × ${p.height} × ${p.depth} cm · ${f.name}${grass?' · Coulisses GRASS +'+Math.round(grass*100)+' %':''}`,s.priceKey,undefined,grass);
    if(s.top&&s.top!=='bare') {
      const context=(s.topSpan??s.width)>s.width||s.topOffset?continuousTopContext(project,item):{span:s.width,offset:0,ids:[item.id]};
      const supported=context&&(!(context.span>s.width||s.topLength!==undefined||s.topShift)||continuousTopCompatible(project,item.id,s.top,context.span,context.offset));
      const selection=supported&&topSelection(s.top,s.width,s.format,s.basinLayout,context.span,s.topPlanId,s.topLength,s);
      if(!selection){rows.push({itemId:item.id,name:'Plan / vasque Anima',ref:'À confirmer',detail:'Implantation à vérifier',publicTTC:null,note:'Le plan ne correspond pas à cette largeur.'});return rows;}
      const {top,basin}=selection;
      if(top) {
        const material=normalizeTopSurface(s,selection),key=variantKey(top,s.topPriceKey||(s.topSurfaceId?material?.priceKey:s.basinColor)),length=selection.billingLength||selection.topWidth||s.width;
        const color=s.topSurfaceId&&material?material.surface.name:top.prices?.find(p=>p.key===key)?.label||'';
        row(top,top.subtype==='integrated'?'Plan-vasque '+top.label:'Plan '+top.label,
          `${selection.topWidth||top.width||s.width} × ${top.height||''} × ${selection.previewDepth||top.depth||46.2} cm · ${color}${context.span>s.width?' · plan continu sur '+context.span+' cm, '+context.ids.length+' meubles · décalage '+context.offset+' cm':''}${selection.topLength>context.span?' · débords G '+((selection.topLength-context.span)/2-(s.topShift||0))+' / D '+((selection.topLength-context.span)/2+(s.topShift||0))+' cm':''}${top.unit==='cm'?' · facturé '+length+' cm':''}${/ncs/i.test(key||'')?' · NCS '+(s.topSurfaceNcs||s.ncsCode||'à préciser avant commande'):''}`,key,length);
        if(selection.customDepth){rows.at(-1).publicTTC=null;rows.at(-1).note='Profondeur sur mesure : faisabilité et tarif à confirmer par le fabricant.';}
      }
      if(basin) {
        const key=variantKey(basin,s.basinPriceKey||s.basinColor),color=basin.prices?.find(p=>p.key===key)?.label||'';
        row(basin,'Vasque '+basin.label,[basin.width&&basin.depth?`${basin.width} × ${basin.depth} cm`:'',color,basin.basinCount===2&&basin.ref!=='TWS110'?'Deux cuves (tarif de la paire)':basin.ref==='TWS110'?'Cuve continue 110 cm · deux emplacements de robinetterie':'',/ncs/i.test(key||'')?'NCS '+(s.ncsCode||'à préciser avant commande'):''].filter(Boolean).join(' · '),key);
        for(const accessory of selection.basinAccessoryProducts||[])row(accessory,accessory.label,accessory.ref+' · option de la vasque '+basin.ref);
      }
      fabrication(selection);
    }
    try{const accessories=resolveFurnitureAccessories(s);for(const product of accessories.products)if(!rows.some(line=>line.productId===product.id)){
      row(product,product.label,(product.ref||'Référence à confirmer')+' · '+(product.subtype==='frame'?product.width+' × H '+product.height+' × P '+product.depth+' cm · Noir mat':(accessories.towelSide==='left'?'Côté gauche':'Côté droit')+' · '+product.colorName));
      if(product.pricePublicHT===null){rows.at(-1).publicTTC=null;rows.at(-1).note=product.priceNote||'Variante documentée au catalogue Anima : référence et tarif à confirmer.';}
    }}catch(error){rows.push({itemId:item.id,name:'Accessoire de meuble incompatible',ref:'À confirmer',detail:error.message,publicTTC:null});}
    for(const [id,key] of [[s.lightId,s.lightPriceKey],[s.accessoryId,s.accessoryPriceKey]]){const p=PRODUCTS.get(id);if(p&&!rows.some(row=>row.productId===p.id))row(p,p.label,p.prices?.find(v=>v.key===key)?.label||'',key);}
  } else if(item.type==='worktop') {
    let normalized,selection;try{normalized=normalizeStandaloneSettings(s);selection=standaloneSelection(normalized);}catch(error){rows.push({itemId:item.id,name:'Plan indépendant Anima',ref:'À confirmer',detail:error.message,publicTTC:null});return rows;}
    const {top,basin}=selection,material=normalizeTopSurface(normalized,selection),key=variantKey(top,s.topPriceKey||material?.priceKey||s.basinColor),color=material?.surface.name||top.prices?.find(entry=>entry.key===key)?.label||'';
    row(top,top.subtype==='integrated'?'Plan-vasque indépendant '+top.label:'Plan de travail indépendant '+top.label,selection.topWidth+' × P '+selection.previewDepth+' × H '+top.height+' cm · '+color+' · fixation/support non inclus',key,selection.billingLength);
    if(selection.customDepth){rows.at(-1).publicTTC=null;rows.at(-1).note='Profondeur sur mesure : faisabilité et tarif à confirmer par le fabricant.';}
    if(basin){const basinKey=variantKey(basin,s.basinPriceKey||s.basinColor),basinColor=basin.prices?.find(entry=>entry.key===basinKey)?.label||'';row(basin,'Vasque '+basin.label,[basin.width+' × '+basin.depth+' cm',basinColor,/ncs/i.test(basinKey||'')?'NCS '+(s.topSurfaceNcs||s.ncsCode||'à préciser avant commande'):''].filter(Boolean).join(' · '),basinKey);for(const product of selection.basinAccessoryProducts||[])row(product,product.label,product.ref+' · option de la vasque '+basin.ref);}
    fabrication(selection);
    if(s.documentedWallFixing==='anima-composition-06'&&top.ref==='TFX12'&&basin?.ref==='VASCA A50'&&Math.abs(s.width-140.5)<.01){
      row(PRODUCTS.get('stf40-accessory'),'2 supports muraux réglables','Exemple fabricant sous réserve d’une fixation adaptée au support.');
      rows.at(-1).publicTTC=null;
      rows.at(-1).note='Deux supports STF40 requis dans la composition 06. Prix et fixation à confirmer par le fabricant.';
    }
  } else if(item.type==='basin-unit') {
    try{
      const normalized=normalizeBasinUnitSettings(s),basin=PRODUCTS.get(normalized.basinProductId),key=normalized.basinPriceKey,color=basin.prices.find(entry=>entry.key===key)?.label||'',accessories=resolveBasinAccessories(basin,normalized);
      row(basin,'Vasque '+basin.label,[basin.width+' × '+basin.depth+' cm',color,/ncs/i.test(key)?'NCS '+(normalized.ncsCode||normalized.topSurfaceNcs||'à préciser avant commande'):''].filter(Boolean).join(' · '),key);
      for(const product of accessories.products)row(product,product.label,product.ref+' · option de la vasque '+basin.ref);
    }catch(error){rows.push({itemId:item.id,name:'Vasque Anima',ref:'À confirmer',detail:error.message,publicTTC:null,note:'Choisissez une référence, une finition et des options compatibles.'});}
  } else if(item.type==='column') {
    const c=C.columns.find(c=>c.id===s.columnModel)||C.columns.find(c=>c.facade===String(s.facade||'PURA').toUpperCase())||C.columns[0];
    const p=PRODUCTS.get(c?.productId);
    row(p,c?.name||'Colonne Anima',`${p?.width||40} × ${p?.height||140} × ${p?.depth||22} cm · ${f?.name||'Finition à vérifier'}`);
  } else if(item.type==='mirror') {
    const p=PRODUCTS.get(s.mirrorModel);
    row(p,'Miroir '+(p?.label||''),p?`${p.width} × ${p.height} cm${p.backlit?' · LED':''}`:'Référence à vérifier',s.mirrorPriceKey);
    const light=PRODUCTS.get(s.lightId);if(light)row(light,light.label,'Éclairage associé',s.lightPriceKey);
  }
  return rows;
}
export function quoteProject(project) {
  const items=Array.isArray(project?.items)?project.items:[],rows=items.flatMap(item=>lineItems(item,project)),subtotal=rows.reduce((n,r)=>n+(r.publicTTC??0),0),missing=rows.filter(r=>r.publicTTC===null);
  return {rows,subtotal,publicTTC:missing.length?null:subtotal,missing,indicative:rows.some(r=>r.note),
    excluded:[...items.filter(i=>UNPRICED_EQUIPMENT_TYPES.has(i.type)).map(i=>({id:i.id,type:i.type,...(i.type==='tap'&&i.settings?.tap?{reference:i.settings.tap}:{})})),...items.filter(i=>['cabinet','worktop'].includes(i.type)&&i.settings?.tap).map(i=>({id:i.id+'-tap',type:'attached-tap',reference:i.settings.tap}))],vat:20};
}
