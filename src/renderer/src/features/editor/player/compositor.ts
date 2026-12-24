import { evaluateClipAtTime, type EvaluatedClipProperties } from "../../../../../shared/contracts/domain/keyframe-eval";
import type { OverlayClip } from "../../../../../shared/contracts/domain/project";

export const ASPECT_RATIO_PRESETS = [
  "Original",
  "16:9",
  "4:3",
  "2.35:1",
  "2:1",
  "1.85:1",
  "9:16",
  "3:4",
  "5.8-inch",
  "1:1",
] as const;

export type AspectRatioPreset = (typeof ASPECT_RATIO_PRESETS)[number];

export const MASK_SHAPES = [
  "split",
  "filmstrip",
  "circle",
  "rectangle",
  "stars",
  "heart",
  "text",
  "brush",
  "pen",
] as const;

export type MaskShape = (typeof MASK_SHAPES)[number];

export const BUNDLED_FONT_FAMILIES = [
  "Anton",
  "Bebas Neue",
  "Caveat",
  "Montserrat",
  "Playfair Display",
  "Poppins",
  "ZY Elegant",
  "ZY Fearless",
  "ZY Modern",
  "ZY Starry",
] as const;

const ASPECT_RATIO_NUMERIC: Record<AspectRatioPreset, number | null> = {
  Original: null,
  "16:9": 16 / 9,
  "4:3": 4 / 3,
  "2.35:1": 2.35,
  "2:1": 2,
  "1.85:1": 1.85,
  "9:16": 9 / 16,
  "3:4": 3 / 4,
  "5.8-inch": 19.5 / 9,
  "1:1": 1,
};

export function resolveAspectRatioDimensions(
  aspectRatio: string | undefined,
  baseWidth = 1920,
  baseHeight = 1080,
): { width: number; height: number; ratio: number } {
  const key = (aspectRatio && aspectRatio in ASPECT_RATIO_NUMERIC
    ? aspectRatio
    : "Original") as AspectRatioPreset;
  const numeric = ASPECT_RATIO_NUMERIC[key];
  if (!numeric) {
    const w = Math.max(16, Math.round(baseWidth));
    const h = Math.max(16, Math.round(baseHeight));
    return { width: w, height: h, ratio: w / h };
  }
  const longSide = Math.max(baseWidth, baseHeight, 1080);
  if (numeric >= 1) {
    const width = Math.round(longSide);
    const height = Math.max(16, Math.round(longSide / numeric));
    return { width, height, ratio: numeric };
  }
  const height = Math.round(longSide);
  const width = Math.max(16, Math.round(longSide * numeric));
  return { width, height, ratio: numeric };
}

export function buildCssFilterString(props: Partial<EvaluatedClipProperties>): string {
  const brightness = 1 + (props.brightness ?? 0) / 100 + (props.exposure ?? 0) / 200;
  const contrast = 1 + (props.contrast ?? 0) / 100;
  const saturate = 1 + (props.saturation ?? 0) / 100;
  const parts: string[] = [];
  if (Math.abs(brightness - 1) > 0.001) parts.push(`brightness(${Math.max(0, brightness).toFixed(3)})`);
  if (Math.abs(contrast - 1) > 0.001) parts.push(`contrast(${Math.max(0, contrast).toFixed(3)})`);
  if (Math.abs(saturate - 1) > 0.001) parts.push(`saturate(${Math.max(0, saturate).toFixed(3)})`);
  return parts.length > 0 ? parts.join(" ") : "none";
}

