const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');
const { expect } = require('@playwright/test');

// Run the actual clients.html and its turnover UI. Identity and database reads
// stay inside this fixture, and every write or unexpected network request fails.
const root = path.resolve(__dirname, '..');
const origin = 'https://crm-turnover.invalid';
const sdkOrigin = 'https://www.gstatic.com';
const fixtureId = 'turnover-demo-azur';
const zeroId = 'turnover-demo-zero';
const historicalId = 'turnover-demo-historical';
const missingId = 'turnover-demo-missing';
const eliosCode = '997901';
const viewCode = '0097901';
const randalCode = 'PRO97901';
const amount = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const clients = [
  { id: fixtureId, type: 'client', societe: 'Négoce test Azur', codePostal: '13090', ville: 'Aix-en-Provence',
    codeClient: 'LRF-97901', codeElios: eliosCode, partenaires: ['elios-ceramica', 'view-ceramica', 'randal-pro', 'bilt'],
    codesPartenaires: { 'elios-ceramica': eliosCode, 'view-ceramica': viewCode, 'randal-pro': randalCode, 'reviglass': 'TEST-REV-01' } },
  { id: historicalId, type:'client', societe:'Négoce test Archive', codeClient:'LRF-97904', codesPartenaires:{reviglass:'TEST-REV-02'} },
  { id: zeroId, type: 'client', societe: 'Carrelages test montant nul', codeClient: 'LRF-97902', codeElios: '997902', partenaires: ['elios-ceramica'] },
  { id: missingId, type: 'client', societe: 'Carrelages test sans arrêté', codeClient: 'LRF-97903', codeElios: '997903', partenaires: ['elios-ceramica'] }
];
const sales = {
  schema: 1, dateFrom: '2026-01-01', dateTo: '2026-10-25', previousDateTo: '2025-10-25',
  totals: { ca: 1200.34, prev: 870 },
  rows: [
    { elios: eliosCode, name: clients[0].societe, ca2026: 1200.34, ca2025: 870 },
    { elios: '997902', name: clients[1].societe, ca2026: 0, ca2025: 75 }
  ]
};
const viewSales = {
  schema: 1, dateFrom:'2026-01-01', dateTo:'2026-11-30', previousDateTo:'2025-11-30',
  totalCurrent:1080, totalPrevious:600,
  rows:[{factory:viewCode, name:clients[0].societe, ca2026:1080, ca2025:600}]
};
const stats = new Map([
  ['statistiques-mi-juin-2025-data.js', ['MI_JUIN_2025_STATS', {
    reviglass: [{factory:'TEST-REV-01',name:clients[0].societe,ca2025:45,ca2024:39},
      {factory:'TEST-REV-02',name:clients[1].societe,ca2025:99,ca2024:32}]
  }]],
  ['statistiques-view-data.js', ['VIEW_STATS_CLIENTS_2026_08', [
    { factory: viewCode, name: clients[0].societe, ca2026: 900, ca2025: 515 }
  ]]],
  ['statistiques-view-juillet-2026-archive.js', ['VIEW_STATS_CLIENTS_2026_07', [
    { factory: viewCode, name: clients[0].societe, ca2026: 810, ca2025: 480 }
  ]]],
  ['statistiques-view-septembre-2026-details.js', ['VIEW_SALES_2026_09', []]],
  ['statistiques-randal-octobre-2026-data.js', ['RANDAL_STATS_2026_10_25', {
    dateFrom: '2026-01-01', dateTo: '2026-10-25', previousDateTo: '2025-10-25', ca: 300.66, prev: 240,
    clients: [{ factory: randalCode, name: clients[0].societe, postalCode: '13090', ca2026: 300.66, ca2025: 240 }]
  }]]
]);
const authModule = `
const fixture = window.__crmTurnoverFixture;
export const onAuthStateChanged = (auth, listener) => {
  fixture.authListeners.add(listener);
  queueMicrotask(() => listener(auth.currentUser));
  return () => fixture.authListeners.delete(listener);
};`;
const firebaseModule = `
export { verifiedAgentProfile } from './agent-identity.mjs';
export const db = {};
const fixture = window.__crmTurnoverFixture;
export const auth = { get currentUser() { return fixture.user; }, authStateReady: async () => {} };`;
const firestoreModule = `
const fixture = window.__crmTurnoverFixture;
function row(id, value) { return { id, exists: () => value != null, data: () => value }; }
function entries(ref) {
  fixture.reads.push(ref);
  const docs = ref === 'clients' ? fixture.clients.map(value => row(value.id, value)) : [];
  return { docs, forEach: callback => docs.forEach(callback) };
}
export const collection = (_db, ...parts) => parts.join('/');
export const doc = (...args) => typeof args[0] === 'string'
  ? [args[0], args[1] || 'new-client'].join('/') : args.slice(1).join('/');
export const getDoc = async ref => { fixture.reads.push(ref); return row(ref, fixture.documents[ref]); };
export const getDocFromServer = getDoc;
export const getDocs = async ref => entries(ref);
export const getDocsFromServer = getDocs;
export const onSnapshot = (ref, callback) => { queueMicrotask(() => callback(entries(ref))); return () => {}; };
function rejectWrite() { fixture.writes++; throw Error('CRM test fixtures are read-only'); }
export const setDoc = rejectWrite, updateDoc = rejectWrite, runTransaction = rejectWrite;`;
const emptyModules = new Set([
  '/assets/js/client-facade.js', '/assets/js/crm-moovago.js', '/assets/js/client-direct-email.js'
]);
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png' };

