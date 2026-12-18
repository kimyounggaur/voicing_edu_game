import { describe, expect, it } from 'vitest';
import { bassRoot, bassLine, planBandBar, nearestSample, normaliseChannels, pitchRate, midiFrequency } from '../src/lib/band';

describe('09: sample selection and recorded channel normalization', () => {
  it('uses closest original recordings, including B4 C5 C#5', () => {
    expect([71, 72, 73].map(nearestSample)).toEqual([72, 72, 72]);
    expect(pitchRate(73, 72)).toBeCloseTo(2 ** (1 / 12));
    expect(midiFrequency(69)).toBe(440);
  });
  it('normalises the strongest RMS channel from the first .5s only', () => {
    const quiet = Float32Array.from([0.1, -0.1, 0.1, -0.1, 0.9, 0.9, 0.9, 0.9]);
    const strong = Float32Array.from([0.2, -0.2, 0.2, -0.2, 0.2, -0.2, 0.2, -0.2]);
    const result = normaliseChannels([quiet, strong], 8);
    expect(result.channel).toBe(1); expect(result.rms).toBeCloseTo(0.2);
    expect(result.data[0]).toBeCloseTo(0.1); expect(result.data[1]).toBeCloseTo(-0.1);
    expect(strong[0]).toBeCloseTo(0.2); // original untouched
  });
  it('protects silence, corrupt samples and clipping', () => {
    expect(normaliseChannels([new Float32Array([0, 0])], 4).usable).toBe(false);
    expect(normaliseChannels([new Float32Array([NaN, 0])], 4).usable).toBe(false);
    const result = normaliseChannels([new Float32Array([0.001, -0.001, 1, -1])], 4);
    expect(Math.max(...result.data.map(Math.abs))).toBeLessThan(1);
  });
});

describe('09: deterministic trio timing', () => {
  it('walks bass with alternating thirds/fifths and next chord approach', () => {
    expect(bassRoot(2)).toBe(50);
    expect(bassLine(2, 'm7', 0)).toEqual([50, 53, 57, 60]);
    expect(bassLine(2, 'm7', 1, 7)).toEqual([50, 57, 53, 44]);
    expect(bassLine(7, '7', 1)).toEqual([43, 50, 47, 50]);
  });
  it('schedules exact swing grid and only known voicings', () => {
    const params = {rootPc: 2, quality: 'm7' as const, barIndex: 0, combo: 20, at: 3, beatSec: .75, hand:[62,65,72]};
    const bar = planBandBar(params);
    expect(bar.filter(e => e.kind === 'bass')).toHaveLength(4);
    expect(bar.filter(e => e.kind === 'hat').map(e => e.at)).toEqual([3.75,5.25]);
    expect(bar.filter(e => e.kind === 'ride').map(e => e.at)).toEqual([3,3.5,3.75,4.25,4.5,5,5.25,5.75]);
    expect(bar.filter(e => e.kind === 'comp')).toEqual([{kind:'comp',at:4.25,beat:1,notes:[62,65,72]}]);
    expect(planBandBar({...params, hand:null}).some(e=>e.kind==='comp')).toBe(false);
  });
  it.each([[60, false, 41, 358, 126], [35, false, 22, 158, 51], [35, true, 27, 200, 69]])('matches expected counts in %i bars', (total, forceOne, codes, rides, compNotes) => {
    let combo=0, barIndex=0, codeIndex=0, length=0, bass=0, hat=0, ride=0, comp=0;
    for(let b=0;b<total;b++) {
      if(length===0){codeIndex=combo%3; length=(forceOne||combo>=5?1:2)*(codeIndex===2?2:1);combo++;barIndex=0;}
      for(const e of planBandBar({rootPc:[2,7,0][codeIndex],quality:(['m7','7','maj7'] as const)[codeIndex],barIndex,combo,hand:[62,65,72],at:b*3,beatSec:.75,nextRootPc:length===1?[7,0,2][codeIndex]:undefined})) {
        if(e.kind==='bass')bass++;else if(e.kind==='hat')hat++;else if(e.kind==='ride')ride++;else if(e.kind==='comp')comp+=e.notes.length;
      }
      length--;barIndex++;
    }
    expect([combo,bass,hat,ride,comp]).toEqual([codes,total*4,total*2,rides,compNotes]);
  });
});
