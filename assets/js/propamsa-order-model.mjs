export const modeFor = family => ({colles:'palette',ciments:'palette',ragreages:'palette','joints-ciment':'carton','joints-epoxy':'carton',primaires:'conditionnement',nattes:'rouleau'})[family]||'conditionnement';
export const plural = (s,n)=>n===1?s:({palette:'palettes',carton:'cartons',rouleau:'rouleaux',conditionnement:'conditionnements'})[s]||s;
export const isCount=n=>Number.isSafeInteger(n)&&n>=1&&n<=9999;
export const isWeight=n=>typeof n==='number'&&Number.isFinite(n)&&n>0&&n<=50000;
export function moneyPack(p){
 if(!Array.isArray(p)||!Number.isSafeInteger(p[3])||p[3]<=0)return null;
 const pack=String(p[4]||'');
 const multiple=pack.match(/\b(\d{1,2})\s*[x×]\s*\d+(?:[,.]\d+)?\s*(?:kg|l)\b/i);
 const n=multiple?Number(multiple[1]):1;
 const each=multiple?pack.match(/\b\d{1,2}\s*[x×]\s*(\d+(?:[,.]\d+)?)\s*(kg|l)\b/i):null;
 const unit=each?(each[2].toLowerCase()==='l'?'bidon ':'unité ')+each[1]+' '+each[2]:pack.toLowerCase();
 return {cents:p[3],pack,perPack:n,unit,unitCents:Math.round(p[3]/n)};
}
const weight=n=>Math.round(n*1000)/1000;
export function logisticsFor(product,meta={},rawPrice){
 const mode=modeFor(product.fam);
 const price=moneyPack(rawPrice);
 const p=meta.palette||null,c=meta.carton||null;
 let unitsPerOrder=null,orderNetKg=null,packsPerOrder=null;
 if(mode==='palette'){unitsPerOrder=isCount(p?.salesUnits)?p.salesUnits:null;orderNetKg=isWeight(p?.netKg)?p.netKg:null;}
 if(mode==='carton'){unitsPerOrder=isCount(c?.salesUnits)?c.salesUnits:null;orderNetKg=isWeight(c?.netKg)?c.netKg:null;}
 if(mode==='rouleau'||mode==='conditionnement'){packsPerOrder=1;if(price)unitsPerOrder=price.perPack;else unitsPerOrder=1;orderNetKg=isWeight(meta.packNetKg)?meta.packNetKg:null;}
 if(mode==='carton'&&price&&price.perPack>1&&(!unitsPerOrder||unitsPerOrder===price.perPack)){unitsPerOrder=price.perPack;packsPerOrder=1;}
 if(packsPerOrder===null&&unitsPerOrder&&price&&unitsPerOrder%price.perPack===0)packsPerOrder=unitsPerOrder/price.perPack;
 if(!orderNetKg&&isWeight(meta.unitKg)&&unitsPerOrder)orderNetKg=weight(meta.unitKg*unitsPerOrder);
 if(!orderNetKg&&isWeight(meta.packNetKg)&&packsPerOrder)orderNetKg=weight(meta.packNetKg*packsPerOrder);
 return {mode,price,unitsPerOrder,packsPerOrder,orderNetKg,unitKg:isWeight(meta.unitKg)?meta.unitKg:null,packNetKg:isWeight(meta.packNetKg)?meta.packNetKg:null,palette:p};
}
export function lineFor(product,q,meta,rawPrice){
 if(!isCount(q))return null;
 const spec=logisticsFor(product,meta,rawPrice);
 return {...spec,ref:product.ref,title:product.title,q,netKg:spec.orderNetKg?weight(q*spec.orderNetKg):null,netCents:spec.price&&spec.packsPerOrder?q*spec.packsPerOrder*spec.price.cents:null};
}
export const recipients = 'jerome@leroyfactory.fr,coryne@leroyfactory.fr';
export const kg=n=>new Intl.NumberFormat('fr-FR',{maximumFractionDigits:3}).format(n)+' kg';
export const euro=c=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(c/100);
export function exportText(lines,{name='',note='',includePrices=false}={}){
 const safe=(v,n)=>String(v||'').replace(/[\x00-\x1F\x7F]/g,' ').slice(0,n).trim();
 const verified=lines.every(x=>x.netKg!==null), priced=includePrices&&lines.every(x=>x.netCents!==null);
 return ['Demande de commande Molins / Propamsa','Pour Jérôme et Coryne · LE ROY FACTORY',...(name?['Client : '+safe(name,140)]:[]),'',
  ...lines.map(x=>`${x.ref} · ${safe(x.title,200)} · ${x.q} ${plural(x.mode,x.q)}${x.unitsPerOrder?' × '+x.unitsPerOrder+' '+(x.mode==='palette'&&x.palette?.unitLabel||'unité(s)'):''} · ${x.netKg===null?'poids à confirmer':kg(x.netKg)+' net produit'}${includePrices?(x.netCents===null?' · montant à confirmer':' · '+euro(x.netCents)+' net'):''}`),
  '', verified?'Poids net produits : '+kg(lines.reduce((a,x)=>a+x.netKg,0))+' (hors emballages/palettes).':'Poids total à confirmer.',
  ...(includePrices?[priced?'Total net : '+euro(lines.reduce((a,x)=>a+x.netCents,0)):'Total net à confirmer.']:[]),
  ...(note?['','Note : '+safe(note,600)]:[]),'','Demande soumise à confirmation de Le Roy Factory. Aucune commande automatique à l’usine.'].join('\n');
}
