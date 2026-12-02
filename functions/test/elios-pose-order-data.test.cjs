'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const data=require('../elios-pose-order-data');
test('Roma Viminale and Palatino use the manufacturer R10 prepacked module without invented prices',()=>{
 for(const reference of ['085M100','085M170'])assert.deepEqual(data.get(reference),{boxM2:.75,pcs:6,price:null});
 assert.equal(data.get('085M101'),null);assert.equal(data.get('085M171'),null);
 assert.equal(data.version,'20261202-elios-pose-couleurs-4');
});

test('Azuli Mood supports the original 22 references and their exact boxes',()=>{
 for(const [prefix,boxM2,pcs] of [['04Q55',.50,66],['04Q10',.60,60]]){
  for(let index=0;index<11;index++)assert.deepEqual(data.get(prefix+String(index).padStart(2,'0')),{boxM2,pcs,price:null});
  assert.equal(data.get(prefix+'11'),null);
 }
});
