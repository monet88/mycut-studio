import { isTrustedOrigin } from "../ipc/origin-guard";

export const ALLOWED_PERMISSIONS = new Set([
  "media",
  "clipboard-sanitized-write",
  "fullscreen",
]);

export interface PermissionSessionLike {
  setPermissionCheckHandler(
    handler: ((webContents: unknown, permission: string, requestingOrigin: string) => boolean) | null,
  ): void;
  setPermissionRequestHandler(
    handler:
      | ((
          webContents: unknown,
          permission: string,
          callback: (permissionGranted: boolean) => void,
          details: { requestingUrl?: string },
        ) => void)
      | null,
  ): void;
}

export interface WebRequestSessionLike {
  webRequest: {
    onBeforeSendHeaders(
      filter: { urls: string[] },
      listener:
        | ((
            details: { requestHeaders: Record<string, string> },
            callback: (response: { requestHeaders?: Record<string, string> }) => void,
          ) => void)
        | null,
    ): void;
  };
}

export interface NavigationWebContentsLike {
  setWindowOpenHandler(
    handler: (details: { url: string }) =>
      | { action: "deny" }
      | { action: "allow"; overrideBrowserWindowOptions?: Record<string, unknown> },
  ): void;
  on(
    event: "will-navigate",
    listener: (event: { preventDefault(): void }, url: string) => void,
  ): unknown;
}

export interface AttachNavigationGuardsOptions {
  getTrustedOrigin: () => string | null;
  openExternal: (url: string) => Promise<void> | void;
  iconPath?: string;
}

const HTTP_URL_RE = /^https?:\/\//i;

function invokeOpenExternal(
  openExternal: (url: string) => Promise<void> | void,
  url: string,
): void {
  try {
    Promise.resolve(openExternal(url)).catch(() => {});
  } catch {
    // Ignore external browser launch errors during navigation interception.
  }
}

export function installSessionSecurity(
  defaultSession: PermissionSessionLike,
  getTrustedOrigin: () => string | null,
): void {
  defaultSession.setPermissionCheckHandler((_webContents, permission, requestingOrigin) =>
    ALLOWED_PERMISSIONS.has(permission)
      ? isTrustedOrigin(requestingOrigin, getTrustedOrigin())
      : false,
  );
  defaultSession.setPermissionRequestHandler((_webContents, permission, callback, details) => {
    if (ALLOWED_PERMISSIONS.has(permission)) {
      callback(isTrustedOrigin(details?.requestingUrl || "", getTrustedOrigin()));
      return;
    }
    callback(false);
  });
}

export function installSessionTokenHeader(
  defaultSession: WebRequestSessionLike,
  trustedOrigin: string,
  sessionToken: string,
): void {
  defaultSession.webRequest.onBeforeSendHeaders(
    { urls: [`${trustedOrigin}/*`] },
    (details, callback) => {
      callback({
        requestHeaders: {
          ...details.requestHeaders,
          "x-catcut-session": sessionToken,
        },
      });
    },
  );
}

export function attachNavigationGuards(
  webContents: NavigationWebContentsLike,
  options: AttachNavigationGuardsOptions,
): void {
  webContents.setWindowOpenHandler(({ url }) => {
    if (isTrustedOrigin(url, options.getTrustedOrigin())) {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          autoHideMenuBar: true,
          icon: options.iconPath,
        },
      };
    }
    if (HTTP_URL_RE.test(url)) {
      invokeOpenExternal(options.openExternal, url);
    }
    return { action: "deny" };
  });

  webContents.on("will-navigate", (event, url) => {
    if (url.startsWith("data:") || isTrustedOrigin(url, options.getTrustedOrigin())) {
      return;
    }
    event.preventDefault();
    if (HTTP_URL_RE.test(url)) {
      invokeOpenExternal(options.openExternal, url);
    }
  });
}
