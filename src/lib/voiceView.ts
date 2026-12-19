import { judge } from "./grade";
import { isBlackKey, KEYBOARD_HIGH, KEYBOARD_LOW, keyLabel, normalizedHand, roleFor, moveCost, type Chord } from "./music";

export const WHITE_KEYS = Array.from({length:KEYBOARD_HIGH-KEYBOARD_LOW+1},(_,i)=>KEYBOARD_LOW+i).filter(m=>!isBlackKey(m));

/** Common local (unrotated) coordinate for the key surface and all voice lines. */
export function keyboardKeyCenter(midi: number): number | undefined {
  if (!Number.isInteger(midi)||midi<KEYBOARD_LOW||midi>KEYBOARD_HIGH) return undefined;
  const whiteIndex = WHITE_KEYS.indexOf(midi);
  return whiteIndex >= 0 ? (whiteIndex + .5) / WHITE_KEYS.length * 100 : WHITE_KEYS.indexOf(midi+1) / WHITE_KEYS.length * 100;
}

export type VoiceLine = {
  voice: "root"|"upper-low"|"upper-high";
  from: number; to:number; fromName:string; toName:string; fromRole:string; toRole:string;
  delta:number; held:boolean; description:string;
};
export function voiceView(previous: readonly number[] | null, current: readonly number[], previousChord:Chord|null, chord:Chord) {
  const a=previous&&normalizedHand(previous), b=normalizedHand(current);
  if (!a || !b || !previousChord || !judge(previousChord,a).ok || !judge(chord,b).ok) return null;
  const lines = b.map((to,i):VoiceLine=>{
    const from=a[i], fromName=keyLabel(from,previousChord), toName=keyLabel(to,chord);
    const fromRole=roleFor(previousChord,from)??"",toRole=roleFor(chord,to)??"";
    const delta=to-from, held=delta===0;
    const direction=held?"유지":Math.abs(delta)===1?(delta>0?"반음 위":"반음 아래"):`${Math.abs(delta)}칸 ${delta>0?"위":"아래"}`;
    return {voice:i===0?"root":i===1?"upper-low":"upper-high",from,to,fromName,toName,fromRole,toRole,delta,held,
      description:held?`${fromName}${fromName!==toName?` → ${toName}`:""} 유지 · ${fromRole}음 → ${toRole}음`:`${i===0?"루트 ":""}${fromName} → ${toName} · ${direction}`};
  });
  const sharedOtherVoice = a.filter(m=>b.includes(m) && a.indexOf(m)!==b.indexOf(m));
  return {lines,cost:moveCost(a,b),sharedOtherVoice};
}
