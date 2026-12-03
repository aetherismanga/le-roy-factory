import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import {createVisualChoiceDOM} from './helpers/visual-choice-dom.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url));
const require = createRequire(import.meta.url);
const stock = require('../functions/elios-catalog.js');
const {items: orderItems} = require('../functions/elios-pose-order-helpers.js');
function load(context, file) { vm.runInContext(read(file).toString(), context, {filename: file}); }
const ids = ['soft', 'gloss', 'duna-soft', 'duna-gloss', 'line-soft', 'chevron-soft'];

test('all 48 selectable Dust faces match the stock catalogue and the order service, without Exa tiles', () => {
  const context = vm.createContext({window:{}});
  load(context, 'assets/js/elios-pose-data-v1.js');
  const dust = context.window.ELIOS_POSE_V1.dust;
  const manufacturer = stock.publicCollection('dust').rows.filter(r => /^(?:5|Dune 5|Line 5|Chevron 5) × 20 cm$/.test(r.format));
  const refs = new Set(), pictures = new Set();
  assert.equal(dust.format, '5x20');
  assert.equal(dust.colors.length, 8);
  for (const {color, variants} of dust.colors) {
    assert.deepEqual(Array.from(variants, v => v.id).sort(), [...ids].sort());
    for (const variant of variants) {
      const record = manufacturer.find(row => row.ref === variant.ref);
      assert.ok(record, `${color} ${variant.label} is a real 5 × 20 cm SKU`);
      assert.equal(record.color, color);
      const expectedId = (record.format.startsWith('Dune') ? 'duna-' : record.format.startsWith('Line') ? 'line-' : record.format.startsWith('Chevron') ? 'chevron-' : '') + (record.finish.startsWith('Gloss') ? 'gloss' : 'soft');
      assert.equal(variant.id, expectedId);
      assert.equal(variant.pcs, record.pcsBox);
      assert.equal(variant.boxM2, record.sqmBox);
      const [order] = orderItems([{ref:variant.ref, requestedQty:variant.boxM2 + 0.01}]);
      assert.deepEqual([order.boxes,order.pieces,order.orderQty], [2,record.pcsBox*2,record.sqmBox*2]);
      refs.add(variant.ref);
      pictures.add(variant.image);
      const image = read(variant.image);
      assert.equal(image.toString('ascii', 0, 4), 'RIFF');
      assert.equal(image.toString('ascii', 8, 12), 'WEBP');
    }
  }
  assert.equal(refs.size, 48);
  assert.deepEqual(refs, new Set(manufacturer.map(r => r.ref)));
  assert.equal(pictures.size, 48);
});

