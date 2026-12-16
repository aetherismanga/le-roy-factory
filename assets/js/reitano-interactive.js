
(() => {
  'use strict';
  const PDF_URL='https://firebasestorage.googleapis.com/v0/b/le-roy-factory.firebasestorage.app/o/public-site-assets%2Fle-roy-factory%2F85d5f6bd3f78%2Fassets%2Fpdf%2FREITANO-Robinetterie-2026.pdf?alt=media&token=124297cf-ae50-4d68-aeb6-15b24d086e6e',DATA_URL='assets/data/reitano-products.json?v=20261216-round244-audit',API='https://us-central1-le-roy-factory.cloudfunctions.net/reitanoCatalog',CART_KEY='lrfReitanoCartV1';
  const FIREBASE_CONFIG={apiKey:'AIzaSyA3iuK5Ua8kFccURSqLihLshHnhA4rm2is',authDomain:'le-roy-factory.firebaseapp.com',projectId:'le-roy-factory',storageBucket:'le-roy-factory.firebasestorage.app',messagingSenderId:'249878619253',appId:'1:249878619253:web:05f051710b6251dbfa843c'},ADMINS=new Set(['jerome@leroyfactory.fr','coryne@leroyfactory.fr']);
  const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,''),money=v=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(Number(v));
  const VISUALS_URL='assets/data/reitano-visuals.json?v=20261216-finish1';
  const state={data:null,visuals:{collections:{},products:{}},bases:new Map(),currentPage:1,collection:null,query:'',mode:'collections',limit:24,pro:false,prices:{},accessEpoch:0,selectedBase:null,selected:null,location:null};
  const matchText=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const networkJson=url=>fetch(url).then(response=>{if(!response.ok)throw new Error('Données produits indisponibles.');return response.json()});
  function session(){try{return window.LRF_PRO_SESSION?.read?.()||null}catch(_){return null}}
  function isAdmin(s){return !!s&&(s.isAdmin===true||s.admin===true)&&ADMINS.has(String(s.email||'').toLowerCase())}
  async function adminToken(){const[a,u]=await Promise.all([import('https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js'),import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js')]);const app=a.getApps().length?a.getApp():a.initializeApp(FIREBASE_CONFIG),auth=u.getAuth(app),user=auth.currentUser||await new Promise(resolve=>{const stop=u.onAuthStateChanged(auth,value=>{stop();resolve(value)});setTimeout(()=>{stop();resolve(null)},4000)});if(!user||!ADMINS.has(String(user.email||'').toLowerCase()))throw new Error('Session administrateur expirée.');return user.getIdToken(true)}
  async function api(body,secured=false){const headers={'Content-Type':'application/json'},s=session();if(secured){if(!s)throw new Error('Connectez-vous avec votre code LRF.');if(isAdmin(s))headers.Authorization=`Bearer ${await adminToken()}`;else body.sessionToken=s.sessionToken}const response=await fetch(API,{method:'POST',headers,body:JSON.stringify(body)}),data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||'Service momentanément indisponible.');return data}
  function readCart(){try{const value=JSON.parse(localStorage.getItem(CART_KEY)||'[]');return Array.isArray(value)?value:[]}catch(_){return []}}
  function cartCount(){const count=readCart().reduce((sum,item)=>sum+(Number(item.quantity)||0),0);document.querySelectorAll('[data-cart-count]').forEach(node=>node.textContent=count)}
  function valueFor(product){
    if(!product)return null;
    const value=state.pro?state.prices[product.key]:product.priceVerified===true?product.publicTTC:null;
    return Number.isFinite(value)&&value>0?value:null;
  }
  function variantsFor(base){return state.bases.get(norm(base?.reference))||[]}
  function buildBases(){for(const product of state.data.products){
    const id=norm(product.reference);
    if(!state.bases.has(id))state.bases.set(id,[]);
    state.bases.get(id).push(product);
  }for(const variants of state.bases.values())variants.sort((a,b)=>a.finish.localeCompare(b.finish,'fr'))}
  function redrawAccess(){
    const available=state.pro&&Object.keys(state.prices).length>0;
    $('price-mode').textContent=available?'Espace PRO · tarifs nets HT':state.pro?'Espace PRO · sur demande':'Prix publics TTC';
    $('price-mode').classList.toggle('pro',state.pro);
    if(state.selected&&$('product-dialog').open)selectVariant(state.selected.key);
  }
  async function refreshAccess(){
    const epoch=++state.accessEpoch;
    // Clear private values before resolving a new session; discard stale API responses.
    state.pro=false;state.prices={};redrawAccess();
    try{
      const s=await window.LRF_PRO_SESSION?.restore?.()||session();
      if(!s||epoch!==state.accessEpoch)return;
      const result=await api({action:'context'},true);
      if(epoch!==state.accessEpoch)return;
      state.pro=true;
      state.prices=result.priceStatus==='verified'&&result.prices&&typeof result.prices==='object'?result.prices:{};
      redrawAccess();
    }catch(error){if(epoch===state.accessEpoch)console.warn('Le tarif PRO n’a pas été confirmé.',error);}
  }
  function imageMarkup(photo, text='Photo article non disponible'){
    if(!photo?.image)return `<span class="rt-card-photo-note">${esc(text)}</span>`;
    return `<img src="${esc(photo.image)}" alt="" width="${Number(photo.width)||450}" height="${Number(photo.height)||450}" loading="lazy" decoding="async">`;
  }
  function collectionCard(series){
    const photo=state.visuals.collections[series.name];
    return `<button type="button" class="rt-card rt-collection-card" data-collection="${esc(series.name)}" aria-label="Ouvrir la collection ${esc(series.name)}, page ${series.page}"><span class="rt-card-image">${imageMarkup(photo,'Photo de collection non disponible')}</span><span class="rt-card-meta"><small>Page ${series.page}</small><strong>${esc(series.name)}</strong><span>Voir les références →</span></span></button>`;
  }
  function currentRange(){
    const list=state.data.series;
    const index=list.findIndex(series=>series.name===state.collection);
    return index<0?[1,state.data.pageCount]:[list[index].page,(list[index+1]?.page||state.data.pageCount+1)-1];
  }
  const representative=list=>list.find(p=>p.page)||list[0];
  const pdfPage=page=>PDF_URL+'#page='+Math.max(1,Number(page)||1);
  function card(base){
    const variants=variantsFor(base),photo=state.visuals.products[norm(base.reference)];
    return `<button type="button" class="rt-card" data-base="${esc(norm(base.reference))}" aria-label="Voir ${esc(base.name)}, référence ${esc(base.reference)}"><span class="rt-card-image">${imageMarkup(photo)}</span><span class="rt-card-meta"><small>${esc(base.reference)} · ${esc(base.collection)}</small><strong>${esc(base.name)}</strong><span>${variants.length} finition${variants.length>1?'s':''} · Voir la fiche →</span></span></button>`;
  }
  function indexedBases(){return [...state.bases.values()].map(representative)}
  function showResults(){
    const grid=$('catalogue-grid'),count=$('results-count'),title=$('results-title'),label=$('results-label');
    let products=[];
    $('page-input').value=String(state.currentPage);
    $('previous-page').disabled=state.currentPage<=1;
    $('next-page').disabled=state.currentPage>=state.data.pageCount;
    $('open-source').href=pdfPage(state.currentPage);
    $('more-results').hidden=true;
    if(state.mode==='collections'){
      label.textContent='Catalogue 2026';title.textContent='Les collections';count.textContent=state.data.series.length+' collections';
      grid.innerHTML=state.data.series.map(collectionCard).join('');return;
    }
    const indexed=indexedBases();
    if(state.mode==='search'){
      const words=matchText(state.query).split(' ').filter(Boolean),compact=norm(state.query);
      products=indexed.filter(p=>norm(p.reference).includes(compact)||variantsFor(p).some(v=>norm(v.orderReference).includes(compact))||words.every(word=>matchText([p.name,p.collection,p.reference,...variantsFor(p).map(v=>v.finish)].join(' ')).includes(word)));
      label.textContent='Recherche catalogue';title.textContent=state.query;
    }else if(state.mode==='collection'){
      const[a,b]=currentRange();
      products=indexed.filter(p=>p.collection===state.collection||(p.page>=a&&p.page<=b));
      products.sort((x,y)=>(x.page||1e3)-(y.page||1e3));
      label.textContent='Collection · p. '+a;title.textContent=state.collection;
    }else{
      products=indexed.filter(p=>variantsFor(p).some(v=>v.page===state.currentPage));
      label.textContent='Catalogue · p. '+state.currentPage;
      const exact=products.map(p=>p.collection).filter(Boolean);
      title.textContent=exact.length&&exact.every(c=>c===exact[0])?exact[0]:'Références de la page';
    }
    count.textContent=`${products.length} référence${products.length!==1?'s':''}`;
    grid.innerHTML=products.length?products.slice(0,state.limit).map(card).join('')
      :`<div class="rt-empty"><h3>${state.mode==='search'?'Aucune référence trouvée':'Aucun article indexé sur cette page'}</h3><p>${state.mode==='search'?'Essayez une référence courte, une collection ou un nom de produit.':'Les pages de présentation et les détails techniques restent dans le PDF fabricant.'}</p>${state.mode==='search'?'':`<a class="rt-source" href="${esc(pdfPage(state.currentPage))}" target="_blank" rel="noopener">Ouvrir la page fabricant →</a>`}</div>`;
    $('more-results').hidden=products.length<=state.limit;
  }
  function scrollResults(){$('catalogue-pages').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}
  function goPage(value,scroll=true){
    state.currentPage=Math.max(1,Math.min(state.data.pageCount,Math.trunc(Number(value)||1)));
    state.mode=state.currentPage===1?'collections':'page';state.query='';state.collection=null;state.limit=24;
    $('product-search').value='';
    const url=new URL(location.href);
    if(state.currentPage>1)url.searchParams.set('page',String(state.currentPage));else url.searchParams.delete('page');
    history.replaceState(null,'',url);
    showResults();if(scroll)scrollResults();
  }
  function openCollection(name){
    const series=state.data.series.find(item=>item.name===name);if(!series)return;
    state.collection=name;state.currentPage=series.page;state.mode='collection';state.query='';state.limit=24;
    $('product-search').value='';showResults();scrollResults();
  }
  function renderSeries(){
    const q=matchText($('series-search').value);
    $('series-grid').innerHTML=state.data.series.filter(item=>matchText(item.name).includes(q)).map(collectionCard).join('')||'<p class="rt-empty">Aucune collection trouvée.</p>';
  }
  function openSeries(){$('series-search').value='';renderSeries();$('series-dialog').showModal()}
  function search(event){
    event.preventDefault();
    const query=$('product-search').value.trim(),key=norm(query);if(!key){goPage(1);return;}
    const exact=state.bases.get(key);
    const exactVariant=exact?null:state.data.products.find(p=>norm(p.orderReference)===key);
    const result=exact?representative(exact):exactVariant;
    if(result?.page)state.currentPage=result.page;
    state.query=query;state.limit=24;state.mode='search';showResults();scrollResults();
    if(result)openProduct(result,exactVariant?.key);
  }
  function draftFor(product){
    const subject='Demande de tarif REITANO · '+product.orderReference;
    const body=['Bonjour Jérôme et Corinne,','','Pouvez-vous me confirmer le tarif et la disponibilité de cette référence REITANO ?','','Collection : '+product.collection,'Article : '+product.name,'Référence : '+product.orderReference,'Finition : '+product.finish,'','Merci.'].join('\n');
    return 'mailto:jerome@leroyfactory.fr,coryne@leroyfactory.fr?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
  }
  function selectVariant(productKey){
    const variants=variantsFor(state.selectedBase),product=variants.find(item=>item.key===productKey)||variants[0];if(!product)return;
    state.selected=product;
    const value=valueFor(product),canOrder=state.pro&&value!==null;
    $('dialog-ref').textContent=product.orderReference;
    $('dialog-price-label').textContent=state.pro?'Prix d’achat net HT':'Prix public TTC';
    $('dialog-price').textContent=value===null?'Sur demande':money(value);
    $('dialog-message').hidden=value!==null;
    $('dialog-message').textContent=state.pro?'Le tarif net HT de cette finition n’est pas confirmé pour ce compte.':'Aucun prix public vérifié pour cette finition.';
    $('dealer-open').hidden=state.pro;
    $('add-to-cart').hidden=!canOrder;
    $('quote-open').hidden=value!==null;
    $('quote-open').href=draftFor(product);
    $('cart-notice').textContent='';
    $('dialog-pdf').href=pdfPage(product.page||state.currentPage);
    const base=norm(product.reference),photos=state.visuals.products,
      exact=photos[product.key]?.image ? photos[product.key] : null,
      photo=exact||photos[base]||null,
      sample=!exact&&state.visuals.finishes?.[product.finishCode]||null;
    const image=$('dialog-photo'),sampleImage=$('dialog-finish-image');
    $('dialog-finish-sample').hidden=!sample;
    if(sample){
      sampleImage.src=sample.image;
      $('dialog-finish-name').textContent=sample.name+' · '+product.finishCode;
    }else{
      sampleImage.removeAttribute('src');
      $('dialog-finish-name').textContent='';
    }
    image.hidden=!photo;$('dialog-photo-empty').hidden=!!photo;$('dialog-photo-caption').hidden=!photo;
    if(!photo){image.removeAttribute('src');return}
    image.src=photo.image;
    image.alt=product.name+' · '+(exact?product.orderReference:product.reference);
    $('dialog-photo-caption').textContent=photo.note||(exact?'Photo officielle dans la finition sélectionnée.':'Photo de la référence. La finition photographiée peut différer.');
  }
  function openProduct(base,selectedKey){
    state.selectedBase=base;const variants=variantsFor(base);if(!variants.length)return;
    $('dialog-name').textContent=base.name;$('dialog-collection').textContent=base.collection;
    $('variant-select').innerHTML=variants.map(product=>`<option value="${esc(product.key)}">${esc(product.finish)} — ${esc(product.orderReference)}</option>`).join('');
    $('variant-select').value=selectedKey||variants[0].key;
    selectVariant($('variant-select').value);$('product-dialog').showModal();
  }
  function addToCart(){
    const product=state.selected;if(!state.pro||valueFor(product)===null)return;
    const cart=readCart(),item=cart.find(entry=>entry.key===product.key);
    if(item)item.quantity+=1;else cart.push({key:product.key,reference:product.reference,orderReference:product.orderReference,name:product.name,collection:product.collection,finish:product.finish,page:product.page,hotspot:product.hotspot,quantity:1});
    localStorage.setItem(CART_KEY,JSON.stringify(cart));cartCount();$('cart-notice').textContent='Référence ajoutée au panier.';
  }
  function openDealer(){
    const product=state.selected,value=valueFor(product);if(!product)return;
    $('dealer-product').textContent=product.name+' · '+product.orderReference+(value===null?'':(' · '+money(value)+' TTC'));
    $('product-dialog').close();$('dealer-dialog').showModal();
  }
  let geoTimer;
  function geoSearch(value){clearTimeout(geoTimer);state.location=null;$('dealer-form').elements.ville.value='';$('dealer-form').elements.codePostal.value='';if(value.trim().length<2){$('location-results').hidden=true;return}geoTimer=setTimeout(async()=>{try{const q=value.trim(),url=/^\d{2,5}$/.test(q)?`https://geo.api.gouv.fr/communes?codePostal=${encodeURIComponent(q)}&fields=nom,codesPostaux&format=json`:`https://geo.api.gouv.fr/communes?nom=${encodeURIComponent(q)}&fields=nom,codesPostaux&boost=population&limit=8`,list=await fetch(url).then(response=>response.ok?response.json():[]),choices=[];list.slice(0,8).forEach(city=>(city.codesPostaux||['']).forEach(postalCode=>choices.push({city:city.nom,postalCode})));$('location-results').innerHTML=choices.slice(0,10).map((item,index)=>`<button type="button" data-i="${index}">${esc(item.city)} — ${esc(item.postalCode)}</button>`).join('');$('location-results').hidden=!choices.length;$('location-results')._choices=choices}catch(_){$('location-results').hidden=true}},280)}
  async function submitDealer(event){event.preventDefault();const form=event.currentTarget,status=$('dealer-status');if(!state.location){status.textContent='Sélectionnez une ville dans la liste proposée.';status.hidden=false;return}const fields=Object.fromEntries(new FormData(form));status.textContent='Envoi en cours…';status.hidden=false;try{await api({action:'dealer',...fields,ville:state.location.city,codePostal:state.location.postalCode,product:state.selected});form.reset();state.location=null;status.textContent='Merci. Votre demande a bien été transmise à Jérôme et Coryne.';setTimeout(()=>$('dealer-dialog').close(),2600)}catch(error){status.textContent=error.message}}
  async function init(){
    try{
      const [data,visuals]=await Promise.all([networkJson(DATA_URL),networkJson(VISUALS_URL).catch(()=>state.visuals)]);
      state.data=data;state.visuals=visuals;buildBases();cartCount();
    }catch(error){
      $('catalogue-grid').innerHTML='<div class="rt-empty"><h3>Catalogue indisponible</h3><p>Le catalogue fabricant reste accessible via le lien PDF.</p></div>';
      $('open-source').href=pdfPage(1);console.warn(error);return;
    }
    const hero=state.visuals.collections.Round;
    if(hero){$('hero-photo').src=hero.image;$('hero-photo').hidden=false;}
    $('page-total').textContent='/ '+state.data.pageCount;$('page-input').max=String(state.data.pageCount);
    const page=new URL(location.href).searchParams.get('page')||location.hash.match(/^#page=(\d+)$/)?.[1];
    if(page)goPage(page);else showResults();
    $('previous-page').onclick=()=>goPage(state.currentPage-1);$('next-page').onclick=()=>goPage(state.currentPage+1);
    $('page-input').onchange=event=>goPage(event.target.value);
    $('page-input').onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();goPage(event.currentTarget.value)}};
    $('catalogue-search').onsubmit=search;
    $('more-results').onclick=()=>{state.limit+=24;showResults()};
    $('series-search').oninput=renderSeries;
    $('series-button').onclick=openSeries;$('collections-button').onclick=openSeries;
    $('series-grid').onclick=event=>{const target=event.target.closest('[data-collection]');if(!target)return;$('series-dialog').close();openCollection(target.dataset.collection)};
    $('catalogue-grid').onclick=event=>{
      const target=event.target.closest('button');
      if(!target)return;
      if(target.dataset.collection)openCollection(target.dataset.collection);
      if(target.dataset.base){
        const list=state.bases.get(target.dataset.base),searched=norm(state.query);
        if(list?.length)openProduct(representative(list),searched?list.find(product=>norm(product.orderReference)===searched)?.key:null);
      }
    };
    $('variant-select').onchange=event=>selectVariant(event.target.value);
    $('add-to-cart').onclick=addToCart;$('dealer-open').onclick=openDealer;
    $('location-input').oninput=event=>geoSearch(event.target.value);
    $('location-results').onclick=event=>{const button=event.target.closest('[data-i]');if(!button)return;const item=$('location-results')._choices[Number(button.dataset.i)];state.location=item;$('location-input').value=`${item.city} — ${item.postalCode}`;$('dealer-form').elements.ville.value=item.city;$('dealer-form').elements.codePostal.value=item.postalCode;$('location-results').hidden=true};
    $('dealer-form').onsubmit=submitDealer;
    document.querySelectorAll('[data-close]').forEach(button=>button.onclick=()=>$(button.dataset.close).close());
    for(const modal of document.querySelectorAll('.rt-dialog'))modal.addEventListener('click',event=>{if(event.target!==modal)return;const bounds=modal.getBoundingClientRect();if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)modal.close()});
    window.addEventListener('lrf-pro-session-changed',refreshAccess);refreshAccess();
  }
  document.readyState==='loading'?document.addEventListener('DOMContentLoaded',init,{once:true}):init();
})();
