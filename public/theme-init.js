// Applies the saved light/dark choice before Angular starts, so a dark-mode user never sees a white flash.
// A separate file (not an inline script) because the Content-Security-Policy only allows scripts from this site.
// Keep the storage key in step with ThemeService.
(function () {
  try {
    if (localStorage.getItem('sidh.theme') === 'dark') {
      document.documentElement.setAttribute('data-bs-theme', 'dark');
    }
  } catch (e) {
    // Storage blocked (private mode, policy): stay light.
  }
})();
