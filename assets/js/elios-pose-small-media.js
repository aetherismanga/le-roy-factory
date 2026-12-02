(() => {
  'use strict';

  const azuliColors = new Set([
    'bone', 'bottle-green', 'burgundy', 'chalk', 'coffee-bean', 'dawn',
    'dusk', 'sand', 'thyme-green', 'turquoise', 'blue',
  ]);
  const azuliFormats = new Set(['5x15', '10x10']);
  const slug = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  function sourceFor(family, color) {
    const series = slug(family?.series);
    const colorKey = slug(color);
    if (series === 'azuli-mood' && azuliFormats.has(family.format) && azuliColors.has(colorKey)) {
      // Format-specific product faces, Azuli Mood Elios catalogue pp. 14–55.
      return `assets/img/elios-pose-azuli/${family.format}/${colorKey}.webp`;
    }
    if (series === 'glow' && colorKey === 'washington') {
      // Glow Elios catalogue p. 39, cropped from the named product photograph.
      return 'assets/img/elios-pose-small-hd/glow/washington.webp';
    }
    return '';
  }

  window.LRF_ELIOS_SMALL_MEDIA = { sourceFor };
})();
