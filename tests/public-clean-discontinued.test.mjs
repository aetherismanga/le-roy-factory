import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
const path = name => new URL('../' + name, import.meta.url);
const read = name => readFileSync(path(name), 'utf8');

test('home removes both expired Black Friday placements, not other offers or BILT', () => {
  const page = read('index.html');
  assert.doesNotMatch(page, /data-bilt-black-friday|Black Friday BILT|bilt-black-friday-home|bilt-talox-home/iu);
  assert.match(page, /class="viewlots26-desktop"/);
  assert.match(page, /class="elios-rentree-desktop"/);
  assert.match(page, /class="elios-rentree-mobile"/);
  assert.match(page, /href="bilt-talox-kit\.html"/);
  assert.match(read('catalogues.html'), /<h3>Bilt<\/h3>/);
  assert.ok(existsSync(path('commande-bilt.html')));
});

test('old Cersaie news is unpublished without unpublishing a distinct promo', () => {
  assert.ok(!existsSync(path('actualite-cersaie.html')));
  assert.ok(existsSync(path('promo-cersaie.html')));
  for (const name of ['index.html','catalogues.html','assets/js/premium-public-theme.js','sitemap.xml','scripts/update-seo-sitemap.py']) {
    assert.doesNotMatch(read(name), /actualite-cersaie\.html/, name);
  }
  assert.match(read('sw.js'), /url\.pathname===['"]\/actualite-cersaie\.html['"]/);
});
