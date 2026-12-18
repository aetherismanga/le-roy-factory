import {localStorage} from './session.js';

// NEOBATH DNA, manufacturer catalogue p. 76 (references and dimensions only).
// Anima prices / models / project APIs do not apply to this collection.
export const DNA_WIDTHS=Object.freeze([60,70,80,90,100,120]);
const KEY='neobath-dna-composition-photo-v1';
const FINISHES=Object.freeze(['Dune','Legno','Laqué mat','Laqué brillant']);
const DEPTH=46;
const ASSET='/assets/img/neobath-dna-2026/';
const FAMILIES=Object.freeze([
 {id:1,height:26,label:'1 tiroir',photo:'dna-1-tiroir-composition-014.webp',caption:'Composition 014 · exemple',source:'Catalogue DNA, p. 49'},
 {id:2,height:52,label:'2 tiroirs',photo:'dna-2-tiroirs-l80.webp',caption:'Meuble DNA 80 cm · exemple',source:'Catalogue DNA, p. 68'},
]);
const defaultState=()=>({version:1,step:0,drawers:2,width:80,finish:'',withSiphon:true,storage:false});
export function normalizeDnaChoices(input={}) {
 const d={...defaultState(),...input};
 return {version:1,step:Number.isInteger(d.step)?Math.max(0,Math.min(3,d.step)):0,
  drawers:d.drawers===1?1:2,width:DNA_WIDTHS.includes(d.width)?d.width:80,
  finish:FINISHES.includes(d.finish)?d.finish:'',withSiphon:d.withSiphon!==false,storage:d.withSiphon===false&&d.storage===true};
}
export function dnaReference(input) {
 const d=normalizeDnaChoices(input),height=d.drawers===1?26:52;
 return {reference:'DNA-'+(d.withSiphon?'PL':'BA')+d.width+height,width:d.width,height,depth:DEPTH,
  model:d.drawers===1?'1 tiroir':'2 tiroirs',finishFamily:d.finish||null,
  hasSiphonClearance:d.withSiphon,storage:d.storage?{reference:'DNA-BA40'+height,width:40,height,depth:DEPTH}:null};
}
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function asset(name){return new URL(ASSET+name,globalThis.__ANIMA_ROUTE_URL__||'https://leroyfactory.fr/').href;}
function read(){try{const item=JSON.parse(localStorage.getItem(KEY)||'null');return item&&item.version===1?normalizeDnaChoices(item):null;}catch{return null;}}
function cabinetDrawing(m) {
 let lines=m.id===2?'<path d="M37 67h127m-127 4h127"/>':'';
 return `<svg width="230" height="120" viewBox="0 0 230 120" aria-hidden="true" focusable="false"><path fill="#ede2d3" stroke="#88735e" d="M37 47l34-21h128l-35 21z"/><path fill="#c8b49d" stroke="#88735e" d="M164 47l35-21v47l-35 21z"/><path fill="#dfcfbb" stroke="#88735e" d="M37 47h127v47H37z"/><g stroke="#88735e" fill="none">${lines}<path d="M35 105h130m-130-4v8m130-8v8m-141-62v47m-4-47h8m-8 47h8"/></g><text x="100" y="117" text-anchor="middle" fill="#665344" font-size="9">L 60 à 120 cm</text><text x="10" y="72" text-anchor="middle" fill="#665344" font-size="9">${m.height}</text><text x="190" y="88" fill="#665344" font-size="9">P ${DEPTH}</text></svg>`;
}
const names=['Le modèle','Dimensions & finition','Le passage du siphon','Votre composition DNA'];
const hints=['Choisissez le meuble à un ou deux tiroirs.','Sélectionnez une largeur et une famille de finition du catalogue.','Choisissez le meuble sous-vasque ou sa variante de rangement.','Vérifiez votre sélection et conservez sa fiche de composition.'];

