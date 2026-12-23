import childProcess from "node:child_process";

export interface KillProcessTreeOptions {
  platform?: NodeJS.Platform;
  spawn?: typeof childProcess.spawn;
  kill?: typeof process.kill;
}

export function killProcessTree(
  pid: number | undefined | null,
  options: KillProcessTreeOptions = {},
): void {
  if (!pid) return;
  const platform = options.platform ?? process.platform;
  const spawn = options.spawn ?? childProcess.spawn;
  const kill = options.kill ?? process.kill;

  try {
    kill(pid, 0);
  } catch {
    return;
  }

  try {
    if (platform === "win32") {
      try {
        spawn("taskkill", ["/PID", String(pid), "/T", "/F"], {
          windowsHide: true,
          stdio: "ignore",
          detached: true,
        }).unref();
      } catch {
        // Ignore taskkill invocation failures and still try direct SIGKILL.
      }
      try {
        kill(pid, "SIGKILL");
      } catch {
        // Process may already have exited via taskkill.
      }
    } else {
      kill(pid, "SIGKILL");
    }
  } catch {
    // Ignore kill race errors during shutdown.
  }
}