async function openFixture(browser, options, { verified = true } = {}) {
  const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
  await context.addInitScript(({ verified, clients, sales, viewSales }) => {
    const fixture = window.__crmTurnoverFixture = {
      clients, documents: { 'parametres/statistiques-elios': sales, 'parametres/statistiques-view-2026': viewSales }, reads: [], writes: 0,
      authListeners: new Set(), verificationCount: 0
    };
    fixture.user = {
      uid: 'synthetic-turnover-agent', email: 'jerome@leroyfactory.fr', emailVerified: true,
      getIdTokenResult: async () => {
        fixture.verificationCount++;
        return {
          claims: { email_verified: true, ...(verified ? { lrfAgentUid: fixture.user.uid } : {}) },
          expirationTime: new Date(Date.now() + 3600000).toISOString()
        };
      }
    };
    fixture.signOut = () => {
      fixture.user = null;
      for (const listener of fixture.authListeners) listener(null);
    };
  }, { verified, clients, sales, viewSales });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    const script = body => route.fulfill({ contentType: 'text/javascript', body, headers: { 'Access-Control-Allow-Origin': origin } });
    if (url.protocol === 'blob:' || url.protocol === 'data:') return route.continue();
    if (route.request().method() !== 'GET') return route.abort('blockedbyclient');
    if (url.origin === sdkOrigin && url.pathname.endsWith('/firebase-auth.js')) return script(authModule);
    if (url.origin === sdkOrigin && url.pathname.endsWith('/firebase-firestore.js')) return script(firestoreModule);
    if (url.origin !== origin) return route.abort('blockedbyclient');
    if (url.pathname === '/assets/js/firebase.js') return script(firebaseModule);
    if (url.pathname === '/assets/js/crm-client-integrity.js') return script("export const ready=Promise.resolve(),canonicalId=id=>id;");
    if (emptyModules.has(url.pathname)) return script('');
    if (url.pathname.startsWith('/assets/js/')) {
      const stat = stats.get(path.basename(url.pathname));
      if (stat) return script(`export const ${stat[0]}=${JSON.stringify(stat[1])};`);
    }
    if (url.pathname !== '/clients.html' && !url.pathname.startsWith('/assets/')) return route.abort('blockedbyclient');
    const file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.abort('blockedbyclient');
    return route.fulfill({ contentType: types[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${origin}/clients.html?edit=${fixtureId}`);
  return { context, page, errors };
}

async function assertVisibleAtTop(page, slot) {
  const position = await slot.evaluate(section => {
    const modal = document.querySelector('#client-modal .modal-content');
    const tabs = document.querySelector('#lrf-client-tabs');
    const sectionRect = section.getBoundingClientRect();
    const modalRect = modal.getBoundingClientRect();
    return { top: sectionRect.top, right: sectionRect.right, bottom: sectionRect.bottom, withinRight: modalRect.right,
      innerHeight, tabsTop: tabs?.getBoundingClientRect().top };
  });
  assert(position.top >= 0 && position.top < position.innerHeight * .5, JSON.stringify(position));
  assert(position.right <= position.withinRight + 1, JSON.stringify(position));
  if (position.tabsTop) assert(position.top < position.tabsTop, JSON.stringify(position));
}

async function openClient(page, id) {
  await page.locator('#btn-close-modal').click();
  const row = page.locator(`tr[data-client-id="${id}"] .btn-edit-row`);
  await row.click();
  await expect(page.locator('#client-modal')).toHaveAttribute('data-client-id', id);
}

async function checkVerified(browser, options, name) {
  const { context, page, errors } = await openFixture(browser, options);
  try {
    const slot = page.locator('#elios-client-turnover');
    const elios = slot.locator('[data-turnover-scope=elios]');
    const total = slot.locator('[data-turnover-scope=total]');
    const detail = slot.locator('#client-turnover-detail');
    const factories = slot.locator('#client-turnover-factory');
    await expect(slot).toBeVisible();
    await expect(elios).toContainText(amount.format(1200.34));
    await expect(elios).toHaveAttribute('aria-pressed', 'true');
    assert.equal(await slot.locator('[data-turnover-scope]').first().getAttribute('data-turnover-scope'), 'elios');
    await assertVisibleAtTop(page, slot);
    await expect(total).toContainText(amount.format(1501));
    await total.click();
    await expect(total).toHaveAttribute('aria-pressed', 'true');
    await expect(detail).toContainText(/25\/10\/2026/);
    await expect(detail).toContainText(/2 usines sur 4/);
    await expect(detail).toContainText('Hors total de cette période');
    await expect(factories).toBeVisible();
    const selectable = await factories.locator('option:not(:disabled)').allTextContents();
    assert(!selectable.some(label => /bilt/i.test(label)), 'A permitted factory without a report cannot appear as a turnover scope');
    await expect(factories.getByRole('option', {name:'Elios',exact:true})).toHaveCount(1);
    const historical = factories.getByRole('option', {name:/reviglass/i});
    await factories.selectOption(await historical.getAttribute('value'));
    await expect(detail).toContainText(amount.format(45));
    await expect(detail).toContainText(/15\/06\/2025/);
    await expect(detail).toContainText('Historique');
    const factory = factories.getByRole('option', { name: /view/i });
    await factories.selectOption(await factory.getAttribute('value'));
    await expect(detail).toContainText(amount.format(1080));
    await expect(detail).toContainText(/30\/11\/2026/);
    const randal = factories.getByRole('option', { name: /randal/i });
    await factories.selectOption(await randal.getAttribute('value'));
    await expect(detail).toContainText(amount.format(300.66));
    await expect(detail).toContainText(/25\/10\/2026/);
    await openClient(page, historicalId);
    await expect(factories).toHaveValue('reviglass');
    await expect(elios).toBeHidden();
    await expect(detail).toContainText(amount.format(99));
    await openClient(page, zeroId);
    await expect(elios).toHaveAttribute('aria-pressed', 'true');
    await expect(elios).toContainText(amount.format(0));
    await expect(factories).toHaveValue('elios-ceramica');
    await openClient(page, missingId);
    await expect(factories).toBeHidden();
    await expect(detail).toContainText('Aucun chiffre d’affaires disponible');
    await expect(slot).not.toContainText(amount.format(0));
    await expect(slot).not.toContainText(amount.format(1200.34));
    await page.evaluate(() => window.__crmTurnoverFixture.signOut());
    await expect(slot).toBeHidden();
    assert.deepEqual(errors, []);
    assert.equal(await page.evaluate(() => window.__crmTurnoverFixture.writes), 0);
    console.log(`PASS ${name}: Elios visible immediately, general total, factory selection, actual zero, missing data and sign-out`);
  } finally { await context.close(); }
}

async function checkUnverified(browser) {
  const { context, page, errors } = await openFixture(browser, { viewport: { width: 1440, height: 900 } }, { verified: false });
  try {
    await page.waitForFunction(() => window.__crmTurnoverFixture.verificationCount > 0);
    await expect(page.locator('#client-modal')).toBeHidden();
    const { reads, writes } = await page.evaluate(() => {
      const { reads, writes } = window.__crmTurnoverFixture; return { reads, writes };
    });
    assert(!reads.some(ref => /statistiques|turnover/.test(ref)), 'An account without the required verified claim requested turnover data');
    assert.equal(writes, 0);
    assert.deepEqual(errors, []);
    console.log('PASS compte sans rôle agent vérifié: aucun montant affiché ni lu');
  } finally { await context.close(); }
}

(async () => {
  const variants = [
    ['desktop', chromium, { viewport: { width: 1440, height: 900 } }],
    ['android', chromium, devices['Pixel 7']],
    ['iphone', webkit, devices['iPhone 13']]
  ];
  for (const [name, engine, options] of variants) {
    if (process.env.CRM_TURNOVER_QA_VARIANT && process.env.CRM_TURNOVER_QA_VARIANT !== name) continue;
    const browser = await engine.launch(engine === chromium ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {});
    try {
      if (name === 'desktop') await checkUnverified(browser);
      await checkVerified(browser, options, name);
    } finally { await browser.close(); }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
