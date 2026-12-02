'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {purchasePriceMultiplier,adjustedAmount,adjustedPrices,adjustedEliosRates,adjustedFields}=require('../pro-client-pricing.cjs');
const client={purchasePriceMultiplier:1.8};

test('only a valid numeric CRM multiplier changes prices and cents stay rounded',()=>{
  for(const value of [undefined,null,'1.8',0,-1,Infinity,NaN,11])assert.equal(purchasePriceMultiplier({purchasePriceMultiplier:value}),1);
  assert.equal(adjustedAmount(100,client),180);
  assert.equal(adjustedAmount(12.34,client),22.21);
  assert.equal(adjustedAmount(66888,client,0),120398);
  for(const value of [null,undefined,'unknown'])assert.equal(adjustedAmount(value,client),value);
  assert.equal(adjustedAmount(0,client),0);
});

test('per-client projections never mutate or reprice shared catalogue data twice',()=>{
  const prices={sku:12.34,unknown:null};
  assert.deepEqual(adjustedPrices(prices,client),{sku:22.21,unknown:null});
  assert.deepEqual(adjustedPrices(prices,{}),prices);
  assert.deepEqual(prices,{sku:12.34,unknown:null});
  const source={elios:{'format-30x60':{amount:12.34,label:'12,34 € net HT/m² · 30x60'}},eliosExact:{SYNTHETIC:12.34}};
  const first=adjustedEliosRates(source,client),second=adjustedEliosRates(source,client);
  assert.deepEqual(first,second);assert.equal(first.eliosExact.SYNTHETIC,22.21);
  assert.equal(first.elios['format-30x60'].label,'22,21 € net HT/m² · 30x60');
  assert.equal(source.eliosExact.SYNTHETIC,12.34);
});

test('catalogue and order projections change monetary fields while preserving quantities and conditions',()=>{
  const source={products:[{ref:'TEST',net:12.34,minQty:18,packQty:200,discountPercent:10}],totalNet:24.68};
  const result=adjustedFields(source,client,{net:4,totalNet:2});
  assert.equal(result.products[0].net,22.212);assert.equal(result.totalNet,44.42);
  assert.equal(result.products[0].minQty,18);assert.equal(result.products[0].packQty,200);assert.equal(result.products[0].discountPercent,10);
  assert.equal(source.products[0].net,12.34);
});
