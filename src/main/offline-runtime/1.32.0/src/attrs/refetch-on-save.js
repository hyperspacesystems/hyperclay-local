import { reloadElement } from '../lib/authored-url.js';

function init() {
  document.addEventListener('clay:save-saved', () => {
    document.querySelectorAll('[refetch-on-save]').forEach((el) => reloadElement(el));
  });
}

init();

export default init;
