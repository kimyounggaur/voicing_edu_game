import { QUALITY_INTERVALS, mod, type Quality } from './music';
import { CONFIG } from './config';
export { midiFrequency } from './music';

/** 원본 11개 녹음(단3도 간격). 누락된 원본은 합성음으로 대체한다. */
export const SAMPLE_FILES = [
  [48, 'C3'], [51, 'Ds3'], [54, 'Fs3'], [57, 'A3'],
  [60, 'C4'], [63, 'Ds4'], [66, 'Fs4'], [69, 'A4'],
  [72, 'C5'], [75, 'Ds5'], [78, 'Fs5'],
] as const;

export const pitchRate = (midi: number, base: number) => 2 ** ((midi - base) / 12);
export function nearestSample(midi: number): number {
  return SAMPLE_FILES.reduce<number>((best, [note]) => Math.abs(note - midi) < Math.abs(best - midi) ? note : best, SAMPLE_FILES[0][0]);
}

/** 가장 강한 채널만 복사. 원본은 수정하지 않고 RMS 0.1, 전체 파형 peak < 1을 지킨다. */
export function normaliseChannels(channels: readonly Float32Array[], sampleRate: number) {
  let channel = -1;
  let rms = 0;
  for (let c = 0; c < channels.length; c++) {
    const data = channels[c];
    const n = Math.min(data.length, Math.floor(sampleRate * .5));
    let sum = 0;
    for (let i = 0; i < n; i++) if (Number.isFinite(data[i])) sum += data[i] ** 2;
    const value = n > 0 ? Math.sqrt(sum / n) : 0;
    if (Number.isFinite(value) && value > rms) { rms = value; channel = c; }
  }
  const input = channels[channel] ?? new Float32Array(channels[0]?.length ?? 0);
  let peak = 0;
  for (const x of input) if (Number.isFinite(x)) peak = Math.max(peak, Math.abs(x));
  const usable = rms > 1e-6 && peak > 0;
  const gain = usable ? Math.min(.1 / rms, .98 / peak) : 0;
  const data = Float32Array.from(input, x => Number.isFinite(x) ? x * gain : 0);
  return {channel, rms, gain, usable, data};
}

export function bassRoot(rootPc: number): number { return 40 + mod(rootPc - 4, 12); }
export function bassLine(rootPc: number, quality: Quality, barIndex: number, nextRootPc?: number): [number, number, number, number] {
  const r = bassRoot(rootPc), {third, seventh} = QUALITY_INTERVALS[quality];
  const even = barIndex % 2 === 0;
  return [r, r + (even ? third : 7), r + (even ? 7 : third), nextRootPc !== undefined ? bassRoot(nextRootPc) + 1 : r + (even ? seventh : 7)];
}

export type BandEvent =
  | {kind: 'bass'; at: number; beat: number; midi: number; beatSec: number}
  | {kind: 'hat' | 'ride'; at: number; beat: number}
  | {kind: 'comp'; at: number; beat: number; notes: readonly number[]};
export type BandBar = {rootPc: number; quality: Quality; barIndex: number; nextRootPc?: number; combo: number; hand: readonly number[] | null; at: number; beatSec: number};

/** 단일 시계에서 계산한 모든 타격. 실제 예약 시각 이전의 이벤트는 호출자가 제외한다. */
export function planBandBar({rootPc, quality, barIndex, nextRootPc, combo, hand, at, beatSec}: BandBar): BandEvent[] {
  const events: BandEvent[] = [];
  const bass = bassLine(rootPc, quality, barIndex, nextRootPc);
  for (let beat = 0; beat < 4; beat++) {
    const time = at + beat * beatSec;
    const swing = time + 2 * beatSec / 3;
    events.push({kind: 'bass', at: time, beat, midi: bass[beat], beatSec});
    if (beat % 2 === 1) events.push({kind: 'hat', at: time, beat});
    if (combo >= CONFIG.stages[1].minCombo) {
      events.push({kind: 'ride', at: time, beat});
      if (beat % 2 === 1 || combo >= CONFIG.stages[3].minCombo) events.push({kind: 'ride', at: swing, beat});
    }
    if (combo >= CONFIG.stages[2].minCombo && beat === 1 && hand?.length === 3) events.push({kind: 'comp', at: swing, beat, notes: [...hand]});
  }
  return events.sort((a,b) => a.at-b.at);
}
