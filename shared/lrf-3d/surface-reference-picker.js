import {resolveSurfaceTexture} from './surface-texture-selection.js';
import {surfaceAssetURL} from './texture-loader.js';
import {enhanceVisualSelect,attachVisualPreview} from './visual-choice.js';

// Use the same reviewed reference-to-face mapping as the 3D scene. In
// particular, an HD face for one finish must not illustrate a different SKU.
export function surfaceReferencePreview(product){
 if(!product)return '';
 const selection=resolveSurfaceTexture(product.collection,product.colorId||product.color,'balanced',{
  catalogueKey:product.key,reference:product.reference,format:product.format,finish:product.finish
 });
 const file=selection.files[0]||product.preview;
 return typeof file==='string'&&file.trim()?surfaceAssetURL(file):'';
}

function installStyle(){
 if(document.getElementById('surface-reference-picker-style'))return;
 const style=document.createElement('style');style.id='surface-reference-picker-style';style.textContent=`
 .surface-reference-control{display:grid;grid-template-columns:72px minmax(0,1fr);align-items:center;gap:10px;width:100%;min-width:0}
 .surface-reference-control .surface-reference-image{display:grid;place-items:center;width:72px;height:72px;overflow:hidden;border:1px solid #cbd2c2;border-radius:7px;background:#fffdf7}
 .surface-reference-image img{display:block;width:100%;height:100%;object-fit:contain}
 .surface-reference-image [hidden]{display:none!important}
 .surface-reference-unavailable{padding:5px;text-align:center;font:10px/1.3 Arial,sans-serif;color:#71816d}
 .surface-reference-control select{width:100%;min-width:0;min-height:44px}
 .surface-reference-control:has(.lrf-visual-choice){grid-template-columns:minmax(0,1fr)}
 .surface-reference-control:has(.lrf-visual-choice)>.surface-reference-image{display:none}
 .surface-stock{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px}.surface-stock[hidden]{display:none}.surface-stock button{min-height:44px}.surface-stock small{line-height:1.4}
 .surface-reference-caption{display:block;margin-top:5px;color:#71816d;font-size:11px;line-height:1.4;overflow-wrap:anywhere}
 `;document.head.append(style);
}

