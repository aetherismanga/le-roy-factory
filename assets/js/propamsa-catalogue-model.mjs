export const LIMIT = 18;
export const STORE = 'lrf-propamsa-selection-v1';
export const norm = s => String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const safe = x => typeof x==='string' && (x.startsWith('https://www.molins.es/construction-solutions/')||x.startsWith('https://cdn-mol-web-pro-fccrfzgbedcxa3fn.a02.azurefd.net/construction-solutions/'));
export function checkCatalogue(data) {
 if(!data||!Array.isArray(data.items)||!data.items.length||typeof data.families!=='object')throw Error('Catalogue invalide.');
 const codes=new Set();
 const items=data.items.map(row=>{
  const [ref,title,fam,media,grade,gradeFull]=row;
  if(!/^[A-Z][0-9]{4,8}$/.test(ref)||codes.has(ref)||!title||!data.families[fam])throw Error('Référence invalide ou dupliquée.');
  codes.add(ref);
  const x=data.media?.[media]||{};
  return {ref,title,fam,grade:/^(C[12](S[12])?|R2|RG|CG2)$/.test(grade||'')?grade:'',gradeFull:/^[A-Z0-9 ]{2,24}$/.test(gradeFull||'')?gradeFull:'',descript:typeof x.descript==='string'?x.descript:'',fallback:typeof x.fallback==='string'?x.fallback:'',photo:(safe(x.photo)||/^assets\/img\/propamsa\/[a-z0-9-]+\.webp$/.test(x.photo||""))?x.photo:'',link:safe(x.link)?x.link:'',sheet:safe(x.sheet)?x.sheet:'',photoNote:typeof x.photoNote==='string'?x.photoNote:'',search:norm(ref+' '+title+' '+data.families[fam]+' '+(grade||'')+' '+(gradeFull||''))};
 });
 return {items,families:data.families};
}
export function searchCatalogue(items, text='', family=''){
 const words=norm(text).split(' ').filter(Boolean);
 return items.filter(x=>(!family||family===x.fam)&&words.every(w=>x.search.includes(w)));
}
export function restoreBasket(items,saved){
 const known=new Set(items.map(x=>x.ref)), out={};
 for(const [ref,q] of Object.entries(saved||{}))if(known.has(ref)&&Number.isSafeInteger(q)&&q>0&&q<=9999)out[ref]=q;
 return out;
}
export function basketText(items,basket){
 return ['Sélection Molins / Propamsa','Références et conditionnements à confirmer. Aucun prix ni délai engagé.','',...items.filter(x=>basket[x.ref]).map(x=>x.ref+' · '+x.title+' · '+basket[x.ref]+' unité(s) de conditionnement')].join('\n');
}
