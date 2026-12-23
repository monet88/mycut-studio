import express, { type Router } from "express";

export interface FilmstripStatsSnapshot {
  totalRequests: number;
  completedRequests: number;
  ffmpegSpawns: number;
  ffmpegAborts: number;
  queuedDropped: number;
}

export interface FilmstripTelemetryStore {
  snapshot(): FilmstripStatsSnapshot;
  getActiveCount(): number;
  reset(): FilmstripStatsSnapshot;
  recordRequest(): void;
  recordCompleted(): void;
  recordSpawn(): void;
  recordFinish(): void;
  recordAbort(): void;
  recordQueuedDropped(): void;
}

export function createFilmstripTelemetryStore(): FilmstripTelemetryStore {
  const stats: FilmstripStatsSnapshot = {
    totalRequests: 0,
    completedRequests: 0,
    ffmpegSpawns: 0,
    ffmpegAborts: 0,
    queuedDropped: 0,
  };
  let activeCount = 0;

  return {
    snapshot: () => ({ ...stats }),
    getActiveCount: () => activeCount,
    reset(): FilmstripStatsSnapshot {
      stats.totalRequests = 0;
      stats.completedRequests = 0;
      stats.ffmpegSpawns = 0;
      stats.ffmpegAborts = 0;
      stats.queuedDropped = 0;
      return { ...stats };
    },
    recordRequest() {
      stats.totalRequests += 1;
    },
    recordCompleted() {
      stats.completedRequests += 1;
    },
    recordSpawn() {
      stats.ffmpegSpawns += 1;
      activeCount += 1;
    },
    recordFinish() {
      if (activeCount > 0) activeCount -= 1;
    },
    recordAbort() {
      stats.ffmpegAborts += 1;
    },
    recordQueuedDropped() {
      stats.queuedDropped += 1;
    },
  };
}

export interface TelemetryRouterDeps {
  filmstripTelemetry?: FilmstripTelemetryStore;
}

export function createTelemetryRouter(deps: TelemetryRouterDeps = {}): Router {
  const router = express.Router();
  const telemetry = deps.filmstripTelemetry ?? createFilmstripTelemetryStore();

  router.get("/api/telemetry/filmstrip-stats", (_req, res) => {
    res.json({
      success: true,
      stats: telemetry.snapshot(),
      activeServerFFmpegCount: telemetry.getActiveCount(),
    });
  });

  router.post("/api/telemetry/filmstrip-stats/reset", (_req, res) => {
    res.json({ success: true, stats: telemetry.reset() });
  });

  return router;
}
