import { CONFIG } from "@/lib/config";
import { GameDriver, silentGameAudio, type GameAudioPort } from "@/lib/gameDriver";
import { createRound, type RoundState } from "@/lib/round";
import { buildPicker } from "@/lib/picker";
import { KEY_ORDER, placements, moveCost, type KeyName } from "@/lib/music";
export const rng = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
export interface Opt {
  seed: number;
  keys?: number;
  seconds?: number;
  tempo?: number;
  bars?: "auto" | 1 | 2;
  pMiss?: number;
  pLate?: number;
  pRevoice?: number;
  pPause?: number;
  pNoise?: number;
  dt?: [number, number];
  port?: (now: () => number) => GameAudioPort;
}
/** 무작위 연주자: 제때, 창 안에서 늦게, 놓침, 다시 짚기, 일시정지, 헛손질을 섞는다 */
export function play(o: Opt, watch: (d: GameDriver, now: number, act: string) => void) {
  const r = rng(o.seed),
    keys = KEY_ORDER.slice(0, o.keys ?? 1 + Math.floor(r() * 12)) as KeyName[];
  let t = 10 + r() * 50;
  const clock = { nowSec: () => t };
  const picker = buildPicker({ unlockedCount: 12, learnedKeys: keys, seed: Math.floor(r() * 4294967296) });
  const port = o.port ? o.port(() => t) : silentGameAudio;
  const d = new GameDriver(
    createRound(picker, { roundId: "sim", roundSeconds: o.seconds ?? CONFIG.roundSeconds, tempo: o.tempo, bars: o.bars }),
    clock,
    port,
    () => {},
  );
  let plan: { occ: number; at: number; kind: string } | null = null,
    pausedAt = 0,
    steps = 0;
  watch(d, t, "start");
  const [lo, hi] = o.dt ?? [0.008, 0.045];
  const nearest = (st: RoundState, ch: RoundState["picker"]["queue"][number]) => {
    const all = placements(ch).map((p) => p.notes);
    if (!st.voicedHand) return all[Math.floor(r() * all.length)];
    return r() < 0.8
      ? all.reduce((a, b) => (moveCost(st.voicedHand!, b) < moveCost(st.voicedHand!, a) ? b : a))
      : all[Math.floor(r() * all.length)];
  };
  while (d.state.phase !== "ended" && steps++ < 400000) {
    t += lo + r() * (hi - lo);
    const st = d.state,
      tl = d.timeline;
    let act = "";
    if (st.phase === "paused") {
      if (t > pausedAt + 0.4) {
        d.resume();
        act = "resume";
      }
      watch(d, t, act);
      continue;
    }
    if (st.phase === "ready") {
      d.hand(nearest(st, st.picker.queue[0]));
      act = "hand";
      watch(d, t, act);
      continue;
    }
    if (r() < (o.pPause ?? 0.0004)) {
      d.pause();
      pausedAt = t;
      act = "pause";
      watch(d, t, act);
      continue;
    }
    const cur = st.current;
    if (cur) {
      const occ = cur.caught ? cur.occurrence + 1 : cur.occurrence;
      if (cur.caught && (!plan || plan.occ !== occ)) {
        const T = tl.barAt((cur.playingFromBar ?? 0) + cur.bars),
          x = r(),
          miss = o.pMiss ?? 0.12,
          late = o.pLate ?? 0.12;
        plan = {
          occ,
          kind: x < miss ? "miss" : x < miss + late ? "grace" : "time",
          at: x < miss ? Infinity : x < miss + late ? T + r() * 0.14 : T - 0.12 - r() * 1.8,
        };
      }
      if (!cur.caught && cur.missed && (!plan || plan.occ !== occ || plan.at === Infinity))
        plan = { occ, kind: "late", at: tl.barAt(st.bar + 1 + (r() < 0.3 ? 1 : 0)) - r() * 1.2 };
      if (plan && plan.occ === occ && t >= plan.at) {
        const target = cur.caught ? st.picker.queue[0] : cur.chord;
        if (target) {
          d.hand(nearest(st, target));
          act = "hand";
        }
        plan = { ...plan, at: Infinity, occ: plan.occ, kind: "done" };
        if (d.state.current && !d.state.current.caught && d.state.current.missed) plan = null;
      } else if (cur.caught && r() < (o.pRevoice ?? 0.002)) {
        const all = placements(cur.chord);
        d.hand(all[Math.floor(r() * all.length)].notes);
        act = "revoice";
      } else if (r() < (o.pNoise ?? 0.002)) {
        d.hand([48 + Math.floor(r() * 29), 48 + Math.floor(r() * 29)].filter((v, i, a) => a.indexOf(v) === i));
        act = "noise";
      }
    }
    d.poll();
    watch(d, t, act);
  }
  return d;
}
