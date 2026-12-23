export interface RectangleLike {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WindowLayout {
  x: number;
  y: number;
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
  restoredX: number;
  restoredY: number;
  restoredWidth: number;
  restoredHeight: number;
}

export function computeWindowLayout(workArea: RectangleLike): WindowLayout {
  const minWidth = Math.min(1024, Math.max(800, Math.floor(workArea.width * 0.72)));
  const minHeight = Math.min(640, Math.max(520, Math.floor(workArea.height * 0.72)));
  const restoredWidth = Math.min(1440, Math.max(minWidth, Math.round(workArea.width * 0.84)));
  const restoredHeight = Math.min(900, Math.max(minHeight, Math.round(workArea.height * 0.84)));
  const restoredX = workArea.x + Math.round((workArea.width - restoredWidth) / 2);
  const restoredY = workArea.y + Math.round((workArea.height - restoredHeight) / 2);

  return {
    x: workArea.x,
    y: workArea.y,
    width: workArea.width,
    height: workArea.height,
    minWidth,
    minHeight,
    restoredX,
    restoredY,
    restoredWidth,
    restoredHeight,
  };
}
