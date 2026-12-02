(() => {
  'use strict';

  const pose = window.LRF_ELIOS_POSE_V2;
  const preview = pose?.$('#ep-preview');
  if (!preview) return;

  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = 'assets/css/elios-pose-viewer.css?v=20261202-viewer1';
  document.head.append(style);

  const title = pose.$('#ep-preview-title');
  const actions = document.createElement('div');
  actions.className = 'ep-viewer-actions';
  actions.innerHTML = `
    <button id="ep-viewer-open" type="button" aria-haspopup="dialog">Plein écran</button>
    <button id="ep-viewer-download" type="button">Enregistrer</button>
    <p class="ep-viewer-status" role="status" id="ep-viewer-download-status"></p>`;
  preview.after(actions);
  const openButton = actions.querySelector('#ep-viewer-open');
  const downloadButton = actions.querySelector('#ep-viewer-download');
  const downloadStatus = actions.querySelector('#ep-viewer-download-status');

  const dialog = document.createElement('dialog');
  dialog.className = 'ep-pose-viewer';
  dialog.setAttribute('aria-labelledby', 'ep-viewer-title');
  dialog.innerHTML = `
    <div class="ep-viewer-header">
      <h2 id="ep-viewer-title">Composition Elios</h2>
      <button id="ep-viewer-close" type="button" autofocus>Fermer</button>
    </div>
    <div class="ep-viewer-picture">
      <canvas role="img" hidden></canvas>
      <p class="ep-viewer-status" role="status" id="ep-viewer-load-status"></p>
    </div>
    <div class="ep-viewer-controls">
      <button id="ep-viewer-left" type="button" aria-label="Pivoter de 90 degrés à gauche">Gauche 90°</button>
      <button id="ep-viewer-right" type="button" aria-label="Pivoter de 90 degrés à droite">Droite 90°</button>
      <button id="ep-viewer-save" type="button">Enregistrer</button>
      <p class="ep-viewer-status" role="status" id="ep-viewer-save-status"></p>
    </div>`;
  document.body.append(dialog);
  const closeButton = dialog.querySelector('#ep-viewer-close');
  const heading = dialog.querySelector('#ep-viewer-title');
  const picture = dialog.querySelector('canvas');
  const leftButton = dialog.querySelector('#ep-viewer-left');
  const rightButton = dialog.querySelector('#ep-viewer-right');
  const saveButton = dialog.querySelector('#ep-viewer-save');
  const loadStatus = dialog.querySelector('#ep-viewer-load-status');
  const saveStatus = dialog.querySelector('#ep-viewer-save-status');

  let opener, original, rotation = 0, dialogRun = 0;

  function visual() {
    return preview.querySelector('.ep-seg-board > canvas, .ep-seg-board > img') ||
      preview.querySelector(':scope > canvas, :scope > img, :scope > svg.ep-official-preview');
  }

  function readiness() {
    const group = pose.state.group;
    if (group === 'segmento') {
      const segmento = window.LRF_ELIOS_SEGMENTO;
      if (!segmento?.ready) throw new Error('L’aperçu Segmento est indisponible.');
      return segmento.ready();
    }
    if (group === 'small' && window.LRF_ELIOS_SMALL_DESIGNS?.active?.()) {
      return window.LRF_ELIOS_SMALL_DESIGNS.whenRendered();
    }
    if (group === 'sedimenti' && preview.dataset.poseOrigin === 'lrf') {
      return window.LRF_ELIOS_SEDIMENTI_PREVIEW?.whenRendered();
    }
    if (group === 'modular' && pose.pattern()?.stone && visual()?.localName === 'svg') return;
    if (group === 'modular' && preview.dataset.poseOrigin === 'lrf') {
      return window.LRF_ELIOS_MODULAR_PREVIEW?.whenRendered();
    }
    return window.LRF_ELIOS_POSE_OFFICIAL_PREVIEW?.ready();
  }

  async function rasterize(source) {
    if (source.localName === 'canvas') return source;
    if (source.localName === 'img') {
      if (!source.complete) await source.decode();
      if (source.naturalWidth) return source;
      throw new Error('Le dessin est indisponible.');
    }

    const { width, height } = source.viewBox.baseVal;
    if (!width || !height) throw new Error('Les dimensions du dessin sont indisponibles.');
    const scale = 1200 / Math.max(width, height);
    const svg = source.cloneNode(true);
    svg.setAttribute('width', String(Math.round(width * scale)));
    svg.setAttribute('height', String(Math.round(height * scale)));
    const markup = new XMLSerializer().serializeToString(svg);
    const image = new Image();
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup);
    await image.decode();
    return image;
  }

  function draw(target, source, angle) {
    const width = source.naturalWidth || source.width, height = source.naturalHeight || source.height;
    const turn = angle % 180 !== 0;
    target.width = turn ? height : width;
    target.height = turn ? width : height;
    const context = target.getContext('2d');
    context.translate(target.width / 2, target.height / 2);
    context.rotate(angle * Math.PI / 180);
    context.drawImage(source, -width / 2, -height / 2);
  }

  async function capture() {
    for (let attempt = 0; attempt < 4; attempt++) {
      const { group, pattern } = pose.state;
      const label = title.textContent;
      const initial = visual();
      const stillCurrent = () => pose.state.group === group && pose.state.pattern === pattern && title.textContent === label;
      try {
        const complete = await readiness();
        const current = visual();
        if (!stillCurrent() || (initial && current !== initial && current?.localName === 'canvas')) continue;
        if (!current || complete === false) throw new Error('Le dessin est indisponible.');
        const image = await rasterize(current);
        if (!stillCurrent() || current !== visual()) continue;
        const snapshot = document.createElement('canvas');
        draw(snapshot, image, 0);
        return { snapshot, label };
      } catch (error) {
        if (!stillCurrent() || (initial && initial !== visual())) continue;
        throw error;
      }
    }
    throw new Error('Le dessin a changé. Ouvrez à nouveau l’aperçu.');
  }

  function fileName(label) {
    const name = label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return `elios-${name || 'composition'}.png`;
  }

  async function saveDrawing(canvas, label, parent) {
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(result => result ? resolve(result) : reject(new Error('Le fichier PNG est indisponible.')), 'image/png');
    });
    const name = fileName(label);
    const download = document.createElement('a');
    const canDownload = 'download' in download;
    if (!canDownload && navigator.share && window.File) {
      const output = { files: [new File([blob], name, { type: blob.type })] };
      if (navigator.canShare?.(output)) {
        try { await navigator.share(output); return ''; }
        catch (error) { if (error.name === 'AbortError') return ''; }
      }
    }
    const url = URL.createObjectURL(blob);
    download.href = url;
    if (canDownload) download.download = name;
    else {
      download.target = '_blank';
      download.rel = 'noopener';
    }
    parent.append(download);
    download.click();
    download.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return canDownload ? 'Téléchargement du PNG lancé.' : 'L’image est ouverte dans le navigateur pour être enregistrée.';
  }

  function enableControls(available) {
    leftButton.disabled = rightButton.disabled = saveButton.disabled = !available;
  }

  async function openViewer(trigger = openButton) {
    if (dialog.open) return;
    opener = trigger;
    const run = ++dialogRun;
    original = null;
    rotation = 0;
    heading.textContent = title.textContent;
    picture.hidden = true;
    picture.dataset.rotation = '0';
    enableControls(false);
    saveStatus.textContent = '';
    loadStatus.textContent = 'Chargement du dessin…';
    dialog.showModal();
    try {
      const model = await capture();
      if (run !== dialogRun || !dialog.open) return;
      original = model.snapshot;
      heading.textContent = model.label;
      picture.setAttribute('aria-label', model.label);
      draw(picture, original, rotation);
      picture.hidden = false;
      enableControls(true);
      loadStatus.textContent = '';
    } catch (error) {
      if (run === dialogRun && dialog.open) loadStatus.textContent = error.message || 'Le dessin est indisponible.';
    }
  }

  function rotate(amount) {
    if (!original) return;
    rotation = (rotation + amount + 360) % 360;
    draw(picture, original, rotation);
    picture.dataset.rotation = String(rotation);
    saveStatus.textContent = '';
  }

  openButton.onclick = () => openViewer(openButton);
  preview.addEventListener('click', event => {
    const legacy = event.target.closest('.ep-segmento-enlarge');
    if (!legacy && !event.target.closest('canvas, img, svg.ep-official-preview')) return;
    if (!legacy && event.target.closest('button, a')) return;
    if (legacy) event.stopImmediatePropagation();
    openViewer(legacy || openButton);
  }, true);
  closeButton.onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    dialogRun++;
    original = null;
    delete picture.dataset.rotation;
    if (opener?.isConnected) opener.focus();
  });
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    rotate(event.key === 'ArrowLeft' ? -90 : 90);
  });
  leftButton.onclick = () => rotate(-90);
  rightButton.onclick = () => rotate(90);
  saveButton.onclick = async () => {
    saveButton.disabled = true;
    const run = dialogRun;
    try {
      const message = await saveDrawing(picture, heading.textContent, dialog);
      if (run === dialogRun) saveStatus.textContent = message;
    } catch {
      if (run === dialogRun) saveStatus.textContent = 'Le PNG ne peut pas être enregistré. Réessayez après le chargement du dessin.';
    } finally { if (run === dialogRun) saveButton.disabled = false; }
  };
  downloadButton.onclick = async () => {
    downloadButton.disabled = true;
    downloadStatus.textContent = 'Préparation du PNG…';
    try {
      const { snapshot, label } = await capture();
      downloadStatus.textContent = await saveDrawing(snapshot, label, actions);
    } catch (error) {
      downloadStatus.textContent = error.name === 'SecurityError'
        ? 'L’image ne peut pas être enregistrée depuis cette page. Ouvrez le configurateur sur le site.'
        : error.message || 'Le PNG ne peut pas être enregistré.';
    } finally { downloadButton.disabled = false; }
  };
  window.addEventListener('beforeprint', () => { if (dialog.open) dialog.close(); });
})();
