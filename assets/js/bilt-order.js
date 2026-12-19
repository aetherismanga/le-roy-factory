(() => {
  'use strict';

  const API = 'https://us-central1-le-roy-factory.cloudfunctions.net/biltOrder';
  const SCHEDULE_API = 'https://us-central1-le-roy-factory.cloudfunctions.net/biltScheduleAutoRelease';
  const $ = id => document.getElementById(id);
  const cart = new Map();
  let context = null;
  let catalog = { groups: [], products: [] };
  let activeGroup = 'Tous';
  let query = '';
  let profile = 'net', adminEnabled = false, adminBusy = false, submitting = false, retryOrder = null;
  let visuals = { products:{}, families:{} };
  const draftQuantities = new Map();
  const TALOX_REF = 'BSA203';
  const TALOX_DEFAULT = ['6 mm', '8 mm', '10 mm', '12 mm', 'Tigre'];
  const TALOX_SINGLE = ['3 mm', '4 mm', '5 mm', '6 mm', '8 mm', '10 mm', '12 mm', '15 mm', '18 mm', 'Tigre', 'Lisse'];

  const money = n => Number(n || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  const unitMoney = n => Number(n || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 4 }) + ' €';
  const each = (value, one, many=one+'s') => value+' '+(value===1?one:many);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
  const norm = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const dateFr = iso => { if (!iso) return '—'; const d = new Date(iso); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('fr-FR'); };
  const dateTimeFr = iso => { if (!iso) return '—'; const d = new Date(iso); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('fr-FR', { dateStyle:'short', timeStyle:'short' }); };

  function notice(message, mode = 'ok') {
    const el = $('notice');
    el.className = `notice show ${mode}`;
    el.innerHTML = message;
    el.scrollIntoView({ behavior:'smooth', block:'nearest' });
  }
  function clearNotice() { $('notice').className = 'notice'; $('notice').textContent = ''; }

  async function getSession() {
    let session = window.LRF_PRO_SESSION?.read?.() || null;
    if (!session && window.LRF_PRO_SESSION?.restore) session = await window.LRF_PRO_SESSION.restore();
    return session;
  }

  async function post(url, payload) {
    const session = await getSession();
    if (!session) throw new Error('Accès PRO expiré. Reconnectez-vous depuis la page Accès PRO.');
    if (session.isAdmin && !session.sessionToken) throw new Error('Pour tester une commande BILT, ouvrez une session avec un LRF client autorisé BILT. Le compte administrateur ne passe pas de commande client.');
    const response = await fetch(url, {
      method: 'POST', headers: { 'Content-Type':'application/json' },
      body: JSON.stringify({ ...payload, sessionToken: session.sessionToken })
    });
    let data = {}; try { data = await response.json(); } catch (_) {}
    if (!response.ok || !data?.success) throw new Error(data?.error || `Erreur ${response.status}`);
    return data;
  }

  const api = payload => post(API, payload);
  const scheduleAutoRelease = orderId => post(SCHEDULE_API, { orderId });

  function priceFor(product) {
    if (!product) return { final:null, base:null, inner:null, percent:0, packQty:0, sachet:false, valid:false };
    const kit = product.ref === TALOX_REF;
    const packQty = Number(product.packQty);
    const packUnit = String(product.packUnit || '').trim().toLowerCase();
    const sachet = /^(sacs?|sachets?)$/.test(packUnit);
    const carton = !kit && Number.isInteger(packQty) && packQty>=1 && Number(product.minQty)===1 && !!packUnit;
    const valid = kit || carton;
    const base = Number.isFinite(product.net) && product.net>0 ? product.net : null;
    // The enriched API carries actual line prices per outer and inner package.
    // On older normalized responses only, the original account percentage remains
    // usable with explicit package metadata; a non-normalized response is blocked.
    const percent = kit?0:Number.isFinite(product.discountPercent)?product.discountPercent:Number(context?.discount?.percent||0);
    const discounted = value => valid && Number.isFinite(value) && value>0 ? Number((value*(1-percent/100)).toFixed(4)):null;
    const hasFinal = typeof product.finalUnit!=='undefined';
    const final = valid && hasFinal ? (Number.isFinite(product.finalUnit)&&product.finalUnit>0?product.finalUnit:null) : discounted(base);
    const hasInner = typeof product.finalPackageUnit!=='undefined';
    const inner = carton && sachet && hasInner ? (Number.isFinite(product.finalPackageUnit)&&product.finalPackageUnit>0?product.finalPackageUnit:null)
      : carton && sachet && !hasFinal ? discounted(product.unitNet) : null;
    const indicative = product.packagePriceIndicative === true && inner!==null;
    return { percent, final, base, inner, packQty, sachet, valid, kit, indicative };
  }
  function lineTotal(price,quantity){return price.final===null?null:Number((price.final*quantity).toFixed(2))}
  function productFormat(format){return String(format||'').replace(/\b(uds?|uni)\b/gi,'pièces')}
  function piecesInSachet(product){return /^\s*(\d+)\s*(?:uds?|uni)\b/i.exec(product.format||'')?.[1]||''}
  function photoFor(product){
    const exact=visuals.products?.[product.ref];
    if(exact)return {...exact,exact:!exact.note};
    const kind=product.group==='ACCESSOIRES NIVELLEMENT'?'ACCESSOIRE '+product.ref
      :product.ref==='BSA066'?'CALE CRX':product.ref==='BSA051'?'BIG BOX CALE':product.group;
    return visuals.families?.[kind]||null;
  }
  function photoCard(p){
    const photo=photoFor(p);
    if(!photo?.url)return '<div class="bp-photo bp-photo-empty"><span>Photo non disponible</span></div>';
    return `<figure class="bp-photo"><img src="${esc(photo.url)}" alt="${esc(photo.alt||p.name)}" width="${Number(photo.width)||450}" height="${Number(photo.height)||320}" loading="lazy" decoding="async">${photo.exact?'':`<figcaption>${esc(photo.note||'Visuel de la gamme')}</figcaption>`}</figure>`;
  }

  function renderAccount() {
    const c = context.customer;
    $('client-name').textContent = c.societe;
    $('client-meta').textContent = `${c.codeClient} · Compte professionnel BILT`;
    const d = context.discount || { percent:0 };
    const pill = $('discount-pill');
    if(context.adminPreview){
      pill.className='pill base';pill.textContent='Tarif affiché · '+(d.percent||0)+' %';
      $('discount-expiry').textContent='Sélectionnez un client pour vérifier sa remise.';return;
    }
    if (d.percent) {
      pill.className = 'pill';
      const segment=d.source==='segment_group'?'compte groupe':d.source==='segment_negoce'?'négoce indépendant':'';
      pill.textContent = `✓ ${segment?'Remise '+segment:d.expiresAt?'Avantage exceptionnel LRF':'Remise de votre compte'} — ${d.percent}%`;
      $('discount-expiry').textContent = (!segment&&d.expiresAt?`Valable jusqu’au ${dateFr(d.expiresAt)} · `:'')+'Hors Talox Kit (prix net)';
    } else {
      pill.className = 'pill base';
      pill.textContent = 'Tarif NET BILT';
      $('discount-expiry').textContent = 'Aucune remise automatique';
    }
  }

  function renderTalox() {
    const kit = catalog.products.find(p => p.ref === TALOX_REF);
    const feature = $('talox');
    feature.hidden = !kit;
    if (!kit) return;
    $('bt-login').hidden = true;
    const kitPrice=priceFor(kit).final;
    $('bt-price').textContent = (kitPrice===null?'Tarif sur demande':money(kitPrice)+' net HT / kit')+' · Réf. '+kit.ref;
    $('bt-add').disabled=kitPrice===null;
    $('bt-status').textContent = '';
    $('bt-qty').value = cart.get(TALOX_REF)?.quantity || kit.minQty;
    $('bt-qty').min = kit.minQty;
    $('bt-qty').step = kit.minQty;
    $('bt-add').textContent = cart.has(TALOX_REF) ? 'Mettre à jour le panier' : 'Ajouter au panier';
    $('bt-cart-link').hidden = !cart.has(TALOX_REF);
  }

  function showTaloxMode(mode) {
    $('bt-custom').hidden = mode !== 'custom';
    $('bt-single').hidden = mode !== 'single';
    const canOrder = !!context && catalog.products.some(p => p.ref === TALOX_REF);
    $('bt-buy').hidden = mode !== 'default' || !canOrder;
    $('bt-price').hidden = mode !== 'default' || !canOrder;
    $('bt-login').hidden = mode !== 'default' || canOrder;
    $('bt-status').textContent = '';
  }

  function openTaloxRequest(subject, lines) {
    const body = ['Bonjour Jérôme et Coryne,', '', ...lines, '', 'Société : ' + (context?.customer?.societe || ''), '', 'Merci.'].join('\n');
    location.href = 'mailto:jerome@leroyfactory.fr,coryne@leroyfactory.fr?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    $('bt-status').textContent = 'Le brouillon s’ouvre dans votre messagerie. Aucun e-mail n’a été envoyé automatiquement.';
  }

  function bindTalox() {
    const choiceHtml = TALOX_SINGLE.map(x => '<option>' + esc(x) + '</option>').join('');
    $('bt-blades').innerHTML = TALOX_DEFAULT.map((size, index) => `<label>Peigne ${index + 1}<select data-bt-blade>${choiceHtml}</select></label>`).join('');
    $('bt-blades').querySelectorAll('select').forEach((input, index) => { input.value = TALOX_DEFAULT[index]; });
    $('bt-units').innerHTML = TALOX_SINGLE.map(size => `<label>${esc(size)}<input type="number" min="0" max="999" step="1" inputmode="numeric" value="0" data-bt-unit="${esc(size)}"></label>`).join('');
    $('talox').querySelectorAll('[name="bt-mode"]').forEach(input => input.addEventListener('change', () => { if (input.checked) showTaloxMode(input.value); }));
    $('bt-add').addEventListener('click', () => {
      const quantity = Number($('bt-qty').value);
      if (!addProduct(TALOX_REF, quantity)) return;
      $('bt-status').textContent = quantity + (quantity === 1 ? ' kit dans le panier.' : ' kits dans le panier.');
    });
    $('bt-request-custom').addEventListener('click', () => {
      const input = $('bt-custom-qty');
      const quantity = Number(input.value);
      if (!input.checkValidity() || quantity < 1) { input.reportValidity(); return; }
      const blades = [...$('bt-blades').querySelectorAll('select')].map(select => select.value);
      if (blades.length !== 5 || blades.some(size => !TALOX_SINGLE.includes(size))) {
        $('bt-status').textContent = 'Sélectionnez cinq profils de peignes.'; return;
      }
      openTaloxRequest('Demande de kit personnalisé BILT Talox', ['Merci de me confirmer le prix net HT et la disponibilité du kit BILT Talox personnalisé :', 'Nombre de kits : ' + quantity, 'Cinq peignes par kit : ' + blades.join(', ')]);
    });
    $('bt-request').addEventListener('click', () => {
      const inputs = [...$('bt-units').querySelectorAll('[data-bt-unit]')];
      const invalid = inputs.find(i => i.value !== '' && !i.checkValidity());
      if (invalid) { invalid.reportValidity(); return; }
      const lines = inputs.filter(i => Number(i.value) > 0).map(i => i.dataset.btUnit + ' : ' + Number(i.value));
      if (!lines.length) { $('bt-status').textContent = 'Indiquez une quantité pour au moins un profil.'; return; }
      openTaloxRequest('Demande de tarif BILT Talox — peignes à l’unité', ['Merci de me confirmer le prix unitaire HT et la disponibilité des peignes BILT Talox suivants :', ...lines]);
    });
  }

  function renderGroups() {
    const groups = ['Tous', ...(catalog.groups || [])];
    $('groups').innerHTML = groups.map(g => `<button type="button" class="group ${g === activeGroup ? 'active' : ''}" aria-pressed="${g===activeGroup}" data-group="${esc(g)}">${esc(g)}</button>`).join('');
  }

  function filteredProducts() {
    const terms=norm(query).trim().split(/\s+/).filter(Boolean);
    return (catalog.products || []).filter(p => {
      if (activeGroup !== 'Tous' && p.group !== activeGroup) return false;
      const hay=norm(`${p.ref} ${p.name} ${p.group} ${p.format}`);
      return terms.every(term=>hay.includes(term));
    }).sort((a,b)=>(b.ref===TALOX_REF)-(a.ref===TALOX_REF));
  }
  function selectedQty(p){return draftQuantities.get(p.ref)??cart.get(p.ref)?.quantity??1}
  function priceCard(p, price){
    if (!price.valid||price.final===null)return '<div class="bp-unit-price"><strong>Tarif ou conditionnement sur demande</strong></div>';
    if(price.kit)return `<div class="bp-unit-price"><strong>${money(price.final)} HT / kit</strong><small>Prix net sans remise · 10 kits achetés + 1 offert</small></div>`;
    if(price.sachet){
      const size=piecesInSachet(p);
      return `<div class="bp-unit-price"><strong>${price.inner===null?'Tarif sachet sur demande':unitMoney(price.inner)+' HT / sachet'}</strong><small>${size?esc(size)+' pièces par sachet · ':''}${each(price.packQty,'sachet')} par carton</small><span class="bp-carton-price">${money(price.final)} HT / carton</span>${price.indicative?'<small>Prix par sachet indicatif après arrondi. Le prix du carton fait foi.</small>':''}</div>`;
    }
    return `<div class="bp-unit-price"><strong>${money(price.final)} HT / carton</strong><small>${esc(p.minUnit||'Commande par carton entier')}</small></div>`;
  }
  function renderCatalog() {
    const list = filteredProducts();
    $('catalog-content').className = 'bp-products';
    $('bp-result-count').textContent=each(list.length,'référence');
    $('catalog-content').innerHTML = list.map(p => {
      const price=priceFor(p),quantity=selectedQty(p),isKit=p.ref===TALOX_REF,eligible=price.valid&&price.final!==null;
      const subtotal=eligible&&Number.isInteger(Number(quantity))&&Number(quantity)>=1?lineTotal(price,Number(quantity)):null;
      return `<article class="bp-card" data-ref="${esc(p.ref)}">
        ${photoCard(p)}
        <div class="bp-content">
          <div class="bp-heading"><span class="bp-ref">${esc(p.ref)}</span><small>${esc(p.group)}</small><h3>${esc(p.name)}</h3></div>
          ${priceCard(p,price)}
          ${!isKit && price.valid ? '<small class="bp-pallet">Palettisation sur demande</small>' : ''}
          ${isKit?'<a class="bt-secondary bp-link" href="#talox">Configurer le kit</a>':eligible?`<div class="bp-buy">
            <label>Cartons <input class="qty" data-qty="${esc(p.ref)}" type="number" inputmode="numeric" min="1" max="99999" step="1" aria-label="Nombre de cartons pour ${esc(p.ref)}" value="${esc(quantity)}"></label>
            <div class="bp-buy-total"><strong data-line-estimate>${subtotal===null?'—':money(subtotal)+' HT'}</strong><small data-piece-estimate>${price.sachet&&subtotal!==null?each(price.packQty*Number(quantity),'sachet'):''}</small></div>
            <button type="button" class="add" data-add="${esc(p.ref)}">${cart.has(p.ref)?'Mettre à jour':'Ajouter au panier'}</button>
          </div>`:'<p class="bp-unavailable">Ce produit ne peut pas être ajouté sans un conditionnement et un prix confirmés.</p>'}
        </div></article>`;
    }).join('');
    if (!list.length) $('catalog-content').innerHTML = '<div class="empty" style="padding:35px">Aucun produit BILT avec cette recherche.</div>';
  }

  function renderCart() {
    const lines = [...cart.values()];
    $('cart-count').textContent = String(lines.length);
    $('bp-cart-number').textContent = String(lines.length);
    $('bp-cart-jump').hidden = !lines.length;
    if (!lines.length) {
      $('cart-lines').className = 'empty'; $('cart-lines').textContent = 'Ajoutez des produits depuis le catalogue.';
      $('cart-summary').innerHTML = ''; $('order-form').hidden = true; $('review-order').hidden=true; return;
    }
    $('cart-lines').className = '';
    $('cart-lines').innerHTML = lines.map(line => {
      const p=catalog.products.find(x=>x.ref===line.ref);
      if(!p)return '';
      const price=priceFor(p), total=lineTotal(price,line.quantity), freeQuantity=p.ref===TALOX_REF?Math.floor(line.quantity/10):0;
      const packs=price.kit?each(line.quantity,'kit'):each(line.quantity,'carton');
      const detail=price.sachet?each(price.packQty*line.quantity,'sachet')+(price.inner===null?'':' · '+unitMoney(price.inner)+' HT / sachet'+(price.indicative?' (indicatif)':'')):'';
      return `<div class="cartline"><div><strong>${esc(p.ref)} · ${esc(p.name)}</strong>
        <small>${packs}${price.final===null?'':' · '+money(price.final)+' HT / '+(price.kit?'kit':'carton')}</small>
        ${detail?`<small>${detail}</small>`:''}
        <small><strong>${total===null?'Tarif sur demande':money(total)+' HT'}</strong></small>
        ${freeQuantity?`<small><strong>+ ${each(freeQuantity,'kit')} offert${freeQuantity===1?'':'s'} à 0 € HT</strong> · Total à livrer : ${line.quantity+freeQuantity} kits</small>`:''}
        </div><button class="remove" data-remove="${esc(p.ref)}" type="button" aria-label="Retirer ${esc(p.ref)}">×</button></div>`;
    }).join('');
    const complete=lines.every(line=>priceFor(catalog.products.find(p=>p.ref===line.ref)).final!==null);
    const totalNet=lines.reduce((sum,line)=>sum+(priceFor(catalog.products.find(p=>p.ref===line.ref)).base||0)*line.quantity,0);
    const totalFinal=lines.reduce((sum,line)=>sum+(lineTotal(priceFor(catalog.products.find(p=>p.ref===line.ref)),line.quantity)||0),0);
    const percent=Number(context.discount?.percent||0);
    $('cart-summary').innerHTML=complete?`<div class="sum"><div class="sumrow"><span>Base NET BILT</span><strong>${money(totalNet)}</strong></div>${totalNet-totalFinal>0.005?`<div class="sumrow discountrow"><span>${context.adminPreview?'Tarif affiché':'Remise du compte'} ${percent}% sur articles éligibles</span><strong>−${money(totalNet-totalFinal)}</strong></div>`:''}<div class="sumrow total"><span>Total NET HT</span><strong>${money(totalFinal)}</strong></div></div>`:'<p>Total à confirmer : tarif manquant pour au moins une référence.</p>';
    $('review-order').hidden = !complete || Boolean(context.pendingFirstOrder) || Boolean(context.mailBlocked && !adminEnabled);
    $('order-form').hidden = !complete || Boolean(context.pendingFirstOrder || context.adminPreview || context.mailBlocked);
  }

  function fillCustomerForm() {
    const c = context.customer;
    $('contact').innerHTML = (c.contacts || []).map(x => `<option value="${esc(x.id)}">${esc(x.name)}${x.fonction ? ` — ${esc(x.fonction)}` : ''}</option>`).join('');
    $('email').innerHTML = (c.emails || []).map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join('');
    $('phone').innerHTML = '<option value="">Aucun</option>' + (c.phones || []).map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join('');
    const syncContact = () => {
      const selected = (c.contacts || []).find(x => x.id === $('contact').value);
      if (selected?.email && c.emails.includes(selected.email)) $('email').value = selected.email;
      if (selected?.telephone && c.phones.includes(selected.telephone)) $('phone').value = selected.telephone;
    };
    $('contact').onchange = syncContact; syncContact();
  }

  function renderPending() {
    const p = context.pendingFirstOrder;
    const box = $('pending-box');
    if (!p) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="pendingbox"><strong>⌛ Première commande en attente de validation LRF</strong><br>Commande ${esc(p.id)} · ${money(p.totalFinal??p.totalNet)} HT.<br>Échéance : ${dateTimeFr(p.approvalDeadline)}. Sans réponse, elle partira automatiquement à BILT au tarif applicable à votre compte.</div>`;
  }

  function statusClass(status) {
    if (status === 'sent') return 'sent'; if (status === 'pending_approval' || status === 'processing') return 'pending'; if (status === 'send_error') return 'error'; return '';
  }
  function renderHistory() {
    const isAdmin=Boolean(context?.adminOrder||context?.adminControls);
    $('bp-history-admin').hidden=!isAdmin;
    if(!isAdmin) { clearAdminHistory(); renderRows(context?.history||[],false); return; }
    loadAdminHistory();
  }

  function renderRows(rows,isAdmin) {
    if (!rows.length) { $('history-content').innerHTML = `<div class="empty">${isAdmin?'Aucune commande à afficher ici.':'Aucune commande BILT pour ce LRF.'}</div>`; return; }
    const columns = [...(isAdmin?['Client','Saisi par']:[]),'Commande','Date','Statut','Remise LRF','Total NET HT','Envoi'];
    const cell = (label,content) => `<td role="cell"><span class="history-label" aria-hidden="true">${label}</span><div class="history-value">${content}</div></td>`;
    $('history-content').innerHTML = `<table class="historytable" role="table"><thead role="rowgroup"><tr role="row">${columns.map(label=>`<th scope="col" role="columnheader">${label}</th>`).join('')}</tr></thead><tbody role="rowgroup">${rows.map(r => {
      const delivery=r.deliveryAddressLabel||(r.deliveryAddress?addressText(r.deliveryAddress):'');
      return `<tr role="row">${isAdmin?cell('Client',`<strong>${esc(r.company||'—')}</strong><br><small>${esc(r.codeClient||'')}</small>`)+cell('Saisi par',esc(ORIGIN_LABEL[r.origin]||ORIGIN_LABEL.unknown)):''}
        ${cell('Commande',`<strong>${r.itemCount} réf.</strong><details class="history-order-details"><summary>Voir la référence et les détails</summary><div class="history-id">${esc(r.id)}</div>${delivery?`<div><small>${esc(delivery)}</small></div>`:''}${r.note?`<div><small>${esc(r.note)}</small></div>`:''}</details>`)}
        ${cell('Date',dateTimeFr(r.createdAt))}
        ${cell('Statut',`<span class="status ${statusClass(r.status)}">${esc(r.statusLabel || r.status)}</span>`)}
        ${cell('Remise LRF',r.discountPercent?`<strong style="color:#167344">${r.discountPercent}%</strong>`:'—')}
        ${cell('Total NET HT',`<strong>${money(r.totalFinal ?? r.totalNet)}</strong>${r.discountPercent?`<br><small>Base ${money(r.totalNet)}</small>`:''}`)}
        ${cell('Envoi',r.sentAt?dateTimeFr(r.sentAt):(r.autoReleased?'Auto 72h':'—'))}</tr>`;
    }).join('')}</tbody></table>`;
  }

  const ORIGIN_LABEL={jerome:'Jérôme',corinne:'Corinne',client:'Client',unknown:'Non renseigné'};
  let historyVersion=0, historyCursor=null, adminHistoryRows=[];
  function clearAdminHistory(){
    ++historyVersion; historyCursor=null; adminHistoryRows=[];
    $('bp-history-admin').hidden=true;$('bp-history-more').hidden=true;$('history-content').replaceChildren();
    $('bp-history-origin').value='all';
  }
  async function loadAdminHistory(more=false){
    if(!(context?.adminOrder||context?.adminControls))return;
    if(more&&!historyCursor)return;
    const generation=++historyVersion,filter=$('bp-history-origin').value, cursor=more?historyCursor:null;
    const message=$('bp-history-message'),button=$('bp-history-more');
    button.hidden=true;delete button.dataset.retry;
    if(!more){adminHistoryRows=[];historyCursor=null;$('history-content').replaceChildren();}
    message.textContent='Chargement des commandes BILT…';
    try{
      const data=await api({action:'admin-history',origin:filter,cursor});
      if(generation!==historyVersion||!(context?.adminOrder||context?.adminControls))return;
      adminHistoryRows=[...adminHistoryRows,...(Array.isArray(data.rows)?data.rows:[])];
      historyCursor=data.nextCursor||null;
      message.textContent=historyCursor?'D’autres commandes peuvent être disponibles.':'';
      renderRows(adminHistoryRows,true);
      button.hidden=!historyCursor;
    } catch(e) {
      if(generation!==historyVersion)return;
      const scoped=context?.adminOrder && context.history?.length;
      message.textContent=scoped
        ? 'Historique global indisponible. Voici les commandes du client sélectionné, sans filtre.'
        : 'Historique administrateur indisponible. Réessayez.';
      if(!more){
        if(scoped)renderRows(context.history,false);
        else $('history-content').replaceChildren();
      }
      button.hidden=false;
      button.textContent='Réessayer';
      button.dataset.retry='true';
    }
    if(!button.dataset.retry)button.textContent='Charger la suite';
  }


  function addProduct(ref, chosenQuantity) {
    const p = catalog.products.find(x => x.ref === ref); if (!p) return false;
    const price=priceFor(p);
    if(!context||!price.valid||price.final===null){notice('Le prix ou le conditionnement n’est pas confirmé pour cette référence.','warn');return false;}
    const input=document.querySelector(`[data-qty="${CSS.escape(ref)}"]`);
    const quantity=chosenQuantity??Number(input?.value);
    if (!Number.isInteger(quantity)||quantity<1||quantity>99999) {
      input?.reportValidity();
      $('bp-cart-status').textContent=`Indiquez un nombre entier de ${price.kit?'kits':'cartons'} pour ${ref}.`;
      return false;
    }
    clearNotice();cart.set(ref,{ref,quantity});draftQuantities.delete(ref);
    if(input){const button=input.closest('[data-ref]')?.querySelector('[data-add]');if(button)button.textContent='Mettre à jour';}
    renderCart();renderTalox();
    $('bp-cart-status').textContent=each(quantity,price.kit?'kit':'carton')+' au panier pour '+ref+'.';
    return true;
  }

  async function ensureAutoRelease(orderId, silent = false) {
    if (!orderId) return false;
    try { await scheduleAutoRelease(orderId); return true; }
    catch (error) {
      console.error('Programmation BILT 72h', error);
      if (!silent) notice(`<strong>Commande enregistrée, mais la programmation automatique à 3 jours doit être relancée.</strong><br>${esc(error.message || error)}. Le lien de validation reçu par LE ROY FACTORY reste utilisable.`, 'error');
      return false;
    }
  }


  function addressText(value) {
    return value ? [value.street,value.complement,[value.postalCode,value.city].filter(Boolean).join(' '),value.country].filter(Boolean).join(', ') : '';
  }
  function toggleAddress() {
    const supported=[1,2].includes(context?.checkoutVersion);
    $('bp-override-address').disabled=!supported;
    const active=supported && $('bp-override-address').checked;
    $('bp-address').disabled=!active; $('bp-address').hidden=!active;
  }
  function resetAddress() {
    $('bp-override-address').checked=false;
    for(const input of $('bp-address').querySelectorAll('[data-address]')) input.value=context?.customer?.deliveryAddress?.[input.dataset.address]||'';
    toggleAddress();
  }

  function mailAddress(value){
    const s=String(value||'').trim();
    return /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(s)?s:'';
  }
  function verifiedMail(){
    const m=context?.supplierMailV2||context?.shippingEmail||{};
    const seen=new Set(), cc=[];
    for(const entry of (Array.isArray(m.cc)?m.cc:[])){
      const email=mailAddress(entry);
      if(email&&!seen.has(email.toLowerCase())){seen.add(email.toLowerCase());cc.push(email);}
    }
    if(!seen.has('jerome@leroyfactory.fr'))cc.unshift('jerome@leroyfactory.fr');
    return {to:mailAddress(m.to),from:m.from||'',cc};
  }
  function extraCc(){
    const raw=$('bp-cc').disabled?'':$('bp-cc').value.trim();
    const email=mailAddress(raw);
    if(raw&&!email){$('bp-checkout-feedback').textContent='Saisissez une adresse e-mail de copie valide.';return null;}
    return email;
  }
  function updateMailDetails(){
    const mail=verifiedMail(), extra=mailAddress($('bp-cc').disabled?'':$('bp-cc').value);
    const cc=[...new Map([...mail.cc,...(extra?[extra]:[])].map(e=>[e.toLowerCase(),e])).values()].filter(e=>e.toLowerCase()!==mail.to.toLowerCase());
    $('bp-shipping-email').innerHTML=[['Destinataire BILT',mail.to],['Boîte du client à sélectionner',$('email').value],['En copie',cc.join(', ')]].filter(x=>x[1]).map(([label,value])=>'<dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd>').join('');
  }
  function openMailDraft(){
    if(submitting || !context || context.adminPreview || context.mailBlocked || !$('bp-checkout').open || !cart.size || !$('order-form').reportValidity())return;
    const mail=verifiedMail(), extra=extraCc(), selected=mailAddress($('email').value);
    if(!mail.to || !selected || extra===null) return;
    const override=$('bp-override-address').checked && [1,2].includes(context.checkoutVersion)
      ? Object.fromEntries([...$('bp-address').querySelectorAll('[data-address]')].map(i=>[i.dataset.address,i.value.trim()])) : null;
    if(override && ['street','postalCode','city','country'].some(k=>!override[k])) { $('bp-checkout-feedback').textContent='Complétez l’adresse de livraison.';return; }
    const items=[...cart.values()].map(({ref,quantity})=>{const product=catalog.products.find(x=>x.ref===ref);return {ref,quantity,product,total:lineTotal(priceFor(product),quantity)}});
    if(items.some(x=>x.total===null || !x.product))return;
    const cc=[...new Map(['jerome@leroyfactory.fr',...(extra?[extra]:[])].map(e=>[e.toLowerCase(),e])).values()].filter(e=>e.toLowerCase()!==mail.to.toLowerCase());
    const customer=context.customer;
    const lines=['Bonjour,','','Voici ma demande de commande BILT.','Client : '+customer.societe+' ('+customer.codeClient+')','',
      ...items.map(x=>x.quantity+' × '+x.product.name+' ('+x.ref+') : '+money(x.total)+' HT'),
      '', 'Total net HT indicatif : '+money(items.reduce((sum,x)=>sum+x.total,0)),
      'Livraison : '+(override?addressText(override):customer.deliveryAddressLabel||addressText(customer.deliveryAddress)||customer.adresse||'à préciser'),
      ...($('note').value.trim()?['Commentaire : '+$('note').value.trim()]:[]),'','Merci de confirmer les conditions et la réception.'];
    const subject='Demande de commande BILT · '+customer.codeClient;
    const url='mailto:'+encodeURIComponent(mail.to)+'?cc='+encodeURIComponent(cc.join(','))+'&subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(lines.join('\r\n'));
    if(url.length>6000){
      const draft=['À : '+mail.to,'Cc : '+cc.join(', '),'Objet : '+subject,'',...lines].join('\n');
      const area=document.createElement('textarea');area.value=draft;area.readOnly=true;area.setAttribute('aria-label','Brouillon à copier');area.rows=10;
      $('bp-draft-copy').replaceChildren(area);area.focus();area.select();
      $('bp-checkout-feedback').textContent='Le brouillon est trop long pour ouvrir votre messagerie automatiquement. Copiez le texte ci-dessous et choisissez votre compte client dans le champ De.';
      return;
    }
    $('bp-checkout-feedback').textContent='Vérifiez que le champ De utilise '+selected+'. Aucun e-mail n’a été envoyé depuis le site.';
    location.href=url;
  }

  function openReview(e) {
    e?.preventDefault();
    if(!context || !cart.size || submitting)return;
    if(context.adminPreview){
      $('bp-admin-status').textContent='Sélectionnez un client BILT pour passer commande. Les produits et quantités seront conservés.';
      $('bp-client-query').focus(); return;
    }
    if($('order-form').hidden){ $('bilt-cart').scrollIntoView(); return; }
    $('bp-review-client').textContent=context.customer.societe+' · '+context.customer.codeClient;
    const items=[...cart.values()].map(({ref,quantity})=>{const product=catalog.products.find(x=>x.ref===ref);return {ref,quantity,product,total:lineTotal(priceFor(product),quantity)}});
    $('bp-review-items').innerHTML=items.map(x=>'<li>'+esc(x.quantity)+' × '+esc(x.product.name)+' ('+esc(x.ref)+') · '+money(x.total)+' HT</li>').join('');
    $('bp-review-total').textContent='Total NET HT : '+money(items.reduce((sum,x)=>sum+x.total,0));
    $('bp-draft-copy').replaceChildren();
    $('bp-cc-wrap').hidden=!verifiedMail().to;
    $('bp-cc').disabled=!verifiedMail().to;
    if($('bp-agency-option'))$('bp-agency-option').open=false;
    updateMailDetails();
    const canDraft=!!verifiedMail().to && !!$('email').value;
    $('bp-mail-draft').hidden=!canDraft; $('bp-mail-draft-help').hidden=!canDraft;
    $('bp-default-address').textContent='Adresse du compte : '+(context.customer.deliveryAddressLabel||addressText(context.customer.deliveryAddress)||context.customer.adresse||'non renseignée');
    toggleAddress();
    $('bp-checkout-feedback').textContent='Vérifiez les coordonnées, puis ouvrez le mail dans la boîte du client.'+([1,2].includes(context.checkoutVersion)?'':' La modification de l’adresse sera disponible après la mise à jour du service.');
    if(!$('bp-checkout').open)$('bp-checkout').showModal();
  }

  async function submitOrder(e) {
    e?.preventDefault();
    if (submitting || adminBusy || !cart.size || context.adminPreview || context.mailBlocked || context.pendingFirstOrder || [...cart.values()].some(line=>priceFor(catalog.products.find(p=>p.ref===line.ref)).final===null)) return;
    if (!$('bp-checkout').open || !$('order-form').reportValidity()) return;
    const deliveryAddress=[1,2].includes(context.checkoutVersion) && $('bp-override-address').checked?Object.fromEntries([...$('bp-address').querySelectorAll('[data-address]')].map(i=>[i.dataset.address,i.value.trim()])):null;
    if(deliveryAddress && ['street','postalCode','city','country'].some(k=>!deliveryAddress[k])) { $('bp-checkout-feedback').textContent='Complétez l’adresse de livraison.'; return; }
    const additionalCc=extraCc(); if(additionalCc===null)return;
    if(additionalCc && context.supportsAdditionalCc!==true){$('bp-checkout-feedback').textContent='Pour ajouter cette copie, ouvrez le mail dans votre messagerie.';return;}
    const payload={...(additionalCc?{additionalCc}:{}),deliveryAddress,action:'submit',items:[...cart.values()],contactId:$('contact').value,email:$('email').value,telephone:$('phone').value,note:$('note').value};
    const expectedTotalCents=payload.items.reduce((sum,line)=>sum+Math.round(lineTotal(priceFor(catalog.products.find(p=>p.ref===line.ref)),line.quantity)*100),0);
    if([1,2].includes(context.checkoutVersion))Object.assign(payload,{checkoutVersion:context.supportsAdditionalCc===true?2:1,...(context.supportsAdditionalCc===true?{mailMode:'agency-smtp'}:{}),expectedClientId:context.customer.clientId,expectedTotalCents,expectedFirstOrder:context.firstOrder===true});
    if(!window.confirm('Ce mail partira de '+(verifiedMail().from||'la boîte de l’agence')+', pas de la boîte du client. Confirmer pour '+context.customer.societe+' ('+context.customer.codeClient+') : '+money(expectedTotalCents/100)+' HT ? '+(context.firstOrder?'Première commande : validation LRF avant envoi.':'La commande sera envoyée à BILT depuis la messagerie de l’agence.')))return;
    if (context.adminOrder) {
      Object.assign(payload,{action:'admin-submit',codeClient:context.customer.codeClient,expectedClientId:context.customer.clientId,expectedTotalCents,expectedFirstOrder:context.firstOrder===true,confirmOrder:true});
    }
    const key=JSON.stringify(payload);
    if(retryOrder?.key!==key)retryOrder={key,id:crypto.randomUUID()};
    payload.requestId=retryOrder.id;
    submitting=true; $('bp-admin-controls').disabled=true;
    const btn = $('submit-order'); btn.disabled = true; const old = btn.textContent; btn.textContent = 'ENVOI EN COURS…'; clearNotice();
    try {
      const result = await api(payload);
      if (result.orderSummary?.id) { context.history=[result.orderSummary,...(context.history||[]).filter(x=>x.id!==result.orderSummary.id)]; renderHistory(); }
      cart.clear(); retryOrder=null; $('bp-checkout').close(); $('note').value=''; $('bp-cc').value=''; resetAddress(); renderCart(); renderCatalog(); renderTalox();
      if (result.pendingApproval) {
        const scheduled = context.adminOrder || await ensureAutoRelease(result.orderId, true);
        if (scheduled) notice(`<strong>Commande enregistrée.</strong> Comme il s’agit de votre première commande BILT, elle est en validation LE ROY FACTORY. Sans réponse, elle partira automatiquement sous 3 jours au tarif applicable à ce compte.`, 'warn');
        else notice(`<strong>Commande enregistrée et en attente de validation LRF.</strong> La programmation automatique à 3 jours n’a pas pu être confirmée immédiatement ; elle sera retentée à la prochaine ouverture de cette page.`, 'error');
      } else if (result.sent) notice(`<strong>Commande BILT envoyée.</strong> Total NET HT : ${money(result.totalFinal)}${result.discountPercent ? ` avec la remise de votre compte de ${result.discountPercent}% sur les articles éligibles (hors Talox Kit).` : '.'}`, 'ok');
      else notice('<strong>Commande BILT enregistrée.</strong> Consultez son statut dans l’historique.', 'ok');
      try { await loadContext(context.adminOrder?{action:'admin-client',codeClient:context.customer.codeClient}:undefined,false,result.orderSummary); } catch { if(!result.orderSummary?.id)$('history-content').textContent='Commande enregistrée. Rechargez la page pour actualiser l’historique.'; }
    } catch (error) { $('bp-checkout-feedback').textContent=error.message||String(error); }
    finally { submitting=false; $('bp-admin-controls').disabled=false; btn.disabled = false; btn.textContent = old; }
  }

  function bind() {
    bindTalox();
    bindAdmin();
    $('groups').addEventListener('click', e => { const b=e.target.closest('[data-group]'); if (!b) return; activeGroup=b.dataset.group; renderGroups(); renderCatalog(); });
    $('search').addEventListener('input', e => { query=e.target.value; renderCatalog(); });
    $('catalog-content').addEventListener('input', e => {
      const input=e.target.closest('[data-qty]');if(!input)return;
      const ref=input.dataset.qty, p=catalog.products.find(item=>item.ref===ref), price=priceFor(p), quantity=Number(input.value), card=input.closest('[data-ref]');
      draftQuantities.set(ref,input.value);
      const valid=Number.isInteger(quantity)&&quantity>=1&&quantity<=99999, subtotal=valid?lineTotal(price,quantity):null;
      card.querySelector('[data-line-estimate]').textContent=subtotal===null?'—':money(subtotal)+' HT';
      card.querySelector('[data-piece-estimate]').textContent=valid&&price.sachet?each(quantity*price.packQty,'sachet'):'';
    });
    $('catalog-content').addEventListener('click', e => { const b=e.target.closest('[data-add]'); if (b) addProduct(b.dataset.add); });
    $('cart-lines').addEventListener('click', e => { const b=e.target.closest('[data-remove]'); if (!b) return; cart.delete(b.dataset.remove); renderCatalog(); renderCart(); renderTalox(); });
    $('order-form').addEventListener('submit',submitOrder);
    $('submit-order').addEventListener('click',submitOrder);
    $('bp-mail-draft').addEventListener('click',openMailDraft);
    $('order-form').addEventListener('change',updateMailDetails);
    $('bp-cc').addEventListener('input',updateMailDetails);
    $('review-order').addEventListener('click',openReview);
    $('bp-cart-jump').addEventListener('click',openReview);
    $('bp-close-review').addEventListener('click',()=>{if(!submitting)$('bp-checkout').close();});
    $('bp-checkout').addEventListener('cancel',e=>{if(submitting)e.preventDefault();});
    $('bp-override-address').addEventListener('change',toggleAddress);
  }

  async function loadContext(request={action:'context'}, reset=false, recent=null) {
    const data = await api(request);
    if(request.action==='admin-client' && !data.adminOrder) throw new Error('Ce compte BILT ne peut pas être sélectionné.');
    if(reset){ retryOrder=null; $('note').value=''; $('bp-cc').value=''; $('bp-cart-status').textContent=''; }
    const changed=context?.customer?.clientId!==data.customer?.clientId;
    if(recent?.id && !(data.history||[]).some(x=>x.id===recent.id)) data.history=[recent,...(data.history||[])];
    context=data; if(reset||changed)resetAddress(); catalog=data.catalog || {groups:[],products:[]};
    adminEnabled=adminEnabled || data.adminControls===true;
    $('bp-admin').hidden=!adminEnabled;
    $('bp-profile-wrap').hidden=!!data.adminOrder;
    $('bp-simulate').hidden=!data.adminOrder;
    $('bp-profile').value=profile;
    $('bp-admin-status').textContent=data.adminOrder?'Commande pour '+data.customer.societe+' · '+data.customer.codeClient : adminEnabled?'Tarif affiché à titre indicatif. Sélectionnez un client pour commander à son tarif.':'';
    if (data.pendingFirstOrder?.id && !data.adminOrder) await ensureAutoRelease(data.pendingFirstOrder.id, true);
    renderAccount(); renderGroups(); renderCatalog(); renderTalox(); fillCustomerForm(); renderPending(); renderCart(); renderHistory();
  }

  function bindAdmin(){
    const status=$('bp-admin-status'), list=$('bp-client-results');
    async function select(request,nextProfile=profile){
      if(!adminEnabled || adminBusy || submitting)return;
      if(cart.size && request.action==='admin-client' && !window.confirm('Le panier sera recalculé au tarif du client sélectionné, sans modifier les quantités. Continuer ?'))return;
      adminBusy=true; $('bp-admin-controls').disabled=true;
      const prior=profile;
      try{ profile=nextProfile; await loadContext(request,true); list.replaceChildren(); }
      catch(e){ profile=prior; $('bp-profile').value=prior; status.textContent=e.message; }
      finally{ adminBusy=false; $('bp-admin-controls').disabled=false; }
    }
    $('bp-profile').addEventListener('change',e=>select({action:'context',profile:e.target.value},e.target.value));
    $('bp-simulate').addEventListener('click',()=>select({action:'context',profile}));
    $('bp-client-search').addEventListener('submit',async e=>{
      e.preventDefault();
      if(!adminEnabled || adminBusy || submitting)return;
      list.replaceChildren(); adminBusy=true; $('bp-admin-controls').disabled=true;
      status.textContent='Recherche en cours…';
      try{
        const data=await api({action:'admin-lookup',query:$('bp-client-query').value.trim()});
        status.textContent=data.clients?.length?'Sélectionnez le bon dossier client.':'Aucun compte actif autorisé BILT trouvé.';
        for(const row of data.clients||[]){
          const button=document.createElement('button'); button.type='button'; button.className='bt-secondary';
          button.textContent=[row.company,row.city,row.code].filter(Boolean).join(' · ');
          button.addEventListener('click',()=>select({action:'admin-client',codeClient:row.code}));
          list.append(button);
        }
      }catch(e){status.textContent=e.message;}
      finally{adminBusy=false;$('bp-admin-controls').disabled=false;}
    });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    bind();
    if(new URLSearchParams(location.search).get('vue')==='commandes')$('bp-history-title').textContent='Commandes clients · BILT';
    window.addEventListener('lrf-pro-session-changed',event=>{
      if(!event.detail?.isAdmin && (context?.adminOrder||context?.adminControls)){
        context=null;adminEnabled=false;$('bp-admin').hidden=true;clearAdminHistory();
      }else if(event.detail?.isAdmin && !context){
        void loadContext().catch(()=>{});
      }
    });
    window.addEventListener('storage',()=>{
      if((context?.adminOrder||context?.adminControls)&& !window.LRF_PRO_SESSION?.read?.()?.isAdmin){
        context=null;adminEnabled=false;$('bp-admin').hidden=true;clearAdminHistory();
      }
    });
    $('bp-history-origin').addEventListener('change',()=>loadAdminHistory());
    $('bp-history-more').addEventListener('click',e=>loadAdminHistory(e.currentTarget.dataset.retry!=='true'||Boolean(historyCursor)));
    fetch('assets/data/bilt-product-visuals.json?v=20261216-bilt2').then(r=>r.ok?r.json():null).then(data=>{
      if(!data)return;visuals=data;if(context)renderCatalog();
    }).catch(()=>{});
    try { await loadContext(); if (['#historique','#talox'].includes(location.hash)) setTimeout(() => $(location.hash.slice(1)).scrollIntoView({behavior:'smooth'}), 200); }
    catch (error) {
      $('catalog-content').className=''; $('catalog-content').innerHTML=`<div class="empty" style="padding:40px"><strong>Accès BILT indisponible</strong><br><br>${esc(error.message || error)}<br><br><a href="tarifs-pro.html#bilt">Se connecter à l’Accès PRO BILT</a></div>`;
      $('history-content').innerHTML='';
      $('talox').hidden=false;
      showTaloxMode('default');
      notice(esc(error.message || error),'error');
      if(location.hash==='#talox') $('talox').scrollIntoView();
    }
  });
})();
