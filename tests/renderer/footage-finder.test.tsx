// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError, type ApiClient } from "../../src/renderer/src/api/client";
import { FootageFinderWorkspace } from "../../src/renderer/src/features/footage/FootageFinderWorkspace";
import {
  buildStreamCutUrl,
  createFootageStore,
  doesJobMatchCut,
  getDefaultFootageProjectName,
  isSafeLocalImageUrl,
  isSafeStreamCutUrl,
  isSafeZipDownloadUrl,
  releaseVideoElement,
  resolveSafeFootageCoverUrl,
  type FootageStore,
} from "../../src/renderer/src/features/footage/footageStore";
import * as bridge from "../../src/renderer/src/platform/bridge";

class MockEventSource {
  static instances: MockEventSource[] = [];
  url: string;
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
  }

  close() {
    this.closed = true;
  }

  emitOpen() {
    this.onopen?.();
  }

  emitMessage(payload: unknown) {
    this.onmessage?.({ data: JSON.stringify(payload) } as MessageEvent<string>);
  }

  emitError() {
    this.onerror?.();
  }
}

function setControlValue(
  el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
  value: string,
): void {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

function createMockApi(overrides?: Partial<ApiClient>): ApiClient {
  return {
    listProjects: vi.fn(async () => ({ projects: [] })),
    listFootageProjects: vi.fn(async () => ({ success: true as const, projects: [] })),
    getFootageProject: vi.fn(async (id: string) => ({
      success: true as const,
      project: { id, name: "Demo Footage", cuts: [] },
    })),
    createFootageProject: vi.fn(async (name?: string) => ({
      success: true as const,
      project: { id: "fp_new", name: name || "0615", cuts: [] },
    })),
    saveFootageProject: vi.fn(async (id: string, patch: Record<string, unknown>) => ({
      success: true as const,
      project: { id, name: String(patch.name || "Demo Footage"), cuts: (patch.cuts as unknown[]) ?? [] },
    })),
    renameFootageProject: vi.fn(async (id: string, name: string) => ({
      success: true as const,
      project: { id, name, cuts: [] },
    })),
    deleteFootageProject: vi.fn(async () => ({ success: true as const })),
    duplicateFootageProject: vi.fn(async (id: string) => ({
      success: true as const,
      project: { id: `${id}_copy`, name: "Demo Footage (Copy)", cuts: [] },
    })),
    batchDeleteFootageProjects: vi.fn(async (projectIds: string[]) => ({
      success: true as const,
      deletedIds: projectIds,
      failedIds: [],
    })),
    searchFootage: vi.fn(async () => ({ success: true as const, results: [] })),
    getFootageHeatmap: vi.fn(async () => ({ success: true as const, heatmap: [] })),
    getFootageFormats: vi.fn(async () => ({ success: true as const, formats: [] })),
    startFootageCutsBatch: vi.fn(async () => ({ success: true as const, jobs: [] })),
    downloadFootageCut: vi.fn(async () => ({ success: true as const, filePath: "/tmp/fp_1/cuts/cut01.mp4" })),
    downloadAllFootageCuts: vi.fn(async () => ({ success: true as const, jobs: [] })),
    openFootageExportFolder: vi.fn(async () => ({ success: true as const })),
    exportFootageCutsZip: vi.fn(async () => ({
      success: true as const,
      downloadUrl: "/public/Demo_Cuts_1.zip",
      zipName: "Demo_Cuts_1.zip",
      totalFiles: 1,
    })),
    addFootageToEditor: vi.fn(async () => ({
      success: true as const,
      projectId: "cc_1",
      addedAssetsCount: 1,
      placedOnTimeline: true,
    })),
    getFootageProjectCutJobs: vi.fn(async () => ({ success: true as const, jobs: [] })),
    cancelFootageCutJob: vi.fn(async () => ({ success: true as const })),
    ...overrides,
  } as unknown as ApiClient;
}

describe("footageStore security validators and helpers", () => {
  it("strictly validates isSafeLocalImageUrl under /projects/footage_hub/ only", () => {
    expect(isSafeLocalImageUrl("/projects/footage_hub/fp_1/cache/thumbnails/cover.jpg")).toBe(true);
    expect(isSafeLocalImageUrl("/projects/footage_hub/My%20Project/cache/thumbnails/cover.jpg")).toBe(true);

    expect(isSafeLocalImageUrl("/projects/footage_hub/")).toBe(false);
    expect(isSafeLocalImageUrl("/projects/footage_hub//cover.jpg")).toBe(false);
    expect(isSafeLocalImageUrl("/projects/footage_hub/fp_1/")).toBe(false);
    expect(isSafeLocalImageUrl("/projects/p1/cover.jpg")).toBe(false);
    expect(isSafeLocalImageUrl("/promo/banner.png")).toBe(false);
    expect(isSafeLocalImageUrl("https://evil.example/cover.jpg")).toBe(false);
    expect(isSafeLocalImageUrl("//evil.example/projects/footage_hub/fp_1/cover.jpg")).toBe(false);
    expect(isSafeLocalImageUrl("/projects/footage_hub/../secret.jpg")).toBe(false);
    expect(isSafeLocalImageUrl("/projects/footage_hub/fp_1\\cover.jpg")).toBe(false);
    expect(isSafeLocalImageUrl("/projects/footage_hub/%2e%2e/cover.jpg")).toBe(false);
    expect(isSafeLocalImageUrl("/projects/footage_hub/%2fsecret.jpg")).toBe(false);
    expect(isSafeLocalImageUrl("/projects/footage_hub/%5csecret.jpg")).toBe(false);
    expect(isSafeLocalImageUrl("/projects/footage_hub/fp_1/%0acover.jpg")).toBe(false);
    expect(isSafeLocalImageUrl("/projects/footage_hub/fp_1/%00cover.jpg")).toBe(false);
    expect(isSafeLocalImageUrl("/projects/footage_hub/fp_1/%E0%A4%A.jpg")).toBe(false);
    expect(isSafeLocalImageUrl("/projects/footage_hub/fp_1/cover.jpg?t=123")).toBe(false);
    expect(isSafeLocalImageUrl("/projects/footage_hub/fp_1/cover.jpg#hash")).toBe(false);
    expect(isSafeLocalImageUrl("/projects/footage_hub/fp_1/cover\n.jpg")).toBe(false);

    // Backend resolveFootageThumbnail appends strictly numeric ?t=<mtimeMs> (must stay intact for immutable caching).
    expect(resolveSafeFootageCoverUrl("/projects/footage_hub/fp_1/cache/thumbnails/cover.jpg?t=1700000")).toBe(
      "/projects/footage_hub/fp_1/cache/thumbnails/cover.jpg?t=1700000",
    );
    expect(resolveSafeFootageCoverUrl("/projects/footage_hub/fp_1/cache/thumbnails/cover.jpg?x=1")).toBeNull();
    expect(resolveSafeFootageCoverUrl("/projects/footage_hub/fp_1/cache/thumbnails/cover.jpg?t=1&x=2")).toBeNull();

    // Untrimmed, dot/empty segments, double-encoded bypasses, and legitimate ellipsis filenames.
    expect(isSafeLocalImageUrl(" /projects/footage_hub/fp_1/cover.jpg")).toBe(false);
    expect(isSafeLocalImageUrl("/projects/footage_hub/fp_1/cover.jpg ")).toBe(false);
    expect(isSafeLocalImageUrl("/projects/footage_hub/a/./b.jpg")).toBe(false);
    expect(isSafeLocalImageUrl("/projects/footage_hub/%25%32%65%25%32%65/cover.jpg")).toBe(false);
    expect(isSafeLocalImageUrl("/projects/footage_hub/fp_1/Wait...%20What.jpg")).toBe(true);
  });

  it("strictly validates isSafeStreamCutUrl and isSafeZipDownloadUrl", () => {
    expect(isSafeStreamCutUrl("/api/footage/stream-cut?path=%2Ftmp%2Ffp_1%2Fcuts%2Fcut01.mp4")).toBe(true);
    expect(isSafeStreamCutUrl(buildStreamCutUrl("C:\\Footage\\fp_1\\cuts\\cut01.mp4"))).toBe(true);
    expect(isSafeStreamCutUrl(buildStreamCutUrl("C:\\Footage\\fp_1\\cuts\\Wait... What.mp4"))).toBe(true);
    expect(isSafeStreamCutUrl(" /api/footage/stream-cut?path=/tmp/a.mp4")).toBe(false);
    expect(isSafeStreamCutUrl("/api/footage/stream-cut?path=/tmp/a.mp4 ")).toBe(false);
    expect(isSafeStreamCutUrl("/api/footage/stream-cut")).toBe(false);
    expect(isSafeStreamCutUrl("/api/footage/stream-cut?path=/tmp/../etc/a.mp4")).toBe(false);
    expect(isSafeStreamCutUrl("/api/footage/stream-cut?path=%2e%2e/a.mp4")).toBe(false);
    expect(isSafeStreamCutUrl("/api/footage/stream-cut?path=%252e%252e/a.mp4")).toBe(false);
    expect(isSafeStreamCutUrl("/api/footage/stream-cut?path=%25%32%65%25%32%65/a.mp4")).toBe(false);
    expect(isSafeStreamCutUrl("/api/footage/stream-cut?path=%5C%5Chost%5Cshare%5Ca.mp4")).toBe(false);
    expect(isSafeStreamCutUrl("/api/footage/stream-cut?path=//host/share/a.mp4")).toBe(false);
    expect(isSafeStreamCutUrl("/api/footage/stream-cut?path=/tmp/./a.mp4")).toBe(false);
    expect(isSafeStreamCutUrl("/api/footage/stream-cut?path=/tmp//a.mp4")).toBe(false);
    expect(isSafeStreamCutUrl("/api/footage/stream-cut?path=/tmp/a%00.mp4")).toBe(false);
    expect(isSafeStreamCutUrl("/api/footage/stream-cut?path=/tmp/secret.txt")).toBe(false);
    expect(isSafeStreamCutUrl("/api/footage/stream-cut?path=https://evil.example/a.mp4")).toBe(false);
    expect(isSafeStreamCutUrl("/api/footage/stream-cut?path=/tmp/a.mp4&extra=1")).toBe(false);
    expect(isSafeStreamCutUrl("/api/footage/stream-cut?path=/tmp/a.mp4#frag")).toBe(false);
    expect(isSafeStreamCutUrl("https://evil.example/api/footage/stream-cut?path=/tmp/a.mp4")).toBe(false);
    expect(isSafeStreamCutUrl("/api/footage/stream-cut?path=%E0%A4%A.mp4")).toBe(false);

    expect(isSafeZipDownloadUrl("/public/Demo_Cuts_1.zip")).toBe(true);
    expect(isSafeZipDownloadUrl("/public/Wait...%20What.zip")).toBe(true);
    expect(isSafeZipDownloadUrl("/public/Demo_Cuts_1.zip ")).toBe(false);
    expect(isSafeZipDownloadUrl("/public/a/./b.zip")).toBe(false);
    expect(isSafeZipDownloadUrl("/public//Demo.zip")).toBe(false);
    expect(isSafeZipDownloadUrl("/public/%25%32%65%25%32%65.zip")).toBe(false);
    expect(isSafeZipDownloadUrl("/public/..")).toBe(false);
    expect(isSafeZipDownloadUrl("/public/.")).toBe(false);
    expect(isSafeZipDownloadUrl("/public/sub/Demo.zip")).toBe(false);
    expect(isSafeZipDownloadUrl("/public/../Demo.zip")).toBe(false);
    expect(isSafeZipDownloadUrl("/public/Demo.mp4")).toBe(false);
  });

  it("matches jobs by strict cutId first and falls back to videoId, qualityHeight, and close timestamps", () => {
    const cutA = {
      id: "cut_a",
      videoId: "vid123456",
      videoTitle: "Clip A",
      startTime: 0,
      endTime: 10,
      duration: 10,
      qualityHeight: 1080,
      cutIndex: 1,
    };
    const cutB = { ...cutA, id: "cut_b", cutIndex: 2 };
    const cut720 = { ...cutA, id: "cut_c", qualityHeight: 720, cutIndex: 3 };

    expect(
      doesJobMatchCut(
        { id: "j1", cutId: "cut_a", videoId: "vid123456", startTime: 0, endTime: 10, status: "queued", progress: 0 },
        cutB,
      ),
    ).toBe(false);
    expect(
      doesJobMatchCut(
        { id: "j1", cutId: "cut_a", videoId: "vid123456", startTime: 0, endTime: 10, status: "queued", progress: 0 },
        cutA,
      ),
    ).toBe(true);
    expect(
      doesJobMatchCut(
        { id: "j2", videoId: "vid123456", qualityHeight: 1080, startTime: 0, endTime: 10, status: "queued", progress: 0 },
        cutA,
      ),
    ).toBe(true);
    expect(
      doesJobMatchCut(
        { id: "j2", videoId: "vid123456", qualityHeight: 1080, startTime: 0, endTime: 10, status: "queued", progress: 0 },
        cut720,
      ),
    ).toBe(false);
    expect(
      doesJobMatchCut(
        { id: "j3", videoId: "vid123456", startTime: 0.5, endTime: 10, status: "queued", progress: 0 },
        cutA,
      ),
    ).toBe(false);
  });

  it("computes MMDD default project names without collisions or localStorage", () => {
    const fixedDate = new Date(2026, 5, 15, 12, 0, 0); // June 15 -> 0615
    expect(getDefaultFootageProjectName([], fixedDate)).toBe("0615");
    expect(getDefaultFootageProjectName([{ id: "1", name: "0615" }], fixedDate)).toBe("0615 (1)");
    expect(
      getDefaultFootageProjectName(
        [
          { id: "1", name: "0615" },
          { id: "2", name: "0615 (1)" },
        ],
        fixedDate,
      ),
    ).toBe("0615 (2)");
    expect(localStorage.length).toBe(0);
  });

  it("releases video element cleanly on clip change or unmount", () => {
    const pause = vi.fn();
    const removeAttribute = vi.fn();
    const load = vi.fn();
    releaseVideoElement({ pause, removeAttribute, load } as unknown as HTMLVideoElement);
    expect(pause).toHaveBeenCalledTimes(1);
    expect(removeAttribute).toHaveBeenCalledWith("src");
    expect(load).toHaveBeenCalledTimes(1);
  });
});

describe("FootageFinderWorkspace", () => {
  let root: Root | null = null;
  let container: HTMLDivElement;
  let store: FootageStore;
  const originalEventSource = globalThis.EventSource;

  beforeEach(() => {
    MockEventSource.instances = [];
    globalThis.EventSource = MockEventSource as unknown as typeof EventSource;
    document.body.innerHTML = '<div id="root"></div>';
    container = document.getElementById("root") as HTMLDivElement;
    store = createFootageStore();
    localStorage.clear();
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
      root = null;
    }
    globalThis.EventSource = originalEventSource;
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("calls ONLY GET /api/footage/projects on mount (zero EventSource, zero detail/cut/heatmap/format calls)", async () => {
    const api = createMockApi({
      listFootageProjects: vi.fn(async () => ({
        success: true as const,
        projects: [
          {
            id: "fp_1",
            name: "Alpha Shoot",
            clipCount: 2,
            thumbnail: "/projects/footage_hub/fp_1/cache/thumbnails/cover.jpg?t=1700000",
          },
          {
            id: "fp_2",
            name: "Bad Cover",
            clipCount: 0,
            thumbnail: "https://evil.example/track.jpg",
          },
        ],
      })),
    });

    root = createRoot(container);
    await act(async () => {
      root!.render(<FootageFinderWorkspace api={api} locale="en" store={store} />);
    });

    expect(api.listFootageProjects).toHaveBeenCalledTimes(1);
    expect(api.getFootageProject).not.toHaveBeenCalled();
    expect(api.getFootageProjectCutJobs).not.toHaveBeenCalled();
    expect(api.getFootageHeatmap).not.toHaveBeenCalled();
    expect(api.getFootageFormats).not.toHaveBeenCalled();
    expect(MockEventSource.instances).toHaveLength(0);

    // Valid footage_hub cover preserves ?t=<mtimeMs> for immutable cache busting; external cover blocked.
    const imgs = container.querySelectorAll("img");
    expect(imgs).toHaveLength(1);
    expect(imgs[0]!.getAttribute("src")).toBe("/projects/footage_hub/fp_1/cache/thumbnails/cover.jpg?t=1700000");
    expect(localStorage.length).toBe(0);
  });

  it("supports project CRUD with MMDD default, sync ref lock, and graceful 503 banner", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 15, 12, 0, 0));

    let resolveCreate!: (val: { success: true; project: { id: string; name: string; cuts: [] } }) => void;
    const createFootageProject = vi.fn(
      () =>
        new Promise<{ success: true; project: { id: string; name: string; cuts: [] } }>((resolve) => {
          resolveCreate = resolve;
        }),
    );

    const api = createMockApi({
      listFootageProjects: vi.fn(async () => ({
        success: true as const,
        projects: [{ id: "fp_1", name: "Existing", clipCount: 1 }],
      })),
      createFootageProject,
      renameFootageProject: vi.fn(async () => {
        throw new ApiClientError(503, "Legacy disabled", { code: "SERVICE_UNAVAILABLE" });
      }),
    });

    root = createRoot(container);
    await act(async () => {
      root!.render(<FootageFinderWorkspace api={api} locale="en" store={store} />);
    });

    // Open create modal -> MMDD default populated -> double-submit guarded by sync ref lock.
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-create-btn"]')!.click();
    });
    const nameInput = container.querySelector<HTMLInputElement>('[data-testid="footage-create-name-input"]')!;
    expect(nameInput.value).toBe("0615");

    const form = nameInput.closest("form")!;
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(createFootageProject).toHaveBeenCalledTimes(1);
    expect(createFootageProject).toHaveBeenCalledWith("0615");

    await act(async () => {
      resolveCreate({ success: true, project: { id: "fp_2", name: "0615", cuts: [] } });
    });
    expect(container.querySelector('[data-testid="footage-project-title-fp_2"]')?.textContent).toBe("0615");

    // Duplicate + Delete + Batch delete
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-duplicate-btn-fp_2"]')!.click();
    });
    expect(api.duplicateFootageProject).toHaveBeenCalledWith("fp_2");
    expect(container.querySelector('[data-testid="footage-project-card-fp_2_copy"]')).not.toBeNull();

    // Rename hits 503 -> displays clear localized banner without crashing
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-rename-btn-fp_1"]')!.click();
    });
    await act(async () => {
      const renameInput = container.querySelector<HTMLInputElement>('[data-testid="footage-rename-name-input"]')!;
      setControlValue(renameInput, "Renamed One");
      renameInput.closest("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(container.querySelector('[data-testid="footage-error-banner"]')?.textContent).toContain("503");
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-rename-modal-close"]')!.click();
    });

    // Single delete
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-delete-btn-fp_2_copy"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-delete-confirm"]')!.click();
    });
    expect(api.deleteFootageProject).toHaveBeenCalledWith("fp_2_copy");
    expect(container.querySelector('[data-testid="footage-project-card-fp_2_copy"]')).toBeNull();

    // Batch delete
    await act(async () => {
      container.querySelector<HTMLInputElement>('[data-testid="footage-project-select-fp_1"]')!.click();
      container.querySelector<HTMLInputElement>('[data-testid="footage-project-select-fp_2"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-batch-delete-btn"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-batch-delete-confirm"]')!.click();
    });
    expect(api.batchDeleteFootageProjects).toHaveBeenCalledWith(["fp_1", "fp_2"]);
    expect(container.querySelector('[data-testid="footage-empty"]')).not.toBeNull();
  });

  it("renders safe https thumbnails with no-referrer, zero iframes, disabled C placeholders, lazy EventSource lifecycle, and video cleanup", async () => {
    const openSpy = vi.spyOn(bridge, "openSafeExternal").mockResolvedValue(true);
    const api = createMockApi({
      listFootageProjects: vi.fn(async () => ({
        success: true as const,
        projects: [{ id: "fp_1", name: "Editor Test", clipCount: 0 }],
      })),
      searchFootage: vi.fn(async () => ({
        success: true as const,
        results: [
          {
            id: "vid_dQw4w9WgXcQ",
            videoId: "dQw4w9WgXcQ",
            title: "Safe Video",
            channelTitle: "Channel A",
            duration: "2:00",
            thumbnail: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
          },
          {
            id: "vid_unsafe12345",
            videoId: "unsafe12345",
            title: "Unsafe Thumb Video",
            channelTitle: "Channel B",
            duration: "1:00",
            thumbnail: "http://insecure.example/thumb.jpg",
          },
        ],
      })),
      getFootageFormats: vi.fn(async () => ({
        success: true as const,
        formats: [{ height: 1080, width: 1920, label: "1080p HD" }],
      })),
      getFootageHeatmap: vi.fn(async () => ({
        success: true as const,
        heatmap: [
          { start_time: 0, end_time: 10, value: 0.4 },
          { start_time: 10, end_time: 20, value: 0.95 },
        ],
      })),
      startFootageCutsBatch: vi.fn(async () => ({
        success: true as const,
        jobs: [
          {
            id: "job_1",
            cutId: "cut_1",
            videoId: "dQw4w9WgXcQ",
            projectId: "fp_1",
            startTime: 0,
            endTime: 10,
            status: "queued",
            progress: 0,
          },
        ],
      })),
    });

    root = createRoot(container);
    await act(async () => {
      root!.render(<FootageFinderWorkspace api={api} locale="en" store={store} />);
    });

    // Enter editor view
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-open-btn-fp_1"]')!.click();
    });
    expect(api.getFootageProject).toHaveBeenCalledWith("fp_1", expect.any(AbortSignal));
    expect(MockEventSource.instances).toHaveLength(0);

    // Visibly disabled C placeholders
    expect(container.querySelector<HTMLButtonElement>('[data-testid="footage-ai-suggest-btn"]')?.disabled).toBe(true);
    expect(container.querySelector<HTMLButtonElement>('[data-testid="footage-ai-script-btn"]')?.disabled).toBe(true);
    expect(container.querySelector<HTMLButtonElement>('[data-testid="footage-batch-cut-btn"]')?.disabled).toBe(true);

    // Search -> safe https thumbnail with no-referrer, insecure thumbnail omitted, ZERO iframes
    await act(async () => {
      setControlValue(
        container.querySelector<HTMLTextAreaElement>('[data-testid="footage-keywords-input"]')!,
        "drone shots",
      );
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-search-btn"]')!.click();
    });

    expect(container.querySelectorAll("iframe")).toHaveLength(0);
    const resultImgs = container.querySelectorAll<HTMLImageElement>(".footage-result-thumb img");
    expect(resultImgs).toHaveLength(1);
    expect(resultImgs[0]!.getAttribute("src")).toBe("https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
    expect(resultImgs[0]!.getAttribute("referrerpolicy")).toBe("no-referrer");

    // External link uses openSafeExternal
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-open-external-dQw4w9WgXcQ"]')!.click();
    });
    expect(openSpy).toHaveBeenCalledWith("https://www.youtube.com/watch?v=dQw4w9WgXcQ");

    // Select video -> loads formats & heatmap -> add cut
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-select-video-dQw4w9WgXcQ"]')!.click();
    });
    expect(api.getFootageFormats).toHaveBeenCalledWith("dQw4w9WgXcQ", expect.any(AbortSignal));
    expect(api.getFootageHeatmap).toHaveBeenCalledWith("dQw4w9WgXcQ", false, expect.any(AbortSignal));
    expect(container.querySelectorAll('[role="listitem"]')).toHaveLength(2);

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-add-cut-btn"]')!.click();
    });
    const cutId = store.getState().cuts[0]!.id;

    // Still zero EventSource before user explicitly starts a cut!
    expect(MockEventSource.instances).toHaveLength(0);

    await act(async () => {
      container.querySelector<HTMLButtonElement>(`[data-testid="footage-cut-start-${cutId}"]`)!.click();
    });
    expect(MockEventSource.instances).toHaveLength(1);
    const es = MockEventSource.instances[0]!;
    expect(es.url).toBe("/api/footage/cuts/events");

    // Progress update -> completion closes EventSource and unlocks preview
    await act(async () => {
      es.emitOpen();
      es.emitMessage({
        type: "update",
        job: {
          id: "job_1",
          cutId,
          videoId: "dQw4w9WgXcQ",
          projectId: "fp_1",
          startTime: 0,
          endTime: 10,
          status: "completed",
          progress: 100,
          filePath: "/tmp/fp_1/cuts/cut01.mp4",
        },
      });
    });
    expect(es.closed).toBe(true);

    // Preview video element renders with preload="none" and cleans up on clear
    await act(async () => {
      container.querySelector<HTMLButtonElement>(`[data-testid="footage-cut-preview-${cutId}"]`)!.click();
    });
    const video = container.querySelector<HTMLVideoElement>('[data-testid="footage-preview-video"]')!;
    expect(video.getAttribute("preload")).toBe("none");
    const pauseSpy = vi.spyOn(video, "pause").mockImplementation(() => {});
    const loadSpy = vi.spyOn(video, "load").mockImplementation(() => {});
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-preview-close-btn"]')!.click();
    });
    expect(pauseSpy).toHaveBeenCalled();
    expect(loadSpy).toHaveBeenCalled();

    // Error immediately closes EventSource (no reconnect loop)
    await act(async () => {
      container.querySelector<HTMLButtonElement>(`[data-testid="footage-cut-start-${cutId}"]`)!.click();
    });
    expect(MockEventSource.instances).toHaveLength(2);
    const es2 = MockEventSource.instances[1]!;
    await act(async () => {
      es2.emitError();
    });
    expect(es2.closed).toBe(true);
    expect(store.getState().sseStatus).toBe("error");
  });

  it("resets activeProjectId on unmount so remounting calls ONLY GET /api/footage/projects", async () => {
    const api = createMockApi({
      listFootageProjects: vi.fn(async () => ({
        success: true as const,
        projects: [{ id: "fp_1", name: "Remount Test", clipCount: 0 }],
      })),
    });

    root = createRoot(container);
    await act(async () => {
      root!.render(<FootageFinderWorkspace api={api} locale="en" store={store} />);
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-open-btn-fp_1"]')!.click();
    });
    expect(api.getFootageProject).toHaveBeenCalledTimes(1);
    expect(api.getFootageProjectCutJobs).toHaveBeenCalledTimes(1);

    // Unmount (simulate switching Dashboard tabs) and remount with the same store.
    await act(async () => {
      root!.unmount();
    });
    expect(store.getState().activeProjectId).toBeNull();

    root = createRoot(container);
    await act(async () => {
      root!.render(<FootageFinderWorkspace api={api} locale="en" store={store} />);
    });
    expect(api.listFootageProjects).toHaveBeenCalledTimes(2);
    expect(api.getFootageProject).toHaveBeenCalledTimes(1);
    expect(api.getFootageProjectCutJobs).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="footage-project-list"]')).not.toBeNull();
  });

  it("keeps Cancel clickable during download-cut, marks cancelled jobs, closes cached SSE, and cleans up video on cut removal/unmount", async () => {
    let resolveDownload!: (val: { success: false }) => void;
    const api = createMockApi({
      listFootageProjects: vi.fn(async () => ({
        success: true as const,
        projects: [{ id: "fp_1", name: "Jobs Test", clipCount: 1 }],
      })),
      getFootageProject: vi.fn(async (id: string) => ({
        success: true as const,
        project: {
          id,
          name: "Jobs Test",
          cuts: [
            {
              id: "cut_1",
              videoId: "dQw4w9WgXcQ",
              videoTitle: "Cut 1",
              startTime: 0,
              endTime: 10,
              duration: 10,
              qualityHeight: 1080,
              cutIndex: 1,
              filePath: "/tmp/fp_1/cuts/cut01.mp4",
            },
          ],
        },
      })),
      downloadFootageCut: vi.fn(
        () =>
          new Promise<{ success: false }>((resolve) => {
            resolveDownload = resolve;
          }),
      ),
    });

    root = createRoot(container);
    await act(async () => {
      root!.render(<FootageFinderWorkspace api={api} locale="en" store={store} />);
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-open-btn-fp_1"]')!.click();
    });

    // Preview video uses imperative src (no JSX src attribute) and clears when previewed cut is removed.
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-cut-preview-cut_1"]')!.click();
    });
    const video = container.querySelector<HTMLVideoElement>('[data-testid="footage-preview-video"]')!;
    const pauseSpy = vi.spyOn(video, "pause").mockImplementation(() => {});
    const loadSpy = vi.spyOn(video, "load").mockImplementation(() => {});
    const removeAttrSpy = vi.spyOn(video, "removeAttribute");

    // Start single-cut download: Download button disabled, Cancel button enabled while job active.
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-cut-download-cut_1"]')!.click();
    });
    expect(container.querySelector<HTMLButtonElement>('[data-testid="footage-cut-download-cut_1"]')?.disabled).toBe(true);
    const es = MockEventSource.instances[0]!;
    await act(async () => {
      es.emitMessage({
        type: "update",
        job: {
          id: "job_dl",
          cutId: "cut_1",
          videoId: "dQw4w9WgXcQ",
          projectId: "fp_1",
          startTime: 0,
          endTime: 10,
          status: "downloading",
          progress: 25,
        },
      });
    });
    const cancelBtn = container.querySelector<HTMLButtonElement>('[data-testid="footage-cut-cancel-cut_1"]')!;
    expect(cancelBtn.disabled).toBe(false);

    // Clicking Cancel marks job cancelled while download-cut is still pending.
    await act(async () => {
      cancelBtn.click();
    });
    expect(api.cancelFootageCutJob).toHaveBeenCalledWith("job_dl");
    expect(store.getState().jobs.find((j) => j.id === "job_dl")?.status).toBe("cancelled");

    // Resolving download-cut with { success: false } (no error string) surfaces fallback error and closes SSE.
    await act(async () => {
      resolveDownload({ success: false });
    });
    expect(container.querySelector('[data-testid="footage-editor-error"]')?.textContent).toContain(
      "Failed to download scene cut",
    );
    expect(es.closed).toBe(true);

    // Removing the previewed cut clears preview and releases <video>.
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-cut-remove-cut_1"]')!.click();
    });
    expect(container.querySelector('[data-testid="footage-preview-video"]')).toBeNull();
    expect(pauseSpy).toHaveBeenCalled();
    expect(removeAttrSpy).toHaveBeenCalledWith("src");
    expect(loadSpy).toHaveBeenCalled();
  });

  it("closes EventSource immediately on cached-completed initial SSE frame and releases playing video on unmount", async () => {
    const api = createMockApi({
      listFootageProjects: vi.fn(async () => ({
        success: true as const,
        projects: [{ id: "fp_1", name: "Unmount Video", clipCount: 1 }],
      })),
      getFootageProject: vi.fn(async (id: string) => ({
        success: true as const,
        project: {
          id,
          name: "Unmount Video",
          cuts: [
            {
              id: "cut_1",
              videoId: "dQw4w9WgXcQ",
              videoTitle: "Cut 1",
              startTime: 0,
              endTime: 10,
              duration: 10,
              qualityHeight: 1080,
              cutIndex: 1,
              filePath: "/tmp/fp_1/cuts/cut01.mp4",
            },
          ],
        },
      })),
    });

    root = createRoot(container);
    await act(async () => {
      root!.render(<FootageFinderWorkspace api={api} locale="en" store={store} />);
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-open-btn-fp_1"]')!.click();
    });

    // Trigger SSE via startFootageCutsBatch returning a queued job, then emit a cached-completed "initial" frame.
    vi.mocked(api.startFootageCutsBatch).mockResolvedValueOnce({
      success: true,
      jobs: [
        {
          id: "job_init",
          cutId: "cut_1",
          videoId: "dQw4w9WgXcQ",
          projectId: "fp_1",
          startTime: 0,
          endTime: 10,
          status: "queued",
          progress: 0,
        },
      ],
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-cut-start-cut_1"]')!.click();
    });
    expect(MockEventSource.instances).toHaveLength(1);
    const es = MockEventSource.instances[0]!;
    await act(async () => {
      es.emitMessage({
        type: "initial",
        jobs: [
          {
            id: "job_init",
            cutId: "cut_1",
            videoId: "dQw4w9WgXcQ",
            projectId: "fp_1",
            startTime: 0,
            endTime: 10,
            status: "completed",
            progress: 100,
            filePath: "/tmp/fp_1/cuts/cut01.mp4",
          },
        ],
      });
    });
    expect(es.closed).toBe(true);
    expect(store.getState().sseStatus).toBe("idle");

    // Empty / already-completed batch response must not open EventSource.
    vi.mocked(api.startFootageCutsBatch).mockResolvedValueOnce({
      success: true,
      jobs: [
        {
          id: "job_done",
          cutId: "cut_1",
          videoId: "dQw4w9WgXcQ",
          projectId: "fp_1",
          startTime: 0,
          endTime: 10,
          status: "completed",
          progress: 100,
          filePath: "/tmp/fp_1/cuts/cut01.mp4",
        },
      ],
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-cut-start-cut_1"]')!.click();
    });
    expect(MockEventSource.instances).toHaveLength(1);

    // Start preview, spy on video methods, then unmount and assert unconditional release.
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-cut-preview-cut_1"]')!.click();
    });
    const video = container.querySelector<HTMLVideoElement>('[data-testid="footage-preview-video"]')!;
    const pauseSpy = vi.spyOn(video, "pause").mockImplementation(() => {});
    const loadSpy = vi.spyOn(video, "load").mockImplementation(() => {});
    const removeAttrSpy = vi.spyOn(video, "removeAttribute");

    await act(async () => {
      root!.unmount();
    });
    root = null;
    expect(pauseSpy).toHaveBeenCalled();
    expect(removeAttrSpy).toHaveBeenCalledWith("src");
    expect(loadSpy).toHaveBeenCalled();
  });

  it("handles monotonic cutIndex, export ZIP valid+blocked URLs, save clearing zipReady, Add-to-Editor stale target reset, and project list error/refresh states", async () => {
    const api = createMockApi({
      listFootageProjects: vi.fn(async () => {
        throw new Error("network down");
      }),
      batchDeleteFootageProjects: vi.fn(async () => ({
        success: true as const,
        deletedIds: ["fp_1"],
        failedIds: ["fp_2"],
      })),
      listProjects: vi
        .fn()
        .mockResolvedValueOnce({ projects: [{ id: "cc_old", name: "Old Editor" }] })
        .mockResolvedValueOnce({ projects: [{ id: "cc_new", name: "New Editor" }] }),
      searchFootage: vi.fn(async () => ({
        success: true as const,
        results: [
          {
            id: "vid_dQw4w9WgXcQ",
            videoId: "dQw4w9WgXcQ",
            title: "Numeric Duration Clip",
            duration: 125,
          },
        ],
      })),
    });

    // Load error hides empty-state box; clicking Refresh clears banner and loads projects.
    root = createRoot(container);
    await act(async () => {
      root!.render(<FootageFinderWorkspace api={api} locale="en" store={store} />);
    });
    expect(container.querySelector('[data-testid="footage-error-banner"]')?.textContent).toContain("network down");
    expect(container.querySelector('[data-testid="footage-empty"]')).toBeNull();
    expect(container.querySelector('[data-testid="footage-no-results"]')).toBeNull();

    vi.mocked(api.listFootageProjects).mockResolvedValueOnce({
      success: true,
      projects: [
        { id: "fp_1", name: "One", clipCount: 0 },
        { id: "fp_2", name: "Two", clipCount: 0 },
      ],
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-refresh-btn"]')!.click();
    });
    expect(container.querySelector('[data-testid="footage-error-banner"]')).toBeNull();

    // Stale mutation bannerError is cleared on Refresh.
    vi.mocked(api.duplicateFootageProject).mockRejectedValueOnce(new Error("dup failed"));
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-duplicate-btn-fp_1"]')!.click();
    });
    expect(container.querySelector('[data-testid="footage-error-banner"]')?.textContent).toContain("dup failed");
    vi.mocked(api.listFootageProjects).mockResolvedValueOnce({
      success: true,
      projects: [
        { id: "fp_1", name: "One", clipCount: 0 },
        { id: "fp_2", name: "Two", clipCount: 0 },
      ],
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-refresh-btn"]')!.click();
    });
    expect(container.querySelector('[data-testid="footage-error-banner"]')).toBeNull();

    // Partial batch delete removes fp_1 and keeps modal open for fp_2.
    await act(async () => {
      container.querySelector<HTMLInputElement>('[data-testid="footage-project-select-fp_1"]')!.click();
      container.querySelector<HTMLInputElement>('[data-testid="footage-project-select-fp_2"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-batch-delete-btn"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-batch-delete-confirm"]')!.click();
    });
    expect(container.querySelector('[data-testid="footage-project-card-fp_1"]')).toBeNull();
    expect(container.querySelector('[data-testid="footage-project-card-fp_2"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="footage-modal-error"]')?.textContent).toContain(
      "Deleted 1, failed 1.",
    );
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-batch-delete-modal-close"]')!.click();
    });

    // Open editor view: language select disabled, numeric duration formatted as 2:05.
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-open-btn-fp_2"]')!.click();
    });
    expect(container.querySelector<HTMLSelectElement>('[data-testid="footage-filter-language"]')?.disabled).toBe(true);

    await act(async () => {
      setControlValue(
        container.querySelector<HTMLTextAreaElement>('[data-testid="footage-keywords-input"]')!,
        "drone",
      );
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-search-btn"]')!.click();
    });
    expect(container.querySelector('[data-testid="footage-result-card-dQw4w9WgXcQ"]')?.textContent).toContain("2:05");

    // Add 2 cuts, delete first, add third -> cutIndex stays monotonic (3).
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-select-video-dQw4w9WgXcQ"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-add-cut-btn"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-add-cut-btn"]')!.click();
    });
    const firstCutId = store.getState().cuts[0]!.id;
    await act(async () => {
      container.querySelector<HTMLButtonElement>(`[data-testid="footage-cut-remove-${firstCutId}"]`)!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-add-cut-btn"]')!.click();
    });
    expect(store.getState().cuts[store.getState().cuts.length - 1]!.cutIndex).toBe(3);

    // Export ZIP valid renders link; saving cuts clears stale zipReady link.
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-export-zip-btn"]')!.click();
    });
    expect(container.querySelector('[data-testid="footage-zip-download-link"]')?.getAttribute("href")).toBe(
      "/public/Demo_Cuts_1.zip",
    );
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-save-cuts-btn"]')!.click();
    });
    expect(container.querySelector('[data-testid="footage-zip-download-link"]')).toBeNull();

    // Blocked ZIP URL uses zipBlocked error copy (not externalBlocked).
    vi.mocked(api.exportFootageCutsZip).mockResolvedValueOnce({
      success: true,
      downloadUrl: "/public/../evil.zip",
      zipName: "evil.zip",
      totalFiles: 1,
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-export-zip-btn"]')!.click();
    });
    expect(container.querySelector('[data-testid="footage-editor-error"]')?.textContent).toContain("ZIP");

    // Add-to-Editor resets editorMode to "new" and replaces stale targetProjectId when list changes.
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-add-to-editor-btn"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-editor-mode-existing"]')!.click();
    });
    expect(container.querySelector('[data-testid="footage-target-project-cc_old"]')?.className).toContain(
      "footage-picker-option-active",
    );
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-add-editor-modal-close"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-add-to-editor-btn"]')!.click();
    });
    expect(
      container.querySelector('[data-testid="footage-editor-mode-new"]')?.getAttribute("aria-selected"),
    ).toBe("true");
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="footage-editor-mode-existing"]')!.click();
    });
    expect(container.querySelector('[data-testid="footage-target-project-cc_new"]')?.className).toContain(
      "footage-picker-option-active",
    );
  });

  it("supports sorting footage projects and toggling grid/list view", async () => {
    const api = createMockApi({
      listFootageProjects: vi.fn(async () => ({
        success: true as const,
        projects: [
          { id: "fp_b", name: "Beta", clipCount: 2, updatedAt: "2026-01-01T00:00:00Z" },
          { id: "fp_a", name: "Alpha", clipCount: 5, updatedAt: "2026-01-02T00:00:00Z" },
        ],
      })),
    });

    root = createRoot(container);
    await act(async () => {
      root!.render(<FootageFinderWorkspace api={api} locale="en" store={store} />);
    });

    const sortSelect = container.querySelector<HTMLSelectElement>('[data-testid="footage-sort-select"]');
    expect(sortSelect).not.toBeNull();
    await act(async () => {
      setControlValue(sortSelect!, "nameDesc");
    });

    const cards = Array.from(container.querySelectorAll('[data-testid^="footage-project-card-"]'));
    expect(cards.map((el) => el.getAttribute("data-testid"))).toEqual([
      "footage-project-card-fp_b",
      "footage-project-card-fp_a",
    ]);

    const listBtn = container.querySelector<HTMLButtonElement>('[data-testid="footage-view-list-btn"]');
    expect(listBtn).not.toBeNull();
    await act(async () => {
      listBtn!.click();
    });
    expect(container.querySelector('[data-testid="footage-projects-grid"]')?.className).toContain(
      "footage-project-list-view",
    );
  });
});
