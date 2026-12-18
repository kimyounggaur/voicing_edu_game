import { KEY_ORDER, chordsForKey, type KeyName, type Chord } from "./music";
import { CONFIG } from "./config";
import { nextRandom } from "./rng";
import { statLinkId } from "./stats";

export interface Link {fromId: string; toId: string}
export const linkId = statLinkId;
export interface ReviewEntry {inReview: boolean; lastPlayed: string | null}
export type ReviewMap = Readonly<Record<string, ReviewEntry>>;

/** Ordered intersection: merely unlocking a key does not make it playable. */
export function eligibleKeys(unlockedCount: number, learnedKeys: readonly KeyName[]): KeyName[] {
  return KEY_ORDER.slice(0, Math.max(0, Math.floor(unlockedCount))).filter(key => learnedKeys.includes(key));
}
export function possibleLinks(keys: readonly KeyName[]): Link[] {
  const ordered = KEY_ORDER.filter(key => keys.includes(key));
  const bundles = ordered.map(chordsForKey);
  return bundles.flatMap(([ii,v,i], index) => [
    {fromId:ii.id,toId:v.id}, {fromId:v.id,toId:i.id},
    ...bundles.filter((_,other) => other !== index || ordered.length === 1).map(([to]) => ({fromId:i.id,toId:to.id}))
  ]);
}

/** The oldest missing date sorts first. Tie breaks use deterministic ID code units. */
export function planReview(keys: readonly KeyName[], review: ReviewMap): KeyName[] {
  const chords = keys.flatMap(chordsForKey);
  const byId = new Map(chords.map(chord => [chord.id, chord]));
  const links = possibleLinks(keys).filter(link => review[linkId(link.fromId,link.toId)]?.inReview);
  links.sort((a,b) => {
    const aId = linkId(a.fromId,a.toId), bId = linkId(b.fromId,b.toId);
    const ad = review[aId]?.lastPlayed ?? "", bd = review[bId]?.lastPlayed ?? "";
    return ad < bd ? -1 : ad > bd ? 1 : aId < bId ? -1 : aId > bId ? 1 : 0;
  });
  const plan: KeyName[] = [];
  for (const link of links) {
    const flat = plan.flatMap(chordsForKey);
    if (flat.some((chord, idx) => chord.id === link.fromId && flat[idx+1]?.id === link.toId)) continue;
    const from = byId.get(link.fromId)!, to = byId.get(link.toId)!;
    const addition: KeyName[] = from.degree !== "I" ? [from.key] : plan.at(-1) === from.key ? [to.key] : [from.key,to.key];
    if (plan.length + addition.length > CONFIG.reviewFirstMax) break;
    plan.push(...addition);
  }
  return plan;
}

export interface PickerState {
  readonly keys: readonly KeyName[];
  readonly seed:number;
  readonly lastKey:KeyName | null;
  readonly queue:readonly Chord[];
  readonly reviewKeys:readonly KeyName[];
}
export function weightOfKey(key:KeyName, keys:readonly KeyName[]):number {
  return key === keys.at(-1) ? CONFIG.weights.recentKey : CONFIG.weights.normal;
}
export function weightedKey(keys:readonly KeyName[], lastKey:KeyName|null, value:number):KeyName {
  if (!keys.length) throw new Error("배운 조가 없습니다.");
  if (keys.length===1) return keys[0];
  const candidates = keys.filter(key => key!==lastKey);
  const total = candidates.reduce((sum,key) => sum+weightOfKey(key,keys),0);
  let remaining = Math.max(0,Math.min(value,1-Number.EPSILON))*total;
  for (const key of candidates) {
    remaining-=weightOfKey(key,keys);
    if (remaining<0) return key;
  }
  return candidates[candidates.length-1];
}
/** Fill in indivisible ii–V–I bundles. No random consumption during peek or rendering. */
export function fillPicker(picker:PickerState, minimum:number=CONFIG.futureCodesMin):PickerState {
  if (!picker.keys.length) throw new Error("배운 조가 없습니다.");
  let {seed,lastKey}=picker;
  const queue = [...picker.queue];
  while (queue.length < minimum) {
    const rand = nextRandom(seed);
    seed=rand.seed;
    lastKey=weightedKey(picker.keys,lastKey,rand.value);
    queue.push(...chordsForKey(lastKey));
  }
  return {...picker,seed,lastKey,queue};
}
export function buildPicker(options:{unlockedCount:number; learnedKeys:readonly KeyName[];review?:ReviewMap; seed:number}):PickerState {
  const keys = eligibleKeys(options.unlockedCount,options.learnedKeys);
  if (!keys.length) throw new Error("배운 조가 없습니다.");
  const reviewKeys = planReview(keys,options.review??{});
  return fillPicker({keys,seed:options.seed>>>0,lastKey:reviewKeys.at(-1)??null,queue:reviewKeys.flatMap(chordsForKey),reviewKeys},CONFIG.futureCodesMin+1);
}
export function takeChord(picker:PickerState):{chord:Chord;picker:PickerState} {
  const [chord,...queue] = picker.queue;
  if (!chord) throw new Error("출제 큐가 비었습니다.");
  return {chord,picker:fillPicker({...picker,queue})};
}
