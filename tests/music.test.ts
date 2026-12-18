import { describe, expect, it } from "vitest";
import {
  ALL_CHORDS, SHAPES, KEY_ORDER, KEYBOARD_HIGH, KEYBOARD_LOW,
  chordsForKey, isBlackKey, spelledName, placements, KEY_SIGNATURES, scaleForKey, pitchClass, mod, midiFrequency, keyLabel, moveCost, parFor, bestPath, chooseHint, type Hand, roleFor,
} from "@/lib/music";

// 설계서 5장의 코드 표 그대로 (루트, 3음, 7음)
const DOC_TABLE: Record<string, string[]> = {
  C: ["Dm7: D, F, C", "G7: G, B, F", "Cmaj7: C, E, B"],
  F: ["Gm7: G, B♭, F", "C7: C, E, B♭", "Fmaj7: F, A, E"],
  "B♭": ["Cm7: C, E♭, B♭", "F7: F, A, E♭", "B♭maj7: B♭, D, A"],
  "E♭": ["Fm7: F, A♭, E♭", "B♭7: B♭, D, A♭", "E♭maj7: E♭, G, D"],
  "A♭": ["B♭m7: B♭, D♭, A♭", "E♭7: E♭, G, D♭", "A♭maj7: A♭, C, G"],
  "D♭": ["E♭m7: E♭, G♭, D♭", "A♭7: A♭, C, G♭", "D♭maj7: D♭, F, C"],
  "G♭": ["A♭m7: A♭, C♭, G♭", "D♭7: D♭, F, C♭", "G♭maj7: G♭, B♭, F"],
  B: ["C#m7: C#, E, B", "F#7: F#, A#, E", "Bmaj7: B, D#, A#"],
  E: ["F#m7: F#, A, E", "B7: B, D#, A", "Emaj7: E, G#, D#"],
  A: ["Bm7: B, D, A", "E7: E, G#, D", "Amaj7: A, C#, G#"],
  D: ["Em7: E, G, D", "A7: A, C#, G", "Dmaj7: D, F#, C#"],
  G: ["Am7: A, C, G", "D7: D, F#, C", "Gmaj7: G, B, F#"],
};

describe("음악 규칙", () => {
  it("조 순서가 C, F, B♭ … G (4도씩)", () => {
    expect([...KEY_ORDER]).toEqual(["C", "F", "B♭", "E♭", "A♭", "D♭", "G♭", "B", "E", "A", "D", "G"]);
  });

  it("규칙으로 만든 코드가 설계서 5장의 표와 모두 같다", () => {
    for (const key of KEY_ORDER) {
      const got = chordsForKey(key).map(
        (c) => `${c.name}: ${spelledName(c.root)}, ${spelledName(c.third)}, ${spelledName(c.seventh)}`,
      );
      expect(got).toEqual(DOC_TABLE[key]);
    }
  });

  it("36개 코드가 겹치지 않고 문제는 72개", () => {
    expect(ALL_CHORDS).toHaveLength(36);
    expect(new Set(ALL_CHORDS.map((c) => c.id)).size).toBe(36);
    expect(new Set(ALL_CHORDS.flatMap(c=>SHAPES.map(shape=>c.id+"/"+shape))).size).toBe(72);
  });

  it("건반은 C3~E5, 흰 건반 17개와 검은 건반 12개", () => {
    let white = 0, black = 0;
    for (let m = KEYBOARD_LOW; m <= KEYBOARD_HIGH; m++) { if (isBlackKey(m)) black++; else white++; }
    expect([white, black]).toEqual([17, 12]);
  });

  it("모든 정답이 건반 범위 안에 들어온다", () => {
    for (const chord of ALL_CHORDS) for (const shape of SHAPES) {
      const valid=placements(chord,shape);
      expect(valid.length).toBeGreaterThanOrEqual(1);
      for(const {notes:v} of valid){
        expect(v[0]).toBeGreaterThanOrEqual(KEYBOARD_LOW);
        expect(v[2]).toBeLessThanOrEqual(KEYBOARD_HIGH);
      }
    }
  });

  it("가장 넓은 정답은 Bmaj7의 1-7-3 (B3, A#4, D#5)", () => {
    const p = ALL_CHORDS.find((x) => x.id === "Bmaj7")!;
    expect(placements(p,"173")[0].notes).toEqual([59, 70, 75]);
    const maxTop = Math.max(...ALL_CHORDS.flatMap(c=>SHAPES.map(shape=>placements(c,shape)[0].notes[2])));
    expect(maxTop).toBe(75);
  });
});

