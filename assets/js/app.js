/* Bindings can be registered before the small shared gesture module arrives. */
(() => {
    if (window.LRF_GALLERY_GESTURES) return;
    const source = document.currentScript?.src || new URL('assets/js/app.js',location.href).href;
    let ready;
    const load = () => ready || (ready = import(new URL('./gallery-swipe.mjs?v=20261101-swipe1',source).href).catch(error => { ready = null; throw error; }));
    window.LRF_GALLERY_GESTURES = Object.freeze({
        bind(element,options) {
            if (!element) return () => {};
            let cancelled = false, dispose;
            load().then(api => { if (!cancelled) dispose = api.bindGallerySwipe(element,options); }).catch(error => console.warn('Navigation tactile des photos indisponible',error));
            return () => { cancelled = true; dispose?.(); };
        }
    });
    load().catch(() => {});
})();

(()=>{
    if(document.getElementById('lrf-pwa-install-loader')) return;
    const script=document.createElement('script');
    script.id='lrf-pwa-install-loader';
    script.src='assets/js/pwa-install.js?v=20261101-selection-state2';
    script.defer=true;
    document.head.appendChild(script);
})();

/* Barre de défilement PC commune à toutes les pages publiques. */
(()=>{
    if(!window.matchMedia('(min-width: 901px)').matches) return;
    if(document.body?.classList?.contains('crm-body')) return;
    if(document.getElementById('lrf-global-scrollbar-loader')) return;
    const script=document.createElement('script');
    script.id='lrf-global-scrollbar-loader';
    script.src='assets/js/public-scrollbar.js?v=20261027-public-perf1';
    script.defer=true;
    (document.head||document.documentElement).appendChild(script);
})();

/* Curseur gant blanc et doré 3D sur PC — remplace le maillet. */
(()=>{
    if(!window.matchMedia('(pointer: fine) and (min-width: 901px)').matches) return;
    if(document.getElementById('lrf-glove-cursor-loader')) return;
    const script=document.createElement('script');
    script.id='lrf-glove-cursor-loader';
    script.src='assets/js/lrf-glove-cursor.js?v=20260902-glove1';
    script.defer=true;
    (document.head||document.documentElement).appendChild(script);
})();

function ensureMobileCss() {
    if (!window.matchMedia('(max-width: 900px)').matches) return;
    const ensure = (id, href) => {
        const path = new URL(href, location.href).pathname;
        const existing = [...document.querySelectorAll('link[rel="stylesheet"][href]')]
            .find(link => new URL(link.getAttribute('href'), location.href).pathname === path);
        if (existing) { if (!existing.id) existing.id = id; return; }
        const link = document.createElement('link');
        link.id = id; link.rel = 'stylesheet'; link.href = href;
        link.media = '(max-width: 900px)';
        document.head.appendChild(link);
    };
    ensure('lrf-mobile-enhancements', 'assets/css/mobile-enhancements.css?v=20260817-1935');
    ensure('lrf-mobile-public-v8-css', 'assets/css/mobile-public-v8.css?v=20260901-2&media=20261018');
}

ensureMobileCss();

