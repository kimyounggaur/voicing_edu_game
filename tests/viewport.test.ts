import { describe, expect, it } from "vitest";
import { logicalViewport, viewportFrame } from "@/lib/viewport";
describe("logical viewport", () => {
  it("accepts exactly 560 × 320", () => expect(logicalViewport(560,320,false)).toEqual({w:560,h:320,rotated:false,ok:true}));
  it("rotates only coarse portrait", () => {
    expect(logicalViewport(390,844,true)).toEqual({w:844,h:390,rotated:true,ok:true});
    expect(logicalViewport(390,844,false)).toEqual({w:390,h:844,rotated:false,ok:false});
  });
  it("blocks both independent undersize dimensions",()=>{
    expect(logicalViewport(559,320,false).ok).toBe(false);
    expect(logicalViewport(560,319,false).ok).toBe(false);
  });
});
describe("viewport frame", () => {
  it("uses visual viewport size and offset when unzoomed", () => {
    expect(viewportFrame(1000, 600, false, { width: 960, height: 540, offsetLeft: 12, offsetTop: 20, scale: 1 }))
      .toEqual({ w: 960, h: 540, rotated: false, ok: true, x: 12, y: 20 });
  });
  it("keeps layout viewport and zeroes offset while pinch-zoomed", () => {
    expect(viewportFrame(1000, 600, false, { width: 500, height: 300, offsetLeft: 240, offsetTop: 150, scale: 2 }))
      .toEqual({ w: 1000, h: 600, rotated: false, ok: true, x: 0, y: 0 });
  });
});
