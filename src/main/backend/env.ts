import crypto from "node:crypto";
import path from "node:path";

export type ServerMode = "utility" | "inprocess";

export interface BuildBackendEnvOptions {
  port: number;
  userDataDir: string;
  resourcesDir: string;
  appPath: string;
  activeDistDir: string;
  activeVersion: string;
  sessionToken: string;
  baseEnv?: NodeJS.ProcessEnv;
  cwd?: string;
  delimiter?: string;
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function resolveServerMode(
  isPackaged: boolean,
  env: NodeJS.ProcessEnv = process.env,
): ServerMode {
  return !isPackaged &&
    (env.CATCUT_SERVER_MODE === "inprocess" || env.FOX_SERVER_MODE === "inprocess")
    ? "inprocess"
    : "utility";
}

export function buildBackendEnv(options: BuildBackendEnvOptions): NodeJS.ProcessEnv {
  const baseEnv = options.baseEnv ?? process.env;
  const cwd = options.cwd ?? options.appPath;
  const delimiter = options.delimiter ?? path.delimiter;

  const nodePath = [
    path.join(options.appPath, "node_modules"),
    path.join(options.resourcesDir, "app.asar", "node_modules"),
    path.join(options.resourcesDir, "node_modules"),
    path.join(cwd, "node_modules"),
    baseEnv.NODE_PATH || "",
  ]
    .filter(Boolean)
    .join(delimiter);

  return {
    ...baseEnv,
    APP_DATA_DIR: options.userDataDir,
    ELECTRON_USER_DATA: options.userDataDir,
    RESOURCES_DIR: options.resourcesDir,
    PORT: String(options.port),
    NODE_ENV: "production",
    CATCUT_EMBEDDED: "1",
    CATCUT_ACTIVE_DIST: options.activeDistDir,
    CATCUT_ACTIVE_VERSION: options.activeVersion,
    CATCUT_APP_ROOT: options.resourcesDir,
    CATCUT_SESSION_TOKEN: options.sessionToken,
    NODE_PATH: nodePath,
  };
}
