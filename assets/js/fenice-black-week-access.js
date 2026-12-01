/* Prices and promotion markup are returned only after a fresh server check. */
(() => {
  'use strict';
  const ENDPOINT = 'https://lafenice-black-week-2026.ccjacou.chatgpt.site/api/access';
  const frame = document.getElementById('fenice-private-frame');
  const status = document.getElementById('fenice-access-status');
  const message = document.getElementById('fenice-access-message');
  let generation = 0, controller, loadedIdentity = '', timer;
  const blobs = new Set();

  function close(wipe = false) {
    document.querySelectorAll('[data-fenice-bw-generated]').forEach(node => node.remove());
    if (frame) frame.hidden = true;
    if (status) status.hidden = false;
    if (wipe && frame) { frame.removeAttribute('srcdoc'); loadedIdentity = ''; }
    for (const url of blobs) URL.revokeObjectURL(url);
    blobs.clear();
  }
  function state(text) { if (message) message.textContent = text; }
  async function credentials() {
    await window.LRF_PRO_SESSION?.restore();
    const session = window.LRF_PRO_SESSION?.read();
    let token = '';
    try { token = session?.sessionToken || sessionStorage.getItem('lrfProSessionToken') || localStorage.getItem('lrfProRememberToken') || ''; } catch {}
    let idToken = '';
    if (!token || session?.isAdmin || session?.admin) {
      try {
        const [app, auth] = await Promise.all([
          import('https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js'),
          import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js')
        ]);
        if (app.getApps().length) {
          const instance = auth.getAuth(app.getApp());
          await instance.authStateReady();
          if (instance.currentUser) idToken = await instance.currentUser.getIdToken();
        }
      } catch {}
    }
    return {token, idToken, identity: idToken || token};
  }
  async function request(action, auth, signal) {
    const response = await fetch(ENDPOINT, {method: 'POST', cache: 'no-store', credentials: 'omit', signal,
      headers: {'Content-Type': 'application/json', ...(auth.idToken ? {Authorization: 'Bearer ' + auth.idToken} : {})},
      body: JSON.stringify({action, sessionToken: auth.token})});
    const data = await response.json();
    if (!response.ok || data.success !== true) throw Object.assign(new Error(data.error || 'Accès indisponible.'), {status: response.status});
    return data;
  }
  async function sync() {
    const current = ++generation;
    controller?.abort();
    controller = new AbortController();
    const signal = controller.signal;
    close(); state('Vérification de votre accès LRF…');
    try {
      const auth = await credentials();
      if (current !== generation) return;
      if (!auth.identity) { close(true); state('Connectez-vous avec vos codes LRF pour accéder à votre espace professionnel.'); return; }
      const reuse = !!(frame?.hasAttribute('srcdoc') && loadedIdentity === auth.identity);
      const data = await request(frame && !reuse ? 'application' : 'authorize', auth, signal);
      if (current !== generation) return;
      if (frame) {
        if (!reuse) { frame.srcdoc = data.html; loadedIdentity = auth.identity; }
        frame.hidden = false; if (status) status.hidden = true;
      } else {
        for (const slot of document.querySelectorAll('template[data-fenice-banner]')) {
          const html = data.banners?.[slot.dataset.feniceBanner];
          if (html) slot.insertAdjacentHTML('afterend', html);
        }
      }
    } catch (error) {
      if (current !== generation || error.name === 'AbortError') return;
      close(true);
      state(error.status === 403 ? 'Cette offre n’est pas accessible à ce compte LRF.' : error.status === 401 ? 'Connectez-vous avec vos codes LRF pour accéder à votre espace professionnel.' : 'La vérification de votre accès est indisponible. Réessayez dans un instant.');
    }
  }
  addEventListener('message', async event => {
    if (!frame || event.source !== frame.contentWindow || event.data?.type !== 'lrf-fenice-document') return;
    const current = generation;
    try {
      const auth = await credentials();
      if (!auth.identity || current !== generation) return;
      const data = await request('document', auth);
      if (current !== generation) return;
      const bytes = Uint8Array.from(atob(data.base64), char => char.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], {type: 'application/pdf'}));
      blobs.add(url);
      const link = document.createElement('a'); link.href = url; link.download = data.filename;
      document.body.appendChild(link); link.click(); link.remove();
    } catch { close(true); state('Le document nécessite une session LRF autorisée.'); }
  });
  function schedule() { clearTimeout(timer); timer = setTimeout(sync, 30); }
  addEventListener('lrf-pro-session-changed', event => { ++generation; controller?.abort(); close(!event.detail); schedule(); });
  addEventListener('storage', () => { ++generation; controller?.abort(); close(true); schedule(); });
  addEventListener('pageshow', schedule);
  addEventListener('focus', schedule);
  addEventListener('pagehide', () => { ++generation; controller?.abort(); close(true); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(); });
  document.getElementById('fenice-access-retry')?.addEventListener('click', schedule);
  setInterval(() => { if (!document.hidden) schedule(); }, 60000);
  close(); schedule();
})();
