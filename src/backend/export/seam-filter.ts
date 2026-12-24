import type { VideoProbeMetadata } from "../media/ffprobe";

interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PixelCrop {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface CanvasBlurSpec {
  smallW: number;
  smallH: number;
  smallZoomW: number;
  smallZoomH: number;
  fastSigma: number;
}

interface SeamFilterLayout {
  hflip: boolean;
  vflip: boolean;
  clipRot?: number;
  cropRotation?: number;
  isArbitraryRotation?: boolean;
  rotOverlayW?: number;
  rotOverlayH?: number;
  rotOverlayX?: number;
  rotOverlayY?: number;
  userCrop?: PixelCrop;
  overflowCrop?: PixelCrop;
  combinedCrop?: PixelCrop;
  scaleW: number;
  scaleH: number;
  padX: number;
  padY: number;
  padBgColor: string;
}

const clampNorm = (v = 0): number => Math.max(-1.4, Math.min(1.4, v / 50));

function computeWhiteBalance(temp = 0, tint = 0): { r: number; g: number; b: number } {
  const j = clampNorm(temp);
  const k = clampNorm(tint);
  const m = j * 0.42;
  const q = -j * 0.44;
  const w = j > 0 ? j * 0.08 : j * 0.02;
  const x = -k * 0.38;
  const y = k * 0.2;
  const z = k * 0.2;
  return {
    r: Math.max(0.1, Number.parseFloat((1 + m + y).toFixed(3))),
    g: Math.max(0.1, Number.parseFloat((1 + w + x).toFixed(3))),
    b: Math.max(0.1, Number.parseFloat((1 + q + z).toFixed(3))),
  };
}

function computeAdjustments(raw: Record<string, unknown> | null | undefined) {
  if (!raw) {
    return { balR: 1, balG: 1, balB: 1, brightness: 1, contrast: 1, saturation: 1, sharpContrast: 1 };
  }
  const { r: balR, g: balG, b: balB } = computeWhiteBalance(Number(raw.temp ?? 0), Number(raw.tint ?? 0));
  const u = clampNorm(Number(raw.exposure ?? 0));
  const w = clampNorm(Number(raw.whites ?? 0));
  const z = clampNorm(Number(raw.blacks ?? 0));
  const A = clampNorm(Number(raw.brilliance ?? 0));
  const B = clampNorm(Number(raw.highlight ?? 0));
  const F = clampNorm(Number(raw.shadow ?? 0));
  const G =
    (u >= 0 ? u * 0.65 + u * u * 0.15 : u * 0.68) +
    w * 0.28 +
    z * 0.28 +
    A * 0.3 +
    (B >= 0 ? B * 0.28 : B * 0.32) +
    (F >= 0 ? F * 0.36 : F * 0.34);
  const brightness = Math.max(0.05, 1 + G);
  const I = clampNorm(Number(raw.contrast ?? 0));
  const J = Math.max(-1, Math.min(1, Number(raw.clarity ?? 0) / 100));
  const K =
    (I >= 0 ? I * 0.72 + I * I * 0.18 : I * 0.58) +
    (B >= 0 ? B * 0.26 : -Math.abs(B) * 0.16) -
    (F >= 0 ? F * 0.24 : F * 0.28) +
    w * 0.22 -
    z * 0.26 +
    A * 0.22 +
    J * 0.48;
  const contrast = Math.max(0.1, 1 + K);
  const M = clampNorm(Number(raw.saturation ?? 0));
  const N = M >= 0 ? M * 0.95 : M;
  const saturation = Math.max(0, 1 + N + A * 0.42 + J * 0.2);
  const P = Number(raw.sharpen ?? 0);
  const sharpContrast = P > 1 ? 1 + (P / 100) * 0.14 : 1;
  return { balR, balG, balB, brightness, contrast, saturation, sharpContrast };
}

function buildAdjustFilterParts(style: Record<string, unknown>): string[] {
  const parts: string[] = [];
  if (style.adjustEnabled === false) return parts;
  const keyframes = Array.isArray(style.keyframes) ? (style.keyframes as Array<Record<string, unknown>>) : [];
  const kf0 = keyframes[0] ?? {};
  const vals = {
    temp: Number(style.temp ?? kf0.temp ?? 0),
    tint: Number(style.tint ?? kf0.tint ?? 0),
    saturation: Number(style.saturation ?? kf0.saturation ?? 0),
    exposure: Number(style.exposure ?? kf0.exposure ?? 0),
    contrast: Number(style.contrast ?? kf0.contrast ?? 0),
    highlight: Number(style.highlight ?? kf0.highlight ?? 0),
    shadow: Number(style.shadow ?? kf0.shadow ?? 0),
    whites: Number(style.whites ?? kf0.whites ?? 0),
    blacks: Number(style.blacks ?? kf0.blacks ?? 0),
    brilliance: Number(style.brilliance ?? kf0.brilliance ?? 0),
    sharpen: Number(style.sharpen ?? kf0.sharpen ?? 0),
    clarity: Number(style.clarity ?? kf0.clarity ?? 0),
  };
  const adj = computeAdjustments(vals);
  const hasBalance =
    Math.abs(adj.balR - 1) > 0.005 || Math.abs(adj.balG - 1) > 0.005 || Math.abs(adj.balB - 1) > 0.005;
  const hasBrightness = Math.abs(adj.brightness - 1) > 0.005;
  let absorbedBrightness = false;
  if (hasBalance) {
    const mult = hasBrightness ? adj.brightness : 1;
    if (hasBrightness && Math.max(adj.balR, adj.balG, adj.balB) * mult <= 2) {
      absorbedBrightness = true;
    }
    const k = absorbedBrightness ? mult : 1;
    const rr = Math.max(0, Math.min(2, adj.balR * k)).toFixed(3);
    const gg = Math.max(0, Math.min(2, adj.balG * k)).toFixed(3);
    const bb = Math.max(0, Math.min(2, adj.balB * k)).toFixed(3);
    parts.push(`colorchannelmixer=rr=${rr}:gg=${gg}:bb=${bb}`);
  }
  const eqBrightness = absorbedBrightness
    ? 0
    : Number.parseFloat(Math.max(-1, Math.min(1, (adj.brightness - 1) * 0.5)).toFixed(3));
  const eqContrast = Number.parseFloat(Math.max(0.1, Math.min(4, adj.contrast * adj.sharpContrast)).toFixed(3));
  const eqSaturation = Number.parseFloat(Math.max(0, Math.min(3, adj.saturation)).toFixed(3));
  if (eqBrightness !== 0 || Math.abs(eqContrast - 1) > 0.005 || Math.abs(eqSaturation - 1) > 0.005) {
    parts.push(`eq=saturation=${eqSaturation}:contrast=${eqContrast}:brightness=${eqBrightness}`);
  }
  const sharpenAmt =
    (vals.sharpen > 0 ? (vals.sharpen / 100) * 1.5 : 0) + (vals.clarity > 0 ? (vals.clarity / 100) * 0.8 : 0);
  if (sharpenAmt > 0.05) {
    parts.push(`unsharp=lx=5:ly=5:la=${sharpenAmt.toFixed(2)}`);
  }
  return parts;
}

function resolveBlurSigma(level: number, targetH: number): number {
  const scale = (targetH || 1080) / 1080;
  switch (level) {
    case 1:
      return Math.max(3, Math.round(6 * scale));
    case 2:
      return Math.max(5, Math.round(12 * scale));
    case 3:
      return Math.max(10, Math.round(22 * scale));
    case 4:
      return Math.max(16, Math.round(36 * scale));
    default:
      return Math.max(5, Math.round(12 * scale));
  }
}

function pushOrientationFilters(filters: string[], rot: number, hflip: boolean, vflip: boolean): void {
  if (rot === 90) filters.push("transpose=1");
  else if (rot === 180) filters.push("hflip", "vflip");
  else if (rot === 270) filters.push("transpose=2");
  if (hflip) filters.push("hflip");
  if (vflip) filters.push("vflip");
}

function formatCropFilter(crop: PixelCrop): string {
  return `crop=w=${crop.w}:h=${crop.h}:x=${crop.x}:y=${crop.y}`;
}

function computeLayout(opts: {
  srcW: number;
  srcH: number;
  targetW: number;
  targetH: number;
  isCropped: boolean;
  cropRect?: CropRect;
  zoomX: number;
  zoomY: number;
  actualPosX: number;
  actualPosY: number;
  hflip: boolean;
  vflip: boolean;
  clipRot: number;
  cropRotation: number;
  padBgColor: string;
}): SeamFilterLayout | null {
  const {
    srcW,
    srcH,
    targetW,
    targetH,
    isCropped,
    cropRect,
    zoomX,
    zoomY,
    actualPosX,
    actualPosY,
    hflip,
    vflip,
    clipRot,
    cropRotation,
    padBgColor,
  } = opts;
  if (
    !Number.isFinite(srcW) ||
    !Number.isFinite(srcH) ||
    !Number.isFinite(targetW) ||
    !Number.isFinite(targetH) ||
    !Number.isFinite(zoomX) ||
    !Number.isFinite(zoomY) ||
    srcW < 2 ||
    srcH < 2 ||
    targetW < 2 ||
    targetH < 2 ||
    zoomX <= 0 ||
    zoomY <= 0
  ) {
    return null;
  }

  let cropX = 0;
  let cropY = 0;
  let cropW = Math.max(2, Math.floor(srcW / 2) * 2);
  let cropH = Math.max(2, Math.floor(srcH / 2) * 2);
  if (isCropped && cropRect) {
    cropX = Math.max(0, Math.floor((srcW * cropRect.x) / 2) * 2);
    cropY = Math.max(0, Math.floor((srcH * cropRect.y) / 2) * 2);
    cropW = Math.max(2, Math.min(srcW - cropX, Math.floor((srcW * cropRect.width) / 2) * 2));
    cropH = Math.max(2, Math.min(srcH - cropY, Math.floor((srcH * cropRect.height) / 2) * 2));
  }

  const trimmedBg = (padBgColor || "black").trim();
  const safeBg =
    trimmedBg.toLowerCase() === "black" ||
    trimmedBg.toLowerCase() === "white" ||
    /^#[0-9a-fA-F]{6}$/.test(trimmedBg)
      ? trimmedBg
      : "black";

  const normRot = (((Number(clipRot) || 0) % 360) + 360) % 360;
  const roundedRot = Math.round(normRot);
  const isRightAngle =
    Math.abs(normRot - roundedRot) < 0.05 &&
    (roundedRot === 0 || roundedRot === 90 || roundedRot === 180 || roundedRot === 270 || roundedRot === 360);
  const cleanRot = isRightAngle ? roundedRot % 360 : normRot;
  const activeCropRot = isCropped && Number.isFinite(cropRotation) && Math.abs(cropRotation) > 0.05 ? cropRotation : 0;
  const isArbitrary = !isRightAngle || activeCropRot !== 0;
  const srcAspect = srcW / Math.max(1, srcH);
  const targetAspect = targetW / Math.max(1, targetH);

  if (isArbitrary) {
    const cropRad = (activeCropRot * Math.PI) / 180;
    const rotCropW =
      activeCropRot !== 0
        ? Math.max(2, Math.round(cropW * Math.abs(Math.cos(cropRad)) + cropH * Math.abs(Math.sin(cropRad))))
        : cropW;
    const rotCropH =
      activeCropRot !== 0
        ? Math.max(2, Math.round(cropW * Math.abs(Math.sin(cropRad)) + cropH * Math.abs(Math.cos(cropRad))))
        : cropH;

    let preRotW: number;
    let preRotH: number;
    if (isCropped && cropRect && activeCropRot === 0) {
      const baseW = srcAspect >= targetAspect ? targetW : targetH * srcAspect;
      const baseH = srcAspect >= targetAspect ? targetW / srcAspect : targetH;
      preRotW = Math.max(2, Math.round((baseW * cropRect.width * zoomX) / 2) * 2);
      preRotH = Math.max(2, Math.round((baseH * cropRect.height * zoomY) / 2) * 2);
    } else {
      const fitScale = Math.min(targetW / rotCropW, targetH / rotCropH);
      preRotW = Math.max(2, Math.round((rotCropW * fitScale * zoomX) / 2) * 2);
      preRotH = Math.max(2, Math.round((rotCropH * fitScale * zoomY) / 2) * 2);
    }

    const clipRad = (cleanRot * Math.PI) / 180;
    const rotOverlayW =
      cleanRot !== 0
        ? Math.max(
            2,
            Math.round((preRotW * Math.abs(Math.cos(clipRad)) + preRotH * Math.abs(Math.sin(clipRad))) / 2) * 2,
          )
        : preRotW;
    const rotOverlayH =
      cleanRot !== 0
        ? Math.max(
            2,
            Math.round((preRotW * Math.abs(Math.sin(clipRad)) + preRotH * Math.abs(Math.cos(clipRad))) / 2) * 2,
          )
        : preRotH;

    const rotOverlayX = Math.round((targetW - rotOverlayW) / 2 + actualPosX);
    const rotOverlayY = Math.round((targetH - rotOverlayH) / 2 + actualPosY);
    if (
      Math.min(targetW, rotOverlayX + rotOverlayW) - Math.max(0, rotOverlayX) < 4 ||
      Math.min(targetH, rotOverlayY + rotOverlayH) - Math.max(0, rotOverlayY) < 4
    ) {
      return null;
    }

    const layout: SeamFilterLayout = {
      hflip,
      vflip,
      clipRot: cleanRot,
      cropRotation: activeCropRot,
      isArbitraryRotation: true,
      rotOverlayW,
      rotOverlayH,
      rotOverlayX,
      rotOverlayY,
      scaleW: targetW,
      scaleH: targetH,
      padX: 0,
      padY: 0,
      padBgColor: safeBg,
    };
    if (isCropped) {
      layout.userCrop = { x: cropX, y: cropY, w: cropW, h: cropH };
    }
    return layout;
  }

  const swapAxes = cleanRot === 90 || cleanRot === 270;
  const orientedW = swapAxes ? cropH : cropW;
  const orientedH = swapAxes ? cropW : cropH;
  let preRotW: number;
  let preRotH: number;
  if (isCropped && cropRect) {
    const baseW = srcAspect >= targetAspect ? targetW : targetH * srcAspect;
    const baseH = srcAspect >= targetAspect ? targetW / srcAspect : targetH;
    preRotW = Math.max(2, Math.round((baseW * cropRect.width * zoomX) / 2) * 2);
    preRotH = Math.max(2, Math.round((baseH * cropRect.height * zoomY) / 2) * 2);
  } else {
    const fitScale = Math.min(targetW / srcW, targetH / srcH);
    preRotW = Math.max(2, Math.round((srcW * fitScale * zoomX) / 2) * 2);
    preRotH = Math.max(2, Math.round((srcH * fitScale * zoomY) / 2) * 2);
  }

  const dispW = swapAxes ? preRotH : preRotW;
  const dispH = swapAxes ? preRotW : preRotH;
  const posX = Math.round((targetW - dispW) / 2 + actualPosX);
  const posY = Math.round((targetH - dispH) / 2 + actualPosY);
  const visLeft = Math.max(0, posX);
  const visTop = Math.max(0, posY);
  const visRight = Math.min(targetW, posX + dispW);
  const visBottom = Math.min(targetH, posY + dispH);
  if (visRight - visLeft < 4 || visBottom - visTop < 4) return null;

  const padX = Math.max(0, Math.floor(visLeft / 2) * 2);
  const padY = Math.max(0, Math.floor(visTop / 2) * 2);
  const scaleW = Math.max(2, Math.min(targetW - padX, Math.floor((visRight - padX) / 2) * 2));
  const scaleH = Math.max(2, Math.min(targetH - padY, Math.floor((visBottom - padY) / 2) * 2));
  const hasOverflow =
    padX > posX + 1 || padY > posY + 1 || padX + scaleW < posX + dispW - 1 || padY + scaleH < posY + dispH - 1;

  const layout: SeamFilterLayout = {
    hflip,
    vflip,
    ...(cleanRot !== 0 ? { clipRot: cleanRot } : {}),
    scaleW,
    scaleH,
    padX,
    padY,
    padBgColor: safeBg,
  };
  if (isCropped) {
    layout.userCrop = { x: cropX, y: cropY, w: cropW, h: cropH };
  }
  if (hasOverflow) {
    const ocX = Math.max(0, Math.min(orientedW - 2, Math.floor((((padX - posX) / dispW) * orientedW) / 2) * 2));
    const ocY = Math.max(0, Math.min(orientedH - 2, Math.floor((((padY - posY) / dispH) * orientedH) / 2) * 2));
    const ocW = Math.max(2, Math.min(orientedW - ocX, Math.floor(((scaleW / dispW) * orientedW) / 2) * 2));
    const ocH = Math.max(2, Math.min(orientedH - ocY, Math.floor(((scaleH / dispH) * orientedH) / 2) * 2));
    if (cleanRot === 0 && !hflip && !vflip) {
      layout.combinedCrop = { x: cropX + ocX, y: cropY + ocY, w: ocW, h: ocH };
    } else {
      layout.overflowCrop = { x: ocX, y: ocY, w: ocW, h: ocH };
    }
  }
  return layout;
}

export function buildGlSeamExtractFilter(opts: {
  srcMeta: Pick<VideoProbeMetadata, "displayW" | "displayH"> | null;
  isImg: boolean;
  style?: Record<string, unknown> | null;
  safeW: number;
  safeH: number;
  safeFps: number;
  headPadSec: number;
  safeDur: number;
}): { useFilterComplex: boolean; filterStr: string; speed: number } {
  const style = opts.style ?? {};
  const { isImg, safeW, safeH, safeFps, headPadSec, safeDur } = opts;
  const speed = isImg ? 1 : Math.max(0.05, Number(style.speed) || 1);

  const scaleAll = Number(style.scale ?? 100);
  const scaleX = Number(style.scaleX ?? 100);
  const scaleY = Number(style.scaleY ?? 100);
  const uniform = style.uniformScale !== false;
  const zoomX =
    (uniform
      ? Number.isFinite(scaleAll) ? Math.abs(scaleAll) : 100
      : Number.isFinite(scaleX) ? Math.abs(scaleX) : 100) / 100;
  const zoomY =
    (uniform
      ? Number.isFinite(scaleAll) ? Math.abs(scaleAll) : 100
      : Number.isFinite(scaleY) ? Math.abs(scaleY) : 100) / 100;

  const rawPosX = Number(style.positionX ?? 0);
  const rawPosY = Number(style.positionY ?? 0);
  const actualPosX = Math.round(((Number.isFinite(rawPosX) ? rawPosX : 0) / 100) * safeW);
  const actualPosY = Math.round(((Number.isFinite(rawPosY) ? rawPosY : 0) / 100) * safeH);

  const hflip = Boolean(
    (uniform ? Number.isFinite(scaleAll) && scaleAll < 0 : Number.isFinite(scaleX) && scaleX < 0) ||
      style.mirror ||
      style.isMirrored ||
      style.flipH,
  );
  const vflip = Boolean(
    uniform ? Number.isFinite(scaleAll) && scaleAll < 0 : Number.isFinite(scaleY) && scaleY < 0,
  );
  const rawRot = Number(style.rotate ?? 0);
  const clipRot = (((Number.isFinite(rawRot) ? rawRot : 0) % 360) + 360) % 360;

  const rawCropRect = style.cropRect as Record<string, unknown> | undefined;
  const isCropped = Boolean(
    style.cropEnabled && rawCropRect && Number(rawCropRect.width) > 0 && Number(rawCropRect.height) > 0,
  );
  const cropRect: CropRect | undefined =
    isCropped && rawCropRect
      ? {
          x: Math.max(0, Math.min(0.99, Number(rawCropRect.x) || 0)),
          y: Math.max(0, Math.min(0.99, Number(rawCropRect.y) || 0)),
          width: Math.max(0.01, Math.min(1, Number(rawCropRect.width) || 1)),
          height: Math.max(0.01, Math.min(1, Number(rawCropRect.height) || 1)),
        }
      : undefined;
  const cropRotation = (isCropped && Number(style.cropRotation)) || 0;

  const canvasType = String(style.canvasType || "").toLowerCase();
  const isBlurCanvas = style.canvasEnabled !== false && canvasType === "blur";
  const rawCanvasColor = String(style.canvasColor || "black").trim();
  const padBgColor =
    style.canvasEnabled !== false &&
    canvasType === "color" &&
    (rawCanvasColor.toLowerCase() === "black" ||
      rawCanvasColor.toLowerCase() === "white" ||
      /^#[0-9a-fA-F]{6}$/.test(rawCanvasColor))
      ? rawCanvasColor
      : "black";

  const adjustParts = buildAdjustFilterParts(style);

  const canvasBlur: CanvasBlurSpec | undefined = isBlurCanvas
    ? (() => {
        const smallW = Math.max(2, Math.round(safeW / 4 / 2) * 2);
        const smallH = Math.max(2, Math.round(safeH / 4 / 2) * 2);
        const sigma = resolveBlurSigma(Number(style.canvasBlurLevel) || 2, safeH);
        return {
          smallW,
          smallH,
          smallZoomW: Math.max(2, Math.round((smallW * 1.12) / 2) * 2),
          smallZoomH: Math.max(2, Math.round((smallH * 1.12) / 2) * 2),
          fastSigma: Math.max(1, Math.round(sigma / 4)),
        };
      })()
    : undefined;

  const layout =
    opts.srcMeta && opts.srcMeta.displayW > 0 && opts.srcMeta.displayH > 0
      ? computeLayout({
          srcW: opts.srcMeta.displayW,
          srcH: opts.srcMeta.displayH,
          targetW: safeW,
          targetH: safeH,
          isCropped,
          cropRect,
          zoomX,
          zoomY,
          actualPosX,
          actualPosY,
          hflip,
          vflip,
          clipRot,
          cropRotation,
          padBgColor,
        })
      : null;

  const preFilters: string[] = [];
  if (!isImg) {
    preFilters.push(Math.abs(speed - 1) > 0.001 ? `setpts=(1/${speed})*(PTS-STARTPTS)` : "setpts=PTS-STARTPTS");
    preFilters.push(`fps=${safeFps}`);
  }

  const postFilters: string[] = [];
  if (!isImg) {
    if (headPadSec > 0.01) {
      postFilters.push(`tpad=start_duration=${headPadSec.toFixed(3)}:start_mode=clone`);
    }
    postFilters.push("tpad=stop_duration=0.500:stop_mode=clone");
  }
  postFilters.push("setsar=1");

  if (!isBlurCanvas && !layout?.isArbitraryRotation) {
    const simple = [...preFilters];
    if (layout) {
      if (layout.combinedCrop) {
        simple.push(formatCropFilter(layout.combinedCrop));
      } else {
        if (layout.userCrop) simple.push(formatCropFilter(layout.userCrop));
        pushOrientationFilters(simple, layout.clipRot || 0, layout.hflip, layout.vflip);
        if (layout.overflowCrop) simple.push(formatCropFilter(layout.overflowCrop));
      }
      if (adjustParts.length > 0) simple.push(...adjustParts);
      simple.push(`scale=${layout.scaleW}:${layout.scaleH}:flags=fast_bilinear`);
      if (layout.scaleW !== safeW || layout.scaleH !== safeH || layout.padX !== 0 || layout.padY !== 0) {
        simple.push(`pad=${safeW}:${safeH}:${layout.padX}:${layout.padY}:${layout.padBgColor}`);
      }
    } else {
      if (isCropped && cropRect) {
        simple.push(
          `crop=w='trunc(iw*${cropRect.width}/2)*2':h='trunc(ih*${cropRect.height}/2)*2':x='trunc(iw*${cropRect.x}/2)*2':y='trunc(ih*${cropRect.y}/2)*2'`,
        );
      }
      pushOrientationFilters(simple, Math.round(clipRot), hflip, vflip);
      if (adjustParts.length > 0) simple.push(...adjustParts);
      simple.push(
        `scale=${safeW}:${safeH}:force_original_aspect_ratio=decrease:flags=fast_bilinear`,
        `pad=${safeW}:${safeH}:(ow-iw)/2:(oh-ih)/2:${padBgColor}`,
      );
    }
    simple.push(...postFilters);
    return { useFilterComplex: false, filterStr: simple.join(","), speed };
  }

  const graph: string[] = [];
  const inLabel = preFilters.length > 0 ? "[s_in]" : "[0:v]";
  if (preFilters.length > 0) {
    graph.push(`[0:v]${preFilters.join(",")}[s_in]`);
  }

  if (isBlurCanvas && canvasBlur) {
    graph.push(`${inLabel}split=2[s_bg_in][s_fg_in]`);
    const bgParts: string[] = [];
    const bgRot = layout?.clipRot ?? clipRot;
    if (bgRot === 90) bgParts.push("transpose=1");
    else if (bgRot === 270) bgParts.push("transpose=2");
    bgParts.push(
      `scale=${canvasBlur.smallZoomW}:${canvasBlur.smallZoomH}:force_original_aspect_ratio=increase:flags=fast_bilinear`,
      `crop=${canvasBlur.smallW}:${canvasBlur.smallH}`,
    );
    if (bgRot === 180) bgParts.push("hflip", "vflip");
    if (hflip) bgParts.push("hflip");
    if (vflip) bgParts.push("vflip");
    bgParts.push(`gblur=sigma=${canvasBlur.fastSigma}`, `scale=${safeW}:${safeH}:flags=bicubic`);
    graph.push(`[s_bg_in]${bgParts.join(",")}[s_bg]`);
  } else {
    const bgDur = isImg ? 0.1 : Math.max(0.2, safeDur + 0.6);
    graph.push(`color=c=${padBgColor}:s=${safeW}x${safeH}:r=${safeFps}:d=${bgDur.toFixed(3)}[s_bg]`);
  }

  const fgInLabel = isBlurCanvas && canvasBlur ? "[s_fg_in]" : inLabel;
  const fgParts: string[] = [];
  const postStr = postFilters.length > 0 ? `,${postFilters.join(",")}` : "";

  if (layout?.isArbitraryRotation) {
    if (layout.userCrop) fgParts.push(formatCropFilter(layout.userCrop));
    if (adjustParts.length > 0) fgParts.push(...adjustParts);
    fgParts.push("format=yuva420p");
    const cRot = layout.cropRotation || 0;
    const mRot = layout.clipRot || 0;
    if (cRot !== 0) fgParts.push(`rotate=${((cRot * Math.PI) / 180).toFixed(6)}:ow='rotw(iw)':oh='roth(ih)':c=0x00000000`);
    if (mRot !== 0) fgParts.push(`rotate=${((mRot * Math.PI) / 180).toFixed(6)}:ow='rotw(iw)':oh='roth(ih)':c=0x00000000`);
    if (layout.hflip) fgParts.push("hflip");
    if (layout.vflip) fgParts.push("vflip");
    fgParts.push(`scale=${layout.rotOverlayW ?? safeW}:${layout.rotOverlayH ?? safeH}:flags=fast_bilinear`);
    graph.push(`${fgInLabel}${fgParts.join(",")}[s_fg]`);
    graph.push(`[s_bg][s_fg]overlay=x=${layout.rotOverlayX ?? 0}:y=${layout.rotOverlayY ?? 0}:shortest=1${postStr}[vout]`);
  } else if (layout) {
    if (layout.combinedCrop) {
      fgParts.push(formatCropFilter(layout.combinedCrop));
    } else {
      if (layout.userCrop) fgParts.push(formatCropFilter(layout.userCrop));
      pushOrientationFilters(fgParts, layout.clipRot || 0, layout.hflip, layout.vflip);
      if (layout.overflowCrop) fgParts.push(formatCropFilter(layout.overflowCrop));
    }
    if (adjustParts.length > 0) fgParts.push(...adjustParts);
    fgParts.push(`scale=${layout.scaleW}:${layout.scaleH}:flags=fast_bilinear`);
    graph.push(`${fgInLabel}${fgParts.join(",")}[s_fg]`);
    graph.push(`[s_bg][s_fg]overlay=x=${layout.padX}:y=${layout.padY}:shortest=1${postStr}[vout]`);
  } else {
    if (isCropped && cropRect) {
      fgParts.push(
        `crop=w='trunc(iw*${cropRect.width}/2)*2':h='trunc(ih*${cropRect.height}/2)*2':x='trunc(iw*${cropRect.x}/2)*2':y='trunc(ih*${cropRect.y}/2)*2'`,
      );
    }
    pushOrientationFilters(fgParts, Math.round(clipRot), hflip, vflip);
    if (adjustParts.length > 0) fgParts.push(...adjustParts);
    fgParts.push(`scale=${safeW}:${safeH}:force_original_aspect_ratio=decrease:flags=fast_bilinear`);
    graph.push(`${fgInLabel}${fgParts.join(",")}[s_fg]`);
    graph.push(`[s_bg][s_fg]overlay=(W-w)/2:(H-h)/2:shortest=1${postStr}[vout]`);
  }

  return { useFilterComplex: true, filterStr: graph.join(";"), speed };
}
