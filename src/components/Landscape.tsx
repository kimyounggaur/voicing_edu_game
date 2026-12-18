"use client";
import { useEffect, useState, type ReactNode } from "react";

/**
 * 가로 화면 처리 (설계서 7장, 가정):
 * 폰이 가로면 그대로, 세로면 앱이 화면을 옆으로 90도 돌려서 그림.
 * 폰의 화면 회전 잠금이 켜져 있어도 가로로 보이게 하려는 것.
 */
export function Landscape({ children }: { children: ReactNode }) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const update = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    update();
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    window.visualViewport?.addEventListener("resize", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
      window.visualViewport?.removeEventListener("resize", update);
    };
  }, []);

  if (!size) return null;
  const portrait = size.h > size.w;
  const style: React.CSSProperties = portrait
    ? {
        position: "fixed",
        top: 0,
        left: 0,
        width: size.h,
        height: size.w,
        transformOrigin: "0 0",
        transform: `translateX(${size.w}px) rotate(90deg)`,
      }
    : { position: "fixed", inset: 0, width: size.w, height: size.h };

  return (
    <div style={style} data-rotated={portrait ? "yes" : "no"}>
      {children}
    </div>
  );
}
