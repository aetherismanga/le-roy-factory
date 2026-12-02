import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { installVisualDOM } from './helpers/visual-choice-dom.mjs';

const source = readFileSync(new URL('../assets/js/elios-pose-viewer.js', import.meta.url), 'utf8');

function fixture(t) {
  const { document, restore } = installVisualDOM();
  t.after(restore);
  const window = document.defaultView;
  const create = document.createElement.bind(document);
  const downloads = [];
  document.createElement = tag => {
    const node = create(tag);
    node.localName = tag;
    if (tag === 'canvas') {
      node.getContext = () => ({
        translate() {},
        rotate(angle) { node.angle = angle; },
        drawImage(source) { node.bitmap = source; },
      });
      node.toBlob = callback => callback({ width: node.width, height: node.height, angle: node.angle });
    }
    if (tag === 'a') node.download = '';
    return node;
  };
  document.body.innerHTML = '<div id="ep-preview" data-pose-origin="lrf"></div><h3 id="ep-preview-title">Schéma qualité</h3>';
  const $ = selector => document.querySelector(selector);
  const pose = window.LRF_ELIOS_POSE_V2 = { $, state: { group: 'modular', pattern: '1' }, pattern: () => ({ id: '1' }) };
  const preview = $('#ep-preview');
  const addCanvas = (width, height) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    preview.replaceChildren(canvas);
    return canvas;
  };
  addCanvas(220, 100);
  const context = vm.createContext({ window, document, navigator: {}, setTimeout: () => {},
    URL: { createObjectURL(blob) { downloads.push(blob); return 'blob:png'; }, revokeObjectURL() {} },
  });
  vm.runInContext(source, context);
  return { $, pose, window, addCanvas, downloads, picture: $('.ep-pose-viewer').querySelector('canvas') };
}

test('the fullscreen composition rotates the exported PNG and leaves the original intact', async t => {
  const { $, picture, downloads } = fixture(t);
  await $('#ep-viewer-open').onclick();
  assert.equal($('.ep-pose-viewer').open, true);
  assert.deepEqual([picture.width, picture.height], [220, 100]);
  $('#ep-viewer-right').onclick();
  assert.deepEqual([picture.width, picture.height], [100, 220]);
  await $('#ep-viewer-save').onclick();
  assert.deepEqual(downloads[0], { width: 100, height: 220, angle: Math.PI / 2 });
  $('#ep-viewer-close').onclick();
  assert.equal($('.ep-pose-viewer').open, false);
  await $('#ep-viewer-download').onclick();
  assert.deepEqual(downloads[1], { width: 220, height: 100, angle: 0 });
});

test('the viewer ignores a previous canvas when the same pattern changes during loading', async t => {
  const { $, window, addCanvas, picture } = fixture(t);
  let release;
  const initial = new Promise(resolve => { release = resolve; });
  window.LRF_ELIOS_MODULAR_PREVIEW = { whenRendered: () => initial };
  const opening = $('#ep-viewer-open').onclick();
  assert.equal($('#ep-viewer-save').disabled, true);
  addCanvas(300, 160);
  window.LRF_ELIOS_MODULAR_PREVIEW.whenRendered = () => Promise.resolve();
  release();
  await opening;
  assert.deepEqual([picture.width, picture.height], [300, 160]);
  assert.equal($('#ep-viewer-save').disabled, false);
});
