(()=>{
  'use strict';
  if(window.__LRF_ELIOS_OFFICIAL_PREVIEWS__) return;
  window.__LRF_ELIOS_OFFICIAL_PREVIEWS__=true;

  function installResponsiveStyle(){
    if(document.getElementById('elios-pose-official-mobile-style')) return;
    const style=document.createElement('style');
    style.id='elios-pose-official-mobile-style';
    style.textContent=`
      .ep-main,.ep-main *{box-sizing:border-box}
      .ep-main{min-width:0;max-width:100%;overflow-x:hidden}
      .ep-intro{min-width:0;flex-wrap:wrap;align-items:flex-start}
      .ep-intro p{flex:1 1 560px;min-width:0;max-width:100%;overflow-wrap:break-word}
      .ep-source{max-width:100%;white-space:normal;text-align:center}
      .ep-toolbar{grid-template-columns:repeat(4,minmax(0,1fr));min-width:0}
      .ep-tab{width:100%;min-width:0;overflow:hidden}
      .ep-tab b,.ep-tab span{overflow-wrap:anywhere}
      .ep-shell{grid-template-columns:minmax(0,1.06fr) minmax(0,.94fr);min-width:0}
      .ep-left,.ep-right,.ep-preview-card,.ep-config-card,.ep-results{min-width:0;max-width:100%}
      .ep-pattern-grid{grid-template-columns:repeat(3,minmax(0,1fr));min-width:0;width:100%}
      .ep-pattern{display:block;width:100%;min-width:0;max-width:100%;overflow:hidden}
      .ep-pattern>div{position:relative;width:100%;min-width:0;max-width:100%;isolation:isolate}
      .ep-official-pending:not(.ep-official-ready):not([data-pose-origin="lrf"])::after{content:'Chargement du schéma…';position:absolute;inset:0;display:grid;place-items:center;padding:12px;text-align:center;font-size:.68rem;font-weight:700;line-height:1.25;color:#776b56;background:linear-gradient(110deg,#f7f4ed 25%,#fff 45%,#f7f4ed 65%);background-size:220% 100%;animation:epOfficialLoading 1.1s linear infinite;z-index:1}
      .ep-official-failed:empty:not([data-pose-origin="lrf"])::after{content:'Schéma indisponible';position:absolute;inset:0;display:grid;place-items:center;padding:12px;text-align:center;font-size:.78rem;color:#776b56}
      @keyframes epOfficialLoading{to{background-position:-220% 0}}
      .ep-official-preview{position:absolute!important;inset:0!important;z-index:2!important;display:block!important;width:100%!important;height:100%!important;max-width:100%!important;max-height:100%!important;object-fit:contain!important;background:#fff!important}
      #ep-preview{position:relative;width:100%;max-width:350px;aspect-ratio:1/1;min-width:0;overflow:hidden}
      #ep-preview .ep-official-preview{border-radius:8px}
      @media(max-width:980px){
        .ep-shell{display:block;width:100%}
        .ep-right{width:100%;margin-top:16px}
        .ep-pattern-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
        .ep-toolbar{grid-template-columns:repeat(2,minmax(0,1fr))}
      }
      @media(max-width:640px){
        .ep-main{width:100%;padding:16px 10px 44px!important}
        .ep-back-link{margin-bottom:14px;font-size:.95rem;white-space:normal}
        .ep-intro{display:grid!important;grid-template-columns:minmax(0,1fr);gap:12px;margin-bottom:16px}
        .ep-intro p{width:100%;font-size:.92rem;line-height:1.48;overflow-wrap:anywhere}
        .ep-source{justify-self:start;font-size:.66rem;padding:7px 10px}
        .ep-toolbar{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px;width:100%;margin-bottom:14px}
        .ep-tab{min-height:62px;padding:10px 11px!important;border-radius:12px}
        .ep-tab b{font-size:.82rem;line-height:1.15}
        .ep-tab span{font-size:.64rem;line-height:1.2;margin-top:4px}
        .ep-shell{display:block!important;width:100%;min-width:0}
        .ep-left,.ep-preview-card,.ep-config-card,.ep-results{width:100%;min-width:0;max-width:100%;padding:13px!important;border-radius:16px!important}
        .ep-right{width:100%;min-width:0;margin-top:14px;gap:14px}
        .ep-step{gap:10px;margin-bottom:13px}
        .ep-step>span{width:32px;height:32px}
        .ep-step b{font-size:.96rem;line-height:1.2}
        .ep-step small{font-size:.7rem;line-height:1.3}
        .ep-pattern-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px;width:100%;max-height:none!important;overflow:visible!important;padding:0}
        .ep-pattern{width:100%;min-width:0;padding:7px!important;border-radius:12px}
        .ep-pattern.active{padding:6px!important}
        .ep-pattern>div{width:100%;aspect-ratio:1/1;border-radius:7px}
        .ep-pattern b{font-size:.72rem;line-height:1.2;margin-top:6px;white-space:normal!important;overflow-wrap:anywhere;min-height:1.7em}
        .ep-pattern small{font-size:.56rem;line-height:1.25;min-height:0!important;overflow-wrap:anywhere}
        .ep-preview-top{align-items:flex-start;gap:8px}
        .ep-preview-top h3{font-size:1.3rem;line-height:1.1}
        .ep-badge{flex:0 0 auto;font-size:.56rem;padding:6px 8px;white-space:nowrap}
        #ep-preview{width:min(100%,310px);max-width:310px;margin:12px auto}
        .ep-ratios{gap:5px}
        .ep-ratios span{font-size:.61rem;padding:5px 7px}
        .ep-controls,.ep-surface-grid,.ep-total-cards{grid-template-columns:minmax(0,1fr)!important;width:100%}
        .ep-controls select,.ep-surface-grid input,.ep-surface-grid select{max-width:100%;min-width:0}
        .ep-results{margin-top:14px}
        .ep-table-wrap{width:100%;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}
      }
      @media(max-width:370px){
        .ep-main{padding-left:8px!important;padding-right:8px!important}
        .ep-toolbar{gap:6px}
        .ep-tab{padding:9px!important}
        .ep-pattern-grid{gap:6px}
      }
      @media(prefers-reduced-motion:reduce){.ep-official-pending::after{animation:none}}
    `;
    document.head.appendChild(style);
  }

  installResponsiveStyle();

  // Catalogue général Elios 2026, planches pp. 442–451 (PDF 223–227).
  // Les extraits sont publiés à côté du site et décodés comme des images ordinaires.
  const sourceFor = id => /^(?:[1-9]|[12]\d|3[0-2]|S0[1-9]|S1[0-2])$/.test(id)
    ? 'assets/img/elios-pose-official/' + id + '.webp?v=20261202-schemes'
    : null;
  const requests = new WeakMap();

  function listenForImage(image, source) {
    if (typeof image.decode === 'function') {
      image.src = source;
      return image.decode();
    }
    return new Promise((resolve, reject) => {
      image.addEventListener('load', resolve, {once:true});
      image.addEventListener('error', reject, {once:true});
      image.src = source;
    });
  }

  function paint(box, id, label, stillSelected) {
    const source = sourceFor(id);
    const creative = () => box?.dataset.poseOrigin === 'lrf' || (id?.startsWith('S') && window.LRF_ELIOS_SEGMENTO);
    const canPaint = () => !creative() && stillSelected();
    if (!box || !source || !canPaint()) return Promise.resolve(null);
    const existing = box.querySelector('.ep-official-preview');
    if (existing?.getAttribute('src') === source && existing.complete && existing.naturalWidth) {
      box.classList.add('ep-official-ready');
      return Promise.resolve(existing);
    }

    const pending = requests.get(box);
    if (pending?.id === id) return pending.promise;

    box.classList.remove('ep-official-failed', 'ep-official-ready');
    box.classList.add('ep-official-pending');

    const image = document.createElement('img');
    image.className = 'ep-official-preview';
    image.alt = label + ' — schéma officiel Elios 2026';
    image.decoding = 'async';
    const job = {id};
    requests.set(box, job);
    job.promise = listenForImage(image, source).then(() => {
      if (requests.get(box) !== job || !canPaint()) return null;
      box.replaceChildren(image);
      box.classList.add('ep-official-ready');
      return image;
    }, () => {
      if (requests.get(box) === job && canPaint()) {
        if (existing?.getAttribute('src') !== source) existing?.remove();
        box.classList.add('ep-official-failed');
      }
      return null;
    }).finally(() => {
      if (requests.get(box) !== job) return;
      requests.delete(box);
      box.classList.remove('ep-official-pending');
    });
    return job.promise;
  }

  function paintCard(button) {
    const id = button.dataset.pattern;
    return paint(button.querySelector(':scope > div'), id,
      button.querySelector('b')?.textContent || 'Schéma ' + id,
      () => button.isConnected && button.dataset.pattern === id);
  }

  async function paintLarge() {
    const selected = () => document.querySelector('#ep-pattern-grid .ep-pattern.active')?.dataset.pattern;
    const id = selected();
    const box = document.getElementById('ep-preview');
    const image = await paint(box, id, document.getElementById('ep-preview-title')?.textContent || 'Schéma ' + id,
      () => selected() === id);
    if (!image || selected() !== id || box.dataset.poseOrigin === 'lrf' || box.querySelector('.ep-official-preview') !== image) return null;
    const badge = document.getElementById('ep-preview-badge');
    if (badge) badge.textContent = 'ELIOS 2026 · OFFICIEL';
    return image;
  }

  window.LRF_ELIOS_POSE_OFFICIAL_PREVIEW = {
    async ready() {
      const image = await paintLarge();
      if (document.getElementById('ep-preview')?.dataset.poseOrigin === 'lrf') return null;
      if (!image) throw Error('Le schéma officiel est indisponible. Réessayez après son chargement.');
      return image;
    }
  };

  function refresh() {
    document.querySelectorAll('#ep-pattern-grid .ep-pattern').forEach(paintCard);
    paintLarge();
  }

  function init() {
    const root = document.getElementById('elios-pose-app');
    if (!root) return;
    refresh();
    root.addEventListener('change', () => setTimeout(refresh, 0));
    root.addEventListener('click', event => {
      if (event.target.closest('.ep-pattern,.ep-tab')) setTimeout(refresh, 0);
    });
    window.addEventListener('beforeprint', refresh);
    window.addEventListener('lrf-elios-pose-ready', refresh);
  }

  if (document.getElementById('elios-pose-app') || document.readyState !== 'loading') init();
  else document.addEventListener('DOMContentLoaded', init, {once:true});
})();
