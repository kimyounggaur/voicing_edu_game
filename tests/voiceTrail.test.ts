import { describe, expect, it } from "vitest";
import { ALL_CHORDS, moveCost, placements, type Hand } from "@/lib/music";
import type { CatchRecord } from "@/lib/round";
import { trailHands, voiceTrail } from "@/lib/voiceTrail";

const record = (hand: Hand, fromHand: Hand | null) => ({ hand, fromHand }) as CatchRecord;
const tones = (hands: Hand[], step: number) => voiceTrail(hands).lines.filter((l) => l.step === step).map((l) => `${l.from}-${l.to} ${l.tone}`);

describe("이음 길", () => {
  it("ii–V–I에서 민트와 주황이 자리를 바꾼다", () => {
    const hands: Hand[] = [[62, 65, 72], [55, 65, 71], [60, 64, 71]];
    expect(tones(hands, 0)).toEqual(["62-55 root", "65-65 hold", "72-71 move"]);
    expect(tones(hands, 1)).toEqual(["55-60 root", "65-64 move", "71-71 hold"]);
    expect(voiceTrail(hands).dots.filter((d) => d.step === 0).map((d) => d.tone)).toEqual(["root", "rest", "rest"]);
  });

  it("남은 손가락이 다른 성부가 되어도 곧은 줄로 잇는다", () => {
    // Dm7 D4 F4 C5 → G7 G3 B3 F4: 가운데 있던 F4가 맨 위가 된다
    expect(tones([[62, 65, 72], [55, 59, 65]], 0)).toEqual(["62-55 root", "72-59 move", "65-65 hold"]);
  });

  it("다시 짚은 코드는 마지막으로 남긴 손에서 이어진다", () => {
    const catches = [record([60, 64, 71], null), record([62, 65, 72], [48, 59, 64])];
    expect(trailHands({ catches, voicedHand: [50, 60, 65] })).toEqual([[48, 59, 64], [50, 60, 65]]);
    expect(trailHands({ catches: catches.slice(0, 1), voicedHand: [48, 59, 64] })).toEqual([[48, 59, 64]]);
    expect(trailHands({ catches: [], voicedHand: null })).toEqual([]);
  });

  it("모든 이음에서 민트는 곧고 주황은 꺾인다", () => {
    let links = 0;
    for (const a of ALL_CHORDS) for (const b of ALL_CHORDS) if (a.id !== b.id) for (const p of placements(a)) for (const q of placements(b)) {
      const { lines } = voiceTrail([p.notes, q.notes]);
      expect(lines.map((l) => l.to)).toEqual([...q.notes]);
      expect(lines.map((l) => l.from).sort((x, y) => x - y)).toEqual([...p.notes]);
      expect(lines[0].tone).toBe("root");
      for (const l of lines.slice(1)) expect(l.tone).toBe(l.from === l.to ? "hold" : "move");
      if (moveCost(p.notes, q.notes) === 1) expect(lines.slice(1).map((l) => l.tone).sort()).toEqual(["hold", "move"]);
      links += 1;
    }
    expect(links).toBeGreaterThan(8000);
  });
});
