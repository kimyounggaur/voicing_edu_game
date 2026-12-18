/**
 * 음악 규칙: 음 이름, 코드, 쉘 보이싱, 72문제 (설계서 5장).
 * 문제는 하나씩 적지 않고 규칙으로 계산해 만듭니다.
 */

export type Letter = "C" | "D" | "E" | "F" | "G" | "A" | "B";
export type Quality = "maj7" | "7" | "m7";
export type Shape = "137" | "173";
export type Degree = "ii" | "V" | "I";

const LETTERS: Letter[] = ["C", "D", "E", "F", "G", "A", "B"];
const NATURAL_PC: Record<Letter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** 철자가 있는 음 이름. accidental: -1 = ♭, 0 = 없음, +1 = # */
export interface Spelled {
  letter: Letter;
  accidental: number;
}

export const FLAT = "♭";
export const SHARP = "#";

export function spelledName(n: Spelled): string {
  const acc = n.accidental < 0 ? FLAT.repeat(-n.accidental) : SHARP.repeat(n.accidental);
  return n.letter + acc;
}

export function pitchClass(n: Spelled): number {
  return (((NATURAL_PC[n.letter] + n.accidental) % 12) + 12) % 12;
}

export function parseSpelled(name: string): Spelled {
  const letter = name[0] as Letter;
  if (!LETTERS.includes(letter)) throw new Error(`음 이름이 아닙니다: ${name}`);
  let accidental = 0;
  for (const ch of name.slice(1)) {
    if (ch === "b" || ch === FLAT) accidental -= 1;
    else if (ch === "#" || ch === "♯") accidental += 1;
    else throw new Error(`음 이름이 아닙니다: ${name}`);
  }
  return { letter, accidental };
}

/** 철자를 지키며 음정을 쌓습니다. letterSteps: 글자 몇 칸, semitones: 반음 몇 칸 */
export function transpose(n: Spelled, letterSteps: number, semitones: number): Spelled {
  const idx = LETTERS.indexOf(n.letter);
  const letter = LETTERS[(idx + letterSteps) % 7];
  const target = pitchClass(n) + semitones;
  let diff = (((target - NATURAL_PC[letter]) % 12) + 12) % 12;
  if (diff > 6) diff -= 12;
  return { letter, accidental: diff };
}

/** 코드 종류별 3음과 7음 (루트에서 반음 몇 칸) — 정함 */
export const QUALITY_INTERVALS: Record<Quality, { third: number; seventh: number }> = {
  maj7: { third: 4, seventh: 11 },
  "7": { third: 4, seventh: 10 },
  m7: { third: 3, seventh: 10 },
};

export const SHAPES: Shape[] = ["137", "173"];
export const SHAPE_LABEL: Record<Shape, string> = { "137": "1-3-7", "173": "1-7-3" };

/** 모양별, 가장 낮은 음에서 위 두 음까지의 반음 수 */
export function shapeIntervals(quality: Quality, shape: Shape): [number, number] {
  const { third, seventh } = QUALITY_INTERVALS[quality];
  return shape === "137" ? [third, seventh] : [seventh, 12 + third];
}

/** 조 순서: C부터 4도씩 — 정함 */
export const KEY_ORDER = ["C", "F", "B♭", "E♭", "A♭", "D♭", "G♭", "B", "E", "A", "D", "G"] as const;
export type KeyName = (typeof KEY_ORDER)[number];

export interface Chord {
  id: string; // 예: "Dm7"
  key: KeyName;
  degree: Degree;
  quality: Quality;
  root: Spelled;
  third: Spelled;
  seventh: Spelled;
  name: string; // 화면 표기: Dm7, G7, Cmaj7
}

export function chordName(root: Spelled, quality: Quality): string {
  return spelledName(root) + quality;
}

function makeChord(key: KeyName, degree: Degree, root: Spelled, quality: Quality): Chord {
  const { third, seventh } = QUALITY_INTERVALS[quality];
  const name = chordName(root, quality);
  return {
    id: name,
    key,
    degree,
    quality,
    root,
    third: transpose(root, 2, third),
    seventh: transpose(root, 6, seventh),
    name,
  };
}

/** 한 조의 ii-V-I 세 코드 */
export function chordsForKey(key: KeyName): Chord[] {
  const tonic = parseSpelled(key);
  return [
    makeChord(key, "ii", transpose(tonic, 1, 2), "m7"),
    makeChord(key, "V", transpose(tonic, 4, 7), "7"),
    makeChord(key, "I", tonic, "maj7"),
  ];
}

export const ALL_CHORDS: Chord[] = KEY_ORDER.flatMap(chordsForKey);

export interface Problem {
  id: string; // 예: "Dm7/173"
  chord: Chord;
  shape: Shape;
  /** 가장 낮은 음에서 위 두 음까지 반음 수 */
  intervals: [number, number];
}

export function problemId(chord: Chord, shape: Shape): string {
  return `${chord.id}/${shape}`;
}

export const ALL_PROBLEMS: Problem[] = ALL_CHORDS.flatMap((chord) =>
  SHAPES.map((shape) => ({
    id: problemId(chord, shape),
    chord,
    shape,
    intervals: shapeIntervals(chord.quality, shape),
  })),
);

export const PROBLEMS_BY_ID: Map<string, Problem> = new Map(ALL_PROBLEMS.map((p) => [p.id, p]));

export function problemsForKeys(keys: readonly KeyName[]): Problem[] {
  const set = new Set(keys);
  return ALL_PROBLEMS.filter((p) => set.has(p.chord.key));
}

/** 건반 범위: C3(48) ~ E5(76) — 정함. 가운데 도 C4 = 60 */
export const KEYBOARD_LOW = 48;
export const KEYBOARD_HIGH = 76;

export function isBlackKey(midi: number): boolean {
  return [1, 3, 6, 8, 10].includes(((midi % 12) + 12) % 12);
}

const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
/** 건반 위 표시용 이름 (옥타브 숫자 포함, 예: C4) */
export function midiName(midi: number): string {
  return SHARP_NAMES[midi % 12] + (Math.floor(midi / 12) - 1);
}

/** 틀렸을 때 보여 줄 정답 자리: 루트가 C3~B3 (가정) */
export function canonicalVoicing(problem: Problem): [number, number, number] {
  const root = KEYBOARD_LOW + pitchClass(problem.chord.root);
  const [a, b] = problem.intervals;
  return [root, root + a, root + b];
}

/** 건반 안에 들어가는 모든 자리의 루트 (옥타브 무관 판정용) */
export function validRoots(problem: Problem): number[] {
  const pc = pitchClass(problem.chord.root);
  const span = problem.intervals[1];
  const roots: number[] = [];
  for (let r = KEYBOARD_LOW; r + span <= KEYBOARD_HIGH; r++) if (r % 12 === pc) roots.push(r);
  return roots;
}

/** 모양 안의 음 이름 순서 (아래부터) */
export function voicingNoteNames(problem: Problem): string[] {
  const { root, third, seventh } = problem.chord;
  const order = problem.shape === "137" ? [root, third, seventh] : [root, seventh, third];
  return order.map(spelledName);
}
