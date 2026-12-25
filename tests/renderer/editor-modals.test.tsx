// @vitest-environment jsdom
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClientError, createApiClient, type ApiClient } from "../../src/renderer/src/api/client";
import {
  AutoCaptionsPanel,
  CropModal,
  ExportModalShell,
  ExportStillFrameModal,
  ReplaceMediaModal,
  ReverseModal,
  applyCropAspectRatio,
  clampCropRect,
  clampProgress,
  clampVideoBitrateKbps,
  detectSubtitleFormat,
  isSafeLocalFilePath,
  isSafePreviewSrc,
  normalizeCropRotation,
  parseSubtitles,
  resetCropState,
  serializeSrt,
  serializeTxt,
  validateExportFilename,
} from "../../src/renderer/src/features/editor-modals";
import type { CatCutBridge } from "../../src/shared/contracts/ipc/bridge";

describe("cropMath pure helpers", () => {
  it("clamps crop rect bounds within [0, 1] and enforces minimum size", () => {
    expect(clampCropRect({ x: -0.2, y: 0.98, width: 0.01, height: 0.5 })).toEqual({
      x: 0,
      y: 0.5,
      width: 0.05,
      height: 0.5,
    });

    expect(
      clampCropRect({
        x: Number.NaN,
        y: Number.POSITIVE_INFINITY,
        width: 2,
        height: -1,
      }),
    ).toEqual({
      x: 0,
      y: 0,
      width: 1,
      height: 0.05,
    });

    const roundedEdge = clampCropRect({
      x: 0.50005,
      y: 0.50005,
      width: 0.49995,
      height: 0.49995,
    });
    expect(roundedEdge.x + roundedEdge.width).toBeLessThanOrEqual(1);
    expect(roundedEdge.y + roundedEdge.height).toBeLessThanOrEqual(1);
  });

  it("locks aspect ratios relative to media aspect while staying inside [0, 1]", () => {
    const squareOnWide = applyCropAspectRatio(
      { x: 0, y: 0, width: 1, height: 1 },
      "1:1",
      16 / 9,
    );
    expect(squareOnWide.x).toBeGreaterThanOrEqual(0);
    expect(squareOnWide.y).toBeGreaterThanOrEqual(0);
    expect(squareOnWide.x + squareOnWide.width).toBeLessThanOrEqual(1);
    expect(squareOnWide.y + squareOnWide.height).toBeLessThanOrEqual(1);
    expect((squareOnWide.width * (16 / 9)) / squareOnWide.height).toBeCloseTo(1, 2);

    const verticalOnWide = applyCropAspectRatio(
      { x: 0.1, y: 0.1, width: 0.8, height: 0.8 },
      "9:16",
      16 / 9,
    );
    expect((verticalOnWide.width * (16 / 9)) / verticalOnWide.height).toBeCloseTo(9 / 16, 2);
    expect(verticalOnWide.x + verticalOnWide.width).toBeLessThanOrEqual(1);
    expect(verticalOnWide.y + verticalOnWide.height).toBeLessThanOrEqual(1);

    const portraitOnSquare = applyCropAspectRatio(
      { x: 0.1, y: 0.1, width: 0.8, height: 0.8 },
      "4:5",
      1,
    );
    expect(portraitOnSquare.width / portraitOnSquare.height).toBeCloseTo(4 / 5, 2);

    const free = applyCropAspectRatio({ x: 0.2, y: 0.1, width: 0.5, height: 0.4 }, "free", 16 / 9);
    expect(free).toEqual({ x: 0.2, y: 0.1, width: 0.5, height: 0.4 });
  });

  it("normalizes rotation angles and resets crop state", () => {
    expect(normalizeCropRotation(0)).toBe(0);
    expect(normalizeCropRotation(180)).toBe(180);
    expect(normalizeCropRotation(-180)).toBe(-180);
    expect(normalizeCropRotation(270)).toBe(-90);
    expect(normalizeCropRotation(-270)).toBe(90);
    expect(normalizeCropRotation(360)).toBe(0);
    expect(normalizeCropRotation(Number.NaN)).toBe(0);

    expect(resetCropState()).toEqual({
      rect: { x: 0, y: 0, width: 1, height: 1 },
      rotation: 0,
      aspect: "free",
    });
  });
});

