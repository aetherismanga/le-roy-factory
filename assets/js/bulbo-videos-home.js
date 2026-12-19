(() => {
  'use strict';
  const launchers = [...document.querySelectorAll('[data-lrf-video-open]')];
  if (!launchers.length || document.getElementById('lrf-videos-dialog')) return;
  const shared = 'https://storage.googleapis.com/le-roy-factory.firebasestorage.app/public-site-assets/le-roy-factory/064a2492b7c0/assets/';
  const local = 'assets/';
  const films = {
    bulbo: [
      {title:'Le caméléon', desc:'Création céramique · BULBO', src:shared+'videos/bulbo-cameleon.mp4', poster:shared+'img/bulbo-cameleon-poster.jpg'},
      {title:'Le serpent', desc:'Création céramique · BULBO', src:shared+'videos/bulbo-serpent.mp4', poster:shared+'img/bulbo-serpent-poster.jpg'}
    ],
    bilt: [{title:'Le Noël de BILT', desc:'Le film de Noël · BILT', src:local+'lrf-video-bilt-noel.mp4', poster:local+'lrf-video-bilt-noel.webp'}],
    elios: [{title:'Slate, du carrelage à la piscine', desc:'Réalisation piscine · Elios Ceramica', src:local+'lrf-video-elios-slate.mp4', poster:local+'lrf-video-elios-slate.webp'}]
  };
  const reels = [
    {id:"Dg9mroiAhp1", title:"Le site pro dans votre poche", poster:local+'lrf-reel-Dg9mroiAhp1.webp'},
    {id:"Dg8MusgheWL", title:"Bonnes fêtes de fin d’année", poster:local+'lrf-reel-Dg8MusgheWL.svg', editorial:true},
    {id:"Dg7LVGFMVya", title:"Le site pro en 3 minutes", poster:local+'lrf-reel-Dg7LVGFMVya.webp'},
    {id:"Dg0k2XrBSVa", title:"Configurateur 3D : composez votre décor mural", poster:local+'lrf-reel-Dg0k2XrBSVa.webp'},
    {id:"Dg0k31WMy2M", title:"Elios : le caméléon prend son bain", poster:local+'lrf-reel-Dg0k31WMy2M.webp'},
    {id:"Dg0kQJrib81", title:"SAXSO : un échiquier en pierre naturelle", poster:local+'lrf-reel-Dg0kQJrib81.webp'},
    {id:"Dg0kDRXhOCT", title:"BULBO : le caméléon dans une salle de bains minérale", poster:local+'lrf-reel-Dg0kDRXhOCT.webp'},
    {id:"Dg0e6NjOYNf", title:"BULBO : une salle de bains aux reflets cuivrés", poster:local+'lrf-reel-Dg0e6NjOYNf.webp'}
  ];
  const sections = [
    {key:'bulbo', title:'BULBO', subtitle:'Créations céramiques', meta:'2 vidéos', poster:local+'lrf-video-cameleon-badge.webp'},
    {key:'bilt', title:'BILT', subtitle:'Outillage et pose', meta:'1 vidéo', poster:films.bilt[0].poster},
    {key:'elios', title:'Elios Ceramica', subtitle:'Carrelage et piscine', meta:'1 vidéo', poster:films.elios[0].poster},
    {key:'instagram', title:'Le Roy Factory', subtitle:'Instagram', meta:'8 Reels', poster:null}
  ];
  const sectionTitles = Object.fromEntries(sections.map(item => [item.key, item.title]));
  const overlay = document.createElement('dialog');
  overlay.id = 'lrf-videos-dialog';
  overlay.setAttribute('aria-labelledby', 'lrf-videos-title');
  overlay.innerHTML = '<div class="lrf-videos-panel">' +
    '<div class="lrf-videos-heading"><div><p class="lrf-videos-kicker">LE ROY FACTORY</p><h2 id="lrf-videos-title" tabindex="-1">Vidéos Le Roy Factory</h2><p class="lrf-videos-description"></p></div>' +
    '<button type="button" class="lrf-video-close" aria-label="Fermer la galerie">×</button></div>' +
    '<button type="button" class="lrf-video-back" hidden></button>' +
    '<div class="lrf-video-content"></div></div>';
  document.body.append(overlay);
  const title = overlay.querySelector('#lrf-videos-title');
  const description = overlay.querySelector('.lrf-videos-description');
  const back = overlay.querySelector('.lrf-video-back');
  const close = overlay.querySelector('.lrf-video-close');
  const content = overlay.querySelector('.lrf-video-content');
  let activeLauncher = null, activeSection = null, activeFilm = -1, view = 'sections';
  const img = (src) => src ? '<img src="'+src+'" alt="" loading="lazy" decoding="async" width="420" height="420">' : '';
  const escapeHTML = value => String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
  const play = '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';
  const reelGlyph = '<svg aria-hidden="true" focusable="false" viewBox="0 0 48 48" fill="none" stroke="currentColor"><rect x="7" y="7" width="34" height="34" rx="10" stroke-width="2"/><circle cx="24" cy="24" r="8" stroke-width="2"/><circle cx="34" cy="14" r="2" fill="currentColor" stroke="none"/></svg>';
  const stopVideo = () => {
    const video = content.querySelector('video');
    if (!video) return;
    video.pause();
    video.removeAttribute('src');
    video.load();
  };
  const showSections = ({focusKey} = {}) => {
    stopVideo();
    view = 'sections';
    title.textContent = 'Vidéos Le Roy Factory';
    description.textContent = 'Choisissez un fabricant pour découvrir ses films, ou retrouvez nos Reels sur Instagram.';
    back.hidden = true;
    content.innerHTML = '<div class="lrf-video-grid lrf-video-grid--sections">' + sections.map(item =>
      '<button class="lrf-video-tile lrf-video-tile--maker" type="button" data-section="'+item.key+'">' +
        '<span class="lrf-video-art'+(item.poster?'':' lrf-video-art--instagram')+'">'+(img(item.poster)||reelGlyph)+'</span>' +
        '<span class="lrf-video-tile-copy"><span class="lrf-video-meta">'+item.meta+'</span><strong>'+item.title+'</strong><span>'+item.subtitle+'</span></span>' +
      '</button>').join('') + '</div>';
    if (focusKey) content.querySelector('[data-section="'+focusKey+'"]')?.focus();
    else title.focus({preventScroll:true});
  };
  const showSection = (section, returnToFilm = false) => {
    stopVideo();
    activeSection = section;
    view = 'films';
    title.textContent = section === 'instagram' ? 'Les Reels Le Roy Factory' : sectionTitles[section];
    description.textContent = section === 'instagram' ? 'Ouvrez chaque Reel sur Instagram. La plateforme peut demander une connexion.' : 'Choisissez une vidéo pour la regarder.';
    back.hidden = false;
    back.textContent = '← Retour aux fabricants';
    if (section === 'instagram') {
      content.innerHTML = '<ol class="lrf-video-grid lrf-reel-grid">' + reels.map(reel =>
        '<li><a class="lrf-video-tile lrf-video-tile--reel" href="https://www.instagram.com/leroyfactory/reel/'+reel.id+'/" target="_blank" rel="noopener noreferrer">' +
          '<span class="lrf-video-art">'+img(reel.poster)+'<span class="lrf-video-play">'+play+'</span></span>' +
          '<span class="lrf-video-tile-copy"><strong>'+escapeHTML(reel.title)+'</strong><span>Instagram ↗</span>'+(reel.editorial?'<span>Visuel éditorial</span>':'')+'</span>' +
        '</a></li>'
      ).join('') + '</ol>';
    } else {
      content.innerHTML = '<div class="lrf-video-grid lrf-video-grid--films">' + films[section].map((film,i) =>
        '<button class="lrf-video-tile lrf-video-tile--film" type="button" data-film="'+i+'">' +
          '<span class="lrf-video-art">'+img(film.poster)+'<span class="lrf-video-play">'+play+'</span></span>' +
          '<span class="lrf-video-tile-copy"><strong>'+film.title+'</strong><span>'+film.desc+'</span></span>' +
        '</button>').join('') + '</div>';
    }
    if (returnToFilm) content.querySelector('[data-film="'+activeFilm+'"]')?.focus();
    else title.focus({preventScroll:true});
  };
  const playFilm = (index) => {
    const film = films[activeSection]?.[index];
    if (!film) return;
    activeFilm = index;
    view = 'player';
    title.textContent = film.title;
    description.textContent = film.desc;
    back.textContent = '← Retour aux vidéos · '+sectionTitles[activeSection];
    const video = document.createElement('video');
    video.controls = true;
    video.playsInline = true;
    video.preload = 'none';
    video.poster = film.poster;
    video.setAttribute('aria-label', film.title);
    const shell = document.createElement('div');
    shell.className = 'lrf-video-player';
    shell.append(video);
    const error = document.createElement('p');
    error.className = 'lrf-video-error';
    error.hidden = true;
    error.setAttribute('role','status');
    error.textContent = 'La vidéo ne se charge pas. ';
    const direct = document.createElement('a');
    direct.href = film.src;
    direct.target = '_blank';
    direct.rel = 'noopener noreferrer';
    direct.textContent = 'Ouvrir le fichier vidéo ↗';
    error.append(direct);
    shell.append(error);
    video.addEventListener('error',()=>{error.hidden=false;},{once:true});
    content.replaceChildren(shell);
    video.src = film.src;
    const attempt = video.play();
    if (attempt) attempt.catch(()=>{});
    back.focus({preventScroll:true});
  };
  const open = (launcher) => {
    if (overlay.open) return;
    activeLauncher = launcher;
    document.body.classList.add('lrf-videos-open');
    if (typeof overlay.showModal === 'function') overlay.showModal();
    else overlay.setAttribute('open','');
    showSections();
  };
  const finishClose = () => {
    stopVideo();
    content.replaceChildren();
    document.body.classList.remove('lrf-videos-open');
    const target = activeLauncher?.getClientRects().length ? activeLauncher : launchers.find(button=>button.getClientRects().length);
    if (target) target.focus({preventScroll:true});
    activeLauncher = null;
  };
  const closeGallery = () => {
    if (typeof overlay.close === 'function') overlay.close();
    else { overlay.removeAttribute('open'); finishClose(); }
  };
  launchers.forEach(button => button.addEventListener('click',()=>open(button)));
  close.addEventListener('click', closeGallery);
  overlay.addEventListener('close', finishClose);
  overlay.addEventListener('cancel', (event) => { event.preventDefault(); closeGallery(); });
  overlay.addEventListener('click', (event) => { if (event.target === overlay) closeGallery(); });
  back.addEventListener('click',()=> view === 'player' ? showSection(activeSection,true) : showSections({focusKey:activeSection}));
  content.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.section) showSection(button.dataset.section);
    else if (button.dataset.film !== undefined) playFilm(Number(button.dataset.film));
  });
})();