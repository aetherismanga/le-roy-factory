'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { priceLine } = require('../bilt-pricing');
const { productByRef, publicCatalog } = require('../bilt-catalog');

test('Talox stays net for every discount and gifts only complete tens of paid kits', () => {
  const kit = productByRef('BSA203');
  assert.equal(kit.net, 49.85);
  for (const discount of [0, 5, 10]) {
    for (const [quantity, freeQuantity] of [[1,0],[9,0],[10,1],[11,1],[19,1],[20,2],[100,10]]) {
      const line = priceLine(kit, quantity, discount);
      assert.equal(line.finalUnit, 49.85);
      assert.equal(line.discountPercent, 0);
      assert.equal(line.lineFinal, Number((49.85 * quantity).toFixed(2)));
      assert.equal(line.freeQuantity, freeQuantity);
      assert.equal(line.deliveredQuantity, quantity + freeQuantity);
    }
  }
});

test('mixed orders keep discounts on eligible products and cannot gift other kits', () => {
  const kit = priceLine(productByRef('BSA203'), 10, 10);
  const clips = priceLine(productByRef('BSA046'), 1, 10);
  assert.equal(kit.lineFinal, 498.50);
  assert.equal(clips.lineFinal, 86.04);
  assert.equal(Number((kit.lineFinal + clips.lineFinal).toFixed(2)), 584.54);
  assert.equal(priceLine(productByRef('BSA025'), 20, 10).freeQuantity, 0);
});

test('browser catalogue and basket agree with the server, including gift removal', () => {
  const elements = new Map();
  const document = {
    getElementById(id) { if (!elements.has(id)) elements.set(id, {}); return elements.get(id); },
    addEventListener() {}
  };
  const filename = path.join(__dirname, '../../assets/js/bilt-order.js');
  const source = fs.readFileSync(filename, 'utf8').replace(/\}\)\(\);\s*$/, `
    globalThis.biltTest = {
      priceFor, renderCart, renderCatalog,
      setup(data, items) { context=data; catalog=data.catalog; cart.clear(); items.forEach(i=>cart.set(i.ref,i)); }
    };
  })();`);
  const sandbox = { document };
  vm.runInNewContext(source, sandbox);
  const api = sandbox.biltTest;
  const original = publicCatalog();
  const normalized = {...original, products: original.products.map(p => p.ref === 'BSA046' ? {...p,packQty:1,packUnit:'Carton',unitNet:p.net,minQty:1} : p)};
  const discount = {source:'legacy_offer',percent:10,priceMultiplier:1};
  const context = {discount,catalog:catalogFor(normalized,discount)};
  assert.equal(api.priceFor(productByRef('BSA046')).final,null,'an unnormalized quantity must not silently become an orderable carton');
  api.setup(context, [{ref:'BSA203',quantity:10},{ref:'BSA046',quantity:1}]);
  api.renderCatalog(); api.renderCart();
  const html = elements.get('cart-summary').innerHTML;
  assert.match(html, /584,54/);
  assert.match(html, /9,56/);
  assert.match(elements.get('cart-lines').innerHTML, /Total à livrer : 11 kits/);
  assert.equal(api.priceFor(productByRef('BSA203')).percent, 0);
  api.setup(context, [{ref:'BSA203',quantity:9}]); api.renderCart();
  assert.doesNotMatch(elements.get('cart-lines').innerHTML, /Total à livrer/);
  assert.doesNotMatch(elements.get('cart-summary').innerHTML, /Remise LRF/);
  assert.match(elements.get('cart-summary').innerHTML, /448,65/);
});

const {segmentFor,commercialPricing,orderPricing,catalogFor}=require('../bilt-pricing');
test('BILT pricing trusts the saved CRM class, with 5% group and no stacked promotion',()=>{
  const existing={percent:10,expiresAt:'2027-01-01'};
  const groupe=commercialPricing({categorieActivite:'groupe',sousCategorie:'negoce-independant',purchasePriceMultiplier:.8},existing);
  assert.deepEqual(groupe,{source:'segment_group',percent:5,expiresAt:null,priceMultiplier:1});
  assert.equal(commercialPricing({sousCategorie:'Négoce indépendant'},existing).percent,10);
  assert.equal(segmentFor({societe:'Groupe Négoce'}),null);
  const legacy=commercialPricing({categorieActivite:'carreleur', purchasePriceMultiplier:1},existing);
  assert.deepEqual(legacy,{source:'legacy_offer',percent:10,expiresAt:'2027-01-01',priceMultiplier:1});
  assert.equal(commercialPricing({categorieActivite:'carreleur'},{}).percent,0);
  assert.equal(orderPricing({commercialPricing:groupe},10).percent,5);
  assert.equal(orderPricing({commercialPricing:groupe},0).percent,5);
  assert.equal(orderPricing({},0).percent,0);
});
test('5%/10% applies to the payable carton; sachet price is only indicative',()=>{
  // The documented BSA021: 18 × 200 pieces; 6.25 list HT per sachet.
  const carton={...productByRef('BSA021'),unitNet:6.25,minQty:1,minUnit:'carton de 18 sachets',net:112.50,packQty:18,packUnit:'Sacs'};
  for(const [category,expectedPack,expectedCarton] of [['groupe',5.94,106.88],['negoce-independant',5.63,101.25]]){
    const rates=commercialPricing({categorieActivite:category},{percent:5});
    const line=priceLine(carton,2,rates);
    const listed=catalogFor({products:[carton]},rates).products[0];
    assert.equal(line.quantity,2);
    assert.equal(line.finalPackageUnit,expectedPack);
    assert.equal(line.finalUnit,expectedCarton);
    assert.equal(line.lineFinal,expectedCarton*2);
    assert.equal(listed.finalPackageUnit,expectedPack);
    assert.equal(listed.packagePriceIndicative,true);
    assert.equal(listed.finalUnit,expectedCarton);
  }
  const bsa022={...carton, ref:'BSA022',net:92.88,unitNet:5.16};
  assert.equal(priceLine(bsa022,1,commercialPricing({categorieActivite:'negoce-independant'},{})).finalUnit,83.59);
  assert.equal(priceLine(bsa022,1,commercialPricing({categorieActivite:'groupe'},{})).finalUnit,88.24);
  const excluded=priceLine({ref:'TEST-LAME',net:12,discountEligible:false},2,commercialPricing({categorieActivite:'negoce-independant'},{percent:5}));
  assert.equal(excluded.discountPercent,0);
  assert.equal(excluded.finalUnit,12);
});

test('legacy checkout and preview preserve actual prices even when CRM has a generic multiplier',()=>{
  const base={...productByRef('BSA022'),net:92.88,packQty:18,unitNet:5.16};
  const old=priceLine(base,2,10);
  const legacy=commercialPricing({categorieActivite:'carreleur',purchasePriceMultiplier:1.75},{percent:10});
  const newLine=priceLine(base,2,legacy);
  assert.equal(old.finalUnit,newLine.finalUnit);
  assert.equal(old.lineFinal,newLine.lineFinal);
  assert.equal(catalogFor({products:[base]},legacy).products[0].finalUnit,old.finalUnit);
});
