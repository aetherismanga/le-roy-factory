import {db} from './firebase.js';
import {doc, onSnapshot, runTransaction} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';
import {commissionSplit, asEuro} from './randal-commission.mjs';

export function createRandalCommissionPanel(host) {
  host.innerHTML = `<p><b>Studio One et catalogue · 7 %</b> &nbsp; / &nbsp; <b>Sur-mesure Randal · 10 %</b></p>
    <div class="commission-cards" data-results aria-live="polite"></div>
    <details><summary>Répartir le chiffre d’affaires par client</summary>
      <form class="randal-commission-form">
        <label>Compte usine<select name="factory" required></select></label>
        <p data-account></p>
        <label>CA Studio One et catalogue (€)<input name="standard" type="number" step="0.01" inputmode="decimal"></label>
        <label>CA sur-mesure (€)<input name="custom" type="number" step="0.01" inputmode="decimal"></label>
        <button type="submit">Enregistrer la répartition</button>
      </form>
    </details><p data-status role="status"></p>`;
  const form=host.querySelector('form'), fields=form.elements, select=fields.factory;
  const status=host.querySelector('[data-status]'), cards=host.querySelector('[data-results]');
  let key='', stop, reference, splits={}, rows=[], periodTotal=0, ready=false, dirty=false, original=null;
  const same=(a,b)=>a?.standard===b?.standard && a?.custom===b?.custom && a?.total===b?.total;
  function saved(row) {
    const s = splits[row.code];
    if (!s || s.total !== row.total) return null;
    try { commissionSplit(row.total,s.standard,s.custom); return s; } catch { return null; }
  }
  function selectAccount() {
    const row=rows.find(r=>r.code===select.value);
    original=row ? splits[row.code] || null : null;
    const s=row && saved(row);
    fields.standard.value=s ? (s.standard/100).toFixed(2) : '';
    fields.custom.value=s ? (s.custom/100).toFixed(2) : '';
    host.querySelector('[data-account]').textContent=row ? 'CA net du compte : '+asEuro(row.total) : '';
    dirty=false;
  }
  function refresh() {
    const agents={jerome:0,coryne:0}, info={fee:0,remainder:0,pending:0,classified:0};
    for (const row of rows) {
      const entry=saved(row);
      const split=commissionSplit(row.total,entry?.standard??0,entry?.custom??0);
      info.fee+=split.fee; info.remainder+=split.remainder;
      if (split.remainder) info.pending++;
      if (entry && (entry.standard || entry.custom)) info.classified++;
      if (Object.hasOwn(agents,row.agent)) agents[row.agent]+=split.fee;
    }
    info.remainder += periodTotal - rows.reduce((sum,row)=>sum+row.total,0);
    const items=[['Commission calculée',info.fee],['Jérôme',agents.jerome],['Coryne',agents.coryne],['CA restant à répartir',info.remainder]];
    cards.replaceChildren(...items.map(([label,value],i)=>{
      const card=document.createElement('div'), title=document.createElement('small'), figure=document.createElement('strong');
      card.className='commission-card'; title.textContent=label;
      figure.textContent=ready && (i===3 || info.classified || (!info.pending && !info.remainder)) ? asEuro(value) : '—';
      card.append(title,figure);return card;
    }));
    if (!dirty) selectAccount();
    form.querySelector('button').disabled=!ready || !rows.length;
  }
  form.addEventListener('input',()=>{ dirty=true;status.textContent=''; });
  select.addEventListener('change',()=>{selectAccount();status.textContent='';});
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    const row=rows.find(r=>r.code===select.value), target=reference, previous=original;
    if (!row || !ready || !target) return;
    const standard=Math.round(Number(fields.standard.value)*100),custom=Math.round(Number(fields.custom.value)*100);
    try {
      commissionSplit(row.total,standard,custom);
      await runTransaction(db,async tx=>{
        const prior=(await tx.get(target)).data()?.accounts?.[row.code];
        if (!same(prior,previous)) throw new Error('Ce compte a été modifié sur un autre appareil. Resélectionne-le avant de saisir.');
        tx.set(target,{accounts:{[row.code]:{standard,custom,total:row.total}}},{merge:true});
      });
      if(target!==reference || row.code!==select.value) return;
      dirty=false; selectAccount(); status.textContent='Répartition enregistrée.';
    } catch (error) {if (target===reference) status.textContent=error.code ? 'Enregistrement indisponible. Réessaie après connexion.' : error.message;}
  });
  return (date,accounts=[],total=0)=>{
    periodTotal=total;
    if (date!==key) {
      stop?.(); key=date; reference=null; splits={};ready=false;dirty=false;select.replaceChildren();rows=[];
      if (date) {
        reference=doc(db,'parametres','randal-commissions-'+date);
        stop=onSnapshot(reference,snapshot=>{
          if (key!==date) return;
          splits=snapshot.data()?.accounts || {};ready=true;refresh();
          if (!dirty) status.textContent='Commission calculée sur les montants répartis par type de meuble.';
        },()=>{if (key===date){ready=false;refresh();status.textContent='Répartition indisponible. Vérifie la connexion au CRM.';}});
      }
    }
    if (!date) return;
    const selected=select.value;
    if (rows.length!==accounts.length || rows.some((r,i)=>r.code!==accounts[i].code || r.name!==accounts[i].name)) {
      select.replaceChildren(...accounts.map(r=>new Option(r.name+' · '+r.code,r.code)));
      if (accounts.some(r=>r.code===selected)) select.value=selected;
    }
    rows=accounts; refresh();
  };
}
