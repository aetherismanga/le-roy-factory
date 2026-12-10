(() => {
  const hero = document.querySelector('.hero-video-section');
  const control = hero?.querySelector('.lrf-home-mode-toggle');
  if (!control) return;

  const root = document.documentElement;
  const logo = hero.querySelector('.hero-logo');
  const modeKey = 'lrf-home-screen-mode';
  const normalKey = 'lrf-home-normal-mode';
  const isNormal = mode => mode === 'light' || mode === 'dark';
  let normalMode = 'light';
  try {
    if (localStorage.getItem(normalKey) === 'dark') normalMode = 'dark';
  } catch (_) { /* A blocked store only affects remembering the choice. */ }

  function applyMode(mode) {
    if (isNormal(mode)) normalMode = mode;
    root.dataset.lrfHomeMode = mode;
    const dark = mode === 'dark';
    hero.classList.toggle('lrf-home-light-mode', !dark);
    hero.classList.toggle('lrf-home-dark-mode', dark);
    control.setAttribute('aria-checked', String(mode === 'christmas'));
    if (logo) {
      logo.src = dark ? 'assets/img/performance-20261027/brand-wordmark-gold.svg'
                      : 'assets/img/performance-20261027/brand-wordmark-wine.svg';
    }
  }

  let screenChanges = 0;
  control.addEventListener('click', () => {
    const next = root.dataset.lrfHomeMode === 'christmas' ? normalMode : 'christmas';
    applyMode(next);
    try {
      localStorage.setItem(normalKey, normalMode);
      localStorage.setItem(modeKey, next);
    } catch (_) { /* The switch still works for the current page. */ }
    if (window.innerWidth < 1000 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (++screenChanges === 3) {
      screenChanges = 0;
      window.lrfPlayChristmasChameleon?.('screen');
    }
  });

  window.addEventListener('storage', event => {
    if (event.key === normalKey || event.key === null) {
      normalMode = event.newValue === 'dark' ? 'dark' : 'light';
    }
    if (event.key === modeKey || event.key === null) {
      const mode = event.newValue;
      applyMode(isNormal(mode) || mode === 'christmas' ? mode : root.dataset.lrfDefaultHomeMode);
    }
  });
  applyMode(root.dataset.lrfHomeMode);
})();