export class VideoEffectCompositor {
  private readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private fallbackActive = false;
  private readonly onLost: (event: Event) => void;
  private readonly onRestored: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.onLost = (event: Event) => {
      if (typeof (event as { preventDefault?: () => void }).preventDefault === "function") {
        event.preventDefault();
      }
      this.fallbackActive = true;
      this.gl = null;
      this.ctx2d = this.canvas.getContext("2d");
    };
    this.onRestored = () => {
      this.initContext();
    };
    this.canvas.addEventListener("webglcontextlost", this.onLost);
    this.canvas.addEventListener("webglcontextrestored", this.onRestored);
    this.initContext();
  }

  private initContext(): void {
    try {
      const gl = this.canvas.getContext("webgl2", {
        alpha: true,
        preserveDrawingBuffer: false,
      });
      if (gl && !gl.isContextLost()) {
        this.gl = gl;
        this.fallbackActive = false;
        return;
      }
    } catch {
      // Headless/jsdom falls back to 2D/CSS.
    }
    this.fallbackActive = true;
    this.gl = null;
    try {
      this.ctx2d = this.canvas.getContext("2d");
    } catch {
      this.ctx2d = null;
    }
  }

  isUsingFallback(): boolean {
    return this.fallbackActive || !this.gl || this.gl.isContextLost();
  }

  renderFrame(
    source: CanvasImageSource | null,
    props: Partial<EvaluatedClipProperties>,
    width: number,
    height: number,
  ): { backend: "webgl2" | "2d" | "css"; filter: string } {
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    const filter = buildCssFilterString(props);

    if (!this.isUsingFallback() && this.gl) {
      this.gl.viewport(0, 0, width, height);
      this.gl.clearColor(0, 0, 0, 0);
      this.gl.clear(this.gl.COLOR_BUFFER_BIT);
      return { backend: "webgl2", filter };
    }

    if (this.ctx2d) {
      const ctx = this.ctx2d;
      ctx.clearRect(0, 0, width, height);
      if (source) {
        ctx.save();
        ctx.filter = filter;
        try {
          ctx.drawImage(source, 0, 0, width, height);
        } catch {
          // Ignore unready video/image source
        }
        ctx.restore();
      }
      return { backend: "2d", filter };
    }

    return { backend: "css", filter };
  }

  dispose(): void {
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onRestored);
    this.gl = null;
    this.ctx2d = null;
  }
}

export interface CaptureCompositeFrameOptions {
  width: number;
  height: number;
  videoElements?: Array<HTMLVideoElement | null | undefined>;
  imageElement?: HTMLImageElement | null;
  overlayClips?: readonly OverlayClip[];
  playheadSec?: number;
  includeOverlays?: boolean;
}

/**
 * Synchronously composites the current frame onto an offscreen 2D canvas.
 * Safe under WebGL `preserveDrawingBuffer: false` because it draws directly from media elements.
 */
export function captureCompositeFrame(options: CaptureCompositeFrameOptions): string {
  const width = Math.max(16, Math.round(options.width));
  const height = Math.max(16, Math.round(options.height));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    // Minimal 1x1 transparent PNG data URL fallback if 2D canvas is unavailable in a stubbed test env.
    return "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
  }

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, width, height);

  for (const video of options.videoElements ?? []) {
    if (!video) continue;
    try {
      if ((video.readyState ?? 0) >= 2 || video.currentSrc || video.src) {
        ctx.drawImage(video, 0, 0, width, height);
      }
    } catch {
      // Video frame not drawable in headless/stubbed env
    }
  }

  if (options.imageElement) {
    try {
      ctx.drawImage(options.imageElement, 0, 0, width, height);
    } catch {
      // Ignore unready image
    }
  }

  if (options.includeOverlays !== false && options.overlayClips) {
    const tSec = options.playheadSec ?? 0;
    for (const clip of options.overlayClips) {
      if (clip.disabled) continue;
      const start = clip.timelineStart ?? clip.startTime ?? 0;
      const dur = clip.duration ?? 0;
      if (tSec < start || tSec > start + dur) continue;
      const evaluated = evaluateClipAtTime(clip, Math.max(0, tSec - start));

      if (clip.type === "text" && clip.textContent) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, evaluated.opacity / 100));
        const cx = width * (0.5 + evaluated.positionX / 100);
        const cy = height * (0.5 + evaluated.positionY / 100);
        ctx.translate(cx, cy);
        ctx.rotate((evaluated.rotate * Math.PI) / 180);
        const scaleXPercent = clip.uniformScale !== false ? evaluated.scale : evaluated.scaleX;
        const scaleYPercent = clip.uniformScale !== false ? evaluated.scale : evaluated.scaleY;
        ctx.scale(scaleXPercent / 100, scaleYPercent / 100);
        const fontSize = Math.max(12, Math.round(evaluated.fontSize));
        const family = clip.fontFamily || "Inter";
        ctx.font = `${fontSize}px "${family}", sans-serif`;
        ctx.textAlign = (clip.textAlign as CanvasTextAlign) || "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = clip.textColor || "#ffffff";
        ctx.fillText(clip.textContent, 0, 0);
        ctx.restore();
      }
    }
  }

  try {
    return canvas.toDataURL("image/png");
  } catch {
    return "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
  }
}
