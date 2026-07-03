/**
 * Deterministic PRNG (mulberry32). All engine randomness flows through this;
 * Math.random() is forbidden in the engine (ADR-0001, technical-preferences).
 * State is a single uint32 stored in GameState for serializability.
 */

/** Advance the PRNG: returns the next state and a float in [0, 1). */
export function nextRandom(state: number): { state: number; value: number } {
  let a = (state + 0x6d2b79f5) >>> 0;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { state: a, value };
}

/** Fisher-Yates shuffle driven by the seeded PRNG. Returns new array + state. */
export function shuffle<T>(items: readonly T[], rngState: number): { items: T[]; state: number } {
  const result = items.slice();
  let state = rngState;
  for (let i = result.length - 1; i > 0; i--) {
    const r = nextRandom(state);
    state = r.state;
    const j = Math.floor(r.value * (i + 1));
    const a = result[i]!;
    result[i] = result[j]!;
    result[j] = a;
  }
  return { items: result, state };
}

/** Random integer in [0, maxExclusive). */
export function nextInt(state: number, maxExclusive: number): { state: number; value: number } {
  const r = nextRandom(state);
  return { state: r.state, value: Math.floor(r.value * maxExclusive) };
}
