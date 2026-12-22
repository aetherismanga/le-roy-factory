import {checkCatalogue,searchCatalogue,restoreBasket,LIMIT} from './propamsa-catalogue-model.mjs?v=4';
import {canRequestNet,fetchPropamsaNet} from './propamsa-net-pro.mjs?v=20261217-colles2027';
import {lineFor,logisticsFor,modeFor,plural,recipients,kg,euro,exportText,isCount} from './propamsa-order-model.mjs?v=2';
import {isJoint,jointColor,colorChoices,colorSwatch} from './propamsa-joint-colors.mjs?v=1';
import {glueUse,glueUseLabels} from './propamsa-glue-use.mjs?v=1';
const STORE='lrf-propamsa-selection-order-v2';
const DATA=new URL('../data/propamsa-catalogue-2026.json?v=5',import.meta.url);
const META=new URL('../data/propamsa-logistique.json?v=3',import.meta.url);
const titles={'colles':'Colles','joints-ciment':'Joints','joints-epoxy':'Joints époxy','primaires':'Primaires','nattes':'Nattes et armatures','ragreages':'Ragréages','ciments':'Ciments'};
const esc=s=>String(s??'').replace(/[<>"'&]/g,x=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[x]));
const USE=new URL('../data/propamsa-usage-2026.json?v=2',import.meta.url);
const sctx=()=>window.LRF_PRO_SESSION?.read?.()||window.LRF_PRO_CONTEXT||null;
const loadJSON=u=>fetch(u,{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('Indisponible');return r.json();});
let pub;
const load=()=>pub??=Promise.all([loadJSON(DATA).then(checkCatalogue),loadJSON(META).catch(()=>({})),loadJSON(USE).catch(()=>({}))]).catch(e=>{pub=null;throw e;});
const rapidFR=x=>x.ref==='P1180'||x.ref==='P1183';
const titleGrade=x=>x.ref==='P0104'?'<b class="prop-grade" data-grade="C2">C2 · suffixes à confirmer</b>':x.grade?`<b class="prop-grade" data-grade="${esc(x.grade)}" title="${esc(x.gradeFull||x.grade)}">${esc(x.gradeFull||x.grade)}${rapidFR(x)?' · ES':''}</b>`:x.fallback?`<small class="prop-full-grade">${esc(x.fallback)}</small>`:'';
// Les URL documentaires sont exclusivement celles vérifiées dans les métadonnées fabricant.
function officialUrl(value, kind) {
 try {
  const u=new URL(value);
  if(u.protocol!=='https:'||u.username||u.password||u.port)return '';
  if(kind==='tech'&&u.hostname==='d7rh5s3nxmpy4.cloudfront.net'&&u.pathname.startsWith('/CMP5489/files/')&&u.pathname.toLowerCase().endsWith('.pdf'))return u.href;
  if(kind==='tech'&&((u.hostname==='print.saleslayer.com'&&u.pathname.startsWith('/WkxIU3VFYS81eTg9/'))||(u.hostname==='slyr.s3.eu-west-1.amazonaws.com'&&u.pathname.startsWith('/PDF/CMP5489/PDF/')&&u.pathname.toLowerCase().endsWith('.pdf'))))return u.href;
  if(kind==='product'&&u.hostname==='www.molins.es'&&u.pathname.startsWith('/construction-solutions/'))return u.href;
 }catch{}
 return '';
}
const archivedFrench={
 P1573:'0252_FT-PAM_ECOGEL_PORCEL_FR.pdf',P1579:'0252_FT-PAM_ECOGEL_PORCEL_FR.pdf',
 P1574:'0253_FT-PAM_ECOGEL_FLEX_FR.pdf',P1576:'0253_FT-PAM_ECOGEL_FLEX_FR.pdf',
 P1575:'0254_FT-PAM_ECOGEL_SUPERFLEX_FR.pdf'
};
function classificationNote(x){
 if(rapidFR(x))return '<small class="prop-full-grade">Classe C2FTES1 sur fiche ES 07/2024 ; ancienne fiche FR C2FTS1. Classe France à confirmer.</small>';
 if(x.ref==='P0104')return '<small class="prop-full-grade">Famille C2 du tarif 2027 ; suffixes de la référence à confirmer.</small>';
 return '';
}
function documents(x, meta) {
 const tech=officialUrl(meta.directTech,'tech')||officialUrl(meta.tech,'tech');
 const page=officialUrl(meta.productPage,'product')||officialUrl(x.link,'product');
 const lang=meta.techLanguage==='es'?' (ES)':meta.techLanguage==='en'?' (EN)':'';
 const a=(href,label)=>`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
 const archive=archivedFrench[x.ref]?officialUrl('https://d7rh5s3nxmpy4.cloudfront.net/CMP5489/files/'+archivedFrench[x.ref],'tech'):'';
 const latestRapid=rapidFR(x)?officialUrl('https://d7rh5s3nxmpy4.cloudfront.net/CMP5489/files/2/0231_FT-VAT_FLEX_RAPID.pdf','tech'):'';
 const oldRapid=rapidFR(x)?officialUrl('https://d7rh5s3nxmpy4.cloudfront.net/CMP5489/files/1/0231_FT-VAT_FLEX_RAPID_FR.pdf','tech'):'';
 const links=[archive?a(archive,'Fiche technique usine · PDF FR (version archivée)'):'',latestRapid?a(latestRapid,'Fiche technique usine · PDF ES (07/2024)'):'',tech?a(tech,rapidFR(x)?'Fiche FR usine · version en ligne (classe à vérifier)':archive?'Fiche FR usine · version en ligne':'Fiche technique usine · PDF'+lang):'',oldRapid?a(oldRapid,'Ancienne fiche FR · C2FTS1'):'',page?a(page,'Page officielle du produit'):'',x.sheet?a(x.sheet,'Catalogue fabricant · PDF'):''].filter(Boolean);
 if(!links.length&&!['colles','facade-enduits','facade-accessoires','facade-ite'].includes(x.fam))return '';
 return `<section class="prop-links" aria-label="Documentation fabricant">${links.join('')}${!tech&&['colles','facade-enduits','facade-accessoires','facade-ite'].includes(x.fam)?'<small>Fiche technique de cette référence à confirmer.</small>':''}</section>`;
}
const certificateUrl=value=>{try{const u=new URL(value);return u.protocol==='https:'&&u.hostname==='www.cstb.fr'&&!u.username&&!u.password&&!u.port&&/^\/pdf\/(colles-a-carrelage|enduit-de-sol)\/certificats\/.+\.pdf$/i.test(u.pathname)?u.href:'';}catch{return '';}};
const certBadge=(x,meta)=>{const c=meta?.certification;return c&&certificateUrl(c.url)?`<small class="prop-glue-chip prop-qb-badge" title="Certificat QB vérifié au registre CSTB">QB CSTB · ${esc(c.grade)}</small>`:'';};
function certDetails(x,meta){
 const c=meta?.certification;
 if(c&&certificateUrl(c.url))return `<section class="prop-application" aria-label="Certification"><h4>Certification QB · CSTB</h4><p><strong>${esc(c.id)} · ${esc(c.grade)}</strong></p><p>${esc(c.scope)}</p><a href="${esc(certificateUrl(c.url))}" target="_blank" rel="noopener noreferrer">Certificat officiel CSTB · PDF</a>${x.fam==='colles'?'<small>La classe EN 12004 du fabricant et la classe QB sont distinctes ; le glissement T n’entre pas dans le périmètre QB11.</small>':''}</section>`;
 if(x.ref==='P1574')return '<p class="prop-full-grade">Certification QB connue pour ECOGEL FLEX gris uniquement. Variante blanche non couverte par le certificat retrouvé.</p>';
 if(x.fam==='colles')return '<p class="prop-full-grade">Certificat QB de cette référence non retrouvé dans le registre CSTB. La classe fabricant reste indépendante.</p>';
 return '';
}
const pic=(x,detail=false)=>`<img src="${esc(x.photo)}" alt="Visuel fabricant : ${esc(x.title)}" width="${detail?440:225}" height="${detail?290:160}" loading="${detail?'eager':'lazy'}" decoding="async">`;
const clickDownload=(url,name)=>{const a=document.createElement('a');a.href=url;a.download=name;a.rel='noopener';document.body.append(a);a.click();a.remove();};
const makeup={colles:'Format maximal de carreau','joints-ciment':'Largeur de joint','joints-epoxy':'Largeur de joint',ragreages:'Épaisseur de pose'};
const unconfirmed='À confirmer pour cette référence';
function application(x, rows) {
 const values=Array.isArray(rows)?rows:[];
 const use=glueUse(x,values);
 const zone=use==='inside'?glueUseLabels.inside:values[0]||unconfirmed;
 const bullets=[['Usage',zone],['Supports',values[1]||unconfirmed]];
 if(makeup[x.fam])bullets.push([makeup[x.fam],values[2]||unconfirmed]);
 return `<section class="prop-application" aria-labelledby="prop-application-title"><h4 id="prop-application-title">À savoir avant la pose</h4><dl>${bullets.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></section>`;
}
export async function renderPropamsa(host){
 if(host.dataset.propMounted)return;host.dataset.propMounted='loading';host.classList.add('propamsa-panel','prop-order-v4');host.innerHTML='<p role="status">Chargement des produits Propamsa…</p>';
 let pack,meta,usage;try{[pack,meta,usage]=await load();}catch{host.dataset.propMounted='';host.innerHTML='<p>Le catalogue ne se charge pas. <a href="propamsa-catalogue-interactif.html">Ouvrir en pleine page</a>.</p>';return;}
 if(!host.isConnected)return;host.dataset.propMounted='true';
 const byRef=new Map(pack.items.map(x=>[x.ref,x])), data=ref=>meta?.skus?.[ref]||{};
 let basket={};try{basket=restoreBasket(pack.items,JSON.parse(localStorage.getItem(STORE)||'{}'));}catch{}
 let prices=new Map(),unpricedGlue=new Set(),seq=0,controller,limit=LIMIT,openRef='',priceState='inconnu',color='',paletteOpen=false;
 host.innerHTML=`
 <div class="prop-top"><h2>Choisir mes produits</h2><a href="propamsa-certificats.html" class="prop-glue-chip">Certificats CSTB / QB et documents PDF</a></div>
 <div class="prop-toolbar prop-order-toolbar"><label>Rechercher un produit<input type="search" data-prop-q placeholder="Nom, référence, classe, couleur…" autocomplete="off"></label>
 <label>Gamme<select data-prop-f><option value="">Toutes les gammes</option></select></label>
 <label data-prop-glue-wrap hidden>Usage de la colle<select data-prop-glue><option value="">Tous les usages</option><option value="inside">Intérieur</option><option value="both">Intérieur et extérieur</option></select></label>
 <label data-prop-sort-wrap hidden>Trier<select data-prop-sort><option value="asc">Prix croissant</option><option value="desc">Prix décroissant</option><option value="default">Par gamme</option></select></label>
 <button type="button" class="prop-primary" data-prop-cart aria-expanded="false">Panier <span data-prop-count>0</span></button></div>
 <section class="prop-nuancier" data-prop-nuancier hidden aria-label="Nuancier des joints"></section>
 <p data-prop-price-info class="prop-price-info"><a href="tarifs-pro.html#propamsa">Se connecter pour voir les prix nets</a></p>
 <section class="prop-basket" hidden><h3>Ma demande de commande</h3><div data-prop-lines></div><p data-prop-total></p><label>Note facultative<input data-prop-note maxlength="600" placeholder="Référence chantier, informations utiles…"></label>
 <div class="prop-links"><button type="button" data-prop-print>Imprimer</button><button type="button" data-prop-export>Enregistrer</button><button type="button" data-prop-email>Préparer l’e-mail</button></div><p data-prop-cart-status role="status"></p></section>
 <p data-prop-status role="status" aria-live="polite"></p><div data-prop-grid class="prop-grid"></div><button type="button" data-prop-more class="prop-more">Afficher plus</button>
 <p class="prop-short-links"><a href="catalogues.html#propamsa">Voir le catalogue général PDF</a> · <a href="propamsa-certificats.html">Documents CSTB / QB à télécharger</a></p>
 <dialog class="prop-detail" aria-labelledby="prop-detail-title"><form method="dialog"><button class="prop-close" aria-label="Fermer la fiche" autofocus>Fermer ×</button></form><div data-prop-detail></div></dialog>`;
 const $=s=>host.querySelector(s), sel=$('[data-prop-f]'),q=$('[data-prop-q]'),list=$('[data-prop-grid]'),sort=$('[data-prop-sort]'),basketNode=$('.prop-basket'),cart=$('[data-prop-cart]'),detail=$('.prop-detail'),more=$('[data-prop-more]'),glue=$('[data-prop-glue]'),glueWrap=$('[data-prop-glue-wrap]');
 sel.append(...Object.keys(pack.families).map(k=>new Option(titles[k]||pack.families[k],k)));
 function spec(x){return {...logisticsFor(x,data(x.ref),prices.get(x.ref)),ref:x.ref};}
 function lines(){return Object.entries(basket).map(([ref,n])=>lineFor(byRef.get(ref),n,data(ref),prices.get(ref)));}
 function summary(specs,compact=false){
  const {price,palette,orderNetKg,mode,unitsPerOrder}=specs;
  const unitLine=price?`<strong class="prop-price">${euro(price.unitCents)} ${price.perPack>1?'env. / '+esc(price.unit):'net / '+esc(price.unit)}</strong>${price.perPack>1?`<small>${euro(price.cents)} net le carton · ${price.perPack} unités</small>`:''}`:unpricedGlue.has(specs.ref)?'<small>Tarif 2027 sur demande</small>':'';
  const packLine=`<small>Commande : ${esc(mode)}${unitsPerOrder&&mode!=='rouleau'&&mode!=='conditionnement'?' de '+unitsPerOrder+' '+esc(mode==='palette'&&palette?.unitLabel||'unité(s)'):''}${orderNetKg?' · '+esc(kg(orderNetKg))+' net':compact?'':' · Poids à confirmer'}</small>`;
  return `<div class="prop-conditions">${unitLine}${specs.unitKg&&!compact?`<small>Poids net unitaire : ${esc(kg(specs.unitKg))}</small>`:''}${packLine}${mode==='palette'&&!Number.isInteger(palette?.salesUnits)?'<small>Nombre d’unités par palette à confirmer.</small>':''}</div>`;
 }
 function rows(){return searchCatalogue(pack.items,q.value,sel.value==='facade-accessoires'?'':sel.value).filter(x=>(sel.value!=='facade-accessoires'||x.fam==='facade-accessoires'||x.ref==='C0513')).filter(x=>(!color||jointColor(x)===color)&&(!glue.value||glueUse(x,usage[x.ref])===glue.value)).sort((a,b)=>{
   if(prices.size&&sort.value!=='default'){
    const av=spec(a).price?.unitCents,bv=spec(b).price?.unitCents;
    if(av==null||bv==null)return av==null?(bv==null?0:1):-1;
    return sort.value==='desc'?bv-av:av-bv;
   }
   return Number(!!b.photo)-Number(!!a.photo);
 });}
 const nuancier=$('[data-prop-nuancier]');
 function updateSwatches(focus){
  const options=colorChoices(pack.items,sel.value);
  nuancier.hidden=!options.length;
  if(!options.length){nuancier.replaceChildren();return;}
  const display=paletteOpen?options:options.slice(0,8);
  if(!paletteOpen&&color&&!display.some(o=>o.name===color)){
    const selected=options.find(o=>o.name===color);if(selected)display.push(selected);
  }
  nuancier.innerHTML=`<div class="prop-nuancier-head"><div><h3>Choisir une couleur</h3><p>${color?`Teinte : <strong>${esc(color)}</strong>`:`${options.length} teintes dans cette gamme`}</p></div><button type="button" class="prop-color-clear" data-prop-color="" aria-pressed="${!color}">Toutes les couleurs</button></div>
  <div class="prop-color-grid">${display.map(({name,count,hex})=>`<button type="button" class="prop-color" data-prop-color="${esc(name)}" aria-pressed="${name===color}" aria-label="${esc(name)} : ${count} référence${count===1?'':'s'}"><span class="prop-chip${hex?'':' is-unknown'}"${hex?` style="--prop-chip:${hex}"`:''} aria-hidden="true"></span><span class="prop-color-name">${esc(name)}</span><small aria-hidden="true">${count}</small></button>`).join('')}</div>
  <div class="prop-nuancier-foot"><small>Teintes indicatives à l’écran.${display.some(o=>!o.hex)?' Pastille hachurée : échantillon non confirmé.':''}</small>${options.length>8?`<button type="button" data-prop-palette aria-expanded="${paletteOpen}">${paletteOpen?'Réduire le nuancier':`Voir les ${options.length} teintes`}</button>`:''}</div>`;
  if(focus==='toggle')nuancier.querySelector('[data-prop-palette]')?.focus({preventScroll:true});
  if(focus==='color')[...nuancier.querySelectorAll('[data-prop-color]')].find(x=>x.dataset.propColor===color)?.focus({preventScroll:true});
 }
 function glueBadge(x){const k=glueUse(x,usage[x.ref]);return k&&x.fallback!==glueUseLabels[k]?`<small class="prop-glue-chip">${glueUseLabels[k]}</small>`:'';}
 function detailColor(x){
  const name=jointColor(x), hex=colorSwatch(name);
  return name?`<p class="prop-detail-color"><span class="prop-chip${hex?'':' is-unknown'}"${hex?` style="--prop-chip:${hex}"`:''} aria-hidden="true"></span><span>Couleur : <strong>${esc(name)}</strong></span></p>`:'';
 }
 function render(reset){
  if(reset)limit=LIMIT;
  const matches=rows();
  list.innerHTML=matches.slice(0,limit).map(x=>`<article class="prop-card${x.photo?'':' prop-card-no-photo'}">${x.photo?`<button type="button" class="prop-media" data-prop-open="${esc(x.ref)}" aria-label="Voir la fiche ${esc(x.ref)}">${pic(x)}</button>`:''}<div class="prop-card-copy"><small>${esc(x.ref)} · ${esc(titles[x.fam]||pack.families[x.fam])}</small><h3>${esc(x.title)}</h3>${titleGrade(x)}${glueBadge(x)}${certBadge(x,data(x.ref))}${summary(spec(x),true)}<div class="prop-actions"><button type="button" data-prop-open="${esc(x.ref)}" aria-label="Ouvrir la fiche ${esc(x.ref)}">Voir la fiche</button></div></div></article>`).join('');
  const n=String(q.value||'').trim().toLowerCase();
  const drain=(sel.value==='nattes'&&!n)||(/drain|natte/.test(n)&&(!sel.value||sel.value==='nattes'));
  if(drain)list.insertAdjacentHTML('beforeend','<article class="prop-card prop-card-no-photo"><div class="prop-card-copy"><small>Documentation fabricant</small><h3>DRAIN TEC PLUS</h3><p>Natte drainante avec géotextile, pour protection et drainage des parties enterrées. Référence et prix France sur demande.</p><div class="prop-actions"><details><summary>Voir les informations de pose</summary><p>Drainage et protection des parties enterrées. Natte avec géotextile. Pas de prix ni de référence France confirmés.</p></details></div></div></article>');
  $('[data-prop-status]').textContent=matches.length?`${matches.length} référence${matches.length===1?'':'s'}`:drain?'Natte sur demande.':color?'Aucun produit ne correspond à la recherche pour cette couleur.':'Aucun produit trouvé dans cette gamme.';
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
  const row=spec(x);
  const photo=x.photo?`<figure class="prop-detail-photo">${pic(x,true)}<figcaption>${esc(x.photoNote||'Photo fabricant, conditionnement ou coloris selon référence.')}</figcaption></figure>`:'';
  $('[data-prop-detail]').innerHTML=`<div class="prop-detail-grid prop-product-info"><div class="prop-detail-intro"><p class="prop-eyebrow">${esc(titles[x.fam]||pack.families[x.fam])} · Réf. ${esc(x.ref)}</p><h3 id="prop-detail-title">${esc(x.title)}</h3>${titleGrade(x)}${certBadge(x,data(x.ref))}${detailColor(x)}${classificationNote(x)|| (x.gradeFull?`<small class="prop-full-grade">Classe fabricant : ${esc(x.gradeFull)}</small>`:'')}</div>${application(x,usage[x.ref])}${photo}<div class="prop-detail-order">${x.photo?'':'<p class="prop-unconfirmed-photo">Visuel fabricant non confirmé pour cette référence.</p>'}${x.descript?`<p>${esc(x.descript)}</p>`:''}${documents(x,data(x.ref))}${certDetails(x,data(x.ref))}${summary(row)}
  <div class="prop-actions"><label>Quantité en ${esc(plural(row.mode,2))}<input type="number" min="1" max="9999" step="1" value="${isCount(Number(old))?Number(old):1}" data-prop-detail-qty aria-label="Quantité à ajouter"></label><button type="button" class="prop-primary" data-prop-add="${esc(x.ref)}">Ajouter au panier</button></div><p data-prop-detail-status role="status"></p></div></div>`;
  openRef=x.ref;if(!detail.open){detail.showModal();detail.scrollTop=0;}
 }
 async function refreshPrices(){
  const mine=++seq;controller?.abort();prices.clear();unpricedGlue.clear();$('[data-prop-sort-wrap]').hidden=true;
  const agent=sctx()?.isAdmin===true||sctx()?.admin===true;
  if(!canRequestNet()&&!agent){priceState='refus';$('[data-prop-price-info]').innerHTML='<a href="tarifs-pro.html#propamsa">Se connecter pour voir les prix nets</a>';render(false);syncBasket();if(detail.open&&openRef)openSpec(byRef.get(openRef),true);return;}
  if(priceState!=='charge')$('[data-prop-price-info]').textContent='Chargement des prix nets…';
  controller=new AbortController();
  try{const a=await fetchPropamsaNet({agent,signal:controller.signal});if(seq!==mine||!host.isConnected)return;
   prices=new Map(a.rows.map(x=>[x[0],x]));unpricedGlue=new Set(Array.isArray(a.unpricedGlue)?a.unpricedGlue:[]);priceState='charge';$('[data-prop-sort-wrap]').hidden=false;
   $('[data-prop-price-info]').textContent=a.glueEffectiveDate==='2027-02-01'?'Colles : tarif applicable depuis le 1er février 2027 · prix net selon conditionnement.':'Prix nets à l’unité · commande selon conditionnement.';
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
 sel.onchange=()=>{color='';paletteOpen=false;glue.value='';glueWrap.hidden=sel.value!=='colles';updateSwatches();render(true);};q.oninput=sort.onchange=glue.onchange=()=>render(true);more.onclick=()=>{limit+=LIMIT;render(false)};
 cart.onclick=()=>{basketNode.hidden=!basketNode.hidden;cart.setAttribute('aria-expanded',String(!basketNode.hidden));};
 $('[data-prop-print]').onclick=print;$('[data-prop-export]').onclick=downloadText;$('[data-prop-email]').onclick=email;
 basketNode.addEventListener('change',e=>{const a=e.target.closest('[data-prop-qty]');if(!a)return;const n=Number(a.value);if(isCount(n))basket[a.dataset.propQty]=n;syncBasket();});
 detail.addEventListener('close',()=>{openRef='';});
 host.addEventListener('click',e=>{
  const c=e.target.closest('[data-prop-color]');
  if(c){color=c.dataset.propColor;updateSwatches('color');render(true);return;}
  if(e.target.closest('[data-prop-palette]')){paletteOpen=!paletteOpen;updateSwatches('toggle');return;}
  const o=e.target.closest('[data-prop-open]');if(o&&byRef.has(o.dataset.propOpen)){openSpec(byRef.get(o.dataset.propOpen));return;}
  const a=e.target.closest('[data-prop-add]');if(a){const ref=a.dataset.propAdd,n=Number($('[data-prop-detail-qty]').value);if(!isCount(n)){$('[data-prop-detail-qty]').reportValidity();return;}basket[ref]=Math.min(9999,(basket[ref]||0)+n);syncBasket();$('[data-prop-detail-status]').textContent='Ajouté au panier.';return;}
  const b=e.target.closest('[data-prop-remove]');if(b){delete basket[b.dataset.propRemove];syncBasket();return;}

 });
 window.addEventListener('lrf-pro-session-changed',function handler(){if(host.isConnected)refreshPrices();else{controller?.abort();window.removeEventListener('lrf-pro-session-changed',handler);}});
 updateSwatches();render(true);syncBasket();refreshPrices();
}
const page=document.querySelector('[data-propamsa-page]');if(page)renderPropamsa(page);
