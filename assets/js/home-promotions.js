(() => {
  'use strict';
  const banner = document.querySelector('.elios-bf-banner');
  const dialog = document.querySelector('#elios-black-friday-details');
  if (!banner || !dialog?.showModal) return;

  banner.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    dialog.showModal();
  });
  dialog.querySelector('.home-promos-dialog-close').addEventListener('click', () => dialog.close());
})();
