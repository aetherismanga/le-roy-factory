import {logisticsFor,kg} from './propamsa-order-model.mjs?v=2';
const ENDPOINT='https://gettariffpdf-5m3lsyu7bq-uc.a.run.app';
const VISUALS=new URL('../data/propamsa-tarifs-visuels.json?v=2',import.meta.url);
const photoSafe=v=>/^assets\/img\/propamsa\/[a-z0-9-]+\.webp$/.test(v||'');
const LOGISTICS=new URL('../data/propamsa-logistique.json?v=2',import.meta.url);
const GROUPS=Object.freeze({colle:'Colles',joint:'Joints',epoxy:'Joints époxy',facade:'Façade',ciment:'Ciment'});
const ro=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'});
export const euro=cents=>ro.format(cents/100);
const esc=v=>String(v??'').replace(/[<>"'&]/g,x=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[x]));
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
const session=()=>window.LRF_PRO_SESSION?.read?.()||window.LRF_PRO_CONTEXT||null;
const allowed=s=>s?.sessionToken&&(s.partenaires||[]).some(p=>['propamsa','molins','molins-propamsa','propamsa-molins','molins construction solutions'].includes(norm(p)));
export const canRequestNet=()=>{const s=session();return s?.isAdmin===true||s?.admin===true||!!allowed(s);};
async function agentAuth(){
  const [a,b]=await Promise.all([import('https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js'),import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js')]);
  const app=a.getApps().find(x=>x.options.projectId==='le-roy-factory');
  if(!app)return '';
  const auth=b.getAuth(app);await auth.authStateReady();
  return await auth.currentUser?.getIdToken(true)||'';
}
export async function fetchPropamsaNet({agent=false,signal}={}){
  const before=session(),headers={'Content-Type':'application/json'},body={tariffId:'propamsa-net-2026'};
  if(agent){const token=await agentAuth();if(token)headers.Authorization='Bearer '+token;else throw Error('Reconnectez-vous à l’espace Agent.');}
  else {if(!allowed(before))throw Error('Connectez-vous avec un compte Pro autorisé pour Propamsa.');body.sessionToken=before.sessionToken;}
  const r=await fetch(ENDPOINT,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store',signal});
  if(!r.ok)throw Error(r.status===401?'Votre session a expiré. Reconnectez-vous.':r.status===403?'Propamsa n’est pas autorisé pour ce compte.':'Les tarifs nets sont indisponibles pour le moment.');
  if(!agent&&session()?.sessionToken!==before.sessionToken)throw Error('La session a changé.');
  const result=await r.json();if(!result.success||!Array.isArray(result.rows))throw Error('Tarif net indisponible.');
  const known=new Set([...Object.keys(GROUPS),'primaires','nattes','ragreages']);
  return {...result,rows:result.rows.filter(x=>Array.isArray(x)&&/^[A-Z][0-9]{4,8}$/.test(x[0])&&x[1]&&known.has(x[2])&&Number.isSafeInteger(x[3])&&x[3]>0&&x[4])};
}
function table(container,result,visuals,logistics){
  let group='colle', limit=24, direction='asc';
  container.innerHTML=`<p>Prix net par conditionnement. Références à indiquer à la commande.</p><div class="prop-net-tabs" role="group" aria-label="Familles de tarifs">${Object.entries(GROUPS).map(([id,name])=>`<button type="button" aria-pressed="${id===group}" data-net-group="${id}">${name}</button>`).join('')}</div><label class="prop-net-search">Référence ou produit<input type="search" placeholder="Ex. P0020 ou VAT" autocomplete="off"></label><label class="prop-net-search">Trier les prix<select data-net-sort><option value="asc">Prix croissant</option><option value="desc">Prix décroissant</option></select></label><p data-net-summary role="status"></p><div data-net-rows class="prop-net-rows"></div><button hidden type="button" data-net-more>Afficher plus</button>`;
  const q=container.querySelector('input'),out=container.querySelector('[data-net-rows]'),more=container.querySelector('[data-net-more]');
  function paint(){
    const tokens=norm(q.value).split(/\s+/).filter(Boolean);
    const rows=result.rows.filter(x=>x[2]===group&&tokens.every(t=>norm(x[0]+' '+x[1]).includes(t))).sort((a,b)=>direction==='desc'?b[3]-a[3]:a[3]-b[3]);
    container.querySelector('[data-net-summary]').textContent=rows.length+' référence'+(rows.length===1?'':'s');
    more.hidden=rows.length<=limit;
    out.innerHTML=rows.length?rows.slice(0,limit).map(([ref,name,,cents,pack])=>{const v=visuals[ref]||{},li=logistics?.skus?.[ref]||{};const order=logisticsFor({fam:{colle:'colles',joint:'joints-ciment',epoxy:'joints-epoxy',ciment:'ciments'}[group]},li,[ref,name,group,cents,pack]);const pal=order.palette?.salesUnits?`<small>Palette : ${order.palette.salesUnits} ${esc(order.palette.unitLabel||'unités')}${order.palette.netKg?' · '+esc(kg(order.palette.netKg))+' net':''}</small>`:'';return `<article${photoSafe(v.photo)?' class="prop-net-has-photo"':''}>${photoSafe(v.photo)?`<img src="${esc(v.photo)}" width="72" height="72" loading="lazy" decoding="async" alt="Visuel fabricant · ${esc(name)}">`:''}<div><strong>${esc(name)}</strong>${v.grade?` <span class="prop-net-class" data-grade="${esc(v.grade)}" title="${esc(v.gradeFull)}">${esc(v.grade)}</span>`:''}<small>${esc(ref)} · ${esc(pack)}</small>${pal}${photoSafe(v.photo)?(v.groupPhoto?'<small>Visuel de gamme</small>':''):'<small>Visuel non disponible</small>'}</div><b>${euro(cents)}<small>prix net</small></b></article>`;}).join(''):'<p>Aucune référence dans cette rubrique.</p>';
  }
  container.querySelectorAll('[data-net-group]').forEach(x=>x.onclick=()=>{group=x.dataset.netGroup;limit=24;container.querySelectorAll('[data-net-group]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.netGroup===group)));paint();});
  q.oninput=()=>{limit=24;paint();};container.querySelector('[data-net-sort]').onchange=e=>{direction=e.target.value;limit=24;paint();};more.onclick=()=>{limit+=24;paint();};paint();
}
let current;
document.addEventListener('click',async e=>{
  const action=e.target.closest?.('[data-open-propamsa-net]');
  const card=action?.closest('.card-premium');if(!action||!card)return;
  const agent=!!card.querySelector('.pro-access-badge.admin');
  if(!agent&&!card.querySelector('.pro-access-badge.allowed'))return;
  e.preventDefault();
  if(current?.open)return;
  const dlg=document.createElement('dialog');current=dlg;dlg.className='prop-net-dialog';dlg.setAttribute('aria-labelledby','prop-net-heading');
  dlg.innerHTML='<header><h2 id="prop-net-heading">Molins / Propamsa · Prix nets</h2><form method="dialog"><button autofocus>Fermer</button></form></header><div data-prop-net-body><p role="status">Chargement des prix nets…</p></div>';
  document.body.append(dlg);const ctl=new AbortController();
  const close=()=>{if(dlg.open)dlg.close();};
  window.addEventListener('lrf-pro-session-changed',close);
  dlg.addEventListener('close',()=>{ctl.abort();window.removeEventListener('lrf-pro-session-changed',close);dlg.remove();if(current===dlg)current=null;},{once:true});
  dlg.showModal();
  const c=dlg.querySelector('[data-prop-net-body]');
  try{const get=u=>fetch(u,{cache:'no-cache',signal:ctl.signal}).then(r=>r.ok?r.json():{}).catch(()=>({}));const [data,visuals,logistics]=await Promise.all([fetchPropamsaNet({agent,signal:ctl.signal}),get(VISUALS),get(LOGISTICS)]);if(dlg.open)table(c,data,visuals,logistics);}
  catch(err){if(dlg.open)c.textContent=err.message;}
});
