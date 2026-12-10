(() => {
  'use strict';
  if (window.__LRF_CAMELEON_VIDEO_EASTER__) return;
  window.__LRF_CAMELEON_VIDEO_EASTER__ = true;

  const sources = {
    logo: new URL('../img/cameleon-noel-logo.webp', document.currentScript.src).href,
    screen: new URL('../img/cameleon-noel-screen.webp', document.currentScript.src).href
  };
  const wideScreen = window.matchMedia('(min-width: 1000px)');
  const coarsePointer = window.matchMedia('(pointer: coarse)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const logoEnabled = () => wideScreen.matches && !coarsePointer.matches && !reducedMotion.matches;

  function playCameleon(scene = 'logo') {
    if (!sources[scene] || !wideScreen.matches || reducedMotion.matches ||
        (scene === 'logo' && coarsePointer.matches) || window.__LRF_CAMELEON_ANY_RUNNING__) return;

    window.__LRF_CAMELEON_ANY_RUNNING__ = true;
    const stage = document.createElement('div');
    stage.id = 'lrf-cameleon-video-stage';
    stage.setAttribute('aria-hidden', 'true');
    stage.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:2147483000';

    const image = new Image();
    image.alt = '';
    image.draggable = false;
    image.style.cssText = 'position:absolute;left:0;display:block;width:100vw;height:auto;max-width:none;opacity:1';
    image.style.bottom = scene === 'screen' ? '-20vh' : '-9vh';
    stage.appendChild(image);
    document.body.appendChild(stage);

    // Both WebP sequences are single-play animations lasting ten seconds.
    let timer = window.setTimeout(cleanup, 30000);
    function cleanup() {
      if (!stage.isConnected) return;
      clearTimeout(timer);
      stage.remove();
      window.__LRF_CAMELEON_ANY_RUNNING__ = false;
      window.removeEventListener('pagehide', cleanup);
      wideScreen.removeEventListener('change', cleanup);
      reducedMotion.removeEventListener('change', cleanup);
    }
    image.addEventListener('load', () => {
      if (!stage.isConnected) return;
      clearTimeout(timer);
      timer = window.setTimeout(cleanup, 10000);
    }, { once: true });
    image.addEventListener('error', cleanup, { once: true });
    window.addEventListener('pagehide', cleanup, { once: true });
    wideScreen.addEventListener('change', cleanup);
    reducedMotion.addEventListener('change', cleanup);
    image.src = sources[scene];
  }
  window.lrfPlayChristmasChameleon = playCameleon;

  function bindLogo() {
    const logo = document.querySelector('header .logo');
    if (!logo || logo.dataset.lrfCameleonVideoBound) return;
    logo.dataset.lrfCameleonVideoBound = '1';
    let timer = 0;
    logo.addEventListener('click', event => {
      if (!logoEnabled() || event.detail === 0 || event.button !== 0 ||
          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      event.stopPropagation();
      if (timer) {
        clearTimeout(timer);
        timer = 0;
        playCameleon();
      } else {
        timer = window.setTimeout(() => {
          timer = 0;
          location.assign(logo.href);
        }, 320);
      }
    }, true);
    logo.addEventListener('dblclick', event => {
      if (!logoEnabled()) return;
      event.preventDefault();
      event.stopPropagation();
      clearTimeout(timer);
      timer = 0;
      playCameleon();
    }, true);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindLogo, { once: true });
  } else {
    bindLogo();
  }
})();
