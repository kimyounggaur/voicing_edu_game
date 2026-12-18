import { describe, expect, it } from "vitest";
import { accuracy, barsForChord, pointsForCatch, stageForCombo, unlocksNextKey } from "@/lib/score";

describe("마디·제때·최단 점수",()=>{
  it("콤보 경계의 마디수, I 두 배",()=>{
    expect([0,4,5,9,10,19,20].map(n=>[barsForChord(stageForCombo(n),"ii"),barsForChord(stageForCombo(n),"I"),stageForCombo(n).multiplier])).toEqual([[2,4,1],[2,4,1],[1,2,2],[1,2,2],[1,2,3],[1,2,3],[1,2,4]]);
  });
  it("발급 시점의 배수, 첫 코드와 늦게 성공은 최단 보너스 제외",()=>{
    expect(pointsForCatch(stageForCombo(0),true,true,true)).toBe(100);
    expect(pointsForCatch(stageForCombo(4),true,true)).toBe(150);
    expect(pointsForCatch(stageForCombo(5),true,true)).toBe(300);
    expect(pointsForCatch(stageForCombo(10),true,false)).toBe(300);
    expect(pointsForCatch(stageForCombo(20),false,true)).toBe(0);
  });
  it("실험용 고정 길이 1/2마디와 I의 두 배",()=>{
    for(const stage of [stageForCombo(0),stageForCombo(5),stageForCombo(20)]){
      expect(barsForChord(stage,"V",1)).toBe(1);
      expect(barsForChord(stage,"I",1)).toBe(2);
      expect(barsForChord(stage,"V",2)).toBe(2);
      expect(barsForChord(stage,"I",2)).toBe(4);
    }
  });
  it("새 출현 대비 제때 비율이 80% 이상이면 다음 조를 열 수 있다",()=>{
    expect(accuracy({onTime:8,passed:10})).toBe(.8);
    expect(unlocksNextKey({onTime:8,passed:10})).toBe(true);
    expect(unlocksNextKey({onTime:7,passed:10})).toBe(false);
    expect(accuracy({onTime:0,passed:0})).toBe(0);
    expect(unlocksNextKey({onTime:0,passed:0})).toBe(false);
  });
  it("발급 후 콤보가 바뀌어도 기존 단계는 고정된 설정 값",()=>{
    const issued=Object.freeze(stageForCombo(4));
    expect(stageForCombo(5).multiplier).toBe(2);
    expect(pointsForCatch(issued,true,true)).toBe(150);
    expect(pointsForCatch(issued,true,false)).toBe(100);
    expect(pointsForCatch(issued,false,false)).toBe(0);
  });
});