describe("subtitleParser pure helpers", () => {
  it("parses SRT with UTF-8 BOM, Vietnamese diacritics, multiline cues, and skips malformed blocks", () => {
    const raw =
      "\uFEFF1\r\n" +
      "00:00:01,250 --> 00:00:03,500\r\n" +
      "Xin chào đại ca!\r\n" +
      "Hôm nay trời đẹp quá.\r\n\r\n" +
      "2\r\n" +
      "not-a-timestamp\r\n" +
      "Skip me\r\n\r\n" +
      "3\r\n" +
      "00:00:05,000 --> 00:00:04,000\r\n" +
      "Reversed range\r\n\r\n" +
      "4\r\n" +
      "00:00:04,100 --> 00:00:06,755\r\n" +
      "Tiếng Việt có dấu: ă â đ ê ô ơ ư.\r\n";

    const cues = parseSubtitles(raw);
    expect(cues).toEqual([
      {
        index: 1,
        startMs: 1250,
        endMs: 3500,
        text: "Xin chào đại ca!\nHôm nay trời đẹp quá.",
      },
      {
        index: 2,
        startMs: 4100,
        endMs: 6755,
        text: "Tiếng Việt có dấu: ă â đ ê ô ơ ư.",
      },
    ]);

    const srt = serializeSrt(cues);
    expect(srt).toContain("00:00:01,250 --> 00:00:03,500");
    expect(srt).toContain("Tiếng Việt có dấu: ă â đ ê ô ơ ư.");
    expect(parseSubtitles(srt, "srt")).toEqual(cues);

    expect(serializeTxt(cues)).toBe(
      "Xin chào đại ca!\nHôm nay trời đẹp quá.\nTiếng Việt có dấu: ă â đ ê ô ơ ư.",
    );
  });

  it("parses LRC timestamps including metadata skipping and multi-timestamp lines", () => {
    const raw =
      "\uFEFF[ti:Bài hát Việt]\n" +
      "[ar:Nghệ sĩ]\n" +
      "[00:01.50]Câu mở đầu\n" +
      "[00:04.20][00:10.00]Điệp khúc ngân vang\n" +
      "[bad:tag]ignored\n" +
      "[00:07.00]\n";

    expect(parseSubtitles(raw, "lrc")).toEqual([
      { index: 1, startMs: 1500, endMs: 4200, text: "Câu mở đầu" },
      { index: 2, startMs: 4200, endMs: 7000, text: "Điệp khúc ngân vang" },
      { index: 3, startMs: 10000, endMs: 13000, text: "Điệp khúc ngân vang" },
    ]);
  });

  it("parses ASS dialogue events, strips override tags, handles commas and Vietnamese text", () => {
    const raw =
      "\uFEFF[Script Info]\n" +
      "Title: Demo\n" +
      "[Events]\n" +
      "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n" +
      "Dialogue: 0,0:00:01.25,0:00:03.75,Default,,0,0,0,,{\\an8}Xin chào, thế giới!\\NLine hai\n" +
      "Dialogue: 0,invalid,0:00:05.00,Default,,0,0,0,,Broken\n" +
      "Dialogue: 0,0:00:05.00,0:00:04.00,Default,,0,0,0,,Reversed\n" +
      "Dialogue: 0,0:00:04.00,0:00:06.12,Default,,0,0,0,,Phụ đề Tiếng Việt\\hổn định\n";

    expect(parseSubtitles(raw)).toEqual([
      { index: 1, startMs: 1250, endMs: 3750, text: "Xin chào, thế giới!\nLine hai" },
      { index: 2, startMs: 4000, endMs: 6120, text: "Phụ đề Tiếng Việt ổn định" },
    ]);
  });

  it("splits SRT on whitespace blank lines, detects LRC with --> text, and handles long newline runs", () => {
    const srtWhitespaceGap =
      "1\n00:00:01,000 --> 00:00:02,000\nCue one\n \n" +
      "2\n00:00:02,500 --> 00:00:03,500\nCue two\n\t\n" +
      "3\n00:00:04,000 --> 00:00:05,000\nCue three\n";
    expect(parseSubtitles(srtWhitespaceGap, "srt")).toHaveLength(3);

    const lrcWithArrow = "[00:01.00]A --> B\n[00:03.00]C\n";
    expect(detectSubtitleFormat(lrcWithArrow)).toBe("lrc");
    expect(parseSubtitles(lrcWithArrow)).toEqual([
      { index: 1, startMs: 1000, endMs: 3000, text: "A --> B" },
      { index: 2, startMs: 3000, endMs: 6000, text: "C" },
    ]);

    const manyNewlines = `${"\n".repeat(10000)}[00:01.00]After blank lines`;
    expect(detectSubtitleFormat(manyNewlines)).toBe("lrc");
    expect(parseSubtitles(manyNewlines)).toEqual([
      { index: 1, startMs: 1000, endMs: 4000, text: "After blank lines" },
    ]);
  });
});

describe("editor-modals validation helpers", () => {
  it("clamps progress safely to finite [0, 100] integers", () => {
    expect(clampProgress(Number.NaN)).toBe(0);
    expect(clampProgress(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampProgress(-25)).toBe(0);
    expect(clampProgress(42.6)).toBe(43);
    expect(clampProgress(180)).toBe(100);
  });

  it("clamps video bitrate to [500, 150000] kbps", () => {
    expect(clampVideoBitrateKbps("100")).toBe(500);
    expect(clampVideoBitrateKbps("999999")).toBe(150000);
    expect(clampVideoBitrateKbps("abc")).toBe(8000);
    expect(clampVideoBitrateKbps("12000")).toBe(12000);
  });

  it("validates export filenames against empty, path separators, invalid chars, and Windows reserved names", () => {
    expect(validateExportFilename("")).toBe("empty");
    expect(validateExportFilename("   ")).toBe("empty");
    expect(validateExportFilename("dir/frame")).toBe("invalidChars");
    expect(validateExportFilename("dir\\frame")).toBe("invalidChars");
    expect(validateExportFilename("bad:name")).toBe("invalidChars");
    expect(validateExportFilename("..")).toBe("invalidChars");
    expect(validateExportFilename("frame.")).toBe("invalidChars");
    expect(validateExportFilename("CON")).toBe("reserved");
    expect(validateExportFilename("nul.png")).toBe("reserved");
    expect(validateExportFilename("Com1.jpg")).toBe("reserved");
    expect(validateExportFilename("LPT9")).toBe("reserved");
    expect(validateExportFilename("COM\u00b9.mp4")).toBe("reserved");
    expect(validateExportFilename("LPT\u00b3")).toBe("reserved");
    expect(validateExportFilename("CON .mp4")).toBe("reserved");
    expect(validateExportFilename("nul .png")).toBe("reserved");
    expect(validateExportFilename("clip ")).toBe("invalidChars");
    expect(validateExportFilename("foo..bar")).toBe("invalidChars");
    expect(validateExportFilename("my_frame-01")).toBeNull();
    expect(validateExportFilename("Cảnh đẹp 01")).toBeNull();
  });

  it("validates local file paths and preview image sources strictly", () => {
    expect(isSafeLocalFilePath("C:\\Videos\\clip.mp4")).toBe(true);
    expect(isSafeLocalFilePath("C:/FakeUser/clip.mp4")).toBe(true);
    expect(isSafeLocalFilePath("/fake/demo/clip.mp4")).toBe(true);
    expect(isSafeLocalFilePath("file:///C:/a.mp4")).toBe(false);
    expect(isSafeLocalFilePath("https://example.com/a.mp4")).toBe(false);
    expect(isSafeLocalFilePath("blob:http://localhost/1")).toBe(false);
    expect(isSafeLocalFilePath("C:\\a.mp4:ads")).toBe(false);
    expect(isSafeLocalFilePath("C:\\a\nb.mp4")).toBe(false);

    expect(isSafePreviewSrc("/projects/cc_1/thumb.png")).toBe(true);
    expect(isSafePreviewSrc("/projects/../api/secret")).toBe(false);
    expect(isSafePreviewSrc("/projects/%2e%2e/secret")).toBe(false);
    expect(isSafePreviewSrc("data:image/png;base64,iVBORw0KGgo=")).toBe(true);
    expect(isSafePreviewSrc("https://example.com/thumb.png")).toBe(true);
    expect(isSafePreviewSrc("blob:javascript:alert(1)")).toBe(false);
    expect(isSafePreviewSrc("blob:https://evil.example/uuid")).toBe(false);
    expect(isSafePreviewSrc(`blob:${window.location.origin}/uuid`)).toBe(true);
    expect(isSafePreviewSrc("https://example.com/thumb.png\n")).toBe(false);
  });
});

let root: Root | null = null;
let container: HTMLDivElement | null = null;

function mount(node: React.ReactNode): HTMLDivElement {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(<StrictMode>{node}</StrictMode>);
  });
  return container;
}

