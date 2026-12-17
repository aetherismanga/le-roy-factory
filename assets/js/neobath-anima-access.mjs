import {createAnimaSession, isAnimaAgent} from './neobath-anima-session.mjs?v=20261218-studio-pilot1';
import {animaFrameDocument, animaRoute} from './neobath-anima-document.mjs?v=20261218-studio-pilot1';

const API = 'https://us-central1-le-roy-factory.cloudfunctions.net/neobathAnimaApplication';
const shell = document.getElementById('anima-private-shell');
const host = document.getElementById('anima-private-host');
const status = document.getElementById('anima-access-status');
const transition = document.getElementById('anima-private-transition');
const retry = document.getElementById('anima-access-retry');
let routing = false;
function showBusy(active) {
  routing = active;
  shell.classList?.toggle('is-checking', active);
  if (retry) retry.disabled = active;
  if (transition) transition.hidden = !active || !shell.hidden;
  host.inert = active;
}
const config = {
  apiKey: 'AIzaSyA3iuK5Ua8kFccURSqLihLshHnhA4rm2is',
  authDomain: 'le-roy-factory.firebaseapp.com', projectId: 'le-roy-factory',
  appId: '1:249878619253:web:05f051710b6251dbfa843c'
};
let currentUser = null;
let moduleURL = '';
let currentFrame = null;
let signOutAgent = null;
const isAnimaUser=user=>isAnimaAgent(user)||!!user?.clientSessionToken;
function clientUser(){try{const token=sessionStorage.getItem('lrfProSessionToken')||localStorage.getItem('lrfProRememberToken');return token?{uid:'lrf-client-'+token,clientSessionToken:token,getIdToken:async()=>''}:null;}catch{return null;}}
const PROJECT_ACTIONS = new Set(['unreal-session','quote','projects-list', 'projects-save', 'projects-delete', 'projects-email', 'projects-order']);
function selectedRoute() {
  const params = new URL(location.href).searchParams;
  const entry = params.get('studioView');
  const view = entry === 'home' ? 'home' : 'atelier';
  return {view, pilot: view === 'atelier' && (params.get('pilot') === '1' || entry !== 'atelier')};
}
const selectedView = () => selectedRoute().view;
function setLoginReturn() {
  const {view, pilot} = selectedRoute();
  const target = 'neobath-anima-configurateur.html?studioView=' + view + (pilot ? '&pilot=1' : '');
  for (const link of document.querySelectorAll?.('[data-anima-login]') || []) {
    const path = link.dataset.animaLogin === 'agent' ? 'agent.html' : 'tarifs-pro.html';
    link.setAttribute('href', path + '?return=' + encodeURIComponent(target));
  }
}
setLoginReturn();
const sessionView = () => selectedRoute().pilot ? 'pilot' : selectedView();
function frameRoute(view, pilot) {
  const url = new URL(animaRoute(location.href, {view}));
  if (pilot) url.searchParams.set('pilot', '1');
  return url.href;
}
async function navigateView({view, search = '', hash = ''}) {
  if (routing || !currentUser || !['atelier','home'].includes(view)) return;
  const url = new URL(animaRoute(location.href, {view, search, hash}));
  if (currentFrame?.dataset?.pilot === '1') {
    // The pilot is an isolated workspace. Legacy projects open through the
    // separate authorized legacy home link, not from an unverified bridge URL.
    if (view !== 'atelier') return;
    url.searchParams.set('pilot', '1');
  }
  if (url.href === location.href) return;
  history.pushState({anima: true}, '', url.href);
  await refresh(currentUser, {force: true, retain: true, view: sessionView()});
}

function unmount() {
  // Destroying the frame releases the full Studio One renderer and all private
  // project state, even if an inner beforeunload handler prevents navigation.
  host.replaceChildren();
  currentFrame = null;
  if (moduleURL) URL.revokeObjectURL(moduleURL);
  moduleURL = '';
  shell.hidden = false;
  setLoginReturn();
  document.title = 'Atelier privé | LE ROY FACTORY';
}
const refresh = createAnimaSession({
  unmount,
  status(message) {status.textContent = message;},
  busy: showBusy,
  async request(user, {view: entry, signal}) {
    const pilot = entry === 'pilot';
    const view = pilot ? 'atelier' : entry;
    const requestBody = {action: 'application', view};
    const token = await user.getIdToken();
    const response = await fetch(API, {method: 'POST', cache: 'no-store', headers: {
      'Content-Type': 'application/json', Authorization: 'Bearer ' + token
    }, body: JSON.stringify({...requestBody,...(user.clientSessionToken?{sessionToken:user.clientSessionToken}:{})}), signal: AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(45000)]) : signal});
    let data;
    try {data = await response.json();} catch (_) {throw Error('Atelier momentanément indisponible. Réessayez dans un instant.');}
    if (!response.ok || !data.success) throw Error(data.error || 'Accès refusé. Reconnectez-vous à votre espace agent.');
    if (data.engine !== 'studio-one' || data.view !== view || typeof data.html !== 'string' || typeof data.css !== 'string' || typeof data.module !== 'string' || !data.catalogue || !data.visuals) throw Error('La nouvelle version de l’atelier est en cours de publication. Réessayez dans un instant.');
    return {...data, pilot};
  },
  mount(data) {
    if (moduleURL) URL.revokeObjectURL(moduleURL);
    moduleURL = '';
    moduleURL = URL.createObjectURL(new Blob([data.module], {type: 'text/javascript'}));
    const frame = document.createElement('iframe');
    frame.title = data.view === 'atelier' ? 'Neobath Anima — atelier 3D' : 'Neobath Anima — configuration Studio One';
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-downloads allow-modals allow-top-navigation-by-user-activation');
    frame.setAttribute('allow', 'fullscreen');
    if (data.pilot) frame.dataset.pilot = '1';
    frame.srcdoc = animaFrameDocument(data, moduleURL, location.origin, frameRoute(data.view, data.pilot));
    host.replaceChildren(frame);
    currentFrame = frame;
    shell.hidden = true;
    document.title = 'Neobath Anima · Atelier privé | LE ROY FACTORY';
  }
});

