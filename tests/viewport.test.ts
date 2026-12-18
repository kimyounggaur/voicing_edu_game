import { describe, expect, it } from "vitest";
import { logicalViewport } from "@/lib/viewport";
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
