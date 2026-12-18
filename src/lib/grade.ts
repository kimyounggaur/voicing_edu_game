import {
  KEYBOARD_HIGH, KEYBOARD_LOW, keyLabel, mod, moveCost, normalizedHand, parFor,
  pitchClass, roleFor, shapeIntervals,
  type Chord, type Hand, type Shape,
} from "./music";
import { GRADE_TEXT as GT } from "./strings";

export type GradeKind = "ok.first" | "ok.par" | "ok.far";
export type ErrorKind = "count" | "stay" | "root.missing" | "root.notlow" | "tone.fifth" |
  "tone.root2" | "tone.other" | "role.dup" | "shape.wide";
export type GradeSuccess = {kind:GradeKind; ok:true; hand:Hand; cost:number; par:number; shape:Shape};
export type GradeError = {kind:ErrorKind; ok:false; count?:number; midi?:number; missingRole?:"3"|"7"; distance?:number; targetMidi?:number};
export type GradeResult = GradeSuccess | GradeError;
export type JudgeResult = GradeResult;

function nearestRole(chord: Chord, midi: number, missingRole?: "3"|"7") {
  const roles = missingRole ? [missingRole] : ["3","7"] as const;
  let distance=Infinity, targetMidi=midi, role:"3"|"7" = roles[0];
  for (const r of roles) {
    const pc = pitchClass(r==="3"?chord.third:chord.seventh);
    for (let candidate=KEYBOARD_LOW; candidate<=KEYBOARD_HIGH; candidate++) {
      if (mod(candidate,12)!==pc) continue;
      const delta=Math.abs(candidate-midi);
      if (delta<distance) {distance=delta;targetMidi=candidate;role=r;}
    }
  }
  return {distance,targetMidi,missingRole:role};
}

/** 판정은 원본을 변형하지 않는다. 두 윗음 전체에서 가장 중요한 단일 오류를 선택한다. */
export function judge(chord: Chord, liveNotes: readonly number[], previousHand?: Hand | null): GradeResult {
  const hand = normalizedHand(liveNotes);
  if (!hand) {
    const count=new Set(liveNotes.filter(n=>Number.isInteger(n)&&n>=KEYBOARD_LOW&&n<=KEYBOARD_HIGH)).size;
    return {kind:"count",ok:false,count};
  }
  const [root, mid, high]=hand;
  const rootPc=pitchClass(chord.root);
  if (mod(root,12)===rootPc) {
    const a=mid-root,b=high-root;
    const i=shapeIntervals(chord.quality,"137");
    const j=shapeIntervals(chord.quality,"173");
    const shape:Shape|null=a===i[0]&&b===i[1]?"137":a===j[0]&&b===j[1]?"173":null;
    if (shape) {
      if (!previousHand) return {kind:"ok.first",ok:true,hand,cost:0,par:0,shape};
      const cost=moveCost(previousHand,hand), par=parFor(previousHand,chord).cost;
      return {kind:cost===par?"ok.par":"ok.far",ok:true,hand,cost,par,shape};
    }
  }
  if (previousHand && hand.every((n,i)=>n===previousHand[i])) return {kind:"stay",ok:false};
  if (!hand.some(n=>mod(n,12)===rootPc)) return {kind:"root.missing",ok:false};
  if (mod(root,12)!==rootPc) return {kind:"root.notlow",ok:false,midi:root};
  const uppers = [mid,high];
  const roles=uppers.map(n=>roleFor(chord,n));
  for (const [role,kind] of [["5","tone.fifth"],["1","tone.root2"],[null,"tone.other"]] as const) {
    const index=roles.indexOf(role);
    if (index !== -1) {
      const midi=uppers[index];
      return kind==="tone.other" ? {kind,ok:false,midi,...nearestRole(chord,midi)} : {kind,ok:false,midi};
    }
  }
  if (roles[0]===roles[1]) {
    const missingRole=roles[0]==="3"?"7":"3";
    // 낮은 문제 음의 이동을 설명한다.
    return {kind:"role.dup",ok:false,midi:mid,...nearestRole(chord,mid,missingRole)};
  }
  return {kind:"shape.wide",ok:false,midi:high};
}

export interface Movement {
  fromMidi:number;
  toMidi:number;
  fromName:string;
  toName:string;
  fromRole:string;
  toRole:string;
  distance:number;
}
export function describeMovement(prev: Hand, hand: Hand, chord: Chord, prevChord?: Chord): Movement[] {
  return ([1,2] as const).map(i=>{
    const fromRole=prevChord ? roleFor(prevChord,prev[i])??"" : "";
    return {
      fromMidi:prev[i],toMidi:hand[i],fromName:keyLabel(prev[i],prevChord??chord,false),
      toName:keyLabel(hand[i],chord,false),fromRole,toRole:roleFor(chord,hand[i])??"",
      distance:Math.abs(hand[i]-prev[i]),
    };
  });
}
export function movementText(prev: Hand, hand: Hand, chord: Chord, prevChord?: Chord): string {
  return describeMovement(prev,hand,chord,prevChord).map(m=>{
    const names=m.distance===0 ? (m.fromName===m.toName ? m.toName+" 그대로" : m.fromName+"→"+m.toName+" 같은 건반")
      : m.fromName+"→"+m.toName+" "+m.distance+"칸";
    return names+(m.fromRole&&m.toRole ? "("+m.fromRole+"음→"+m.toRole+"음)" : "");
  }).join(", ");
}

export function feedbackText(result: GradeResult, chord: Chord, prev?: Hand|null, prevChord?: Chord): string {
  const name=chord.name;
  if (result.ok) {
    if (result.kind==="ok.first") return GT.first(name);
    if (result.kind==="ok.far") return GT.far(name,result.cost,result.par);
    const intro=result.cost<=2?GT.smooth:GT.shortest;
    return prev ? intro+" "+movementText(prev,result.hand,chord,prevChord) : intro;
  }
  const note=result.midi===undefined?"이 음":keyLabel(result.midi,chord,false);
  const root=keyLabel(pitchClass(chord.root)+60,chord,false);
  switch(result.kind) {
    case "count": return GT.count(result.count??0);
    case "stay": return GT.stay(name);
    case "root.missing": return GT.rootMissing(root);
    case "root.notlow": return GT.rootNotLow(root);
    case "tone.fifth": return GT.fifth(note);
    case "tone.root2": return GT.rootAgain(note);
    case "tone.other": return GT.other(note,result.distance??0);
    case "role.dup": return GT.duplicate(note,result.missingRole??"3",result.distance??0);
    case "shape.wide": return GT.wide;
  }
}
