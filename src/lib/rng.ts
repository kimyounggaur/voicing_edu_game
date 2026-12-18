/** mulberry32; seed 0 is valid. Core state is passed, never read from global randomness. */
export function nextRandom(seed: number): { seed: number; value: number } {
  const nextSeed = (seed + 0x6d2b79f5) >>> 0;
  let t = nextSeed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return {seed: nextSeed, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296};
}

/** Adapter for test and boundary callers. */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    const r = nextRandom(s);
    s = r.seed;
    return r.value;
  };
}
