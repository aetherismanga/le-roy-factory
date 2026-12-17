(() => {
  'use strict';
  const url=new URL(location.href);
  const anchorPartners={elios:'Elios Ceramica',lafenice:'La Fenice',saxso:'SAXSO',propamsa:'Molins / Propamsa',bilt:'Bilt'};
  const wanted=(url.searchParams.get('partner')||anchorPartners[url.hash.slice(1)]||'').trim();
  if(!wanted)return;
  const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const compact=v=>norm(v).replace(/\s+/g,'');
  let appliedTarget=null,timer=null;
  function apply(){

    const cards=[...document.querySelectorAll('#grid-tarifs .card-premium')];
    if(!cards.length)return false;
    const target=cards.find(card=>compact(card.querySelector('h3')?.textContent||'')===compact(wanted));
    if(!target||target===appliedTarget)return;
    const group=target.closest('.pro-bathroom-group');
    if(group)group.open=true;
    target.style.border='2px solid #D4AF37';
    target.style.boxShadow='0 10px 34px rgba(212,175,55,.24)';
    target.style.scrollMarginTop='110px';
    const visible=target.getClientRects().length>0;
    if(visible){target.scrollIntoView({behavior:'instant',block:'start'});appliedTarget=target;}
  }
  function schedule(){clearTimeout(timer);timer=setTimeout(apply,60);}
  const grid=document.getElementById('grid-tarifs');
  if(grid)new MutationObserver(schedule).observe(grid,{childList:true,subtree:true});
  const content=document.getElementById('pro-content');
  if(content)new MutationObserver(schedule).observe(content,{attributes:true,attributeFilter:['style','class']});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',schedule,{once:true});else schedule();
})();
