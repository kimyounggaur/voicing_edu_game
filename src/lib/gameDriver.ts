import { CONFIG } from "./config";
import { BeatTimeline, type Clock } from "./clock";
import { planBandBar, type BandEvent } from "./band";
import { pitchClass } from "./music";
import { transition, resultOf, previewAtBar, type RoundState, type RoundEvent, type RoundResult } from "./round";
import { barsForChord, stageForCombo } from "./score";

/** Port methods receive times on the logical musical axis, not AudioContext's epoch. */
export interface GameAudioPort {
  count(at: number, index: number): void;
  chord(notes: readonly number[], at: number, kind: "catch" | "revoice"): boolean;
  band(event: BandEvent): void;
  signal(kind: "success" | "shortest" | "miss", at: number): void;
  cancel(): void;
}
export const silentGameAudio: GameAudioPort = {
  count: () => {}, chord: () => false, band: () => {}, signal: () => {}, cancel: () => {},
};

export class GameDriver {
  state: RoundState;
  readonly timeline: BeatTimeline;
  private reserved = new Set<number>();
  private scheduled = new Set<string>();
  private disposed = false;
  private quitting = false;
  private ended = false;
  constructor(
    state: RoundState,
    private readonly clock: Clock,
    private readonly audio: GameAudioPort,
    private readonly onEnd: (result: RoundResult) => void,
  ) {
    this.state = state;
    this.timeline = new BeatTimeline(state.tempo, state.totalBars, CONFIG.countInBeats, CONFIG.leadSec, CONFIG.graceSec, CONFIG.beatsPerBar);
  }

  /** All rule changes come through this one transition boundary, never via a render loop. */
  private dispatch(event: RoundEvent, now: number) {
    if (this.disposed) return;
    const {state,effects} = transition(this.state,event);
    this.state=state;
    for(const effect of effects) {
      switch(effect.type) {
        case "countIn":
          this.resetAudio();
          this.timeline.start(effect.bar, now);
          break;
        case "reserve":
          if(this.audio.chord(effect.hand,this.timeline.barAt(effect.bar),"catch")) this.reserved.add(effect.occurrence);
          break;
        case "catch": {
          const {record}=effect;
          if(!this.reserved.has(record.occurrence)) this.audio.chord(record.hand,now,"catch");
          // User can pause and re-enter the same occurrence, but a reserved chord is not scored twice.
          this.reserved.delete(record.occurrence);
          this.audio.signal(!record.onTime || record.cost !== record.par || !record.fromHand ? "success" : "shortest",now);
          break;
        }
        case "revoice":
          this.audio.chord(effect.hand,now,"revoice");
          break;
        case "miss":
          if(effect.first) this.audio.signal("miss",now);
          break;
        case "end":
          if(!this.ended) {
            this.ended=true;this.timeline.stop();this.resetAudio();
            if(!this.quitting) this.onEnd(effect.result);
          }
          break;
      }
    }
  }

  private resetAudio() {
    this.audio.cancel();
    this.scheduled.clear();
    this.reserved.clear();
  }

  /** Timeline advances using the timestamp of each arriving input or poll. */
  private advance(now:number) {
    this.timeline.advance(now,event=>this.dispatch({type:event.type,bar:event.bar},now));
  }

  private schedule(now: number) {
    if(!this.timeline.running) return;
    const horizon=now+CONFIG.leadSec;
    for(const {index,at} of this.timeline.countBeats(horizon)) {
      if(at>=now-.04) this.audio.count(at,index);
    }
    // Upcoming bar is planned only once its acceptance window has opened.
    // Newly available late successes may add future instrumentation, not past strokes.
    const current=this.state.bar;
    for(const bar of [current,current+1]) {
      if(bar<0 || bar>=this.state.totalBars || this.timeline.barAt(bar)>horizon+1e-8) continue;
      const preview=previewAtBar(this.state,bar);
      if(!preview) continue;
      const occ=this.state.window?.bar===bar ? this.state.window.occurrence : this.state.current;
      const caught=Boolean(occ?.caught || (this.state.window?.bar===bar && this.state.window.candidate));
      const bars=occ?.missed && this.state.window?.candidate ?
        barsForChord(stageForCombo(0),preview.chord.degree) : occ?.bars;
      const changeNext=caught && bars!==undefined && preview.barIndex===bars-1;
      const future=this.state.picker.queue[0]?.id===preview.chord.id ? this.state.picker.queue[1] : this.state.picker.queue[0];
      const events=planBandBar({
        rootPc:pitchClass(preview.chord.root),quality:preview.chord.quality,barIndex:preview.barIndex,
        nextRootPc:changeNext && future ? pitchClass(future.root) : undefined,
        combo:preview.combo, hand:preview.hand, at:this.timeline.barAt(bar),beatSec:this.timeline.beatSec,
      });
      for(const event of events) {
        if(event.at>horizon+1e-8 || event.at<now-1e-8) continue;
        const key=`${bar}:${event.kind}:${(event.at-this.timeline.barAt(bar)).toFixed(6)}`;
        if(this.scheduled.has(key)) continue;
        this.scheduled.add(key);
        this.audio.band(event);
      }
    }
  }

  poll() {
    if(this.disposed || this.state.phase==="paused" || this.state.phase==="ended")return;
    const now=this.clock.nowSec();
    this.advance(now);
    this.schedule(now);
  }

  hand(notes:readonly number[]) {
    if(this.disposed || this.state.phase==="paused" || this.state.phase==="ended")return;
    const now=this.clock.nowSec();
    // BeatTimeline does not consume close at the exact closing instant.
    this.advance(now);
    if(this.ended)return;
    this.dispatch({type:"hand",hand:[...notes]},now);
    this.schedule(now);
  }

  pause(advance=true) {
    if(this.disposed || this.state.phase==="paused" || this.state.phase==="ended")return;
    const now=this.clock.nowSec();
    if(advance)this.advance(now);
    if(this.ended)return;
    this.dispatch({type:"pause"},now);
    this.timeline.stop();
    this.resetAudio();
  }

  resume() {
    if(this.disposed || this.state.phase!=="paused")return;
    const now=this.clock.nowSec();
    this.dispatch({type:"resume"},now);
    this.schedule(now);
  }

  quit(): RoundResult {
    this.quitting=true;
    this.dispatch({type:"abandon"},this.clock.nowSec());
    this.timeline.stop();this.resetAudio();
    return resultOf(this.state);
  }

  position() {
    if(this.state.phase==="ready" || !this.timeline.running) {
      const bar=Math.max(0,this.state.bar);
      return {count:0,counting:false,absoluteBars:bar,fraction:0,secondsLeft:Math.max(0,(this.state.totalBars-bar)*this.timeline.barSec)};
    }
    return this.timeline.position(this.clock.nowSec());
  }

  dispose() {
    this.disposed=true;this.timeline.stop();this.resetAudio();
  }
}
