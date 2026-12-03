'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const data=require('../elios-pose-order-data');
test('Roma Viminale and Palatino use the manufacturer R10 prepacked module without invented prices',()=>{
 for(const reference of ['085M100','085M170'])assert.deepEqual(data.get(reference),{boxM2:.75,pcs:6,price:null});
 assert.equal(data.get('085M101'),null);assert.equal(data.get('085M171'),null);
});

test('Azuli Mood supports the original 22 references and their exact boxes',()=>{
 for(const [prefix,boxM2,pcs] of [['04Q55',.50,66],['04Q10',.60,60]]){
  for(let index=0;index<11;index++)assert.deepEqual(data.get(prefix+String(index).padStart(2,'0')),{boxM2,pcs,price:null});
  assert.equal(data.get(prefix+'11'),null);
 }
});

test('Dust monochrome orders use exact 5 × 20 cartons, without hexagons or trims',()=>{
 const {items}=require('../elios-pose-order-helpers');
 for(const shade of ['8','3','4','0','6','7','5','9']){
  for(const [shape,finish,boxM2,pcs] of [['0','0',.5,50],['0','1',.5,50],['D','0',.44,44],['D','1',.44,44],['L','0',.44,44],['C','0',.44,44]]){
   const ref='03E5'+shape+shade+finish;
   assert.deepEqual(data.get(ref),{boxM2,pcs,price:null});
   const [line]=items([{ref,requestedQty:.9}]);
   assert.equal(line.boxes,boxM2===.5?2:3);
   assert.equal(line.pieces,line.boxes*pcs);
   assert.equal(line.orderQty,boxM2===.5?1:1.32);
  }
  for(const ref of ['03EE1'+shade+'0','03EJ1'+shade+'0','03EJ1'+shade+'1','03E5L'+shade+'1','03E5C'+shade+'1'])
   assert.throws(()=>items([{ref,requestedQty:.1}]),/non autorisée/);
 }
 assert.equal(data.version,'20261203-elios-pose-dust-1');
});
