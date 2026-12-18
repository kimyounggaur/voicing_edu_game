import { describe, expect, it } from "vitest";
import { canonicalVoicing, problemsForKeys } from "@/lib/music";
import { QuestionPicker } from "@/lib/picker";
import { seededRandom } from "@/lib/rng";
import { Round, type AnswerEvent } from "@/lib/round";

function make() {
  const events: AnswerEvent[] = [];
  const picker = new QuestionPicker(problemsForKeys(["C"]), { recentKey: "C", stats: () => ({}), rng: seededRandom(7) });
  const round = new Round(picker, (e) => events.push(e));
  return { round, events };
}
const answer = (r: Round, now: number, right = true) => {
  const v = canonicalVoicing(r.problem!);
  const notes = right ? v : [v[0], v[1], v[2] + 1];
  for (const m of notes) r.press(m, now);
};

describe("한 판의 진행", () => {
  it("3, 2, 1을 센 뒤 첫 문제가 뜨고, 그때 3분 시계가 시작된다", () => {
    const { round } = make();
    round.start(0);
    round.tick(2999);
    expect(round.phase).toBe("countdown");
    expect(round.timeLeft(2999)).toBe(180);
    round.tick(3000);
    expect(round.phase).toBe("question");
    expect(round.timeLeft(4000)).toBe(179);
  });

  it("정답이면 0.6초 안내 뒤 다음 문제, 오답이면 1.5초 안내 뒤 다음 문제", () => {
    const { round, events } = make();
    round.start(0);
    round.tick(3000);
    answer(round, 4000);
    expect(round.phase).toBe("feedback");
    expect(events[0].outcome.kind).toBe("correct");
    expect(events[0].points).toBe(150);
    round.tick(4599);
    expect(round.phase).toBe("feedback");
    round.tick(4600);
    expect(round.phase).toBe("question");
    answer(round, 5000, false);
    expect(events[1].outcome.kind).toBe("wrong");
    expect(round.tally.combo).toBe(0);
    round.tick(6499);
    expect(round.phase).toBe("feedback");
    round.tick(6500);
    expect(round.phase).toBe("question");
  });

  it("두 음만 켠 상태에서는 다시 눌러 끌 수 있다", () => {
    const { round, events } = make();
    round.start(0);
    round.tick(3000);
    round.press(70, 3100);
    round.press(70, 3200);
    expect(round.pressed).toEqual([]);
    answer(round, 3300);
    expect(events[0].outcome.kind).toBe("correct");
  });

  it("제한 시간을 넘기면 시간 초과", () => {
    const { round, events } = make();
    round.start(0);
    round.tick(3000);
    round.tick(13000);
    expect(events[0].outcome.kind).toBe("timeout");
    expect(round.phase).toBe("feedback");
  });

  it("3분이 되면 끝나고 풀던 문제는 채점하지 않는다", () => {
    const { round, events } = make();
    round.start(0);
    round.tick(3000);
    // 아무것도 안 누르면 10초 + 1.5초씩 반복
    round.tick(3000 + 180000 + 5000);
    expect(round.phase).toBe("ended");
    const n = events.length;
    round.tick(999999);
    expect(events.length).toBe(n);
    // 3분 안에 생긴 시간 초과만 기록: 180초 / 11.5초 = 15번 (16번째는 3분을 넘김)
    expect(n).toBe(Math.floor(180 / 11.5) + (180 % 11.5 >= 10 ? 1 : 0));
  });

  it("일시정지 중에는 두 시간이 멈추고, 다시 하면 3, 2, 1 뒤 새 문제", () => {
    const { round, events } = make();
    round.start(0);
    round.tick(3000);
    round.pause(8000); // 5초 흐름
    expect(round.phase).toBe("paused");
    expect(round.problem).toBeNull();
    round.tick(100000);
    expect(round.timeLeft(100000)).toBe(175);
    expect(events).toHaveLength(0);
    round.resume(100000);
    round.tick(102999);
    expect(round.phase).toBe("countdown");
    expect(round.timeLeft(102999)).toBe(175);
    round.tick(103000);
    expect(round.phase).toBe("question");
    round.tick(112999);
    expect(events).toHaveLength(0); // 새 문제의 제한 10초가 처음부터
    expect(round.timeLeft(112999)).toBeCloseTo(165.001);
  });

  it("오래 켜 두어도 실제 시각으로 계산 (중간 tick이 없어도 같은 결과)", () => {
    const a = make(), b = make();
    a.round.start(0); b.round.start(0);
    for (let t = 0; t <= 200000; t += 16) a.round.tick(t);
    b.round.tick(200000);
    expect(b.round.phase).toBe("ended");
    expect(a.events.map((e) => e.outcome.kind)).toEqual(b.events.map((e) => e.outcome.kind));
  });
});
