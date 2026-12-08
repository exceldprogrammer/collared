// Runs before the page renders so there is no flash of the wrong theme.
// A saved choice wins; otherwise follow the device setting. Kept as a separate
// file (not inline) because the Content-Security-Policy blocks inline scripts.
(function () {
  var theme = null;
  try {
    theme = localStorage.getItem('collared-theme');
  } catch {
    // Storage blocked: fall through to the device setting.
  }
  if (theme !== 'light' && theme !== 'dark') {
    theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.dataset.theme = theme;
})();
