/**
 * 소리 (설계서 11장): Salamander Grand Piano 녹음 조각을 미리 받아 두었다가 재생.
 * 샘플은 단3도 간격으로 11개만 넣고, 그 사이 음은 재생 속도를 조금 바꿔 냅니다.
 * 브라우저는 사용자가 한 번 누른 뒤에야 소리를 낼 수 있어서 unlock()을 누를 때 부릅니다.
 */
const SAMPLE_FILES: [number, string][] = [
  [48, "C3"], [51, "Ds3"], [54, "Fs3"], [57, "A3"],
  [60, "C4"], [63, "Ds4"], [66, "Fs4"], [69, "A4"],
  [72, "C5"], [75, "Ds5"], [78, "Fs5"],
];

/** 녹음 앞의 짧은 무음을 건너뜀 (초) */
const START_OFFSET = 0.012;

type WithAudioSession = Navigator & { audioSession?: { type: string } };

class Piano {
  private ctx: AudioContext | null = null;
  private buffers = new Map<number, AudioBuffer>();
  private loading: Promise<void> | null = null;
  private master: GainNode | null = null;
  enabled = true;
  loaded = false;

  private context(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === "undefined") return null;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    // 아이폰 무음 스위치를 켜도 소리가 나도록 "재생" 종류로 지정 (iOS 17 이상, 실험 기능)
    try {
      const nav = navigator as WithAudioSession;
      if (nav.audioSession) nav.audioSession.type = "playback";
    } catch {}
    this.ctx = new AC({ latencyHint: "interactive" });
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(this.ctx.destination);
    return this.ctx;
  }

  /** 소리 조각을 모두 받아 둠. 여러 번 불러도 한 번만 받음 */
  load(): Promise<void> {
    if (this.loading) return this.loading;
    const ctx = this.context();
    if (!ctx) return Promise.resolve();
    this.loading = Promise.all(
      SAMPLE_FILES.map(async ([midi, name]) => {
        const url = new URL(`samples/${name}.mp3`, document.baseURI).toString();
        const res = await fetch(url);
        const data = await res.arrayBuffer();
        const buf = await ctx.decodeAudioData(data);
        this.buffers.set(midi, buf);
      }),
    )
      .then(() => {
        this.loaded = true;
      })
      .catch(() => {
        // 소리 없이도 게임은 됨
        this.loading = null;
      });
    return this.loading;
  }

  /** 화면을 누르는 순간에 불러야 함 (브라우저 규칙) */
  unlock(): void {
    const ctx = this.context();
    if (!ctx) return;
    if (ctx.state === "suspended") void ctx.resume();
    // 아주 짧은 무음을 한 번 재생해 두면 아이폰에서 소리 길이 열림
    const b = ctx.createBuffer(1, 1, 22050);
    const s = ctx.createBufferSource();
    s.buffer = b;
    s.connect(ctx.destination);
    s.start(0);
    void this.load();
  }

  private nearest(midi: number): [number, AudioBuffer] | null {
    let best: [number, AudioBuffer] | null = null;
    for (const [m, buf] of this.buffers) {
      if (!best || Math.abs(m - midi) < Math.abs(best[0] - midi)) best = [m, buf];
    }
    return best;
  }

  play(midi: number, gain = 0.7, delay = 0): void {
    if (!this.enabled) return;
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    if (ctx.state === "suspended") void ctx.resume();
    const n = this.nearest(midi);
    if (!n) return;
    const [base, buf] = n;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.pow(2, (midi - base) / 12);
    const g = ctx.createGain();
    const t = ctx.currentTime + delay;
    g.gain.setValueAtTime(gain, t);
    g.gain.setTargetAtTime(0, t + 1.6, 0.35);
    src.connect(g).connect(this.master);
    src.start(t, START_OFFSET);
    src.stop(t + 3);
  }

  /** 세 음을 함께 (살짝 아래부터 굴려서) */
  chord(midis: readonly number[], roll = 0.015): void {
    [...midis].sort((a, b) => a - b).forEach((m, i) => this.play(m, 0.55, i * roll));
  }
}

export const piano = new Piano();

export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
