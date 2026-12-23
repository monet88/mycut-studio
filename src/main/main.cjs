var Me = Object["create"],
  ge = Object["defineProperty"],
  Oe = Object["getOwnPropertyDescriptor"],
  $e = Object["getOwnPropertyNames"],
  je = Object["getPrototypeOf"],
  Fe = Object["prototype"]["hasOwnProperty"],
  Be = (c, d, f, g) => {
    if ((d && typeof d == "object") || typeof d == "function") {
      for (let h of $e(d))
        !Fe["call"](c, h) && h !== f && ge(c, h, { get: () => d[h], enumerable: !(g = Oe(d, h)) || g["enumerable"] });
    }
    return c;
  },
  V = (c, d, f) => (
    (f = c != null ? Me(je(c)) : {}),
    Be(d || !c || !c["__esModule"] ? ge(f, "default", { value: c, enumerable: true }) : f, c)
  ),
  t = require("electron"),
  p = V(require("node:path"), 1),
  y = V(require("node:fs"), 1),
  ke = V(require("node:net"), 1),
  K = V(require("node:os"), 1),
  Pe = V(require("node:crypto"), 1),
  k = require("electron"),
  u = V(require("node:path"), 1),
  m = V(require("node:fs"), 1),
  ae = V(require("node:https"), 1),
  ce = V(require("node:http"), 1),
  ye = V(require("node:crypto"), 1),
  $ = require("node:child_process"),
  we = require("node:util"),
  He = (0, we["promisify"])($["execFile"]),
  x = (() => {
    try {
      return require("original-fs");
    } catch {
      return m["default"];
    }
  })(),
  Y = class {
    constructor(c, f, g) {
      ((this["latestManifest"] = null),
        (this["isUpdating"] = false),
        (this["pendingInstallerPath"] = null),
        (this["pendingOtaExePath"] = null),
        (this["catcutRootDir"] = c),
        (this["appsDir"] = u["default"]["join"](this["catcutRootDir"], "Apps")),
        (this["userDataDir"] = u["default"]["join"](this["catcutRootDir"], "User Data")),
        (this["stateFilePath"] = u["default"]["join"](this["userDataDir"], "state.json")),
        (this["factoryDistDir"] = f),
        (this["factoryVersion"] = g));
      let l = "https://pub-105337751dc7470abf9b2a18d0032964.r2.dev",
        o = false;
      try {
        let v = u["default"]["join"](this["userDataDir"], "ota-channel.txt");
        m["default"]["existsSync"](v) &&
          (o = m["default"]["readFileSync"](v, "utf-8")["trim"]()["toLowerCase"]() === "beta");
      } catch {
        o = false;
      }
      let s = o ? "version-beta.json" : "version.json";
      if (k["app"]["isPackaged"]) this["updateUrl"] = ""["concat"](l, "/")["concat"](s);
      else {
        let w = (process.env.R2_PUBLIC_DOMAIN || l)["trim"]()["replace"](/\/+$/, "");
        this["updateUrl"] =
          process.env.CATCUT_UPDATE_URL ||
          (w ? ""["concat"](w, "/")["concat"](s) : "https://update.catcut.app/"["concat"](s));
      }
      try {
        (m["default"]["mkdirSync"](this["appsDir"], { recursive: true }),
          m["default"]["mkdirSync"](this["userDataDir"], { recursive: true }),
          m["default"]["mkdirSync"](u["default"]["join"](this["catcutRootDir"], "Videos"), { recursive: true }));
      } catch {}
    }
    ["getAppsDir"]() {
      return this["appsDir"];
    }
    ["getUserDataDir"]() {
      return this["userDataDir"];
    }
    ["readState"]() {
      try {
        if (m["default"]["existsSync"](this["stateFilePath"])) {
          let c = JSON["parse"](m["default"]["readFileSync"](this["stateFilePath"], "utf-8"));
          return {
            activeVersion: c["activeVersion"] ?? null,
            previousStableVersion: c["previousStableVersion"] ?? null,
            verified: c["verified"] ?? true,
            bootAttempts: c["bootAttempts"] ?? 0,
            lastCheckedAt: c["lastCheckedAt"],
          };
        }
      } catch (d) {
        console["error"]("[HotUpdater] Failed to read state.json:", d);
      }
      return { activeVersion: null, previousStableVersion: null, verified: true, bootAttempts: 0 };
    }
    ["writeState"](c) {
      try {
        let d = ""["concat"](this["stateFilePath"], ".tmp");
        (m["default"]["writeFileSync"](d, JSON["stringify"](c, null, 2), "utf-8"),
          m["default"]["renameSync"](d, this["stateFilePath"]));
      } catch (f) {
        console["error"]("[HotUpdater] Failed to write state.json:", f);
      }
    }
    ["compareSemver"](c, f) {
      let g = c["replace"](/^v/, "")["split"]("-")[0],
        l = f["replace"](/^v/, "")["split"]("-")[0],
        s = g["split"](".")["map"](Number),
        v = l["split"](".")["map"](Number);
      for (let w = 0; w < 3; w++) {
        let A = (s[w] || 0) - (v[w] || 0);
        if (A !== 0) return A;
      }
      return 0;
    }
    ["isValidReleaseDir"](c) {
      if (!c) return false;
      let d = u["default"]["join"](this["appsDir"], c),
        f = u["default"]["join"](d, "index.html"),
        g = u["default"]["join"](d, "dist", "index.html"),
        h = u["default"]["join"](d, "resources", "dist", "index.html");
      return (
        m["default"]["existsSync"](d) &&
        ((m["default"]["existsSync"](f) && m["default"]["statSync"](f)["size"] > 0) ||
          (m["default"]["existsSync"](g) && m["default"]["statSync"](g)["size"] > 0) ||
          (m["default"]["existsSync"](h) && m["default"]["statSync"](h)["size"] > 0))
      );
    }
    ["getDistDirForRelease"](c) {
      let d = u["default"]["join"](this["appsDir"], c),
        f = u["default"]["join"](d, "dist");
      if (m["default"]["existsSync"](u["default"]["join"](f, "index.html"))) return f;
      let g = u["default"]["join"](d, "resources", "dist");
      return m["default"]["existsSync"](u["default"]["join"](g, "index.html")) ? g : d;
    }
    ["resolveActiveDistDir"]() {
      let c = this["readState"]();
      if (
        c["activeVersion"] &&
        this["compareSemver"](c["activeVersion"], this["factoryVersion"]) > 0 &&
        this["isValidReleaseDir"](c["activeVersion"])
      ) {
        if (!c["verified"] && c["bootAttempts"] >= 2) {
          console["warn"](
            "[HotUpdater] Release Apps\\"["concat"](
              c["activeVersion"],
              " failed boot verification. Triggering auto-rollback!",
            ),
          );
          let d = c["activeVersion"],
            f = this["isValidReleaseDir"](c["previousStableVersion"]) ? c["previousStableVersion"] : null;
          this["writeState"]({ activeVersion: f, previousStableVersion: null, verified: true, bootAttempts: 0 });
          try {
            x["rmSync"](u["default"]["join"](this["appsDir"], d), { recursive: true, force: true });
          } catch {}
          return f
            ? { distDir: this["getDistDirForRelease"](f), currentVersion: f }
            : { distDir: this["factoryDistDir"], currentVersion: this["factoryVersion"] };
        }
        return (
          c["verified"] || ((c["bootAttempts"] += 1), this["writeState"](c)),
          { distDir: this["getDistDirForRelease"](c["activeVersion"]), currentVersion: c["activeVersion"] }
        );
      }
      return { distDir: this["factoryDistDir"], currentVersion: this["factoryVersion"] };
    }
    ["verifyPackagedBootState"]() {
      if (!k["app"]["isPackaged"]) return true;
      let c = this["readState"]();
      if (c["activeVersion"] === this["factoryVersion"] && !c["verified"]) {
        if (c["bootAttempts"] >= 2) {
          let d = c["previousStableVersion"],
            f = d ? u["default"]["join"](this["appsDir"], d, "CatCut.exe") : null;
          if (d && f && m["default"]["existsSync"](f)) {
            (console["warn"](
              "[HotUpdater] Packaged release Apps\\"
                ["concat"](this["factoryVersion"], " failed boot verification twice. Rolling back to ")
                ["concat"](d, "!"),
            ),
              this["writeState"]({
                activeVersion: d,
                previousStableVersion: null,
                verified: true,
                bootAttempts: 0,
                lastCheckedAt: c["lastCheckedAt"],
              }));
            let g = u["default"]["join"](this["appsDir"], "CatCut.exe"),
              h = m["default"]["existsSync"](g) ? g : f;
            try {
              (0, $["spawn"])(h, process["argv"]["slice"](1), {
                detached: true,
                stdio: "ignore",
                cwd: u["default"]["dirname"](h),
              })["unref"]();
            } catch {}
            return (k["app"]["exit"](0), false);
          }
        }
        ((c["bootAttempts"] = (c["bootAttempts"] || 0) + 1), this["writeState"](c));
      }
      return true;
    }
    ["markBootVerified"]() {
      let c = this["readState"](),
        d = k["app"]["isPackaged"] ? this["factoryVersion"] : c["activeVersion"] || this["factoryVersion"];
      (k["app"]["isPackaged"]
        ? (c["activeVersion"] !== this["factoryVersion"] || !c["verified"] || c["bootAttempts"] !== 0) &&
          (this["writeState"]({
            activeVersion: this["factoryVersion"],
            previousStableVersion: c["previousStableVersion"] ?? null,
            verified: true,
            bootAttempts: 0,
            lastCheckedAt: c["lastCheckedAt"],
          }),
          console["log"]("[HotUpdater] Packaged release Apps\\"["concat"](this["factoryVersion"], " verified stable.")))
        : c["activeVersion"] &&
          !c["verified"] &&
          ((c["verified"] = true),
          (c["bootAttempts"] = 0),
          this["writeState"](c),
          console["log"]("[HotUpdater] Release Apps\\"["concat"](c["activeVersion"], " verified stable."))),
        setTimeout(() => {
          (this["cleanupOldReleases"](d), this["cleanupOldInstallerDownloads"]());
        }, 3500));
    }
    ["cleanupOldInstallerDownloads"]() {
      let c = u["default"]["join"](this["userDataDir"], "updates");
      if (m["default"]["existsSync"](c))
        try {
          for (let d of m["default"]["readdirSync"](c)) {
            let f = u["default"]["join"](c, d);
            if (
              !(
                this["pendingInstallerPath"] &&
                u["default"]["resolve"](f)["toLowerCase"]() ===
                  u["default"]["resolve"](this["pendingInstallerPath"])["toLowerCase"]()
              )
            )
              try {
                m["default"]["rmSync"](f, { recursive: true, force: true });
              } catch {}
          }
        } catch {}
    }
    ["cleanupOldReleases"](c) {
      if (c)
        try {
          let d = m["default"]["readdirSync"](this["appsDir"]);
          for (let f of d) {
            if (f === c || f["toLowerCase"]() === "catcut.exe") continue;
            let g = u["default"]["join"](this["appsDir"], f);
            try {
              (x["rmSync"](g, { recursive: true, force: true }),
                console["log"]("[HotUpdater] Purged legacy folder: Apps\\"["concat"](f)));
            } catch (h) {
              console["warn"]("[HotUpdater] Delaying purge of Apps\\"["concat"](f, " (locked by OS):"), h);
            }
          }
        } catch (l) {
          console["warn"]("[HotUpdater] Cleanup warning:", l);
        }
    }
    ["cloneWithHardlinks"](c, f, g) {
      if (!x["existsSync"](c)) return;
      x["mkdirSync"](f, { recursive: true });
      let l = x["readdirSync"](c, { withFileTypes: true });
      for (let s of l) {
        if (g["has"](s["name"])) continue;
        let v = u["default"]["join"](c, s["name"]),
          w = u["default"]["join"](f, s["name"]);
        if (s["isDirectory"]()) this["cloneWithHardlinks"](v, w, g);
        else {
          if (s["isFile"]())
            try {
              x["linkSync"](v, w);
            } catch {
              try {
                x["copyFileSync"](v, w);
              } catch {}
            }
        }
      }
    }
    ["fetchJson"](c) {
      return new Promise((d, f) => {
        let g = (c["startsWith"]("https") ? ae["default"] : ce["default"])["get"](
          c,
          {
            headers: {
              "User-Agent": "CatCut-PC/"["concat"](this["factoryVersion"]),
              "Cache-Control": "no-cache",
              Pragma: "no-cache",
            },
            timeout: 8e3,
          },
          (l) => {
            if (l["statusCode"] && [301, 302, 307, 308]["includes"](l["statusCode"]) && l["headers"]["location"])
              return (l["resume"](), this["fetchJson"](l["headers"]["location"])["then"](d)["catch"](f));
            if (l["statusCode"] !== 200)
              return (l["resume"](), f(new Error("HTTP "["concat"](l["statusCode"], " reading manifest"))));
            let o = "";
            (l["setEncoding"]("utf8"),
              l["on"]("data", (s) => (o += s)),
              l["on"]("end", () => {
                try {
                  d(JSON["parse"](o));
                } catch (s) {
                  f(s);
                }
              }));
          },
        );
        (g["on"]("error", f),
          g["on"]("timeout", () => {
            (g["destroy"](), f(new Error("Request timeout")));
          }));
      });
    }
    ["downloadAndHashFile"](c, d, f, g) {
      return new Promise((l, s) => {
        let v = (A, D = 0) => {
          if (D > 5) return s(new Error("Too many redirects"));
          (A["startsWith"]("https") ? ae["default"] : ce["default"])
            ["get"](A, { headers: { "User-Agent": "CatCut-PC/"["concat"](this["factoryVersion"]) } }, (E) => {
              if (E["statusCode"] && [301, 302, 307, 308]["includes"](E["statusCode"]) && E["headers"]["location"])
                return (E["resume"](), v(E["headers"]["location"], D + 1));
              if (E["statusCode"] !== 200)
                return (E["resume"](), s(new Error("Download failed with HTTP "["concat"](E["statusCode"]))));
              let O = parseInt(E["headers"]["content-length"] || "0", 10) || f || 0,
                P = 0,
                R = 0,
                T = ye["default"]["createHash"]("sha256"),
                U = m["default"]["createWriteStream"](d);
              (E["on"]("data", (X) => {
                ((P += X["length"]), T["update"](X));
                let a0 = Date["now"]();
                if (O > 0 && (a0 - R >= 60 || P === O)) {
                  R = a0;
                  let a1 = Math["min"](95, Math["round"]((P / O) * 95));
                  g(a1, P, O);
                }
              }),
                E["pipe"](U),
                U["on"]("finish", () => {
                  U["close"](() => {
                    l(T["digest"]("hex"));
                  });
                }),
                U["on"]("error", (X) => {
                  (m["default"]["unlink"](d, () => {}), s(X));
                }));
            })
            ["on"]("error", (E) => {
              (m["default"]["unlink"](d, () => {}), s(E));
            });
        };
        v(c);
      });
    }
    async ["checkForUpdates"](c, f = 6500) {
      try {
        let g = ""["concat"](this["updateUrl"], "?t=")["concat"](Date["now"]());
        !k["app"]["isPackaged"] &&
          process.env.CATCUT_LOCAL_TEST_UPDATE === "1" &&
          (g = "http://127.0.0.1:"["concat"](f, "/api/update/manifest?t=")["concat"](Date["now"]()));
        let l = await this["fetchJson"](g);
        this["latestManifest"] = l;
        let s = this["compareSemver"](l["version"], c) > 0,
          v = this["compareSemver"](l["minAppVersion"] || "0.0.0", this["factoryVersion"]) > 0,
          w = this["readState"]();
        return (
          (w["lastCheckedAt"] = new Date()["toISOString"]()),
          this["writeState"](w),
          { hasUpdate: s, currentVersion: c, requiresFullInstaller: v, manifest: l }
        );
      } catch (A) {
        return (
          console["warn"]("[HotUpdater] Update check failed:", A),
          { hasUpdate: false, currentVersion: c, requiresFullInstaller: false, manifest: null }
        );
      }
    }
    async ["performHotUpdate"](d, A, a0 = 6500) {
      if (this["isUpdating"]) return { success: false, error: "Update already in progress." };
      if (!this["latestManifest"]) {
        let ab = await this["checkForUpdates"](A, a0);
        if (!ab["hasUpdate"] || !ab["manifest"]) return { success: false, error: "No new update found." };
      }
      let a1 = this["latestManifest"],
        a2 = String(a1["version"] || "")["trim"]();
      if (
        !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/[
          "test"
        ](a2)
      )
        return { success: false, error: "Invalid update version format." };
      let a3 = "pub-105337751dc7470abf9b2a18d0032964.r2.dev",
        a4 = (ac) => {
          if (!ac || typeof ac != "string") return false;
          try {
            let ad = new URL(ac);
            if (ad["protocol"] !== "https:") return false;
            let af = ad["hostname"]["toLowerCase"]();
            return af === "catcut.app" || af["endsWith"](".catcut.app") || af === a3;
          } catch {
            return false;
          }
        },
        a5 = (ac) => {
          d && !d["isDestroyed"]() && d["webContents"]["send"]("update:progress", ac);
        };
      if (a1["type"] === "full" || this["compareSemver"](a1["minAppVersion"] || "0.0.0", this["factoryVersion"]) > 0) {
        let ac = a1["fullInstallerUrl"] || a1["bundleUrl"];
        if (k["app"]["isPackaged"] && !a4(ac))
          return { success: false, error: "Blocked untrusted update installer URL." };
        this["isUpdating"] = true;
        let ad = u["default"]["join"](this["userDataDir"], "updates");
        m["default"]["mkdirSync"](ad, { recursive: true });
        let af = u["default"]["join"](ad, "CatCut-Setup-"["concat"](a2, ".exe.tmp")),
          ag = u["default"]["join"](ad, "CatCut-Setup-"["concat"](a2, ".exe"));
        try {
          a5({ status: "downloading", percent: 5 });
          let ah = String(a1["installerSha256"] || a1["sha256"] || "")["trim"](),
            ai = await this["downloadAndHashFile"](ac, af, a1["bundleSize"], (aj, ak, al) => {
              a5({ status: "downloading", percent: aj, downloadedBytes: ak, totalBytes: al });
            });
          if (
            (a5({ status: "verifying", percent: 96 }),
            !(!k["app"]["isPackaged"] && ah === "demo") &&
              (!/^[a-f0-9]{64}$/i["test"](ah) || ai["toLowerCase"]() !== ah["toLowerCase"]()))
          )
            throw new Error(
              "SHA256 integrity mismatch. Expected: "
                ["concat"](ah["slice"](0, 8), ", got: ")
                ["concat"](ai["slice"](0, 8)),
            );
          try {
            m["default"]["existsSync"](ag) && m["default"]["unlinkSync"](ag);
          } catch {}
          return (
            m["default"]["renameSync"](af, ag),
            (this["pendingInstallerPath"] = ag),
            (this["pendingOtaExePath"] = null),
            (this["isUpdating"] = false),
            a5({ status: "ready", percent: 100, message: "Update ready to install." }),
            { success: true }
          );
        } catch (aj) {
          this["isUpdating"] = false;
          try {
            m["default"]["existsSync"](af) && m["default"]["unlinkSync"](af);
          } catch {}
          let ak = aj?.["message"] || "Failed to download installer update.";
          return (a5({ status: "error", percent: 0, message: ak }), { success: false, error: ak });
        }
      }
      if (k["app"]["isPackaged"] && !a4(a1["bundleUrl"]))
        return { success: false, error: "Blocked untrusted OTA bundle URL." };
      this["isUpdating"] = true;
      let a6 = u["default"]["resolve"](this["appsDir"]),
        a7 = u["default"]["resolve"](a6, "ota-"["concat"](a2, ".zip.tmp")),
        a8 = u["default"]["resolve"](a6, ""["concat"](a2, "_staging")),
        a9 = u["default"]["resolve"](a6, a2),
        aa = (al) =>
          al["toLowerCase"]()["startsWith"](
            (a6["endsWith"](u["default"]["sep"]) ? a6 : a6 + u["default"]["sep"])["toLowerCase"](),
          );
      if (!aa(a7) || !aa(a8) || !aa(a9))
        return ((this["isUpdating"] = false), { success: false, error: "Invalid update target path." });
      try {
        a5({ status: "downloading", percent: 5 });
        let al = a1["bundleUrl"];
        !k["app"]["isPackaged"] && al["startsWith"]("/") && (al = "http://127.0.0.1:"["concat"](a0)["concat"](al));
        let am = await this["downloadAndHashFile"](al, a7, a1["bundleSize"], (ar, as, au) => {
          a5({ status: "downloading", percent: ar, downloadedBytes: as, totalBytes: au });
        });
        if (
          (a5({ status: "verifying", percent: 96 }),
          !(!k["app"]["isPackaged"] && a1["sha256"] === "demo") &&
            (!/^[a-f0-9]{64}$/i["test"](String(a1["sha256"] || "")) ||
              am["toLowerCase"]() !== String(a1["sha256"])["toLowerCase"]()))
        )
          throw new Error(
            "SHA256 integrity mismatch. Expected: "
              ["concat"](String(a1["sha256"] || "")["slice"](0, 8), ", got: ")
              ["concat"](am["slice"](0, 8)),
          );
        (a5({ status: "extracting", percent: 97 }),
          x["rmSync"](a8, { recursive: true, force: true }),
          x["mkdirSync"](a8, { recursive: true }));
        let an = k["app"]["isPackaged"],
          ao = u["default"]["dirname"](process["execPath"]);
        if (an && x["existsSync"](ao))
          try {
            this["cloneWithHardlinks"](
              ao,
              a8,
              new Set([
                "CatCut.exe",
                "app.asar",
                "logs",
                ""["concat"](a2, "_staging"),
                "ota-"["concat"](a2, ".zip.tmp"),
              ]),
            );
          } catch (ar) {
            console["warn"]("[HotUpdater] Hardlink cloning notice:", ar);
          }
        if ((await He("tar.exe", ["-xf", a7, "-C", a8]), an)) {
          let as = u["default"]["join"](a8, "CatCut.exe"),
            au = u["default"]["join"](a8, "resources", "app.asar");
          if (
            !x["existsSync"](as) ||
            x["statSync"](as)["size"] < 1024 * 1024 ||
            !x["existsSync"](au) ||
            x["statSync"](au)["size"] < 100 * 1024
          )
            throw new Error("Invalid packaged OTA bundle: CatCut.exe or resources/app.asar is missing.");
        } else {
          let av = u["default"]["join"](a8, "index.html"),
            aw = u["default"]["join"](a8, "dist", "index.html"),
            ax = u["default"]["join"](a8, "resources", "dist", "index.html");
          if (!x["existsSync"](av) && !x["existsSync"](aw) && !x["existsSync"](ax))
            throw new Error("Invalid update bundle: index.html is missing.");
        }
        (x["rmSync"](a9, { recursive: true, force: true }), x["renameSync"](a8, a9));
        try {
          x["unlinkSync"](a7);
        } catch {}
        let ap = this["readState"](),
          aq = an ? this["factoryVersion"] : ap["verified"] && ap["activeVersion"] ? ap["activeVersion"] : null;
        return (
          this["writeState"]({
            activeVersion: a2,
            previousStableVersion: aq,
            verified: false,
            bootAttempts: 0,
            lastCheckedAt: new Date()["toISOString"](),
          }),
          (this["pendingInstallerPath"] = null),
          (this["pendingOtaExePath"] = an ? u["default"]["join"](a9, "CatCut.exe") : null),
          an &&
            this["pendingOtaExePath"] &&
            x["existsSync"](this["pendingOtaExePath"]) &&
            (a5({ status: "checking_compat", percent: 98, message: "Checking system compatibility..." }),
            await new Promise((ay) => {
              let az = false,
                aA = () => {
                  az || ((az = true), clearTimeout(aC), ay());
                },
                aB = (0, $["spawn"])(this["pendingOtaExePath"], ["--catcut-verify-ota"], {
                  cwd: a9,
                  windowsHide: true,
                  stdio: "ignore",
                }),
                aC = setTimeout(() => {
                  try {
                    aB["kill"]();
                  } catch {}
                  aA();
                }, 25e3);
              (aB["once"]("exit", aA), aB["once"]("error", aA));
            }),
            a5({ status: "checking_compat", percent: 99, message: "Checking system compatibility..." })),
          (this["isUpdating"] = false),
          a5({ status: "ready", percent: 100, message: "Update ready to install." }),
          { success: true }
        );
      } catch (ay) {
        this["isUpdating"] = false;
        try {
          (x["rmSync"](a8, { recursive: true, force: true }), x["existsSync"](a7) && x["unlinkSync"](a7));
        } catch {}
        let az = ay?.["message"] || "Unknown error during hot-update.";
        return (a5({ status: "error", percent: 0, message: az }), { success: false, error: az });
      }
    }
    ["relaunchApp"]() {
      try {
        k["app"]["releaseSingleInstanceLock"]();
      } catch {}
      let c = (f) => {
        try {
          for (let g of k["BrowserWindow"]["getAllWindows"]()) g["isDestroyed"]() || g["hide"]();
        } catch {}
        setTimeout(() => {
          try {
            k["app"]["quit"]();
          } catch {
            k["app"]["exit"](0);
          }
          setTimeout(() => k["app"]["exit"](0), 600)["unref"]?.();
        }, f);
      };
      if (this["pendingInstallerPath"] && x["existsSync"](this["pendingInstallerPath"])) {
        let f = this["pendingInstallerPath"];
        try {
          (0, $["spawn"])("explorer.exe", [f], { detached: true, stdio: "ignore", windowsHide: true })["unref"]();
        } catch (g) {
          (console["warn"]("[HotUpdater] explorer launch failed, falling back to shell.openPath:", g),
            k["shell"]["openPath"](f)["catch"](() => {}));
        }
        c(180);
        return;
      }
      let d = u["default"]["join"](this["appsDir"], "CatCut.exe");
      if (x["existsSync"](d))
        try {
          ((0, $["spawn"])("explorer.exe", [d], { detached: true, stdio: "ignore", windowsHide: true })["unref"](),
            c(180));
          return;
        } catch (h) {
          console["warn"]("[HotUpdater] Failed to spawn stub launcher, falling back to direct exe:", h);
        }
      if (this["pendingOtaExePath"] && x["existsSync"](this["pendingOtaExePath"]))
        try {
          ((0, $["spawn"])("explorer.exe", [this["pendingOtaExePath"]], {
            detached: true,
            stdio: "ignore",
            windowsHide: true,
          })["unref"](),
            c(180));
          return;
        } catch (l) {
          console["warn"]("[HotUpdater] Failed to spawn direct OTA exe:", l);
        }
      (k["app"]["relaunch"](), k["app"]["exit"](0));
    }
  },
  de = require("node:http"),
  ue = require("node:child_process"),
  G = "CatCut",
  Ce = "CatCut",
  ze = 6500,
  ve = 100,
  We = 45e3,
  he = Pe["default"]["randomBytes"](32)["toString"]("hex"),
  J = t["app"]["isPackaged"] ? "" : (process.env.CATCUT_DEV_URL || "")["trim"](),
  pe =
    !t["app"]["isPackaged"] &&
    (process.env.CATCUT_SERVER_MODE === "inprocess" || process.env.FOX_SERVER_MODE === "inprocess")
      ? "inprocess"
      : "utility";
