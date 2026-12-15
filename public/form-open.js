// Counts a candidate opening their form link, and on what kind of device, BEFORE Angular starts.
// Keypad phones (JioPhone, Nokia, Opera Mini) often cannot run the form itself, so this must stay tiny, plain ES5
// and dependency-free: it only asks the API for a 1x1 image. The API reads the browser name from the request and keeps
// only "Android / iPhone / Keypad phone / Computer"; the screen size and touch flag sent here are not stored.
// A separate file (not an inline script) because the Content-Security-Policy only allows scripts from this site.
// Keep the API address in step with src/environments.
(function () {
  try {
    // /form/<code>, or the short link sent in SMS: /f/<code>.
    var match = /^\/(?:form|f)\/([^\/?#]+)/.exec(window.location.pathname);
    if (!match) {
      return;
    }

    var code = match[1];
    try {
      code = decodeURIComponent(code);
    } catch (e) {
      // Leave it as it came.
    }

    var host = window.location.hostname;
    var api = host === 'localhost' || host === '127.0.0.1'
      ? 'http://localhost:5237/api':'https://nsdc-campaign-crm-backend-arb6bpfhfuheg7ff.centralindia-01.azurewebsites.net/api';

    var screen = window.screen || {};
    var touch = ('ontouchstart' in window) || (window.navigator && window.navigator.maxTouchPoints > 0) ? 1 : 0;

    var img = new Image(1, 1);
    img.src = api + '/forms/open?c=' + encodeURIComponent(code)
      + '&w=' + (screen.width || 0) + '&h=' + (screen.height || 0) + '&t=' + touch;
    window.sidhFormOpen = img; // keeps the request alive until it completes
  } catch (e) {
    // Counting must never stop the form from loading.
  }
})();
