(() => {
 'use strict';
 const routes={'studio-one':'/studio-one-configurateur.html','randal-general':'/randal-configurateur.html'};
 const variant=Object.keys(routes).find(key=>location.pathname===routes[key]);
 const frame=variant&&document.getElementById(variant), origin=frame?.dataset.configuratorOrigin;
 if(!frame||!origin)return;
 const validId=id=>typeof id==='string'&&/^project-[a-zA-Z0-9-]{6,80}$/.test(id);
 const validClient=code=>typeof code==='string'&&/^LRF-[A-Z0-9-]{2,40}$/.test(code);
 const nonceKey='lrf-randal-project-handoff-v1:';
 const url=new URL(location.href), nonce=url.searchParams.get('ouvrir');
 let pending=null;
 if(nonce){
  url.searchParams.delete('ouvrir');history.replaceState(null,'',url);
  if(/^[a-f0-9-]{36}$/.test(nonce)){
   try{
    const key=nonceKey+nonce, raw=sessionStorage.getItem(key); sessionStorage.removeItem(key);
    const item=JSON.parse(raw||'null');
    if(item?.variant===variant&&validId(item.id)&&item.until>Date.now()&&(!item.adviserCode||validClient(item.adviserCode)))pending=item;
   }catch{}
  }
 }
 function announce(){
  if(!pending)return;
  frame.contentWindow?.postMessage({type:'lrf-project-handoff',variant,id:pending.id,adviserCode:pending.adviserCode||''},origin);
 }
 frame.addEventListener('load',()=>{if(frame.src&&new URL(frame.src).origin===origin)announce();});
 window.addEventListener('message',event=>{
  if(event.origin!==origin||event.source!==frame.contentWindow)return;
  const data=event.data;
  if(data?.type==='lrf-project-handoff-received'&&data.variant===variant){pending=null;return;}
  if(data?.type==='lrf-project-handoff-ready'&&data.variant===variant){announce();return;}
  if(data?.type!=='lrf-open-randal-project'||!Object.hasOwn(routes,data.variant)||data.variant===variant||!validId(data.id)||data.adviserCode&&!validClient(data.adviserCode))return;
  try{
   const nonce=crypto.randomUUID();
   sessionStorage.setItem(nonceKey+nonce,JSON.stringify({variant:data.variant,id:data.id,adviserCode:data.adviserCode||'',until:Date.now()+45000}));
   const next=new URL(routes[data.variant],location.origin);
   const lang=url.searchParams.get('lang');if(lang==='es'||lang==='fr')next.searchParams.set('lang',lang);
   next.searchParams.set('ouvrir',nonce);location.assign(next.href);
  }catch{frame.contentWindow?.postMessage({type:'lrf-project-handoff-failed'},origin);}
 });
})();
