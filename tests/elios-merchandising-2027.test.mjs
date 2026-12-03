import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, statSync} from 'node:fs';
import {createRequire} from 'node:module';
import {merchandisingChoices, merchandisingBaseChoices, selectMerchandisingWithBase, restoreSampleItems, sampleReviewTable} from '../assets/js/elios-samples-core.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url));
const json=p=>JSON.parse(read(p));
const active=json('assets/data/elios-samples.json');
const legacy=json('assets/data/elios-samples-20261124.json');
const service=createRequire(import.meta.url)('../functions/elios-samples-core.cjs');
const get=ref=>active.merchandising.find(value=>value.id===ref);
test('The client and the service use the identical new catalogue; V9 is untouched',()=>{
 assert.deepEqual(read('assets/data/elios-samples.json'),read('functions/elios-samples-catalogue.json'));
 assert.deepEqual(active.products,legacy.products);
 assert.deepEqual(active.rules,legacy.rules);
 assert.equal(legacy.version,'20261124-elios-v9-cersaie');
 assert.equal(active.documents.length,133);
 assert.equal(active.merchandising.filter(row=>row.orderable!==false).length,291);
 assert(new Set(active.merchandising.map(row=>row.id)).size===active.merchandising.length);
});
test('Click a new 2027 sheet, choose the exact SKU and a base, and quote both',()=>{
 const azuli=get('EAZM14'), dynasty=get('EDNS21'), stone=get('ESTI14');
 assert.equal(azuli.images[0].page,19);
 assert.equal(dynasty.images[0].page,57);
 assert.equal(stone.images[0].page,122);
 assert(merchandisingChoices(active,azuli).some(item=>item.id==='EAZM15'));
 const supports=merchandisingBaseChoices(active,'EDNS01');
 assert.deepEqual(supports.map(item=>item.reference),['E99127','E99159']);
 assert(supports.every(item=>statSync(new URL('../'+item.image,import.meta.url)).size>500));
 assert.deepEqual(merchandisingChoices(active,get('EDNS14')).map(item=>item.id),['EDNS14']);
 assert.deepEqual(merchandisingBaseChoices(active,'EAZM14'),[]);
 assert.throws(()=>selectMerchandisingWithBase([],'EDNS01',1,active,'E99113',1),/compatible/);
 const selected=selectMerchandisingWithBase([],'EDNS01',2,active,'E99127',1);
 const quote=service.buildQuote(selected,active,{});
 assert.deepEqual(quote.rows.map(row=>row.reference),['EDNS01','E99127']);
 assert.equal(quote.merchandisingValueHT,508);
 assert.equal(quote.totalHT,0);
 assert.equal(restoreSampleItems(selected,active).items.length,2);
 assert.match(sampleReviewTable(quote),/E99127[\s\S]+Socle modulaire/);
 assert.match(sampleReviewTable(quote),/socles\/e99127\.webp/);
 assert.throws(()=>service.buildQuote([{type:'merchandising',key:'ESTI06',quantity:1}],active,{}),/confirmer/);
});
test('All illustrations are backed by zoom and thumbnail files, and older links are out of the three active views',()=>{
 for(const page of active.documents){
  for(const name of ['image','thumbnail'])assert(statSync(new URL('../'+page[name],import.meta.url)).size>500);
  assert(page.image.includes('elios-merchandising-2027'));
 }
 for(const name of ['echantillons-elios.html','merchandising-usines.html','tarifs-pro.html']){
  const html=read(name).toString();
  assert(html.includes(active.merchandisingCatalogue.path),name);
  assert(!html.includes('elios-cersaie-novembre-2026.pdf'),name);
 }
 assert.match(read('tarifs-pro.html').toString(),/Merchandising Elios 2027[^\n]*?bouton:"Ouvrir le PDF"/);
});
