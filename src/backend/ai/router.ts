import express, { type Router } from "express";

const AI_STUDIO_DISABLED_BODY = {
  ok: false,
  code: "AI_STUDIO_DISABLED",
  error: "AI Studio is disabled in this build.",
} as const;

const AI_STUDIO_STUB_PATHS = [
  "/api/ai-clipping",
  "/api/ai-recap-script",
  "/api/ai-recap-translate",
  "/api/ai-recap-preview-audio",
  "/api/ai-recap-digest",
  "/api/ai-recap-rescan",
] as const;

export function createAiStubRouter(): Router {
  const router = express.Router();
  for (const routePath of AI_STUDIO_STUB_PATHS) {
    router.post(routePath, (_req, res) => {
      res.status(501).json(AI_STUDIO_DISABLED_BODY);
    });
  }
  return router;
}
