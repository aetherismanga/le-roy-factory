// Run after building both workspaces: node tests/randal-guided-vessel-selection.browser.cjs
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

async function checkConfigurator(browser, application) {
  const dist = path.resolve(__dirname, '..', application, 'dist');
  const origin = 'http://127.0.0.1:4173';
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    await context.route(origin + '/**', async route => {
      const { pathname } = new URL(route.request().url());
      if (pathname.startsWith('/api/')) return route.fulfill({ json: { client: null } });
      const file = path.resolve(dist, '.' + pathname);
      assert(file.startsWith(dist + path.sep));
      await route.fulfill({ path: file });
    });
    await context.route('https://**', route => route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin + '/index.html?view=configure&step=1');
    await page.locator('[data-width="120"]').click();
    await page.locator('#next').click();
    for (const [top, blockStorage] of [['neris', false], ['torne', true]]) {
      await page.locator('[data-choice="tampa"]').click();
      await page.locator('#basinLayout').selectOption('double');
      if (blockStorage) {
        await page.evaluate(() => {
          const setItem = Storage.prototype.setItem;
          Storage.prototype.setItem = function (key, value) {
            if (this === localStorage) throw new DOMException('Storage full', 'QuotaExceededError');
            return setItem.call(this, key, value);
          };
        });
      }
      const choice = page.locator('[data-choice="' + top + '"]');
      await choice.click();
      assert.equal(await choice.getAttribute('aria-pressed'), 'true');
      const items = JSON.parse(await page.locator('#preview-canvas').getAttribute('data-configuration'));
      const { settings } = items.find(item => item.type === 'cabinet');
      assert.deepEqual([settings.width, settings.top, settings.basinLayout], [120, top, 'center']);
      assert((await page.locator('#estimate-lines').innerText()).toLowerCase().includes('vasque ' + top));
      await page.locator('#preview-canvas canvas').waitFor();
      await page.locator('#preview-status').waitFor({ state: 'hidden' });
      if (blockStorage) assert.match(await page.locator('#form-status').innerText(), /stockage/i);
    }
    await page.locator('#next').click();
    await page.locator('#previous').click();
    assert.equal(await page.locator('[data-choice="torne"]').getAttribute('aria-pressed'), 'true');
    assert.deepEqual(errors, []);
    console.log(application + ' – sélection, aperçu et devis vérifiés avec et sans sauvegarde locale.');
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.STUDIO_CHROMIUM,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });
  try {
    for (const application of ['studio-one', 'randal-general']) await checkConfigurator(browser, application);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
