const keys = new Set(['active-project-id-v2','current-project','projects','quote-project-v2','quote-context-v2','flow-v2','guided-v1','guided-transfer-v1','house-current-project','house-project-v1']);
export function isProjectKey(raw) {
 const k=String(raw).match(/^(studio-one|randal-general)-(.+)$/);
 return Boolean(k && (keys.has(k[2]) || k[2].startsWith('house-')));
}
export function normalizeProjectOwner(value) {
 const key=String(value||'').trim().toUpperCase();
 return /^LRF-[A-Z0-9-]{2,40}$/.test(key) ? key : '';
}
export function scopedProjectStorage(storage) {
 let scope='';
 const prefix=()=> 'lrf-project-v3:'+encodeURIComponent(scope||'anonymous')+':';
 const physical=k=>isProjectKey(k)?prefix()+k:String(k);
 const visible=()=>Array.from({length:storage.length},(_,i)=>storage.key(i)).flatMap(k=>typeof k!=='string'?[]:k.startsWith(prefix())?[k.slice(prefix().length)]:k.startsWith('lrf-project-v3:')||isProjectKey(k)?[]:[k]);
 return {
  setProjectScope(value){scope=typeof value==='string'?value:'';},
  get length(){return visible().length;},
  key:i=>visible()[i]??null,
  getItem:k=>storage.getItem(physical(k)),
  setItem:(k,v)=>storage.setItem(physical(k),v),
  removeItem:k=>storage.removeItem(physical(k)),
  clear:()=>visible().forEach(k=>storage.removeItem(physical(k))),
  ownedLegacy(key,owner) {
   if(!isProjectKey(key)||!normalizeProjectOwner(owner))return [];
   try{const rows=JSON.parse(storage.getItem(key)||'[]');
       return Array.isArray(rows)?rows.filter(r=>r?.status==='draft'&&normalizeProjectOwner(r.ownerKey)===normalizeProjectOwner(owner)):[];}
   catch{return [];}
  }
 };
}
