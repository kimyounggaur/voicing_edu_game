import { CONFIG } from "./config";
import { CHORDS_BY_ID, bestPath, chooseHint, moveCost, KEYBOARD_LOW, KEYBOARD_HIGH, type Chord, type Hand } from "./music";
import { judge } from "./grade";
import { takeChord, type PickerState, type Link } from "./picker";
import { barsForChord, pointsForCatch, stageForCombo } from "./score";

export type Phase = "ready" | "countIn" | "playing" | "paused" | "ended";
export interface RoundTally {score:number;combo:number;bestCombo:number;passed:number;onTime:number;smooth:number;moves:number}
export interface Occurrence {
  occurrence:number; chord:Chord; issuedBar:number; bars:number; multiplier:number; comboBefore:number;
  missed:boolean; caught:boolean; playingFromBar:number|null;
}
export interface Miss {
  occurrence:number;firstBar:number;chordId:string;link:Link|null;fromHand:Hand|null;
  attempted:readonly number[];suggested:Hand;
}
export interface CatchRecord {
  occurrence:number;chordId:string;issuedBar:number;caughtBar:number;onTime:boolean;
  hand:Hand;cost:number;par:number;points:number;fromHand:Hand|null;fromChordId:string|null;
}
export interface LinkRecord {occurrence:number;link:Link;onTime:boolean;shortest:boolean}
export interface RoundResult {
  roundId:string;tally:RoundTally;moves:number;shortest:number;
  misses:readonly Miss[];catches:readonly CatchRecord[];linkRecords:readonly LinkRecord[];abandoned:boolean;
}
export interface RoundWindow {
  bar:number;occurrence:Occurrence;mode:"fresh"|"retry"|"resume";candidate:Hand|null;
}
export interface RoundState {
  roundId:string;phase:Phase;tempo:number;roundSeconds:number;totalBars:number;bars:"auto"|1|2;
  bar:number;resumeBar:number|null;window:RoundWindow|null;
  current:Occurrence|null;picker:PickerState;liveHand:readonly number[];voicedHand:Hand|null;voicedChord:Chord|null;
  tally:RoundTally;misses:readonly Miss[];catches:readonly CatchRecord[];linkRecords:readonly LinkRecord[];abandoned:boolean;
}
export type RoundEvent = {type:"hand";hand:readonly number[]}|{type:"open"|"bar"|"close";bar:number}|{type:"pause"|"resume"|"abandon"};
export type RoundEffect =
  | {type:"countIn";bar:number}
  | {type:"chord";occurrence:Occurrence}
  | {type:"reserve";bar:number;hand:Hand;occurrence:number}
  | {type:"catch";record:CatchRecord;reserved:boolean}
  | {type:"miss";miss:Miss;first:boolean}
  | {type:"revoice";hand:Hand;cost:number}
  | {type:"end";result:RoundResult};
export interface Transition {state:RoundState;effects:RoundEffect[]}
const unchanged = (state:RoundState):Transition => ({state,effects:[]});
const copyHand = (hand:Hand):Hand => [hand[0],hand[1],hand[2]];
const sameHand = (a:readonly number[],b:readonly number[]) => a.length===b.length && a.every((v,i)=>v===b[i]);

