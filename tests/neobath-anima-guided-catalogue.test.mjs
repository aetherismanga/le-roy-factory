import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { ANIMA_GUIDED as data, compatibleBasins, getAnimaPreview } from '../assets/js/neobath-anima-guided-catalogue.mjs';

const privateCatalog = JSON.parse(readFileSync(new URL('../functions/neobath-anima/catalogue.json',import.meta.url), 'utf8'));
const records = new Map(privateCatalog.products.map(p=>[p.id,p]));
const finishIds = data.finishes.map(f=>f.id).sort();

function webpDimensions(bytes){
  assert.equal(bytes.toString('ascii',0,4),'RIFF');
  assert.equal(bytes.toString('ascii',8,12),'WEBP');
  for(let offset=12;offset+8<=bytes.length;){
    const type=bytes.toString('ascii',offset,offset+4),size=bytes.readUInt32LE(offset+4);
    const start=offset+8;
    if(type==='VP8X') return [bytes.readUIntLE(start+4,3)+1,bytes.readUIntLE(start+7,3)+1];
    if(type==='VP8L'){
      assert.equal(bytes[start],0x2f);
      const bits=bytes.readUInt32LE(start+1);
      return [(bits&0x3fff)+1,((bits>>>14)&0x3fff)+1];
    }
    if(type==='VP8 '){
      assert.deepEqual([...bytes.subarray(start+3,start+6)],[0x9d,1,0x2a]);
      return [bytes.readUInt16LE(start+6)&0x3fff,bytes.readUInt16LE(start+8)&0x3fff];
    }
    offset=start+size+(size&1);
  }
  throw Error('Native WebP dimensions unavailable');
}

test('projection is reproducible and exports no pricing or private asset route',()=>{
  const command=new URL('../tools/build-neobath-anima-guided.mjs',import.meta.url);
  const result=spawnSync(process.execPath,[command.pathname,'--check'],{encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  const serialized=JSON.stringify(data);
  assert.doesNotMatch(serialized,/pricePublic|priceKey|"price"|private-tariffs|functions\/neobath-anima|gs:\/\/|https:\/\//);
});

test('all 18 real vanity cabinet configurations, six finishes, and the 80 cm door variants retain their geometry and SKU',()=>{
  assert.equal(data.cabinets.length,18);
  assert.equal(data.finishes.length,6);
  assert.deepEqual([...new Set(data.cabinets.map(c=>c.width))].sort((a,b)=>a-b),[60,80,100,120]);
  assert.deepEqual([...new Set(data.cabinets.map(c=>c.height))].sort((a,b)=>a-b),[26,52]);
  assert.equal(data.cabinets.filter(c=>c.doors>0).length,2);
  assert.equal(new Set(data.cabinets.map(c=>c.ref)).size,18);
  for(const c of data.cabinets){
    const p=records.get(c.id);
    assert.deepEqual([c.ref,c.width,c.height,c.depth,c.facade,c.opening],[p.ref,p.width,p.height,p.depth,p.facade,p.opening]);
    assert.deepEqual([...c.finishIds].sort(),finishIds);
  }
});

test('each cabinet offers only real integrated, compatible white-gloss ceramic basins',()=>{
  assert.equal(data.basins.length,24);
  for(const c of data.cabinets){
    const basins=compatibleBasins(c);
    assert(basins.length>0,`No compatible basin for ${c.ref}`);
    assert.deepEqual(basins,compatibleBasins(c.id));
    const actual=privateCatalog.products.filter(p=>p.category==='worktop' && p.subtype==='integrated' && p.material==='ceramic' && p.compatibleWidths?.includes(c.width) && p.prices?.some(x=>x.key==='white-gloss'));
    assert.deepEqual(basins.map(b=>b.id).sort(),actual.map(b=>b.id).sort());
    for(const b of basins) assert.equal(b.finish,'Blanc brillant');
  }
  assert.deepEqual(compatibleBasins('made-up-variant'),[]);
  assert.equal(data.mirrors.length,42);
});

test('every projected photograph is an existing native WebP at its real dimensions',()=>{
  const items=[...data.cabinets,...data.finishes,...data.basins,...data.mirrors,...data.previews];
  for(const image of items.flatMap(i=>[i.image,i.materialImage]).filter(Boolean)){
    const bytes=readFileSync(new URL('..'+image.src,import.meta.url));
    assert.deepEqual(webpDimensions(bytes),[image.width,image.height],image.src);
  }
  assert(data.previews.every(p=>p.image.width>=1200&&p.image.height>=1700));
});

test('review does not pass a manufacturer family photo for an exact configuration',()=>{
  const options = p => ({cabinetId:p.cabinetId,finishId:p.finishId,basinId:p.basinId,mirrorId:p.mirrorId});
  assert.equal(data.previews.filter(p=>p.exact).length,4);
  for(const p of data.previews){
    assert.equal(getAnimaPreview(options(p)).match,p.exact?'exact':'partial');
    assert.equal(getAnimaPreview({...options(p),mirrorId:null}).match,'partial');
  }
  assert.equal(getAnimaPreview({...options(data.hero),finishId:'bianco-gesso'}).match,'reference');
  assert.equal(getAnimaPreview({}).match,'reference');
});