export function installDnaGuided() {
 if(!globalThis.NEOBATH_ANIMA_AGENT||typeof globalThis.animaAPI!=='function')return;
 const actions=document.querySelector('#landing .home-actions'),main=document.querySelector('#app-main');
 const brand=document.querySelector('.anima-collection');
 if(!actions||!main||document.querySelector('#open-dna-guided'))return;
 const trigger=document.createElement('button');trigger.type='button';trigger.id='open-dna-guided';trigger.innerHTML='<span>Configurer la collection DNA</span><span aria-hidden="true">→</span>';actions.append(trigger);
 const panel=document.createElement('section');panel.id='dna-guided';panel.hidden=true;panel.setAttribute('aria-labelledby','dna-title');main.append(panel);
 let d=read()||defaultState(),mode='entry',hasStored=!!read(),returnFocus=null;
 const persist=()=>{try{localStorage.setItem(KEY,JSON.stringify(d));hasStored=true;}catch{}};
 const focusTitle=()=>panel.querySelector('#dna-title')?.focus({preventScroll:true});
 const choice=(data,value,text,checked)=>`<button type="button" class="dna-choice" data-dna-${data}="${escape(value)}" aria-pressed="${checked}">${escape(text)}</button>`;
 const header=(title,hint)=>`<p class="dna-kicker">NEOBATH · COLLECTION DNA</p><h1 id="dna-title" tabindex="-1">${escape(title)}</h1><p class="dna-lead">${escape(hint)}</p>`;
 const note='<p class="dna-note" role="note">Composition guidée avec photos fabricant. L’aperçu n’est pas un rendu 3D et ne constitue pas un devis.</p>';
 function show() {
  const priorScroll=panel.querySelector('.dna-content')?.scrollTop||0;
  panel.hidden=false;document.body.classList.add('dna-guided-open');if(brand)brand.textContent='DNA';
  const m=FAMILIES.find(x=>x.id===d.drawers),info=dnaReference(d);
  let html='',foot='';
  if(mode==='entry'){
   html='<figure class="dna-hero"><img src="'+escape(asset(FAMILIES[1].photo))+'" alt="Meuble NEOBATH DNA à deux tiroirs, photo fabricant"><figcaption>Photo fabricant · exemple de composition</figcaption></figure>'+
   header('Votre meuble DNA.','Composez votre meuble, de la façade jusqu’au passage du siphon.')+note+
   '<div class="dna-start"><button type="button" class="dna-primary" data-dna-action="new">Nouveau projet DNA →</button>'+(hasStored?'<button type="button" data-dna-action="resume">Reprendre ma composition DNA</button>':'')+'</div>';
   foot='<button type="button" data-dna-action="exit">← Retour à ANIMA</button>';
  } else {
   const progress='<div class="dna-progress" aria-label="Étape '+(d.step+1)+' sur 4"><span>0'+(d.step+1)+' / 04</span>'+Array.from({length:4},(_,i)=>'<i'+(i<=d.step?' class="active"':'')+'></i>').join('')+'</div>';
   html=progress+header(names[d.step],hints[d.step]);
   if(d.step===0){
    html+='<div class="dna-model-grid">'+FAMILIES.map(model=>`<button type="button" class="dna-model" data-dna-drawers="${model.id}" aria-pressed="${d.drawers===model.id}"><span class="dna-model-photo"><img src="${escape(asset(model.photo))}" alt="${escape(model.label+' · photo fabricant')}" decoding="async"><small>${escape(model.caption)}</small></span><span class="dna-model-art">${cabinetDrawing(model)}</span><strong>${escape(model.label)}</strong><small>H ${model.height} · P ${DEPTH} · L 60 à 120 cm</small></button>`).join('')+'</div>';
   }else if(d.step===1){
    html+='<fieldset class="dna-field"><legend>Largeur du meuble</legend><div class="dna-options">'+DNA_WIDTHS.map(w=>choice('width',w,w+' cm',d.width===w)).join('')+'</div></fieldset>'+
    '<fieldset class="dna-field"><legend>Famille de finition</legend><div class="dna-options">'+FINISHES.map(n=>choice('finish',n,n,d.finish===n)).join('')+'</div><p>La finition et le coloris exacts sont à confirmer sur échantillon fabricant.</p></fieldset>';
   }else if(d.step===2){
    html+='<fieldset class="dna-field"><legend>Passage du siphon</legend><div class="dna-options">'+choice('plumbing','with','Avec siphon',d.withSiphon)+choice('plumbing','without','Sans siphon',!d.withSiphon)+'</div><p>'+(d.withSiphon?'Meuble sous-vasque avec passage prévu. La vasque et le siphon eux-mêmes ne sont pas inclus dans cette sélection.':'Meuble de rangement sans vasque ni passage de siphon.')+'</p></fieldset>';
    if(!d.withSiphon)html+='<fieldset class="dna-field"><legend>Caisson bas supplémentaire · option</legend><div class="dna-options">'+choice('storage','none','Sans caisson',!d.storage)+choice('storage','40','Ajouter un caisson de 40 cm',d.storage)+'</div></fieldset>';
   }else{
    html+='<div class="dna-summary"><figure><img src="'+escape(asset(m.photo))+'" alt="Exemple fabricant '+escape(m.label)+'"><figcaption>'+escape(m.caption)+' · illustration non contractuelle</figcaption></figure>'+
     '<dl><div><dt>Meuble DNA</dt><dd>'+escape(info.model)+' · '+info.width+' × '+info.height+' × '+info.depth+' cm</dd></div><div><dt>Référence catalogue</dt><dd>'+escape(info.reference)+'</dd></div><div><dt>Passage du siphon</dt><dd>'+(d.withSiphon?'Avec · sous-vasque':'Sans · rangement')+'</dd></div><div><dt>Finition</dt><dd>'+escape(d.finish||'À choisir')+'</dd></div>'+(info.storage?'<div><dt>Caisson bas en option</dt><dd>'+escape(info.storage.reference)+' · largeur 40 cm</dd></div>':'')+'</dl></div>'+note;
   }
   foot='<button type="button" data-dna-action="previous">← '+(d.step===0?'Accueil DNA':'Précédent')+'</button>'+
     (d.step===3?'<button type="button" class="dna-primary" data-dna-action="export">Exporter la composition</button>':'<button type="button" class="dna-primary" data-dna-action="next">Continuer →</button>');
  }
  panel.innerHTML='<div class="dna-content">'+html+'</div><div class="dna-footer">'+foot+'</div>';
  panel.querySelector('.dna-content').scrollTop=priorScroll;
 }
 function exportSelection(){
  const m=dnaReference(d);
  const fields=['NEOBATH DNA · Fiche de composition (hors devis)',m.model+' · '+m.width+' × '+m.height+' × '+m.depth+' cm','Réf. '+m.reference,'Passage du siphon : '+(m.hasSiphonClearance?'avec, pour vasque':'sans, meuble de rangement'),'Finition : '+(m.finishFamily||'à confirmer'),...(m.storage?['Caisson bas supplémentaire : '+m.storage.reference]:[]),'Un aperçu photographique ne remplace pas un échantillon. Le plan, la vasque, le siphon, le prix et la disponibilité sont à confirmer.'];
  const href=URL.createObjectURL(new Blob([fields.join('\n')+'\n'],{type:'text/plain;charset=utf-8'}));
  const link=document.createElement('a');link.download='composition-neobath-dna.txt';link.href=href;link.click();setTimeout(()=>URL.revokeObjectURL(href),1000);
 }
 function close(){panel.hidden=true;document.body.classList.remove('dna-guided-open');if(brand)brand.textContent='ANIMA';returnFocus?.focus();}
 trigger.addEventListener('click',()=>{returnFocus=trigger;mode='entry';d=read()||defaultState();show();focusTitle();});
 panel.addEventListener('click',event=>{
  const b=event.target.closest('button');if(!b)return;
  const action=b.dataset.dnaAction;
  if(action){
   if(action==='exit'){close();return;}
   if(action==='new'){d=defaultState();mode='wizard';}
   if(action==='resume'){d=read()||defaultState();mode='wizard';}
   if(action==='previous') {if(d.step===0)mode='entry';else d={...d,step:d.step-1};}
   if(action==='next')d={...d,step:d.step+1};
   if(action==='export'){exportSelection();return;}
   d=normalizeDnaChoices(d);persist();show();panel.querySelector('.dna-content').scrollTop=0;focusTitle();return;
  }
  const inputs=[['drawers','drawers',Number],['width','width',Number],['finish','finish',String],['plumbing','withSiphon',x=>x==='with'],['storage','storage',x=>x==='40']];
  for(const [key,field,parse] of inputs){
   const value=b.dataset['dna'+key[0].toUpperCase()+key.slice(1)];
   if(value===undefined)continue;
   d=normalizeDnaChoices({...d,[field]:parse(value)});persist();show();
   [...panel.querySelectorAll('[data-dna-'+key+']')].find(x=>x.getAttribute('data-dna-'+key)===value)?.focus({preventScroll:true});break;
  }
 });
}
