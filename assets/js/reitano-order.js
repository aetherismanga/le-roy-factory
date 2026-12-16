
(() => {
  'use strict';
  const API='https://us-central1-le-roy-factory.cloudfunctions.net/reitanoCatalog',CART_KEY='lrfReitanoCartV1';
  const FIREBASE_CONFIG={apiKey:'AIzaSyA3iuK5Ua8kFccURSqLihLshHnhA4rm2is',authDomain:'le-roy-factory.firebaseapp.com',projectId:'le-roy-factory',storageBucket:'le-roy-factory.firebasestorage.app',messagingSenderId:'249878619253',appId:'1:249878619253:web:05f051710b6251dbfa843c'},ADMINS=new Set(['jerome@leroyfactory.fr','coryne@leroyfactory.fr']);
  const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),money=v=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(Number(v));
  const state={prices:{},customer:null,admin:false,visuals:{},epoch:0};
  function session(){try{return window.LRF_PRO_SESSION?.read?.()||null}catch(_){return null}}
  function isAdmin(s){return !!s&&(s.isAdmin||s.admin)&&ADMINS.has(String(s.email||'').toLowerCase())}
  async function token(){const[a,u]=await Promise.all([import('https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js'),import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js')]);const app=a.getApps().length?a.getApp():a.initializeApp(FIREBASE_CONFIG),auth=u.getAuth(app),user=auth.currentUser||await new Promise(resolve=>{const stop=u.onAuthStateChanged(auth,v=>{stop();resolve(v)});setTimeout(()=>{stop();resolve(null)},4000)});if(!user)throw new Error('Session administrateur expirée.');return user.getIdToken(true)}
  async function api(body){const s=session(),headers={'Content-Type':'application/json'};if(!s)throw new Error('Connectez-vous avec votre code LRF pour accéder au panier.');if(isAdmin(s))headers.Authorization=`Bearer ${await token()}`;else body.sessionToken=s.sessionToken;const response=await fetch(API,{method:'POST',headers,body:JSON.stringify(body)}),data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||'Service indisponible.');return data}
  function cart(){try{const value=JSON.parse(localStorage.getItem(CART_KEY)||'[]');return Array.isArray(value)?value:[]}catch(_){return []}}
  function save(value){localStorage.setItem(CART_KEY,JSON.stringify(value));render()}
  function validItems(){return cart().filter(hasPrice)}
  function totals(){const subtotal=validItems().reduce((sum,item)=>sum+state.prices[item.key]*item.quantity,0),vat=subtotal*.2;return{subtotal,vat,total:subtotal+vat}}
  function photoFor(item){
    const base=String(item.reference||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
    const photo=state.visuals[item.key]||state.visuals[base];
    return photo?.image?`<img class="cart-thumb" src="${esc(photo.image)}" alt="" loading="lazy">`:'<span class="cart-thumb rt-cart-empty-photo">Photo non disponible</span>';
  }
  function draftFor(items){
    const body=['Bonjour Jérôme et Corinne,','','Pouvez-vous me confirmer le tarif et la disponibilité des articles REITANO suivants ?',...items.map(item=>item.quantity+' × '+item.orderReference+' · '+item.finish),'','Merci.'].join('\n');
    return 'mailto:jerome@leroyfactory.fr,coryne@leroyfactory.fr?subject='+encodeURIComponent('Demande de devis REITANO')+'&body='+encodeURIComponent(body);
  }
  function hasPrice(item){return Number.isFinite(state.prices[item.key])&&state.prices[item.key]>0}
  function render(){const items=cart(),root=$('cart-lines'),complete=items.length>0&&validItems().length===items.length;$('quote-summary').hidden=!items.length||complete;$('quote-cart').href=draftFor(items);if(!items.length){root.innerHTML='<div class="empty-cart"><h2>Votre panier est vide</h2><p>Ajoutez des produits depuis le catalogue interactif.</p></div>';$('summary').hidden=true;return}$('summary').hidden=!state.customer;root.innerHTML=items.map((item,index)=>`<article class="cart-line">${photoFor(item)}<div><h3>${esc(item.name)}</h3><p>${esc(item.collection)} · ${esc(item.finish)}</p><p>Référence : <strong>${esc(item.orderReference)}</strong></p></div><div><p class="line-price">${!hasPrice(item)?'Tarif net HT sur demande':money(state.prices[item.key]*item.quantity)+' HT'}</p><div class="line-controls"><input aria-label="Quantité ${esc(item.orderReference)}" type="number" min="1" max="999" value="${item.quantity}" data-qty="${index}"><button type="button" data-remove="${index}">Supprimer</button></div></div></article>`).join('');const total=totals();$('subtotal').textContent=complete?money(total.subtotal):'Sur demande';$('vat').textContent=complete?money(total.vat):'—';$('total').textContent=complete?money(total.total):'Sur demande';$('preview-order').disabled=!complete;root.querySelectorAll('[data-qty]').forEach(node=>node.onchange=()=>{const value=cart(),index=Number(node.dataset.qty);value[index].quantity=Math.max(1,Math.min(999,Number(node.value)||1));save(value)});root.querySelectorAll('[data-remove]').forEach(node=>node.onclick=()=>{const value=cart();value.splice(Number(node.dataset.remove),1);save(value)})}
  function preview(){const items=cart(),total=totals();if(!state.customer||!items.length||validItems().length!==items.length)return;$('customer-preview').innerHTML=`<p><strong>${esc(state.customer.societe)}</strong><br>${esc(state.customer.codeClient)}${state.customer.email?` · ${esc(state.customer.email)}`:''}</p>`;$('items-preview').innerHTML=`<table class="preview-table"><thead><tr><th>Article</th><th>Qté</th><th>Total HT</th></tr></thead><tbody>${items.map(item=>`<tr><td>${esc(item.name)}<br><small>${esc(item.orderReference)} · ${esc(item.finish)}</small></td><td>${item.quantity}</td><td>${!hasPrice(item)?'Sur demande':money(state.prices[item.key]*item.quantity)}</td></tr>`).join('')}</tbody></table>`;$('totals-preview').innerHTML=`<p class="preview-total">Sous-total HT : ${money(total.subtotal)}<br>TVA 20 % : ${money(total.vat)}<br>Total TTC : ${money(total.total)}</p>`;$('send-order').disabled=state.admin||validItems().length!==items.length;$('send-status').hidden=!state.admin&&validItems().length===items.length;$('send-status').textContent=state.admin?'Les administrateurs peuvent vérifier les tarifs, mais la commande doit être envoyée depuis le compte LRF du client.':'Une référence sans tarif doit être retirée ou vérifiée avant envoi.';$('preview-dialog').showModal()}
  async function send(){const items=cart();if(!state.customer||state.admin||!items.length||validItems().length!==items.length)return;const status=$('send-status');status.hidden=false;status.textContent='Envoi en cours…';$('send-order').disabled=true;try{await api({action:'order',items:cart(),note:$('note').value});status.textContent='Commande envoyée à Jérôme et Coryne.';localStorage.removeItem(CART_KEY);setTimeout(()=>location.href='reitano-catalogue-interactif.html',2200)}catch(error){status.textContent=error.message;$('send-order').disabled=false}}
  async function refresh(){
    const epoch=++state.epoch;
    state.prices={};state.customer=null;state.admin=false;
    if($('preview-dialog').open)$('preview-dialog').close();
    render();
    try{
      await window.LRF_PRO_SESSION?.restore?.();
      const result=await api({action:'context'});
      if(epoch!==state.epoch)return;
      state.prices=result.priceStatus==='verified'&&result.prices&&typeof result.prices==='object'?result.prices:{};
      state.customer=result.customer;state.admin=!!result.admin;
      $('order-notice').textContent=!Object.keys(state.prices).length
        ?'Pas de tarif net HT confirmé pour ce compte. Vous pouvez préparer une demande de devis.'
        :state.admin?'Mode administrateur. Ouvrez le compte LRF du client pour envoyer sa commande.':`Compte ${state.customer?.codeClient||''} · ${state.customer?.societe||''}`;
      render();
    }catch(error){if(epoch===state.epoch)$('order-notice').innerHTML=`${esc(error.message)} <a href="tarifs-pro.html">Accéder à l’espace PRO</a>`}
  }
  function init(){
    document.querySelectorAll('[data-close]').forEach(button=>button.onclick=()=>$(button.dataset.close).close());
    $('preview-order').onclick=preview;$('send-order').onclick=send;
    window.addEventListener('lrf-pro-session-changed',refresh);refresh();
    fetch('assets/data/reitano-visuals.json?v=20261216-studio1').then(r=>r.ok?r.json():{}).then(data=>{state.visuals=data.products||{};render()}).catch(()=>{});
  }
  document.readyState==='loading'?document.addEventListener('DOMContentLoaded',init,{once:true}):init();
})();
