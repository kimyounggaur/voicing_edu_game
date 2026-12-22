import type { Finger } from "@/lib/fingers";
import type { KeyName } from "@/lib/music";
import type { RoundState } from "@/lib/round";
import type { Cue } from "@/lib/stage/stageCues";
import type { StageBox } from "@/lib/stage/stageFrame";
import type { StageView } from "@/lib/stage/stageView";
import type { Level } from "@/lib/stage/quality";

export type DrawLevel = Exclude<Level, "flat">;
export interface Point { x: number; y: number }
export interface EnsembleOptions {
  /** 모델 파일의 글. 받는 일은 무대를 세우기 전에 따로 시작한다. */
  model: Promise<string>;
  box: StageBox; totalBars: number; key: KeyName; calm: boolean; flare: number; level: DrawLevel;
  step: () => Promise<void>; onLost: () => void;
}
export interface EnsembleFrame {
  cues: Cue[]; view: StageView; fingers: readonly Finger[]; beatSec: number; combo: number; level: number;
  /** 이음이나 놓침이 새로 생긴 장면에만 넣는다. LP의 홈을 다시 새긴다. */
  record?: Pick<RoundState, "catches" | "misses">;
}
export interface EnsembleHandle {
  readonly gpu: string;
  layout(box: StageBox): void;
  setLevel(level: DrawLevel): void;
  setCalm(calm: boolean): void;
  touch(midi: number, now: number): void;
  anchors(): { pop: Point; gate: Point };
  frame(now: number, dt: number, input: EnsembleFrame, paint: boolean): void;
  probe(midi: number): Point;
  info(): { calls: number; triangles: number; geometries: number; textures: number };
  dispose(): void;
}
export function mountEnsemble(host: HTMLElement, options: EnsembleOptions): Promise<EnsembleHandle>;
