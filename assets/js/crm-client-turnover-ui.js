import { salesDate, salesEuro, salesPeriod } from './elios-crm-reconciliation.mjs';

const eliosId='elios-ceramica';
const hasAmount=value=>typeof value==='number'&&Number.isFinite(value);
const periodFor=value=>salesPeriod(value?.dateFrom,value?.dateTo);

function displaySource(source){
  if(hasAmount(source.amount))return source;
  const lastReported=source.periods?.find(row=>hasAmount(row.amount));
  return lastReported?{...source,...lastReported}:source;
}

function element(tag,className,text){
  const node=document.createElement(tag);
  if(className)node.className=className;
  if(text)node.textContent=text;
  return node;
}

function metric(label,amount,note){
  const row=element('div','lrf-ca-metric'),caption=element('span');
  caption.append(element('b','',label));
  if(note)caption.append(element('small','',note));
  row.append(caption,element('strong',amount<0?'lrf-ca-negative':'',salesEuro(amount)));
  return row;
}

export function mountClientTurnover(host){
  host.innerHTML=`<h3 id="client-turnover-title" class="client-elios-sales-title">Chiffre d’affaires</h3>
    <div class="client-turnover-scopes" role="group" aria-label="Raccourcis du chiffre d’affaires">
      <button type="button" data-turnover-scope="elios" aria-controls="client-turnover-detail" aria-pressed="true"><span>Elios</span><strong></strong></button>
      <button type="button" data-turnover-scope="total" aria-controls="client-turnover-detail" aria-pressed="false"><span>Total des relevés</span><strong></strong><small hidden></small></button>
    </div>
    <label class="client-turnover-factory" hidden>Fournisseur <select id="client-turnover-factory" aria-controls="client-turnover-detail"></select></label>
    <div id="client-turnover-detail" class="client-turnover-detail" role="region" aria-label="Détail du chiffre d’affaires"></div>`;
  host.setAttribute('aria-labelledby','client-turnover-title');
  const elios=host.querySelector('[data-turnover-scope=elios]'),overall=host.querySelector('[data-turnover-scope=total]');
  const select=host.querySelector('select'),detail=host.querySelector('#client-turnover-detail');
  let currentId='',scope='',sources=[],total=null,loading=false,failed=false;

  function renderPeriod(text){
    const note=element('p','client-turnover-period',text);
    note.setAttribute('role','status');detail.append(note);
  }
  function renderSource(source){
    if(!hasAmount(source?.amount)){
      renderPeriod('Aucun chiffre d’affaires disponible pour cette fiche.');
      return;
    }
    const period=periodFor(source),note=[source.monthly?'Relevé mensuel':'',period,source.note||'',source.dateTo && source.dateTo.slice(0,4)!==String(new Date().getFullYear())?'Historique':'',source.complete===false?'Relevé incomplet':''].filter(Boolean).join(' · ');
    detail.append(metric(source.label,source.amount,note));
    const history=(source.periods||[]).filter(p=>(p.dateFrom!==source.dateFrom||p.dateTo!==source.dateTo)&&hasAmount(p.amount));
    if(!source.accounts?.length&&!hasAmount(source.previous)&&!history.length)return;
    const accounts=element('details','client-turnover-accounts');
    accounts.append(element('summary','',source.accounts?.length>1?'Comptes usine et historique':'Compte usine et historique'));
    if(hasAmount(source.previous)){
      const previousStart=source.previousDateTo&&source.dateFrom?.replace(/^\d{4}/,source.previousDateTo.slice(0,4));
      const previousPeriod=salesPeriod(previousStart,source.previousDateTo);
      const previousNote=[previousPeriod,source.previousComplete===false?'Montant partiel':''].filter(Boolean).join(' · ');
      accounts.append(metric(previousPeriod?'Année précédente comparable':'Année précédente',source.previous,previousNote));
    }
    if(source.accounts?.length){
      const list=element('ul','client-elios-sales-accounts');
      for(const account of source.accounts){
        const item=element('li');
        item.append(element('span','',[account.name,account.code].filter(Boolean).join(' · ')),element('strong','',salesEuro(account.amount)));
        list.append(item);
      }
      accounts.append(list);
    }
    for(const entry of history)accounts.append(metric(entry.monthly?'Relevé mensuel':'Autre période',entry.amount,periodFor(entry)));
    detail.append(accounts);
  }
  function renderTotal(){
    if(!hasAmount(total?.amount)){
      renderPeriod('Aucun chiffre d’affaires disponible pour cette fiche.');
      return;
    }
    const count=total.factoryCount,available=total.availableFactoryCount;
    const coverage=count<available?`${count} usine${count===1?'':'s'} sur ${available}`:`${count} usine${count===1?'':'s'}`;
    renderPeriod([periodFor(total),total.complete?'Total des relevés · '+coverage:'Sous-total · '+coverage].filter(Boolean).join(' · '));
    for(const source of sources.filter(source=>hasAmount(source.amount))){
      const entry=source.periods?.find(row=>row.dateFrom===total.dateFrom&&row.dateTo===total.dateTo&&hasAmount(row.amount));
      const comparable=entry||(source.dateFrom===total.dateFrom&&source.dateTo===total.dateTo?source:null);
      const note=periodFor(comparable||source);
      detail.append(metric(source.label,(comparable||source).amount,[note,comparable?'':'Hors total de cette période'].filter(Boolean).join(' · ')));
    }
  }
  function showScope(){
    elios.setAttribute('aria-pressed',String(scope===eliosId));
    overall.setAttribute('aria-pressed',String(scope==='total'));
    select.value=scope;
    detail.replaceChildren();
    if(loading){renderPeriod('Chargement du chiffre d’affaires…');return;}
    if(failed){renderPeriod('Le chiffre d’affaires est momentanément indisponible.');return;}
    if(scope==='total')renderTotal();
    else renderSource(sources.find(source=>source.id===scope));
  }
  function update({clientId='',data=[],aggregate=null,pending=false,unavailable=false}={}){
    host.hidden=!clientId;
    if(clientId!==currentId){currentId=clientId;scope='';}
    sources=clientId?data.map(displaySource):[];total=clientId?aggregate:null;loading=clientId&&pending;failed=clientId&&unavailable;
    elios.querySelector('strong').textContent=loading?'…':salesEuro(sources.find(source=>source.id===eliosId)?.amount);
    overall.querySelector('strong').textContent=loading?'…':salesEuro(total?.amount);
    const coverage=overall.querySelector('small');
    coverage.textContent=[total?.complete===false?'Sous-total':'',salesDate(total?.dateTo)].filter(Boolean).join(' · ');
    coverage.hidden=!hasAmount(total?.amount);
    if(!clientId){select.replaceChildren();select.parentElement.hidden=true;detail.replaceChildren();return;}
    const reported=sources.filter(source=>hasAmount(source.amount));
    select.replaceChildren(...reported.map(source=>new Option(source.label,source.id)),
      ...(hasAmount(total?.amount)?[new Option('Total des relevés','total')]:[]));
    select.parentElement.hidden=loading||failed||!reported.length;
    elios.hidden=!reported.some(source=>source.id===eliosId);
    overall.hidden=!hasAmount(total?.amount);
    if(!Array.from(select.options).some(option=>option.value===scope))scope=reported[0]?.id||'';
    showScope();
  }
  elios.onclick=()=>{scope=eliosId;showScope();};
  overall.onclick=()=>{scope='total';showScope();};
  select.onchange=()=>{scope=select.value;showScope();};
  return {update};
}
