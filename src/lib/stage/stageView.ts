/**
 * 판의 상태를 무대의 자리로 바꾼다. 읽기만 하고, 화면도 three도 모른다.
 * 단위는 모두 박이다. 문은 건반 앞에 그은 선이고, away가 0이면 유리판이 문에 닿은 것이다.
 */
import type { BeatTimeline } from "@/lib/clock";
import type { Degree, KeyName } from "@/lib/music";
import type { Phase, RoundState } from "@/lib/round";
import { barsForChord, stageForCombo } from "@/lib/score";

export const BEATS = 4;
/** 무대에 늘 세워 두는 이름의 수와, 멀리 있는 유리판이 서서 기다리는 자리(박). */
export const SIGNS_AHEAD = 3;
export const PARK_BEATS = 11;

export type SignState = "next" | "read" | "wait";
export interface Sign {
  occurrence: number;
  name: string;
  key: KeyName;
  degree: Degree;
  /** 문까지 남은 박. 읽는 창 안에서는 0보다 조금 작아진다. */
  away: number;
  state: SignState;
  /** 앞 코드와 조가 달라지는 첫 유리판. 조 이름표를 단다. */
  opensKey: boolean;
}
export interface StageView {
  phase: Phase;
  /** 판의 처음을 0으로 둔 박. 마디줄은 4의 배수에 있다. 넷 세기에서는 음수에서 시작한다. */
  flow: number;
  /** 지금 몇째 박(0~3). 시간이 흐르지 않으면 null. */
  beat: number | null;
  /** 넷 세기에서 1~4, 아니면 0. */
  count: number;
  /** 가까운 것부터. 이미 울리는 코드는 넣지 않는다. */
  signs: Sign[];
  waiting: boolean;
  /** 판이 끝날 때까지 남은 박. */
  endAway: number;
  totalBars: number;
}

export function stageView(state: RoundState, timeline: BeatTimeline, now: number): StageView {
  const { phase, current, totalBars } = state;
  const running = timeline.running && (phase === "playing" || phase === "countIn");
  const total = totalBars * BEATS;
  const flow = running ? (now - timeline.barAt(0)) / timeline.beatSec
    : phase === "ended" ? total
    : phase === "paused" && state.resumeBar !== null ? (state.resumeBar - 1) * BEATS
    : -BEATS;
  const fixed = state.bars === "auto" ? undefined : state.bars;
  const signs: Sign[] = [];
  let lastKey: KeyName | null = state.voicedChord?.key ?? null;
  // at: 유리판이 문에 닿는 박. 기다리는 동안에는 문에 붙어 서 있으므로 지금 박에서 센다.
  // spare: 다시 잡을 수 있는 다음 마디줄까지 남은 박. 그때 이어도 판이 끝난 뒤에 올 코드는 세우지 않는다.
  let at = 0, spare = 0, combo = state.tally.combo, occurrence = 1;
  const add = (id: number, chord: { name: string; key: KeyName; degree: Degree }, away: number, kind: SignState) => {
    signs.push({ occurrence: id, name: chord.name, key: chord.key, degree: chord.degree, away, state: kind, opensKey: chord.key !== lastKey });
    lastKey = chord.key;
  };
  if (current) {
    occurrence = current.occurrence + 1;
    if (current.caught) {
      at = ((current.playingFromBar ?? current.issuedBar) + current.bars) * BEATS;
      lastKey = current.chord.key;
    } else if (current.missed) {
      // 놓친 코드는 문에서 기다린다. 다시 잡으면 콤보 0의 길이로 울리므로 뒤의 것도 그 길이만큼 떨어져 선다. (콤보는 놓친 순간 이미 0이다)
      add(current.occurrence, current.chord, 0, "wait");
      at = flow + barsForChord(stageForCombo(0), current.chord.degree, fixed) * BEATS;
      spare = Math.ceil(flow / BEATS - 1e-9) * BEATS - flow;
    } else {
      const start = current.issuedBar * BEATS;
      add(current.occurrence, current.chord, start - flow, "read");
      at = start + current.bars * BEATS;
      combo += 1;
    }
  }
  // 뒤의 코드는 모두 제때 잡는다고 보고 길이를 어림한다. 놓치면 다시 센다.
  for (const chord of state.picker.queue) {
    if (at + spare >= total - 1e-6 || signs.length >= SIGNS_AHEAD) break;
    add(occurrence, chord, at - flow, "next");
    at += barsForChord(stageForCombo(combo), chord.degree, fixed) * BEATS;
    combo += 1;
    occurrence += 1;
  }
  const position = running ? timeline.position(now) : null;
  return {
    phase, flow, signs, totalBars,
    beat: running ? ((Math.floor(flow + 1e-9) % BEATS) + BEATS) % BEATS : null,
    count: phase === "countIn" && position ? position.count : 0,
    waiting: Boolean(current && current.missed && !current.caught),
    endAway: total - flow,
  };
}

/** 멀리 있는 유리판은 무대 끝에 줄지어 선다. 이름은 늘 보이고, 차례가 오면 걸어 나온다. */
export const parked = (away: number, order: number): number => Math.min(away, PARK_BEATS + order * 0.6);
