import {checkCatalogue,searchCatalogue,restoreBasket,LIMIT} from './propamsa-catalogue-model.mjs?v=4';
import {canRequestNet,fetchPropamsaNet} from './propamsa-net-pro.mjs?v=4';
import {lineFor,logisticsFor,modeFor,plural,recipients,kg,euro,exportText,isCount} from './propamsa-order-model.mjs?v=2';
const STORE='lrf-propamsa-selection-order-v2';
const DATA=new URL('../data/propamsa-catalogue-2026.json?v=4',import.meta.url);
const META=new URL('../data/propamsa-logistique.json?v=2',import.meta.url);
const titles={'colles':'Colles','joints-ciment':'Joints','joints-epoxy':'Joints époxy','primaires':'Primaires','nattes':'Nattes et armatures','ragreages':'Ragréages','ciments':'Ciments'};
const esc=s=>String(s??'').replace(/[<>"'&]/g,x=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[x]));
const safeUrl=u=>typeof u==='string'&&(
 /^assets\/pdf\/molins\/[a-z0-9._-]+\.pdf$/i.test(u)||
 /^https:\/\/(?:www\.molins\.es|cdn-mol-web-pro-fccrfzgbedcxa3fn\.a02\.azurefd\.net|d7rh5s3nxmpy4\.cloudfront\.net)\//i.test(u)||
 /^https:\/\/print\.saleslayer\.com\/WkxIU3VFYS81eTg9\/(?:products\/[0-9A-Za-z_-]+\/(?:fr|es)|t%3APR\/i%3A[0-9]+\/l%3A(?:fr|es))(?:\?.*)?$/i.test(u)||
 /^https:\/\/slyr\.s3\.eu-west-1\.amazonaws\.com\/PDF\/CMP5489\/PDF\/[a-zA-Z0-9._/-]+\.pdf$/i.test(u));
const sctx=()=>window.LRF_PRO_SESSION?.read?.()||window.LRF_PRO_CONTEXT||null;
const loadJSON=u=>fetch(u,{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('Indisponible');return r.json();});
let pub;
const load=()=>pub??=Promise.all([loadJSON(DATA).then(checkCatalogue),loadJSON(META).catch(()=>({}))]).catch(e=>{pub=null;throw e;});
const titleGrade=x=>x.grade?`<b class="prop-grade" data-grade="${esc(x.grade)}" title="${esc(x.gradeFull||x.grade)}">${esc(x.grade)}</b>`:x.fallback?`<small class="prop-full-grade">${esc(x.fallback)}</small>`:'';
const pic=(x,detail=false)=>`<img src="${esc(x.photo)}" alt="Visuel fabricant : ${esc(x.title)}" width="${detail?440:225}" height="${detail?290:160}" loading="${detail?'eager':'lazy'}" decoding="async">`;
const clickDownload=(url,name)=>{const a=document.createElement('a');a.href=url;a.download=name;a.rel='noopener';document.body.append(a);a.click();a.remove();};
async function pdfObject(url){
 if(!safeUrl(url))throw Error('Document indisponible.');
 const r=await fetch(url,{credentials:'omit'});
 if(!r.ok||!safeUrl(r.url))throw Error('Document indisponible.');
 const blob=await r.blob();if(!blob.size||blob.size>25*1024*1024||await blob.slice(0,5).text()!=='%PDF-')throw Error('Document indisponible.');
 return URL.createObjectURL(new Blob([blob],{type:'application/pdf'}));
}
async function downloadSheet(url,ref){
 const src=new URL(url,location.href);
 if(src.origin===location.origin){clickDownload(src.href,'Fiche-technique-Molins-'+ref+'.pdf');return;}
 const obj=await pdfObject(src.href);clickDownload(obj,'Fiche-technique-Molins-'+ref+'.pdf');setTimeout(()=>URL.revokeObjectURL(obj),3000);
}
export async function renderPropamsa(host){
 if(host.dataset.propMounted)return;host.dataset.propMounted='loading';host.classList.add('propamsa-panel','prop-order-v4');host.innerHTML='<p role="status">Chargement des produits Propamsa…</p>';
 let pack,meta;try{[pack,meta]=await load();}catch{host.dataset.propMounted='';host.innerHTML='<p>Le catalogue ne se charge pas. <a href="propamsa-catalogue-interactif.html">Ouvrir en pleine page</a>.</p>';return;}
 if(!host.isConnected)return;host.dataset.propMounted='true';
 const byRef=new Map(pack.items.map(x=>[x.ref,x])), data=ref=>meta?.skus?.[ref]||{};
 let basket={};try{basket=restoreBasket(pack.items,JSON.parse(localStorage.getItem(STORE)||'{}'));}catch{}
 let prices=new Map(),seq=0,controller,limit=LIMIT,openRef='',priceState='inconnu';
 host.innerHTML=`
 <div class="prop-top"><h2>Choisir mes produits</h2></div>
 <div class="prop-toolbar prop-order-toolbar"><label>Rechercher un produit<input type="search" data-prop-q placeholder="Nom, référence, classe…" autocomplete="off"></label>
 <label>Gamme<select data-prop-f><option value="">Toutes les gammes</option></select></label>
 <label data-prop-sort-wrap hidden>Trier<select data-prop-sort><option value="asc">Prix croissant</option><option value="desc">Prix décroissant</option><option value="default">Par gamme</option></select></label>
 <button type="button" class="prop-primary" data-prop-cart aria-expanded="false">Panier <span data-prop-count>0</span></button></div>
 <p data-prop-price-info class="prop-price-info"><a href="tarifs-pro.html#propamsa">Se connecter pour voir les prix nets</a></p>
 <section class="prop-basket" hidden><h3>Ma demande de commande</h3><div data-prop-lines></div><p data-prop-total></p><label>Note facultative<input data-prop-note maxlength="600" placeholder="Référence chantier, informations utiles…"></label>
 <div class="prop-links"><button type="button" data-prop-print>Imprimer</button><button type="button" data-prop-export>Enregistrer</button><button type="button" data-prop-email>Préparer l’e-mail</button></div><p data-prop-cart-status role="status"></p></section>
 <p data-prop-status role="status" aria-live="polite"></p><div data-prop-grid class="prop-grid"></div><button type="button" data-prop-more class="prop-more">Afficher plus</button>
 <p class="prop-short-links"><a href="catalogues.html#propamsa">Voir le catalogue général PDF</a></p>
 <dialog class="prop-detail" aria-labelledby="prop-detail-title"><form method="dialog"><button class="prop-close" aria-label="Fermer la fiche" autofocus>Fermer ×</button></form><div data-prop-detail></div></dialog>`;
 const $=s=>host.querySelector(s), sel=$('[data-prop-f]'),q=$('[data-prop-q]'),list=$('[data-prop-grid]'),sort=$('[data-prop-sort]'),basketNode=$('.prop-basket'),cart=$('[data-prop-cart]'),detail=$('.prop-detail'),more=$('[data-prop-more]');
 sel.append(...Object.keys(pack.families).map(k=>new Option(titles[k]||pack.families[k],k)));
 function spec(x){return logisticsFor(x,data(x.ref),prices.get(x.ref));}
 function lines(){return Object.entries(basket).map(([ref,n])=>lineFor(byRef.get(ref),n,data(ref),prices.get(ref)));}
 function summary(specs,compact=false){
  const {price,palette,orderNetKg,mode,unitsPerOrder}=specs;
  const pal=palette&&Number.isInteger(palette.salesUnits)?`<small>Palette : ${palette.salesUnits} ${esc(palette.unitLabel||'unités')}${palette.netKg?' · '+esc(kg(palette.netKg))+' net':''}</small>`:'';
  const unitLine=price?`<strong class="prop-price">${euro(price.unitCents)} ${price.perPack>1?'env. / '+esc(price.unit):'net / '+esc(price.unit)}</strong>${price.perPack>1?`<small>${euro(price.cents)} net le carton · ${price.perPack} unités</small>`:''}`:'';
  const packLine=`<small>Commande : ${esc(mode)}${unitsPerOrder&&mode!=='rouleau'&&mode!=='conditionnement'?' de '+unitsPerOrder+' '+esc(mode==='palette'&&palette?.unitLabel||'unité(s)'):''}${orderNetKg?' · '+esc(kg(orderNetKg))+' net':compact?'':' · Poids à confirmer'}</small>`;
  return `<div class="prop-conditions">${unitLine}${specs.unitKg&&!compact?`<small>Poids net unitaire : ${esc(kg(specs.unitKg))}</small>`:''}${packLine}${pal|| (mode==='palette'?'<small>Nombre d’unités par palette à confirmer.</small>':'')}</div>`;
 }
 function rows(){return searchCatalogue(pack.items,q.value,sel.value).sort((a,b)=>{
   if(prices.size&&sort.value!=='default'){
    const av=spec(a).price?.unitCents,bv=spec(b).price?.unitCents;
    if(av==null||bv==null)return av==null?(bv==null?0:1):-1;
    return sort.value==='desc'?bv-av:av-bv;
   }
   return Number(!!b.photo)-Number(!!a.photo);
 });}
 function render(reset){
  if(reset)limit=LIMIT;
  const matches=rows();
  list.innerHTML=matches.slice(0,limit).map(x=>`<article class="prop-card${x.photo?'':' prop-card-no-photo'}">${x.photo?`<button type="button" class="prop-media" data-prop-open="${esc(x.ref)}" aria-label="Voir la fiche ${esc(x.ref)}">${pic(x)}</button>`:''}<div class="prop-card-copy"><small>${esc(x.ref)} · ${esc(titles[x.fam]||pack.families[x.fam])}</small><h3>${esc(x.title)}</h3>${titleGrade(x)}${summary(spec(x),true)}<div class="prop-actions"><button type="button" data-prop-open="${esc(x.ref)}" aria-label="Ouvrir la fiche ${esc(x.ref)}">Voir la fiche</button></div></div></article>`).join('');
  const n=String(q.value||'').trim().toLowerCase();
  const drain=(sel.value==='nattes'&&!n)||(/drain|natte/.test(n)&&(!sel.value||sel.value==='nattes'));
  if(drain)list.insertAdjacentHTML('beforeend','<article class="prop-card prop-card-no-photo"><div class="prop-card-copy"><small>Documentation fabricant</small><h3>DRAIN TEC PLUS</h3><p>Natte drainante avec géotextile, pour protection et drainage des parties enterrées. Référence et prix France sur demande.</p><div class="prop-actions"><a href="https://d7rh5s3nxmpy4.cloudfront.net/CMP5489/files/1064_FT-DRAIN_TEC_PLUS_EN.pdf" target="_blank" rel="noopener">Ouvrir la fiche technique (EN)</a></div></div></article>');
  $('[data-prop-status]').textContent=matches.length?`${matches.length} référence${matches.length===1?'':'s'}`:drain?'Natte sur demande.':'Aucun produit trouvé dans cette gamme.';
  more.hidden=matches.length<=limit;
 }
 function syncBasket(){
  try{localStorage.setItem(STORE,JSON.stringify(basket));}catch{}
  const cuts=lines();$('[data-prop-count]').textContent=String(cuts.length);
  $('[data-prop-lines]').innerHTML=cuts.map(x=>`<div class="prop-line"><div><strong>${esc(x.ref)}</strong><small>${esc(x.title)}</small><small>${x.netKg===null?'Poids à confirmer':esc(kg(x.netKg))+' net'}${x.netCents!==null?' · '+euro(x.netCents)+' net':''}</small></div><label>${esc(plural(x.mode,2))}<input type="number" min="1" max="9999" step="1" value="${x.q}" data-prop-qty="${esc(x.ref)}" aria-label="Quantité ${esc(x.ref)}"></label><button type="button" data-prop-remove="${esc(x.ref)}" aria-label="Retirer ${esc(x.ref)}">Retirer</button></div>`).join('')||'<p>Le panier est vide.</p>';
  const allKg=cuts.length&&cuts.every(x=>x.netKg!==null), allNet=cuts.length&&cuts.every(x=>x.netCents!==null);
  $('[data-prop-total]').textContent=cuts.length?(allKg?'Poids produit : '+kg(cuts.reduce((a,x)=>a+x.netKg,0)):'Poids total à confirmer')+(prices.size?(allNet?' · Total net : '+euro(cuts.reduce((a,x)=>a+x.netCents,0)):' · Total net à confirmer'):''):'';
  for(const key of ['print','export','email'])$('[data-prop-'+key+']').disabled=!cuts.length;
 }
 function openSpec(x,preserve=false){
  const old=preserve?$('[data-prop-detail-qty]')?.value:null;
  const row=spec(x), m=data(x.ref), doc=safeUrl(m.tech)?m.tech:'', page=safeUrl(m.productPage||x.link)?(m.productPage||x.link):'', sheet=safeUrl(x.sheet)?x.sheet:'';
  $('[data-prop-detail]').innerHTML=`<div class="prop-detail-grid">${x.photo?`<figure>${pic(x,true)}<figcaption>${esc(x.photoNote||'Photo fabricant, conditionnement ou coloris selon référence.')}</figcaption></figure>`:''}<div><p class="prop-eyebrow">${esc(titles[x.fam]||pack.families[x.fam])}</p><h3 id="prop-detail-title">${esc(x.title)}</h3>${titleGrade(x)}${x.gradeFull?`<small class="prop-full-grade">Classe fabricant : ${esc(x.gradeFull)}</small>`:''}<p><strong>Référence ${esc(x.ref)}</strong></p>${x.descript?`<p>${esc(x.descript)}</p>`:''}${summary(row)}
  <div class="prop-links">${doc?`<a href="${esc(doc)}" target="_blank" rel="noopener" data-prop-view="${esc(x.ref)}">Ouvrir la fiche technique${m.techLanguage==="es"?" (ES)":""}</a><button type="button" data-prop-download="${esc(x.ref)}">Télécharger la fiche technique</button>`:page?`<a href="${esc(page)}" target="_blank" rel="noopener">Page officielle Molins</a>`:sheet?`<a href="${esc(sheet)}" target="_blank" rel="noopener">Page du catalogue Molins</a>`:''}</div>${doc?'':'<small>Fiche technique PDF à confirmer.</small>'}
  <div class="prop-actions"><label>Quantité en ${esc(plural(row.mode,2))}<input type="number" min="1" max="9999" step="1" value="${isCount(Number(old))?Number(old):1}" data-prop-detail-qty aria-label="Quantité à ajouter"></label><button type="button" class="prop-primary" data-prop-add="${esc(x.ref)}">Ajouter au panier</button></div><p data-prop-detail-status role="status"></p></div></div>`;
  openRef=x.ref;if(!detail.open)detail.showModal();
 }
 async function refreshPrices(){
  const mine=++seq;controller?.abort();prices.clear();$('[data-prop-sort-wrap]').hidden=true;
  const agent=sctx()?.isAdmin===true||sctx()?.admin===true;
  if(!canRequestNet()&&!agent){priceState='refus';$('[data-prop-price-info]').innerHTML='<a href="tarifs-pro.html#propamsa">Se connecter pour voir les prix nets</a>';render(false);syncBasket();if(detail.open&&openRef)openSpec(byRef.get(openRef),true);return;}
  if(priceState!=='charge')$('[data-prop-price-info]').textContent='Chargement des prix nets…';
  controller=new AbortController();
  try{const a=await fetchPropamsaNet({agent,signal:controller.signal});if(seq!==mine||!host.isConnected)return;
   prices=new Map(a.rows.map(x=>[x[0],x]));priceState='charge';$('[data-prop-sort-wrap]').hidden=false;
   $('[data-prop-price-info]').textContent='Prix nets à l’unité · commande selon conditionnement.';
  }catch{if(seq!==mine)return;priceState='refus';$('[data-prop-price-info]').innerHTML='<a href="tarifs-pro.html#propamsa">Vérifier mon accès aux prix nets</a>';}
  render(false);syncBasket();if(detail.open&&openRef)openSpec(byRef.get(openRef),true);
 }
 function createOrderText(){return exportText(lines(),{name:sctx()?.societe,note:$('[data-prop-note]').value,includePrices:prices.size>0});}
 function downloadText(){
  const obj=URL.createObjectURL(new Blob([createOrderText()],{type:'text/plain;charset=utf-8'}));clickDownload(obj,'Demande-commande-Propamsa.txt');setTimeout(()=>URL.revokeObjectURL(obj),3000);
 }
 function print(){
  const sec=document.createElement('section');sec.className='prop-order-print';const t=document.createElement('pre');t.textContent=createOrderText();sec.append(t);document.body.append(sec);document.body.classList.add('prop-print-active');
  let done=false;const finish=()=>{if(done)return;done=true;sec.remove();document.body.classList.remove('prop-print-active');window.removeEventListener('afterprint',finish);};
  window.addEventListener('afterprint',finish,{once:true});window.print();setTimeout(finish,60000);
 }
 function email(){
  const text=createOrderText();
  if(encodeURIComponent(text).length>6000){downloadText();$('[data-prop-cart-status]').textContent='Liste enregistrée. Joins-la au message préparé pour Jérôme et Coryne.';location.href=`mailto:${recipients}?subject=${encodeURIComponent('Demande de commande Propamsa')}&body=${encodeURIComponent('Bonjour, ma demande de commande Propamsa est en pièce jointe. Merci.')}`;return;}
  location.href=`mailto:${recipients}?subject=${encodeURIComponent('Demande de commande Propamsa')}&body=${encodeURIComponent(text)}`;
  $('[data-prop-cart-status]').textContent='Vérifie le brouillon, puis envoie-le depuis ta messagerie.';
 }
 sel.onchange=q.oninput=sort.onchange=()=>render(true);more.onclick=()=>{limit+=LIMIT;render(false)};
 cart.onclick=()=>{basketNode.hidden=!basketNode.hidden;cart.setAttribute('aria-expanded',String(!basketNode.hidden));};
 $('[data-prop-print]').onclick=print;$('[data-prop-export]').onclick=downloadText;$('[data-prop-email]').onclick=email;
 basketNode.addEventListener('change',e=>{const a=e.target.closest('[data-prop-qty]');if(!a)return;const n=Number(a.value);if(isCount(n))basket[a.dataset.propQty]=n;syncBasket();});
 detail.addEventListener('close',()=>{openRef='';});
 host.addEventListener('click',async e=>{
  const o=e.target.closest('[data-prop-open]');if(o&&byRef.has(o.dataset.propOpen)){openSpec(byRef.get(o.dataset.propOpen));return;}
  const a=e.target.closest('[data-prop-add]');if(a){const ref=a.dataset.propAdd,n=Number($('[data-prop-detail-qty]').value);if(!isCount(n)){$('[data-prop-detail-qty]').reportValidity();return;}basket[ref]=Math.min(9999,(basket[ref]||0)+n);syncBasket();$('[data-prop-detail-status]').textContent='Ajouté au panier.';return;}
  const b=e.target.closest('[data-prop-remove]');if(b){delete basket[b.dataset.propRemove];syncBasket();return;}
  const view=e.target.closest('[data-prop-view]');
  if(view){const m=data(view.dataset.propView);if(m.directTech){const out=window.open('about:blank','_blank');if(out){e.preventDefault();out.opener=null;try{const u=await pdfObject(m.directTech);out.location.replace(u);setTimeout(()=>URL.revokeObjectURL(u),120000);}catch{out.location.replace(m.tech);}}}return;}
  const f=e.target.closest('[data-prop-download]');if(f){const ref=f.dataset.propDownload,url=data(ref).directTech||data(ref).tech;f.disabled=true;try{await downloadSheet(url,ref);}catch{$('[data-prop-detail-status]').textContent='Utilise « Ouvrir la fiche technique », puis le bouton de téléchargement du lecteur PDF.';}finally{f.disabled=false;}}
 });
 window.addEventListener('lrf-pro-session-changed',function handler(){if(host.isConnected)refreshPrices();else{controller?.abort();window.removeEventListener('lrf-pro-session-changed',handler);}});
 render(true);syncBasket();refreshPrices();
}
const page=document.querySelector('[data-propamsa-page]');if(page)renderPropamsa(page);
