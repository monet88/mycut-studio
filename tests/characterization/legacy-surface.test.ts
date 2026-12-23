import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error TS7016: untyped .mjs script
import { extractLegacySurface as extractLegacySurfaceUntyped } from "../../scripts/extract-legacy-surface.mjs";

interface LegacySurface {
  routes: {
    summary: {
      totalRegistrations: number;
      apiRegistrations: number;
      staticGetRegistrations: number;
      uniqueApiPaths: number;
    };
  };
  ipcPreload: {
    summary: {
      mainChannelsTotal: number;
      mainHandleTotal: number;
      mainOnTotal: number;
      mainWebContentsSendTotal: number;
      preloadOnlyChannelsTotal: number;
      allChannelsTotal: number;
      preloadGlobalsCount: number;
      preloadMembersCount: number;
    };
  };
}

const extractLegacySurface = extractLegacySurfaceUntyped as (rootDir?: string) => LegacySurface;

const ROOT = path.resolve(__dirname, "../..");

describe("Legacy surface characterization (routes, IPC, preload)", () => {
  it("extracts exact 177 route registrations (165 /api + 12 static GET, 155 unique /api paths) matching committed snapshot", () => {
    const surface = extractLegacySurface(ROOT);
    const snapshot = JSON.parse(
      readFileSync(path.join(ROOT, "tests", "snapshots", "legacy-routes.snapshot.json"), "utf8"),
    );

    expect(surface.routes.summary.totalRegistrations).toBe(177);
    expect(surface.routes.summary.apiRegistrations).toBe(165);
    expect(surface.routes.summary.staticGetRegistrations).toBe(12);
    expect(surface.routes.summary.uniqueApiPaths).toBe(155);
    expect(surface.routes).toEqual(snapshot);
  });

  it("extracts exact 29 main IPC channels + 1 preload-only channel (30 total) and 4 preload globals / 21 members matching committed snapshot", () => {
    const surface = extractLegacySurface(ROOT);
    const snapshot = JSON.parse(
      readFileSync(path.join(ROOT, "tests", "snapshots", "legacy-ipc-preload.snapshot.json"), "utf8"),
    );

    expect(surface.ipcPreload.summary.mainChannelsTotal).toBe(29);
    expect(surface.ipcPreload.summary.mainHandleTotal).toBe(26);
    expect(surface.ipcPreload.summary.mainOnTotal).toBe(1);
    expect(surface.ipcPreload.summary.mainWebContentsSendTotal).toBe(2);
    expect(surface.ipcPreload.summary.preloadOnlyChannelsTotal).toBe(1);
    expect(surface.ipcPreload.summary.allChannelsTotal).toBe(30);
    expect(surface.ipcPreload.summary.preloadGlobalsCount).toBe(4);
    expect(surface.ipcPreload.summary.preloadMembersCount).toBe(21);
    expect(surface.ipcPreload).toEqual(snapshot);
  });
});