t["app"]["isPackaged"] || t["app"]["commandLine"]["appendSwitch"]("remote-debugging-port", "9223");
var Ae = K["default"]["totalmem"]() / (1024 * 1024 * 1024),
  ie = Ae <= 6.5;
(ie ||
  (t["app"]["commandLine"]["appendSwitch"]("enable-gpu-rasterization"),
  t["app"]["commandLine"]["appendSwitch"]("enable-zero-copy"),
  t["app"]["commandLine"]["appendSwitch"]("ignore-gpu-blocklist")),
  t["app"]["commandLine"]["appendSwitch"]("disable-component-update"),
  t["app"]["commandLine"]["appendSwitch"]("disable-domain-reliability"),
  t["app"]["commandLine"]["appendSwitch"]("disable-background-timer-throttling"),
  t["app"]["commandLine"]["appendSwitch"]("disable-backgrounding-occluded-windows"),
  t["app"]["commandLine"]["appendSwitch"]("disable-renderer-backgrounding"),
  t["app"]["commandLine"]["appendSwitch"]("disable-features", "CalculateNativeWinOcclusion,IntensiveWakeUpThrottling"),
  t["app"]["commandLine"]["appendSwitch"]("disk-cache-size", ie ? "67108864" : "104857600"),
  t["app"]["commandLine"]["appendSwitch"]("media-cache-size", ie ? "16777216" : "33554432"),
  t["app"]["setName"](G),
  t["app"]["setAppUserModelId"]("com.catcut.desktop"));
