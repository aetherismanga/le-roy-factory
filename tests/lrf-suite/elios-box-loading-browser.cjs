const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');
const { expect } = require('@playwright/test');
const { responseFor: anonymousCommercial } = require('./anonymous-commercial-fixture.cjs');

const root = path.resolve(__dirname, '../..');
const dist = path.join(root, 'studio-one/dist');
const site = 'https://leroyfactory.fr';
const studio = 'https://studio-one-beta-test-v2.vercel.app';
const endpoint = 'https://us-central1-le-roy-factory.cloudfunctions.net/eliosSamples';
const sessionToken = 'synthetic-box-loading-session';
const permissionError = 'L’accès Elios n’est pas activé pour ce compte.';
const mime = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp'
};

function localAsset(directory, pathname) {
  const file = path.resolve(directory, '.' + pathname);
  if (!file.startsWith(directory + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return null;
  return { body: fs.readFileSync(file), contentType: mime[path.extname(file)] || 'application/octet-stream' };
}

function pause() {
  let release;
  const ready = new Promise(resolve => { release = resolve; });
  return { hits: 0, release, async wait() { this.hits++; await ready; } };
}

async function stubRequests(context, fixture) {
  await context.addInitScript(token => {
    if (location.origin !== 'https://leroyfactory.fr') return;
    window.__LRF_PRO_SESSION_BRIDGE__ = true;
    window.LRF_PRO_SESSION = { restore: async () => {}, read: () => ({ sessionToken: token }) };
    window.addEventListener('message', event => {
      if (!window.holdNewBox || event.data?.type !== 'lrf-elios-box-new') return;
      event.stopImmediatePropagation();
      window.deferredNewBox = new MessageEvent('message', { source: event.source, origin: event.origin, data: event.data });
    });
  }, sessionToken);
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.protocol === 'blob:' || url.protocol === 'data:') return route.continue();
    const pathname = decodeURIComponent(url.pathname);
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Cache-Control': 'no-store' };
    const js = body => route.fulfill({ contentType: 'text/javascript', body, headers });
    if (url.hostname === 'www.gstatic.com' && pathname.endsWith('/firebase-app.js')) {
      return js('export const getApps=()=>[{}],getApp=()=>({}),initializeApp=()=>({});');
    }
    if (url.hostname === 'www.gstatic.com' && pathname.endsWith('/firebase-auth.js')) {
      return js('export const getAuth=()=>({currentUser:null,authStateReady:async()=>{}}),onIdTokenChanged=()=>()=>{};');
    }
    if (url.href === endpoint) {
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      const body = request.postDataJSON();
      assert.equal(body.sessionToken, sessionToken);
      if (body.action === 'context') {
        const fromBox = request.frame().url().startsWith(studio + '/');
        if (fromBox) {
          await fixture.contextPause?.wait();
          if (fixture.contextStatus !== 200) {
            const error = fixture.contextStatus === 403 ? permissionError : undefined;
            return route.fulfill({ status: fixture.contextStatus, json: { success: false, error }, headers });
          }
        }
        return route.fulfill({ json: { success: true, owner: 'client:box-loading-fixture', customer: {
          codeClient: 'LRF-QA-CHARGEMENT', societe: 'Magasin fictif', name: 'Contact fictif', email: 'qa@example.invalid'
        } }, headers });
      }
      assert.equal(body.action, 'quote', 'The fixture never sends an order');
      return route.fulfill({ json: { success: true, quote: { subtotalHT: 50, rows: body.items || [] } }, headers });
    }
    const commercial = anonymousCommercial(request.method(), pathname, request.postData());
    if (url.origin === studio && commercial) return route.fulfill(commercial);
    if (url.origin === studio && pathname === '/elios-box.js') await fixture.bootPause.wait();
    const asset = url.origin === studio ? localAsset(dist, pathname) : url.origin === site ?
      localAsset(root, pathname) || (pathname.startsWith('/review-studio/assets/') && localAsset(dist, pathname.slice('/review-studio'.length))) : null;
    if (asset) return route.fulfill({ ...asset, headers });
    if (url.origin === site && pathname === '/assets/js/agent-identity.mjs') return js('export const verifiedAgentProfile=async()=>null;');
    return route.abort();
  });
}

