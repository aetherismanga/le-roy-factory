(() => {
  'use strict';
  const filter = document.querySelector('.catalogue-filters');
  const sections = [...document.querySelectorAll('#grid-catalogues .catalogue-category')];
  if (filter && sections.length) {
    const category = document.getElementById('catalogueCategory');
    const search = document.getElementById('catalogueSearch');
    const results = document.getElementById('catalogueResultCount');
    const empty = document.getElementById('catalogueEmpty');
    const reset = document.getElementById('catalogueReset');
    const matchText = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const groups = sections.map(section => ({
      section,
      entries: [...section.querySelectorAll('.catalogue-card')].map(card => ({
        card, name: matchText(card.querySelector('h3')?.textContent || '')
      }))
    }));
    const apply = () => {
      const needle = matchText(search.value);
      let visible = 0;
      groups.forEach(({section, entries}) => {
        const inCategory = !category.value || section.id === category.value;
        let inside = 0;
        entries.forEach(({card, name}) => {
          const show = inCategory && name.includes(needle);
          card.hidden = !show;
          if (show) inside++;
        });
        section.hidden = !inside;
        visible += inside;
      });
      results.textContent = visible + (visible === 1 ? ' fournisseur' : ' fournisseurs');
      empty.hidden = visible !== 0;
    };
    const syncCategory = () => {
      const target = document.getElementById(location.hash.slice(1));
      category.value = target?.closest('.catalogue-category')?.id || '';
      apply();
    };
    const updateLocation = () => {
      const url = new URL(location.href);
      url.hash = category.value;
      if (url.href !== location.href) history.pushState(null, '', url.href);
    };
    category.addEventListener('change', () => {updateLocation();apply();});
    search.addEventListener('input', apply);
    reset.addEventListener('click', () => {
      category.value = '';
      search.value = '';
      updateLocation();
      apply();
      category.focus();
    });
    const restoreLocation = () => {search.value = '';syncCategory();};
    window.addEventListener('hashchange', restoreLocation);
    window.addEventListener('popstate', restoreLocation);
    document.querySelector('.catalogue-index').hidden = true;
    filter.hidden = false;
    results.hidden = false;
    syncCategory();
  }
  const shelves = document.querySelectorAll('#grid-catalogues .catalogue-picker');
  const covers = window.lrfCatalogueCovers || {};
  const captions = window.lrfCatalogueCoverCaptions || {};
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
        ghost.textContent = 'Aperçu indisponible';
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
        const credit = Object.hasOwn(captions, href) ? captions[href] : '';
        if (typeof credit === 'string' && credit) {
          const note = document.createElement('span');
          note.className = 'catalogue-preview-caption';
          note.textContent = credit;
          link.replaceChildren(media, copy, note, action);
        } else {
          link.replaceChildren(media, copy, action);
        }
      });
      shelf.classList.add('catalogue-shelf');
      refresh();
    };
    details.addEventListener('toggle', enhance);
    enhance();
  });
})();
