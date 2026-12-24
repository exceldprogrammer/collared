// Runs before the page renders so there is no flash of the wrong theme.
// Always light, unless this person chose dark with the button. Kept as a separate
// file (not inline) because the Content-Security-Policy blocks inline scripts.
(function () {
  var theme = null;
  try {
    theme = localStorage.getItem('collared-theme');
  } catch {
    // Storage blocked: light.
  }
  document.documentElement.dataset.theme = theme === 'dark' ? 'dark' : 'light';
})();
