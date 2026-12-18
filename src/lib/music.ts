/**
 * 음악 규칙: 음 이름, 코드, 쉘 보이싱, 96자리 (개정 설계서 5장).
 * 음계와 자리, 이동 규칙을 계산으로 생성합니다.
 */

export type Letter = "C" | "D" | "E" | "F" | "G" | "A" | "B";
export type Quality = "maj7" | "7" | "m7";
export type Shape = "137" | "173";
export type Degree = "ii" | "V" | "I";

export const LETTERS: Letter[] = ["C", "D", "E", "F", "G", "A", "B"];
export const NATURAL_PC: Record<Letter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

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

export function mod(n: number, by: number): number {
  return ((n % by) + by) % by;
}
export function pitchClass(n: Spelled): number {
  return mod(NATURAL_PC[n.letter] + n.accidental, 12);
}
export function midiFrequency(midi: number): number { return 440 * 2 ** ((midi - 69) / 12); }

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
  const letter = LETTERS[mod(idx + letterSteps, 7)];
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
  fifth: Spelled;
  name: string; // 화면 표기: Dm7, G7, Cmaj7
}

export function chordName(root: Spelled, quality: Quality): string {
  return spelledName(root) + quality;
}

/** 조표 및 장음계 철자 생성: 각 글자가 정확히 한 번 나온다. */
export const KEY_SIGNATURES: Record<KeyName, number> = {
  C: 0, F: -1, "B♭": -2, "E♭": -3, "A♭": -4, "D♭": -5, "G♭": -6, B: 5, E: 4, A: 3, D: 2, G: 1
};
export function scaleForKey(key: KeyName): Spelled[] {
  const k = KEY_SIGNATURES[key];
  const tonicLetter = mod(4 * k, 7);
  const tonicPc = mod(7 * k, 12);
  let step = 0;
  return [2,2,1,2,2,2,1].map((size, i) => {
    const letter = LETTERS[(tonicLetter + i) % 7];
    const accidental = mod(tonicPc + step - NATURAL_PC[letter] + 6, 12) - 6;
    step += size;
    return {letter, accidental};
  });
}

function makeDiatonicChord(key: KeyName, scale: readonly Spelled[], degree: Degree, start: number, quality: Quality): Chord {
  const [root, third, fifth, seventh] = [0,2,4,6].map(i => scale[(start+i)%7]);
  const name = chordName(root, quality);
  return { id: name, key, degree, quality, root, third, fifth, seventh, name };
}

/** 한 조의 ii-V-I 세 코드 */
export function chordsForKey(key: KeyName): Chord[] {
  const scale=scaleForKey(key);
  return [
    makeDiatonicChord(key, scale, "ii", 1, "m7"),
    makeDiatonicChord(key, scale, "V", 4, "7"),
    makeDiatonicChord(key, scale, "I", 0, "maj7"),
  ];
}

export const ALL_CHORDS: Chord[] = KEY_ORDER.flatMap(chordsForKey);
export const CHORDS_BY_ID: ReadonlyMap<string, Chord> = new Map(ALL_CHORDS.map(c => [c.id,c]));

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

/** 낮은 음부터 정렬된 쉘. 계산·판정에만 쓰며 손가락 ID와 별개다. */
export type Hand = readonly [number, number, number];
export type Placement = { shape: Shape; notes: Hand };
export type Role = "1" | "3" | "5" | "7";

export function normalizedHand(notes: readonly number[]): Hand | null {
  if (notes.length !== 3 || new Set(notes).size !== 3 ||
      notes.some(n => !Number.isInteger(n) || n < KEYBOARD_LOW || n > KEYBOARD_HIGH)) return null;
  const [lo, mid, hi] = [...notes].sort((a,b) => a-b);
  return [lo,mid,hi];
}