var Ne =
    process.env.LOCALAPPDATA ||
    (process["platform"] === "win32"
      ? p["default"]["join"](t["app"]["getPath"]("home"), "AppData", "Local")
      : t["app"]["getPath"]("appData")),
  z = p["default"]["join"](Ne, Ce),
  fe = p["default"]["join"](z, "User Data");
try {
  (y["default"]["mkdirSync"](p["default"]["join"](z, "Apps"), { recursive: true }),
    y["default"]["mkdirSync"](fe, { recursive: true }),
    y["default"]["mkdirSync"](p["default"]["join"](z, "Videos"), { recursive: true }),
    y["default"]["mkdirSync"](p["default"]["join"](z, "Audios"), { recursive: true }));
} catch {}
var Ee = process["argv"]["includes"]("--catcut-verify-ota");
if (Ee) {
  let i = setTimeout(() => t["app"]["exit"](0), 12e3);
  i["unref"]?.();
  let e = p["default"]["join"](K["default"]["tmpdir"](), "catcut-ota-probe-"["concat"](process["pid"]));
  try {
    t["app"]["setPath"]("userData", e);
  } catch {}
  t["app"]
    ["whenReady"]()
    ["then"](() => {
      clearTimeout(i);
      try {
        y["default"]["rmSync"](e, { recursive: true, force: true });
      } catch {}
      t["app"]["exit"](0);
    })
    ["catch"](() => {
      (clearTimeout(i), t["app"]["exit"](0));
    });
} else t["app"]["setPath"]("userData", fe);
if (process["argv"]["includes"]("--catcut-verify-install")) {
  let i = setTimeout(() => t["app"]["exit"](0), 9e3);
  (i["unref"]?.(),
    t["app"]
      ["whenReady"]()
      ["then"](() => {
        try {
          let c = new t["BrowserWindow"]({
              width: 160,
              height: 120,
              show: false,
              skipTaskbar: true,
              backgroundColor: "#0e0f14",
              webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
            }),
            d = () => {
              clearTimeout(i);
              try {
                c["isDestroyed"]() || c["destroy"]();
              } catch {}
              t["app"]["exit"](0);
            };
          (c["webContents"]["once"]("did-finish-load", () => setTimeout(d, 150)),
            c["webContents"]["once"]("did-fail-load", d));
          let f =
            "data:text/html;charset=utf-8," +
            encodeURIComponent(
              '<!doctype html><html><body style="margin:0;background:#0e0f14"><canvas id="c" width="16" height="16"></canvas><script>try{const c=document.getElementById("c");const gl=c.getContext("webgl2")||c.getContext("webgl");if(gl){gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT);gl.finish();}}catch(e){}</script></body></html>',
            );
          c["loadURL"](f)["catch"](d);
        } catch {
          (clearTimeout(i), t["app"]["exit"](0));
        }
      })
      ["catch"](() => {
        (clearTimeout(i), t["app"]["exit"](0));
      }));
}
function qe() {
  setTimeout(() => {
    try {
      let c = ["IndexedDB", "Local Storage", "Session Storage", "WebStorage"];
      for (let d of c) {
        let f = p["default"]["join"](fe, d);
        if (y["default"]["existsSync"](f))
          try {
            y["default"]["rmSync"](f, { recursive: true, force: true });
          } catch {}
      }
    } catch {}
    try {
      let g = new Set(["Apps", "User Data", "Videos", "Audio", "Audios"]);
      for (let h of y["default"]["readdirSync"](z))
        if (!g["has"](h))
          try {
            y["default"]["rmSync"](p["default"]["join"](z, h), { recursive: true, force: true });
          } catch {}
    } catch {}
  }, 3500)["unref"]?.();
}
var Ie = t["app"]["isPackaged"]
    ? p["default"]["join"](t["app"]["getAppPath"](), "ui")
    : p["default"]["join"](process["cwd"](), "dist"),
  Se = p["default"]["join"](t["app"]["isPackaged"] ? t["app"]["getAppPath"]() : process["cwd"](), "package.json"),
  me =
    !t["app"]["isPackaged"] && process.env.CATCUT_SIMULATE_VERSION
      ? process.env.CATCUT_SIMULATE_VERSION["trim"]()
      : (y["default"]["existsSync"](Se) && JSON["parse"](y["default"]["readFileSync"](Se, "utf-8"))["version"]) ||
        "1.0.0",
  W = new Y(z, Ie, me);