function installNeobathConfigDataNormalizer() {
    if (window.__LRF_NEOBATH_DATA_NORMALIZER__) return;
    window.__LRF_NEOBATH_DATA_NORMALIZER__ = true;
    const nativeFetch = window.fetch.bind(window);
    const exactAccessories = {
        SIDEBAR: { label: 'Barre porte-serviette latérale SideBar', price: 115, dimensions: { label: '40 x 5 x 2,5', width: 40, height: 5, depth: 2.5 } },
        PIE35: { label: 'Pied de support en aluminium H.35', price: 38, dimensions: { label: '2,5 x 35 x 2,5', width: 2.5, height: 35, depth: 2.5 } },
        MNS1F: { label: 'Étagère à un trou', price: 70, dimensions: { label: '20 x 13,5', width: 20, height: 13.5, depth: null } },
        MNS2F: { label: 'Étagère à deux trous', price: 76, dimensions: { label: '20 x 13,5', width: 20, height: 13.5, depth: null } }
    };

    window.fetch = async (...args) => {
        const response = await nativeFetch(...args);
        const url = String(typeof args[0] === 'string' ? args[0] : args[0]?.url || '');
        if (!url.includes('assets/data/neobath-config-data.json') || !response.ok) return response;
        try {
            const data = await response.clone().json();
            data.items = (Array.isArray(data.items) ? data.items : []).filter(item => {
                if (item?.collection !== 'ANIMA' || item?.category !== 'module') return true;
                const page = Number(item?.source?.page || 0);
                return page === 65 || page === 66;
            });
            data.items.forEach(item => {
                const patch = exactAccessories[String(item?.ref || '').toUpperCase()];
                if (!patch || item?.collection !== 'DNA') return;
                item.category = 'accessory';
                item.label = patch.label;
                item.dimensions = patch.dimensions;
                item.prices = [{ key: 'standard', label: 'Tarif', price: patch.price }];
            });
            const headers = new Headers(response.headers);
            headers.set('content-type', 'application/json; charset=utf-8');
            return new Response(JSON.stringify(data), {
                status: response.status,
                statusText: response.statusText,
                headers
            });
        } catch (error) {
            console.warn('Normalisation des données NEOBATH impossible :', error);
            return response;
        }
    };
}

function installProSessionBridge() {
    if (document.getElementById('lrf-pro-session-bridge')) return;
    const script = document.createElement('script');
    script.id = 'lrf-pro-session-bridge';
    script.src = 'assets/js/pro-session-bridge.js?v=20261119-partners1';
    script.defer = true;
    document.head.appendChild(script);
}

const JARVIS_ENABLED = false;
function installJarvisWeb(force = false) {
    if (!JARVIS_ENABLED) return;
    if (window.Capacitor?.isNativePlatform?.()) return;
    if (document.getElementById('lrf-web-jarvis')) return;
    const existing = document.getElementById('lrf-jarvis-web-loader');
    if (existing) {
        if (!force) return;
        existing.remove();
    }
    const script = document.createElement('script');
    script.id = 'lrf-web-jarvis-loader';
    script.src = 'assets/js/jarvis-web.js?v=20260819-0248';
    script.async = false;
    script.onload = () => {
        if (!document.getElementById('lrf-web-jarvis')) {
            setTimeout(() => installJarvisWeb(true), 350);
        }
    };
    script.onerror = () => console.warn('Chargement Jarvis IA web impossible.');
    document.head.appendChild(script);
}

function installNeobathDnaTariffFix() {
    if (!window.location.pathname.toLowerCase().endsWith('tarifs-pro.html')) return;

    const patchLink = () => {
        document.querySelectorAll('a[href="assets/pdf/neobathDNA.pdf"]').forEach(link => {
            link.setAttribute('href', 'tarif-neobath-dna.html');
            link.setAttribute('target', '_blank');
            link.setAttribute('rel', 'noopener');

            const row = link.closest('.pro-info-row');
            if (!row) return;
            const title = row.querySelector('strong');
            const description = row.querySelector('span');
            if (title) title.textContent = 'Tarif DNA';
            if (description) description.textContent = 'Tarif public HT officiel de la gamme DNA.';
        });
    };

    patchLink();
    const grid = document.getElementById('grid-tarifs');
    if (grid && !grid.dataset.dnaTariffObserver) {
        grid.dataset.dnaTariffObserver = '1';
        new MutationObserver(patchLink).observe(grid, { childList: true, subtree: true });
    }
}

function installProEmptyPlaceholders() {
    if (!window.location.pathname.toLowerCase().endsWith('tarifs-pro.html')) return;
    const login = document.getElementById('login-section');
    if (!login || login.dataset.emptyPlaceholderObserver) return;

    const clearExamples = () => {
        const code = document.getElementById('pro-lrf-code');
        const dep = document.getElementById('pro-dept');
        if (code) code.setAttribute('placeholder', '');
        if (dep) dep.setAttribute('placeholder', '');
    };

    clearExamples();
    login.dataset.emptyPlaceholderObserver = '1';
    new MutationObserver(clearExamples).observe(login, { childList: true, subtree: true });
}

