const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { expect } = require('@playwright/test');
const { responseFor: anonymousCommercial } = require('./anonymous-commercial-fixture.cjs');

const root = path.resolve(__dirname, '../..');
const dist = path.join(root, 'studio-one/dist');
const site = 'https://leroyfactory.fr';
const studio = 'https://studio-one-beta-test-v2.vercel.app';
const endpoint = 'https://us-central1-le-roy-factory.cloudfunctions.net/eliosSamples';
const sessionToken = 'synthetic-project-menu-session';
const mime = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml'
};

function localAsset(directory, pathname) {
  const file = path.resolve(directory, '.' + pathname);
  if (!file.startsWith(directory + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return null;
  return { body: fs.readFileSync(file), contentType: mime[path.extname(file)] || 'application/octet-stream' };
}

async function stubRequests(context) {
  await context.addInitScript(token => {
    if (location.origin !== 'https://leroyfactory.fr') return;
    window.__LRF_PRO_SESSION_BRIDGE__ = true;
    window.LRF_PRO_SESSION = { restore: async () => {}, read: () => ({ sessionToken: token }) };
  }, sessionToken);
  await context.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    const pathname = decodeURIComponent(url.pathname);
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Cache-Control': 'no-store' };
    if (url.hostname === 'www.gstatic.com' && pathname.endsWith('/firebase-app.js')) {
      return route.fulfill({ body: 'export const getApps=()=>[{}],getApp=()=>({}),initializeApp=()=>({});', contentType: 'text/javascript', headers });
    }
    if (url.hostname === 'www.gstatic.com' && pathname.endsWith('/firebase-auth.js')) {
      return route.fulfill({ body: 'export const getAuth=()=>({currentUser:null,authStateReady:async()=>{}}),onIdTokenChanged=()=>()=>{};', contentType: 'text/javascript', headers });
    }
    if (url.href === endpoint) {
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      const body = request.postDataJSON();
      assert.equal(body.sessionToken, sessionToken);
      if (body.action === 'context') {
        return route.fulfill({ json: { success: true, owner: 'client:box-project-fixture', customer: {
          societe: 'Magasin de test', codeClient: 'LRF-QA-PROJET', name: 'Contact fictif', email: 'qa@example.invalid'
        } }, headers });
      }
      assert.equal(body.action, 'quote');
      return route.fulfill({ json: { success: true, quote: { subtotalHT: 123.45, incomplete: false, rows: body.items || [] } }, headers });
    }
    const commercial = anonymousCommercial(request.method(), pathname, request.postData());
    if (url.origin === studio && commercial) return route.fulfill(commercial);
    const asset = url.origin === studio ? localAsset(dist, pathname) : url.origin === site ?
      localAsset(root, pathname) || (pathname.startsWith('/review-studio/assets/') && localAsset(dist, pathname.slice('/review-studio'.length))) : null;
    if (asset) return route.fulfill({ ...asset, headers });
    if (url.origin === site && pathname === '/assets/js/agent-identity.mjs') {
      return route.fulfill({ body: 'export const verifiedAgentProfile=async()=>null;', contentType: 'text/javascript', headers });
    }
    return route.abort();
  });
}

async function storedProjects() {
  const request = indexedDB.open('lrf-elios-expo-v1', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('projects');
  const db = await new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    const read = db.transaction('projects').objectStore('projects').getAll();
    return await new Promise((resolve, reject) => {
      read.onsuccess = () => resolve(read.result.filter(record => record.kind === 'saved-box'));
      read.onerror = () => reject(read.error);
    });
  } finally {
    db.close();
  }
}

