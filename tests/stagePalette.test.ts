import { describe, expect, it } from "vitest";
import { MEANING, REST, KEY_LIGHT, distance } from "@/lib/stage/palette";
describe("색의 자리", () => {
  it("테이프 위의 색은 서로 떨어져 있다", () => {
    const c = { ...MEANING, rest: REST },
      k = Object.keys(c) as (keyof typeof c)[];
    const rows: [string, number][] = [];
    for (let i = 0; i < k.length; i++)
      for (let j = i + 1; j < k.length; j++) rows.push([k[i] + "-" + k[j], +distance(c[k[i]], c[k[j]]).toFixed(1)]);
    rows.sort((a, b) => a[1] - b[1]);
    console.log("테이프 위", JSON.stringify(rows));
    console.log("구상판의 쉬는 색과 옮김", distance("#ffc777", MEANING.move).toFixed(1));
    expect(Math.min(...rows.filter(([n]) => !n.includes("error")).map((x) => x[1]))).toBeGreaterThan(13);
  });
  it("조 색과 뜻이 있는 색의 가장 가까운 짝", () => {
    const rows: [string, number][] = [];
    for (const [k, v] of Object.entries(KEY_LIGHT))
      for (const [n, m] of Object.entries(MEANING)) rows.push([k + "-" + n, +distance(v, m).toFixed(1)]);
    rows.sort((a, b) => a[1] - b[1]);
    console.log("조 색과 뜻", JSON.stringify(rows.slice(0, 12)));
    expect(rows.length).toBe(48);
  });
});