export function createRound(picker:PickerState, options:{roundId:string;tempo?:number;roundSeconds?:number;bars?:"auto"|1|2}):RoundState {
  const tempo = options.tempo??CONFIG.tempo, roundSeconds=options.roundSeconds??CONFIG.roundSeconds;
  if (!(tempo>0 && Number.isFinite(tempo) && roundSeconds>0 && Number.isFinite(roundSeconds))) throw new RangeError("박자와 시간은 양수여야 합니다.");
  if (!picker.queue.length) throw new Error("배운 조가 없습니다.");
  return {
    roundId:options.roundId,phase:"ready",tempo,roundSeconds,totalBars:Math.max(1,Math.round(roundSeconds*tempo/240)),bars:options.bars??"auto",
    bar:-1,resumeBar:null,window:null,current:null,picker,liveHand:[],voicedHand:null,voicedChord:null,
    tally:{score:0,combo:0,bestCombo:0,passed:0,onTime:0,smooth:0,moves:0},misses:[],catches:[],linkRecords:[],abandoned:false,
  };
}
export function resultOf(state:RoundState):RoundResult {
  const shortest = bestPath(state.catches.map(record=>CHORDS_BY_ID.get(record.chordId)!)).cost;
  return {roundId:state.roundId,tally:{...state.tally},moves:state.tally.moves,shortest,
    misses:state.misses,catches:state.catches,linkRecords:state.linkRecords,abandoned:state.abandoned};
}
function firstOrNext(state:RoundState, bar:number):Occurrence {
  const stage=stageForCombo(state.tally.combo);
  const chord=state.picker.queue[0];
  return {occurrence:state.tally.passed+1,chord,issuedBar:bar,
    bars:barsForChord(stage,chord.degree,state.bars==="auto"?undefined:state.bars),multiplier:stage.multiplier,
    comboBefore:state.tally.combo,missed:false,caught:false,playingFromBar:null};
}
function windowFor(state:RoundState,bar:number):RoundWindow|null {
  const current=state.current;
  if (bar<0 || bar>=state.totalBars) return null;
  if (state.resumeBar===bar && current) {
    return current.caught ? null : {bar,occurrence:current,mode:"resume",candidate:null};
  }
  if (!current || (current.caught && current.playingFromBar!==null && bar>=current.playingFromBar+current.bars))
    return {bar,occurrence:firstOrNext(state,bar),mode:"fresh",candidate:null};
  if (!current.caught) return {bar,occurrence:current,mode:"retry",candidate:null};
  return null;
}
function takeCandidate(state:RoundState):Transition {
  const window=state.window;
  if (!window || window.candidate) return unchanged(state);
  const grading=judge(window.occurrence.chord,state.liveHand,state.voicedHand);
  if (!grading.ok) return unchanged(state);
  const hand=copyHand(grading.hand);
  if (state.bar===window.bar && state.phase==="playing") return accept(state,hand,false);
  return {state:{...state,window:{...window,candidate:hand}},effects:[{type:"reserve",bar:window.bar,hand,occurrence:window.occurrence.occurrence}]};
}
function accept(state:RoundState,hand:Hand,reserved:boolean):Transition {
  const current=state.current;
  if (!current || current.caught || !state.window || state.bar!==state.window.bar) return unchanged(state);
  const grade=judge(current.chord,hand,state.voicedHand);
  if (!grade.ok) return unchanged(state);
  const onTime=!current.missed;
  const isFirst=state.voicedHand===null;
  const shortest=!isFirst && grade.kind==="ok.par";
  const stage=stageForCombo(current.comboBefore);
  const points=pointsForCatch(stage,onTime,shortest,isFirst);
  const combo=onTime ? state.tally.combo+1 : 0;
  const record:CatchRecord={occurrence:current.occurrence,chordId:current.chord.id,issuedBar:current.issuedBar,
    caughtBar:state.bar,onTime,hand:copyHand(hand),cost:grade.cost,par:grade.par,points,
    fromHand:state.voicedHand?copyHand(state.voicedHand):null,fromChordId:state.voicedChord?.id??null};
  const link=state.voicedChord?{fromId:state.voicedChord.id,toId:current.chord.id}:null;
  const next:RoundState={...state,
    current:{...current,caught:true,playingFromBar:state.bar,bars:onTime?current.bars:barsForChord(stageForCombo(0),current.chord.degree)},
    window:null,voicedHand:copyHand(hand),voicedChord:current.chord,
    tally:{...state.tally,score:state.tally.score+points,combo,bestCombo:Math.max(state.tally.bestCombo,combo),
      onTime:state.tally.onTime+Number(onTime),smooth:state.tally.smooth+Number(onTime&&shortest),moves:state.tally.moves+grade.cost},
    catches:[...state.catches,record],linkRecords:link&&onTime?[...state.linkRecords,{occurrence:current.occurrence,link,onTime:true,shortest}]:state.linkRecords};
  return {state:next,effects:[{type:"catch",record,reserved}]};
}
function finish(state:RoundState,abandoned:boolean):Transition {
  const next:RoundState={...state,phase:"ended",window:null,resumeBar:null,abandoned};
  return {state:next,effects:[{type:"end",result:resultOf(next)}]};
}
/** All time boundaries come from a single transport. No timers/audio/Date in this reducer. */
export function transition(state:RoundState,event:RoundEvent):Transition {
  if (state.phase==="ended") return unchanged(state);
  if (event.type==="abandon") return finish(state,true);
  if (event.type==="pause") {
    if (state.phase!=="playing"&&state.phase!=="countIn"&&state.phase!=="ready") return unchanged(state);
    return {state:{...state,phase:"paused",window:null,resumeBar:state.phase==="ready"?null:Math.max(0,state.bar)},effects:[]};
  }
  if (event.type==="resume") {
    if (state.phase!=="paused") return unchanged(state);
    if (state.resumeBar===null) return unchanged({...state,phase:"ready"});
    const bar=state.resumeBar;
    return {state:{...state,phase:"countIn",resumeBar:bar},effects:[{type:"countIn",bar}]};
  }
  if (state.phase==="paused") return unchanged(state);
  if (event.type==="hand") {
    // Keep only distinct, playable MIDI integers; invalid input is never silently made a valid shell.
    if (event.hand.length>3 || new Set(event.hand).size!==event.hand.length || event.hand.some(n=>!Number.isInteger(n)||n<KEYBOARD_LOW||n>KEYBOARD_HIGH)) return unchanged(state);
    const liveHand=[...event.hand].sort((a,b)=>a-b);
    if (sameHand(liveHand,state.liveHand)) return unchanged(state);
    const next:RoundState={...state,liveHand};
    if (state.phase==="ready") {
      if (judge(state.picker.queue[0],liveHand).ok) return {state:{...next,phase:"countIn"},effects:[{type:"countIn",bar:0}]};
      return unchanged(next);
    }
    const candidate=takeCandidate(next);
    if (candidate.effects.length) return candidate;
    // A pending change locks its first accepted hand. Before acceptance, an actual
    // revoice of the still-sounding chord may update the next link's reference.
    if (candidate.state.window && (candidate.state.window.candidate || candidate.state.window.bar===state.bar || !next.current?.caught)) return candidate;
    if (next.phase==="playing" && next.current?.caught && next.voicedHand) {
      const grading=judge(next.current.chord,liveHand);
      if (grading.ok && !sameHand(grading.hand,next.voicedHand)) {
        const hand=copyHand(grading.hand),cost=moveCost(next.voicedHand,hand);
        return {state:{...next,voicedHand:hand,tally:{...next.tally,moves:next.tally.moves+cost}},effects:[{type:"revoice",hand,cost}]};
      }
    }
    return unchanged(next);
  }
  if (state.phase!=="countIn"&&state.phase!=="playing") return unchanged(state);
  if (event.type==="open") {
    const expected=state.resumeBar??state.bar+1;
    if (event.bar!==expected || state.window?.bar===event.bar) return unchanged(state);
    const window=windowFor(state,event.bar);
    return window?takeCandidate({...state,window}):unchanged(state);
  }
  if (event.type==="bar") {
    const expected=state.resumeBar??state.bar+1;
    if (event.bar!==expected) return unchanged(state);
    if (event.bar>=state.totalBars) return finish(state,false);
    // If a poll jumped directly to the beat, still inspect the hand at this boundary.
    const window=state.window?.bar===event.bar?state.window:windowFor(state,event.bar);
    let next:RoundState={...state,bar:event.bar,phase:"playing",resumeBar:null,window};
    const effects:RoundEffect[]=[];
    if (window?.mode==="fresh") {
      const taken=takeChord(state.picker);
      next={...next,picker:taken.picker,current:window.occurrence,tally:{...state.tally,passed:state.tally.passed+1}};
      effects.push({type:"chord",occurrence:window.occurrence});
    }
    if (window?.candidate) {
      const caught=accept(next,window.candidate,true);
      return {state:caught.state,effects:[...effects,...caught.effects]};
    }
    const caught=takeCandidate(next);
    return {state:caught.state,effects:[...effects,...caught.effects]};
  }
  if (event.type==="close") {
    if (state.phase!=="playing" || state.bar!==event.bar || state.window?.bar!==event.bar || !state.current || state.current.caught) return unchanged(state);
    const current=state.current;
    if (current.missed) {
      const miss=state.misses.find(m=>m.occurrence===current.occurrence)!;
      return {state:{...state,window:null},effects:[{type:"miss",miss,first:false}]};
    }
    const link=state.voicedChord?{fromId:state.voicedChord.id,toId:current.chord.id}:null;
    const miss:Miss={occurrence:current.occurrence,firstBar:state.bar,chordId:current.chord.id,link,
      fromHand:state.voicedHand?copyHand(state.voicedHand):null,attempted:[...state.liveHand],
      suggested:copyHand(chooseHint(state.voicedHand,current.chord,state.picker.queue[0]))};
    const next:RoundState={...state,window:null,current:{...current,missed:true},
      tally:{...state.tally,combo:0},misses:[...state.misses,miss],
      linkRecords:link?[...state.linkRecords,{occurrence:current.occurrence,link,onTime:false,shortest:false}]:state.linkRecords};
    return {state:next,effects:[{type:"miss",miss,first:true}]};
  }
  return unchanged(state);
}

/** Projection of the pending bar for lookahead scheduling; does not issue the occurrence. */
export function previewAtBar(state:RoundState,bar:number):{chord:Chord;barIndex:number;combo:number;hand:Hand|null}|null {
  if (state.phase==="ended"||state.phase==="paused"||bar<0||bar>=state.totalBars) return null;
  const window=state.window?.bar===bar?state.window:windowFor(state,bar);
  const occurrence=window?.occurrence??state.current;
  if (!occurrence) return null;
  if (window) {
    return {chord:occurrence.chord,barIndex:window.candidate?0:Math.max(0,bar-(occurrence.playingFromBar??occurrence.issuedBar)),
      combo:window.candidate&&!occurrence.missed?state.tally.combo+1:0,hand:window.candidate};
  }
  return {chord:occurrence.chord,barIndex:Math.max(0,bar-(occurrence.playingFromBar??occurrence.issuedBar)),combo:state.tally.combo,hand:occurrence.caught?state.voicedHand:null};
}
