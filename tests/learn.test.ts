import { describe, expect, it } from "vitest";
import { createLearnState, confirmLearn, editLearn, learningRings, learningSteps, recapSteps, validateStep, LOCKED_FEEDBACK } from "@/lib/learn";
import { KEY_ORDER, moveCost } from "@/lib/music";
import { judge } from "@/lib/grade";
import expected from "./learning-hands.json";

describe("learning 72 independently specified placements", () => {
  for (const key of KEY_ORDER) {
    it(`${key} rings match appendix A, return through unique 1/1/2 transitions`, () => {
      const rings = learningRings(key);
      expect(rings.flat()).toEqual(expected[key]);
      const steps = learningSteps(key);
      expect(steps.map((s) => s.answer)).toEqual(expected[key]);
      expect(moveCost(steps[2].answer, steps[3].start!)).toBe(12);
      expect(steps.map((s) => judge(s.chord, s.answer)).map((r) => r.ok ? r.shape : r.kind))
        .toEqual(["137", "173", "137", "173", "137", "173"]);
      if (key !== "C") expect(moveCost(steps[0].start!, steps[0].answer)).toBe(2);
    });
    it(`${key}: all first-try, count, wrong+retry and assistance flows`, () => {
      let state = createLearnState(key);
      for (let i = 0; i < 6; i++) {
        const step = state.steps[i];
        expect(state.status).toBe("solving");
        expect(state.index).toBe(i);
        const incomplete = confirmLearn(editLearn(state, [48, 49]));
        expect(incomplete.attempts).toBe(0);
        expect(incomplete.marks[i]).toBe("○");
        expect(incomplete.feedback).toContain("2개");
        const first = confirmLearn(editLearn(state, step.answer));
        expect(first.status).toBe("correct");
        expect(first.index).toBe(i);
        expect(first.marks[i]).toBe("●");
        let retry = confirmLearn(editLearn(state, [48,49,50]));
        expect(retry.attempts).toBe(1);
        expect(retry.status).toBe("solving");
        const recovered = confirmLearn(editLearn(retry, step.answer));
        expect(recovered.marks[i]).toBe("◐");
        retry = confirmLearn(editLearn(retry, [48,49,50]));
        expect(retry).toMatchObject({ status:"assisted", attempts:2, notes: step.answer });
        expect(retry.marks[i]).toBe("○");
        const locked = editLearn(retry, [55,60,64]);
        expect(locked.notes).toEqual(step.answer);
        expect(locked.feedback).toBe(LOCKED_FEEDBACK);
        const confirmed = confirmLearn(locked);
        expect(confirmed.marks[i]).toBe("◐");
        expect(confirmed.index).toBe(i);
        state = confirmLearn(confirmed);
      }
      expect(state.status).toBe("complete");
    });
  }
  it("C first step accepts either shape; normalizes only upon moving to next", () => {
    for (const hand of [[50,53,60], [50,60,65]]) {
      const first = confirmLearn(editLearn(createLearnState("C"), hand));
      expect(first).toMatchObject({status:"correct", notes:hand});
      const next = confirmLearn(first);
      expect(next).toMatchObject({status:"solving", index:1, notes:[62,65,72]});
      expect(next.transition).toContain("D4·F4·C5");
    }
    const steps = learningSteps("C");
    expect(() => validateStep({ ...steps[1], distance: 0 })).toThrow();
    expect(() => validateStep({ ...steps[1], answer:[48,49,50] })).toThrow();
  });
});

describe("recap, both branches", () => {
  for (const hand of [[50,60,65], [62,65,72]] as const) {
    it(`starts third step from actual answer ${hand}`, () => {
      let s = createLearnState("C", true);
      expect(s.steps[0].distance).toBe(11);
      s = confirmLearn(confirmLearn(editLearn(s, [55,59,65])));
      expect(s.notes).toEqual([50,53,60]);
      const denied = confirmLearn(s);
      expect(denied.status).toBe("solving");
      s = confirmLearn(confirmLearn(editLearn(s,hand)));
      expect(s.steps[2].start).toEqual(hand);
      expect(s.steps[2].distance).toBe(1);
      expect(s.steps[2].answer).toEqual(hand[0] === 50 ? [55,59,65] : [55,65,71]);
      s = confirmLearn(confirmLearn(editLearn(s,s.steps[2].answer)));
      expect(s.status).toBe("complete");
    });
  }
  it("rejects non-revoiced third step", () => {
    expect(() => recapSteps([50,53,60])).toThrow();
  });
});
