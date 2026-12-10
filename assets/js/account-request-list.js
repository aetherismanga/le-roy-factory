import { auth, getAgentProfile, verifiedAgentProfile } from './firebase.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import { onSnapshot } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

export function watchRequestList({ list, source, loadingText, errorText, clear, render }) {
  let unsubscribe;
  let revision = 0;
  let owner;

  function showLoading() {
    list.dataset.state = 'loading';
    list.textContent = loadingText;
  }

  async function load(user) {
    const attempt = ++revision;
    const isCurrent = () => revision === attempt && auth.currentUser === user;
    unsubscribe?.();
    unsubscribe = null;
    if (owner !== user) {
      clear();
      owner = user;
    }
    showLoading();
    if (!user) return;

    function showError(error) {
      if (!isCurrent()) return;
      console.error(errorText, error);
      list.dataset.state = 'error';
      const message = document.createElement('p');
      message.setAttribute('role', 'alert');
      message.textContent = errorText;
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'btn-alt';
      retry.textContent = 'Réessayer';
      retry.onclick = () => load(auth.currentUser);
      list.replaceChildren(message, retry);
    }

    try {
      const profile = getAgentProfile(user) || await verifiedAgentProfile(user);
      if (!isCurrent() || !profile) return;
      unsubscribe = onSnapshot(source, snapshot => {
        if (!isCurrent()) return;
        try {
          render(snapshot);
          list.dataset.state = 'ready';
        } catch (error) {
          showError(error);
        }
      }, showError);
    } catch (error) {
      showError(error);
    }
  }

  showLoading();
  onAuthStateChanged(auth, load);
}
