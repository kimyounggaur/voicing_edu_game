/** The game uses one continuous seconds axis, even when audio is unavailable.
 * A source switch rebases its origin instead of subtracting unrelated timestamps. */
export interface Clock { nowSec(): number }
export class MusicClock implements Clock {
  private source: "audio" | "performance" | null = null;
  private offset = 0;
  private last = 0;
  private lastFallback = 0;
  constructor(
    private readonly fallback: () => number,
    private readonly audio: () => number | null = () => null,
  ) {}
  nowSec(): number {
    const fallback = this.fallback();
    const audio = this.audio();
    const source = audio !== null && Number.isFinite(audio) ? "audio" : "performance";
    const raw = source === "audio" ? audio! : fallback;
    if (source !== this.source) {
      // The fallback gives the elapsed interval since the previous clock read.
      const target = this.source === null ? raw : this.last + Math.max(0, fallback - this.lastFallback);
      this.offset = target - raw;
      this.source = source;
    }
    this.last = Math.max(this.last, raw + this.offset);
    this.lastFallback = fallback;
    return this.last;
  }
  /** Convert only when audio is available now, without leaking clock origins. */
  toAudioTime(logicalTime: number): number | null {
    const logicalNow = this.nowSec();
    const audioNow = this.audio();
    return audioNow === null ? null : audioNow + logicalTime - logicalNow;
  }
}

export type TimelineEvent = {type: "open" | "bar" | "close"; bar: number; at: number};
const EPSILON = 1e-8;

/** Bar positions are computed directly from t0, never by incrementing elapsed time. */
export class BeatTimeline {
  readonly beatSec: number;
  readonly barSec: number;
  private t0 = 0;
  private active = false;
  private restartBar = 0;
  private nextOpen = 0;
  private nextBar = 0;
  private nextClose = 0;
  private countIndex = 0;
  constructor(
    tempo: number,
    readonly totalBars: number,
    readonly countInBeats: number,
    readonly leadSec: number,
    readonly graceSec: number,
    beatsPerBar = 4,
  ) {
    this.beatSec = 60 / tempo;
    this.barSec = beatsPerBar * this.beatSec;
  }
  start(bar: number, now: number): void {
    this.restartBar = bar;
    this.t0 = now + this.countInBeats * this.beatSec - bar * this.barSec;
    this.nextOpen = this.nextBar = this.nextClose = bar;
    this.countIndex = 0;
    this.active = true;
  }
  stop(): void { this.active = false }
  get running(): boolean { return this.active }
  barAt(bar: number): number { return this.t0 + bar * this.barSec }
  /** Enumerate count-in click events once; callers pass the audio look-ahead horizon. */
  countBeats(horizon: number): {index: number; at: number}[] {
    const out: {index: number; at: number}[] = [];
    if (!this.active) return out;
    while (this.countIndex < this.countInBeats) {
      const at = this.barAt(this.restartBar) + (this.countIndex - this.countInBeats) * this.beatSec;
      if (at > horizon + EPSILON) break;
      out.push({ index: this.countIndex, at });
      this.countIndex++;
    }
    return out;
  }
  /** Return and consume due boundaries. Close is strictly after its timestamp:
   * a hand entering exactly on the closing instant must still be considered. */
  advance(now: number, emit: (event: TimelineEvent) => void): void {
    if (!this.active) return;
    while (this.active) {
      const open = this.nextOpen < this.totalBars ? this.barAt(this.nextOpen) - this.leadSec : Infinity;
      const bar = this.nextBar <= this.totalBars ? this.barAt(this.nextBar) : Infinity;
      const close = this.nextClose < this.totalBars ? this.barAt(this.nextClose) + this.graceSec : Infinity;
      if (open <= now + EPSILON && open <= bar && open <= close) {
        emit({type:"open",bar:this.nextOpen++,at:open});
      } else if (bar <= now + EPSILON && bar <= close && bar <= open) {
        const n = this.nextBar++;
        emit({type:"bar",bar:n,at:bar});
        if(n === this.totalBars) this.stop();
      } else if (close < now - EPSILON && close <= bar && close <= open) {
        emit({type:"close",bar:this.nextClose++,at:close});
      } else break;
    }
  }
  position(now: number) {
    const start = this.barAt(this.restartBar);
    const remaining = Math.max(0,(start - now) / this.beatSec);
    const count = now < start ? Math.max(1, Math.min(this.countInBeats, this.countInBeats - Math.ceil(remaining) + 1)) : 0;
    const absoluteBars = Math.max(this.restartBar, Math.min(this.totalBars, (now - this.t0) / this.barSec));
    const fraction = absoluteBars - Math.floor(absoluteBars);
    return {count,counting:now < start, absoluteBars, fraction, secondsLeft: Math.max(0,(this.totalBars-absoluteBars)*this.barSec)};
  }
}