// Keep the native value/change contract for the scene, while the illustrated
// choices expose each candidate's reviewed face on desktop and touch screens.
export function renderSurfaceReferenceSelection(host,{choices,selected,onChange,previews=true}){
 if(!host)return;host.replaceChildren();if(!selected)return;
 installStyle();
 const label=document.createElement('label');label.className='full-field';
 const title=document.createElement('span');title.textContent='Référence & finition';label.append(title);
 const row=document.createElement('span');row.className='surface-reference-control';
 const preview=document.createElement('span');preview.className='surface-reference-image';
 const select=document.createElement('select');select.setAttribute('aria-label','Référence & finition');
 for(const product of choices){const option=document.createElement('option');option.value=product.key;option.textContent=(product.reference||'Référence à confirmer')+' · '+product.finish;select.append(option);}
 select.value=selected.key;
 const caption=document.createElement('small');caption.className='surface-reference-caption';
 const note=document.createElement('p');note.className='control-note';
 const stock=document.createElement('div');stock.className='surface-stock';stock.hidden=true;
 const check=document.createElement('button');check.type='button';check.textContent='Vérifier la disponibilité';
 const stockNote=document.createElement('small');stockNote.setAttribute('role','status');
 stock.append(check,stockNote);
 let disposePreview,activeStockCheck;
 const stockURL='https://us-central1-le-roy-factory.cloudfunctions.net/eliosStock';
 async function showStock(ref){
  activeStockCheck?.abort();const controller=new AbortController();activeStockCheck=controller;
  check.disabled=true;stockNote.textContent='Vérification auprès d’Elios…';
  const timer=setTimeout(()=>controller.abort(),30000);
  try{
   const url=new URL(stockURL);url.search=new URLSearchParams({collection:'stone-icon',ref}).toString();
   const response=await fetch(url,{cache:'no-store',signal:controller.signal});
   const data=await response.json(),item=data.product;
   if(activeStockCheck!==controller||!host.contains(stock))return;
   if(!response.ok||!data.success||item?.verified!==true||item.ref!==ref||typeof item.stock!=='number'||!Number.isFinite(item.stock)||item.stock<0)throw Error('Stock non confirmé');
   const knownUnit={MQ:'m²',PZ:'pcs',ML:'ml'}[item.stockUnit];
   stockNote.textContent=(item.stock===0?'Stock annoncé : 0':'Stock annoncé : '+fmt(item.stock))+(knownUnit?' '+knownUnit:'')+'. À confirmer au moment de la commande.';
  }catch{
   if(activeStockCheck===controller&&host.contains(stock))stockNote.textContent='Stock non vérifié pour '+ref+' : à confirmer auprès d’Elios.';
  }finally{clearTimeout(timer);if(activeStockCheck===controller)check.disabled=false;}
 }

 const fmt=value=>Number(value||0).toLocaleString('fr-FR',{maximumFractionDigits:2,minimumFractionDigits:2});
 function show(product){
  activeStockCheck?.abort();activeStockCheck=null;check.disabled=false;stockNote.textContent='';
  const ref=String(product.reference||'').toUpperCase();
  stock.hidden=product.collection!=='Stone Icon'||!/^04S[A-Z0-9]{4}$/.test(ref);
  check.onclick=stock.hidden?null:()=>showStock(ref);
  const image=document.createElement('img'),url=surfaceReferencePreview(product);
  const unavailable=document.createElement('span');unavailable.className='surface-reference-unavailable';unavailable.textContent='Aperçu indisponible';
  image.alt=[product.collection,product.color,product.format,product.reference&&'Réf. '+product.reference].filter(Boolean).join(' · ');
  image.width=72;image.height=72;image.loading='lazy';image.decoding='async';
  image.hidden=!url;unavailable.hidden=!!url;image.onerror=()=>{image.hidden=true;unavailable.hidden=false;};
  if(url)image.src=url;
  disposePreview?.();
  preview.replaceChildren(image,unavailable);
  disposePreview=previews?attachVisualPreview(preview,{value:product.key,label:[product.reference,product.finish].filter(Boolean).join(' · '),detail:[product.collection,product.color,product.format].filter(Boolean).join(' · '),image:url}):undefined;
  caption.textContent=[product.collection,product.color,product.format&&product.format.replaceAll('x',' × ')+' cm'].filter(Boolean).join(' · ');
  note.textContent=product.packVerified?product.packPieces+' pièces · '+fmt(product.packArea)+' m² par boîte':'Boîtage à confirmer sur la fiche fabricant';
  if(product.collection==='Stone Icon'){
   const price=product.priceTTC;
   note.textContent+=' · '+(Number.isFinite(price)&&price>0?'Prix catalogue : '+fmt(price)+' € TTC/m²':'Prix sur demande');
  }
 }
 select.onchange=()=>{const product=choices.find(product=>product.key===select.value);if(!product)return;show(product);onChange?.(product.key);};
 row.append(preview,select);label.append(row,caption);host.append(label,note,stock);show(selected);
 // A displayed default is not necessarily recorded in the project yet.
 // Explicitly choosing that same SKU must still confirm its commercial identity.
 const visual=enhanceVisualSelect(select,{previews,emitUnchanged:true,label:'Référence & finition',entries:choices.map(product=>({value:product.key,label:(product.reference||'Référence à confirmer')+' · '+product.finish,detail:[product.collection,product.color,product.format&&product.format.replaceAll('x',' × ')+' cm'].filter(Boolean).join(' · '),image:surfaceReferencePreview(product)})),searchPlaceholder:'Rechercher une référence ou une finition'});
 return {select,preview,visual};
}
