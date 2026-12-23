import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Keyboard, type KeyboardProps } from "@/components/Keyboard";
import { CHORDS_BY_ID, KEY_ORDER, chordsForKey } from "@/lib/music";

/** 그려진 건반 한 칸: 읽어 주는 이름과 화면에 보이는 글자들. */
function keys(props: KeyboardProps) {
  const html = renderToStaticMarkup(createElement(Keyboard, props));
  const found = new Map<number, { aria: string; texts: string[] }>();
  for (const [, midi, aria, body] of html.matchAll(/<button[^>]*data-midi="(\d+)"[^>]*aria-label="([^"]*)"[^>]*>(.*?)<\/button>/g)) {
    found.set(Number(midi), { aria, texts: [...body.matchAll(/>([^<>]+)</g)].map(m => m[1]) });
  }
  return found;
}

describe("건반 그림의 음 이름", () => {
  it("건반 29개를 모두 그린다", () => {
    expect(keys({ labels: "all" }).size).toBe(29);
  });

  it("Fm7을 잡을 때 검은건반은 내림표로 적는다", () => {
    const drawn = keys({ labels: "all", chord: CHORDS_BY_ID.get("Fm7"), fingers: [{ id: 1, midi: 56 }] });
    expect(drawn.get(56)!.aria).toBe("A♭3, 눌림");
    expect(drawn.get(56)!.texts).toEqual(["A♭3", "A♭"]); // 손가락 표와 건반 이름
    expect(drawn.get(51)!.texts).toEqual(["E♭"]);
    expect([...drawn.values()].flatMap(k => [k.aria, ...k.texts]).join(" ")).not.toContain("#");
  });

  it("코드를 넘기지 않으면 예전처럼 샵으로 적는다", () => {
    const drawn = keys({ labels: "all", fingers: [{ id: 1, midi: 56 }] });
    expect(drawn.get(56)!.aria).toBe("G#3, 눌림");
    expect(drawn.get(56)!.texts).toEqual(["G#3", "G#"]);
  });

  it("'도만' 표시는 어느 조에서나 C 셋뿐이다", () => {
    for (const key of KEY_ORDER) {
      const drawn = keys({ labels: "c", chord: chordsForKey(key)[0] });
      const shown = [...drawn].filter(([, k]) => k.texts.length).map(([midi, k]) => `${midi}:${k.texts.join()}`);
      expect(shown, key).toEqual(["48:C3", "60:C4", "72:C5"]);
    }
  });

  it("이름을 끄면 건반에 글자가 없고, 읽어 주는 이름은 남는다", () => {
    const drawn = keys({ labels: "none", chord: CHORDS_BY_ID.get("Fm7") });
    expect([...drawn.values()].every(k => k.texts.length === 0)).toBe(true);
    expect(drawn.get(56)!.aria).toBe("A♭3");
  });

  it("쥐고 있는 앞 코드의 음은 앞 코드의 철자로 적는다", () => {
    const drawn = keys({ labels: "all", chord: CHORDS_BY_ID.get("F#m7"), fromChord: CHORDS_BY_ID.get("E♭maj7"), fingers: [{ id: 1, midi: 63 }] });
    expect(drawn.get(63)!.texts).toEqual(["E♭4", "E♭"]);
    expect(drawn.get(66)!.texts).toEqual(["F#"]);
    const clash = keys({ labels: "all", chord: CHORDS_BY_ID.get("Gm7"), fromChord: CHORDS_BY_ID.get("Bmaj7") });
    expect(clash.get(58)!.texts).toEqual(["B♭"]); // 두 코드가 다르게 부르는 건반은 잡을 코드가 먼저다
    expect(clash.get(63)!.texts).toEqual(["D#"]);
  });
});

describe("건반을 쓰는 화면", () => {
  // 잡을 코드(chord)와 아직 쥐고 있는 앞 코드(fromChord). 둘을 바꿔 넣으면 조가 바뀌는 자리에서 이름이 틀린다.
  const wiring: Record<string, string> = {
    Game: "chord={chordBeingPrepared(state)} fromChord={state.voicedChord}",
    Learn: "chord={step.chord} fromChord={step.previousChord}",
    Review: "chord={problem.target} fromChord={problem.source}",
    Rulebook: "chord={first.goal} fromChord={first.source}",
    Teacher: "chord={goal} fromChord={source}",
  };
  it.each(Object.entries(wiring))("%s 화면은 건반에 잡을 코드와 앞 코드를 넘긴다", (name, props) => {
    const source = readFileSync(path.resolve(__dirname, `../src/components/screens/${name}.tsx`), "utf8");
    const tags = source.match(/<Keyboard\b[\s\S]*?\/>/g) ?? [];
    expect(tags.length, "건반이 있어야 한다").toBeGreaterThan(0);
    for (const tag of tags) expect(tag, "이 둘이 없거나 바뀌면 검은건반의 이름이 틀린다").toContain(props);
  });

  it("건반은 늘 샵인 이름(midiName)을 직접 쓰지 않는다", () => {
    const source = readFileSync(path.resolve(__dirname, "../src/components/Keyboard.tsx"), "utf8");
    expect(source).not.toMatch(/midiName/);
  });
});
