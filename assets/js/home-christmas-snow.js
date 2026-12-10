(() => {
  const hero = document.querySelector('.hero-video-section');
  if (!hero || hero.querySelector('.lrf-home-snow')) return;

  const style = document.createElement('style');
  style.textContent = `
    .lrf-home-snow {
      position: absolute;
      inset: 0;
      z-index: 1;
      overflow: hidden;
      pointer-events: none;
      opacity: 0;
      transition: opacity .65s ease;
      -webkit-mask-image: linear-gradient(90deg, #000 0%, #000 11%, transparent 33%, transparent 68%, #000 88%);
      mask-image: linear-gradient(90deg, #000 0%, #000 11%, transparent 33%, transparent 68%, #000 88%);
    }
    .lrf-home-snow[hidden] { display: none !important; }
    .lrf-home-snow.is-falling { opacity: 1; }
    .lrf-home-snow::before, .lrf-home-snow::after {
      content: '';
      position: absolute;
      inset: -260px -16px 0;
      background-size: 223px var(--snow-repeat);
      animation: lrf-snow-fall var(--snow-duration) linear infinite;
      animation-play-state: paused;
    }
    .lrf-home-snow::before {
      --snow-repeat: 223px;
      --snow-duration: 8s;
      background-image:
        radial-gradient(circle at 16px 48px, #fffffff0 0 .85px, transparent 2.1px),
        radial-gradient(circle at 78px 162px, #ffffffdc 0 .65px, transparent 1.65px),
        radial-gradient(circle at 94px 26px, #ffffffc9 0 .8px, transparent 1.65px),
        radial-gradient(circle at 171px 96px, #ffffffe8 0 1px, transparent 2px),
        radial-gradient(circle at 201px 192px, #ffffffdc 0 .8px, transparent 1.9px);
    }
    .lrf-home-snow::after {
      --snow-repeat: 257px;
      --snow-duration: 5.9s;
      background-position: -47px 11px;
      background-size: 271px var(--snow-repeat);
      background-image:
        radial-gradient(circle at 48px 141px, #fff 0 1.35px, transparent 2.65px),
        radial-gradient(circle at 125px 39px, #fffffff0 0 1px, transparent 2px),
        radial-gradient(circle at 206px 221px, #ffffffe8 0 1.5px, transparent 3.2px);
    }
    .lrf-home-snow.is-falling::before, .lrf-home-snow.is-falling::after { animation-play-state: running; }
    @keyframes lrf-snow-fall {
      0% { transform: translate(0, 0); }
      50% { transform: translate(9px, calc(var(--snow-repeat) * .5)); }
      100% { transform: translate(0, var(--snow-repeat)); }
    }
    @media (prefers-reduced-motion: reduce) {
      .lrf-home-snow { display: none !important; }
    }
  `;
  document.head.append(style);
  const snow = document.createElement('span');
  snow.className = 'lrf-home-snow';
  snow.setAttribute('aria-hidden', 'true');
  snow.hidden = true;
  hero.prepend(snow);

  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const idleDelay = 1400;
  let visible = !('IntersectionObserver' in window);
  let enabled = false;
  let timer = 0;
  let lastActivity = 0;

  function checkIdle() {
    timer = 0;
    if (!enabled) return;
    const remaining = idleDelay - (performance.now() - lastActivity);
    if (remaining > 0) timer = window.setTimeout(checkIdle, Math.ceil(remaining));
    else snow.classList.add('is-falling');
  }

  function activity() {
    if (!enabled) return;
    lastActivity = performance.now();
    snow.classList.remove('is-falling');
    if (!timer) timer = window.setTimeout(checkIdle, idleDelay);
  }

  function refresh() {
    const next = root.dataset.lrfHomeMode === 'christmas' && visible && !document.hidden && !reducedMotion.matches;
    if (next === enabled) return;
    enabled = next;
    snow.hidden = !enabled;
    if (enabled) activity();
    else {
      window.clearTimeout(timer);
      timer = 0;
      snow.classList.remove('is-falling');
    }
  }

  new MutationObserver(refresh).observe(root, { attributes: true, attributeFilter: ['data-lrf-home-mode'] });
  reducedMotion.addEventListener('change', refresh);
  document.addEventListener('visibilitychange', refresh);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      refresh();
    }).observe(hero);
  }
  // The homepage can scroll inside body on mobile. Scroll events do not bubble.
  window.addEventListener('scroll', activity, { passive: true, capture: true });
  for (const event of ['pointermove', 'pointerdown', 'keydown']) {
    window.addEventListener(event, activity, { passive: true });
  }
  refresh();
})();
