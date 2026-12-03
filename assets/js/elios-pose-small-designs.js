/* True tile dimensions and periodic colour placements shared by the preview and quantity sheet. */
(() => {
  'use strict';
  const { layouts, variants, generateGeometry, labelForFormat, shares } = window.LRF_ELIOS_SMALL_GEOMETRY;
  const slots = ['primary', 'secondary', 'tertiary', 'quaternary', 'fifth', 'sixth'];
  const modes = ['single', 'duo', 'trio', 'quartet', 'quintet', 'sextet'];
  const dustVariants = { ...variants,
    duo: [...variants.duo, {id:'90-10', label:'Touches B · 90 / 10', cycle:[0,0,0,0,0,0,0,0,0,1], diagonal:true}],
    trio: [...variants.trio, {id:'40-40-20', label:'Accent C · 40 / 40 / 20', cycle:[0,1,0,1,2], diagonal:true}],
  };
  // Finish proportions illustrated in the Elios Dust catalogue, schemes 06 and 03 (pp. 92–93). The user
  // can apply them to any LRF layout and then change the individual faces.
  const dustPresets = [
    {label:'Mat 40 % · Chevron mat 40 % · Gloss 20 %', mode:'trio', variant:'40-40-20', faces:['soft','chevron-soft','gloss']},
    {label:'Mat 90 % · Duna gloss 10 %', mode:'duo', variant:'90-10', faces:['soft','duna-gloss']},
  ];
  for (const [mode, count] of [['quintet', 5], ['sextet', 6]]) {
    const cycle = Array.from({length: count}, (_, role) => role);
    dustVariants[mode] = [
      {id:'balanced', label:'Équilibrée · 1/' + count + ' par finition', cycle},
      {id:'diagonal', label:'Diagonales · 1/' + count + ' par finition', cycle, diagonal:true},
    ];
  }
  const officialLayouts = { 23: 'third-h', 24: 'chevron', 25: 'third-h', 26: 'chevron', 27: 'third-h', 28: 'chevron' };
  const slug = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const styleFor = pattern => pattern?.smallLayout || officialLayouts[pattern?.id];
  const isDust = family => family?.series === 'Dust';
  const variantsFor = (family, mode) => (isDust(family) ? dustVariants : variants)[mode];
  const variantFor = (family, config) => {
    const options = variantsFor(family, config?.mode);
    return options?.find(item => item.id === config.variant) || options?.[0];
  };
  const displayName = item => item.finish ? item.color + ' · ' + item.finish : item.color;

  // Dust is a single shade for the whole wall. Only the six faces of that shade
  // may occupy the layout roles; look them up again when the shade changes.
  function dustFaces(family, shade) {
    const color = family.colors.find(item => item.color === shade);
    if (!color?.variants?.length) throw new Error('Choisissez une couleur disponible dans la collection Dust.');
    return color.variants.map(face => ({ ...face, color: color.color, finish: face.label }));
  }

  function palette(family, config) {
    const count = modes.indexOf(config?.mode) + 1;
    if (!family?.colors?.length || !count || (!isDust(family) && count > 4)) throw new Error('Choisissez une palette de la collection.');
    const faces = isDust(family) ? dustFaces(family, config.color) : null;
    return slots.slice(0, count).map(slot => {
      const color = faces ? faces.find(face => face.id === config[slot]) : family.colors.find(item => item.color === config[slot]);
      if (!color?.ref) throw new Error('Cette référence ne fait pas partie de la collection sélectionnée.');
      return color;
    });
  }

  function rowsFor(family, config, layoutId) {
    const colors = palette(family, config), variant = variantFor(family, config);
    const proportions = shares(generateGeometry(family.format, layoutId, variant)), grouped = new Map();
    colors.forEach((color, index) => {
      const prior = grouped.get(color.ref);
      if (prior) prior.share += proportions[index];
      else grouped.set(color.ref, { share: proportions[index], series: family.series, color: color.color,
        key: family.format, label: family.formatLabel, ref: color.ref, pcs: color.pcs ?? family.pcs,
        boxM2: color.boxM2 ?? family.boxM2, finish: color.finish || family.finish || '' });
    });
    return [...grouped.values()];
  }

  function mediaFor(family, color, size = 0) {
    if (isDust(family)) return family.colors.find(item => item.color === color)?.variants.find(face => face.id === 'soft')?.image || '';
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
  function setRole(config, slot, color) {
    const other = slots.find(key => key !== slot && config[key] === color);
    if (other) config[other] = config[slot];
    config[slot] = color;
  }
  function design() {
    const family = S.small(), key = familyKey(family), valid = family.colors.some(color => color.color === state.smallColor);
    if (isDust(family)) {
      const chosen = state.smallDesigns[key] ||= { mode: 'trio', variant: 'dominant', primary: 'soft', secondary: 'gloss',
        tertiary: 'duna-soft', quaternary: 'line-soft', fifth: 'chevron-soft', sixth: 'duna-gloss' };
      chosen.color = state.smallColor;
      activeFamily = key;
      state.smallDesign = chosen;
      return chosen;
    }
    if (!state.smallDesigns[key]) {
      const [primary, secondary, tertiary, quaternary] = [
        valid ? state.smallColor : family.colors[0].color,
        ...family.colors.map(color => color.color).filter(color => color !== (valid ? state.smallColor : family.colors[0].color)),
      ];
      state.smallDesigns[key] = { mode: 'duo', variant: 'balanced', primary, secondary, tertiary, quaternary };
    }
    const chosen = state.smallDesigns[key];
    if (activeFamily === key && valid && state.smallColor !== chosen.primary) setRole(chosen, 'primary', state.smallColor);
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
    const geometry = generateGeometry(family.format, styleFor(pattern), variantFor(family, config));
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(0, 0, size, size);
    const loaded = await Promise.all(palette(family, config).map(async color => isDust(family) ? imageFor(color.image) :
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
    canvas.setAttribute('aria-label', pattern.label + ' · ' + palette(family, config).map(displayName).join(', '));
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
    const dust = isDust(family), dataKey = dust ? 'smallDesignFinish' : 'smallDesignColor', value = dust ? color.id : color.color;
    button.dataset[dataKey] = value;
    button.dataset.smallDesignSlot = slot;
    button.setAttribute('aria-pressed', String(selected));
    const source = dust ? color.image : mediaFor(family, color.color), title = document.createElement('b'), reference = document.createElement('small');
    title.textContent = dust ? color.finish : color.color;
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
      const config = design();
      setRole(config, slot, value);
      if (!dust) state.smallColor = config.primary;
      update();
      $$('.ep-small-swatch').find(item => item.dataset.smallDesignSlot === slot && item.dataset[dataKey] === value)?.focus?.();
    };
    return button;
  }

  function render() {
    if (!active()) {
      if (state.group !== 'small') activeFamily = '';
      return;
    }
    const controls = $('#ep-composition-controls'), preview = $('#ep-preview');
    const family = S.small(), dust = isDust(family), selected = design(), pattern = S.pattern();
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
    if (heading) heading.textContent = dust ? 'Composez avec les finitions ' + selected.color : 'Essayez vos couleurs';
    if (note) note.textContent = dust ? 'Associez les unis mats et brillants aux décors de cette teinte. Chaque référence est calculée séparément.' : 'Les quantités suivent la répartition des couleurs dans le motif.';
    $('#ep-surface-step').textContent = '4';

    const mode = document.createElement('div');
    mode.className = 'ep-small-mode';
    mode.setAttribute('role', 'group');
    mode.setAttribute('aria-label', dust ? 'Nombre de finitions' : 'Nombre de couleurs');
    const unit = dust ? 'finition' : 'couleur';
    for (const [index, value] of modes.slice(0, dust ? 6 : 4).entries()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = ['Une','Deux','Trois','Quatre','Cinq','Six'][index] + ' ' + unit + (index ? 's' : '');
      button.dataset.smallDesignMode = value;
      button.setAttribute('aria-pressed', String(selected.mode === value));
      button.onclick = () => {
        selected.mode = value;
        update();
        $$('.ep-small-mode button').find(item => item.dataset.smallDesignMode === value)?.focus?.();
      };
      mode.append(button);
    }
    controls.replaceChildren();
    if (dust) {
      const suggestions = document.createElement('fieldset'), legend = document.createElement('legend'), choices = document.createElement('div');
      legend.textContent = 'Mélanges du catalogue';
      choices.className = 'ep-small-mode';
      for (const preset of dustPresets) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = preset.label;
        button.dataset.dustPreset = preset.variant;
        button.setAttribute('aria-pressed', String(selected.mode === preset.mode && selected.variant === preset.variant &&
          preset.faces.every((id, i) => selected[slots[i]] === id)));
        button.onclick = () => {
          selected.mode = preset.mode;
          selected.variant = preset.variant;
          preset.faces.forEach((face, i) => setRole(selected, slots[i], face));
          update();
          $$('#ep-composition-controls [data-dust-preset]').find(item => item.dataset.dustPreset === preset.variant)?.focus?.();
        };
        choices.append(button);
      }
      suggestions.append(legend, choices);
      controls.append(suggestions);
    }
    controls.append(mode);
    if (selected.mode !== 'single') {
      const field = document.createElement('div');
      field.innerHTML = S.select('ep-small-variant', dust ? 'Répartition des finitions' : 'Répartition des couleurs',
        variantsFor(family, selected.mode).map(item => ({ value: item.id, text: dust ? item.label.replace('par couleur','par finition') : item.label })), variantFor(family, selected).id);
      controls.append(field);
      const select = $('#ep-small-variant');
      if (select) select.onchange = event => {
        selected.variant = event.target.value;
        update();
        $('#ep-small-variant')?.focus?.();
      };
    }
    const choices = dust ? dustFaces(family, selected.color) : family.colors;
    palette(family, selected).forEach((_, index) => {
      const slot = slots[index], group = document.createElement('fieldset');
      const title = document.createElement('legend'), grid = document.createElement('div');
      title.textContent = (dust ? 'Finition ' : 'Couleur ') + 'ABCDEF'[index];
      grid.className = 'ep-small-swatch-grid';
      for (const color of choices) grid.append(sampleButton(family, color, selected[slot] === (dust ? color.id : color.color), slot));
      group.append(title, grid);
      controls.append(group);
    });
    if (family.series === 'Tropical') {
      const explanation = document.createElement('p');
      explanation.className = 'ep-small-design-note';
      explanation.textContent = 'Joint illustré de 3 mm. Pour associer les couleurs Tropical, choisissez le même calibre.';
      controls.append(explanation);
    }
    $('#ep-ratios').innerHTML = S.smallRows().map(row => `<span>${S.esc(dust ? row.finish : row.color)} <b>${S.fr(row.share, 1)} %</b></span>`).join('');
    const primary = $('#ep-small-color');
    const shade = dust ? selected.color : selected.primary;
    if (primary) primary.value = shade;
    for (const button of $$('.ep-real-samples-grid button')) {
      button.setAttribute('aria-pressed', String(button.dataset.sampleColor === shade));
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
