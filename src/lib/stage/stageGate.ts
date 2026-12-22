/**
 * 3D로 시작할지, 어떤 화질로 시작할지 한곳에서 정한다.
 * 폰에서 잰 결과로 정할 숫자는 이 파일의 STAGE_AUTO(D3)와 STAGE_FLARE(D5) 둘뿐이다.
 */
import type { Level } from "./quality";

export type StagePref = "auto" | "on" | "off";
export type FlatReason = "setting" | "data" | "device" | "load" | "lost" | "slow";
export interface StageEnv {
  /** 설정의 '그래픽'. 정지 이미지를 고른 사람에게는 3D를 켜지 않는다. */
  art: "auto" | "still";
  saveData: boolean;
  memoryGB: number | null;
  longSide: number;
  /** 앞선 판에서 내려간 화질. 앱을 닫을 때까지 기억한다. */
  carried: Level | null;
}
export interface AutoRule { enabled: boolean; level: Level; minMemoryGB: number; minLongSide: number }
/** '자동'이 켜지는 조건. 정하기 전에는 스스로 켜지 않는다. */
export const STAGE_AUTO: AutoRule = { enabled: false, level: 2, minMemoryGB: 0, minLongSide: 0 };

/** 이은 순간의 번쩍임 세기. 1은 스파이크의 보통, 0.5는 약하게 */
export const STAGE_FLARE = 1;

export type StageStart = { level: Exclude<Level, "flat"> } | { flat: FlatReason };

export function stageStart(pref: StagePref, env: StageEnv, auto: AutoRule = STAGE_AUTO): StageStart {
  if (pref === "off" || env.art === "still") return { flat: "setting" };
  if (pref === "auto") {
    if (!auto.enabled) return { flat: "setting" };
    if (env.saveData) return { flat: "data" };
    if ((env.memoryGB !== null && env.memoryGB < auto.minMemoryGB) || env.longSide < auto.minLongSide) return { flat: "device" };
    if (env.carried === "flat") return { flat: "slow" };
  }
  const level = env.carried === null ? auto.level : env.carried;
  // '켜기'를 고른 사람은 앞 판이 평면으로 끝났어도 가장 가벼운 화질로 다시 해 본다.
  return { level: level === "flat" ? 0 : level };
}
