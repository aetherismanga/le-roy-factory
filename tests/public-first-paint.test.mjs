import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const themed=['index.html','partenaires.html','univers.html','univers-ios.html','realisations.html','catalogues.html','tarifs-pro.html','contact.html','agent.html','configurateurs.html','configurateur-elios-pose.html','configurateur-croisillons.html','configurateur-plots.html'];
const mobile=[...themed,'configurateur-elios-pose-v2.html','mentions-legales.html','configurateur-joints.html','univers-elios-preview.html','politique-confidentialite.html'];
const css=['lrf-premium-v2.css','lrf-soft-pages-v3.css','lrf-final-v4.css','lrf-hotfix-v5.css','lrf-logo-scale-v9.css'];
test('the final public theme exists in the parsed HTML before deferred scripts execute',()=>{
  for(const page of themed){const source=read(page),head=source.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1]||'',body=source.match(/<body\b[^>]*>/i)?.[0]||'';assert.match(body,/\blrf-premium-v2\b/,page);assert.match(body,new RegExp('\\blrf-page-'+(page.startsWith('univers')?'univers':page.replace('.html',''))+'\\b'),page);if(page!=='index.html')assert.match(body,/\blrf-light-page\b/,page);const positions=css.map(name=>head.indexOf('assets/css/'+name));assert.ok(positions.every(n=>n>=0),page+' critical CSS');assert.deepEqual(positions.slice().sort((a,b)=>a-b),positions,page+' theme cascade');assert.match(head,/lrf-logo-scale-v9\.css\?v=20261107-logo-rond1/,page);}
});
test('mobile CSS is available in the initial head, once and in the final cascade',()=>{
 for(const page of mobile){const source=read(page),head=source.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1]||'';for(const name of ['mobile-enhancements.css','mobile-public-v8.css']){const links=[...head.matchAll(/<link\b[^>]*>/gi)].map(m=>m[0]).filter(tag=>tag.includes(name));assert.equal(links.length,1,page+' '+name);assert.match(links[0],/media=["']\(max-width:\s*900px\)["']/,page);}assert.ok(head.indexOf('mobile-enhancements.css')<head.lastIndexOf('mobile-public-v8.css'),page);for(const name of css)if(head.includes(name))assert.ok(head.indexOf(name)<head.lastIndexOf('mobile-public-v8.css'),page+' mobile final override');}
});
test('the source header, navigation and footer already match their final enhanced state',()=>{
 for(const page of themed){const source=read(page),header=source.match(/<header\b[^>]*>([\s\S]*?)<\/header>/i)?.[1]||'',footer=source.match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/i)?.[1]||'';assert.match(header,/lrf-monogram-header/,page);assert.match(header,/logo03lrf\.png/,page);assert.doesNotMatch(header,/brand-wordmark|lrf-wordmark-header|bandeau0[12]\.png/,page);assert.match(header,/href=["']configurateurs\.html["']/,page);assert.doesNotMatch(header,/href=["']actualite-cersaie\.html["']/,page);assert.doesNotMatch(footer,/lrf-footer-brand|brand-wordmark|logo03lrf\.png/,page);}
});
function dom(existing=[]){const links=existing.map(href=>({id:'',getAttribute:name=>name==='href'?href:null}));const appended=[];return {links,appended,document:{querySelectorAll:()=>links,getElementById:()=>null,createElement:()=>({getAttribute(name){return this[name]||null;}}),head:{appendChild(link){links.push(link);appended.push(link);}}}};}
test('mobile hydration reuses cached stylesheet URLs across query-version and ID differences',()=>{
 const source=read('assets/js/app.js');const definition=source.slice(source.indexOf('function ensureMobileCss() {'),source.indexOf('\nensureMobileCss();'));
 const existing=dom(['assets/css/mobile-enhancements.css?v=previous','assets/css/mobile-public-v8.css?v=previous']);vm.runInNewContext(definition+'\nensureMobileCss();',{...existing,URL,location:{href:'https://leroyfactory.fr/catalogues.html'},window:{matchMedia:()=>({matches:true})}});assert.equal(existing.appended.length,0);assert.equal(existing.links.length,2);
 const fallback=dom();vm.runInNewContext(definition+'\nensureMobileCss();',{...fallback,URL,location:{href:'https://leroyfactory.fr/catalogues.html'},window:{matchMedia:()=>({matches:true})}});assert.equal(fallback.appended.length,2);assert.ok(fallback.appended.every(link=>link.media==='(max-width: 900px)'));
});
test('theme hydration reuses a matching head stylesheet even without its legacy ID',()=>{
 const source=read('assets/js/premium-public-theme.js');const definition=source.slice(source.indexOf('  const addStylesheet ='),source.indexOf("  addStylesheet('lrf-premium-v2-css'"));const fixture=dom(['assets/css/lrf-premium-v2.css?v=previous']);vm.runInNewContext(definition+"addStylesheet('lrf-premium-v2-css','assets/css/lrf-premium-v2.css?v=current');",{...fixture,URL,location:{href:'https://leroyfactory.fr/contact.html'}});assert.equal(fixture.appended.length,0);assert.equal(fixture.links[0].id,'lrf-premium-v2-css');
});

test('the saved home screen mode or monthly default is chosen before first paint', () => {
  const page = read('index.html');
  const script = page.match(/<script id="lrf-home-first-paint">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script);
  assert.ok(page.indexOf('lrf-home-first-paint') < page.indexOf('<body'));
  for (const [month, defaultMode] of [[11, 'christmas'], [0, 'light'], [10, 'light']]) {
    const Clock = class { getMonth() { return month; } };
    for (const saved of ['christmas', 'dark', 'light', null, 'invalid', 'storage blocked']) {
      const document = { documentElement: { dataset: {} } };
      const localStorage = { getItem() { if (saved === 'storage blocked') throw Error('blocked'); return saved; } };
      vm.runInNewContext(script, { document, localStorage, Date: Clock });
      const expected = ['christmas', 'light', 'dark'].includes(saved) ? saved : defaultMode;
      assert.equal(document.documentElement.dataset.lrfHomeMode, expected);
      assert.equal(document.documentElement.dataset.lrfDefaultHomeMode, defaultMode);
    }
  }
  for (const asset of ['sapin-faience-pc.webp', 'sapin-faience-mobile.webp', 'home-desktop-dark.webp',
    'home-mobile-dark.webp', 'bathroom-wide-light.webp', 'home-mobile-light.webp',
    'brand-wordmark-wine.svg', 'brand-wordmark-gold.svg']) assert.ok(page.includes(asset), asset);
  assert.doesNotMatch(page, /<img class="hero-logo"[^>]*logo03lrf\.png/);
});

test('the Christmas switch restores the normal background and remembers its state', () => {
  const page = read('index.html');
  assert.match(page, /class="lrf-home-mode-toggle" role="switch"/);
  assert.doesNotMatch(page, /lrf-home-collections|lrf-screen-test-button|lrf-home-cycle-icon/);
  const source = read('assets/js/home-background-switcher.js');
  const root = { dataset: { lrfHomeMode: 'dark', lrfDefaultHomeMode: 'light' } };
  const button = {
    addEventListener(type, handler) { this[type] = handler; },
    setAttribute(name, value) { this[name] = value; }
  };
  const hero = { querySelector: name => name === '.lrf-home-mode-toggle' ? button : null, classList: { toggle() {} } };
  const storage = new Map();
  const events = {};
  const cameos = [];
  const window = {
    innerWidth: 1400,
    matchMedia: () => ({ matches: false }),
    lrfPlayChristmasChameleon: (origin) => cameos.push(origin),
    addEventListener(type, handler) { events[type] = handler; }
  };
  const loadController = () => vm.runInNewContext(source, {
    document: { documentElement: root, querySelector: () => hero }, window,
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) }
  });
  loadController();
  assert.equal(storage.size, 0, 'loading the page keeps the seasonal default automatic');
  assert.equal(button['aria-checked'], 'false');
  for (const mode of ['christmas', 'dark', 'christmas']) {
    button.click();
    assert.equal(root.dataset.lrfHomeMode, mode);
    assert.equal(storage.get('lrf-home-screen-mode'), mode);
    assert.equal(storage.get('lrf-home-normal-mode'), 'dark');
    assert.equal(button['aria-checked'], String(mode === 'christmas'));
  }
  assert.deepEqual(cameos, ['screen']);
  loadController();
  button.click();
  assert.equal(root.dataset.lrfHomeMode, 'dark', 'turning off after a reload restores a legacy dark choice');
  events.storage({ key: 'lrf-home-screen-mode', newValue: 'light' });
  assert.equal(root.dataset.lrfHomeMode, 'light');
  button.click();
  button.click();
  assert.equal(root.dataset.lrfHomeMode, 'light', 'a new normal choice also updates the switch');
  events.storage({ key: null, newValue: null });
  assert.equal(root.dataset.lrfHomeMode, 'light', 'clearing preferences restores the seasonal default');
  assert.doesNotMatch(read('assets/js/premium-public-theme.js'), /heroLogo\.src\s*=/);
});

test('the mobile promotion rail has one video trigger between VIEW and Elios', () => {
  const page = read('index.html');
  assert.equal((page.match(/data-lrf-video-open/g) || []).length, 2);
  assert.doesNotMatch(page,/bulbo-mobile-trigger/);
  const rail = page.match(/<div class="lrf-mobile-banner-rail"[^>]*>([\s\S]*?)<\/div>/)?.[1];
  assert.ok(rail);
  assert.match(rail,/viewlots26-header[\s\S]*?lrf-video-banner--mobile[\s\S]*?elios-rentree-mobile/);
  assert.match(rail,/aria-label="Vidéos Le Roy Factory"[^>]*aria-haspopup="dialog"/);
});

test('the home hero, news rail and mobile promotion row are parsed with their final controls',()=>{
 const source=read('index.html'),head=source.split('</head>')[0],body=source.split('<body')[1];
 assert.match(head,/<link id="lrf-home-promotions-css"[^>]+home-promotions\.css/);
 const tags=[...body.matchAll(/<(?:a|button|div)\b[^>]*>/g)].map(match=>match[0]);
 for(const name of ['lrf-desktop-promo-stack','viewlots26-desktop','aq-lisboa-desktop','elios-rentree-desktop','viewlots26-header','revi-header-promo','aq-lisboa-mobile','elios-rentree-mobile','lrf-home-mode-toggle']){
  assert.equal(tags.filter(tag=>(tag.match(/class="([^"]*)"/)?.[1]||'').split(/\s+/).includes(name)).length,1,name+' appears once before scripts');
 }
 assert.equal(tags.filter(tag=>tag.includes('id="lrf-open-search"')).length,1);
 assert.match(body,/nav-container revi-promos-ready/);
 assert.doesNotMatch(body,/<a[^>]+class="hero-btn btn-gold">Nos partenaires<\/a>/);
 assert.doesNotMatch(source,/data-bilt-black-friday|bilt-talox-home\.js|bilt-black-friday-home\.css/);
 const positions=['viewlots26-desktop','aq-lisboa-desktop','elios-rentree-desktop'].map(name=>body.indexOf('class="'+name+'"'));
 assert.deepEqual(positions.slice().sort((a,b)=>a-b),positions,'news order is final');
});
test('initial home promotion CSS preserves every existing runtime presentation rule in order',()=>{
 const bundled=read('assets/css/home-promotions.css');let previous=-1;
 for(const file of ['view-lots-sept-2026-home.js','aquahome-lisboa-home.js','elios-rentree-2026-home.js','desktop-promo-stack.js']){
  const source=read('assets/js/'+file),style=source.match(/style\.textContent\s*=\s*`([\s\S]*?)`;/)?.[1].replace(/\\n/g,'\n').trim();
  assert.ok(style,file+' CSS found');const position=bundled.indexOf(style);assert.ok(position>previous,file+' same rules and cascade before paint');previous=position;
  assert.match(source,/if\(!document\.getElementById\('lrf-home-promotions-css'\)\)\s*document\.head\.appendChild\(style\)/,file+' reuses initial CSS');
 }
 assert.match(bundled,/--lrf-promo-w:clamp/);
 assert.match(bundled,/padding-right:calc\(var\(--lrf-promo-w\)/);
});
test('the parsed home search button receives lazy search behavior without replacing its content',async()=>{
 assert.match(read('index.html'),/<script[^>]*id="lrf-global-search-router-loader"[^>]*src="assets\/js\/global-search-router\.js\?v=20261106-firstpaint2"/);
 const source=read('assets/js/global-search-router.js');const start=source.slice(source.indexOf('    const start = async () => {'),source.indexOf("    if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',start"));
 const listeners=[];const button={addEventListener(type,handler){listeners.push({type,handler});}};
 const document={querySelectorAll:()=>[],getElementById:id=>id==='lrf-open-search'?button:null,addEventListener(){},createElement(){throw Error('the parsed button must be reused')}};
 await vm.runInNewContext(start+'start();',{document});assert.equal(listeners.length,1);assert.equal(listeners[0].type,'click');assert.equal(typeof listeners[0].handler,'function');
});
