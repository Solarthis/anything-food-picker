// Sets light or dark before first paint so dark-mode phones never flash paper white. (No inline scripts: strict CSP.)
(function () {
  try {
    var p = localStorage.getItem('mat-anything-theme') || 'auto';
    var dark = p === 'dark' || (p === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  } catch (e) { /* storage off: CSS default (light) */ }
})();