describe("개정 설계의 자리·음계·최단 경로",()=>{
  it("조표와 장음계의 철자, 반음 위치, 양수 나머지",()=>{
    expect(mod(-1,12)).toBe(11);
    expect(midiFrequency(69)).toBe(440);
    for(const key of KEY_ORDER){
      const scale=scaleForKey(key);
      expect(new Set(scale.map(n=>n.letter)).size).toBe(7);
      expect(scale.map((n,i)=>mod(pitchClass(scale[(i+1)%7])-pitchClass(n),12))).toEqual([2,2,1,2,2,2,1]);
      expect(scale.reduce((sum,n)=>sum+n.accidental,0)).toBe(KEY_SIGNATURES[key]);
      for(const c of chordsForKey(key)){
        expect(mod(pitchClass(c.fifth)-pitchClass(c.root),12)).toBe(7);
      }
    }
  });
  it("96자리: 형별·코드별·E5 상한",()=>{
    const all=ALL_CHORDS.flatMap(c=>placements(c));
    expect(all).toHaveLength(96);
    expect(all.filter(p=>p.shape==="137")).toHaveLength(56);
    expect(all.filter(p=>p.shape==="173")).toHaveLength(40);
    expect(all.filter(p=>p.notes[2]===76)).toHaveLength(6);
    expect([2,3,4].map(n=>ALL_CHORDS.filter(c=>placements(c).length===n).length)).toEqual([16,16,4]);
    expect(placements(chordsForKey("B")[2],"173").map(p=>p.notes)).toEqual([[59,70,75]]);
  });
  it("C♭4와 C♭5의 물리적 건반은 B3와 B4",()=>{
    const c=chordsForKey("G♭")[0];
    expect(keyLabel(59,c)).toBe("C♭4");
    expect(keyLabel(71,c)).toBe("C♭5");
    expect(keyLabel(61,chordsForKey("B")[0])).toBe("C#4");
  });
  it("움직임은 루트 제외, 순서 독립적: 입력 원본 보존",()=>{
    const a=Object.freeze([72,65,62]) as unknown as Hand;
    const b=Object.freeze([55,65,71]) as Hand;
    expect(moveCost(a,b)).toBe(1);
    expect(moveCost(a,b)).toBe(1);
    expect(a).toEqual([72,65,62]);
    expect(moveCost([60,64,71],[61,64,71])).toBe(0);
  });
  it("65개 조 안 이음: 51개는 1칸, 14개는 11칸",()=>{
    const counters=[{1:0,11:0},{1:0,11:0}];
    for(const key of KEY_ORDER){
      const chords=chordsForKey(key);
      for(let i=0;i<2;i++){
        for(const start of placements(chords[i])){
          const {cost,hands}=parFor(start.notes,chords[i+1]);
          expect([1,11]).toContain(cost);
          counters[i][cost as 1|11]++;
          if(cost===1) {
            const target=hands[0];
            const third=start.notes.find(n=>roleFor(chords[i],n)==="3")!;
            const seventh=start.notes.find(n=>roleFor(chords[i],n)==="7")!;
            expect(target.find(n=>roleFor(chords[i+1],n)==="7")).toBe(third);
            expect(target.find(n=>roleFor(chords[i+1],n)==="3")).toBe(seventh-1);
          }
          if(cost===11) expect(placements(chords[i]).some(p=>parFor(p.notes,chords[i+1]).cost===1)).toBe(true);
        }
      }
    }
    expect(counters).toEqual([{1:26,11:7},{1:25,11:7}]);
  });
  it("전체 최소는 매순간 고리를 따르는 대신 동적 계획법으로 계산",()=>{
    expect(bestPath(ALL_CHORDS).cost).toBe(56);
    expect(bestPath([]).cost).toBe(0);
    expect(bestPath([ALL_CHORDS[0]]).cost).toBe(0);
    const best=bestPath(ALL_CHORDS);
    expect(best.hands.slice(1).reduce((sum,h,i)=>sum+moveCost(best.hands[i],h),0)).toBe(best.cost);
  });
  it("모든 동률 정답과 다음 이동이 더 가까운 고리, 첫 손",()=>{
    const [em,a7]=chordsForKey("D");
    const prev:Hand=[48,59,64];
    expect(parFor(prev,em)).toEqual({cost:6,hands:[[52,55,62],[52,62,67]]});
    expect(chooseHint(prev,em,a7)).toEqual([52,62,67]);
    const [dm,g7]=chordsForKey("C");
    expect(chooseHint(null,dm,g7)).toEqual([50,60,65]);
  });
});
