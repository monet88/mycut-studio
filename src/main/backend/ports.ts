import net from "node:net";
import { BACKEND_PORT_RANGE, DEFAULT_BACKEND_PORT } from "../paths";

export function isLoopbackPortAvailable(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.listen(port, "127.0.0.1", () => {
      server.close(() => resolve(true));
    });
  });
}

export async function findAvailablePort(
  startPort = DEFAULT_BACKEND_PORT,
  range = BACKEND_PORT_RANGE,
  log?: (...args: unknown[]) => void,
): Promise<number> {
  for (let offset = 0; offset < range; offset += 1) {
    const candidate = startPort + offset;
    if (await isLoopbackPortAvailable(candidate)) {
      return candidate;
    }
    log?.(`Port ${candidate} is busy, trying next port...`);
  }
  throw new Error(
    `Could not find an available port in range ${startPort}-${startPort + range - 1}.`,
  );
}