function installInspirationsNeobathPdf() {
    const path = window.location.pathname.toLowerCase();
    if (!path.endsWith('univers.html') && path !== '/' && !path.endsWith('/')) return;
    if (!document.getElementById('products-grid')) return;

    const loadSwatches = () => {
        if (!document.getElementById('lrf-neobath-pdf-swatches-css')) {
            const css = document.createElement('link');
            css.id = 'lrf-neobath-pdf-swatches-css';
            css.rel = 'stylesheet';
            css.href = 'assets/css/neobath-pdf-swatches.css?v=20260818a';
            document.head.appendChild(css);
        }
        if (!document.getElementById('lrf-neobath-pdf-swatches')) {
            const swatches = document.createElement('script');
            swatches.id = 'lrf-neobath-pdf-swatches';
            swatches.src = 'assets/js/neobath-pdf-swatches.js?v=20260818a';
            swatches.defer = true;
            document.body.appendChild(swatches);
        }
    };

    const loadHelper = () => {
        if (!document.getElementById('lrf-neobath-pdf-helper')) {
            const helper = document.createElement('script');
            helper.id = 'lrf-neobath-pdf-helper';
            helper.src = 'assets/js/inspirations-pdf-images.js?v=20260818e';
            helper.defer = true;
            document.body.appendChild(helper);
        }
        loadSwatches();
    };

    if (window.pdfjsLib) {
        loadHelper();
        return;
    }

    const existing = document.getElementById('lrf-pdfjs');
    if (existing) {
        existing.addEventListener('load', loadHelper, { once: true });
        return;
    }

    const pdfjs = document.createElement('script');
    pdfjs.id = 'lrf-pdfjs';
    pdfjs.src = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js';
    pdfjs.onload = loadHelper;
    pdfjs.onerror = () => console.warn('Impossible de charger PDF.js pour les visuels NEOBATH.');
    document.body.appendChild(pdfjs);
}

function installCurrentContactNumbers() {
    const JEROME_OLD = ['+33766059922', '+33 7 66 05 99 22', '07 66 05 99 22'];
    const JEROME_TEL = '+33766040361';
    const JEROME_DISPLAY = '07 66 04 03 61';

    document.querySelectorAll('a[href^="tel:"]').forEach(link => {
        const href = String(link.getAttribute('href') || '');
        const text = String(link.textContent || '');
        if (JEROME_OLD.some(value => href.includes(value.replace(/\s+/g, ''))) || text.includes('07 66 05 99 22')) {
            link.setAttribute('href', `tel:${JEROME_TEL}`);
            link.textContent = text.replace('07 66 05 99 22', JEROME_DISPLAY);
            const aria = link.getAttribute('aria-label');
            if (aria) link.setAttribute('aria-label', aria.replace('07 66 05 99 22', JEROME_DISPLAY));
        }
    });

    document.querySelectorAll('script[type="application/ld+json"]').forEach(script => {
        let text = script.textContent || '';
        JEROME_OLD.forEach(value => { text = text.split(value).join(value.startsWith('+33 ') ? '+33 7 66 04 03 61' : value.startsWith('+337') ? JEROME_TEL : JEROME_DISPLAY); });
        script.textContent = text;
    });
}

function installContactPriority() {
    if (!window.location.pathname.toLowerCase().endsWith('contact.html')) return;

    const intro = document.querySelector('.contact-intro');
    if (intro) intro.textContent = intro.textContent.replace('Jérôme et Coryne', 'Coryne et Jérôme');

    const select = document.getElementById('agent-select');
    if (select) {
        const both = [...select.options].find(o => o.value === 'deux');
        const jerome = [...select.options].find(o => o.value === 'jerome');
        const coryne = [...select.options].find(o => o.value === 'coryne');
        if (both) both.textContent = 'Coryne & Jérôme';
        if (coryne && jerome) select.insertBefore(coryne, jerome);
    }

    const stack = document.querySelector('.agent-stack');
    if (stack) {
        const cards = [...stack.querySelectorAll('.agent-info-card')];
        const coryneCard = cards.find(card => /coryne/i.test(card.textContent));
        const jeromeCard = cards.find(card => /jérôme|jerome/i.test(card.textContent));
        const teamCard = stack.querySelector('.team-card');
        if (coryneCard && teamCard) teamCard.insertAdjacentElement('afterend', coryneCard);
        if (jeromeCard && coryneCard) coryneCard.insertAdjacentElement('afterend', jeromeCard);
    }
}

