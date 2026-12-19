const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {loadCatalogue,root} = require('../scripts/view-public-source.cjs');
const {window:w} = loadCatalogue();
const read = file => fs.readFileSync(path.join(root,file),'utf8');
for (const name of ['biopietra-pallets','elios-pallets','r11-pallets']) {
  vm.runInNewContext(read('assets/js/'+name+'.js'),{window:w});
}
const {capacity,card,viewRow,viewRows,viewCard} = w.LRFPallets;
const find = slug => w.VIEW_CATALOGUE.find(p=>p.slug===slug);

test('COCO R10 et R11, Light et Beige ont la même palette',()=>{
  const coco=find('coco');
  assert.equal(viewRows(coco).length,1);
  const codes=[];
  for(const v of coco.variants) {
    codes.push(...Object.values(v.refs));
    assert.equal(capacity(viewRow(v)), '48 cartons · 57,60 m²');
    assert.equal(v.pack.m2Box, 1.2);
    assert.equal(v.pack.pcsBox, 5);
  }
  assert.deepEqual(codes.sort(),['VCC4610L','VCC4610LS','VCC4620L','VCC4620LS']);
});

test('VIEW, la fiche et le calculateur partagent les mêmes quantités',()=>{
  for (const product of w.VIEW_CATALOGUE) {
    const html = read('view-'+product.slug+'.html');
    for (const v of product.variants) {
      const expected=capacity(viewRow(v));
      assert.ok(viewCard(product).includes(expected),v.key);
      assert.ok(html.includes('<dd>'+expected+'</dd>'),v.key);
      if(v.key==='corso-modulo') {
        assert.match(expected,/séparément/);
        continue;
      }
      const p=v.pack;
      assert.ok(p.m2Pallet>0,v.key);
      assert.ok(Math.abs((p.boxesPallet*p.m2Box || p.piecesPallet*p.m2Piece)-p.m2Pallet)<1e-6,v.key);
    }
  }
  assert.match(viewCard(find('bigsize')),/9 dalles · 25,92 m²/);
  assert.match(viewCard(find('tibur')),/Carbon<\/span><strong>48 cartons · 51,84 m²/);
  assert.match(viewCard(find('tibur')),/Almond \/ Silver<\/span><strong>45 cartons · 48,60 m²/);
});

test('Aucune quantité fictive et conservation des unités',()=>{
  assert.equal(capacity({}), 'Sur demande');
  assert.equal(capacity({m2Box:1.2}), 'Sur demande');
  assert.equal(capacity({m2Box:1.5,m2:81}), '54 cartons · 81,00 m²');
  assert.equal(capacity({m2Box:2.05,m2:123}), '60 cartons · 123,00 m²');
  assert.equal(capacity({m2Box:2,m2:45}), '45,00 m²');
  assert.equal(capacity({boxes:12,m2Box:1.25,unit:'ml'}), '12 cartons · 15,00 ml');
  assert.equal(capacity({boxes:48,piecesBox:8}), '48 cartons · 384 pièces');
  assert.equal(capacity({boxes:60}), '60 cartons');
  assert.ok(!card([{label:'<b>test</b>'}]).includes('<b>'));
});

test('ELIOS, BIOPIETRA, La Fenice et références extérieures',async()=>{
  assert.equal(capacity(w.ELIOS_PALLETS_BY_SKU['03V6A20']),'32 cartons · 46,08 m²');
  const acropoli=JSON.parse(read('assets/data/biopietra-catalogue.json')).collections.find(c=>c.slug==='acropoli');
  assert.match(w.LRFBiopietraPallets.card(acropoli),/24 cartons · 24,00 m².*40 cartons · 40,00 ml/);
  const {palletRows}=await import('../assets/js/fenice-pallets.mjs');
  const entries=JSON.parse(read('assets/data/fenice-packaging.json')).entries;
  const tile=entries.find(x=>x.collectionSlug==='amazing' && x.kind==='tile' && x.format==='60x120');
  assert.equal(capacity(palletRows([tile])[0]),'35 cartons · 50,40 m²');
  assert.equal(capacity(palletRows([{...tile,areaPerBox:99}])[0]),'Sur demande');
  assert.equal(capacity(w.R11_PALLETS['fenice-amazing-60-120-roccia-r11-antracite-Carreau']),'35 cartons · 50,40 m²');
});
