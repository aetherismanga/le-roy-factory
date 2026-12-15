const FACTORIES=['reviglass','koibath','pecchioli-firenze','neobath','bilt','view-ceramica','randal-pro'];
export const privatePeriodsId='statistiques-clients-complementaires-2026-v1';
const shape=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const text=(x,max)=>typeof x==='string'&&x===x.trim()&&x.length<=max&&!/[\x00-\x1f]/.test(x);
const money=x=>x===null||(Number.isSafeInteger(x)&&Math.abs(x)<=10000000000);
const date=x=>typeof x==='string'&&/^20\d\d-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
export const names={reviglass:'Reviglass',koibath:'Koi Bath','pecchioli-firenze':'Franco Pecchioli',neobath:'Neobath',bilt:'BILT','view-ceramica':'View','randal-pro':'Randal',propamsa:'Propamsa'};
export function verifiedPrivatePeriods(raw){
 if(!shape(raw,['version','year','declared','reports'])||raw.version!==1||raw.year!==2026||!Array.isArray(raw.reports)||!raw.reports.length||raw.reports.length>7||!Array.isArray(raw.declared)||raw.declared.length>1)throw Error('Document non valide.');
 const partners=new Set();
 const reports=raw.reports.map(r=>{
  if(!shape(r,['f','start','end','prevEnd','label','rows'])||!FACTORIES.includes(r.f)||partners.has(r.f)||!date(r.start)||!date(r.end)||!r.start.startsWith('2026-')||!r.end.startsWith('2026-')||r.end<r.start||!(r.prevEnd===''||date(r.prevEnd)&&r.prevEnd.startsWith('2025-'))||!text(r.label,240)||!r.label||!Array.isArray(r.rows)||!r.rows.length||r.rows.length>250)throw Error('Rapport usine non valide.');
  partners.add(r.f);
  const seen=new Set(),rows=r.rows.map(row=>{
   if(!Array.isArray(row)||row.length!==5)throw Error('Ligne invalide.');
   const [name,code,dept,now,prev]=row;
   if(!text(name,160)||!name||!text(code,35)||!text(dept,6)||!money(now)||!money(prev)||(now===null&&prev===null)||(!r.prevEnd&&prev!==null)||seen.has(name+'|'+code+'|'+dept))throw Error('Montant ou compte invalide.');
   seen.add(name+'|'+code+'|'+dept);return [name,code,dept,now,prev];
  });
  return {f:r.f,start:r.start,end:r.end,prevEnd:r.prevEnd,label:r.label,rows};
 });
 const declared=raw.declared.map(x=>{
  if(!shape(x,['f','period','amount','sourceBase'])||x.f!=='propamsa'||!text(x.period,120)||!x.period||!money(x.amount)||x.amount===null||!money(x.sourceBase))throw Error('Montant communiqué invalide.');
  return {f:x.f,period:x.period,amount:x.amount,sourceBase:x.sourceBase};
 });
 return {version:1,year:2026,declared,reports};
}
export function privateClientDataset(report){
 return {rows:report.rows.map(([name,factory,dept,ca,prev])=>({name,factory,dept,privateSource:true,ca2026:ca===null?null:ca/100,ca2025:prev===null?null:prev/100})),
  dateFrom:report.start,dateTo:report.end,previousDateTo:report.prevEnd,value:'ca2026',pastValue:'ca2025',partial:true,note:report.label};
}
