import { describe, expect, it } from "vitest";
import { play } from "./stageSim";
import { stageView, SIGNS_AHEAD, type StageView } from "@/lib/stage/stageView";
import { CueQueue, diffCues, tee, type Cue } from "@/lib/stage/stageCues";
import { silentGameAudio, type GameAudioPort } from "@/lib/gameDriver";
import type { RoundState } from "@/lib/round";

const freeze = <T>(x: T): T => {
  if (x && typeof x === "object" && !Object.isFrozen(x)) {
    Object.freeze(x);
    for (const v of Object.values(x)) freeze(v);
  }
  return x;
};
describe("무대의 자리와 사건", () => {
  it("무작위 판에서 불변식이 지켜진다", () => {
    const S = {
      rounds: 0,
      frames: 0,
      checks: 0,
      signs: 0,
      jumpsOnTime: 0,
      maxOnTimeJump: 0,
      missBack: [] as number[],
      readMin: 0,
      catches: 0,
      misses: 0,
      lates: 0,
      revoices: 0,
      pauses: 0,
      stage: 0,
      keys: 0,
      cues: 0,
      farNext: 0,
      nextFrames: 0,
      bars1: 0,
    };
    const ok = (c: boolean, m: string) => {
      S.checks++;
      if (!c) throw new Error(m);
    };
    for (let seed = 1; seed <= (Number(process.env.SEEDS) || 260); seed++) {
      const names = new Map<number, string>();
      let prev: { v: StageView; st: RoundState; t: number } | null = null;
      const q = new CueQueue();
      const seen: Cue[] = [];
      const d = play(
        {
          seed,
          tempo: [66, 80, 92][seed % 3],
          bars: (["auto", "auto", 1, 2] as const)[seed % 4],
          port: (now) => tee(silentGameAudio, q, now),
        },
        (drv, now, act) => {
          const st = freeze(drv.state),
            v = stageView(st, drv.timeline, now),
            beat = drv.timeline.beatSec;
          S.frames++;
          ok(v.signs.length <= SIGNS_AHEAD, "유리판이 너무 많다");
          ok(v.endAway >= -0.7, "판이 끝을 지나쳤다 " + v.endAway);
          for (const s of v.signs) {
            const n = names.get(s.occurrence);
            if (n === undefined) {
              names.set(s.occurrence, s.name);
              S.signs++;
            } else ok(n === s.name, `이름이 바뀌었다 ${s.occurrence} ${n}→${s.name}`);
          }
          for (let i = 1; i < v.signs.length; i++) {
            ok(v.signs[i].occurrence === v.signs[i - 1].occurrence + 1, "차례가 어긋났다");
            ok(v.signs[i].away > v.signs[i - 1].away, "뒤의 것이 앞에 있다");
          }
          const head = v.signs[0];
          if (head && st.current && !st.current.caught)
            ok(head.name === st.current.chord.name, "문 앞의 이름이 지금 코드가 아니다");
          else if (head) ok(head.name === st.picker.queue[0].name, "가장 가까운 이름이 다음 코드가 아니다");
          for (const s of v.signs)
            if (s.state === "next")
              ok(
                v.flow + s.away + (v.waiting ? Math.ceil(v.flow / 4 - 1e-9) * 4 - v.flow : 0) <= (v.totalBars - 1) * 4 + 1e-6,
                "판이 끝난 뒤의 유리판 " + s.name,
              );
          if (st.phase === "paused" && st.resumeBar !== null) ok(v.flow === (st.resumeBar - 1) * 4, "멈춘 자리");
          if (act === "resume" && st.phase === "countIn")
            ok(Math.abs(v.flow - (prev?.v.flow ?? NaN)) < 1e-6, "이어 하기에서 튀었다");
          ok(v.waiting === (head?.state === "wait"), "기다림 표시");
          if (v.waiting) ok(head.away === 0, "기다리는 유리판이 문에 없다");
          if (head?.state === "read") {
            ok(head.away >= -(0.15 + 0.046) / beat - 1e-6, "읽는 창을 넘겼다 " + head.away);
            S.readMin = Math.min(S.readMin, head.away);
          }
          if (st.phase === "ready") ok(v.flow === -4 && head.away === 4, "준비 상태의 자리");
          if (st.phase === "countIn") ok(v.count >= 1 && v.count <= 4, "넷 세기");
          if (head && head.state === "next" && st.phase === "playing") {
            S.nextFrames++;
            if (head.away > 11) S.farNext++;
          }
          const cues = prev ? diffCues(prev.st, st, now) : [];
          for (const c of cues) seen.push(c);
          if (act === "revoice" && prev && st.voicedHand !== prev.st.voicedHand) S.revoices++;
          const special =
            cues.some((c) => c.type === "miss" || (c.type === "catch" && !c.onTime)) ||
            act === "pause" ||
            act === "resume" ||
            (prev && prev.st.phase !== st.phase) ||
            prev?.v.waiting;
          if (prev) {
            const dt = st.phase === "paused" || st.phase === "ready" ? 0 : (now - prev.t) / beat;
            for (const s of v.signs) {
              const p = prev.v.signs.find((x) => x.occurrence === s.occurrence);
              if (!p) continue;
              const jump = Math.abs(s.away - p.away + dt);
              if (!special) {
                S.maxOnTimeJump = Math.max(S.maxOnTimeJump, jump);
                if (jump > 1e-6) S.jumpsOnTime++;
                ok(
                  jump < 1e-6,
                  `까닭 없이 튀었다 ${jump} ${s.name} ${p.state}→${s.state} 씨앗 ${seed} ${prev.st.phase}→${st.phase} ${act} 흐름 ${prev.v.flow.toFixed(3)}→${v.flow.toFixed(3)} dt ${dt.toFixed(3)} 사건 ${cues.map((c) => c.type)}`,
                );
              } else if (cues.some((c) => c.type === "miss") && s.state === "next") S.missBack.push(s.away - p.away + dt);
            }
          }
          for (const c of q.due(now)) {
            S.cues++;
            ok(c.at <= now, "이른 사건");
          }
          if (act === "pause") {
            ok(q.size === 0, "취소되지 않은 사건 " + q.size);
            S.pauses++;
          }
          prev = { v, st, t: now };
        },
      );
      const st = d.state;
      S.rounds++;
      const C = seen.filter((c) => c.type === "catch"),
        M = seen.filter((c) => c.type === "miss");
      ok(C.length === st.catches.length, "잡음 수");
      ok(M.length === st.misses.length, "놓침 수");
      ok(new Set(C.map((c) => (c as { occurrence: number }).occurrence)).size === C.length, "두 번 센 잡음");
      ok(st.phase === "ended", "끝나지 않았다");
      ok(Math.abs(prev!.v.endAway) < 1e-9, "끝에서 남은 박 " + prev!.v.endAway);
      S.catches += C.length;
      S.misses += M.length;
      S.lates += C.filter((c) => c.type === "catch" && !c.onTime).length;
      S.stage += seen.filter((c) => c.type === "stage").length;
      S.keys += seen.filter((c) => c.type === "key").length;
    }
    const mb = S.missBack.filter((x) => Math.abs(x) > 1e-6).sort((a, b) => a - b);
    console.log(
      JSON.stringify({
        ...S,
        missBack: {
          수: mb.length,
          가장작게: mb[0]?.toFixed(2),
          가운데: mb[mb.length >> 1]?.toFixed(2),
          가장크게: mb.at(-1)?.toFixed(2),
        },
      }),
    );
    expect(S.jumpsOnTime).toBe(0);
  }, 180_000);
  it("갈래를 내도 소리와 결과가 달라지지 않는다", () => {
    const log = (): { port: GameAudioPort; calls: string[] } => {
      const calls: string[] = [];
      const n = (x: number) => x.toFixed(6);
      return {
        calls,
        port: {
          count: (a, i) => {
            calls.push("count" + n(a) + i);
          },
          chord: (h, a, k) => {
            calls.push("chord" + h.join() + n(a) + k);
            return true;
          },
          band: (e) => {
            calls.push("band" + e.kind + n(e.at));
          },
          signal: (k, a) => {
            calls.push("signal" + k + n(a));
          },
          cancel: () => {
            calls.push("cancel");
          },
        },
      };
    };
    let same = 0,
      calls = 0;
    for (let seed = 1; seed <= (Number(process.env.SEEDS) ? 12 : 60); seed++) {
      const a = log(),
        b = log(),
        q = new CueQueue();
      const x = play({ seed, port: () => a.port }, () => {}),
        y = play({ seed, port: (now) => tee(b.port, q, now) }, (_, now) => {
          q.due(now);
        });
      expect(b.calls).toEqual(a.calls);
      expect(JSON.stringify(y.state)).toBe(JSON.stringify(x.state));
      same++;
      calls += a.calls.length;
    }
    console.log("같은 판", same, "소리 호출", calls);
    const no = { ...silentGameAudio, chord: () => false };
    expect(tee(no, new CueQueue(), () => 0).chord([60, 64, 71], 1, "catch")).toBe(false);
    expect(tee(silentGameAudio, new CueQueue(), () => 0).chord([60, 64, 71], 1, "catch")).toBe(
      silentGameAudio.chord([60, 64, 71], 1, "catch"),
    );
  }, 180_000);
  it("몇 단계를 한꺼번에 건너뛰어도 사건을 빠뜨리지 않는다", () => {
    let n = 0;
    for (let seed = 1; seed <= 12; seed++) {
      let first: RoundState | null = null,
        last: RoundState | null = null;
      play({ seed, pPause: 0 }, (d) => {
        first ??= d.state;
        last = d.state;
      });
      const c = diffCues(first!, last!, 0);
      expect(c.filter((x) => x.type === "catch").length).toBe(last!.catches.length);
      expect(c.filter((x) => x.type === "miss").length).toBe(last!.misses.length);
      const lit = c.filter((x) => x.type === "catch" && x.shortest).length;
      expect(lit).toBe(last!.catches.filter((r) => r.fromHand && r.onTime && r.cost === r.par).length);
      n += c.length;
    }
    console.log("건너뛴 사건", n);
  }, 180_000);
});
