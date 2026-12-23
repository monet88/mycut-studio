(function () {
  var SPLASH_SAFETY_TIMEOUT_MS = 4000;
  var SPLASH_FADE_MS = 200;

  window.setTimeout(function () {
    var splash = document.getElementById("app-splash");
    if (!splash || splash.dataset.dismissing) return;
    splash.dataset.dismissing = "true";
    splash.style.opacity = "0";
    splash.style.pointerEvents = "none";
    window.setTimeout(function () {
      splash.remove();
    }, SPLASH_FADE_MS);
  }, SPLASH_SAFETY_TIMEOUT_MS);

  var pathname = location.pathname.replace(/\/+/g, "/").toLowerCase();
  if (
    (pathname === "/" || pathname === "/index.html") &&
    !new URLSearchParams(location.search).getAll("legacy").includes("1")
  ) {
    window.__catcutBootProjectsPromise = fetch("/api/projects?_t=" + Date.now(), {
      cache: "no-store",
    })
      .then(function (res) {
        return res.ok ? res.json() : null;
      })
      .catch(function () {
        return null;
      });
  }
})();
