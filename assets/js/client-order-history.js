(() => {
  'use strict';
  const API='https://us-central1-le-roy-factory.cloudfunctions.net/clientOrderHistory';
  const partners={bilt:'BILT',elios:'Elios',randal:'Randal',aquahome:'Aquahome',reitano:'Reitano',saxso:'Saxso'};
  const statuses={pending:'En attente',sent_supplier:'Envoyée au fournisseur',sent_agency:'Envoyée à l’agence',processing:'En cours de traitement',failed:'Échec ou erreur d’envoi'};
  const byId=id=>document.getElementById('orders-'+id);
  const formatDate=new Intl.DateTimeFormat('fr-FR',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Paris'});
  const formatMoney=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'});
  const inputDate=new Intl.DateTimeFormat('fr-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Europe/Paris'});
  const dateValue=date=>['year','month','day'].map(key=>inputDate.formatToParts(date).find(p=>p.type===key).value).join('-');
  const config={apiKey:'AIzaSyA3iuK5Ua8kFccURSqLihLshHnhA4rm2is',authDomain:'le-roy-factory.firebaseapp.com',projectId:'le-roy-factory',appId:'1:249878619253:web:05f051710b6251dbfa843c'};
  let agent=null,selected='',lookupRevision=0;
  const readToken=()=>{const s=window.LRF_PRO_SESSION?.read?.();return agent?'agent:'+agent.uid:!s?.isAdmin&&typeof s?.sessionToken==='string'?s.sessionToken:'';};
  async function credentials(){
    const current=agent;
    return current?{adminToken:await current.getIdToken()}:{sessionToken:readToken()};
  }
  async function watchAgent(){
    try{
      const [apps,auths,{verifiedAgentProfile}]=await Promise.all([
        import('https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js'),
        import('./agent-identity.mjs')
      ]);
      const auth=auths.getAuth(apps.getApps().length?apps.getApp():apps.initializeApp(config));
      auths.onAuthStateChanged(auth,async user=>{
        agent=null;selected='';lookupRevision++;
        byId('clients').hidden=true;byId('client-options').replaceChildren();byId('client-status').textContent='';
        syncSession();
        if(await verifiedAgentProfile(user)&&auth.currentUser===user){
          agent=user;syncSession();
        }
      });
    }catch{}
  }
  const text=(tag,content)=>{const node=document.createElement(tag);node.textContent=content;return node;};
  let boundToken='', controller=null, revision=0, deniedToken='', restoring=false;
  function clear(){
    revision++; controller?.abort();controller=null;
    byId('results').replaceChildren();byId('totals').replaceChildren();byId('totals').hidden=true; byId('warning').hidden=true; byId('warning').textContent='';
  }
  function authRequired(message){
    clear();boundToken=''; byId('filters').hidden=true;byId('clients').hidden=true;byId('login').hidden=false;
    byId('status').textContent=message;
  }
  function render(rows){
    const cards=[];
    for(const row of rows){
      const card=document.createElement('article');card.className='order-card';
      const date=new Date(row.date);
      card.append(text('h2',(partners[row.partner]||'Fournisseur')+(row.items?.length?' · '+row.items.length+' référence(s)':'')));
      if(row.reference){const ref=document.createElement('details');ref.append(text('summary','Référence de commande'),text('p',row.reference));card.append(ref);}
      card.append(text('p',statuses[row.status]||'Statut non précisé'));
      if(row.date && !Number.isNaN(date.getTime()))card.append(text('p',formatDate.format(date)));
      if(typeof row.totalHT==='number' && Number.isFinite(row.totalHT))card.append(text('p','Total HT : '+formatMoney.format(row.totalHT)));
      if(Array.isArray(row.items)&&row.items.length){
        const details=document.createElement('details'), list=document.createElement('ul');
        details.append(text('summary','Voir les articles ('+row.items.length+')'));
        for(const x of row.items)list.append(text('li',[x.reference,x.name,typeof x.quantity==='number'?[x.quantity,x.unit].filter(Boolean).join(' '):''].filter(Boolean).join(' · ')));
        details.append(list);card.append(details);
      }
      cards.push(card);
    }
    byId('results').replaceChildren(...cards);
  }
  const formatMonth=new Intl.DateTimeFormat('fr-FR',{month:'long',year:'numeric',timeZone:'UTC'});
  const amountText=row=>(typeof row.totalHT==='number'?formatMoney.format(row.totalHT)+' HT':'Montant non disponible')+' · '+row.sent+' commande(s)'+(row.priced<row.sent?' ('+row.priced+' chiffrée(s))':'');
  function renderTotals(values,partial,monthly){
    const target=byId('totals'),list=document.createElement('ul');
    target.append(text('h2','Commandes transmises par fournisseur'));
    for(const row of values||[]){
      list.append(text('li',(partners[row.partner]||'Fournisseur')+' : '+amountText(row)));
    }
    target.append(values?.length?list:text('p','Aucune commande transmise au fournisseur sur cette période.'));
    target.append(text('p',partial?'Montants incomplets. Ils ne représentent pas le chiffre d’affaires facturé.':'Montants enregistrés, hors commandes en attente et sans confirmation de facturation.'));
    if(monthly?.length){
      const trend=document.createElement('details'),items=document.createElement('ul');
      trend.append(text('summary','Évolution mensuelle'));
      for(const row of monthly){
        const date=new Date(row.month+'-01T00:00:00Z');
        if(!Number.isNaN(date.getTime()))items.append(text('li',formatMonth.format(date)+' · '+(partners[row.partner]||'Fournisseur')+' : '+amountText(row)));
      }
      trend.append(items);target.append(trend);
    }
    target.hidden=false;
  }
  async function pickClient(event){
    event.preventDefault();
    if(!agent)return;
    const seq=++lookupRevision;
    clear();selected='';byId('filters').hidden=true;byId('status').textContent='';
    byId('client-options').replaceChildren();byId('client-status').textContent='Recherche du client…';
    try{
      const body={...await credentials(),action:'lookup',query:byId('query').value};
      if(seq!==lookupRevision)return;
      const response=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify(body)});
      const data=await response.json();
      if(seq!==lookupRevision)return;
      if(!response.ok||!data.success)throw Error(data.error||'Recherche indisponible.');
      byId('client-status').textContent='Sélectionnez le client à consulter.';
      for(const row of data.clients){
        const button=text('button',[row.store,row.city,row.code].filter(Boolean).join(' · '));
        button.type='button';button.setAttribute('aria-pressed','false');
        button.onclick=()=>{
          if(seq!==lookupRevision||!agent)return;
          byId('client-options').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
          selected=row.code;byId('filters').hidden=false;load();
        };
        byId('client-options').append(button);
      }
    }catch(error){if(seq===lookupRevision)byId('client-status').textContent=error.message||'Recherche indisponible.';}
  }
  async function load(){
    const token=readToken();
    if(!token || token!==boundToken || token===deniedToken){syncSession();return;}
    if(agent&&!selected)return;
    clear();
    const from=byId('from').value,to=byId('to').value,partner=byId('partner').value;
    if(!from||!to||from>to){byId('status').textContent='Choisissez une période valide.';return;}
    const current=revision;controller=new AbortController();
    byId('status').textContent='Chargement des commandes…';
    try{
      const body={...await credentials(),from,to,partner,...(agent?{clientCode:selected}:{})};
      if(current!==revision||readToken()!==token)return;
      const response=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',signal:controller.signal,body:JSON.stringify(body)});
      if(current!==revision || readToken()!==token){syncSession();return;}
      if(response.status===401 || response.status===403){deniedToken=token;authRequired('Session professionnelle non reconnue. Reconnectez-vous pour consulter vos commandes.');return;}
      const data=await response.json();
      if(current!==revision || readToken()!==token){syncSession();return;}
      if(!response.ok||data.success!==true||!Array.isArray(data.rows))throw new Error('Résultat indisponible');
      render(data.rows);renderTotals(data.totals,data.totalsPartial,data.monthly);
      const n=data.rows.length;
      byId('status').textContent=n?(n===1?'1 commande trouvée':n+' commandes trouvées') : data.partial?'Aucune commande trouvée parmi les sources disponibles.':'Aucune commande enregistrée sur cette période.';
      if(data.partial){
        const labels=(Array.isArray(data.unavailable)?data.unavailable:[]).map(k=>partners[k]).filter(Boolean);
        byId('warning').textContent='L’historique est incomplet pour le moment'+(labels.length?' : '+labels.join(', '):'')+'. Réessayez plus tard.';
        byId('warning').hidden=false;
      }
    }catch(error){
      if(current===revision && error.name!=='AbortError' && readToken()===token)byId('status').textContent='Historique temporairement indisponible. Réessayez.';
    }
  }
  async function syncSession(){
    const current=readToken();
    if(current===boundToken && current)return;
    if(boundToken && current!==boundToken){clear();boundToken='';byId('filters').hidden=true;}
    if (!current && !restoring && !deniedToken && window.LRF_PRO_SESSION?.restore){
      restoring=true;
      try{await window.LRF_PRO_SESSION.restore();}catch{}finally{restoring=false;}
    }
    const token=readToken();
    if(token && token===boundToken)return;
    if(!token || token===deniedToken){authRequired('Connectez-vous avec votre identifiant LRF pour consulter vos commandes.');return;}
    clear();boundToken=token;byId('login').hidden=true;
    byId('clients').hidden=!agent;byId('filters').hidden=!!agent&&!selected;
    if(agent&&!selected){byId('status').textContent='Recherchez le client à consulter.';return;}
    load();
  }
  const now=new Date(),start=new Date(now);
  start.setUTCDate(start.getUTCDate()-365);
  byId('from').value=dateValue(start);byId('to').value=dateValue(now);
  byId('clients').addEventListener('submit',pickClient);
  byId('filters').addEventListener('submit',e=>{e.preventDefault();load();});
  window.addEventListener('lrf-pro-session-changed',()=>{if(readToken()!==boundToken)syncSession();});
  window.addEventListener('storage',e=>{
    const tokenKey=window.LRF_PRO_SESSION?.tokenKey;
    if(boundToken && e.key===tokenKey && e.oldValue===boundToken && e.newValue!==boundToken){deniedToken=boundToken;authRequired('Votre session a changé. Reconnectez-vous pour consulter vos commandes.');return;}
    if(readToken()!==boundToken)syncSession();
  });
  window.addEventListener('pagehide',()=>{clear();boundToken='';});
  window.addEventListener('pageshow',syncSession);
  syncSession();watchAgent();
})();
