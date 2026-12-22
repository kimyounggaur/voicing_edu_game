/**
 * 화면용 시계. 소리 장치의 시계는 기기에 따라 몇 ms에서 몇십 ms씩 덩어리로 뛴다. 그대로 그리면 유리판이 떨린다.
 * 화면 시계(performance)로 매끈하게 가되, 소리 시계와 벌어진 만큼을 천천히 따라간다. 채점과 소리 예약에는 쓰지 않는다.
 */
export const FOLLOW = 1.5;
export const SNAP = 0.12;
export class StageClock {
  private offset: number | null = null;
  private last = -Infinity;
  private lastPerf = 0;
  constructor(private readonly perf: () => number, private readonly music: () => number) {}
  now(): number {
    const p = this.perf(), gap = this.offset === null ? Infinity : this.music() - (p + this.offset);
    if (this.offset === null || Math.abs(gap) > SNAP) this.offset = this.music() - p;
    else this.offset += gap * (1 - Math.exp(-Math.max(0, p - this.lastPerf) * FOLLOW));
    this.lastPerf = p;
    return (this.last = Math.max(this.last, p + this.offset));
  }
}
