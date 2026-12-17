// Keep account changes and in-flight authorization separate from rendering.
// No persisted browser flag is used as evidence of an authenticated agent.
export function isAnimaAgent(user) {
  return !!user?.uid && ['jerome@leroyfactory.fr', 'coryne@leroyfactory.fr'].includes(String(user.email || '').trim().toLowerCase());
}

export function createAnimaSession({request, mount, unmount, status, busy = () => {}}) {
  let generation = 0;
  let mountedIdentity = '';
  let mountedView = '';
  let pending = null;

  function close() {
    mountedIdentity = '';
    mountedView = '';
    unmount();
  }

  return function refresh(user, {force = false, view = 'home', retain = false} = {}) {
    const identity = isAnimaAgent(user) ? user.uid + ':' + user.email.toLowerCase() : user?.clientSessionToken ? user.uid+':client' : '';
    if (identity && pending?.identity === identity && pending.view === view) return pending.promise;

    const current = ++generation;
    pending?.controller.abort();
    pending = null;
    if (!identity || (mountedIdentity && mountedIdentity !== identity) || (force && !retain)) close();
    if (!identity) {
      busy(false);
      status('Connectez-vous avec votre compte autorisé pour accéder à cet atelier privé.');
      return Promise.resolve();
    }

    const controller = new AbortController();
    busy(!mountedIdentity || mountedView !== view || force);
    status(mountedIdentity ? '' : 'Ouverture de votre atelier privé…');
    const flight = {identity, view, controller, promise: null};
    pending = flight;
    flight.promise = (async () => {
      try {
        const application = await request(user, {view, signal: controller.signal});
        if (current !== generation) return;
        if (!application?.success) throw Error('Accès refusé');
        if (mountedIdentity !== identity || mountedView !== view || force) {
          // Mount is synchronous: a sign-out cannot interleave with app insertion.
          mount(application);
          mountedIdentity = identity;
          mountedView = view;
        }
        status('');
      } catch (error) {
        if (current !== generation) return;
        close();
        status(error?.message || 'Ouverture impossible. Reconnectez-vous puis réessayez.');
      } finally {
        if (current === generation) {
          pending = null;
          busy(false);
        }
      }
    })();
    return flight.promise;
  };
}
