/**
 * 색의 자리. 뜻이 있는 색 넷은 테이프 위(유리판, 빛줄, 고리)에만 쓰고, 조 색 열둘은 공간(벽, 커튼, LP 둘레)에만 쓴다.
 * 두 무리의 색은 서로 닮은 것이 많아 같은 자리에 두면 뜻이 섞인다.
 */
import type { KeyName } from "@/lib/music";
export const MEANING = { root: "#91C9FF", hold: "#73E7C5", move: "#FFB579", error: "#FF978C" } as const;
/** 쉬고 있는 빛줄과 유리판의 테. 옮김의 주황과 헷갈리지 않게 색기를 뺐다. */
export const REST = "#FFF4DF";
export const KEY_LIGHT: Record<KeyName, string> = { C: "#01ceae", F: "#ff8c74", "B♭": "#6fb6fe", "E♭": "#d990ee", "A♭": "#04c6e2", "D♭": "#cab120", "G♭": "#96acff", B: "#f29a39", E: "#5acc81", A: "#fd85a9", D: "#24c0fe", G: "#90c457" };
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export function oklab(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16), r = lin((n >> 16) / 255), g = lin(((n >> 8) & 255) / 255), b = lin((n & 255) / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
/** 두 색의 거리(OKLab, 100배). 작을수록 닮았다. 몇부터 헷갈리는지는 사람 눈으로 정해야 한다. */
export const distance = (a: string, b: string): number => 100 * Math.hypot(...oklab(a).map((v, i) => v - oklab(b)[i]));
