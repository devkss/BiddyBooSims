/**
 * Deterministic Seeded PRNG (Mulberry32) for reproducible simulation soak tests,
 * Test Harness runs, and deterministic replay debugging.
 *
 * Default live browser sessions remain backed by native `Math.random` unless
 * `setSimRng(...)` or `withSeededRng(...)` is explicitly invoked.
 */

export type RandomFn = () => number;

const NATIVE_MATH_RANDOM: RandomFn = Math.random.bind(Math);
let activeRng: RandomFn = NATIVE_MATH_RANDOM;

/** Creates a fast, high-quality deterministic Mulberry32 generator returning values in `[0, 1)`. */
export function createSeededRng(seed: number): RandomFn {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Returns the next uniform float in `[0, 1)` from the active simulation PRNG. */
export function simRandom(): number {
  return activeRng();
}

/** Installs a custom PRNG (`null` restores native `Math.random`). */
export function setSimRng(fn: RandomFn | null): void {
  activeRng = fn ?? NATIVE_MATH_RANDOM;
}

/**
 * Executes `fn` with BOTH `simRandom()` and `Math.random()` deterministically driven
 * by a Mulberry32 PRNG seeded with `seed`, unconditionally restoring the prior RNG on exit/throw.
 */
export function withSeededRng<T>(seed: number, fn: () => T): T {
  const prevActive = activeRng;
  const prevMathRandom = Math.random;
  const seeded = createSeededRng(seed);
  activeRng = seeded;
  Math.random = seeded;
  try {
    return fn();
  } finally {
    activeRng = prevActive;
    Math.random = prevMathRandom;
  }
}
