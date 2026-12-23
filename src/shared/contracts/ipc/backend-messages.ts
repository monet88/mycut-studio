export const APPROVE_EXPORT_DIR_MESSAGE_TYPE = "catcut:approve-export-dir" as const;
export const SAFE_STORAGE_REQUEST_MESSAGE_TYPE = "catcut:safe-storage-request" as const;
export const SAFE_STORAGE_RESPONSE_MESSAGE_TYPE = "catcut:safe-storage-response" as const;

export type SafeStorageOp = "isEncryptionAvailable" | "encryptString" | "decryptString";

export interface ApproveExportDirMessage {
  type: typeof APPROVE_EXPORT_DIR_MESSAGE_TYPE;
  dir: string;
}

export interface SafeStorageRequestMessage {
  type: typeof SAFE_STORAGE_REQUEST_MESSAGE_TYPE;
  id: string;
  op: SafeStorageOp;
  payload?: string;
}

export interface SafeStorageResponseMessage {
  type: typeof SAFE_STORAGE_RESPONSE_MESSAGE_TYPE;
  id: string;
  ok: boolean;
  result?: boolean | string;
  error?: string;
}

export function isApproveExportDirMessage(value: unknown): value is ApproveExportDirMessage {
  if (!value || typeof value !== "object") return false;
  const candidate = value as { type?: unknown; dir?: unknown };
  return (
    candidate.type === APPROVE_EXPORT_DIR_MESSAGE_TYPE &&
    typeof candidate.dir === "string" &&
    candidate.dir.trim().length > 0
  );
}

export function isSafeStorageRequestMessage(value: unknown): value is SafeStorageRequestMessage {
  if (!value || typeof value !== "object") return false;
  const candidate = value as { type?: unknown; id?: unknown; op?: unknown; payload?: unknown };
  if (
    candidate.type !== SAFE_STORAGE_REQUEST_MESSAGE_TYPE ||
    typeof candidate.id !== "string" ||
    !candidate.id
  ) {
    return false;
  }
  if (candidate.op === "isEncryptionAvailable") {
    return candidate.payload === undefined;
  }
  return (
    (candidate.op === "encryptString" || candidate.op === "decryptString") &&
    typeof candidate.payload === "string"
  );
}

export function isSafeStorageResponseMessage(value: unknown): value is SafeStorageResponseMessage {
  if (!value || typeof value !== "object") return false;
  const candidate = value as {
    type?: unknown;
    id?: unknown;
    ok?: unknown;
    result?: unknown;
    error?: unknown;
  };
  return (
    candidate.type === SAFE_STORAGE_RESPONSE_MESSAGE_TYPE &&
    typeof candidate.id === "string" &&
    Boolean(candidate.id) &&
    typeof candidate.ok === "boolean" &&
    (candidate.result === undefined ||
      typeof candidate.result === "boolean" ||
      typeof candidate.result === "string") &&
    (candidate.error === undefined || typeof candidate.error === "string")
  );
}
