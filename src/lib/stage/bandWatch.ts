/**
 * 밴드가 박을 지키는지 마디마다 적는다.
 * 저장소는 때를 넘긴 소리를 늦게 내지 않고 버린다(gameDriver.ts의 schedule). 그래서 화면이 소리를 밀면 늦은 소리가 아니라 빠진 박이 생긴다.
 * 베이스는 박마다 꼭 하나씩이므로, 한 마디에 몇 박이 지나갔는지 세면 빠진 박을 안다.
 */
import type { BandEvent } from "@/lib/band";

export interface BarReport {
  bar: number;
  /** 그 마디에서 가장 얇았던 박 여유(초). 한 박도 지나가지 않았으면 0. */
  lead: number;
  /** 울리지 못한 박(0~4) */
  missing: number;
}
const BEATS_PER_BAR = 4;

export class BandWatch {
  private bar: number | null = null;
  private worst = Infinity;
  private beats = new Set<number>();
  private done: BarReport[] = [];
  constructor(private readonly barOf: (at: number) => number) {}
  add(event: BandEvent, lead: number) {
    const bar = this.barOf(event.at);
    if (this.bar !== null && bar !== this.bar) {
      this.done.push({ bar: this.bar, lead: this.beats.size ? this.worst : 0, missing: BEATS_PER_BAR - this.beats.size });
      // 마디를 통째로 건너뛰었으면 그 마디도 적는다.
      for (let b = this.bar + 1; b < bar; b++) this.done.push({ bar: b, lead: 0, missing: BEATS_PER_BAR });
      this.beats.clear();
      this.worst = Infinity;
    }
    this.bar = bar;
    this.worst = Math.min(this.worst, lead);
    if (event.kind === "bass") this.beats.add(event.beat);
  }
  /** 일시정지처럼 예약한 소리를 통째로 지울 때. 세던 마디는 버린다. */
  reset() {
    this.bar = null;
    this.beats.clear();
    this.worst = Infinity;
  }
  /** 끝난 마디를 꺼낸다. 꺼낸 것은 다시 나오지 않는다. */
  take(): BarReport[] {
    const out = this.done;
    this.done = [];
    return out;
  }
}