installNeobathConfigDataNormalizer();
installProSessionBridge();
installJarvisWeb();

/* Navigation publique : seul le tiroir mobile est modifié. */
function installPublicMobileDrawer(burger, list) {
    const header = burger.closest('header');
    if (!header || !list.matches('.main-nav') || document.body.classList.contains('crm-body')) return false;

    const mobile = window.matchMedia('(max-width: 900px)');
    const style = document.createElement('style');
    style.textContent = `
      @media (max-width:900px) {
        html body:not(.crm-body) header nav ul[data-lrf-mobile-drawer]:is(#lrf-mobile-public-drawer,[id]) {
          position:fixed!important; inset:var(--lrf-drawer-top,76px) 0 auto auto!important;
          height:auto!important; min-height:0!important;
          max-height:calc(100vh - var(--lrf-drawer-top,76px))!important;
          max-height:calc(100dvh - var(--lrf-drawer-top,76px))!important;
          width:min(88vw,400px)!important; max-width:100%!important;
          box-sizing:border-box!important; overflow-y:auto!important; overscroll-behavior:contain;
          display:flex!important; flex-direction:column!important; align-items:stretch!important;
          justify-content:flex-start!important; gap:4px!important; margin:0!important;
          padding:18px 14px calc(18px + env(safe-area-inset-bottom))!important;
          background:linear-gradient(155deg,#f9f6ec,#fffefa 74%)!important;
          border:1px solid #e8dfc9!important; border-right:0!important;
          border-radius:0 0 0 26px!important;
          box-shadow:-16px 18px 46px #152b2260!important;
          z-index:100010!important; visibility:hidden!important; pointer-events:none!important;
          transform:translateX(106%)!important;
          transition:transform .23s ease,visibility 0s linear .23s!important;
        }
        html body:not(.crm-body) header nav ul[data-lrf-mobile-drawer]:is(#lrf-mobile-public-drawer,[id]).active {
          visibility:visible!important; pointer-events:auto!important; transform:none!important;
          transition-delay:0s!important;
        }
        html body:not(.crm-body) header nav ul[data-lrf-mobile-drawer]:is(#lrf-mobile-public-drawer,[id]) > li {
          display:block!important; flex:0 0 auto!important; width:100%!important;
          margin:0!important; padding:0!important; border:0!important;
        }
        html body:not(.crm-body) header nav ul[data-lrf-mobile-drawer]:is(#lrf-mobile-public-drawer,[id]) .lrf-drawer-heading {
          box-sizing:border-box; padding:4px 11px 10px!important; color:#52685b;
          font:700 .72rem/1.3 system-ui,sans-serif; text-transform:uppercase; letter-spacing:.14em;
        }
        html body:not(.crm-body) header nav ul[data-lrf-mobile-drawer]:is(#lrf-mobile-public-drawer,[id]) > li > a {
          box-sizing:border-box!important; display:flex!important; justify-content:space-between!important;
          align-items:center!important; gap:10px!important; width:100%!important; min-height:44px!important;
          margin:0!important; padding:9px 11px!important; border:1px solid transparent!important;
          border-radius:11px!important; text-align:left!important; text-transform:none!important;
          color:#284235!important; text-shadow:none!important; background:transparent!important;
          box-shadow:none!important; letter-spacing:0!important; line-height:1.24!important;
          font-size:.94rem!important; font-weight:650!important; opacity:1!important; white-space:normal!important;
          -webkit-tap-highlight-color:#dbe8dc;
        }
        html body:not(.crm-body) header nav ul[data-lrf-mobile-drawer]:is(#lrf-mobile-public-drawer,[id]) > li > a::before {
          display:none!important;
        }
        html body:not(.crm-body) header nav ul[data-lrf-mobile-drawer]:is(#lrf-mobile-public-drawer,[id]) > li > a::after {
          display:block!important; content:''!important; position:static!important; inset:auto!important;
          flex:0 0 6px; width:6px!important; height:6px!important; margin:0 2px 0 0!important;
          background:transparent!important; border-radius:0!important; border:0!important;
          border-right:1.5px solid currentColor!important; border-top:1.5px solid currentColor!important;
          transform:rotate(45deg)!important; opacity:.72!important; box-shadow:none!important;
        }
        html body:not(.crm-body) header nav ul[data-lrf-mobile-drawer]:is(#lrf-mobile-public-drawer,[id]) > li > a.lrf-cersaie-news-tab {
          color:#664a1e!important; background:#f3e8ce!important; font-size:.82rem!important;
        }
        html body:not(.crm-body) header nav ul[data-lrf-mobile-drawer]:is(#lrf-mobile-public-drawer,[id]) > li > a.active,
        html body:not(.crm-body) header nav ul[data-lrf-mobile-drawer]:is(#lrf-mobile-public-drawer,[id]) > li > a[aria-current="page"],
        html body:not(.crm-body) header nav ul[data-lrf-mobile-drawer]:is(#lrf-mobile-public-drawer,[id]) > li > a:not(.agent-btn):active {
          background:#dfeadf!important; border-color:#cddccd!important; color:#163b2d!important;
        }
        html body:not(.crm-body) header nav ul[data-lrf-mobile-drawer]:is(#lrf-mobile-public-drawer,[id]) > li > a.agent-btn {
          margin-top:8px!important; background:#234738!important; border-color:#234738!important;
          color:#fff9e6!important; font-weight:750!important;
        }
        html body:not(.crm-body) header nav ul[data-lrf-mobile-drawer]:is(#lrf-mobile-public-drawer,[id]) > li > a:focus-visible {
          outline:2px solid #8a641c!important; outline-offset:1px;
        }
        .lrf-mobile-drawer-shade {
          position:fixed; z-index:999; inset:var(--lrf-drawer-top,76px) 0 0;
          background:#11271ebb; touch-action:none;
        }
        .lrf-mobile-drawer-shade[hidden] {display:none!important}
        html.lrf-mobile-drawer-open, html.lrf-mobile-drawer-open body {overscroll-behavior:none;overflow:hidden!important}
      }
      @media (min-width:901px) { .lrf-mobile-drawer-shade,.lrf-drawer-heading {display:none!important} }
      @media (max-width:900px) and (prefers-reduced-motion:reduce) {
        html body:not(.crm-body) header nav ul[data-lrf-mobile-drawer]:is(#lrf-mobile-public-drawer,[id]) {transition:none!important}
      }`;
    document.head.append(style);

    const root = document.documentElement;
    // Keep the backdrop in the header stacking context, alongside the active list.
    const shade = document.createElement('div');
    shade.className = 'lrf-mobile-drawer-shade';
    shade.hidden = true;
    shade.setAttribute('aria-hidden', 'true');
    list.parentElement.append(shade);
    list.dataset.lrfMobileDrawer = '';
    if (!list.id) list.id = 'lrf-mobile-public-drawer';
    const heading = document.createElement('li');
    heading.className = 'lrf-drawer-heading';
    heading.setAttribute('aria-hidden', 'true');
    heading.textContent = 'Explorer Le Roy Factory';

    let open = false;
    const updateTop = () => {
        if (mobile.matches) header.style.setProperty('--lrf-drawer-top', Math.max(0, Math.ceil(header.getBoundingClientRect().bottom)) + 'px');
    };
    const links = () => [...list.querySelectorAll('a[href]')].filter(link => link.getClientRects().length);
    const safeFocus = el => el?.focus({preventScroll:true});
    function setOpen(next, restore = true) {
        const wasOpen = open;
        open = Boolean(next && mobile.matches);
        burger.classList.toggle('active', open);
        list.classList.toggle('active', open);
        root.classList.toggle('lrf-mobile-drawer-open', open);
        shade.hidden = !open;
        list.inert = mobile.matches && !open;
        if (mobile.matches) {
            if (!heading.isConnected) list.prepend(heading);
            burger.setAttribute('aria-controls', list.id);
            burger.setAttribute('aria-expanded', String(open));
            burger.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
        } else {
            heading.remove();
            burger.removeAttribute('aria-controls');
            burger.removeAttribute('aria-expanded');
            burger.setAttribute('aria-label', 'Menu');
        }
        if (open) {
            updateTop();
            list.scrollTop = 0;
            safeFocus(links()[0] || burger);
        } else if (wasOpen && restore) {
            safeFocus(burger);
        }
    }

    burger.addEventListener('click', () => {
        if (mobile.matches) setOpen(!open);
    });
    list.addEventListener('click', event => {
        if (open && event.target.closest('a[href]')) setOpen(false);
    });
    shade.addEventListener('click', () => setOpen(false));
    document.addEventListener('keydown', event => {
        if (!open) return;
        if (event.key === 'Escape') {
            event.preventDefault();
            setOpen(false);
        } else if (event.key === 'Tab') {
            const focusables = [burger, ...links()];
            const current = focusables.indexOf(document.activeElement);
            const next = current < 0 ? (event.shiftKey ? focusables.length - 1 : 0)
                : (current + (event.shiftKey ? -1 : 1) + focusables.length) % focusables.length;
            event.preventDefault();
            focusables[next].focus();
        }
    });
    const onBreakpoint = () => setOpen(false, false);
    if (mobile.addEventListener) mobile.addEventListener('change', onBreakpoint);
    else mobile.addListener(onBreakpoint);
    window.addEventListener('resize', updateTop, {passive:true});
    window.addEventListener('pageshow', () => setOpen(false, false));
    if (typeof ResizeObserver === 'function') new ResizeObserver(updateTop).observe(header);
    setOpen(false, false);
    return true;
}

