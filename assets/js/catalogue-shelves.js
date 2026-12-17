(() => {
  'use strict';
  const shelves = document.querySelectorAll('#grid-catalogues .catalogue-picker');
  const covers = window.lrfCatalogueCovers || {};
  const safeCover = value => typeof value === 'string' && /^assets\/img\/catalogue-covers\/[a-z\d][a-z\d-]*\.(?:png|webp|jpg)$/i.test(value);
  let count = 0;
  shelves.forEach(details => {
    const shelf = details.querySelector('.catalogue-menu');
    const card = details.closest('.catalogue-card');
    const title = card.querySelector('h3').textContent.trim();
    const rows = [...shelf.querySelectorAll('.catalogue-row')];
    if (!rows.length) return;
    shelf.id = 'catalogue-shelf-' + (++count);
    shelf.setAttribute('role', 'group');
    shelf.setAttribute('aria-label', 'Catalogues ' + title);
    const controls = document.createElement('div');
    controls.className = 'catalogue-shelf-tools';
    const caption = document.createElement('span');
    caption.textContent = rows.length > 1 ? rows.length + ' documents · Faire défiler' : '1 document';
    controls.append(caption);
    const nav = document.createElement('div');
    nav.className = 'catalogue-shelf-arrows';
    const arrows = [-1, 1].map((direction, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = i ? '→' : '←';
      button.setAttribute('aria-label', (i ? 'Documents suivants : ' : 'Documents précédents : ') + title);
      button.setAttribute('aria-controls', shelf.id);
      button.addEventListener('click', () => {
        shelf.scrollBy({left: direction * Math.max(130, Math.round(shelf.clientWidth * .72)),
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
      });
      nav.append(button);
      return button;
    });
    controls.append(nav);
    shelf.before(controls);
    const refresh = () => {
      const max = shelf.scrollWidth - shelf.clientWidth;
      nav.hidden = max < 2;
      arrows[0].disabled = shelf.scrollLeft < 2;
      arrows[1].disabled = shelf.scrollLeft >= max - 2;
    };
    shelf.addEventListener('scroll', refresh, {passive:true});
    if ('ResizeObserver' in window) new ResizeObserver(refresh).observe(shelf);
    const enhance = () => {
      if (!details.open) return;
      rows.forEach(row => {
        if (row.classList.contains('catalogue-shelf-item')) return;
        const link = row.querySelector('a[href]');
        const copy = row.firstElementChild;
        if (!link || copy === link) return;
        const kind = link.textContent.trim();
        const href = link.getAttribute('href');
        const cover = Object.hasOwn(covers, href) ? covers[href] : null;
        row.classList.add('catalogue-shelf-item');
        link.classList.add('catalogue-shelf-link');
        const media = document.createElement('span');
        media.className = 'catalogue-shelf-media';
        media.setAttribute('aria-hidden', 'true');
        const ghost = document.createElement('span');
        ghost.className = 'catalogue-shelf-ghost';
        ghost.textContent = kind === 'PDF' ? 'PDF' : '↗';
        media.append(ghost);
        if (safeCover(cover)) {
          const image = new Image();
          image.alt = '';
          image.loading = 'lazy';
          image.decoding = 'async';
          image.addEventListener('load', () => media.classList.add('has-cover'), {once:true});
          image.addEventListener('error', () => image.remove(), {once:true});
          media.append(image);
          image.src = cover;
        }
        const action = document.createElement('span');
        action.className = 'catalogue-shelf-action';
        action.textContent = kind === 'PDF' ? 'Ouvrir le PDF ↗' : 'Ouvrir ↗';
        link.replaceChildren(media, copy, action);
      });
      shelf.classList.add('catalogue-shelf');
      refresh();
    };
    details.addEventListener('toggle', enhance);
    enhance();
  });
})();
