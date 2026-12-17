import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ANIMA_GUIDED, compatibleBasins, getAnimaPreview} from '../assets/js/neobath-anima-guided-catalogue.mjs';
import {available, normalizeDraft, selectOption} from '../assets/js/neobath-anima-guided.mjs';
const oak=ANIMA_GUIDED.previews.find(p=>p.id==='13');
const chosen={...oak,collection:'anima',step:4};
test('guided routes never let stale or incompatible ceramic selections advance',()=>{
  assert.equal(normalizeDraft({collection:'other',step:4}).collection,'');
  assert.equal(normalizeDraft({collection:'anima',step:4}).step,0);
  assert.equal(normalizeDraft({...chosen,finishId:'unknown'}).step,1);
  assert.equal(normalizeDraft({...chosen,basinId:'tk120-integrated-top'}).step,2);
  assert.equal(normalizeDraft({...chosen,mirrorId:null}).step,3);
  assert.equal(normalizeDraft({...chosen,mirrorId:''}).step,4);
  const changed=selectOption(chosen,'cabinet','ribelle-vanity-2-drawers-120-52');
  assert.equal(changed.basinId,'');
  assert.equal(changed.finishId,'');
  assert.equal(changed.step,1);
});
test('all supported widths have at least one source-backed glossy ceramic option',()=>{
  const sizes=new Set();
  for(const cabinet of ANIMA_GUIDED.cabinets){
    sizes.add(cabinet.width);
    assert.equal(available({cabinetId:cabinet.id}).finishes.length,6);
    const results=compatibleBasins(cabinet);
    assert(results.length>0);
    for(const b of results){assert(b.glossy);assert(b.compatibleWidths.includes(cabinet.width));assert(b.compatibleDepths.includes(cabinet.depth));}
  }
  assert.deepEqual([...sizes].sort((a,b)=>a-b),[60,80,100,120]);
});
test('the preview never labels a different finish as exact',()=>{
  assert.equal(getAnimaPreview(chosen).match,'exact');
  assert.notEqual(getAnimaPreview({...chosen,finishId:'terra-rossa'}).match,'exact');
});
