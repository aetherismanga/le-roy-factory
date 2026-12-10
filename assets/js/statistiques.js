import {loadViewSales, enableViewSalesImport} from './view-crm-sales.js';
import {loadRandalSales} from './randal-crm-sales.js';
import {loadEliosCrmSales} from './elios-crm-sales.js';
import {loadEliosCrmRevenue} from './elios-crm-revenue.js';
import {installViewStatsPeriod, installRandalStatsPeriod, installEliosStatsPeriod, installEliosStatsLinks} from './statistiques-periods.js?v=20261210-view';
import './statistiques-core.js?v=20261210-view';
import './statistiques-commissions.js?v=20261210-view';
import './statistiques-ux-fix.js?v=20261210-view';
import './statistiques-annual-note.js?v=20261210-view';
import './statistiques-ui-final.js?v=20261126-elios';

async function refreshRandalStats() {
  const report = await loadRandalSales().catch(() => null);
  if (installRandalStatsPeriod(report)) window.dispatchEvent(new Event('lrf-randal-stats-updated'));
}
window.addEventListener('online',refreshRandalStats);
window.addEventListener('focus',refreshRandalStats);
refreshRandalStats();

let matchingSales;
async function refreshEliosStats() {
  const sales = await loadEliosCrmSales();
  if (!sales) return;
  if (installEliosStatsPeriod(sales)) window.dispatchEvent(new Event('lrf-elios-stats-updated'));
  if (matchingSales === sales) return;
  matchingSales = sales;
  const report = await loadEliosCrmRevenue().catch(() => null);
  if (installEliosStatsLinks(sales, report)) window.dispatchEvent(new Event('lrf-elios-stats-links-updated'));
  else if (matchingSales === sales) matchingSales = null;
}
window.addEventListener('focus',refreshEliosStats);
window.addEventListener('online',refreshEliosStats);
refreshEliosStats();

function showViewReport(report) {
  if (installViewStatsPeriod(report)) window.dispatchEvent(new Event('lrf-view-stats-updated'));
}
function refreshViewStats(){loadViewSales().then(showViewReport).catch(()=>{});}
window.addEventListener('online',refreshViewStats);
window.addEventListener('focus',refreshViewStats);
enableViewSalesImport(showViewReport).catch(()=>{});
refreshViewStats();

import {mountReviglassStats} from './reviglass-crm-sales.js';
mountReviglassStats().catch(()=>{});
