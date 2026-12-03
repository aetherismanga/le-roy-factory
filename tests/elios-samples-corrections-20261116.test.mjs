import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {availableSampleFormats,merchandisingBaseChoices,selectMerchandisingWithBase} from '../assets/js/elios-samples-core.mjs';
import {sampleTileMatches} from '../assets/js/elios-samples-options.mjs';
const require=createRequire(import.meta.url),C=require('../functions/elios-samples-core.cjs');
const catalogue=JSON.parse(readFileSync(new URL('../assets/data/elios-samples.json',import.meta.url)));
const server=JSON.parse(readFileSync(new URL('../functions/elios-samples-catalogue.json',import.meta.url)));
test('Brooklyn 100x100 remains available by full boxes, including the seven standard colours',()=>{
 assert.deepEqual(server,catalogue);
 assert(!availableSampleFormats(catalogue.products,{collection:'Brooklyn'}).includes('100x100'));
 const rows=catalogue.products.filter(p=>sampleTileMatches(p,{mode:'box',collection:'Brooklyn',format:'100x100',slip:'R10',thickness:'8,5 mm'}));
 assert.deepEqual(rows.map(p=>p.reference).sort(),['00K1X00','00K1X10','00K1X40','00K1X50','00K1X60','00K1X80','00K1X90']);
 const q=C.buildQuote(rows.map(p=>({type:'box',key:p.key,quantity:0.01})),server);
 assert.equal(q.rows.length,7);assert(q.rows.every(row=>row.boxes===1));
 for(const p of rows)assert.throws(()=>C.buildQuote([{type:'vrac',key:p.key,quantity:1}],server),/programme V9/);
});
test('kit and optional socle stay separate and retain exact server quantities and indicative values',()=>{
 const bases=merchandisingBaseChoices(catalogue,'EBRK34');
 assert.deepEqual(bases.map(p=>p.reference),['E99154','E99023']);
 const items=selectMerchandisingWithBase([],'EBRK34',2,catalogue,'E99154',1);
 assert.deepEqual(items,[{type:'merchandising',key:'EBRK34',quantity:2},{type:'merchandising',key:'E99154',quantity:1}]);
 const quote=C.buildQuote(items,server);
 assert.equal(quote.totalHT,0);assert.equal(quote.merchandisingValueHT,1060);
 assert.deepEqual(quote.rows.map(r=>[r.reference,r.quantity]),[['EBRK34',2],['E99154',1]]);
 const before=JSON.stringify(items);
 for(const [key,quantity] of [['E99127',1],['E99154',0],['E99154',1.5],['E99154',51]])assert.throws(()=>selectMerchandisingWithBase(items,'EBRK34',3,catalogue,key,quantity));
 assert.equal(JSON.stringify(items),before);
 const full=Array.from({length:199},(_,i)=>({type:'vrac',key:'item-'+i,quantity:1}));
 assert.throws(()=>selectMerchandisingWithBase(full,'EBRK34',1,catalogue,'E99154',1));assert.equal(full.length,199);
});
test('only the exact outdoor kit on the page offers the 20 mm socle',()=>{
 assert.deepEqual(merchandisingBaseChoices(catalogue,'ERMA06').map(p=>p.reference),['E99113']);
 for(const reference of ['ERMA08','ERMA09','EDNS04','ESDM02','E99113'])assert.deepEqual(merchandisingBaseChoices(catalogue,reference),[]);
 const unavailable={...catalogue,merchandising:catalogue.merchandising.map(p=>p.id==='E99127'?{...p,orderable:false}:p)};
 assert.deepEqual(merchandisingBaseChoices(unavailable,'EDNS01').map(p=>p.reference),['E99159']);
});
