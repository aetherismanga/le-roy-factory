const { onRequest } = require('firebase-functions/v2/https');
const base = require('./index');
const tariffAccess = require('./tariff-access');
const proSession = require('./pro-session');
const lrfAnalytics = require('./lrf-analytics');
const eliosStock = require('./elios-stock');
const eliosOrder = require('./elios-order');
const eliosSamples = require('./elios-samples');
const eliosExpoBudget = require('./elios-expo-budget');
const eliosPoseOrder = require('./elios-pose-order');
const eliosCatalog = require('./elios-catalog-api');
const biltOrder = require('./bilt-router');
const biltAutoTask = require('./bilt-auto-task');
const biltSchedule = require('./bilt-schedule');
const crmFiles = require('./crm-files');
const {crmRotateClientCode} = require('./crm-client-code-rotation');
const siteControl = require('./site-control');
const aquahomeCatalog = require('./aquahome-catalog');
const opalCatalog = require('./opal-catalog');
const reitanoCatalog = require('./reitano-catalog');
const randalProjects = require('./configurator-projects');
const configuratorPurchasePrices = require('./configurator-purchase-prices');
const feniceRequest = require('./fenice-request');
const viewLotsRequest = require('./view-lots-request');
const biopietraRequest = require('./biopietra-request');
const cerastoneRequest = require('./cerastone-request');
const planPoseAccess = require('./plan-pose-access');
const neobathAnimaAccess = require('./neobath-anima-access');
const unrealHostRegistry = require('./unreal-host-registry');
Object.assign(exports, unrealHostRegistry);
exports.clientOrderHistory = require('./client-order-history').clientOrderHistory;
exports.crmRotateClientCode = crmRotateClientCode;

Object.assign(exports, base, viewLotsRequest, tariffAccess, proSession, lrfAnalytics, eliosStock, eliosOrder, eliosSamples, eliosExpoBudget, eliosPoseOrder, eliosCatalog, biltOrder, biltAutoTask, biltSchedule, crmFiles, siteControl, aquahomeCatalog, opalCatalog, reitanoCatalog, randalProjects, configuratorPurchasePrices, feniceRequest, biopietraRequest, cerastoneRequest, planPoseAccess, neobathAnimaAccess);

// La migration vers Storage privé est terminée. Cet endpoint temporaire reste
// présent uniquement pour éviter une suppression de fonction lors du déploiement,
// mais il ne peut plus lancer ni relancer une migration.
exports.initializeTariffStorage = onRequest({ timeoutSeconds: 30, memory: '256MiB' }, async (req, res) => {
  const origin = String(req.headers.origin || '');
  const allowed = ['https://leroyfactory.fr', 'https://www.leroyfactory.fr'];
  res.set('Access-Control-Allow-Origin', allowed.includes(origin) ? origin : 'https://leroyfactory.fr');
  res.set('Vary', 'Origin');
  res.set('Access-Control-Allow-Headers', 'Content-Type');
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).send('');
  return res.status(410).json({ success: false, complete: true, error: 'Migration des tarifs terminée et verrouillée.' });
});

Object.assign(exports,require('./saxso-order'));
