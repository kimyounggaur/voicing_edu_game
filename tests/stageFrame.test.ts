import { describe, expect, it } from "vitest";
import { stageBox, toLogical, type Rect } from "@/lib/stage/stageFrame";
import { STAGE_AUTO, stageStart, type AutoRule, type StageEnv } from "@/lib/stage/stageGate";

const rect = (left: number, top: number, width: number, height: number): Rect => ({ left, top, width, height, right: left + width, bottom: top + height });
/** 판 안쪽의 네모를 Landscape.tsx가 하듯 90도 돌려 브라우저가 줄 사각형으로 바꾼다 */
const turned = (l: number, t: number, w: number, h: number, screenW: number) => rect(screenW - t - h, l, h, w);

describe("무대의 자리", () => {
  it("돌린 화면과 바로 선 화면이 같은 자리를 준다", () => {
    const up = stageBox(rect(0, 0, 844, 390), rect(14, 214, 816, 168), rect(17, 217, 810, 162), false)!;
    const side = stageBox(turned(0, 0, 844, 390, 390), turned(14, 214, 816, 168, 390), turned(17, 217, 810, 162, 390), true)!;
    expect(side).toEqual(up);
    expect(up).toMatchObject({ width: 844, height: 214, keysLeft: 17, keysWidth: 810 });
    expect(up.keys).toHaveLength(29);
    expect(up.keys[0]).toMatchObject({ midi: 48, black: false });
    expect(up.keys[0].x).toBeCloseTo(17 + 810 / 34, 9);
    expect(up.keys.at(-1)!.midi).toBe(76);
  });
  it("화면이 밀려 있어도 판의 왼쪽 위를 0으로 본다", () => {
    expect(toLogical(rect(120, 90, 50, 20), rect(100, 40, 600, 300), false)).toEqual({ left: 20, top: 50, width: 50, height: 20 });
  });
  it("아직 자리가 없으면 그리지 않는다", () => {
    expect(stageBox(rect(0, 0, 0, 0), rect(0, 0, 0, 0), rect(0, 0, 0, 0), false)).toBeNull();
    expect(stageBox(rect(0, 0, 844, 390), rect(0, 0, 844, 168), rect(0, 0, 844, 168), false)).toBeNull();
  });
});

describe("3D로 시작할지", () => {
  const env: StageEnv = { art: "auto", saveData: false, memoryGB: 4, longSide: 844, carried: null };
  const open: AutoRule = { enabled: true, level: 2, minMemoryGB: 3, minLongSide: 640 };
  it("정하기 전의 '자동'은 켜지 않는다", () => {
    expect(STAGE_AUTO.enabled).toBe(false);
    expect(stageStart("auto", env)).toEqual({ flat: "setting" });
    expect(stageStart("on", env)).toEqual({ level: 2 });
  });
  it("평면이나 정지 이미지를 고른 사람에게는 켜지 않는다", () => {
    expect(stageStart("off", env, open)).toEqual({ flat: "setting" });
    for (const pref of ["auto", "on"] as const) expect(stageStart(pref, { ...env, art: "still" }, open)).toEqual({ flat: "setting" });
  });
  it("'자동'은 기기를 보고, '3D'는 보지 않는다", () => {
    expect(stageStart("auto", env, open)).toEqual({ level: 2 });
    expect(stageStart("auto", { ...env, saveData: true }, open)).toEqual({ flat: "data" });
    expect(stageStart("auto", { ...env, memoryGB: 2 }, open)).toEqual({ flat: "device" });
    expect(stageStart("auto", { ...env, memoryGB: null }, open)).toEqual({ level: 2 });
    expect(stageStart("auto", { ...env, longSide: 600 }, open)).toEqual({ flat: "device" });
    expect(stageStart("on", { ...env, saveData: true, memoryGB: 1, longSide: 568 }, open)).toEqual({ level: 2 });
  });
  it("앞 판에서 내려간 화질을 이어받는다", () => {
    expect(stageStart("auto", { ...env, carried: 0 }, open)).toEqual({ level: 0 });
    expect(stageStart("auto", { ...env, carried: "flat" }, open)).toEqual({ flat: "slow" });
    expect(stageStart("on", { ...env, carried: "flat" }, open)).toEqual({ level: 0 });
  });
});
