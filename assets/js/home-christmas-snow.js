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
      --snow-sides: linear-gradient(90deg, #000 0% 17%, #000a 29%, transparent 43% 58%, #000a 71%, #000 84%);
      --snow-fine: #fff 0 .85px, #ffffffdc 1.25px, #9fb1bf55 1.6px, transparent 2.35px;
      --snow-medium: #fff 0 1.45px, #fffffff2 1.9px, #a4b7c266 2.3px, transparent 3.3px;
      --snow-large: #fff 0 2.1px, #ffffffed 2.6px, #a6b8c16b 3.1px, transparent 4.4px;
      -webkit-mask-image: var(--snow-sides);
      mask-image: var(--snow-sides);
    }
    .lrf-home-snow[hidden] { display: none !important; }
    .lrf-home-snow.is-falling { opacity: 1; }
    .lrf-home-snow::before, .lrf-home-snow::after {
      content: '';
      position: absolute;
      inset: -260px -16px 0;
      background-size: var(--snow-width) var(--snow-repeat);
      animation: lrf-snow-fall var(--snow-duration) linear infinite;
      animation-play-state: paused;
    }
    .lrf-home-snow::before {
      --snow-width: 211px;
      --snow-repeat: 207px;
      --snow-duration: 6s;
      background-image:
        radial-gradient(circle at 13px 36px, var(--snow-fine)),
        radial-gradient(circle at 46px 126px, var(--snow-medium)),
        radial-gradient(circle at 69px 16px, var(--snow-fine)),
        radial-gradient(circle at 81px 87px, var(--snow-fine)),
        radial-gradient(circle at 106px 175px, var(--snow-medium)),
        radial-gradient(circle at 137px 30px, var(--snow-fine)),
        radial-gradient(circle at 153px 109px, var(--snow-medium)),
        radial-gradient(circle at 189px 75px, var(--snow-fine)),
        radial-gradient(circle at 191px 157px, var(--snow-fine)),
        radial-gradient(circle at 26px 187px, var(--snow-medium)),
        radial-gradient(circle at 117px 65px, var(--snow-fine)),
        radial-gradient(circle at 144px 194px, var(--snow-fine));
    }
    .lrf-home-snow::after {
      --snow-width: 239px;
      --snow-repeat: 229px;
      --snow-duration: 4.7s;
      background-position: -47px 11px;
      background-image:
        radial-gradient(circle at 36px 151px, var(--snow-large)),
        radial-gradient(circle at 106px 35px, var(--snow-medium)),
        radial-gradient(circle at 202px 213px, var(--snow-large)),
        radial-gradient(circle at 149px 117px, var(--snow-medium)),
        radial-gradient(circle at 220px 59px, var(--snow-medium)),
        radial-gradient(circle at 18px 70px, var(--snow-medium)),
        radial-gradient(circle at 84px 198px, var(--snow-large));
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
