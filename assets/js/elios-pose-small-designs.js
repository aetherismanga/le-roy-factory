/* True tile dimensions and periodic colour placements shared by the preview and quantity sheet. */
(() => {
  'use strict';
  const layouts = [
    { id: 'aligned-h', label: 'Alignée horizontale', colors: 'columns', squareLabel: 'Grille alignée' },
    { id: 'aligned-v', label: 'Alignée verticale', vertical: true, colors: 'columns' },
    { id: 'half-h', label: 'Décalée ½ horizontale', offset: .5, colors: 'rows', squareLabel: 'Quinconce' },
    { id: 'half-v', label: 'Décalée ½ verticale', offset: .5, vertical: true, colors: 'rows' },
    { id: 'third-h', label: 'Décalée ⅓ horizontale', offset: 1 / 3, colors: 'checker', squareLabel: 'Escalier' },
    { id: 'third-v', label: 'Décalée ⅓ verticale', offset: 1 / 3, vertical: true, colors: 'checker' },
    { id: 'bands-h', label: 'Bandes horizontales', colors: 'rows', squareLabel: 'Bandes horizontales' },
    { id: 'checker-v', label: 'Damier vertical', vertical: true, colors: 'checker', squareLabel: 'Damier' },
    { id: 'chevron', label: 'Chevron', chevron: true },
  ];
  const variants = {
    single: [{ id: 'plain', label: 'Unie', cycle: [0] }],
    duo: [
      { id: 'balanced', label: 'Équilibrée · 50 / 50', cycle: [0, 1] },
      { id: 'diagonal', label: 'Diagonales · 50 / 50', cycle: [0, 1], diagonal: true },
      { id: 'dominant', label: 'Dominante A · ⅔ / ⅓', cycle: [0, 0, 1] },
      { id: 'accent', label: 'Accent B · ¾ / ¼', cycle: [0, 0, 0, 1], diagonal: true },
    ],
    trio: [
      { id: 'balanced', label: 'Équilibrée · ⅓ par couleur', cycle: [0, 1, 2] },
      { id: 'dominant', label: 'Dominante A · 50 / 25 / 25', cycle: [0, 1, 0, 2] },
      { id: 'accent', label: 'Touches B et C · ⅔ / ⅙ / ⅙', cycle: [0, 0, 1, 0, 0, 2], diagonal: true },
    ],
    quartet: [
      { id: 'balanced', label: 'Équilibrée · 25 % par couleur', cycle: [0, 1, 2, 3] },
      { id: 'dominant', label: 'Dominante A · ½ / ⅙ / ⅙ / ⅙', cycle: [0, 1, 0, 2, 0, 3] },
      { id: 'diagonal', label: 'Diagonales · 25 % par couleur', cycle: [0, 1, 2, 3], diagonal: true },
    ],
  };
  const slots = ['primary', 'secondary', 'tertiary', 'quaternary'];
  const officialLayouts = { 23: 'third-h', 24: 'chevron', 25: 'third-h', 26: 'chevron', 27: 'third-h', 28: 'chevron' };
  const slug = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const modulo = (value, length) => ((value % length) + length) % length;
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  const lcm = (a, b) => a * b / gcd(a, b);
  const baseVariant = variants.duo[0];
  const variantFor = config => variants[config?.mode]?.find(item => item.id === config.variant) || variants[config?.mode]?.[0];
  const styleFor = pattern => pattern?.smallLayout || officialLayouts[pattern?.id];

  function roleAt(style, variant, col, row) {
    const index = variant.diagonal || style.colors === 'checker' ? col + row :
      style.colors === 'rows' ? row : col;
    return variant.cycle[modulo(index, variant.cycle.length)];
  }

  function gridGeometry(short, long, style, variant) {
    const tenth = long === 45 && style.offset === .5;
    const offsetFraction = tenth ? 2 / 9 : style.offset || 0;
    const phaseRows = tenth ? 9 : style.offset === .5 ? 2 : style.offset ? 3 : 1;
    const periodRows = lcm(lcm(phaseRows, variant.cycle.length), short === long ? 2 : 6);
    const colorsVaryByColumn = variant.diagonal || style.colors !== 'rows';
    const minimumColumns = short === long ? periodRows : 2;
    const columns = colorsVaryByColumn
      ? Math.ceil(minimumColumns / variant.cycle.length) * variant.cycle.length : minimumColumns;
    const rows = Math.max(periodRows, Math.round((columns * long / short) / periodRows) * periodRows);
    const width = columns * long, height = rows * short, tiles = [];
    for (let row = 0; row < rows; row++) {
      const offset = ((row % phaseRows) * offsetFraction % 1) * long;
      for (let col = -1; col < columns; col++) {
        const fullX = col * long + offset, left = Math.max(0, fullX), right = Math.min(width, fullX + long);
        if (right - left < 1e-8) continue;
        const fullY = row * short, role = roleAt(style, variant, col, row);
        if (style.vertical) {
          tiles.push({ x: height - fullY - short, y: left, width: short, height: right - left,
            fullX: height - fullY - short, fullY: fullX, fullWidth: short, fullHeight: long, role, rotation: 90 });
        } else {
          tiles.push({ x: left, y: fullY, width: right - left, height: short,
            fullX, fullY, fullWidth: long, fullHeight: short, role, rotation: 0 });
        }
      }
    }
    return { width: style.vertical ? height : width, height: style.vertical ? width : height, tiles, rows, columns,
      offsetFraction, offsetCm: long * offsetFraction, periodRows };
  }

  // Two rectangular tiles meet at a right angle. In the unrotated plane,
  // (short, -short) and (long, long) repeat the pair with no overlap.
  function chevronGeometry(short, long, variant) {
    const unitX = short * Math.SQRT2, unitY = long * Math.SQRT2, period = variant.cycle.length;
    const columns = Math.ceil(long / short / period) * period * 2;
    const rows = 2, width = columns * unitX, height = rows * unitY, tiles = [], partAreas = slots.map(() => 0);
    const pad = Math.ceil(long / short) + 1;
    for (let row = -1; row < rows + 1; row++) {
      for (let col = -pad; col < columns + pad; col++) {
        for (const [direction, x, y] of [[0, long / 2, short / 2], [1, long + short / 2, long / 2]]) {
          const index = variant.diagonal ? col + row + direction : col + direction;
          const role = variant.cycle[modulo(index, period)];
          if (row >= 0 && row < rows && col >= 0 && col < columns) partAreas[role] += long * short;
          tiles.push({ cx: col * unitX + (x - y) * Math.SQRT1_2,
            cy: row * unitY + (x + y) * Math.SQRT1_2,
            fullWidth: long, fullHeight: short, role, rotation: direction ? -45 : 45 });
        }
      }
    }
    return { width, height, tiles, partAreas };
  }

  function generateGeometry(format, layoutId, variant = baseVariant) {
    const dimensions = String(format).split('x').map(Number), style = layouts.find(layout => layout.id === layoutId);
    if (dimensions.length !== 2 || dimensions.some(value => !Number.isFinite(value) || value <= 0) || !style) {
      throw new Error('Pose ou format inconnu.');
    }
    const short = Math.min(...dimensions), long = Math.max(...dimensions);
    if (style.chevron && short === long) throw new Error('Le chevron nécessite un format rectangulaire.');
    const geometry = style.chevron ? chevronGeometry(short, long, variant) : gridGeometry(short, long, style, variant);
    return { ...geometry, format, layoutId };
  }

  function labelForFormat(format, style) {
    const [a, b] = String(format).split('x').map(Number);
    if (a === b && style.squareLabel) return style.squareLabel;
    return Math.max(a, b) === 45 && style.offset === .5
      ? 'Décalée 10 cm ' + (style.vertical ? 'verticale' : 'horizontale') : style.label;
  }

  function shares(geometry) {
    const areas = geometry.partAreas || slots.map(() => 0);
    if (!geometry.partAreas) for (const tile of geometry.tiles) areas[tile.role] += tile.width * tile.height;
    const sum = geometry.width * geometry.height;
    if (!(sum > 0) || Math.abs(areas.reduce((total, area) => total + area, 0) - sum) > sum * 1e-8) {
      throw new Error('Le module de pose est incomplet.');
    }
    return areas.map(area => area / sum * 100);
  }

  function palette(family, config) {
    const count = { single: 1, duo: 2, trio: 3, quartet: 4 }[config?.mode];
    if (!family?.colors?.length || !count) throw new Error('Choisissez une palette de la collection.');
    return slots.slice(0, count).map(slot => {
      const color = family.colors.find(item => item.color === config[slot]);
      if (!color?.ref) throw new Error('Cette référence ne fait pas partie de la collection sélectionnée.');
      return color;
    });
  }

  function rowsFor(family, config, layoutId) {
    const colors = palette(family, config), variant = variantFor(config);
    const proportions = shares(generateGeometry(family.format, layoutId, variant)), grouped = new Map();
    colors.forEach((color, index) => {
      const prior = grouped.get(color.ref);
      if (prior) prior.share += proportions[index];
      else grouped.set(color.ref, { share: proportions[index], series: family.series, color: color.color,
        key: family.format, label: family.formatLabel, ref: color.ref, pcs: family.pcs, boxM2: family.boxM2, finish: family.finish || '' });
    });
    return [...grouped.values()];
  }

  function mediaFor(family, color, size = 0) {
    const override = window.LRF_ELIOS_SMALL_MEDIA?.sourceFor(family, color);
    if (override) return override;
    const media = window.ELIOS_COLOR_MEDIA, entries = media?.variants?.[slug(family?.series)]?.[color] || [];
    const source = entries.find(url => /catalogue-native|tacca|_zoom|_600\./i.test(url) && !/ambien|_amb\b/i.test(url));
    if (!source) return '';
    const asset = media.assets?.[source];
    if (family.series === 'Tropical' && !/^https?:\/\//i.test(source)) return source;
    return size < 600 ? asset?.thumbnail || asset?.thumb || source : source;
  }

  const api = window.LRF_ELIOS_SMALL_DESIGNS = { layouts, variants, generateGeometry, shares, rowsFor, mediaFor, labelForFormat };
  const S = window.LRF_ELIOS_POSE_V2;
  if (!S) return;
  const { D, $, $$, state } = S, images = new Map();
  let activeFamily = '', lastPreviewJob = Promise.resolve();
  state.smallDesigns ||= {};
  for (const format of new Set(S.smallFamilies.map(family => family.format))) {
    const [a, b] = format.split('x').map(Number);
    for (const style of layouts) {
      if (a === b && !style.squareLabel) continue;
      if (style.chevron && D.patterns.some(pattern => officialLayouts[pattern.id] === 'chevron' && pattern.parts[0][0] === format)) continue;
      const id = 'LRF-R-' + format + '-' + style.id;
      if (!D.patterns.some(pattern => pattern.id === id)) D.patterns.push({
        id, group: 'small', parts: [[format, 100]], label: 'Création LRF · ' + labelForFormat(format, style),
        origin: 'lrf', smallLayout: style.id,
      });
    }
  }

  const active = () => state.group === 'small' && !!styleFor(S.pattern());
  const familyKey = family => S.smallFamilies.filter(item => item.series === family.series).length > 1
    ? family.series + '|' + family.format : family.series;
  function setColor(config, slot, color) {
    const other = slots.find(key => key !== slot && config[key] === color);
    if (other) config[other] = config[slot];
    config[slot] = color;
    state.smallColor = config.primary;
  }
  function design() {
    const family = S.small(), key = familyKey(family), valid = family.colors.some(color => color.color === state.smallColor);
    if (!state.smallDesigns[key]) {
      const [primary, secondary, tertiary, quaternary] = [
        valid ? state.smallColor : family.colors[0].color,
        ...family.colors.map(color => color.color).filter(color => color !== (valid ? state.smallColor : family.colors[0].color)),
      ];
      state.smallDesigns[key] = { mode: 'duo', variant: 'balanced', primary, secondary, tertiary, quaternary };
    }
    const chosen = state.smallDesigns[key];
    if (activeFamily === key && valid && state.smallColor !== chosen.primary) setColor(chosen, 'primary', state.smallColor);
    state.smallColor = chosen.primary;
    activeFamily = key;
    state.smallDesign = chosen;
    return chosen;
  }

  S.smallRows = () => active() ? rowsFor(S.small(), design(), styleFor(S.pattern())) : undefined;
  function imageFor(url) {
    if (!url) return Promise.resolve(null);
    if (!images.has(url)) {
      const request = new Promise(resolve => {
        const image = new Image();
        let timer;
        const finish = value => { if (timer) clearTimeout(timer); resolve(value); };
        image.onload = () => finish(image);
        image.onerror = () => finish(null);
        if (typeof setTimeout === 'function') timer = setTimeout(() => finish(null), 12000);
        if (/^https?:\/\//i.test(url)) image.crossOrigin = 'anonymous';
        image.src = url;
      });
      images.set(url, request);
      request.then(image => { if (!image) images.delete(url); });
    }
    return images.get(url);
  }

  function drawTile(ctx, image, tile, gap) {
    const vertical = tile.rotation === 90;
    const w = vertical ? tile.fullHeight : tile.fullWidth, h = vertical ? tile.fullWidth : tile.fullHeight;
    ctx.save();
    ctx.translate(tile.cx ?? tile.fullX + tile.fullWidth / 2, tile.cy ?? tile.fullY + tile.fullHeight / 2);
    ctx.rotate(tile.rotation * Math.PI / 180);
    if (image) {
      const ratio = w / h, sourceRatio = image.naturalWidth / image.naturalHeight;
      let sx = 0, sy = 0, sw = image.naturalWidth, sh = image.naturalHeight;
      if (sourceRatio > ratio) { sw = sh * ratio; sx = (image.naturalWidth - sw) / 2; }
      else { sh = sw / ratio; sy = (image.naturalHeight - sh) / 2; }
      ctx.drawImage(image, sx, sy, sw, sh, -w / 2 + gap / 2, -h / 2 + gap / 2, w - gap, h - gap);
    } else {
      ctx.fillStyle = '#f4f1eb';
      ctx.fillRect(-w / 2 + gap / 2, -h / 2 + gap / 2, w - gap, h - gap);
    }
    ctx.restore();
  }

  async function paint(canvas, family, config, pattern, size) {
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d'), gap = family.series === 'Tropical' ? .3 : .2;
    const geometry = generateGeometry(family.format, styleFor(pattern), variantFor(config));
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(0, 0, size, size);
    const loaded = await Promise.all(palette(family, config).map(async color =>
      await imageFor(mediaFor(family, color.color, size)) || imageFor(mediaFor(family, color.color, 1))));
    if (!canvas.isConnected) return;
    const scale = (size - 8) / Math.max(geometry.width, geometry.height);
    ctx.save();
    ctx.translate((size - geometry.width * scale) / 2, (size - geometry.height * scale) / 2);
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.rect(0, 0, geometry.width, geometry.height);
    ctx.clip();
    ctx.fillStyle = '#ded8cd';
    ctx.fillRect(0, 0, geometry.width, geometry.height);
    for (const tile of geometry.tiles) drawTile(ctx, loaded[tile.role], tile, gap);
    ctx.restore();
    if (loaded.some(image => !image)) throw new Error('Un visuel Elios est indisponible. Réessayez après son chargement.');
  }

  function canvasFor(family, config, pattern, size) {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', pattern.label + ' · ' + palette(family, config).map(color => color.color).join(', '));
    canvas.className = 'ep-small-design-canvas';
    const job = paint(canvas, family, { ...config }, pattern, size);
    job.catch(error => {
      if (!canvas.isConnected) return;
      canvas.setAttribute('aria-label', error.message);
      if (size >= 600) {
        const note = document.createElement('p');
        note.className = 'ep-small-image-status';
        note.setAttribute('role', 'status');
        note.textContent = error.message;
        canvas.after(note);
      }
    });
    if (size >= 600) lastPreviewJob = job;
    return canvas;
  }

  function sampleButton(family, color, selected, slot) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ep-small-swatch';
    button.dataset.smallDesignColor = color.color;
    button.dataset.smallDesignSlot = slot;
    button.setAttribute('aria-pressed', String(selected));
    const source = mediaFor(family, color.color), title = document.createElement('b'), reference = document.createElement('small');
    title.textContent = color.color;
    reference.textContent = color.ref;
    if (source) {
      const image = document.createElement('img');
      image.src = source;
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      image.onerror = () => { image.hidden = true; };
      button.append(image);
    }
    const text = document.createElement('span');
    text.append(title, reference);
    button.append(text);
    button.onclick = () => {
      setColor(design(), slot, color.color);
      update();
      $$('.ep-small-swatch').find(item => item.dataset.smallDesignSlot === slot && item.dataset.smallDesignColor === color.color)?.focus?.();
    };
    return button;
  }

  function render() {
    if (!active()) {
      if (state.group !== 'small') activeFamily = '';
      return;
    }
    const controls = $('#ep-composition-controls'), preview = $('#ep-preview');
    const family = S.small(), selected = design(), pattern = S.pattern();
    for (const button of $$('.ep-pattern', $('#ep-pattern-grid'))) {
      const candidate = D.patterns.find(item => item.id === button.dataset.pattern);
      const box = button.firstElementChild;
      if (!box || !styleFor(candidate)) continue;
      box.dataset.poseOrigin = 'lrf';
      box.classList.add('ep-official-ready');
      box.replaceChildren(canvasFor(family, selected, candidate, 260));
    }
    preview.dataset.poseOrigin = 'lrf';
    preview.classList.add('ep-official-ready');
    preview.replaceChildren(canvasFor(family, selected, pattern, 1100));
    $('#ep-preview-badge').textContent = pattern.origin === 'lrf' ? 'Création LRF · ' + family.series : 'Simulation LRF · schéma Elios';
    const section = $('#ep-composition-section');
    section.hidden = false;
    controls.classList.remove('ep-segmento-compositions');
    controls.classList.add('ep-small-design-controls');
    const heading = section.querySelector('.ep-step b'), note = section.querySelector('.ep-step small');
    if (heading) heading.textContent = 'Essayez vos couleurs';
    if (note) note.textContent = 'Les quantités suivent la répartition des couleurs dans le motif.';
    $('#ep-surface-step').textContent = '4';

    const mode = document.createElement('div');
    mode.className = 'ep-small-mode';
    mode.setAttribute('role', 'group');
    mode.setAttribute('aria-label', 'Nombre de couleurs');
    for (const [value, label] of [['single', 'Une couleur'], ['duo', 'Deux couleurs'], ['trio', 'Trois couleurs'], ['quartet', 'Quatre couleurs']]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.dataset.smallDesignMode = value;
      button.setAttribute('aria-pressed', String(selected.mode === value));
      button.onclick = () => {
        selected.mode = value;
        update();
        $$('.ep-small-mode button').find(item => item.dataset.smallDesignMode === value)?.focus?.();
      };
      mode.append(button);
    }
    controls.replaceChildren(mode);
    if (selected.mode !== 'single') {
      const field = document.createElement('div');
      field.innerHTML = S.select('ep-small-variant', 'Répartition des couleurs',
        variants[selected.mode].map(item => ({ value: item.id, text: item.label })), variantFor(selected).id);
      controls.append(field);
      const select = $('#ep-small-variant');
      if (select) select.onchange = event => {
        selected.variant = event.target.value;
        update();
        $('#ep-small-variant')?.focus?.();
      };
    }
    palette(family, selected).forEach((_, index) => {
      const slot = slots[index], group = document.createElement('fieldset');
      const title = document.createElement('legend'), grid = document.createElement('div');
      title.textContent = 'Couleur ' + 'ABCD'[index];
      grid.className = 'ep-small-swatch-grid';
      for (const color of family.colors) grid.append(sampleButton(family, color, selected[slot] === color.color, slot));
      group.append(title, grid);
      controls.append(group);
    });
    if (family.series === 'Tropical') {
      const explanation = document.createElement('p');
      explanation.className = 'ep-small-design-note';
      explanation.textContent = 'Joint illustré de 3 mm. Pour associer les couleurs Tropical, choisissez le même calibre.';
      controls.append(explanation);
    }
    $('#ep-ratios').innerHTML = S.smallRows().map(row => `<span>${S.esc(row.color)} <b>${S.fr(row.share, 1)} %</b></span>`).join('');
    const primary = $('#ep-small-color');
    if (primary) primary.value = selected.primary;
    for (const button of $$('.ep-real-samples-grid button')) {
      button.setAttribute('aria-pressed', String(button.dataset.sampleColor === selected.primary));
    }
  }

  function update() {
    render();
    S.calculate();
  }
  const previousPattern = S.renderPattern;
  S.renderPattern = () => { previousPattern(); render(); };
  api.whenRendered = () => lastPreviewJob;
  api.design = design;
  api.active = active;
  const style = document.createElement('style');style.id = 'ep-small-design-style';style.textContent = `
.ep-small-design-canvas{display:block;width:100%;height:100%;object-fit:contain}.ep-small-image-status{position:absolute;inset:auto 0 0;margin:0;padding:7px;background:#fffdf8;color:#554b3b;text-align:center;font-size:.78rem}.ep-small-design-controls{grid-template-columns:1fr!important;min-width:0}.ep-small-design-controls fieldset{border:1px solid #d8cdb8;border-radius:9px;padding:9px;margin:0;min-width:0}.ep-small-design-controls legend{font-size:.8rem;font-weight:700;padding:0 5px}.ep-small-mode{display:flex;gap:7px;flex-wrap:wrap}.ep-small-mode button,.ep-small-swatch{min-height:44px;color:#302b21;background:#fffdf8;border:1px solid #d7cbb5;border-radius:8px;cursor:pointer}.ep-small-mode button{padding:9px 13px;font-size:.8rem}.ep-small-mode button[aria-pressed=true],.ep-small-swatch[aria-pressed=true]{border-color:#997326;box-shadow:inset 0 0 0 1px #997326;background:#fff7e7}.ep-small-swatch-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.ep-small-swatch{display:grid;grid-template-rows:48px auto;gap:5px;padding:6px;min-width:0;text-align:left}.ep-small-swatch img{width:100%;height:48px;object-fit:cover;border-radius:4px}.ep-small-swatch b,.ep-small-swatch small{display:block;overflow-wrap:anywhere;font-size:.67rem}.ep-small-swatch small{color:#746b5d;font-size:.6rem;margin-top:3px}.ep-small-unavailable{display:grid;place-items:center;background:#f0ece2;color:#7e7463;font-size:.6rem}.ep-small-design-note{font-size:.72rem;line-height:1.5;color:#776b56;margin:4px 0}@media(max-width:420px){.ep-small-swatch-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media print{.ep-small-design-controls{display:none!important}}
  `;document.head.append(style);
})();
