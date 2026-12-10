const cents=n=>Math.round(n*100);
const money=n=>typeof n==='number'&&Number.isSafeInteger(cents(n))&&Math.abs(n-cents(n)/100)<0.000001;
export function readReviglassReport(data){
  if(data?.schema!==1||typeof data.month!=='string'||!/^2026-(?:0[1-9]|1[0-2])$/.test(data.month)
    ||!money(data.totalCurrent)||!money(data.totalPrevious)||!Array.isArray(data.rows)||!data.rows.length||data.rows.length>1500)return null;
  let current=0,previous=0;
  const codes=new Set(),names=new Set(),rows=[];
  for(const row of data.rows){
    if(typeof row?.name!=='string'||!row.name.trim()||row.name.length>200
       ||(row.ca2026!==null&&!money(row.ca2026))||(row.ca2025!==null&&!money(row.ca2025))
       ||(row.ca2026===null&&row.ca2025===null))return null;
    const name=row.name.trim(),key=name.toUpperCase();
    if(names.has(key))return null;names.add(key);
    if(row.codeLRF!==undefined){
      if(typeof row.codeLRF!=='string'||!/^LRF-\d{5}$/.test(row.codeLRF)||codes.has(row.codeLRF))return null;
      codes.add(row.codeLRF);
    }
    current+=cents(row.ca2026??0);previous+=cents(row.ca2025??0);
    rows.push({name,ca2025:row.ca2025,ca2026:row.ca2026,...(row.codeLRF?{codeLRF:row.codeLRF}:{})});
  }
  if(!Number.isSafeInteger(current)||!Number.isSafeInteger(previous)||current!==cents(data.totalCurrent)||previous!==cents(data.totalPrevious))return null;
  return {schema:1,month:data.month,totalCurrent:current/100,totalPrevious:previous/100,rows};
}
export function reviglassDates(month){
  const [year,num]=month.split('-').map(Number);
  const end=(y)=>String(new Date(Date.UTC(y,num,0)).getUTCDate()).padStart(2,'0');
  return {dateFrom:month+'-01',dateTo:month+'-'+end(year),previousDateTo:(year-1)+month.slice(4)+'-'+end(year-1)};
}
