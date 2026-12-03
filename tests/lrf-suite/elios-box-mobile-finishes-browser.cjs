const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');
const { expect } = require('@playwright/test');
const { responseFor: anonymousCommercial } = require('./anonymous-commercial-fixture.cjs');
const { products } = require('../../shared/lrf-3d/commercial-surfaces.json');

const root = path.resolve(__dirname, '../..');
const dist = path.join(root, 'studio-one/dist');
const site = 'https://leroyfactory.fr';
const studio = 'https://studio-one-beta-test-v2.vercel.app';
const endpoint = 'https://us-central1-le-roy-factory.cloudfunctions.net/eliosSamples';
const owner = 'client:mobile-finishes-fixture';
const token = 'synthetic-mobile-finishes';
const mime = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp'
};

function localAsset(directory, pathname) {
  const file = path.resolve(directory, '.' + pathname);
  if (!file.startsWith(directory + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return null;
  return { body: fs.readFileSync(file), contentType: mime[path.extname(file)] || 'application/octet-stream' };
}

async function stubRequests(context) {
  await context.addInitScript(sessionToken => {
    if (location.origin !== 'https://leroyfactory.fr') return;
    window.__LRF_PRO_SESSION_BRIDGE__ = true;
    window.LRF_PRO_SESSION = { restore: async () => {}, read: () => ({ sessionToken }) };
  }, token);
  await context.route('**/*', route => {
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
      assert.equal(body.sessionToken, token);
      if (body.action === 'context') {
        return route.fulfill({ json: { success: true, owner, customer: { codeClient: 'LRF-TEST', societe: 'Magasin fictif', name: 'Contact fictif', email: 'qa@example.invalid' } }, headers });
      }
      assert.equal(body.action, 'quote', 'This fixture must never send an order');
      return route.fulfill({ json: { success: true, quote: { subtotalHT: 50, rows: body.items || [] } }, headers });
    }
    const commercial = anonymousCommercial(request.method(), pathname, request.postData());
    if (url.origin === studio && commercial) return route.fulfill(commercial);
    const asset = url.origin === studio ? localAsset(dist, pathname) : url.origin === site ?
      localAsset(root, pathname) || (pathname.startsWith('/review-studio/assets/') && localAsset(dist, pathname.slice('/review-studio'.length))) : null;
    if (asset) return route.fulfill({ ...asset, headers });
    if (url.origin === site && pathname === '/assets/js/agent-identity.mjs') return js('export const verifiedAgentProfile=async()=>null;');
    return route.abort();
  });
}

async function preparedProject() {
  const { exhibitionProject } = await import('../../studio-one/elios-box/box-setup.js');
  const floor = products.find(p => p.collection === 'Creta' && p.colorId === 'caramello' && p.format === '60x120' && p.packVerified);
  const wall = products.find(p => p.collection === 'Creta' && p.colorId === 'avena' && p.format === '60x60' && p.packVerified);
  assert(floor && wall);
  const project = exhibitionProject({ count: 1, width: 240, depth: 200, height1: 240, loss: 10 },
    { floor: floor.key, walls: [wall.key] }, { title: 'Box mobile · finitions' });
  project.room.expoComplete = true;
  return project;
}

async function openPreparedBox(page, project) {
  const url = site + '/echantillons-elios.html?mode=box';
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.locator('#es-workspace').waitFor();
  await page.evaluate(async ({ owner, project }) => {
    const { boxStore, boxDraftKey } = await import('/assets/js/elios-samples-core.mjs');
    const id = boxDraftKey(owner);
    await boxStore('put', id, { id, owner, project, title: project.title });
  }, { owner, project });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Reprendre mon box expo', exact: true }).tap();
  const box = page.frameLocator('#es-box-frame');
  await box.locator('#atelier').waitFor({ timeout: 90000 });
  await expect.poll(() => box.locator('body').evaluate(() => window.studioOnePrototype?.exportProject().room.expoComplete === true)).toBe(true);
  return box;
}

async function measureEditor(editor, { landscape = false, settingsExpanded = false } = {}) {
  const layout = await editor.evaluate(panel => {
    const bounds = node => {
      const { x, y, width, height, right, bottom } = node.getBoundingClientRect();
      return { x, y, width, height, right, bottom };
    };
    const scene = document.querySelector('#scene');
    const viewer = document.querySelector('#viewer');
    const settings = document.querySelector('#settings');
    return { parent: panel.parentElement.id, editor: bounds(panel), viewer: bounds(viewer), settings: bounds(settings), workspace: bounds(document.querySelector('#atelier')),
      canvas: bounds(scene), horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 1 };
  });
  assert.equal(layout.parent, 'settings');
  assert.equal(layout.horizontalOverflow, false);
  assert(Math.abs(layout.canvas.width - layout.viewer.width) <= 2 && Math.abs(layout.canvas.height - layout.viewer.height) <= 2, JSON.stringify(layout));
  if (landscape) {
    assert(layout.viewer.right <= layout.settings.x + 2, JSON.stringify(layout));
    assert(layout.settings.width >= 220 && layout.viewer.width >= 190, JSON.stringify(layout));
  } else {
    assert(layout.viewer.bottom <= layout.settings.y + 2, JSON.stringify(layout));
    assert(layout.viewer.height >= layout.workspace.height * (settingsExpanded ? 0.32 : 0.52), JSON.stringify(layout));
    assert(layout.settings.height >= 115, JSON.stringify(layout));
  }
  return layout;
}

async function touchField(field) {
  await field.scrollIntoViewIfNeeded();
  const appearance = await field.evaluate(input => ({ height: input.getBoundingClientRect().height, size: parseFloat(getComputedStyle(input).fontSize) }));
  assert(appearance.height >= 43.5 && appearance.size >= 16, JSON.stringify(appearance));
  await field.tap();
  await expect(field).toBeFocused();
}

async function openWorkspace(box, workspace) {
  await box.getByRole('button', { name: 'Ouvrir le menu du box' }).tap();
  await box.locator(`.workspace-nav [data-workspace=${workspace}]`).tap();
  await expect(box.locator('#settings')).toHaveAttribute('data-workspace', workspace);
}

async function checkFinishes(browser, name, device) {
  const context = await browser.newContext({ ...device, reducedMotion: 'reduce', deviceScaleFactor: 1 });
  try {
    await stubRequests(context);
    const page = await context.newPage();
    page.setDefaultTimeout(18000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const box = await openPreparedBox(page, await preparedProject());
    const app = box.locator('body');
    const layout = box.locator('#calepinage-editor');
    const panel = box.locator('#settings');
    const viewer = box.locator('#viewer');
    const scene = box.locator('#scene');
    const tools = box.locator('#eb-mobile-tools');
    const resize = async viewport => {
      await page.setViewportSize(viewport);
      await expect.poll(async () => {
        const inner = await app.evaluate(() => [innerWidth, innerHeight]);
        return { width: inner[0], height: inner[1], fits: inner[0] <= viewport.width + 1 && inner[1] <= viewport.height && inner[1] > viewport.height - 90 };
      }, { message: `The embedded viewport follows ${viewport.width}×${viewport.height} after rotation or resize` }).toMatchObject({ fits: true });
    };

    await tools.getByRole('button', { name: 'Calepinage du mur', exact: true }).tap();
    await expect(layout).toHaveAttribute('data-kind', 'wall');
    const split = await measureEditor(layout);
    if (process.env.ELIOS_BOX_QA_SCREENSHOTS) {
      const directory = path.join(root, 'reports/lrf-suite/elios-box');
      fs.mkdirSync(directory, { recursive: true });
      await page.screenshot({ path: path.join(directory, `mobile-calepinage-${name}.png`) });
    }
    const joints = layout.locator('[name=groutWidth]');
    await touchField(joints);
    await joints.fill('4');
    await expect.poll(() => app.evaluate(() => studioOnePrototype.exportProject().layouts.walls[0].groutWidth)).toBe(4);
    const advanced = layout.locator('#calepinage-advanced');
    await expect(advanced.locator('[name=x]')).toBeHidden();
    await advanced.locator('summary').tap();
    await touchField(advanced.locator('[name=x]'));
    await advanced.locator('[name=x]').fill('8');
    await expect.poll(() => app.evaluate(() => studioOnePrototype.exportProject().layouts.walls[0].x)).toBe(8);

    const expand = box.getByRole('button', { name: /Agrandir le box/ });
    await expand.tap();
    await expect.poll(async () => (await viewer.boundingBox()).height).toBeGreaterThan(split.viewer.height * 1.25);
    await expect(panel).toBeHidden();
    await box.getByRole('button', { name: /Afficher les réglages/ }).tap();
    await expect(layout.locator('[name=x]')).toHaveValue('8');
    await measureEditor(layout);

    await box.getByRole('button', { name: 'Agrandir les réglages', exact: true }).tap();
    const tallerEditor = await measureEditor(layout, { settingsExpanded: true });
    assert(tallerEditor.settings.height > split.settings.height && tallerEditor.viewer.height >= 135);
    await box.getByRole('button', { name: 'Vue partagée', exact: true }).tap();

    await resize({ width: device.viewport.height, height: 390 });
    await measureEditor(layout, { landscape: true });
    await expect(layout.locator('[name=x]')).toHaveValue('8');
    await resize({ width: 320, height: 568 });
    await measureEditor(layout);
    await resize(device.viewport);
    await layout.getByRole('button', { name: 'Fermer le calepinage' }).tap();
    await expect(layout).toBeHidden();
    await tools.getByRole('button', { name: 'Calepinage du sol', exact: true }).tap();
    await expect(layout).toHaveAttribute('data-kind', 'floor');
    await measureEditor(layout);
    await layout.locator('[name=direction]').selectOption('vertical');
    await expect.poll(() => app.evaluate(() => studioOnePrototype.exportProject().layouts.floor.direction)).toBe('vertical');
    await layout.getByRole('button', { name: 'Terminer' }).tap();
    await expect(layout).toBeHidden();

    await openWorkspace(box, 'finishes');
    await tools.getByRole('button', { name: 'Revêtement du mur', exact: true }).tap();
    const inspector = panel.locator('#object-editor');
    await inspector.getByRole('button', { name: 'Ajouter une niche' }).waitFor();
    await measureEditor(inspector);
    await inspector.getByRole('button', { name: 'Ajouter une niche' }).tap();
    const placement = await scene.boundingBox();
    await page.touchscreen.tap(placement.x + placement.width / 2, placement.y + placement.height / 2);
    const niche = panel.locator('#renovation-dialog[open]');
    await niche.getByRole('heading', { name: 'Niche', exact: true }).waitFor();
    await expect(inspector).toBeHidden();
    await measureEditor(niche);
    const width = niche.locator('[name=width]');
    await touchField(width);
    await width.fill('84');
    await expect.poll(() => app.evaluate(() => studioOnePrototype.exportProject().room.niches?.[0]?.width)).toBe(84);
    await expect.poll(() => app.evaluate(() => studioOnePrototype.renovation().getDiagnostics().niches.some(face => face.part === 'back' && Math.abs(face.width - 0.84) < 1e-8))).toBe(true);
    assert.deepEqual(errors, []);
    console.log(`PASS ${name}: wall/floor layout, scene enlargement, orientation, usable controls, and live niche editing`);
  } finally {
    await context.close();
  }
}

(async () => {
  const variants = [['android', chromium, devices['Pixel 7']], ['iphone', webkit, devices['iPhone 13']]];
  for (const [name, engine, device] of variants) {
    if (process.env.ELIOS_BOX_FINISHES_QA_VARIANT && process.env.ELIOS_BOX_FINISHES_QA_VARIANT !== name) continue;
    const browser = await engine.launch(engine === chromium ? {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    } : {});
    try { await checkFinishes(browser, name, device); }
    finally { await browser.close(); }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