test('the same Dust colour drives all swatches, drawn tiles, printed rows and complete cartons', async () => {
  const dom = createVisualChoiceDOM(), {document} = dom, window = document.defaultView;
  const $ = selector => document.querySelector(selector);
  const product = document.createElement('main'); product.id = 'elios-pose-app'; document.body.append(product);
  const make = document.createElement.bind(document);
  document.createElement = tag => {
    const node = make(tag);
    Object.defineProperty(node,'firstElementChild',{get(){return node.children.find(c => c.nodeType === 1);}});
    if (tag === 'canvas') {
      node.painted = new Set();
      node.getContext = () => ({save(){},restore(){},translate(){},rotate(){},scale(){},fillRect(){},beginPath(){},rect(){},clip(){},drawImage(image){node.painted.add(image.src);}});
    }
    return node;
  };
  class Image { naturalWidth=200; naturalHeight=50; set src(url){this.url=url;queueMicrotask(() => this.onload());} get src(){return this.url;} }
  const context = vm.createContext({window,document,Image,console});
  const change = (id,value) => {const node=$(id); assert.ok(node,id); node.value=value; node.onchange({target:node});};
  const button = (host, key, value, slot) => {
    const node=$(host).querySelectorAll('button').find(b => b.dataset[key] === value && (!slot || b.dataset.smallDesignSlot === slot));
    assert.ok(node,`${host} ${key}=${value} ${slot||''}`); node.click();
  };
  try {
    for (const file of ['elios-pose-data-v1','elios-pose-v2-base','elios-pose-v2-selection','elios-pose-v2-calc','elios-pose-v2-order-summary','elios-pose-samples']) load(context,`assets/js/${file}.js`);
    load(context, 'shared/lrf-3d/small-format-geometry.js');
    window.LRF_ELIOS_SMALL_GEOMETRY=context.LRF_ELIOS_SMALL_GEOMETRY;
    window.ELIOS_COLOR_MEDIA={variants:{tropical:Object.fromEntries(window.ELIOS_POSE_V1.tropical.colors.map(({color})=>[color,[`assets/${color}-catalogue-native.webp`]]))}};
    load(context, 'assets/js/elios-pose-small-designs.js');
    const S=window.LRF_ELIOS_POSE_V2;
    S.state.group='small';
    $('#ep-surface').value='2'; $('#ep-waste').value='0';
    load(context, 'assets/js/elios-pose-v2-init.js');
    assert.ok($('#ep-small-series').options.some(option=>option.value==='Dust'));
    change('#ep-small-series', 'Dust');
    change('#ep-small-color', 'Sage');
    assert.ok(S.eligible().length>0);
    assert.ok(S.eligible().every(p=>p.parts.every(([key])=>key==='5x20')));
    button('#ep-composition-controls','dustPreset','40-40-20');
    assert.deepEqual(Array.from(S.state.last.rows,r=>[r.ref,Math.round(r.share)]),[['03E5060',40],['03E5C60',40],['03E5061',20]]);
    button('#ep-composition-controls','dustPreset','90-10');
    assert.deepEqual(Array.from(S.state.last.rows,r=>[r.ref,Math.round(r.share)]),[['03E5060',90],['03E5D61',10]]);
    button('#ep-composition-controls','smallDesignMode','duo');
    button('#ep-composition-controls','smallDesignFinish','gloss','primary');
    button('#ep-composition-controls','smallDesignFinish','line-soft','secondary');
    change('#ep-small-variant','balanced');
    let rows = S.state.last.rows;
    assert.deepEqual(Array.from(rows,r=>[r.color,r.ref,r.boxes,r.pieces]), [['Sage','03E5061',2,100],['Sage','03E5L60',3,132]]);
    assert.equal(S.state.last.collectionKey,'dust');
    assert.ok(rows.every(r=>Math.abs(r.need-1)<1e-8));
    await window.LRF_ELIOS_SMALL_DESIGNS.whenRendered();
    assert.deepEqual($('#ep-preview').querySelector('canvas').painted, new Set(rows.map(r=>S.D.dust.colors.find(c=>c.color===r.color).variants.find(v=>v.ref===r.ref).image)));
    button('#ep-composition-controls','smallDesignMode','sextet');
    button('#ep-product-controls','sampleColor','Ink');
    rows = S.state.last.rows;
    const ink=S.D.dust.colors.find(c=>c.color==='Ink');
    assert.deepEqual(new Set(Array.from(rows,r=>r.ref)),new Set(Array.from(ink.variants,v=>v.ref)));
    assert.ok(rows.every(r=>r.color==='Ink'));
    button('#ep-pattern-grid','pattern','LRF-R-5x20-chevron');
    rows=S.state.last.rows;
    assert.equal(rows.length,6);
    assert.ok(rows.every(r=>Math.abs(r.share-100/6)<1e-8), 'The chevron includes the fifth and sixth finishes in both its preview and quantities');
    assert.equal($('#ep-small-color').value,'Ink');
    let printed=0;
    window.print=()=>{
      printed++;
      const sheet=$('#ep-result-body').textContent, order=S.orderSummary(S.state.last);
      for(const row of rows){assert.ok(sheet.includes(row.ref));assert.ok(sheet.includes(row.finish));assert.ok(order.includes(row.ref));assert.ok(order.includes(row.finish));}
      assert.deepEqual($('#ep-preview').querySelector('canvas').painted, new Set(Array.from(ink.variants,v=>v.image)));
    };
    await $('#ep-print').onclick(); assert.equal(printed,1);
    change('#ep-small-series','Tropical');
    assert.ok(S.state.last.rows.every(r=>r.series==='Tropical'));
    assert.ok(!$('#ep-composition-controls').querySelectorAll('button').some(b=>b.dataset.smallDesignFinish));
    assert.ok($('#ep-composition-controls').querySelectorAll('button').some(b=>b.dataset.smallDesignColor));
    await window.LRF_ELIOS_SMALL_DESIGNS.whenRendered();
  } finally { dom.restore(); }
});
