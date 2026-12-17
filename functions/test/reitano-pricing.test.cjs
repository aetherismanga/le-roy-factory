'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const {confirmedDiscount,purchaseAmount,pricesFor}=require('../reitano-pricing.cjs');
const {products}=require('../reitano-products.json');
const {products:publicProducts}=require('../../assets/data/reitano-products.json');

const today='2026-12-16';
const client=(discountPercent, agreement={})=>({
  purchasePriceMultiplier:1.75,
  reitanoPricing:{discountPercent,evidenceRef:'TEST signed conditions',validFrom:'2026-01-01',validUntil:'2026-12-31',...agreement}
});
const bases=['5102LRR','5102LZZ'];
const listHT={'CRO':250,'CR/O':280,'COL':320,'BRO':350,'RAM':350,'NIK':350,'DOR':370,'D/SO':370,'D/NL':370,'D/NO':370};

test('PDF page 51: each of the 2 Round references has ten correct finishes; spare part is excluded',()=>{
  for(const base of bases){
    const rows=Object.values(products).filter(row=>row.key.startsWith(base+'::'));
    assert.equal(rows.length,10);
    for(const [code,amount] of Object.entries(listHT)){
      const key=base+'::'+code;
      assert.equal(products[key].sourceHT,amount);
      assert.equal(products[key].tariffPage,51);
      assert.equal(products[key].verifiedTariff2026,true);
      const publicRow=publicProducts.find(row=>row.key===key);
      assert.equal(publicRow.publicTTC,amount*1.2);
      assert.ok(!Object.hasOwn(publicRow,'sourceHT'));
      assert.ok(!Object.hasOwn(publicRow,'proHT'));
      assert.equal(publicRow.page,69);
      assert.equal(publicRow.priceVerified,true);
    }
  }
});

test('both chrome prices derive from evidenced 50, 45 or 40%, not the generic CRM multiplier',()=>{
  for(const [tier,expected] of [[50,125],[45,137.5],[40,150]]){
    const rate=confirmedDiscount(client(tier),today);
    assert.equal(rate,tier);
    for(const base of bases)assert.equal(purchaseAmount(products[base+'::CRO'],rate),expected);
  }
  assert.equal(purchaseAmount(products['5102LRR::RAM'],50),175);
  assert.equal(purchaseAmount(products['5102LZZ::COL'],50),160);
});

test('unknown, revoked/expired or unmapped terms and unverified product rows do not yield a price',()=>{
  assert.equal(confirmedDiscount({purchasePriceMultiplier:.5},today),null);
  assert.equal(confirmedDiscount(client(30),today),null);
  assert.equal(confirmedDiscount(client(50,{revoked:true}),today),null);
  assert.equal(publicProducts.filter(row=>row.priceVerified===true).length,20);
  assert.equal(confirmedDiscount(client(50,{evidenceRef:''}),today),null);
  assert.equal(confirmedDiscount(client(50,{validUntil:'2026-12-15'}),today),null);
  assert.equal(confirmedDiscount(client(50,{validFrom:'2026-12-17'}),today),null);
  assert.deepEqual(pricesFor(products,null),{});
  assert.equal(purchaseAmount({sourceHT:250},50),null);
  assert.equal(Object.keys(pricesFor(products,50)).length,20);
});

test('confirmed Reitano prices reflect personal HT coefficient in catalogue and checkout',()=>{
  const item={key:'fixture',sourceHT:250,verifiedTariff2026:true};
  const client={purchasePriceMultiplier:1.8};
  assert.equal(purchaseAmount(item,50,client),225);
  assert.deepEqual(pricesFor({fixture:item},50,client),{fixture:225});
  assert.equal(purchaseAmount(item,50),125);
  assert.equal(purchaseAmount(item,null,client),null);
});