document.addEventListener('DOMContentLoaded', () => {
    installJarvisWeb();

    const burgerBtn = document.querySelector('.burger-btn');
    const mainNav = document.querySelector('header nav ul');

    if (burgerBtn && mainNav && !installPublicMobileDrawer(burgerBtn, mainNav)) {
        burgerBtn.addEventListener('click', () => {
            burgerBtn.classList.toggle('active');
            mainNav.classList.toggle('active');
        });

        mainNav.querySelectorAll('a').forEach(link => {
            link.addEventListener('click', () => {
                burgerBtn.classList.remove('active');
                mainNav.classList.remove('active');
            });
        });
    }

    document.addEventListener('click', (e) => {
        const card = e.target.closest('.card-premium, .card, .partner-card, .inspiration-card, .realisation-card, #grid-catalogues > div');
        if (card) {
            document.querySelectorAll('.is-selected').forEach(c => c.classList.remove('is-selected'));
            card.classList.add('is-selected');
        }
    });

    installNeobathDnaTariffFix();
    installInspirationsNeobathPdf();
    installCurrentContactNumbers();
    installContactPriority();
    installProEmptyPlaceholders();

    if (window.location.pathname.toLowerCase().endsWith('tarifs-pro.html')) {
        import('./tarifs-pro-client-access.js?v=20261214-saxso-same-tab')
            .then(() => installProEmptyPlaceholders())
            .catch(err => console.error('Erreur chargement accès tarifs PRO client :', err));
    }
});

(() => {
    const page = (window.location.pathname.split('/').pop() || 'index.html').toLowerCase();
    const premiumPages = new Set(['index.html','partenaires.html','univers.html','realisations.html','catalogues.html','tarifs-pro.html','contact.html']);
    if (!premiumPages.has(page) || document.getElementById('lrf-premium-public-theme')) return;
    const script = document.createElement('script');
    script.id = 'lrf-premium-public-theme';
    script.src = 'assets/js/premium-public-theme.js?v=20261107-bathroom-group2';
    script.defer = true;
    document.head.appendChild(script);
})();
