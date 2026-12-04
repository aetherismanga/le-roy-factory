const cents = n => Math.round(n * 100);
const money = n => Number.isFinite(n) && Number.isSafeInteger(cents(n)) && Math.abs(n - cents(n)/100) < 0.000001;
export function checkRandalReport(data) {
  if (data?.schema !== 1 || data.dateFrom !== '2026-01-01' ||
      !/^2026-\d\d-\d\d$/.test(data.dateTo) || !Number.isFinite(Date.parse(data.dateTo)) ||
      new Date(data.dateTo).toISOString().slice(0,10) !== data.dateTo ||
      data.dateTo <= '2026-10-25' || data.previousDateTo !== '2025' + data.dateTo.slice(4) ||
      !Array.isArray(data.rows) || !data.rows.length || data.rows.length > 2000) return null;
  let ca = 0, prev = 0;
  const seen = new Set();
  for (const row of data.rows) {
    if (!/^(?:PRO|T)[0-9]+$/.test(row?.factory) || seen.has(row.factory) ||
        typeof row.name !== 'string' || !row.name.trim() || !/^(?:\d{2,3}|2[AB])$/.test(row.dept) ||
        typeof row.postalCode !== 'string' || !money(row.ca2026) || !money(row.ca2025)) return null;
    seen.add(row.factory);
    ca += cents(row.ca2026);
    prev += cents(row.ca2025);
  }
  return {dateFrom:data.dateFrom, dateTo:data.dateTo, previousDateTo:data.previousDateTo,
    clients:data.rows, ca:ca/100, prev:prev/100};
}
