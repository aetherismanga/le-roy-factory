(()=>{
'use strict';
const S=window.LRF_ELIOS_POSE_V2;if(!S)return;
// One grid unit equals 30 cm. Translations satisfying (x + rowShift*y) % period = 0
// reproduce the full motif. The SVG viewport clips only at the edge of the plan.
function stoneTiles(scheme, side = 12) {
  const tiles = scheme.tiles;
  const period = tiles.reduce((sum, [, , w, h]) => sum + w * h, 0);
  const width = Math.max(...tiles.map(([x, , w]) => x + w));
  const height = Math.max(...tiles.map(([, y, , h]) => y + h));
  const left = Math.floor((side - width) / 2);
  const top = Math.floor((side - height) / 2);
  const visible = [];
  for (let dy = 1 - height - top; dy < side - top; dy++) {
    for (let dx = 1 - width - left; dx < side - left; dx++) {
      if ((dx + scheme.rowShift * dy) % period !== 0) continue;
      for (const [x, y, width, height] of tiles) visible.push([left + dx + x, top + dy + y, width, height, dx === 0 && dy === 0]);
    }
  }
  return visible;
}
S.stoneTiles = stoneTiles;
function draw(target, scheme) {
  if (!target || !scheme?.tiles) return;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 12 12');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', scheme.label + ' — plan répété, module central en gris');
  svg.classList.add('ep-stone-preview', 'ep-official-preview');
  svg.style.cssText = 'visibility:visible!important;opacity:1!important;box-sizing:border-box;border:2px solid #494a50;border-radius:6px;overflow:hidden;background:white';
  for (const [x,y,width,height,center] of stoneTiles(scheme)) {
    const cell = document.createElementNS(ns, 'rect');
    const attrs = {x,y,width,height,fill:center?'#d8d9da':'#fff',stroke:'#55565c','stroke-width':0.035};
    for (const [key,value] of Object.entries(attrs)) cell.setAttribute(key,value);
    svg.append(cell);
  }
  target.replaceChildren(svg);
  target.classList.add('ep-official-ready');
}
S.paintStone=()=>{
 const active=S.pattern();if(!active?.stone)return;
 draw(S.$('#ep-preview'),active);
 for(const button of S.$$('#ep-pattern-grid .ep-pattern'))draw(button.firstElementChild,S.D.patterns.find(p=>p.id===button.dataset.pattern));
};
})();
