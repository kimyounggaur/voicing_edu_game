"use client";
import { useEffect, useState, type ReactNode } from "react";
import { T } from "@/lib/strings";
import { logicalViewport } from "@/lib/viewport";

export function Landscape({ children }: { children: ReactNode }) {
  const [size, setSize] = useState<{ w: number; h: number; rotated: boolean; ok: boolean; x: number; y: number } | null>(null);
  useEffect(() => {
    const touch = window.matchMedia("(pointer: coarse)");
    const update = () => {
      const vv = window.visualViewport;
      // Pinch zoom remains usable on non-keyboard screens. Logical layout uses
      // physical CSS viewport rather than the zoomed subsection.
      const w = vv && vv.scale === 1 ? vv.width : window.innerWidth;
      const h = vv && vv.scale === 1 ? vv.height : window.innerHeight;
      setSize({ ...logicalViewport(w,h,touch.matches), x: vv?.offsetLeft ?? 0, y: vv?.offsetTop ?? 0 });
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    window.visualViewport?.addEventListener("resize", update);
    window.visualViewport?.addEventListener("scroll", update);
    touch.addEventListener("change", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
      window.visualViewport?.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("scroll", update);
      touch.removeEventListener("change", update);
    };
  }, []);
  const ok = size?.ok;
  useEffect(() => { if (ok === false) window.dispatchEvent(new Event("voicing-pause")); }, [ok]);
  if (!size) return <div className="safe">{T.loading}</div>;
  return <div className="logical-viewport" data-rotated={size.rotated ? "yes" : "no"}
    style={{ position: "fixed", top: size.y, left: size.x, width: size.w, height: size.h,
      transformOrigin: "0 0", transform: size.rotated ? `translateX(${size.h}px) rotate(90deg)` : undefined }}>
    <div className="h-full w-full" inert={!size.ok}>{children}</div>
    {!size.ok && <div role="alert" className="absolute inset-0 z-50 flex items-center justify-center bg-[var(--ink)] p-5 text-center">
      <div><h1 className="text-xl font-bold">{T.rotateHint}</h1><p className="mt-2">{T.sizeHint}</p><p className="mt-2 text-sm text-[var(--muted)]">{Math.floor(size.w)} × {Math.floor(size.h)}</p></div>
    </div>}
  </div>;
}
