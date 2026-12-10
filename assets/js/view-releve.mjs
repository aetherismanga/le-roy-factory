const cents = n => Math.round(n * 100);
const money = n => Number.isFinite(n) && Number.isSafeInteger(cents(n)) && Math.abs(n - cents(n)/100) < 0.000001;
const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;

export function readViewReport(data) {
  if (data?.schema !== 1 || typeof data.dateTo !== 'string' || !validDate(data.dateTo) ||
      !data.dateTo.startsWith('2026-') || data.dateTo <= '2026-08-31' ||
      data.dateFrom !== '2026-01-01' || data.previousDateTo !== '2025' + data.dateTo.slice(4) ||
      !Array.isArray(data.rows) || !data.rows.length || data.rows.length > 2000 ||
      !money(data.totalCurrent) || !money(data.totalPrevious)) return null;
  let ca=0, prev=0;
  const seen=new Set(), rows=[];
  for(const row of data.rows){
    if (typeof row?.factory !== 'string' || !/^\d{7}$/.test(row.factory) || seen.has(row.factory) ||
        typeof row.name !== 'string' || !row.name.trim() || row.name.length > 200 ||
        (row.dept !== undefined && (typeof row.dept !== 'string' || !/^(?:\d{2,3}|2[AB])$/.test(row.dept))) ||
        !money(row.ca2026) || !money(row.ca2025)) return null;
    seen.add(row.factory); ca += cents(row.ca2026); prev += cents(row.ca2025);
    rows.push({factory:row.factory,name:row.name.trim(),ca2025:row.ca2025,ca2026:row.ca2026,
      ...(row.dept ? {dept:row.dept} : {})});
  }
  if (!Number.isSafeInteger(ca) || !Number.isSafeInteger(prev) || ca!==cents(data.totalCurrent) || prev!==cents(data.totalPrevious)) return null;
  return {schema:1,dateFrom:data.dateFrom,dateTo:data.dateTo,previousDateTo:data.previousDateTo,
    totalCurrent:ca/100,totalPrevious:prev/100,rows};
}
