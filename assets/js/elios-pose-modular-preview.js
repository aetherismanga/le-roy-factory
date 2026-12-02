(() => {
  'use strict';

  const geometry = window.LRF_ELIOS_MODULAR_GEOMETRY;
  const hd = 'assets/img/elios-pose-modular';
  const faces = 'assets/img/lrf-plan-pose/faces';
  const cachedImages = new Map();
  let pending = Promise.resolve();

  function textureSources(option) {
    const color = option.color.toLowerCase();
    if (option.series === 'Roma') return [`${hd}/roma-${color}.webp`];
    if (option.series === 'Sedimenti Tumbled') {
      const base = color.replace(' tumbled', '');
      // Real tile faces isolated from the manufacturer's Tumbled installation plates.
      return [1, 2, 3, 4].map(number => `${hd}/sedimenti-${base}-tumbled-${number}.webp`);
    }
    if (option.series === 'Stone Icon') {
      const code = {francese: '04S6902', leccese: '04S6903'}[color];
      return [1, 2, 3, 4].map(number => code
        ? `${faces}/elios-20261102/stone-icon/${code}_${number}.jpg`
        : `${faces}/elios-20261024/stone-icon/${color}-${number}.webp`);
    }
    return [];
  }

  function imageFrom(source) {
    if (!cachedImages.has(source)) {
      const image = new Image();
      image.decoding = 'async';
      const loaded = new Promise((resolve, reject) => {
        image.onload = () => resolve(image);
        image.onerror = () => {
          cachedImages.delete(source);
          reject(Error('La texture du carreau est indisponible.'));
        };
      });
      cachedImages.set(source, loaded);
      image.src = source;
    }
    return cachedImages.get(source);
  }

  function paintTile(context, image, [x, y, width, height], seed) {
    const gap = 2.4;
    const vertical = height > width * 1.15;
    const destWidth = (vertical ? height : width) - gap;
    const destHeight = (vertical ? width : height) - gap;
    if (destWidth <= 0 || destHeight <= 0) return;

    const aspect = destWidth / destHeight;
    const zoom = 0.78 + (seed % 13) / 100;
    const sourceWidth = Math.min(image.naturalWidth, image.naturalHeight * aspect) * zoom;
    const sourceHeight = sourceWidth / aspect;
    const sourceX = (image.naturalWidth - sourceWidth) * ((seed >>> 4) % 97) / 96;
    const sourceY = (image.naturalHeight - sourceHeight) * ((seed >>> 13) % 89) / 88;

    context.save();
    context.translate(x + width / 2, y + height / 2);
    context.rotate((vertical ? Math.PI / 2 : 0) + (seed % 2 ? Math.PI : 0));
    context.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight,
      -destWidth / 2, -destHeight / 2, destWidth, destHeight);
    context.strokeStyle = '#0000001a';
    context.lineWidth = 0.85;
    context.strokeRect(-destWidth / 2, -destHeight / 2, destWidth, destHeight);
    context.restore();
  }

  function render(pattern, option, box) {
    const stoneTiles = pattern.stone && window.LRF_ELIOS_POSE_V2?.stoneTiles?.(pattern);
    const tiles = stoneTiles
      ? stoneTiles.map(tile => tile.slice(0, 4).map(value => value * 1000 / 12))
      : geometry?.[pattern.id];
    const sources = option ? textureSources(option) : [];
    if (!box || !tiles || !sources.length) return;

    const fallback = pattern.stone ? box.firstElementChild : null;
    const canvas = document.createElement('canvas');
    canvas.className = 'ep-modular-textures';
    canvas.width = canvas.height = 1200;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `${pattern.label} en ${option.series} · ${option.color}`);
    canvas.style.cssText = 'display:block;width:100%;height:auto;border-radius:8px;visibility:hidden';
    box.dataset.poseOrigin = 'lrf';
    box.classList.remove('ep-official-ready');
    box.replaceChildren(canvas);
    const badge = document.getElementById('ep-preview-badge');
    if (badge) badge.textContent = option.series === 'Stone Icon'
      ? 'Simulation LRF · Stone Icon'
      : 'Simulation LRF · schéma Elios';

    pending = Promise.allSettled(sources.map(imageFrom)).then(results => {
      if (canvas.parentElement !== box) return;
      const images = results.filter(result => result.status === 'fulfilled').map(result => result.value);
      const context = canvas.getContext('2d', {alpha: false});
      if (!context || !images.length) throw Error('L’aperçu en couleurs est indisponible.');
      context.scale(1.2, 1.2);
      context.imageSmoothingQuality = 'high';
      context.fillStyle = '#c9c1b4';
      context.fillRect(0, 0, 1000, 1000);
      tiles.forEach((tile, index) => {
        const seed = Math.imul(index + 11, 2654435761) >>> 0;
        paintTile(context, images[(seed >>> 10) % images.length], tile, seed);
      });
      canvas.style.visibility = '';
      box.classList.add('ep-official-ready');
    }).catch(error => {
      if (canvas.parentElement !== box) return;
      canvas.remove();
      if (fallback) {
        box.replaceChildren(fallback);
        box.classList.add('ep-official-ready');
        if (badge) badge.textContent = 'Schéma · Stone Icon';
        return;
      }
      box.dataset.poseOrigin = 'official';
      if (window.LRF_ELIOS_POSE_OFFICIAL_PREVIEW?.ready) {
        return window.LRF_ELIOS_POSE_OFFICIAL_PREVIEW.ready();
      }
      throw error;
    });
    pending.catch(() => {});
    return pending;
  }

  window.LRF_ELIOS_MODULAR_PREVIEW = {render, whenRendered: () => pending};
})();
