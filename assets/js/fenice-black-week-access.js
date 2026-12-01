/* Prices and promotion markup are returned only after a fresh server check. */
(() => {
  'use strict';
  const ENDPOINT = 'https://lafenice-black-week-2026.ccjacou.chatgpt.site/api/access';
  const frame = document.getElementById('fenice-private-frame');
  const status = document.getElementById('fenice-access-status');
  const message = document.getElementById('fenice-access-message');
  const loading = document.getElementById('fenice-access-loading');
  const FIREBASE_CONFIG = {apiKey:'AIzaSyA3iuK5Ua8kFccURSqLihLshHnhA4rm2is',authDomain:'le-roy-factory.firebaseapp.com',projectId:'le-roy-factory',storageBucket:'le-roy-factory.firebasestorage.app',messagingSenderId:'249878619253',appId:'1:249878619253:web:05f051710b6251dbfa843c'};
  let generation = 0, controller, loadedIdentity = '', authorizedIdentity = '', frameReady = false, timer;
  const blobs = new Set();

  function close() {
    document.querySelectorAll('[data-fenice-bw-generated]').forEach(node => node.remove());
    if (frame) frame.hidden = true;
    if (frame) frame.removeAttribute('srcdoc');
    loadedIdentity = ''; authorizedIdentity = ''; frameReady = false;
    for (const url of blobs) URL.revokeObjectURL(url);
    blobs.clear();
  }
  function state(text) { if (message) message.textContent = text; }
  function checking() {
    if (authorizedIdentity) return;
    if (status) status.hidden = true;
    if (loading) loading.hidden = false;
  }
  function locked(text) {
    close(); state(text);
    if (loading) loading.hidden = true;
    if (status) status.hidden = false;
  }
  function ready() {
    if (status) status.hidden = true;
    if (loading) loading.hidden = true;
    if (frame && frameReady) frame.hidden = false;
  }
  const sessionIdentity = session => !session ? '' : session.isAdmin || session.admin
    ? 'agent:' + String(session.email || session.adminEmail || '').trim().toLowerCase()
    : 'client:' + (session.clientId || session.id || session.sessionToken || '');
  async function credentials() {
    await window.LRF_PRO_SESSION?.restore();
    const session = window.LRF_PRO_SESSION?.read();
    let token = '';
    try { token = session?.sessionToken || sessionStorage.getItem('lrfProSessionToken') || localStorage.getItem('lrfProRememberToken') || ''; } catch {}
    let idToken = '', identity = token ? 'client:' + (session?.clientId || session?.id || token) : '';
    if (!token || session?.isAdmin || session?.admin) {
      try {
        const [app, auth] = await Promise.all([
          import('https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js'),
          import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js')
        ]);
        {
          const instance = auth.getAuth(app.getApps().length ? app.getApp() : app.initializeApp(FIREBASE_CONFIG));
          await instance.authStateReady();
          if (instance.currentUser) {
            idToken = await instance.currentUser.getIdToken();
            identity = 'agent:' + String(instance.currentUser.email || '').trim().toLowerCase();
          }
        }
      } catch {}
    }
    return {token, idToken, identity};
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
    checking();
    try {
      const auth = await credentials();
      if (current !== generation) return;
      if (!auth.identity) { locked('Connectez-vous avec vos codes LRF pour accéder à votre espace professionnel.'); return; }
      if (authorizedIdentity && authorizedIdentity !== auth.identity) { close(); checking(); }
      const reuse = !!(frame?.hasAttribute('srcdoc') && loadedIdentity === auth.identity);
      const data = await request(frame && !reuse ? 'application' : 'authorize', auth, signal);
      if (current !== generation) return;
      const alreadyAuthorized = authorizedIdentity === auth.identity;
      authorizedIdentity = auth.identity;
      if (frame) {
        if (!reuse) { frameReady = false; loadedIdentity = auth.identity; frame.srcdoc = data.html; }
        if (frameReady) ready();
      } else if (!alreadyAuthorized) {
        for (const slot of document.querySelectorAll('template[data-fenice-banner]')) {
          const html = data.banners?.[slot.dataset.feniceBanner];
          if (html) slot.insertAdjacentHTML('afterend', html);
        }
      }
    } catch (error) {
      if (current !== generation || error.name === 'AbortError') return;
      // A temporary network error is not a logout. Keep only the presentation
      // already authorized for this same in-memory identity; no new data is granted.
      if (authorizedIdentity && (!error.status || error.status >= 500)) return;
      locked(error.status === 403 ? 'Cette offre n’est pas accessible à ce compte LRF.' : error.status === 401 ? 'Connectez-vous avec vos codes LRF pour accéder à votre espace professionnel.' : 'La vérification de votre accès est indisponible. Réessayez dans un instant.');
    }
  }
  frame?.addEventListener('load', () => {
    if (!frame.hasAttribute('srcdoc') || !loadedIdentity || loadedIdentity !== authorizedIdentity) return;
    // A shell loaded by an accidental in-frame navigation must never appear
    // as the private presentation. The approved document sends a ready message.
    if (frameReady) ready();
  });
  addEventListener('message', async event => {
    if (!frame || event.source !== frame.contentWindow || !authorizedIdentity) return;
    if (event.data?.type === 'lrf-fenice-ready') { frameReady = true; ready(); return; }
    if (event.data?.type === 'lrf-fenice-home') { location.assign('index.html'); return; }
    if (event.data?.type !== 'lrf-fenice-document') return;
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
    } catch { locked('Le document nécessite une session LRF autorisée.'); }
  });
  function schedule() { clearTimeout(timer); timer = setTimeout(sync, 30); }
  addEventListener('lrf-pro-session-changed', event => {
    ++generation; controller?.abort();
    if (!event.detail || sessionIdentity(event.detail) !== authorizedIdentity) { close(); checking(); }
    schedule();
  });
  addEventListener('storage', event => {
    if (event.key !== null && !['lrfProRememberToken','lrfProSessionToken','lrfProSession','lrfProSession1h'].includes(event.key)) return;
    // Legacy profile metadata is not a credential and can change in other LRF tabs.
    if (event.key === 'lrfProSession' || event.key === 'lrfProSession1h') { schedule(); return; }
    ++generation; controller?.abort(); close(); checking(); schedule();
  });
  addEventListener('pageshow', schedule);
  addEventListener('focus', schedule);
  addEventListener('pagehide', event => { ++generation; controller?.abort(); if (!event.persisted) close(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(); });
  document.getElementById('fenice-access-retry')?.addEventListener('click', schedule);
  setInterval(() => { if (!document.hidden) schedule(); }, 60000);
  checking(); schedule();
})();
