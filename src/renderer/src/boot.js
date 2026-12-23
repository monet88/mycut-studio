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

  var decodedPath;
  try {
    decodedPath = decodeURIComponent(location.pathname || "");
  } catch {
    return;
  }
  if (decodedPath.indexOf("\0") !== -1) return;
  var pathname = decodedPath.replace(/\/+/g, "/").toLowerCase();
  var lastSlash = pathname.lastIndexOf("/");
  if (lastSlash !== -1) {
    var tail = pathname.slice(lastSlash + 1);
    var strippedTail = tail === "." || tail === ".." ? tail : tail.replace(/[. ]+$/, "");
    pathname = pathname.slice(0, lastSlash + 1) + strippedTail;
  }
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
