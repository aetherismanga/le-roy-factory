'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium, webkit, devices, expect } = require('@playwright/test');
const { buildQuote } = require('../functions/elios-samples-core.cjs');

const root = path.resolve(__dirname, '..');
const origin = 'https://elios-samples.invalid';
const catalogue = require('../assets/data/elios-samples.json');
const api = 'https://us-central1-le-roy-factory.cloudfunctions.net/eliosSamples';
const mimes = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml'
};

async function openSamples(context) {
  const quotes = [];
  const calls = [];
  const cors = {
    'access-control-allow-origin': origin,
    'access-control-allow-headers': 'content-type',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-expose-headers': 'x-lrf-elios-catalogue-version',
    'x-lrf-elios-catalogue-version': catalogue.version
  };

  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.href === api) {
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      const body = request.postDataJSON();
      calls.push(body.action);
      if (body.action === 'context') {
        return route.fulfill({ headers: cors, json: {
          success: true, isAgent: false, owner: 'client:base-smoke-test',
          customer: { codeClient: 'LRF-12345', societe: 'Magasin de test' }
        } });
      }
      if (body.action === 'quote') {
        quotes.push(body.items);
        return route.fulfill({ headers: cors, json: { success: true, quote: buildQuote(body.items, catalogue) } });
      }
      return route.fulfill({ status: 403, headers: cors, json: { error: 'Cette vérification ne prépare et n’envoie aucune demande.' } });
    }
    if (url.origin === 'https://www.gstatic.com' && url.pathname.endsWith('/firebase-app.js')) {
      return route.fulfill({ contentType: 'text/javascript', body: 'export const getApps=()=>[], getApp=()=>({}), initializeApp=()=>({});' });
    }
    if (url.origin === 'https://www.gstatic.com' && url.pathname.endsWith('/firebase-auth.js')) {
      return route.fulfill({ contentType: 'text/javascript', body: 'export const getAuth=()=>({currentUser:null,authStateReady:async()=>{}}); export const onIdTokenChanged=(_,fn)=>queueMicrotask(fn);' });
    }
    if (url.origin !== origin || request.method() !== 'GET') return route.abort('blockedbyclient');
    if (url.pathname === '/assets/js/pro-session-bridge.js') {
      return route.fulfill({ contentType: 'text/javascript', body: 'window.LRF_PRO_SESSION={read:()=>({sessionToken:"test-socles"}),restore:async()=>{}};' });
    }
    if (url.pathname === '/assets/js/agent-identity.mjs') {
      return route.fulfill({ contentType: 'text/javascript', body: 'export async function verifiedAgentProfile(){return null;}' });
    }
    const file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
    if (!file.startsWith(root + path.sep)) return route.abort('blockedbyclient');
    try {
      return route.fulfill({ contentType: mimes[path.extname(file)] || 'application/octet-stream', body: await fs.readFile(file) });
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return route.fulfill({ status: 404 });
    }
  });

  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${origin}/echantillons-elios.html`);
  await expect(page.locator('#es-workspace')).toBeVisible();
  await page.locator('[data-mode="merchandising"]').click();
  return { page, errors, calls, quotes };
}

async function chooseReference(page, reference) {
  await page.locator('#es-search').fill(reference);
  const card = page.locator('#es-grid .es-card').filter({ hasText: `Réf. ${reference}` });
  await card.locator('.es-add').click();
  await expect(page.locator('#es-merch-dialog')).toBeVisible();
  const option = page.locator(`#es-merch-options [value="${reference}"]`);
  await option.check();
}

async function checkPhoto(image) {
  await expect(image).toBeVisible();
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate(node => node.complete && node.naturalWidth >= 100 && node.naturalHeight >= 80)).toBe(true);
  return image.getAttribute('src');
}

async function verify(context) {
  const { page, errors, calls, quotes } = await openSamples(context);
  const base = page.locator('#es-merch-base');
  const panel = page.locator('#es-merch-base-panel');
  const image = page.locator('#es-merch-base-image');

  await chooseReference(page, 'EDNS01');
  await expect(panel).toBeVisible();
  await expect(base).toHaveValue('');
  const options = await base.locator('option').evaluateAll(list => list.map(option => ({ value: option.value, label: option.label })));
  assert.deepEqual(options.map(option => option.value).sort(), ['', 'E99127', 'E99159']);
  for (const option of options.filter(item => item.value)) {
    assert.match(option.label, new RegExp(option.value));
    assert.match(option.label, /socle|présentoir|support/i);
    assert.doesNotMatch(option.label, /base per esterni|generic display|modulari/i);
  }

  await base.selectOption('E99127');
  const firstPhoto = await checkPhoto(image);
  await base.selectOption('E99159');
  assert.notEqual(await checkPhoto(image), firstPhoto);
  await base.selectOption('E99127');
  await page.locator('#es-merch-base-quantity').fill('2');
  await page.locator('#es-merch-form button[type=submit], #es-merch-add').first().click();
  await expect(page.locator('#es-merch-dialog')).toBeHidden();
  const cart = page.locator('#es-cart');
  await expect(cart).toContainText('EDNS01');
  await expect(cart).toContainText('E99127');
  await expect(cart).not.toContainText('E99113');

  await chooseReference(page, 'ERMA06');
  await expect(panel).toBeVisible();
  assert.deepEqual(await base.locator('option').evaluateAll(list => list.map(option => option.value)), ['', 'E99113']);
  await base.selectOption('E99113');
  await checkPhoto(image);
  await page.locator('#es-merch-options [value="ERMA08"]').check();
  await expect(panel).toBeHidden();
  await expect(base).toHaveValue('');
  await page.locator('#es-merch-dialog .es-dialog-back').click();

  await page.locator('#es-review').click();
  await expect(page.locator('#es-print')).toBeEnabled();
  assert.deepEqual(quotes.at(-1), [
    { type: 'merchandising', key: 'EDNS01', quantity: 1 },
    { type: 'merchandising', key: 'E99127', quantity: 2 }
  ]);
  assert.deepEqual([...new Set(calls)].sort(), ['context','quote']);
  assert.deepEqual(errors, []);
}

async function main() {
  for (const [name, engine, device] of [['Android', chromium, devices['Pixel 7']], ['iPhone', webkit, devices['iPhone 13']]]) {
    const executablePath = engine === chromium ? process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH : undefined;
    const browser = await engine.launch({ executablePath });
    try {
      const context = await browser.newContext({ ...device, serviceWorkers: 'block' });
      await verify(context);
      console.log(`PASS ${name} · socles compatibles, photos réelles, références et panier`);
    } finally { await browser.close(); }
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