export function placements(chord: Chord, shape?: Shape): Placement[] {
  const result: Placement[] = [];
  for (const s of shape ? [shape] : SHAPES) {
    const [a,b] = shapeIntervals(chord.quality,s);
    for (let r = KEYBOARD_LOW; r+b <= KEYBOARD_HIGH; r++)
      if (mod(r,12) === pitchClass(chord.root)) result.push({shape:s, notes:[r,r+a,r+b]});
  }
  return result;
}

export function roleFor(chord: Chord, midi: number): Role | null {
  const pc = mod(midi,12);
  if (pc === pitchClass(chord.root)) return "1";
  if (pc === pitchClass(chord.third)) return "3";
  if (pc === pitchClass(chord.fifth)) return "5";
  if (pc === pitchClass(chord.seventh)) return "7";
  return null;
}

export function spelledMidiName(midi: number, spelled: Spelled): string {
  const octave = (midi - NATURAL_PC[spelled.letter] - spelled.accidental)/12 - 1;
  return spelledName(spelled) + octave;
}

/** 화음의 철자가 우선이고, 나머지는 조의 음계와 조표에 맞춰 표시한다. */
export function keyLabel(midi: number, chord?: Chord, withOctave = true): string {
  const pc = mod(midi,12);
  let spelled = chord && [chord.root,chord.third,chord.fifth,chord.seventh,...scaleForKey(chord.key)].find(n=>pitchClass(n)===pc);
  if (!spelled) spelled = LETTERS.map(letter=>({letter,accidental:0})).find(n=>pitchClass(n)===pc);
  if (!spelled) {
    const flat = chord && KEY_SIGNATURES[chord.key] < 0;
    spelled = LETTERS.map(letter=>({letter,accidental:flat?-1:1})).find(n=>pitchClass(n)===pc);
  }
  if (!spelled) return midiName(midi);
  return withOctave ? spelledMidiName(midi,spelled) : spelledName(spelled);
}

/** 실제 두 윗음의 거리; 루트·손가락 ID나 옥타브 접기를 사용하지 않는다. */
export function moveCost(prev: readonly number[], next: readonly number[]): number {
  const a=normalizedHand(prev), b=normalizedHand(next);
  if (!a || !b) throw new RangeError("세 음의 건반 자리 필요");
  return Math.abs(a[1]-b[1]) + Math.abs(a[2]-b[2]);
}

export interface Par { cost: number; hands: Hand[] }
export function parFor(prev: Hand, chord: Chord): Par {
  let cost = Infinity;
  let hands: Hand[] = [];
  for (const {notes} of placements(chord)) {
    const d = moveCost(prev,notes);
    if (d < cost) {cost=d; hands=[notes];}
    else if (d===cost) hands.push(notes);
  }
  return {cost,hands};
}

/** 시작 자리는 자유. 각 층에 이전 최솟값을 저장하는 동적 계획법이다. */
export interface BestPath {cost:number; hands:Hand[]}
export function bestPath(chords: readonly Chord[]): BestPath {
  if (!chords.length) return {cost:0,hands:[]};
  let previous = placements(chords[0]).map(({notes})=>({cost:0,hands:[notes]}));
  for (const chord of chords.slice(1)) {
    previous = placements(chord).map(({notes})=>{
      let best = previous[0];
      let cost=Infinity;
      for (const p of previous) {
        const candidate = p.cost+moveCost(p.hands[p.hands.length-1],notes);
        if (candidate<cost) {cost=candidate;best=p;}
      }
      return {cost,hands:[...best.hands,notes]};
    });
  }
  return previous.reduce((a,b)=>b.cost<a.cost?b:a);
}

export function chooseHint(prev: Hand | null, chord: Chord, following?: Chord | null): Hand {
  const candidates = prev ? parFor(prev,chord).hands : placements(chord).map(p=>p.notes);
  return [...candidates].sort((a,b)=>{
    const next = following ? parFor(a,following).cost - parFor(b,following).cost : 0;
    return next || (!prev ? Math.abs(a[1]+a[2]-128)-Math.abs(b[1]+b[2]-128) : 0);
  })[0];
}
