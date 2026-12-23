import { describe, expect, it } from "vitest";
import { chordBeingPrepared, keyNameFor } from "@/lib/keyNames";
import { buildPicker } from "@/lib/picker";
import { createRound, transition, type RoundEvent } from "@/lib/round";
import {
  ALL_CHORDS, CHORDS_BY_ID, KEYBOARD_HIGH, KEYBOARD_LOW, KEY_SIGNATURES, NATURAL_PC,
  isBlackKey, midiName, mod, parseSpelled, pitchClass, spelledName, type Chord, type Letter,
} from "@/lib/music";

const KEYS = Array.from({ length: KEYBOARD_HIGH - KEYBOARD_LOW + 1 }, (_, i) => KEYBOARD_LOW + i);
const chord = (id: string): Chord => {
  const found = CHORDS_BY_ID.get(id);
  if (!found) throw new Error(`코드가 없다: ${id}`);
  return found;
};
const split = (name: string) => {
  const match = /^([A-G])([#♭]*)(-?\d+)$/.exec(name);
  if (!match) throw new Error(`음 이름의 꼴이 아니다: ${name}`);
  return { letter: match[1] as Letter, spelled: parseSpelled(match[1] + match[2]), octave: Number(match[3]) };
};

describe("건반에 적는 음 이름", () => {
  it("코드를 모르면 예전처럼 검은건반을 샵으로 적는다", () => {
    for (const midi of KEYS) {
      expect(keyNameFor(midi)).toBe(midiName(midi));
      expect(keyNameFor(midi, null, null, false)).toBe(midiName(midi).replace(/\d+$/, ""));
    }
  });

  it("Fm7의 A♭을 G#으로 적지 않는다", () => {
    expect(keyNameFor(56, chord("Fm7"))).toBe("A♭3");
    expect(keyNameFor(56, chord("Fm7"), null, false)).toBe("A♭");
    expect(keyNameFor(68, chord("B♭7"))).toBe("A♭4");
    expect(keyNameFor(63, chord("E♭maj7"))).toBe("E♭4");
  });

  it("36개 코드 어디서나 이름의 소리와 옥타브가 건반과 같다", () => {
    let count = 0;
    for (const c of ALL_CHORDS) for (const midi of KEYS) {
      const { letter, spelled, octave } = split(keyNameFor(midi, c));
      expect(pitchClass(spelled)).toBe(mod(midi, 12));
      expect(12 * (octave + 1) + NATURAL_PC[letter] + spelled.accidental).toBe(midi);
      expect(keyNameFor(midi, c, null, false)).toBe(spelledName(spelled));
      count++;
    }
    expect(count).toBe(36 * 29);
  });

  it("코드의 네 음은 그 코드의 철자다", () => {
    for (const c of ALL_CHORDS) for (const tone of [c.root, c.third, c.fifth, c.seventh]) {
      for (const midi of KEYS.filter(m => mod(m, 12) === pitchClass(tone))) {
        expect(keyNameFor(midi, c, null, false)).toBe(spelledName(tone));
      }
    }
  });

  it("내림표 조의 검은건반은 모두 내림표, 올림표 조와 C조는 모두 샵이다", () => {
    for (const c of ALL_CHORDS) for (const midi of KEYS.filter(isBlackKey)) {
      const name = keyNameFor(midi, c, null, false);
      expect(name, `${c.name} ${midi}`).toMatch(KEY_SIGNATURES[c.key] < 0 ? /^[A-G]♭$/ : /^[A-G]#$/);
    }
  });

  it("흰건반은 G♭조의 C♭ 하나만 임시표가 붙는다", () => {
    for (const c of ALL_CHORDS) for (const midi of KEYS.filter(m => !isBlackKey(m))) {
      const name = keyNameFor(midi, c, null, false);
      if (c.key === "G♭" && mod(midi, 12) === 11) expect(name).toBe("C♭");
      else expect(name, `${c.name} ${midi}`).toMatch(/^[A-G]$/);
    }
    expect(keyNameFor(59, chord("A♭m7"))).toBe("C♭4");
    expect(keyNameFor(59, chord("Cmaj7"))).toBe("B3");
  });

  it("조가 바뀌는 자리에서는 쥐고 있는 음과 잡을 음을 각자의 철자로 적는다", () => {
    const from = chord("E♭maj7"), to = chord("F#m7");
    expect(keyNameFor(63, to, from)).toBe("E♭4"); // 아직 쥐고 있는 루트
    expect(keyNameFor(62, to, from)).toBe("D4");  // 아직 쥐고 있는 7음
    expect(keyNameFor(66, to, from)).toBe("F#4"); // 잡을 루트
    expect(keyNameFor(57, to, from)).toBe("A3");  // 잡을 3음
    expect(keyNameFor(61, to, from)).toBe("C#4"); // 잡을 코드의 5음
    expect(keyNameFor(58, to, from)).toBe("A#3"); // 앞 코드의 5음은 짚지 않으므로 새 조를 따른다
    expect(keyNameFor(63, to)).toBe("D#4");       // 앞 코드를 모르면 새 조의 이름
  });

  it("두 코드가 같은 건반을 다르게 부르면 잡을 코드가 먼저다", () => {
    expect(keyNameFor(58, chord("Gm7"), chord("Bmaj7"))).toBe("B♭3");   // A#(7음) → B♭(3음)
    expect(keyNameFor(63, chord("Gm7"), chord("Bmaj7"))).toBe("D#4");   // 쥐고 있는 3음
    expect(keyNameFor(61, chord("C#m7"), chord("G♭maj7"))).toBe("C#4"); // 앞 코드의 5음보다 잡을 루트
    expect(keyNameFor(61, chord("F#m7"), chord("D♭maj7"))).toBe("D♭4"); // 잡을 코드의 5음보다 쥐고 있는 루트
  });

  it("어느 두 코드를 이어도 같은 소리는 모든 옥타브에서 같은 이름이고, 도는 늘 C다", () => {
    let pairs = 0;
    for (const to of ALL_CHORDS) for (const from of ALL_CHORDS) {
      const names = new Map<number, string>();
      for (const midi of KEYS) {
        const name = keyNameFor(midi, to, from, false), pc = mod(midi, 12);
        expect(pitchClass(parseSpelled(name))).toBe(pc);
        expect(names.get(pc) ?? name).toBe(name);
        names.set(pc, name);
      }
      expect(names.get(0)).toBe("C");
      pairs++;
    }
    expect(pairs).toBe(36 * 36);
  });
});

describe("합주에서 손이 준비하는 코드", () => {
  const dm7 = [62, 65, 72], g7 = [55, 65, 71];
  function round() {
    let state = createRound(buildPicker({ unlockedCount: 1, learnedKeys: ["C"], seed: 0 }), { roundId: "names" });
    const send = (event: RoundEvent) => { state = transition(state, event).state; };
    const bar = (index: number, hand: readonly number[]) => {
      send({ type: "hand", hand });
      for (const type of ["open", "bar", "close"] as const) send({ type, bar: index });
    };
    return { get state() { return state; }, send, bar };
  }

  it("시작 전에는 첫 코드다", () => {
    const r = round();
    expect(r.state.current).toBeNull();
    expect(chordBeingPrepared(r.state)?.name).toBe("Dm7");
  });

  it("이번 코드를 잡은 뒤에는 다음 코드다", () => {
    const r = round();
    r.send({ type: "hand", hand: dm7 });
    r.bar(0, dm7);
    expect(r.state.current).toMatchObject({ caught: true, chord: { name: "Dm7" } });
    expect(chordBeingPrepared(r.state)?.name).toBe("G7");
  });

  it("놓치면 이번 코드를 다시 잡고, 잡으면 그다음 코드로 넘어간다", () => {
    const r = round();
    r.send({ type: "hand", hand: dm7 });
    let index = 0;
    for (; index < 8 && r.state.current?.chord.name !== "G7"; index++) r.bar(index, dm7); // Dm7 손을 그대로 둔다
    expect(r.state.current).toMatchObject({ caught: false, missed: true, chord: { name: "G7" } });
    expect(chordBeingPrepared(r.state)?.name).toBe("G7");
    r.bar(index, g7);
    expect(r.state.current).toMatchObject({ caught: true, chord: { name: "G7" } });
    expect(chordBeingPrepared(r.state)?.name).toBe("Cmaj7");
  });

  it("다음 코드가 없으면 이번 코드로 둔다", () => {
    const r = round();
    r.send({ type: "hand", hand: dm7 });
    r.bar(0, dm7);
    const empty = { current: r.state.current, picker: { ...r.state.picker, queue: [] } };
    expect(chordBeingPrepared(empty)?.name).toBe("Dm7");
  });
});

