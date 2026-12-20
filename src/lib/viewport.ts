import { CONFIG } from "./config";
export function logicalViewport(width: number, height: number, coarsePointer: boolean) {
  const rotated = coarsePointer && height > width;
  const w = rotated ? height : width;
  const h = rotated ? width : height;
  return { w, h, rotated, ok: w >= CONFIG.minWidth && h >= CONFIG.minHeight };
}

export function viewportFrame(
  innerWidth: number,
  innerHeight: number,
  coarsePointer: boolean,
  visual?: { width: number; height: number; offsetLeft: number; offsetTop: number; scale: number } | null,
) {
  const unzoomed = Boolean(visual && Math.abs(visual.scale - 1) < 0.01);
  const w = unzoomed ? visual!.width : innerWidth;
  const h = unzoomed ? visual!.height : innerHeight;
  return {
    ...logicalViewport(w, h, coarsePointer),
    x: unzoomed ? visual!.offsetLeft : 0,
    y: unzoomed ? visual!.offsetTop : 0,
  };
}