async function checkLoading(browser, name, device) {
  const context = await browser.newContext({ ...device, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
  const fixture = { bootPause: pause(), contextPause: pause(), contextStatus: 200 };
  try {
    await stubRequests(context, fixture);
    const page = await context.newPage();
    page.setDefaultTimeout(25000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(site + '/echantillons-elios.html?mode=box', { waitUntil: 'domcontentloaded' });
    const open = page.locator('#es-open-box');
    const box = page.frameLocator('#es-box-frame');
    const gate = box.locator('#elios-box-auth');
    const progress = gate.locator('#eb-box-progress');
    const login = gate.locator('#eb-box-login');
    const retry = gate.locator('#eb-box-retry');
    const mascot = gate.locator('#eb-box-chameleon');
    const nameField = box.locator('#elios-box-setup').getByRole('textbox', { name: 'Nom du projet', exact: true });
    const send = type => page.evaluate(({ type, studio, sessionToken }) => {
      document.querySelector('#es-box-frame').contentWindow.postMessage({ type, sessionToken }, studio);
    }, { type, studio, sessionToken });
    const loading = async () => {
      await expect(gate).toBeVisible();
      await expect(gate).toHaveAttribute('data-state', 'loading');
      await expect(progress).toBeVisible();
      await expect(progress).toHaveAttribute('role', 'progressbar');
      await expect(login).toBeHidden();
      await expect(retry).toBeHidden();
      await expect(mascot).toBeVisible();
      await expect.poll(() => mascot.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
    };

    await open.tap();
    await loading();
    const firstPosition = (await mascot.boundingBox()).x;
    await expect.poll(async () => Math.abs((await mascot.boundingBox()).x - firstPosition)).toBeGreaterThan(1);
    await expect.poll(() => fixture.bootPause.hits).toBe(1);
    assert.equal(await box.locator('body').evaluate(() => !!window.studioOnePrototype), false, 'The static loader shows before the atelier starts');
    fixture.bootPause.release();
    await expect.poll(() => fixture.contextPause.hits, { timeout: 90000 }).toBeGreaterThan(0);
    await loading();
    await expect(box.locator('#atelier')).toBeHidden();
    fixture.contextPause.release();
    await expect(gate).toBeHidden();
    await expect(nameField).toBeVisible();

    await nameField.fill('Box caméléon test');
    await page.locator('#es-close-box').tap();
    await expect(open).toHaveText('Reprendre mon box expo');
    fixture.contextPause = pause();
    fixture.contextStatus = 503;
    await open.tap();
    await expect.poll(() => fixture.contextPause.hits).toBeGreaterThan(0);
    await loading();
    assert.equal(fixture.bootPause.hits, 1, 'Reopening also shows a loader in the reused iframe');
    fixture.contextPause.release();
    await expect(retry).toBeVisible();
    await expect(login).toBeHidden();
    await expect(progress).toBeHidden();
    fixture.contextStatus = 200;
    await retry.tap();
    await expect(gate).toBeHidden();
    await expect(nameField).toHaveValue('Box caméléon test');

    await page.evaluate(() => { window.holdNewBox = true; });
    await box.getByRole('button', { name: 'Ouvrir le menu du box' }).tap();
    await box.locator('#project-menu summary').tap();
    await box.getByRole('button', { name: 'Nouveau projet', exact: true }).tap();
    await box.getByRole('button', { name: 'Créer le nouveau projet', exact: true }).tap();
    await expect.poll(() => page.evaluate(() => Boolean(window.deferredNewBox))).toBe(true);
    await loading();
    await page.evaluate(() => { window.holdNewBox = false; window.dispatchEvent(window.deferredNewBox); });
    await expect(gate).toBeHidden();
    await expect(nameField).toHaveValue('');

    fixture.contextStatus = 401;
    await send('lrf-configurator-session');
    await expect(login).toBeVisible();
    await expect(progress).toBeHidden();
    await expect(retry).toBeHidden();
    fixture.contextStatus = 200;
    await send('lrf-configurator-session');
    await expect(gate).toBeHidden();

    fixture.contextStatus = 403;
    await send('lrf-configurator-session');
    await expect(gate.getByRole('status')).toHaveText(permissionError);
    await expect(retry).toBeVisible();
    await expect(login).toBeHidden();
    await expect(progress).toBeHidden();
    fixture.contextStatus = 200;
    await retry.tap();
    await expect(gate).toBeHidden();

    await send('lrf-configurator-session-absent');
    await expect(login).toBeVisible();
    await expect(progress).toBeHidden();
    await expect(box.locator('#atelier')).toBeHidden();
    assert.deepEqual(errors, []);
    console.log(`PASS ${name}: caméléon avant le démarrage, création, reprise, session absente, accès refusé et rétablissement après une panne`);
  } finally {
    fixture.bootPause.release();
    fixture.contextPause.release();
    await context.close();
  }
}

(async () => {
  const variants = [['android', chromium, devices['Pixel 7']], ['iphone', webkit, devices['iPhone 13']]];
  for (const [name, engine, device] of variants) {
    if (process.env.ELIOS_BOX_LOADING_QA_VARIANT && process.env.ELIOS_BOX_LOADING_QA_VARIANT !== name) continue;
    const browser = await engine.launch(engine === chromium ? {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    } : {});
    try { await checkLoading(browser, name, device); }
    finally { await browser.close(); }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