t["app"]["isPackaged"] && W["verifyPackagedBootState"]();
var Te = t["app"]["isPackaged"] ? { distDir: Ie, currentVersion: me } : W["resolveActiveDistDir"](),
  Ge = Te["distDir"],
  ee = Te["currentVersion"],
  F = null,
  M = null,
  j = null;
function Je() {
  if (t["app"]["isPackaged"] && process.env.CATCUT_DEBUG_LOG !== "1") {
    ((F = null), (M = null), (j = null));
    return;
  }
  try {
    let c = p["default"]["join"](t["app"]["getPath"]("userData"), "logs");
    (y["default"]["mkdirSync"](c, { recursive: true }),
      (F = p["default"]["join"](c, "catcut-main.log")),
      y["default"]["existsSync"](F) &&
        y["default"]["statSync"](F)["size"] > 2 * 1024 * 1024 &&
        y["default"]["truncateSync"](F, 0),
      (M = y["default"]["createWriteStream"](F, { flags: "a" })),
      M["on"]("error", () => {
        M = null;
      }),
      (j = p["default"]["join"](c, "catcut-perf.log")),
      y["default"]["existsSync"](j) &&
        y["default"]["statSync"](j)["size"] > 512 * 1024 &&
        y["default"]["truncateSync"](j, 0));
  } catch {
    ((F = null), (M = null), (j = null));
  }
}
function Q(c, d = "") {
  if (j)
    try {
      let f = Math["round"](process["memoryUsage"]()["rss"] / 1048576),
        g = Math["round"](K["default"]["freemem"]() / (1024 * 1024)),
        h = "["
          ["concat"](new Date()["toISOString"](), "] [")
          ["concat"](c, "] rss=")
          ["concat"](f, "MB free=")
          ["concat"](g, "MB/")
          ["concat"](Ae["toFixed"](1), "GB lowRam=")
          ["concat"](ie)
          ["concat"](d ? " " + d : "", "\n");
      y["default"]["appendFile"](j, h, () => {});
    } catch {}
}
function C(...c) {
  let d = "["["concat"](new Date()["toISOString"](), "] ")["concat"](c["map"](String)["join"](" "));
  if ((t["app"]["isPackaged"] || console["log"](d), M))
    try {
      M["write"](d + "\n");
    } catch {}
}
var Z = [];
function Le(c) {
  for (let d of String(c)["split"](/\r?\n/))
    d["trim"]() && (Z["push"](d), Z["length"] > 40 && Z["shift"](), C("[server]", d));
}
var S = null,
  te = null,
  ne = null,
  H = false,
  N = "",
  _ = 0;
