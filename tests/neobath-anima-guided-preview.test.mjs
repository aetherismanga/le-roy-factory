import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ANIMA_GUIDED, compatibleBasins} from '../assets/js/neobath-anima-guided-catalogue.mjs';
import {animaCompositionPreview} from '../assets/js/neobath-anima-guided-preview.mjs';

test('each confirmed cabinet and finish has a separate dimensioned illustration', () => {
  const renders = new Set();
  for (const cabinet of ANIMA_GUIDED.cabinets) {
    for (const finish of ANIMA_GUIDED.finishes.filter(f=>cabinet.finishIds.includes(f.id))) {
      const firstBasin=compatibleBasins(cabinet)[0];
      const svg=animaCompositionPreview({cabinet,finish,basin:firstBasin});
      assert.match(svg,new RegExp(cabinet.width+' cm, finition|caisson '+cabinet.width+' par'));
      assert.match(svg,new RegExp(finish.color,'i'));
      assert.match(svg,/url\(#neoPrev[a-z0-9-]+Cup\)/i);
      assert.doesNotMatch(svg,/undefined|NaN|https?:\/\/(?!www\.w3\.org)/);
      renders.add(svg);
    }
  }
  assert.equal(ANIMA_GUIDED.cabinets.reduce((n,c)=>n+c.finishIds.length,0),108);
  assert.equal(renders.size,108);
});
test('right / left ceramic bowls, double ceramic and the matching mirror produce separate previews',()=>{
  const finish=ANIMA_GUIDED.finishes[0];
  const cabinet=ANIMA_GUIDED.cabinets.find(c=>c.width===120);
  const variants=compatibleBasins(cabinet);
  const [right,left,double]=['right','left','double'].map(position=>variants.find(b=>b.position===position));
  const svg=basin=>animaCompositionPreview({cabinet,finish,basin,mirror:ANIMA_GUIDED.mirrors[0]});
  assert.notEqual(svg(right),svg(left));
  assert.equal((svg(double).match(/url\(#neoPrev[a-z0-9-]+Cup\)/ig)||[]).length,2);
  assert.match(svg(double),/url\(#neoPrev[a-z0-9-]+Glass\)/i);
  assert.equal(animaCompositionPreview({cabinet}), '');
});
