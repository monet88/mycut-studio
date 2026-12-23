"use strict";

if (!globalThis.__catcutNetworkGuardInstalled) {
  globalThis.__catcutNetworkGuardInstalled = true;

  const { EventEmitter } = require("node:events");
  const fs = require("node:fs");
  const http = require("node:http");
  const https = require("node:https");

  const logPath = process.env.CATCUT_NETWORK_GUARD_LOG;

  function isLoopbackHost(hostname) {
    if (!hostname) return true;
    const normalized = String(hostname).trim().toLowerCase().replace(/^\[|\]$/g, "");
    return (
      normalized === "127.0.0.1" ||
      normalized === "localhost" ||
      normalized === "::1" ||
      normalized === "::ffff:127.0.0.1"
    );
  }

  function recordAttempt(kind, method, url, hostname) {
    if (!logPath) return;
    const entry = {
      timestamp: new Date().toISOString(),
      kind,
      method: method || "GET",
      url: String(url || ""),
      hostname: String(hostname || ""),
    };
    try {
      fs.appendFileSync(logPath, `${JSON.stringify(entry)}\n`, "utf8");
    } catch {
      // Ignore logging errors during shutdown
    }
  }

  function extractRequestTarget(protocol, input, options) {
    let urlObj = null;
    let opts = {};
    if (typeof input === "string") {
      try {
        urlObj = new URL(input);
      } catch {
        // Ignore unparseable string
      }
      if (options && typeof options === "object" && typeof options !== "function") {
        opts = options;
      }
    } else if (input instanceof URL) {
      urlObj = input;
      if (options && typeof options === "object" && typeof options !== "function") {
        opts = options;
      }
    } else if (input && typeof input === "object") {
      opts = input;
    }

    if (opts.socketPath) {
      return { loopback: true, hostname: "localhost", method: opts.method || "GET", url: opts.socketPath };
    }

    const rawHost = opts.hostname || (opts.host ? String(opts.host).split(":")[0] : "") || urlObj?.hostname || "localhost";
    const method = (opts.method || "GET").toUpperCase();
    const url = urlObj
      ? urlObj.href
      : `${protocol}//${opts.host || rawHost}${opts.port ? `:${opts.port}` : ""}${opts.path || "/"}`;

    return { loopback: isLoopbackHost(rawHost), hostname: rawHost, method, url };
  }

  function createBlockedClientRequest(err) {
    const req = new EventEmitter();
    req.end = () => req;
    req.write = () => true;
    req.abort = () => {};
    req.destroy = () => req;
    req.setTimeout = () => req;
    req.setNoDelay = () => req;
    req.setSocketKeepAlive = () => req;
    req.flushHeaders = () => {};
    process.nextTick(() => {
      req.emit("error", err);
    });
    return req;
  }

  function wrapNodeHttp(mod, protocol) {
    const origRequest = mod.request.bind(mod);
    const origGet = mod.get.bind(mod);

    mod.request = function guardedRequest(input, options, cb) {
      const target = extractRequestTarget(protocol, input, options);
      if (!target.loopback) {
        recordAttempt(`${protocol.replace(":", "")}.request`, target.method, target.url, target.hostname);
        return createBlockedClientRequest(
          new Error(`Blocked outbound ${protocol} request to non-loopback host: ${target.url}`),
        );
      }
      return origRequest(input, options, cb);
    };

    mod.get = function guardedGet(input, options, cb) {
      const target = extractRequestTarget(protocol, input, options);
      if (!target.loopback) {
        recordAttempt(`${protocol.replace(":", "")}.get`, target.method, target.url, target.hostname);
        return createBlockedClientRequest(
          new Error(`Blocked outbound ${protocol} GET to non-loopback host: ${target.url}`),
        );
      }
      return origGet(input, options, cb);
    };
  }

  wrapNodeHttp(http, "http:");
  wrapNodeHttp(https, "https:");

  if (typeof globalThis.fetch === "function") {
    const origFetch = globalThis.fetch.bind(globalThis);
    globalThis.fetch = function guardedFetch(input, init) {
      let urlStr = "";
      let hostname = "";
      let method = (init && init.method) || "GET";
      try {
        if (typeof input === "string") {
          urlStr = input;
        } else if (input instanceof URL) {
          urlStr = input.href;
        } else if (input && typeof input === "object" && "url" in input) {
          urlStr = String(input.url);
          if (!init?.method && input.method) method = input.method;
        }
        const parsed = new URL(urlStr, "http://127.0.0.1");
        hostname = parsed.hostname;
      } catch {
        hostname = "";
      }

      if (!isLoopbackHost(hostname)) {
        recordAttempt("fetch", String(method).toUpperCase(), urlStr, hostname);
        return Promise.reject(new Error(`Blocked outbound fetch to non-loopback host: ${urlStr}`));
      }
      return origFetch(input, init);
    };
  }
}