function Ze(c) {
  return new Promise((d) => {
    let f = ke["default"]["createServer"]();
    (f["once"]("error", () => d(false)), f["listen"](c, "127.0.0.1", () => f["close"](() => d(true))));
  });
}
async function Ke(c) {
  for (let d = 0; d < ve; d++) {
    let f = c + d;
    if (await Ze(f)) return f;
    C("Port "["concat"](f, " is busy, trying next port..."));
  }
  throw new Error("Could not find an available port in range "["concat"](c, "-")["concat"](c + ve - 1, "."));
}
function re() {
  return t["app"]["isPackaged"] ? process["resourcesPath"] : process["cwd"]();
}
function Xe() {
  if (t["app"]["isPackaged"]) return p["default"]["join"](t["app"]["getAppPath"](), "backend", "server.cjs");
  let c = p["default"]["join"](process["cwd"](), "dist-server", "server.cjs");
  return y["default"]["existsSync"](c) ? c : p["default"]["join"](process["cwd"](), "dist", "server.cjs");
}
function Ye(c) {
  let d = t["app"]["getPath"]("userData"),
    f = re(),
    g = t["app"]["getAppPath"](),
    h = [
      p["default"]["join"](g, "node_modules"),
      p["default"]["join"](f, "app.asar", "node_modules"),
      p["default"]["join"](f, "node_modules"),
      p["default"]["join"](process["cwd"](), "node_modules"),
      process.env.NODE_PATH || "",
    ]
      ["filter"](Boolean)
      ["join"](p["default"]["delimiter"]);
  return {
    ...process.env,
    APP_DATA_DIR: d,
    ELECTRON_USER_DATA: d,
    RESOURCES_DIR: f,
    PORT: String(c),
    NODE_ENV: "production",
    CATCUT_EMBEDDED: "1",
    CATCUT_ACTIVE_DIST: Ge,
    CATCUT_ACTIVE_VERSION: ee,
    CATCUT_APP_ROOT: f,
    CATCUT_SESSION_TOKEN: he,
    NODE_PATH: h,
  };
}
var Re = null;
function Qe(c, d) {
  let f = null;
  Re = new Promise((h) => {
    f = h;
  });
  let g = t["utilityProcess"]["fork"](c, [], {
    env: d,
    cwd: d["RESOURCES_DIR"],
    stdio: "pipe",
    serviceName: "CatCut Server",
  });
  ((te = g),
    g["stdout"]?.["on"]("data", Le),
    g["stderr"]?.["on"]("data", Le),
    g["on"]("message", (h) => {
      if (h && h["type"] === "ready" && f) {
        let l = f;
        ((f = null), l());
      }
    }),
    g["once"]("spawn", () => C("Backend utilityProcess pid="["concat"](g["pid"]))),
    g["once"]("exit", (h) => {
      (C("Backend exited with code "["concat"](h)),
        !H &&
          ((ne = "Backend stopped unexpectedly (exit code "
            ["concat"](h, ").\n\n")
            ["concat"](Z["slice"](-12)["join"]("\n"))),
          S && (t["dialog"]["showErrorBox"](G, ne), t["app"]["quit"]())));
    }));
}
var se = new Map(),
  Ue = [];
