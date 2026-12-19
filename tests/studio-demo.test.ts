import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Teacher } from "@/components/screens/Teacher";
import { Rulebook } from "@/components/screens/Rulebook";
import { demoExample, bookExamples } from "@/lib/studioDemo";
import { KEY_ORDER, parFor } from "@/lib/music";
import { judge } from "@/lib/grade";
import { useProgress } from "@/store/progress";

describe("teacher and isolated book", () => {
  it("uses legal shortest transitions for 12 keys, both positions and all three transitions", () => {
    for (const key of KEY_ORDER) {
      for (const shape of ["137", "173"] as const) {
        for (const i of [0, 1, 2] as const) {
          const e = demoExample(key, shape, i);
          expect(judge(e.source, e.from).ok).toBe(true);
          expect(judge(e.goal, e.to, e.from).kind).toBe("ok.par");
          expect(e.distance).toBe(parFor(e.from, e.goal).cost);
          expect(e.rows.filter(row => !row.isRoot).reduce((sum, row) => sum + Math.abs(row.offset), 0)).toBe(e.distance);
        }
      }
    }
  });
  it("fixed examples cannot be the current C lesson and remain valid illustrations", () => {
    for (const lessonKey of [undefined, ...KEY_ORDER]) {
      const b = bookExamples(lessonKey);
      expect(b.key).not.toBe(lessonKey);
      expect(b.first.common).toHaveLength(1);
      expect(judge(b.first.goal, b.wrong).ok).toBe(false);
      expect(b.far.cost).toBe(11);
      expect(b.close.cost).toBe(1);
    }
  });
  it("renders problem stage without target notes or path, and neither view mutates progress", () => {
    const before = useProgress.getState();
    const teacher = renderToStaticMarkup(createElement(Teacher, { onBack: () => {} }));
    expect(teacher).toContain("교사용 시범");
    expect(teacher).not.toContain("data-demo-revealed");
    expect(teacher).not.toContain("윗음 합계");
    const book = renderToStaticMarkup(createElement(Rulebook, { onBack: () => {}, lessonKey: "C" }));
    expect(book).toContain("세 음의 뼈대");
    expect(book).toContain("Em7");
    expect(book).not.toContain("Dm7");
    expect(useProgress.getState()).toBe(before);
  });
});