function setInputValue(input: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto =
    input instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  act(() => {
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

function blurElement(el: HTMLElement): void {
  act(() => {
    el.dispatchEvent(new FocusEvent("blur", { bubbles: true }));
    el.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  });
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

afterEach(() => {
  if (root) {
    act(() => {
      root?.unmount();
    });
    root = null;
  }
  if (container) {
    container.remove();
    container = null;
  }
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("CropModal", () => {
  it("supports raw numeric editing clamped on blur/apply, aspect presets, and reset", () => {
    const onApply = vi.fn();
    const onCancel = vi.fn();
    const el = mount(
      <CropModal
        locale="en"
        mediaAspect={16 / 9}
        onApply={onApply}
        onCancel={onCancel}
      />,
    );

    const xInput = el.querySelector<HTMLInputElement>('[data-testid="crop-input-x"]')!;
    const widthInput = el.querySelector<HTMLInputElement>('[data-testid="crop-input-width"]')!;
    const rotInput = el.querySelector<HTMLInputElement>('[data-testid="crop-input-rotation"]')!;

    // Raw intermediate edit should stay visible until blur or apply.
    setInputValue(xInput, "");
    expect(xInput.value).toBe("");
    setInputValue(xInput, "0.95");
    setInputValue(widthInput, "2.5");
    blurElement(widthInput);
    expect(widthInput.value).toBe("1");

    setInputValue(rotInput, "270");
    blurElement(rotInput);
    expect(rotInput.value).toBe("-90");

    // Select 1:1 preset
    act(() => {
      el.querySelector<HTMLButtonElement>('[data-testid="crop-preset-1:1"]')!.click();
    });

    // Apply clamped state
    act(() => {
      el.querySelector<HTMLButtonElement>('[data-testid="crop-apply"]')!.click();
    });
    expect(onApply).toHaveBeenCalledTimes(1);
    const applied = onApply.mock.calls[0]![0];
    expect(applied.aspect).toBe("1:1");
    expect(applied.rotation).toBe(-90);
    expect(applied.rect.x).toBeGreaterThanOrEqual(0);
    expect(applied.rect.x + applied.rect.width).toBeLessThanOrEqual(1);
    expect((applied.rect.width * (16 / 9)) / applied.rect.height).toBeCloseTo(1, 2);

    // Reset restores defaults
    act(() => {
      el.querySelector<HTMLButtonElement>('[data-testid="crop-reset"]')!.click();
    });
    expect(xInput.value).toBe("0");
    expect(widthInput.value).toBe("1");
    expect(rotInput.value).toBe("0");

    act(() => {
      el.querySelector<HTMLButtonElement>('[data-testid="crop-cancel"]')!.click();
    });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("resets active aspect preset to free when width or height is edited manually", () => {
    const onApply = vi.fn();
    const el = mount(
      <CropModal locale="en" mediaAspect={16 / 9} onApply={onApply} onCancel={vi.fn()} />,
    );
    const preset1x1 = el.querySelector<HTMLButtonElement>('[data-testid="crop-preset-1:1"]')!;
    const presetFree = el.querySelector<HTMLButtonElement>('[data-testid="crop-preset-free"]')!;
    act(() => {
      preset1x1.click();
    });
    expect(preset1x1.getAttribute("aria-pressed")).toBe("true");

    const widthInput = el.querySelector<HTMLInputElement>('[data-testid="crop-input-width"]')!;
    setInputValue(widthInput, "0.4");
    expect(presetFree.getAttribute("aria-pressed")).toBe("true");
    expect(preset1x1.getAttribute("aria-pressed")).toBe("false");

    act(() => {
      preset1x1.click();
    });
    expect(preset1x1.getAttribute("aria-pressed")).toBe("true");

    const heightInput = el.querySelector<HTMLInputElement>('[data-testid="crop-input-height"]')!;
    setInputValue(heightInput, "0.5");
    expect(presetFree.getAttribute("aria-pressed")).toBe("true");

    act(() => {
      el.querySelector<HTMLButtonElement>('[data-testid="crop-apply"]')!.click();
    });
    expect(onApply.mock.calls[0]![0].aspect).toBe("free");
  });
});

describe("ReplaceMediaModal", () => {
  it("validates direct links, rejects javascript: URLs, checks local files, and guards close while busy", async () => {
    const replaceDeferred = createDeferred<void>();
    const onReplaceWithFile = vi.fn().mockReturnValue(replaceDeferred.promise);
    const onReplaceWithLink = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    const checkFileExists = vi.fn().mockResolvedValue({ exists: true, path: "C:/FakeUser/clip.mp4" });

    const el = mount(
      <ReplaceMediaModal
        locale="en"
        api={{ checkFileExists } as unknown as ApiClient}
        onReplaceWithFile={onReplaceWithFile}
        onReplaceWithLink={onReplaceWithLink}
        onClose={onClose}
      />,
    );

    // Switch to direct link tab and reject javascript:
    act(() => {
      el.querySelector<HTMLButtonElement>('[data-testid="replace-tab-link"]')!.click();
    });
    const linkInput = el.querySelector<HTMLInputElement>('[data-testid="replace-link-input"]')!;
    setInputValue(linkInput, "javascript:alert(1)");
    await act(async () => {
      el.querySelector<HTMLButtonElement>('[data-testid="replace-submit"]')!.click();
    });
    expect(onReplaceWithLink).not.toHaveBeenCalled();
    expect(el.querySelector('[data-testid="replace-error"]')?.textContent).toBeTruthy();

    setInputValue(linkInput, "https://example.com/video.mp4");
    await act(async () => {
      el.querySelector<HTMLButtonElement>('[data-testid="replace-submit"]')!.click();
    });
    expect(onReplaceWithLink).toHaveBeenCalledWith("https://example.com/video.mp4");

    // Switch back to file tab (busy guard check)
    act(() => {
      el.querySelector<HTMLButtonElement>('[data-testid="replace-tab-file"]')!.click();
    });
    const fileInput = el.querySelector<HTMLInputElement>('[data-testid="replace-file-input"]')!;
    setInputValue(fileInput, "C:/FakeUser/clip.mp4");
    act(() => {
      el.querySelector<HTMLButtonElement>('[data-testid="replace-submit"]')!.click();
    });

    await act(async () => {
      await Promise.resolve();
    });
    expect(checkFileExists).toHaveBeenCalledWith({ filePath: "C:/FakeUser/clip.mp4" });
    expect(onReplaceWithFile).toHaveBeenCalledWith("C:/FakeUser/clip.mp4");

    // Close button and Escape must be blocked while busy
    act(() => {
      el.querySelector<HTMLButtonElement>('[data-testid="replace-media-modal-close"]')!.click();
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => {
      replaceDeferred.resolve();
      await replaceDeferred.promise;
    });

    // Once idle, close works
    act(() => {
      el.querySelector<HTMLButtonElement>('[data-testid="replace-media-modal-close"]')!.click();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("trusts OS-dialog picked path without backend checkFileExists and rejects unsafe check.path", async () => {
    const onReplaceWithFile = vi.fn().mockResolvedValue(undefined);
    const checkFileExists = vi.fn().mockResolvedValue({ exists: true, path: "C:\\a.mp4:ads" });
    const openFileDialog = vi.fn().mockResolvedValue(["C:\\FakeUser\\Desktop\\picked.mp4"]);
    (window as unknown as { catcut: Partial<CatCutBridge> }).catcut = { openFileDialog };

    try {
      const el = mount(
        <ReplaceMediaModal
          locale="en"
          api={{ checkFileExists } as unknown as ApiClient}
          onReplaceWithFile={onReplaceWithFile}
          onReplaceWithLink={vi.fn()}
          onClose={vi.fn()}
        />,
      );

      await act(async () => {
        el.querySelector<HTMLButtonElement>('[data-testid="replace-browse"]')!.click();
      });
      await act(async () => {
        el.querySelector<HTMLButtonElement>('[data-testid="replace-submit"]')!.click();
      });
      expect(checkFileExists).not.toHaveBeenCalled();
      expect(onReplaceWithFile).toHaveBeenCalledWith("C:\\FakeUser\\Desktop\\picked.mp4");

      onReplaceWithFile.mockClear();
      const fileInput = el.querySelector<HTMLInputElement>('[data-testid="replace-file-input"]')!;
      setInputValue(fileInput, "C:\\FakeUser\\Desktop\\manual.mp4");
      await act(async () => {
        el.querySelector<HTMLButtonElement>('[data-testid="replace-submit"]')!.click();
      });
      expect(checkFileExists).toHaveBeenCalledWith({
        filePath: "C:\\FakeUser\\Desktop\\manual.mp4",
      });
      expect(onReplaceWithFile).not.toHaveBeenCalled();
      expect(el.querySelector('[data-testid="replace-error"]')?.textContent).toBeTruthy();
    } finally {
      delete (window as unknown as { catcut?: unknown }).catcut;
    }
  });
});

describe("ReverseModal", () => {
  it("clamps NaN/overflow progress, shows localized 503 error, and cleans up polling timer on unmount", async () => {
    vi.useFakeTimers();
    const el = mount(
      <ReverseModal
        locale="vi"
        progress={Number.NaN}
        status="running"
        onClose={vi.fn()}
      />,
    );
    expect(el.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("0");

    act(() => {
      root?.render(
        <StrictMode>
          <ReverseModal locale="vi" progress={240} status="running" onClose={vi.fn()} />
        </StrictMode>,
      );
    });
    expect(el.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("100");

    const getReverseProgress = vi
      .fn()
      .mockRejectedValueOnce(new ApiClientError(503, "Legacy disabled", { code: "SERVICE_UNAVAILABLE" }));

    act(() => {
      root?.unmount();
      root = null;
      container?.remove();
      container = null;
    });

    const polled = mount(
      <ReverseModal
        locale="vi"
        jobId="rev-1"
        pollIntervalMs={200}
        api={{ getReverseProgress } as unknown as ApiClient}
        onClose={vi.fn()}
      />,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(220);
    });
    expect(getReverseProgress).toHaveBeenCalledTimes(1);
    expect(polled.querySelector('[data-testid="reverse-error"]')?.textContent).toContain("503");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(getReverseProgress).toHaveBeenCalledTimes(1);

    const getReverseProgress2 = vi.fn().mockResolvedValue({ progress: 35, stage: "reversing" });
    act(() => {
      root?.unmount();
      root = null;
      container?.remove();
      container = null;
    });
    mount(
      <ReverseModal
        locale="en"
        jobId="rev-2"
        pollIntervalMs={150}
        api={{ getReverseProgress: getReverseProgress2 } as unknown as ApiClient}
        onClose={vi.fn()}
      />,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(160);
    });
    const callsBeforeUnmount = getReverseProgress2.mock.calls.length;
    expect(callsBeforeUnmount).toBeGreaterThanOrEqual(1);
    act(() => {
      root?.unmount();
      root = null;
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(getReverseProgress2).toHaveBeenCalledTimes(callsBeforeUnmount);
  });

  it("stops polling and enables close on stage error/failed, resets state when jobId clears, and surfaces cancel rejection", async () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    const onCancel = vi.fn().mockRejectedValueOnce(new Error("Cancel rejected"));
    const getReverseProgress = vi
      .fn()
      .mockResolvedValueOnce({ progress: 42, stage: "reversing" })
      .mockResolvedValueOnce({ progress: 42, stage: "FAILED" });

    const el = mount(
      <ReverseModal
        locale="en"
        jobId="rev-err"
        pollIntervalMs={Number.NaN}
        api={{ getReverseProgress } as unknown as ApiClient}
        onCancel={onCancel}
        onClose={onClose}
      />,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1050);
    });
    expect(el.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("42");

    await act(async () => {
      el.querySelector<HTMLButtonElement>('[data-testid="reverse-cancel"]')!.click();
    });
    expect(el.querySelector('[data-testid="reverse-error"]')?.textContent).toContain("Cancel rejected");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1050);
    });
    expect(getReverseProgress).toHaveBeenCalledTimes(2);
    expect(el.querySelector('[data-testid="reverse-error"]')?.textContent).toBeTruthy();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(getReverseProgress).toHaveBeenCalledTimes(2);

    act(() => {
      el.querySelector<HTMLButtonElement>('[data-testid="reverse-close"]')!.click();
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    act(() => {
      root?.render(
        <StrictMode>
          <ReverseModal
            locale="en"
            jobId={null}
            api={{ getReverseProgress } as unknown as ApiClient}
            onClose={onClose}
          />
        </StrictMode>,
      );
    });
    expect(el.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("0");
    expect(el.querySelector('[data-testid="reverse-error"]')).toBeNull();
  });
});

function setSelectValue(select: HTMLSelectElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
  act(() => {
    setter?.call(select, value);
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

describe("AutoCaptionsPanel", () => {
  afterEach(() => {
    delete (window as unknown as { catcut?: unknown }).catcut;
  });

  it("imports local SRT/LRC/ASS cues preserving Vietnamese diacritics", () => {
    const onImportCues = vi.fn();
    const el = mount(<AutoCaptionsPanel locale="vi" onImportCues={onImportCues} />);

    const textarea = el.querySelector<HTMLTextAreaElement>('[data-testid="captions-textarea"]')!;
    setInputValue(
      textarea,
      "1\n00:00:00,500 --> 00:00:02,000\nPhụ đề tiếng Việt chuẩn xác\n",
    );
    expect(el.querySelector('[data-testid="captions-preview"]')?.textContent).toContain(
      "Phụ đề tiếng Việt chuẩn xác",
    );

    act(() => {
      el.querySelector<HTMLButtonElement>('[data-testid="captions-import-btn"]')!.click();
    });
    expect(onImportCues).toHaveBeenCalledWith(
      [{ index: 1, startMs: 500, endMs: 2000, text: "Phụ đề tiếng Việt chuẩn xác" }],
      { format: "srt", fileName: undefined },
    );

    const formatSelect = el.querySelector<HTMLSelectElement>('[data-testid="captions-format-select"]')!;
    setSelectValue(formatSelect, "ass");
    setInputValue(
      textarea,
      "Dialogue: 0,0:00:01.00,0:00:03.25,Default,,0,0,0,,{\\i1}Xin chào ASS\n",
    );
    expect(el.querySelector('[data-testid="captions-preview"]')?.textContent).toContain(
      "Xin chào ASS",
    );

    setSelectValue(formatSelect, "lrc");
    setInputValue(textarea, "[00:02.50]Lời bài hát LRC\n");
    expect(el.querySelector('[data-testid="captions-preview"]')?.textContent).toContain(
      "Lời bài hát LRC",
    );
  });

  it("polls /api/auto-captions/progress (never /whisper-progress), handles 503, and cleans up timers", async () => {
    vi.useFakeTimers();
    const requestedUrls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      requestedUrls.push(url);
      if (requestedUrls.length === 1) {
        return new Response(
          JSON.stringify({
            success: true,
            active: true,
            phase: "generating",
            progress: 48,
            message: "Working",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ error: "Disabled" }), {
        status: 503,
        headers: { "Content-Type": "application/json" },
      });
    });

    const api = createApiClient(fetchMock as unknown as typeof globalThis.fetch);
    const onCancelAutoGenerate = vi.fn();
    const el = mount(
      <AutoCaptionsPanel
        locale="en"
        api={api}
        pollIntervalMs={150}
        isGenerating
        onCancelAutoGenerate={onCancelAutoGenerate}
      />,
    );

    act(() => {
      el.querySelector<HTMLButtonElement>('[data-testid="captions-tab-auto"]')!.click();
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(160);
    });
    expect(requestedUrls[0]).toBe("/api/auto-captions/progress");
    expect(requestedUrls.some((u) => u.includes("whisper-progress"))).toBe(false);
    expect(el.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("48");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(160);
    });
    expect(el.querySelector('[data-testid="captions-error"]')?.textContent).toContain("503");

    const countAfter503 = fetchMock.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });
    expect(fetchMock).toHaveBeenCalledTimes(countAfter503);

    act(() => {
      el.querySelector<HTMLButtonElement>('[data-testid="captions-cancel-btn"]')!.click();
    });
    expect(onCancelAutoGenerate).toHaveBeenCalledTimes(1);
  });

  it("defers polling until onStartAutoGenerate resolves, guards double-click, ignores stale rejections, and surfaces cancel error", async () => {
    vi.useFakeTimers();
    const start1 = createDeferred<void>();
    const start2 = createDeferred<void>();
    const onStartAutoGenerate = vi
      .fn()
      .mockReturnValueOnce(start1.promise)
      .mockReturnValueOnce(start2.promise);
    const onCancelAutoGenerate = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("Stop failed"));
    const getAutoCaptionsProgress = vi.fn().mockResolvedValue({
      success: true,
      active: true,
      phase: "generating",
      progress: 33,
      message: "Working",
    });

    const el = mount(
      <AutoCaptionsPanel
        locale="en"
        defaultTab="auto"
        pollIntervalMs={Number.NaN}
        api={{ getAutoCaptionsProgress } as unknown as ApiClient}
        onStartAutoGenerate={onStartAutoGenerate}
        onCancelAutoGenerate={onCancelAutoGenerate}
      />,
    );

    const generateBtn = el.querySelector<HTMLButtonElement>('[data-testid="captions-generate-btn"]')!;
    act(() => {
      generateBtn.click();
      generateBtn.click();
    });
    expect(onStartAutoGenerate).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(getAutoCaptionsProgress).not.toHaveBeenCalled();

    // Cancel slow first run and start a second run; stale first rejection must not leak.
    await act(async () => {
      el.querySelector<HTMLButtonElement>('[data-testid="captions-cancel-btn"]')!.click();
    });
    act(() => {
      el.querySelector<HTMLButtonElement>('[data-testid="captions-generate-btn"]')!.click();
    });
    await act(async () => {
      start1.reject(new Error("Stale failure"));
      await Promise.resolve();
    });
    expect(el.querySelector('[data-testid="captions-error"]')).toBeNull();

    await act(async () => {
      start2.resolve();
      await start2.promise;
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1050);
    });
    expect(getAutoCaptionsProgress).toHaveBeenCalledTimes(1);
    expect(el.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("33");

    await act(async () => {
      el.querySelector<HTMLButtonElement>('[data-testid="captions-cancel-btn"]')!.click();
    });
    expect(el.querySelector('[data-testid="captions-error"]')?.textContent).toContain("Stop failed");
  });
});

function stubCanvasAndImage(options?: {
  naturalWidth?: number;
  naturalHeight?: number;
  noContext?: boolean;
}) {
  const fillRect = vi.fn();
  const drawImage = vi.fn();
  const toDataURL = vi.fn((mime?: string, quality?: number) =>
    `data:${mime ?? "image/png"};base64,REENCODED_${Math.round((quality ?? 1) * 100)}`,
  );

  vi.stubGlobal(
    "Image",
    class MockImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      naturalWidth = options?.naturalWidth ?? 1920;
      naturalHeight = options?.naturalHeight ?? 1080;
      width = this.naturalWidth;
      height = this.naturalHeight;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    },
  );

  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() =>
    options?.noContext
      ? null
      : ({
          fillStyle: "",
          fillRect,
          drawImage,
        } as unknown as CanvasRenderingContext2D),
  );
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockImplementation(toDataURL);

  return { fillRect, drawImage, toDataURL };
}

describe("ExportStillFrameModal", () => {
  afterEach(() => {
    delete (window as unknown as { catcut?: unknown }).catcut;
  });

  it("validates filename, picks folder via IPC, exports PNG/JPG via TS exportStillFrame, guards busy close, and surfaces errors", async () => {
    const canvasMock = stubCanvasAndImage();
    const openFolderDialog = vi.fn().mockResolvedValue("C:/FakeUser/Frames");
    (window as unknown as { catcut: Partial<CatCutBridge> }).catcut = { openFolderDialog };

    const deferred = createDeferred<{
      success: true;
      filePath: string;
      fileName: string;
      projectUrl: null;
      asset: null;
    }>();
    const exportStillFrame = vi
      .fn()
      .mockReturnValueOnce(deferred.promise)
      .mockRejectedValueOnce(new Error("Disk full"));
    const onClose = vi.fn();

    const el = mount(
      <ExportStillFrameModal
        locale="en"
        projectId="cc_1"
        frameBase64="data:image/png;base64,iVBORw0KGgo="
        api={{ exportStillFrame } as unknown as ApiClient}
        onClose={onClose}
      />,
    );

    // Reject reserved Windows name and path separators
    const nameInput = el.querySelector<HTMLInputElement>('[data-testid="still-name-input"]')!;
    setInputValue(nameInput, "CON");
    await act(async () => {
      el.querySelector<HTMLButtonElement>('[data-testid="still-export-btn"]')!.click();
    });
    expect(exportStillFrame).not.toHaveBeenCalled();
    expect(el.querySelector('[data-testid="still-error"]')?.textContent).toBeTruthy();

    setInputValue(nameInput, "sub/frame");
    await act(async () => {
      el.querySelector<HTMLButtonElement>('[data-testid="still-export-btn"]')!.click();
    });
    expect(exportStillFrame).not.toHaveBeenCalled();

    // Valid name, pick folder via IPC, choose JPEG & 4K
    setInputValue(nameInput, "hero_shot");
    await act(async () => {
      el.querySelector<HTMLButtonElement>('[data-testid="still-browse-btn"]')!.click();
    });
    expect(openFolderDialog).toHaveBeenCalledTimes(1);

    setSelectValue(
      el.querySelector<HTMLSelectElement>('[data-testid="still-format-select"]')!,
      "JPEG",
    );
    setSelectValue(
      el.querySelector<HTMLSelectElement>('[data-testid="still-resolution-select"]')!,
      "4K",
    );
    const qualityInput = el.querySelector<HTMLInputElement>('[data-testid="still-quality-input"]')!;
    setInputValue(qualityInput, "150");
    blurElement(qualityInput);
    expect(qualityInput.value).toBe("100");

    await act(async () => {
      el.querySelector<HTMLButtonElement>('[data-testid="still-export-btn"]')!.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(canvasMock.fillRect).toHaveBeenCalledWith(0, 0, 3840, 2160);
    expect(canvasMock.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 3840, 2160);
    expect(canvasMock.toDataURL).toHaveBeenCalledWith("image/jpeg", 1);
    expect(exportStillFrame).toHaveBeenCalledWith(
      expect.objectContaining({
        base64: "data:image/jpeg;base64,REENCODED_100",
        fileName: "hero_shot.jpg",
        targetPath: "C:/FakeUser/Frames",
        projectId: "cc_1",
        width: 3840,
        height: 2160,
        quality: 100,
      }),
    );

    // Busy close guard
    act(() => {
      el.querySelector<HTMLButtonElement>('[data-testid="still-frame-modal-close"]')!.click();
    });
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => {
      deferred.resolve({
        success: true,
        filePath: "C:/FakeUser/Frames/hero_shot.jpg",
        fileName: "hero_shot.jpg",
        projectUrl: null,
        asset: null,
      });
      await deferred.promise;
    });
    expect(el.querySelector('[data-testid="still-success"]')?.textContent).toContain(
      "C:/FakeUser/Frames/hero_shot.jpg",
    );

    // Second export surfaces error cleanly
    await act(async () => {
      el.querySelector<HTMLButtonElement>('[data-testid="still-export-btn"]')!.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(el.querySelector('[data-testid="still-error"]')?.textContent).toContain("Disk full");
  });

  it("rejects non-data preview URLs, invalid stems, disables importProject without projectId, ignores folder cancel, and errors without 2d context", async () => {
    const exportStillFrame = vi.fn().mockResolvedValue({
      success: true,
      filePath: "C:/FakeUser/Frames/ok.png",
      fileName: "ok.png",
      projectUrl: null,
      asset: null,
    });
    const openFolderDialog = vi.fn().mockResolvedValue(null);
    (window as unknown as { catcut: Partial<CatCutBridge> }).catcut = { openFolderDialog };

    const el = mount(
      <ExportStillFrameModal
        locale="en"
        previewDataUrl="/projects/cc_1/thumb.png"
        api={{ exportStillFrame } as unknown as ApiClient}
        onClose={vi.fn()}
      />,
    );

    const importCheckbox = el.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    expect(importCheckbox.disabled).toBe(true);

    // Canceling native folder dialog must not show unavailable error banner.
    await act(async () => {
      el.querySelector<HTMLButtonElement>('[data-testid="still-browse-btn"]')!.click();
    });
    expect(el.querySelector('[data-testid="still-error"]')).toBeNull();

    // Reject .png, foo..png, and CON .png stems.
    const nameInput = el.querySelector<HTMLInputElement>('[data-testid="still-name-input"]')!;
    for (const badName of [".png", "foo..png", "CON .png"]) {
      setInputValue(nameInput, badName);
      await act(async () => {
        el.querySelector<HTMLButtonElement>('[data-testid="still-export-btn"]')!.click();
      });
      expect(exportStillFrame).not.toHaveBeenCalled();
      expect(el.querySelector('[data-testid="still-error"]')?.textContent).toBeTruthy();
    }

    // Valid name with non-data previewDataUrl must fail instead of forwarding URL as base64.
    setInputValue(nameInput, "valid_shot");
    await act(async () => {
      el.querySelector<HTMLButtonElement>('[data-testid="still-export-btn"]')!.click();
    });
    expect(exportStillFrame).not.toHaveBeenCalled();
    expect(el.querySelector('[data-testid="still-error"]')?.textContent).toBeTruthy();

    // Missing 2D canvas context surfaces explicit error.
    stubCanvasAndImage({ noContext: true });
    act(() => {
      root?.render(
        <StrictMode>
          <ExportStillFrameModal
            locale="en"
            frameBase64="data:image/png;base64,iVBORw0KGgo="
            api={{ exportStillFrame } as unknown as ApiClient}
            onClose={vi.fn()}
          />
        </StrictMode>,
      );
    });
    await act(async () => {
      el.querySelector<HTMLButtonElement>('[data-testid="still-export-btn"]')!.click();
    });
    expect(exportStillFrame).not.toHaveBeenCalled();
    expect(el.querySelector('[data-testid="still-error"]')?.textContent).toContain("Canvas 2D");
  });
});

describe("ExportModalShell", () => {
  afterEach(() => {
    delete (window as unknown as { catcut?: unknown }).catcut;
  });

  it("restricts Video to MP4/WebM (no MOV), labels MP3 as 320 kbps, clamps bitrate, integrates check-unique-name/captions/IPC/ADR 0008, and guards busy close", async () => {
    const openFolderDialog = vi.fn().mockResolvedValue("C:/FakeUser/Exports");
    (window as unknown as { catcut: Partial<CatCutBridge> }).catcut = { openFolderDialog };

    const checkUniqueExportName = vi.fn().mockResolvedValue({
      exists: true,
      suggestedName: "demo_1",
      fullPath: "C:/FakeUser/Exports/demo_1.mp4",
    });
    const exportCaptions = vi.fn().mockResolvedValue({
      success: true,
      savedPath: "C:/FakeUser/Exports/demo_1.srt",
      fileName: "demo_1.srt",
    });
    const onStartExport = vi.fn();
    const onCancelExport = vi.fn();
    const onClose = vi.fn();

    const el = mount(
      <ExportModalShell
        locale="en"
        defaultFileName="demo"
        hasMasks
        captions={[{ index: 1, startMs: 0, endMs: 1500, text: "Chào CatCut" }]}
        api={{ checkUniqueExportName, exportCaptions } as unknown as ApiClient}
        onStartExport={onStartExport}
        onCancelExport={onCancelExport}
        onClose={onClose}
      />,
    );

    // ADR 0008 mask limitation note visible when hasMasks is true
    expect(el.querySelector('[data-testid="export-mask-warning"]')?.textContent).toContain(
      "render_mask_matte.py",
    );

    // Video format restricts to MP4 and WebM only (NO MOV)
    const videoFormats = Array.from(
      el.querySelectorAll<HTMLOptionElement>('[data-testid="export-video-format"] option'),
    ).map((opt) => opt.value);
    expect(videoFormats).toEqual(["mp4", "webm"]);
    expect(el.textContent?.toUpperCase()).not.toContain("MOV");

    // Bitrate raw edit clamps 500–150000
    const bitrateInput = el.querySelector<HTMLInputElement>('[data-testid="export-bitrate-input"]')!;
    setInputValue(bitrateInput, "200");
    blurElement(bitrateInput);
    expect(bitrateInput.value).toBe("500");
    setInputValue(bitrateInput, "250000");

    // Pick folder via IPC and check unique name
    await act(async () => {
      el.querySelector<HTMLButtonElement>('[data-testid="export-browse-btn"]')!.click();
    });
    expect(openFolderDialog).toHaveBeenCalledTimes(1);

    await act(async () => {
      el.querySelector<HTMLButtonElement>('[data-testid="export-check-name-btn"]')!.click();
    });
    expect(checkUniqueExportName).toHaveBeenCalledWith({
      dir: "C:/FakeUser/Exports",
      name: "demo",
      format: "mp4",
    });
    act(() => {
      el.querySelector<HTMLButtonElement>('[data-testid="export-use-suggested-btn"]')!.click();
    });

    // Submit video export clamps 250000 -> 150000
    await act(async () => {
      el.querySelector<HTMLButtonElement>('[data-testid="export-start-btn"]')!.click();
    });
    expect(onStartExport).toHaveBeenCalledWith(
      expect.objectContaining({
        tab: "video",
        fileName: "demo_1",
        dir: "C:/FakeUser/Exports",
        format: "mp4",
        bitrateKbps: 150000,
      }),
    );

    // Audio tab labels MP3 as 320 kbps
    act(() => {
      el.querySelector<HTMLButtonElement>('[data-testid="export-tab-audio"]')!.click();
    });
    const audioFormatLabels = Array.from(
      el.querySelectorAll<HTMLOptionElement>('[data-testid="export-audio-format"] option'),
    ).map((opt) => opt.textContent);
    expect(audioFormatLabels.some((label) => label?.includes("320 kbps"))).toBe(true);

    // Captions tab exports via api.exportCaptions
    act(() => {
      el.querySelector<HTMLButtonElement>('[data-testid="export-tab-captions"]')!.click();
    });
    await act(async () => {
      el.querySelector<HTMLButtonElement>('[data-testid="export-start-btn"]')!.click();
    });
    expect(exportCaptions).toHaveBeenCalledWith({
      dir: "C:/FakeUser/Exports",
      name: "demo_1",
      format: "srt",
      content: "1\n00:00:00,000 --> 00:00:01,500\nChào CatCut",
    });
    expect(el.querySelector('[data-testid="export-success"]')?.textContent).toContain(
      "C:/FakeUser/Exports/demo_1.srt",
    );

    // Busy close guard & cancel button while exporting
    act(() => {
      root?.render(
        <StrictMode>
          <ExportModalShell
            locale="en"
            isExporting
            progress={Number.NaN}
            api={{ checkUniqueExportName, exportCaptions } as unknown as ApiClient}
            onStartExport={onStartExport}
            onCancelExport={onCancelExport}
            onClose={onClose}
          />
        </StrictMode>,
      );
    });
    expect(el.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("0");
    act(() => {
      el.querySelector<HTMLButtonElement>('[data-testid="export-modal-close"]')!.click();
      el.querySelector<HTMLButtonElement>('[data-testid="export-cancel-btn"]')!.click();
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(onCancelExport).toHaveBeenCalledTimes(1);
  });

  it("drops stale checkUniqueExportName responses after edit, ignores folder cancel, and surfaces cancel rejection", async () => {
    const staleCheck = createDeferred<{
      exists: boolean;
      suggestedName: string;
      fullPath: string;
    }>();
    const checkUniqueExportName = vi.fn().mockReturnValueOnce(staleCheck.promise);
    const openFolderDialog = vi.fn().mockResolvedValue(null);
    const onCancelExport = vi.fn().mockRejectedValueOnce(new Error("Cancel export failed"));
    (window as unknown as { catcut: Partial<CatCutBridge> }).catcut = { openFolderDialog };

    const el = mount(
      <ExportModalShell
        locale="en"
        defaultFileName="clip_a"
        api={{ checkUniqueExportName } as unknown as ApiClient}
        onCancelExport={onCancelExport}
        onClose={vi.fn()}
      />,
    );

    await act(async () => {
      el.querySelector<HTMLButtonElement>('[data-testid="export-browse-btn"]')!.click();
    });
    expect(el.querySelector('[data-testid="export-error"]')).toBeNull();

    act(() => {
      el.querySelector<HTMLButtonElement>('[data-testid="export-check-name-btn"]')!.click();
    });
    const nameInput = el.querySelector<HTMLInputElement>('[data-testid="export-name-input"]')!;
    setInputValue(nameInput, "clip_b");

    await act(async () => {
      staleCheck.resolve({
        exists: true,
        suggestedName: "clip_a_1",
        fullPath: "C:/FakeUser/Exports/clip_a_1.mp4",
      });
      await staleCheck.promise;
    });
    expect(el.querySelector('[data-testid="export-use-suggested-btn"]')).toBeNull();

    act(() => {
      root?.render(
        <StrictMode>
          <ExportModalShell
            locale="en"
            isExporting
            progress={50}
            api={{ checkUniqueExportName } as unknown as ApiClient}
            onCancelExport={onCancelExport}
            onClose={vi.fn()}
          />
        </StrictMode>,
      );
    });
    await act(async () => {
      el.querySelector<HTMLButtonElement>('[data-testid="export-cancel-btn"]')!.click();
    });
    expect(el.querySelector('[data-testid="export-error"]')?.textContent).toContain(
      "Cancel export failed",
    );
  });

  it("renders 2-column layout with cover preview, resolution, duration, dynamic estimated size, and stacked collapsible sections", () => {
    const el = mount(
      <ExportModalShell
        locale="en"
        defaultFileName="parity_test"
        coverPreviewUrl="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
        durationSeconds={10}
        onClose={vi.fn()}
      />,
    );

    const leftPane = el.querySelector('[data-testid="export-left-pane"]');
    const rightPane = el.querySelector('[data-testid="export-right-pane"]');
    expect(leftPane).not.toBeNull();
    expect(rightPane).not.toBeNull();

    const coverImg = leftPane?.querySelector('[data-testid="export-cover-preview"] img');
    expect(coverImg?.getAttribute("src")).toContain("data:image/png");
    expect(leftPane?.querySelector('[data-testid="export-summary-resolution"]')?.textContent).toContain("1080p");
    expect(leftPane?.querySelector('[data-testid="export-summary-duration"]')?.textContent).toContain("00:00:10");

    const sizeEl = leftPane?.querySelector('[data-testid="export-summary-size"]');
    const initialSizeText = sizeEl?.textContent ?? "";
    expect(initialSizeText).toMatch(/\d+(\.\d+)?\s*(KB|MB|GB)/);

    // Changing bitrate updates estimated size
    const bitrateInput = el.querySelector<HTMLInputElement>('[data-testid="export-bitrate-input"]')!;
    setInputValue(bitrateInput, "40000");
    blurElement(bitrateInput);
    expect(sizeEl?.textContent).not.toBe(initialSizeText);

    // Stacked collapsible sections: Video expanded by default, Audio/Captions/ZIP collapsed
    const videoBtn = rightPane?.querySelector('[data-testid="export-tab-video"]');
    const audioBtn = rightPane?.querySelector('[data-testid="export-tab-audio"]');
    const captionsBtn = rightPane?.querySelector('[data-testid="export-tab-captions"]');
    const zipBtn = rightPane?.querySelector('[data-testid="export-tab-zip"]');
    expect(videoBtn?.getAttribute("aria-expanded")).toBe("true");
    expect(audioBtn?.getAttribute("aria-expanded")).toBe("false");
    expect(captionsBtn?.getAttribute("aria-expanded")).toBe("false");
    expect(zipBtn?.getAttribute("aria-expanded")).toBe("false");

    // Clicking Audio expands Audio and collapses Video
    act(() => {
      (audioBtn as HTMLButtonElement).click();
    });
    expect(videoBtn?.getAttribute("aria-expanded")).toBe("false");
    expect(audioBtn?.getAttribute("aria-expanded")).toBe("true");
    expect(leftPane?.querySelector('[data-testid="export-audio-preview-card"]')).not.toBeNull();
  });

  it("rejects unsafe coverPreviewUrl values, allows safe local/raster data URLs, and defaults fileName to MyCut_Export", () => {
    const unsafeUrls = [
      "//evil.com/cover.png",
      "/\\evil.com/cover.png",
      "http://localhost.evil.com/cover.png",
      "data:image/svg+xml;base64,PHN2Zy8+",
    ];
    for (const unsafeUrl of unsafeUrls) {
      const el = mount(
        <ExportModalShell
          locale="en"
          coverPreviewUrl={unsafeUrl}
          durationSeconds={10}
          onClose={vi.fn()}
        />,
      );
      expect(el.querySelector('[data-testid="export-cover-preview"] img')).toBeNull();
      expect(el.querySelector('[data-testid="export-cover-preview"] video')).toBeNull();
      act(() => {
        el.remove();
      });
    }

    const localEl = mount(
      <ExportModalShell
        locale="en"
        coverPreviewUrl="/projects/p1/cover.jpg"
        durationSeconds={10}
        onClose={vi.fn()}
      />,
    );
    expect(
      localEl.querySelector('[data-testid="export-cover-preview"] img')?.getAttribute("src"),
    ).toBe("/projects/p1/cover.jpg");
    expect(
      localEl.querySelector<HTMLInputElement>('[data-testid="export-name-input"]')?.value,
    ).toBe("MyCut_Export");

    const jpegDataUrl = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/";
    const dataEl = mount(
      <ExportModalShell
        locale="en"
        coverPreviewUrl={jpegDataUrl}
        durationSeconds={10}
        onClose={vi.fn()}
      />,
    );
    expect(
      dataEl.querySelector('[data-testid="export-cover-preview"] img')?.getAttribute("src"),
    ).toBe(jpegDataUrl);
  });
});