function et() {
  let c = (f) => {
    if (f && f["pid"]) {
      se["set"](f["pid"], f);
      let g = () => se["delete"](f["pid"]);
      (f["once"]("exit", g), f["once"]("error", g));
    }
    return f;
  };
  for (let f of ["spawn", "exec", "execFile", "fork"]) {
    let g = ue[f],
      h = function (...l) {
        return c(g["apply"](this, l));
      };
    for (let l of Object["getOwnPropertySymbols"](g)) h[l] = g[l];
    ue[f] = h;
  }
  let d = de["createServer"];
  de["createServer"] = function (...s) {
    let v = d["apply"](this, s);
    return (Ue["push"](v), v);
  };
}
var _e = null;
function tt(c, d) {
  (Object["assign"](process.env, d),
    et(),
    (_e = new Promise((f) => {
      globalThis["__catcutServerReady"] = () => {
        (delete globalThis["__catcutServerReady"], f());
      };
    })),
    require(c));
}
async function be(c) {
  let d = Xe();
  if (!y["default"]["existsSync"](d))
    throw new Error("Backend entry not found: "["concat"](d, '\nPlease run "npm run build" before starting Electron.'));
  let f = Ye(c);
  (C("Backend mode="["concat"](pe, " port=")["concat"](c, " entry=")["concat"](d)),
    C("APP_DATA_DIR="["concat"](f["APP_DATA_DIR"], " RESOURCES_DIR=")["concat"](f["RESOURCES_DIR"])),
    pe === "inprocess" ? tt(d, f) : Qe(d, f));
}
function nt(c) {
  return new Promise((d) => {
    let f = de["get"](
      { host: "127.0.0.1", port: c, path: "/api/system/paths", timeout: 1500, headers: { "x-catcut-session": he } },
      (g) => {
        (g["resume"](), d(g["statusCode"] === 200));
      },
    );
    (f["on"]("error", () => d(false)),
      f["on"]("timeout", () => {
        (f["destroy"](), d(false));
      }));
  });
}
async function le(c, d = We) {
  let f = pe === "utility" ? Re : _e;
  if (
    f &&
    (await Promise["race"]([
      f["then"](() => true),
      new Promise((h) => setTimeout(() => h(false), Math["min"](d, 8e3))),
    ]))
  )
    return;
  let g = Date["now"]() + d;
  for (; Date["now"]() < g; ) {
    if (ne) throw new Error(ne);
    if (await nt(c)) return;
    await new Promise((h) => setTimeout(h, 25));
  }
  throw new Error(
    "Backend did not respond after "["concat"](d / 1e3, "s.\n\n")["concat"](Z["slice"](-12)["join"]("\n")),
  );
}
function xe() {
  return [
    p["default"]["join"](t["app"]["getAppPath"](), "ui", "favicon.ico"),
    p["default"]["join"](re(), "dist", "favicon.ico"),
    p["default"]["join"](re(), "public", "favicon.ico"),
    p["default"]["join"](process["cwd"](), "build", "icon.ico"),
    p["default"]["join"](process["cwd"](), "public", "favicon.ico"),
  ]["find"]((c) => y["default"]["existsSync"](c));
}
function rt() {
  let { x: g, y: l, width: E, height: O } = t["screen"]["getPrimaryDisplay"]()["workArea"],
    P = Math["min"](1024, Math["max"](800, Math["floor"](E * 0.72))),
    R = Math["min"](640, Math["max"](520, Math["floor"](O * 0.72))),
    T = Math["min"](1440, Math["max"](P, Math["round"](E * 0.84))),
    U = Math["min"](900, Math["max"](R, Math["round"](O * 0.84))),
    X = g + Math["round"]((E - T) / 2),
    a0 = l + Math["round"]((O - U) / 2),
    a1 = false,
    a2 = new t["BrowserWindow"]({
      x: g,
      y: l,
      width: E,
      height: O,
      minWidth: P,
      minHeight: R,
      show: false,
      opacity: 0,
      darkTheme: true,
      frame: false,
      title: G,
      icon: xe(),
      backgroundColor: "#121214",
      autoHideMenuBar: true,
      webPreferences: {
        preload: p["default"]["join"](__dirname, "preload.cjs"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        devTools: !t["app"]["isPackaged"],
        backgroundThrottling: false,
        autoplayPolicy: "no-user-gesture-required",
        spellcheck: false,
      },
    }),
    a3 = false,
    a4 = () => {
      if (!(a3 || a2["isDestroyed"]())) {
        a3 = true;
        try {
          (a2["isMaximized"]() || a2["maximize"](),
            a2["isVisible"]() || a2["show"](),
            a2["setOpacity"](1),
            a2["focus"]());
        } catch {}
      }
    };
  try {
    a2["maximize"]();
  } catch {}
  a2["on"]("page-title-updated", (a6) => a6["preventDefault"]());
  let a5 = () => {
    if (a3 || a2["isDestroyed"]()) return;
    let a6 = a2["webContents"]["getURL"]();
    !a6 ||
      a6 === "about:blank" ||
      (a2["webContents"]["removeListener"]("did-finish-load", a5),
      a2["webContents"]
        ["executeJavaScript"]("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
        ["catch"](() => {})
        ["finally"](() => {
          setTimeout(a4, 50);
        }));
  };
  if (
    (a2["webContents"]["on"]("did-finish-load", a5),
    setTimeout(a4, 900)["unref"]?.(),
    a2["on"]("maximize", () => {
      try {
        a2["isDestroyed"]() || a2["webContents"]["send"]("catcut:window-maximized-changed", true);
      } catch {}
    }),
    a2["on"]("unmaximize", () => {
      try {
        a2["isDestroyed"]() ||
          (a1 || ((a1 = true), a2["setBounds"]({ x: X, y: a0, width: T, height: U }, false)),
          a2["webContents"]["send"]("catcut:window-maximized-changed", false));
      } catch {}
    }),
    a2["on"]("closed", () => {
      S === a2 && (S = null);
    }),
    a2["webContents"]["on"]("render-process-gone", (a6, a7) => {
      (C("Renderer process gone ("["concat"](a7["reason"], ")")),
        !H &&
          !a2["isDestroyed"]() &&
          a7["reason"] !== "clean-exit" &&
          setTimeout(() => {
            !H && !a2["isDestroyed"]() && a2["webContents"]["reload"]();
          }, 350));
    }),
    a2["on"]("unresponsive", () => {
      C("Main window temporarily unresponsive (e.g. OS sleep/GPU wake) — waiting for recovery without force reload.");
    }),
    a2["on"]("responsive", () => {
      C("Main window became responsive again.");
    }),
    a2["webContents"]["on"]("did-fail-load", (a6, a7, a8, a9, aa) => {
      aa &&
        !H &&
        a7 !== -3 &&
        a9 &&
        N &&
        a9["startsWith"](N) &&
        (C("did-fail-load ("["concat"](a7, ") for ")["concat"](a9, ", retrying...")),
        setTimeout(() => {
          !H && !a2["isDestroyed"]() && a2["loadURL"](a9)["catch"](() => {});
        }, 700));
    }),
    process["platform"] === "win32")
  ) {
    let a6 = () => {
      try {
        (a2["setEnabled"](false), a2["setEnabled"](true));
      } catch {}
    };
    (a2["hookWindowMessage"](278, a6),
      a2["hookWindowMessage"](164, a6),
      a2["hookWindowMessage"](165, a6),
      a2["hookWindowMessage"](787, a6));
  }
  return (
    a2["webContents"]["on"]("before-input-event", (a7, a8) => {
      if (a8["type"] !== "keyDown") return;
      let a9 = (a8["key"] || "")["toLowerCase"](),
        aa = a8["control"] || a8["meta"];
      if (t["app"]["isPackaged"]) {
        if (
          a9 === "f12" ||
          a9 === "f5" ||
          (aa && a8["shift"] && !a8["alt"] && a9 === "r") ||
          (aa && a8["shift"] && (a9 === "i" || a9 === "j" || a9 === "c")) ||
          (aa && !a8["alt"] && a9 === "u")
        ) {
          a7["preventDefault"]();
          return;
        }
        return;
      }
      if (a9 === "f5") {
        (a7["preventDefault"](),
          aa || a8["shift"] ? a2["webContents"]["reloadIgnoringCache"]() : a2["webContents"]["reload"]());
        return;
      }
      aa &&
        a8["shift"] &&
        !a8["alt"] &&
        a9 === "r" &&
        (a7["preventDefault"](), a2["webContents"]["reloadIgnoringCache"]());
    }),
    a2["webContents"]["setWindowOpenHandler"](({ url: a7 }) =>
      q(a7)
        ? { action: "allow", overrideBrowserWindowOptions: { autoHideMenuBar: true, icon: xe() } }
        : (/^https?:\/\//i["test"](a7) && t["shell"]["openExternal"](a7), { action: "deny" }),
    ),
    a2["webContents"]["on"]("will-navigate", (a7, a8) => {
      a8["startsWith"]("data:") ||
        q(a8) ||
        (a7["preventDefault"](), /^https?:\/\//i["test"](a8) && t["shell"]["openExternal"](a8));
    }),
    a2
  );
}
function q(c) {
  if (!N || !c) return false;
  try {
    return new URL(c)["origin"] === N;
  } catch {
    return false;
  }
}
function I(c) {
  let d = c["senderFrame"]?.["url"] || "";
  if (!q(d)) throw new Error("IPC rejected: untrusted source frame.");
}
var st = [
  {
    name: "Media",
    extensions: [
      "mp4",
      "mov",
      "mkv",
      "webm",
      "avi",
      "flv",
      "wmv",
      "m4v",
      "ts",
      "mp3",
      "wav",
      "aac",
      "flac",
      "ogg",
      "m4a",
      "jpg",
      "jpeg",
      "png",
      "gif",
      "webp",
    ],
  },
  { name: "All files", extensions: ["*"] },
];
function it() {
  let c = (T) => (
    I(T),
    {
      name: G,
      version: t["app"]["getVersion"](),
      port: _,
      userData: t["app"]["getPath"]("userData"),
      resourcesDir: re(),
      isPackaged: t["app"]["isPackaged"],
      platform: process["platform"],
    }
  );
  (t["ipcMain"]["handle"]("catcut:get-app-info", c), t["ipcMain"]["handle"]("fox:get-app-info", c));
  let f = (T) => {
    (I(T), t["BrowserWindow"]["fromWebContents"](T["sender"])?.["minimize"]());
  };
  (t["ipcMain"]["handle"]("catcut:window-minimize", f), t["ipcMain"]["handle"]("fox:window-minimize", f));
  let g = (T) => {
    I(T);
    let U = t["BrowserWindow"]["fromWebContents"](T["sender"]);
    return U ? (U["isMaximized"]() ? (U["unmaximize"](), false) : (U["maximize"](), true)) : false;
  };
  (t["ipcMain"]["handle"]("catcut:window-maximize", g), t["ipcMain"]["handle"]("fox:window-maximize", g));
  let l = (T) => {
    (I(T), t["BrowserWindow"]["fromWebContents"](T["sender"])?.["close"]());
  };
  (t["ipcMain"]["handle"]("catcut:window-close", l), t["ipcMain"]["handle"]("fox:window-close", l));
  let s = (T) => (I(T), t["BrowserWindow"]["fromWebContents"](T["sender"])?.["isMaximized"]() ?? false);
  (t["ipcMain"]["handle"]("catcut:window-is-maximized", s), t["ipcMain"]["handle"]("fox:window-is-maximized", s));
  let v = async (T, U) => {
    I(T);
    let X = t["BrowserWindow"]["fromWebContents"](T["sender"]) ?? void 0,
      a0 = await t["dialog"]["showOpenDialog"](X, {
        title: U?.["title"],
        properties: U?.["multi"] === false ? ["openFile"] : ["openFile", "multiSelections"],
        filters: U?.["filters"] ?? st,
      });
    return a0["canceled"] ? [] : a0["filePaths"];
  };
  (t["ipcMain"]["handle"]("catcut:open-files", v), t["ipcMain"]["handle"]("fox:open-files", v));
  let D = async (T, U) => {
    I(T);
    let X = t["BrowserWindow"]["fromWebContents"](T["sender"]) ?? void 0,
      a0;
    if (U?.["defaultPath"] && typeof U["defaultPath"] == "string" && U["defaultPath"]["trim"]())
      a0 = p["default"]["resolve"](U["defaultPath"]["trim"]());
    else {
      let a2 =
        process.env.LOCALAPPDATA ||
        (process["platform"] === "win32"
          ? p["default"]["join"](t["app"]["getPath"]("home"), "AppData", "Local")
          : t["app"]["getPath"]("appData"));
      a0 = p["default"]["join"](a2, Ce, "Videos");
    }
    try {
      a0 && !y["default"]["existsSync"](a0) && y["default"]["mkdirSync"](a0, { recursive: true });
    } catch {}
    a0 && process["platform"] === "win32" && (a0 = a0["replace"](/\//g, "\\"));
    let a1 = await t["dialog"]["showOpenDialog"](X, {
      title: U?.["title"] || "Select Folder",
      defaultPath: a0,
      properties: ["openDirectory", "createDirectory"],
    });
    if (!a1["canceled"] && a1["filePaths"][0]) {
      let a3 = p["default"]["resolve"](a1["filePaths"][0]);
      return ((globalThis["__catcutApprovedExportDirs"] ||= new Set())["add"](a3), a1["filePaths"][0]);
    }
    return null;
  };
  (t["ipcMain"]["handle"]("catcut:open-folder", D), t["ipcMain"]["handle"]("fox:open-folder", D));
  let E = (T, U) => {
    (I(T),
      typeof U == "string" &&
        p["default"]["isAbsolute"](U) &&
        (y["default"]["existsSync"](U)
          ? t["shell"]["showItemInFolder"](U)
          : y["default"]["existsSync"](p["default"]["dirname"](U)) &&
            t["shell"]["openPath"](p["default"]["dirname"](U))));
  };
  (t["ipcMain"]["handle"]("catcut:show-in-folder", E), t["ipcMain"]["handle"]("fox:show-in-folder", E));
  let O = async (T, U) => (
    I(T),
    typeof U != "string" || !/^https?:\/\//i["test"](U) ? false : (await t["shell"]["openExternal"](U), true)
  );
  (t["ipcMain"]["handle"]("catcut:open-external", O), t["ipcMain"]["handle"]("fox:open-external", O));
  let P = async (T) => {
    if ((I(T), S?.["webContents"]?.["session"]))
      try {
        (await S["webContents"]["session"]["clearCache"](),
          await S["webContents"]["session"]["clearCodeCaches"]({}),
          await S["webContents"]["session"]["clearStorageData"]({
            storages: ["shadercache", "serviceworkers", "cachestorage"],
          }));
      } catch (U) {
        C("[cache]", "Error clearing session cache:", U);
      }
    return { success: true };
  };
  (t["ipcMain"]["handle"]("catcut:clear-app-cache", P), t["ipcMain"]["handle"]("fox:clear-app-cache", P));
  let R = (T) => {
    I(T);
    let U = t["app"]["getPath"]("userData"),
      X = [
        "Cache",
        "Code Cache",
        "DawnGraphiteCache",
        "DawnWebGPUCache",
        "GPUCache",
        "Session Storage",
        "VideoDecodeStats",
      ],
      a0 = 0;
    for (let a3 of X) {
      let a4 = p["default"]["join"](U, a3);
      if (y["default"]["existsSync"](a4)) {
        let a5 = (a6) => {
          let a7 = 0;
          try {
            let a8 = y["default"]["readdirSync"](a6, { withFileTypes: true });
            for (let a9 of a8) {
              let aa = p["default"]["join"](a6, a9["name"]);
              if (a9["isDirectory"]()) a7 += a5(aa);
              else
                try {
                  a7 += y["default"]["statSync"](aa)["size"];
                } catch {}
            }
          } catch {}
          return a7;
        };
        a0 += a5(a4);
      }
    }
    let a1 = a0 / (1024 * 1024),
      a2 = a1 >= 1024 ? ""["concat"]((a1 / 1024)["toFixed"](2), " GB") : ""["concat"](a1["toFixed"](2), " MB");
    return { bytes: a0, formattedSize: a2 };
  };
  (t["ipcMain"]["handle"]("catcut:get-app-cache-info", R),
    t["ipcMain"]["handle"]("fox:get-app-cache-info", R),
    t["ipcMain"]["handle"]("update:get-version", (T) => (I(T), { currentVersion: ee, factoryVersion: me })),
    t["ipcMain"]["handle"]("update:check", async (T) => (I(T), await W["checkForUpdates"](ee, _))),
    t["ipcMain"]["handle"]("update:start", async (T) => (I(T), await W["performHotUpdate"](S, ee, _))),
    t["ipcMain"]["on"]("update:boot-verified", (T) => {
      let U = T["senderFrame"]?.["url"] || "";
      q(U) && W["markBootVerified"]();
    }),
    t["ipcMain"]["handle"]("update:relaunch", (T) => {
      (I(T), W["relaunchApp"]());
    }));
}
function De(c) {
  if (c) {
    try {
      process["kill"](c, 0);
    } catch {
      return;
    }
    try {
      if (process["platform"] === "win32") {
        try {
          ue["spawn"]("taskkill", ["/PID", String(c), "/T", "/F"], {
            windowsHide: true,
            stdio: "ignore",
            detached: true,
          })["unref"]();
        } catch {}
        try {
          process["kill"](c, "SIGKILL");
        } catch {}
      } else process["kill"](c, "SIGKILL");
    } catch {}
  }
}
function B() {
  if (((H = true), te)) {
    let c = te;
    ((te = null), De(c["pid"]));
    try {
      c["kill"]();
    } catch {}
  }
  for (let d of Array["from"](se["keys"]())) De(d);
  se["clear"]();
  for (let f of Ue["splice"](0))
    try {
      (f["closeAllConnections"]?.(), f["close"]());
    } catch {}
  if (M) {
    try {
      M["end"]();
    } catch {}
    M = null;
  }
}
function ot() {
  (t["app"]["on"]("window-all-closed", () => {
    (B(), t["app"]["quit"]());
  }),
    t["app"]["on"]("before-quit", () => B()),
    t["app"]["on"]("will-quit", () => B()),
    process["on"]("exit", () => B()));
  for (let c of ["SIGINT", "SIGTERM"])
    process["on"](c, () => {
      (B(), t["app"]["exit"](0));
    });
  process["on"]("uncaughtException", (d) => {
    (C("uncaughtException:", d?.["stack"] || d),
      S || (t["dialog"]["showErrorBox"](G, String(d?.["message"] || d)), B(), t["app"]["exit"](1)));
  });
}
async function at() {
  let c = Date["now"]();
  (ot(),
    t["app"]["on"]("second-instance", () => {
      S && (S["isMinimized"]() && S["restore"](), S["show"](), S["focus"]());
    }),
    await t["app"]["whenReady"]());
  let f = Date["now"]() - c;
  ((t["nativeTheme"]["themeSource"] = "dark"),
    Je(),
    it(),
    t["app"]["isPackaged"] && t["Menu"]["setApplicationMenu"](null));
  let g = new Set(["media", "clipboard-sanitized-write", "fullscreen"]);
  (t["session"]["defaultSession"]["setPermissionCheckHandler"]((v, D, E) => (g["has"](D) ? q(E) : false)),
    t["session"]["defaultSession"]["setPermissionRequestHandler"]((v, D, E, O) => {
      if (g["has"](D)) {
        let P = O?.["requestingUrl"] || "";
        E(q(P));
        return;
      }
      E(false);
    }));
  let l =
    "data:text/html;charset=utf-8," +
    encodeURIComponent(
      '<!doctype html><html><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><style>html,body{margin:0;padding:0;width:100%;height:100%;background:#121214;overflow:hidden;}</style></head><body><div style="position:fixed;inset:0;background:#121214;display:flex;align-items:center;justify-content:center;user-select:none;-webkit-app-region:drag;"><svg style="display:block;width:58px;height:58px;color:#e2e8f0;opacity:0.82;" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1271 1161" fill="currentColor"><path d="M 417,610 L 407,610 L 403,624 L 386,641 L 380,656 L 369,668 L 355,675 L 347,691 L 358,702 L 373,711 L 400,720 L 407,719 L 418,695 L 434,673 L 449,658 L 473,641 L 456,624 L 438,615 L 418,610 Z M 232,699 L 212,681 L 199,661 L 192,636 L 192,609 L 201,578 L 220,549 L 251,523 L 287,510 L 274,481 L 266,452 L 263,432 L 263,397 L 267,371 L 276,340 L 290,309 L 311,277 L 298,183 L 297,90 L 302,47 L 308,25 L 315,12 L 332,1 L 347,1 L 370,8 L 400,24 L 432,47 L 482,95 L 506,126 L 527,160 L 568,144 L 630,134 L 665,134 L 706,139 L 763,157 L 797,113 L 842,67 L 895,26 L 928,8 L 950,1 L 970,2 L 984,13 L 992,32 L 997,63 L 998,143 L 993,202 L 979,276 L 993,298 L 1006,326 L 1020,371 L 1026,413 L 1023,460 L 1010,505 L 981,556 L 934,604 L 878,641 L 909,661 L 1117,609 L 1201,592 L 1250,601 L 1261,607 L 1262,613 L 1246,625 L 1184,655 L 864,792 L 1011,857 L 1196,945 L 1261,980 L 1268,985 L 1269,991 L 1259,997 L 1237,1003 L 1198,1006 L 1070,971 L 909,922 L 899,1001 L 918,1030 L 927,1061 L 946,1082 L 953,1105 L 953,1117 L 948,1134 L 928,1152 L 893,1159 L 816,1159 L 794,1157 L 776,1152 L 764,1145 L 752,1131 L 736,1095 L 715,1062 L 573,1063 L 550,1061 L 529,1092 L 522,1118 L 515,1132 L 506,1142 L 490,1152 L 451,1159 L 390,1160 L 351,1156 L 334,1148 L 323,1135 L 319,1125 L 318,1102 L 330,1073 L 287,1075 L 267,1071 L 251,1064 L 233,1052 L 221,1040 L 211,1026 L 200,1001 L 153,986 L 125,972 L 96,953 L 63,924 L 39,895 L 23,869 L 7,829 L 1,796 L 1,757 L 7,726 L 22,693 L 46,664 L 69,647 L 105,633 L 132,634 L 149,641 L 163,653 L 171,668 L 173,684 L 164,707 L 131,736 L 121,754 L 119,786 L 126,814 L 140,840 L 168,871 L 198,892 L 222,903 L 238,906 L 261,873 L 287,850 L 309,836 L 347,819 L 374,811 L 400,807 L 404,798 L 404,788 L 360,780 L 314,762 L 281,739 L 255,708 L 233,699 Z" fill-rule="evenodd"/></svg></div></body></html>',
    );
  Q("boot_when_ready", "ms="["concat"](f, " cpus=")["concat"](K["default"]["cpus"]()["length"]));
  let s = (async () => (
    (_ = await Ke(parseInt(process.env.PORT || "", 10) || ze)),
    J || (await be(_), await le(_), "http://127.0.0.1:"["concat"](_))
  ))();
  ((S = rt()),
    S["once"]("ready-to-show", () => {
      Q("boot_splash_visible", "ms="["concat"](Date["now"]() - c));
    }),
    J || S["loadURL"](l)["catch"](() => {}));
  try {
    let v = await s,
      D = Date["now"]() - c;
    ((N = new URL(v)["origin"]),
      J ||
        t["session"]["defaultSession"]["webRequest"]["onBeforeSendHeaders"](
          { urls: [""["concat"](N, "/*")] },
          (P, R) => {
            R({ requestHeaders: { ...P["requestHeaders"], "x-catcut-session": he } });
          },
        ),
      C(
        "Open UI: "
          ["concat"](v, " [boot whenReady=+")
          ["concat"](f, "ms backendReady=+")
          ["concat"](D, "ms] (Electron ")
          ["concat"](process["versions"]["electron"], ", Chromium ")
          ["concat"](process["versions"]["chrome"], ", Node ")
          ["concat"](process["versions"]["node"], ")"),
      ),
      Q("boot_backend_ready", "ms="["concat"](D, " port=")["concat"](_)));
    try {
      await S["loadURL"](v);
    } catch (P) {
      let R = String(P?.["message"] || "");
      if (R["includes"]("-3") || R["includes"]("ERR_ABORTED"))
        (C("Initial loadURL got ERR_ABORTED (-3), retrying loadURL once..."), await S["loadURL"](v));
      else throw P;
    }
    (Q("boot_ui_loaded", "ms="["concat"](Date["now"]() - c)),
      S["isVisible"]() || (S["isMaximized"]() || S["maximize"](), S["show"]()));
    try {
      S["isDestroyed"]() || S["webContents"]["send"]("catcut:window-maximized-changed", S["isMaximized"]());
    } catch {}
    (qe(),
      setTimeout(() => {
        try {
          t["session"]["defaultSession"]
            ["clearStorageData"]({ storages: ["indexdb", "localstorage", "serviceworkers", "cachestorage"] })
            ["catch"](() => {});
        } catch {}
      }, 4e3)["unref"]?.(),
      t["app"]["isPackaged"] || S["webContents"]["openDevTools"]({ mode: "detach" }));
    let E = 0,
      O = async (T) => {
        if (H || !S || S["isDestroyed"]()) return;
        let U = Date["now"]();
        if (!(U - E < 5e3)) {
          ((E = U), C("System "["concat"](T, " detected, verifying backend health (no UI reload)...")));
          try {
            (!J &&
              _ > 0 &&
              ((await le(_, 1500)
                ["then"](() => true)
                ["catch"](() => false)) ||
                (C("Backend unreachable after wake, restarting backend silently..."), await be(_), await le(_, 8e3))),
              S["webContents"]
                [
                  "executeJavaScript"
                ]("if (document.getElementById('app-splash') && window.__dismissAppSplash) window.__dismissAppSplash();")
                ["catch"](() => {}));
          } catch (X) {
            C("Wake recovery error:", X);
          }
        }
      };
    (t["powerMonitor"]["on"]("resume", () => {
      O("resume");
    }),
      t["powerMonitor"]["on"]("unlock-screen", () => {
        O("unlock-screen");
      }));
  } catch (T) {
    (C("Startup failed:", T?.["stack"] || T),
      t["dialog"]["showErrorBox"](""["concat"](G, " - Launch Error"), String(T?.["message"] || T)),
      B(),
      t["app"]["exit"](1));
  }
}
!process["argv"]["includes"]("--catcut-verify-install") &&
  !Ee &&
  (t["app"]["requestSingleInstanceLock"]() ? at() : t["app"]["exit"](0));
