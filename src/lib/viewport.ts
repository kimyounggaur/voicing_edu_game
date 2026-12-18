import { CONFIG } from "./config";
export function logicalViewport(width: number, height: number, coarsePointer: boolean) {
  const rotated = coarsePointer && height > width;
  const w = rotated ? height : width;
  const h = rotated ? width : height;
  return { w, h, rotated, ok: w >= CONFIG.minWidth && h >= CONFIG.minHeight };
}
