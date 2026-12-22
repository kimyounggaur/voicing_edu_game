/**
 * 화면이 받을 사건. 소리 길목을 지나는 호출을 같은 시각과 함께 한 벌 더 적고, 판 상태의 앞뒤를 견주어 나머지를 만든다.
 * 규칙을 정하지 않는다. 규칙이 이미 정한 것을 옮겨 적을 뿐이다.
 */
import { CONFIG } from "@/lib/config";
import type { GameAudioPort } from "@/lib/gameDriver";
import { CHORDS_BY_ID, type Hand, type KeyName } from "@/lib/music";
import type { RoundState } from "@/lib/round";
import type { BandWatch } from "./bandWatch";

export type Cue =
  | { type: "count"; at: number; index: number }
  | { type: "bass"; at: number; beat: number; midi: number }
  | { type: "hat" | "ride"; at: number; beat: number }
  | { type: "comp"; at: number; beat: number; notes: readonly number[] }
  | { type: "chord"; at: number; kind: "catch" | "revoice"; notes: readonly number[] }
  | { type: "catch"; at: number; occurrence: number; hand: Hand; held: [boolean, boolean, boolean]; first: boolean; onTime: boolean; shortest: boolean; points: number }
  | { type: "miss"; at: number; occurrence: number; suggested: Hand }
  | { type: "stage"; at: number; from: number; to: number }
  | { type: "key"; at: number; key: KeyName };

export const stageIndex = (combo: number): number => CONFIG.stages.reduce((s, x, i) => (combo >= x.minCombo ? i : s), 0);

/** 시각이 된 것만 차례대로 꺼낸다. 아직 울리지 않은 것은 소리와 함께 취소된다. */
export class CueQueue {
  private items: Cue[] = [];
  push(cue: Cue) { this.items.push(cue); }
  due(now: number): Cue[] {
    const out = this.items.filter((c) => c.at <= now);
    if (out.length) this.items = this.items.filter((c) => c.at > now);
    return out.sort((a, b) => a.at - b.at);
  }
  cancelAfter(now: number) { this.items = this.items.filter((c) => c.at <= now); }
  get size() { return this.items.length; }
}

/** 소리 길목에 갈래 하나를 낸다. 원래 길목의 답은 그대로 돌려준다. watch를 주면 밴드가 박을 지키는지도 적는다. */
export function tee(port: GameAudioPort, queue: CueQueue, now: () => number, watch?: Pick<BandWatch, "add" | "reset">): GameAudioPort {
  return {
    count: (at, index) => { queue.push({ type: "count", at, index }); port.count(at, index); },
    chord: (notes, at, kind) => { queue.push({ type: "chord", at, kind, notes: [...notes] }); return port.chord(notes, at, kind); },
    band: (event) => {
      watch?.add(event, event.at - now());
      if (event.kind === "bass") queue.push({ type: "bass", at: event.at, beat: event.beat, midi: event.midi });
      else if (event.kind === "comp") queue.push({ type: "comp", at: event.at, beat: event.beat, notes: [...event.notes] });
      else queue.push({ type: event.kind, at: event.at, beat: event.beat });
      port.band(event);
    },
    signal: (kind, at) => port.signal(kind, at),
    cancel: () => { queue.cancelAfter(now()); watch?.reset(); port.cancel(); },
  };
}

/** 두 상태 사이에 일어난 일. 몇 단계를 한꺼번에 건너뛰어도 빠뜨리지 않는다. */
export function diffCues(prev: RoundState, next: RoundState, at: number): Cue[] {
  const out: Cue[] = [];
  let key = prev.voicedChord?.key ?? null;
  for (const r of next.catches.slice(prev.catches.length)) {
    const chord = CHORDS_BY_ID.get(r.chordId)!;
    out.push({
      type: "catch", at, occurrence: r.occurrence, hand: r.hand, first: !r.fromHand, onTime: r.onTime, points: r.points,
      held: r.hand.map((m) => Boolean(r.fromHand?.includes(m))) as [boolean, boolean, boolean],
      shortest: Boolean(r.fromHand) && r.onTime && r.cost === r.par,
    });
    if (chord.key !== key) { key = chord.key; out.push({ type: "key", at, key }); }
  }
  for (const m of next.misses.slice(prev.misses.length)) out.push({ type: "miss", at, occurrence: m.occurrence, suggested: m.suggested });
  const from = stageIndex(prev.tally.combo), to = stageIndex(next.tally.combo);
  if (from !== to) out.push({ type: "stage", at, from, to });
  return out;
}
