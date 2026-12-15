import {checkCatalogue,searchCatalogue,restoreBasket,basketText,LIMIT,STORE} from './propamsa-catalogue-model.mjs';
const DATA=new URL('../data/propamsa-catalogue-2026.json',import.meta.url);
let catalogue;
const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const load=()=>catalogue??=(fetch(DATA,{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('Catalogue indisponible');return r.json();}).then(checkCatalogue).catch(e=>{catalogue=null;throw e;}));
export async function renderPropamsa(host){
 if(host.dataset.propMounted)return;
 host.dataset.propMounted='loading';host.classList.add('propamsa-panel');
 host.innerHTML='<p role="status">Chargement du catalogue Molins / Propamsa…</p>';
 let pack;
 try{pack=await load();}catch{host.dataset.propMounted='';host.innerHTML='<p>Le catalogue ne se charge pas. <a href="propamsa-catalogue-interactif.html">Réessayer en pleine page</a>.</p>';return;}
 if(!host.isConnected)return;
 host.dataset.propMounted='true';
 let basket={};
 try{basket=restoreBasket(pack.items,JSON.parse(localStorage.getItem(STORE)||'{}'));}catch{}
 host.innerHTML=`
 <div class="prop-top"><div><p class="prop-eyebrow">MOLINS CONSTRUCTION SOLUTIONS</p><h2>Propamsa : solutions de pose et de chantier</h2><p>Choisissez une famille ou recherchez une référence. Les tarifs et remises sont réservés aux comptes Pro autorisés.</p></div><img src="assets/img/propamsa/logo-molins.svg" width="160" height="55" alt="Logo Molins"></div>
 <div class="prop-links"><a href="catalogues.html#propamsa">Catalogues PDF</a><a href="tarifs-pro.html#propamsa">Tarifs Pro</a><a href="configurateur-joints.html?calc=1&amp;country=es&amp;brand=es-propam-molins&amp;productId=es-molins-borada-universal#calculator">Calculer mes joints</a><a href="configurateur-ragreage.html?calc=1&amp;brand=es-propam-molins&amp;productId=es-propam-floor-level-10#calculator">Calculer mon ragréage</a></div>
 <div class="prop-toolbar"><label>Recherche<input type="search" data-prop-q placeholder="Ex. BORADA, LEVEL 10 ou P1188" autocomplete="off"></label><label>Famille<select data-prop-f><option value="">Toutes les familles</option></select></label><button type="button" class="prop-primary" data-prop-cart aria-expanded="false">Ma sélection <span data-prop-count>0</span></button></div>
 <section class="prop-basket" hidden><h3>Ma sélection</h3><div data-prop-lines></div><div class="prop-links"><button type="button" data-prop-copy>Copier la sélection</button><button type="button" data-prop-export>Télécharger la liste</button></div><p data-prop-copy-status role="status"></p></section>
 <p data-prop-status role="status" aria-live="polite"></p><div data-prop-grid class="prop-grid"></div><button type="button" data-prop-more class="prop-more">Afficher plus de références</button>`;
 const $=s=>host.querySelector(s), sel=$('[data-prop-f]');sel.append(...Object.entries(pack.families).map(([v,n])=>new Option(n,v)));
 const q=$('[data-prop-q]'),list=$('[data-prop-grid]'),more=$('[data-prop-more]'),basketNode=$('.prop-basket'),cart=$('[data-prop-cart]');
 const byRef=new Map(pack.items.map(x=>[x.ref,x]));let limit=LIMIT,matched=pack.items;
 const shown=new Set();
 function cards(rows){
  const card=x=>`<article class="prop-card"><div class="prop-media">${x.photo?`<img src="${esc(x.photo)}" alt="${esc(x.title)}" width="280" height="160" loading="lazy" decoding="async">`:`<span>${esc(pack.families[x.fam])}</span>`}</div><div class="prop-card-copy"><small>${esc(x.ref)} · ${esc(pack.families[x.fam])}</small><h3>${esc(x.title)}</h3><div class="prop-actions">${x.link?`<a href="${esc(x.link)}" target="_blank" rel="noopener">Fiche fabricant</a>`:''}<button type="button" data-prop-add="${esc(x.ref)}" aria-label="Ajouter ${esc(x.ref)} à ma sélection">Ajouter</button></div></div></article>`;
  for(const x of rows){if(shown.has(x.ref))continue;shown.add(x.ref);list.insertAdjacentHTML('beforeend',card(x));}
 }
 function render(reset){
  if(reset){limit=LIMIT;shown.clear();list.replaceChildren();matched=searchCatalogue(pack.items,q.value,sel.value);}
  cards(matched.slice(0,limit));$('[data-prop-status]').textContent=matched.length ? `${matched.length} référence${matched.length!==1?'s':''} · ${shown.size} affichée${shown.size!==1?'s':''}`:'Aucune référence : essaie un mot plus court ou enlève le filtre.';
  more.hidden=shown.size>=matched.length;
 }
 function sync(){
  try{localStorage.setItem(STORE,JSON.stringify(basket));}catch{}
  $('[data-prop-count]').textContent=String(Object.keys(basket).length);
  $('[data-prop-lines]').innerHTML=Object.entries(basket).map(([ref,n])=>`<div class="prop-line"><div><strong>${esc(ref)}</strong><small>${esc(byRef.get(ref).title)}</small></div><label>Quantité<input type="number" min="1" max="9999" step="1" value="${n}" data-prop-qty="${esc(ref)}" aria-label="Quantité ${esc(ref)}"></label><button type="button" data-prop-remove="${esc(ref)}" aria-label="Retirer ${esc(ref)}">Retirer</button></div>`).join('')||'<p>La sélection est vide.</p>';
  $('[data-prop-copy]').disabled=$('[data-prop-export]').disabled=!Object.keys(basket).length;
 }
 q.oninput=()=>render(true);sel.onchange=()=>render(true);more.onclick=()=>{limit+=LIMIT;render(false);};
 cart.onclick=()=>{basketNode.hidden=!basketNode.hidden;cart.setAttribute('aria-expanded',String(!basketNode.hidden));};
 host.addEventListener('click',e=>{
  const a=e.target.closest('[data-prop-add]');if(a&&byRef.has(a.dataset.propAdd)){const ref=a.dataset.propAdd;basket[ref]=Math.min(9999,(basket[ref]||0)+1);sync();$('[data-prop-status]').textContent=ref+' ajouté à la sélection.';return;}
  const b=e.target.closest('[data-prop-remove]');if(b){delete basket[b.dataset.propRemove];sync();}
 });
 basketNode.addEventListener('change',e=>{const a=e.target.closest('[data-prop-qty]');if(a&&byRef.has(a.dataset.propQty)){const n=Number(a.value);if(Number.isSafeInteger(n)&&n>=1&&n<=9999)basket[a.dataset.propQty]=n;sync();}});
 $('[data-prop-copy]').onclick=async ()=>{try {await navigator.clipboard.writeText(basketText(pack.items,basket));$('[data-prop-copy-status]').textContent='Sélection copiée.';}catch{$('[data-prop-copy-status]').textContent='Copie indisponible. Téléchargez la liste.';}};
 $('[data-prop-export]').onclick=()=>{const a=document.createElement('a'),u=URL.createObjectURL(new Blob([basketText(pack.items,basket)],{type:'text/plain;charset=utf-8'}));a.href=u;a.download='Selection-Molins-Propamsa.txt';a.click();setTimeout(()=>URL.revokeObjectURL(u),1500);};
 sync();render(true);
}
const page=document.querySelector('[data-propamsa-page]');
if(page)renderPropamsa(page);