// All iframe requests must originate from the current, authorized Studio One
// instance. Tokens remain in this parent document and never enter project files.
addEventListener('message', async event => {
  const frame = currentFrame;
  const user = currentUser;
  if (!frame || event.source !== frame.contentWindow || event.origin !== location.origin || !isAnimaUser(user)) return;
  const data = event.data;
  if (routing && data?.type !== 'anima-logout') return;
  if (data?.type === 'anima-history') {
    try {
      const url = new URL(animaRoute(location.href, {view: selectedView(), search: data.url}));
      if (frame.dataset?.pilot === '1') url.searchParams.set('pilot', '1');
      if (url.href !== location.href) history[data.replace === true ? 'replaceState' : 'pushState']({anima: true}, '', url.href);
      frame.contentWindow.postMessage({type: 'anima-route', url: url.href}, location.origin);
    } catch (_) { /* The current private view remains mounted. */ }
    return;
  }
  if (data?.type === 'anima-navigate') {
    try {await navigateView(data);} catch (error) {status.textContent = error.message;}
    return;
  }
  if (data?.type === 'anima-logout') {
    currentUser=null;
    await refresh(null);
    try {await signOutAgent?.();} catch (_) {status.textContent = 'Déconnexion indisponible. Fermez cet onglet puis reconnectez-vous.';}
    return;
  }
  if (data?.type !== 'anima-api') return;
  const {requestId, action, payload} = data;
  if (typeof requestId !== 'string' || requestId.length > 100 || !PROJECT_ACTIONS.has(action)) return;
  if (frame.dataset?.pilot === '1' && action !== 'unreal-session') {
    frame.contentWindow.postMessage({type: 'anima-api-result', requestId, ok: false, status: 403, error: 'Le pilote ne communique pas avec vos projets, tarifs ou commandes.'}, location.origin);
    return;
  }
  let result;
  try {
    const body = {...(payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {}), action,...(user.clientSessionToken?{sessionToken:user.clientSessionToken}:{})};
    const encoded = JSON.stringify(body);
    if (new TextEncoder().encode(encoded).length > 1048576) throw Error('Le projet dépasse la taille autorisée.');
    const token = await user.getIdToken();
    const unreal=action==='unreal-session';
    const response = await fetch(unreal?'https://studio-one-beta-test-v2.vercel.app/api/unreal':API, {method: 'POST', cache: 'no-store', headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + (unreal&&user.clientSessionToken?user.clientSessionToken:token)}, body: unreal?JSON.stringify({app:'neobath-anima',aspect:payload?.aspect}):encoded, signal: AbortSignal.timeout(65000)});
    const responseData = await response.json();
    if (!unreal && [401, 403].includes(response.status)) {
      if (frame === currentFrame && currentUser?.uid === user.uid) {currentUser=null;await refresh(null);status.textContent = 'Votre session agent a expiré. Reconnectez-vous pour ouvrir cet atelier privé.';}
      return;
    }
    result = {type: 'anima-api-result', requestId, ok: response.ok && (unreal || responseData.success === true), data: responseData, error: responseData.error || '', status: response.status};
  } catch (error) {
    result = {type: 'anima-api-result', requestId, ok: false, error: error?.message || 'Connexion au serveur impossible.'};
  }
  if (frame === currentFrame && currentUser?.uid === user.uid && isAnimaUser(currentUser)) frame.contentWindow.postMessage(result, location.origin);
});

retry?.addEventListener('click', () => refresh(currentUser || clientUser(), {force: true, view: sessionView()}));
addEventListener('popstate', () => {
  if (isAnimaUser(currentUser)) {try {currentFrame?.contentWindow.LRF_PROJECT_WORKSPACE?.flush?.();} catch (_) {}}
  refresh(currentUser, {force: true, retain: true, view: sessionView()});
});
addEventListener('pageshow', event => {if (event.persisted) refresh(currentUser, {force: true, retain: true, view: sessionView()});});
const restoredClient=clientUser();if(restoredClient){currentUser=restoredClient;refresh(restoredClient, {view: sessionView()});}
try {
  const [appSDK, authSDK] = await Promise.all([
    import('https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js')
  ]);
  const app = appSDK.getApps().find(app => app.options.projectId === config.projectId) || appSDK.initializeApp(config);
  const auth = authSDK.getAuth(app);
  signOutAgent = async () => {sessionStorage.removeItem('lrfProSessionToken');localStorage.removeItem('lrfProRememberToken');await authSDK.signOut(auth);};
  authSDK.onIdTokenChanged(auth, user => {const next=isAnimaAgent(user)?user:clientUser();if(next?.clientSessionToken&&currentUser?.uid===next.uid)return;currentUser=next;refresh(currentUser, {view: sessionView()});});
} catch (_) {
  if (!restoredClient) {
    showBusy(false);
    unmount();
    status.textContent = 'Connexion indisponible. Vérifiez votre connexion puis réessayez.';
  }
}
