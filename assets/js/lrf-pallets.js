/* Conditionnements publics. Les surfaces sont celles de l'usine, sans arrondi au format nominal. */
(() => {
  'use strict';
  const esc = text => String(text ?? '').replace(/[&<>"']/g, c =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const number = new Intl.NumberFormat('fr-FR', {minimumFractionDigits:2, maximumFractionDigits:4});
  const positive = n => Number.isFinite(n) && n > 0;
  const count = n => Number.isSafeInteger(n) && n > 0;

  // N'inférer le nombre de cartons que si le quotient est entier.
  function capacity(row = {}) {
    const unit = row.unit === 'ml' ? 'ml' : 'm²';
    const perBox = positive(row.m2Box) ? row.m2Box : null;
    let boxes = count(row.boxes) ? row.boxes : null;
    let m2 = positive(row.m2) ? row.m2 : null;
    const slabs = count(row.pieces) ? row.pieces : null;
    if (!m2 && perBox && boxes) m2 = perBox * boxes;
    if (!boxes && !slabs && m2 && perBox) {
      const n = m2 / perBox;
      if (count(Math.round(n)) && Math.abs(n - Math.round(n)) < 1e-7) boxes = Math.round(n);
    }
    const parts = [];
    if (boxes) parts.push(boxes + (boxes === 1 ? ' carton' : ' cartons'));
    if (slabs) parts.push(slabs + (slabs === 1 ? ' dalle' : ' dalles'));
    if (m2) parts.push(number.format(m2) + ' ' + unit);
    else if (boxes && count(row.piecesBox)) {
      const pieces = boxes * row.piecesBox;
      parts.push(pieces + (pieces === 1 ? ' pièce' : ' pièces'));
    }
    return parts.join(' · ') || row.message || 'Sur demande';
  }

  function card(rows = []) {
    const list = rows?.length ? rows : [{}];
    const seen = new Set();
    const lines = [];
    for (const row of list) {
      if (!row) continue;
      const label = String(row.label || '').trim();
      const value = capacity(row);
      const key = label + '|' + value;
      if (seen.has(key)) continue;
      seen.add(key);
      lines.push('<div class="lrf-pal-line">' +
        (label ? '<span>' + esc(label) + '</span>' : '') + '<strong>' + esc(value) + '</strong></div>');
    }
    if (!lines.length) return '';
    const heading = '<span class="lrf-pal-title">1 palette</span>';
    if (lines.length > 3) {
      return '<details class="lrf-pal"><summary>' + heading + ' · Voir les ' + lines.length +
        ' conditionnements</summary>' + lines.join('') + '</details>';
    }
    return '<div class="lrf-pal">' + heading + lines.join('') + '</div>';
  }

  function viewRow(variant = {}) {
    const pack = variant.pack || {};
    return {boxes:pack.boxesPallet, m2:pack.m2Pallet, m2Box:pack.m2Box, pieces:pack.piecesPallet,
      message:variant.key === 'corso-modulo' ? 'Formats emballés séparément' : undefined};
  }

  function viewRows(product) {
    const variants = product?.variants || [];
    // Regrouper les finitions identiques sans confondre deux conditionnements
    // d'un même format (par exemple TIBUR 60×90 Carbon et Almond/Silver).
    const groups = new Map();
    for (const v of variants) {
      const row = viewRow(v);
      const key = [v.format, v.thickness, capacity(row)].join('|');
      if (!groups.has(key)) groups.set(key, {row, format:v.format, thickness:v.thickness,
        colors:new Set(), finishes:new Set()});
      const g = groups.get(key);
      for (const color of v.colors || []) g.colors.add(color);
      if (v.finish) g.finishes.add(v.finish);
    }
    const all = [...groups.values()];
    return all.map(g => {
      const sameSize = all.filter(t => t.format === g.format && t.thickness === g.thickness);
      const byColor = sameSize.length > 1 && g.colors.size &&
        !sameSize.some(t => t !== g && [...t.colors].some(color => g.colors.has(color)));
      const qualifier = byColor ? [...g.colors].join(' / ') : sameSize.length > 1 ? [...g.finishes].join(' / ') : '';
      const label = [g.format, g.thickness, qualifier].filter(Boolean).join(' · ');
      return {...g.row, label};
    });
  }

  const viewCard = product => card(viewRows(product));

  const style = document.createElement('style');
  style.textContent = `
    .lrf-pal{display:block;box-sizing:border-box;grid-column:1/-1;min-width:0;max-width:100%;
      margin:12px 0;padding:11px 13px;background:#faf7ed;border:1px solid #dfd4b8;
      border-radius:12px;color:#332f23;font:inherit;font-size:.88rem;line-height:1.4;
      text-align:left;overflow-wrap:anywhere;letter-spacing:normal;text-transform:none}
    .lrf-pal .lrf-pal-title{font-size:.77rem;letter-spacing:.045em;font-weight:800;text-transform:uppercase;color:#765716}
    .lrf-pal>summary{cursor:pointer;font-size:.83rem;font-weight:650;line-height:1.55}
    .lrf-pal>summary:focus-visible{outline:2px solid #765716;outline-offset:3px}
    .lrf-pal .lrf-pal-line{display:flex;flex-flow:row wrap;align-items:baseline;justify-content:space-between;gap:2px 12px;padding-top:4px}
    .lrf-pal .lrf-pal-line+.lrf-pal-line{border-top:1px solid #e6decb;margin-top:8px;padding-top:8px}
    .lrf-pal .lrf-pal-line>span{display:inline;color:#58513f;font-size:.83rem;text-transform:none;letter-spacing:normal}
    .lrf-pal .lrf-pal-line>strong{display:inline;color:#302713;font-size:.95rem;font-weight:750;line-height:1.35;font-variant-numeric:tabular-nums}
    .view-order-calc>.lrf-pal,.calc-grid>.lrf-pal{display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:3px 12px;margin:0}
    .view-order-calc>.lrf-pal .lrf-pal-line,.calc-grid>.lrf-pal .lrf-pal-line{padding:0}
    .r11-product-copy .lrf-pal{padding:7px 9px;margin:8px 0}
    .r11-product-copy .lrf-pal .lrf-pal-line>strong{font-size:.82rem}
  `;
  document.head.appendChild(style);
  window.LRFPallets = Object.freeze({card, capacity, viewCard, viewRow, viewRows});
})();
