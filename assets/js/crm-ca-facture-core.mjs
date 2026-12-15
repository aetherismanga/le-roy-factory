const PARTNERS = {reviglass:'Reviglass',koibath:'Koi Bath','pecchioli-firenze':'Franco Pecchioli'};
export const caFactoryIds = Object.keys(PARTNERS);
export const caFactoryName = id => PARTNERS[id];
export const caDocId = (id, year) => {
  if (!Object.hasOwn(PARTNERS,id) || !Number.isInteger(year) || year<2000 || year>2100) throw new Error('Usine ou année invalide.');
  return 'statistiques-ca-facture-v1-'+id+'-'+year;
};
function only(obj,keys) {
  return obj && typeof obj==='object' && !Array.isArray(obj) && Object.keys(obj).length===keys.length && keys.every(k=>Object.hasOwn(obj,k));
}
const money = n => n===null || (Number.isSafeInteger(n) && Math.abs(n)<=10000000000);
export function readCaDocument(d) {
  if (!only(d,['schema','factory','year','basis','months']) || d.schema!==1 || d.basis!=='facturation' || !Array.isArray(d.months) || !d.months.length || d.months.length>12) throw new Error('Relevé de facturation invalide.');
  caDocId(d.factory,d.year);
  const seen=new Set(), months=d.months.map(m=>{
    if (!only(m,['month','current','prior','evidence']) || !Number.isInteger(m.month) || m.month<1 || m.month>12 || seen.has(m.month) || !money(m.current) || !money(m.prior) || (m.current===null && m.prior===null) || typeof m.evidence!=='string' || m.evidence!==m.evidence.trim() || !m.evidence.length || m.evidence.length>300) throw new Error('Mois dupliqué ou donnée invalide (montants en centimes).');
    seen.add(m.month);
    return {month:m.month,current:m.current,prior:m.prior,evidence:m.evidence};
  }).sort((a,b)=>a.month-b.month);
  return {schema:1,factory:d.factory,year:d.year,basis:'facturation',months};
}
export function caComparable(d) {
  const compared=d.months.filter(m=>m.current!==null&&m.prior!==null);
  return {monthCount:compared.length,current:compared.reduce((s,m)=>s+m.current,0),prior:compared.reduce((s,m)=>s+m.prior,0)};
}
