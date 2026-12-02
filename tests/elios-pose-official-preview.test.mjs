import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const source = read('assets/js/elios-pose-official-previews-v1.js').toString();

function fixture() {
  const active = {dataset:{pattern:'29'}};
  const badge = {textContent:''};
  const classes = new Set();
  const box = {
    dataset:{poseOrigin:'official'}, image:null, replacements:0,
    classList:{
      add(...names) { names.forEach(name => classes.add(name)); },
      remove(...names) { names.forEach(name => classes.delete(name)); }
    },
    querySelector() { return this.image; },
    replaceChildren(image) { this.image = image; this.replacements++; }
  };
  let decode = () => Promise.resolve();
  const created = [];
  const window = {addEventListener() {}};
  const document = {
    head:{appendChild() {}}, readyState:'complete',
    querySelector: () => active,
    querySelectorAll: () => [],
    getElementById(id) {
      if (id === 'ep-preview') return box;
      if (id === 'ep-preview-badge') return badge;
      if (id === 'ep-preview-title') return {textContent:'Schéma ' + active.dataset.pattern};
      return null;
    },
    createElement(tag) {
      if (tag !== 'img') return {};
      const picture = {
        complete:true, naturalWidth:995,
        decode: () => decode(picture.src),
        getAttribute: name => picture[name]
      };
      created.push(picture);
      return picture;
    }
  };
  vm.runInNewContext(source, {window, document});
  return {active, box, badge, classes, created, ready:() => window.LRF_ELIOS_POSE_OFFICIAL_PREVIEW.ready(), setDecode:fn => { decode = fn; }};
}

test('each of the 44 catalogue drawings is published as a same-origin WebP', () => {
  const window = {};
  vm.runInNewContext(read('assets/js/elios-pose-data-v1.js').toString(), { window });
  const patterns = window.ELIOS_POSE_V1.patterns.filter(item => /^(?:\d{1,2}|S\d\d)$/.test(item.id));
  assert.equal(patterns.length, 44);
  for (const { id } of patterns) {
    const file = read('assets/img/elios-pose-official/' + id + '.webp');
    assert.equal(file.subarray(0, 4).toString(), 'RIFF');
    assert.equal(file.subarray(8, 12).toString(), 'WEBP');
  }
  assert.doesNotMatch(source, /(?:cdnjs|pdfjs|firebasestorage)/i);
});

test('preview waits for decoding and shares the selected image between concurrent readers', async () => {
  const {box, badge, classes, created, ready, setDecode} = fixture();
  let resolve;
  setDecode(() => new Promise(done => { resolve = done; }));
  const first = ready(), second = ready();
  assert.equal(box.replacements, 0);
  assert.equal(created.length, 1);
  assert.equal(classes.has('ep-official-pending'), true);
  assert.match(created[0].src, /^assets\/img\/elios-pose-official\/29\.webp\?v=/);
  resolve();
  const image = await first;
  assert.equal(await second, image);
  assert.equal(await ready(), image);
  assert.equal(box.replacements, 1);
  assert.equal(badge.textContent, 'ELIOS 2026 · OFFICIEL');
  assert.equal(classes.has('ep-official-ready'), true);
  assert.equal(classes.has('ep-official-pending'), false);
});

test('a late drawing cannot overwrite the selected pattern or a creative colour preview', async () => {
  const {active, box, created, ready, setDecode} = fixture();
  let resolveOld;
  setDecode(src => src.includes('/29.') ? new Promise(done => { resolveOld = done; }) : Promise.resolve());
  const old = ready();
  const oldFailure = assert.rejects(old, /indisponible/);
  active.dataset.pattern = '30';
  const latest = await ready();
  resolveOld();
  await oldFailure;
  assert.equal(box.image, latest);
  assert.equal(box.replacements, 1);

  active.dataset.pattern = '29';
  const creative = ready();
  box.dataset.poseOrigin = 'lrf';
  resolveOld();
  assert.equal(await creative, null);
  assert.equal(await ready(), null);
  assert.equal(created.length, 3);
  assert.equal(box.replacements, 1);
});

test('a failed asset clears loading and can be retried', async () => {
  const {classes, ready, setDecode} = fixture();
  setDecode(() => Promise.reject(new Error('missing')));
  await assert.rejects(ready(), /indisponible/);
  assert.equal(classes.has('ep-official-failed'), true);
  assert.equal(classes.has('ep-official-pending'), false);
  setDecode(() => Promise.resolve());
  assert.ok(await ready());
  assert.equal(classes.has('ep-official-failed'), false);
});
