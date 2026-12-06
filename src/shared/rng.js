/**
 * Seeded pseudo-random generator (mulberry32). Use it instead of Math.random
 * so that a scenario with the same seed reproduces exactly.
 *
 * @typedef {Object} Rng
 * @property {() => number} next              uniform in [0, 1)
 * @property {(p: number) => boolean} chance  true with probability p
 * @property {(min: number, max: number) => number} uniform  uniform in [min, max)
 */

/** @param {number} seed @returns {Rng} */
export function createRng(seed = 1) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    chance: (p) => p > 0 && next() < p,
    uniform: (min, max) => min + (max - min) * next(),
  };
}
