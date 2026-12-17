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
  const priceProfile=commercialPricing({categorieActivite:'carreleur',purchasePriceMultiplier:1.8},{});
  const nox={...productByRef('BSA023'),net:92.88,packQty:18,unitNet:5.16,minQty:1,minUnit:'carton de 18 sachets',packUnit:'Sacs'};
  api.setup({discount:priceProfile,catalog:catalogFor({groups:['NOX CLIP'],products:[nox]},priceProfile)},[{ref:'BSA023',quantity:1}]);
  api.renderCatalog(); api.renderCart();
  assert.match(elements.get('cart-summary').innerHTML,/167,18/);
  assert.match(elements.get('cart-lines').innerHTML,/9,29/);
  assert.doesNotMatch(elements.get('cart-lines').innerHTML,/92,88|5,16/);
});

const {segmentFor,commercialPricing,orderPricing,catalogFor}=require('../bilt-pricing');
test('BILT pricing trusts the saved CRM class, with 5% group and no stacked promotion',()=>{
  const existing={percent:10,expiresAt:'2027-01-01'};
  const groupe=commercialPricing({categorieActivite:'groupe',sousCategorie:'negoce-independant',purchasePriceMultiplier:.8},existing);
  assert.deepEqual(groupe,{source:'segment_group',percent:5,expiresAt:null,priceMultiplier:.8});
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

test('personalized BILT prices are authoritative in catalogue and order, without net trade amounts',()=>{
  const base={...productByRef('BSA023'),net:92.88,packQty:18,unitNet:5.16,minQty:1,minUnit:'carton de 18 sachets',packUnit:'Sacs'};
  const personal=commercialPricing({categorieActivite:'carreleur',purchasePriceMultiplier:1.8},{});
  assert.equal(personal.percent,0);
  assert.equal(personal.priceMultiplier,1.8);
  const pricing=orderPricing({commercialPricing:personal},0);
  assert.deepEqual(pricing,{source:'none',percent:0,priceMultiplier:1.8});
  const line=priceLine(base,2,pricing);
  const item=catalogFor({products:[base]},personal).products[0];
  for(const record of [line,item]){
    assert.equal(record.net,167.18);
    assert.equal(record.unitNet,9.29);
    assert.equal(record.finalUnit,167.18);
    assert.equal(record.finalPackageUnit,9.29);
    assert.equal(record.discountPercent,0);
    assert.doesNotMatch(JSON.stringify(record),/92\.88|5\.16|priceMultiplier/);
  }
  assert.equal(line.lineNet,334.36);
  assert.equal(line.lineFinal,334.36);
  assert.equal(priceLine(base,1,orderPricing({},0)).finalUnit,92.88);
  assert.equal(priceLine(base,1,commercialPricing({},{})).finalUnit,92.88);
  assert.equal(priceLine(base,1,commercialPricing({purchasePriceMultiplier:'1.8'},{})).finalUnit,92.88);
  assert.equal(priceLine(base,1,orderPricing({commercialPricing:personal},10)).lineFinal,150.46);
});

test('personal pricing changes Talox price but not exclusions, gifts or account discount rules',()=>{
  const rates=commercialPricing({categorieActivite:'negoce-independant',purchasePriceMultiplier:1.8},{percent:5});
  const saved=orderPricing({commercialPricing:rates},5);
  assert.deepEqual(saved,{source:'segment_negoce',percent:10,priceMultiplier:1.8});
  const kit=priceLine(productByRef('BSA203'),10,saved);
  assert.equal(kit.net,89.73);
  assert.equal(kit.lineFinal,897.30);
  assert.equal(kit.freeQuantity,1);
  assert.equal(kit.discountPercent,0);
});

const {
  SHIPPING_EMAIL, crmDeliveryAddress, deliveryOverride, deliveryLabel, orderFulfilment,
  fulfilmentHtml, fingerprint, acceptedRetry, verifyCheckoutReview
}=require('../bilt-fulfilment.cjs');

test('custom delivery is validated and isolated from CRM; old orders still show their saved address',()=>{
  const customer={adresse:'1 rue de Facturation',codePostal:'74160',ville:'Feigères',pays:'FR'};
  const defaultAddress=crmDeliveryAddress(customer);
  assert.equal(deliveryLabel(defaultAddress),'1 rue de Facturation, 74160 Feigères, France');
  const deliveryAddress=deliveryOverride({street:'8 rue du chantier',complement:'Bâtiment A',postalCode:'1200',city:'Genève',country:'CH'});
  const order={customer:{deliveryAddress:defaultAddress},deliveryAddress,note:'Appeler avant\n< chantier >'};
  assert.equal(orderFulfilment(order).deliveryAddressLabel,'8 rue du chantier, Bâtiment A, 1200 Genève, Suisse');
  assert.match(fulfilmentHtml(order,s=>s.replace(/</g,'&lt;').replace(/>/g,'&gt;')),/Appeler avant<br>&lt; chantier &gt;/);
  assert.doesNotMatch(fulfilmentHtml(order,s=>s),/Facturation/);
  assert.equal(customer.adresse,'1 rue de Facturation');
  assert.equal(orderFulfilment({customer:{adresse:'Dépôt historique'}}).deliveryAddressLabel,'Dépôt historique');
  for(const invalid of [{},{street:'x',city:'y',postalCode:'3',country:'FR',to:'autre@exemple.fr'},[],{...deliveryAddress,street:'A\nB'},{...deliveryAddress,postalCode:1200},{...deliveryAddress,city:'a'.repeat(101)}])
    assert.throws(()=>deliveryOverride(invalid),{status:400});
  assert.equal(deliveryOverride(undefined),null);
  assert.equal(deliveryOverride(null),null);
  assert.deepEqual(SHIPPING_EMAIL,{from:'jerome@leroyfactory.fr',to:'carlesb@biltbs.com',replyTo:'jerome@leroyfactory.fr, coryne@leroyfactory.fr'});
});

test('retry preserves accepted delivery and comment; a changed payload never resends',()=>{
  const chosen={items:[{ref:'BSA023',quantity:1}],note:'Appeler avant',deliveryAddress:{street:'8 rue du chantier',postalCode:'1200',city:'Genève',country:'CH'}};
  const key=fingerprint(chosen);
  assert.equal(acceptedRetry({requestFingerprint:key,status:'pending_approval'},key),true);
  assert.equal(acceptedRetry({requestFingerprint:key,status:'sent'},key),true);
  assert.equal(acceptedRetry({requestFingerprint:key,status:'processing'},key),false);
  assert.equal(acceptedRetry({requestFingerprint:key,status:'send_error'},key),false);
  assert.equal(acceptedRetry({status:'sent'},key),true);
  assert.throws(()=>acceptedRetry({requestFingerprint:key,status:'sent'},fingerprint({...chosen,note:'Bâtiment B'})),{status:409});
  assert.throws(()=>acceptedRetry({requestFingerprint:key,status:'sent'},fingerprint({...chosen,deliveryAddress:null})),{status:409});
});

test('review v1 binds the confirmed account and amount; old direct clients remain compatible',()=>{
  const customer='same-customer', cents=16718;
  assert.doesNotThrow(()=>verifyCheckoutReview({},customer,cents,false));
  assert.doesNotThrow(()=>verifyCheckoutReview({expectedClientId:customer,expectedTotalCents:cents},customer,cents,true));
  assert.throws(()=>verifyCheckoutReview({expectedClientId:'other-customer',expectedTotalCents:cents},customer,cents,false),{status:409});
  assert.throws(()=>verifyCheckoutReview({expectedClientId:customer,expectedTotalCents:9288},customer,cents,true),{status:409});
  assert.throws(()=>verifyCheckoutReview({expectedClientId:customer},customer,cents,true),{status:409});
});
