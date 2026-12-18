import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DNA_WIDTHS,dnaReference,normalizeDnaChoices} from '../functions/neobath-anima/studio-adapter/dna-guided.js';

const dna=JSON.parse(readFileSync(new URL('../assets/data/neobath-config-data.json',import.meta.url),'utf8')).items.filter(p=>p.collection==='DNA');
test('each DNA offer is tied to a recorded factory reference, never ANIMA substitutions',()=>{
 const seen=new Set();
 for(const drawers of [1,2])for(const width of DNA_WIDTHS)for(const withSiphon of [true,false]){
  const d=dnaReference({drawers,width,withSiphon,storage:true,finish:'Legno'});
  assert.equal(d.width,width);
  assert.match(d.reference,/^DNA-(PL|BA)/);
  assert.ok(dna.some(p=>p.ref===d.reference&&p.dimensions.width===width),d.reference);
  assert.ok(!seen.has(d.reference));
  seen.add(d.reference);
  if(withSiphon)assert.equal(d.storage,null);
  else assert.ok(dna.some(p=>p.ref===d.storage.reference&&p.dimensions.width===40));
  assert.equal(Object.keys(d).some(k=>/price|order|cost/.test(k)),false);
 }
 assert.equal(seen.size,24);
});
test('DNA validates the photographed model configuration, forbidden cross-collection values and safe default',()=>{
 const d=normalizeDnaChoices({step:99,width:40,drawers:4,finish:'Pura',withSiphon:false,storage:true});
 assert.equal(d.step,3);
 assert.equal(d.width,80);
 assert.equal(d.drawers,2);
 assert.equal(d.finish,'');
 assert.equal(d.storage,true);
 assert.equal(dnaReference(d).reference,'DNA-BA8052');
});