async function checkProjectMenu(browser, mobile) {
  const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 960 }, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce' });
  try {
    await stubRequests(context);
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(site + '/echantillons-elios.html?mode=box', { waitUntil: 'domcontentloaded' });
    await page.locator('#es-open-box').click();
    const iframe = page.locator('#es-box-frame');
    const box = iframe.contentFrame();
    const guide = box.locator('#elios-box-setup');
    const name = guide.getByRole('textbox', { name: 'Nom du projet', exact: true });
    const width = guide.locator('[name=width]');
    const projectMenu = box.locator('#project-menu');
    const mobileMenu = box.getByRole('dialog', { name: 'Options du box' });
    const confirmation = box.getByRole('dialog', { name: 'Nouveau projet', exact: true });
    const save = 'Sauvegarder le projet';
    const startNew = 'Nouveau projet';
    const first = 'Box entrée Élios';
    const second = 'Box galerie Tropical';
    const discarded = 'Modifications à abandonner';
    const unsaved = 'Box jamais sauvegardé';

    async function menuAction(label) {
      if (mobile && !await mobileMenu.isVisible()) await box.getByRole('button', { name: 'Ouvrir le menu du box' }).click();
      if (!await projectMenu.evaluate(menu => menu.open)) await projectMenu.locator('summary').click();
      return projectMenu.getByRole('button', { name: label, exact: true });
    }
    async function closeMobileMenu() {
      if (mobile && await mobileMenu.isVisible()) await mobileMenu.getByRole('button', { name: 'Fermer le menu' }).click();
    }
    async function waitForSavedProjects(count) {
      await expect.poll(async () => (await page.evaluate(storedProjects)).length, { timeout: 20000 }).toBe(count);
      return page.evaluate(storedProjects);
    }
    async function saveNamedProject(title, size, count) {
      await name.fill(title);
      await width.fill(String(size));
      await (await menuAction(save)).click();
      await expect(box.locator('#eb-project-status')).toContainText(`Projet « ${title} » sauvegardé.`, { timeout: 20000 });
      const projects = await waitForSavedProjects(count);
      await closeMobileMenu();
      const record = projects.find(project => project.title === title);
      assert(record, `The saved project ${title} has its user-entered name`);
      assert.equal(record.project.title, title);
      assert.equal(record.project.room.points[1][0], size);
      assert(await name.isVisible(), 'Saving an unfinished box stays in the scene');
      return record;
    }
    async function waitForFreshBox() {
      await expect(name).toHaveValue('', { timeout: 20000 });
      await expect(width).toHaveValue('240');
      await closeMobileMenu();
    }

    await name.waitFor({ timeout: 90000 });
    assert.equal(await name.inputValue(), '', 'The first setup asks for a real project name');
    const next = guide.locator('[data-next]');
    if (await next.isEnabled()) await next.click();
    assert(await name.isVisible(), 'An empty project name cannot advance the setup');
    await name.fill('   ');
    const blankSave = await menuAction(save);
    if (await blankSave.isEnabled()) await blankSave.click();
    await closeMobileMenu();
    assert.deepEqual(await page.evaluate(storedProjects), [], 'An unnamed box cannot become a saved project');

    const original = await saveNamedProject(first, 276, 1);
    await name.fill(discarded);
    await width.fill('311');
    await (await menuAction(startNew)).click();
    await confirmation.waitFor();
    assert.match(await confirmation.innerText(), /non sauvegard|pas sauvegard/i);
    await confirmation.getByRole('button', { name: 'Annuler', exact: true }).click();
    await closeMobileMenu();
    assert.equal(await name.inputValue(), discarded);
    assert.equal(await width.inputValue(), '311');

    await (await menuAction(startNew)).click();
    await confirmation.getByRole('button', { name: 'Créer le nouveau projet' }).click();
    await waitForFreshBox();
    assert.deepEqual((await page.evaluate(storedProjects)).map(project => [project.id, project.title]), [[original.id, first]]);

    const newRecord = await saveNamedProject(second, 294, 2);
    assert.notEqual(newRecord.id, original.id);
    await (await menuAction(startNew)).click();
    await waitForFreshBox();
    await expect(confirmation, 'A saved box can go straight to a fresh setup').toBeHidden();

    await name.fill(unsaved);
    await width.fill('306');
    await (await menuAction(startNew)).click();
    await confirmation.getByRole('button', { name: 'Créer le nouveau projet' }).click();
    await waitForFreshBox();
    assert.deepEqual((await page.evaluate(storedProjects)).map(project => project.title).sort(), [first, second].sort());

    await page.locator('#es-close-box').click();
    await page.locator('#es-box-projects').click();
    const list = page.locator('#es-projects-dialog');
    const firstCard = list.locator('.es-project-card').filter({ has: page.getByRole('heading', { name: first, exact: true }) });
    await list.getByRole('heading', { name: second, exact: true }).waitFor();
    assert.equal(await list.getByRole('heading', { name: discarded, exact: true }).count(), 0);
    assert.equal(await list.getByRole('heading', { name: unsaved, exact: true }).count(), 0);
    await firstCard.getByRole('button', { name: 'Reprendre', exact: true }).click();
    await expect(name).toHaveValue(first, { timeout: 20000 });
    await expect(width).toHaveValue('276');
    assert.deepEqual((await page.evaluate(storedProjects)).map(project => project.title).sort(), [first, second].sort());
    assert.deepEqual(errors, []);
    console.log(`${mobile ? '390 px mobile' : '1440 px desktop'}: required name, independent saves, discard/cancel and saved project resume passed`);
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (const mobile of [false, true]) await checkProjectMenu(browser, mobile);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
