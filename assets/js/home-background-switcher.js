(() => {
  const hero = document.querySelector('.hero-video-section');
  if (!hero) return;

  const modes = ['christmas', 'light', 'dark'];
  const labels = { christmas: 'Noël', light: 'clair', dark: 'sombre' };
  const savedKey = 'lrf-home-screen-mode';
  const root = document.documentElement;
  const logo = hero.querySelector('.hero-logo');
  const controls = hero.querySelectorAll('.lrf-home-mode-toggle, .lrf-screen-test-button');

  function nextMode(mode) {
    return modes[(modes.indexOf(mode) + 1) % modes.length];
  }

  function applyMode(mode) {
    root.dataset.lrfHomeMode = mode;
    const dark = mode === 'dark';
    hero.classList.toggle('lrf-home-light-mode', !dark);
    hero.classList.toggle('lrf-home-dark-mode', dark);
    if (logo) {
      logo.src = dark ? 'assets/img/performance-20261027/brand-wordmark-gold.svg'
                      : 'assets/img/performance-20261027/brand-wordmark-wine.svg';
    }
    const description = 'Fond ' + labels[mode] + ' · Passer au fond ' + labels[nextMode(mode)];
    for (const button of controls) {
      button.setAttribute('aria-label', description);
      button.title = description;
    }
  }

  let screenChanges = 0;
  function changeMode() {
    const mode = nextMode(root.dataset.lrfHomeMode);
    applyMode(mode);
    try { localStorage.setItem(savedKey, mode); } catch (_) { /* Keep this page usable without storage. */ }
    if (window.innerWidth < 1000 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (++screenChanges === 3) {
      screenChanges = 0;
      window.lrfPlayChristmasChameleon?.('screen');
    }
  }

  for (const button of controls) button.addEventListener('click', changeMode);
  window.addEventListener('storage', (event) => {
    if (event.key === savedKey || event.key === null) {
      applyMode(modes.includes(event.newValue) ? event.newValue : root.dataset.lrfDefaultHomeMode);
    }
  });
  applyMode(root.dataset.lrfHomeMode);
})();
