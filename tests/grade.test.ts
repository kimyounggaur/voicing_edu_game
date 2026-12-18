import { describe, expect, it } from "vitest";
import { ALL_CHORDS, CHORDS_BY_ID, placements, SHAPES } from "@/lib/music";
import { judge } from "@/lib/grade";

const P = (id: string) => CHORDS_BY_ID.get(id.split("/")[0])!;
const isCorrect = (chord: ReturnType<typeof P>, notes:readonly number[]) => judge(chord,notes).ok;

describe("채점", () => {
  it("Dm7 1-7-3: D3, C4, F4는 정답", () => {
    expect(isCorrect(P("Dm7/173"), [50, 60, 65])).toBe(true);
  });

  it("누른 순서를 바꿔도 정답", () => {
    expect(isCorrect(P("Dm7/173"), [65, 50, 60])).toBe(true);
    expect(isCorrect(P("Dm7/173"), [60, 65, 50])).toBe(true);
  });

  it("옥타브를 옮겨도 정답 (건반 안의 모든 자리)", () => {
    for (const chord of ALL_CHORDS) for(const p of placements(chord)) {
      expect(isCorrect(chord,p.notes)).toBe(true);
    }
  });

  it("한 음이라도 다르면 오답", () => {
    for (const p of ALL_CHORDS) for(const shape of SHAPES) {
      const v = placements(p,shape)[0].notes;
      for (let i = 0; i < 3; i++) {
        for (const d of [-2, -1, 1, 2]) {
          const w = [...v];
          w[i] += d;
          if (new Set(w).size < 3) continue;
          expect(isCorrect(p, w)).toBe(false);
        }
      }
    }
  });

  it("코드만 맞으면 반대 쉘 모양도 정답", () => {
    expect(isCorrect(P("Dm7/137"), placements(P("Dm7"),"173")[0].notes)).toBe(true);
    expect(isCorrect(P("Dm7/173"), placements(P("Dm7"),"137")[0].notes)).toBe(true);
  });

  it("같은 음 이름이어도 루트가 맨 아래가 아니면 오답", () => {
    // F3, C4, D4 : 음은 D, F, C지만 맨 아래가 루트가 아님
    expect(isCorrect(P("Dm7/137"), [53, 60, 62])).toBe(false);
  });

  it("세 음이 아니면 오답", () => {
    expect(isCorrect(P("Dm7/137"), [50, 53])).toBe(false);
    expect(isCorrect(P("Dm7/137"), [50, 53, 60, 62])).toBe(false);
  });

  it("G♭조의 C♭은 B 자리로 판정", () => {
    // A♭m7 1-3-7: A♭3(56), C♭4=B3(59), G♭4(66)
    expect(isCorrect(P("A♭m7/137"), [56, 59, 66])).toBe(true);
  });
});
