export const UNTRUSTED_IPC_ERROR = "IPC rejected: untrusted source frame.";

export interface IpcSenderEventLike {
  sender?: unknown;
  senderFrame?: { url?: string } | null;
}

export function isTrustedOrigin(url: string | null | undefined, trustedOrigin: string | null): boolean {
  if (!trustedOrigin || !url) return false;
  try {
    return new URL(url).origin === trustedOrigin;
  } catch {
    return false;
  }
}

export function assertTrustedIpcSender(
  event: IpcSenderEventLike,
  trustedOrigin: string | null,
): void {
  const senderUrl = event.senderFrame?.url || "";
  if (!isTrustedOrigin(senderUrl, trustedOrigin)) {
    throw new Error(UNTRUSTED_IPC_ERROR);
  }
}
