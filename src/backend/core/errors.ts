export class HttpError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
  }
}

export interface JsonErrorResponseLike {
  status(code: number): { json(body: unknown): unknown };
}

export function errorMessage(err: unknown, fallback = "Internal Server Error"): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "string" && err) return err;
  return fallback;
}

export function sendError(res: JsonErrorResponseLike, status: number, error: string): unknown {
  return res.status(status).json({ error });
}

export function sendOkError(res: JsonErrorResponseLike, status: number, error: string): unknown {
  return res.status(status).json({ ok: false, error });
}
