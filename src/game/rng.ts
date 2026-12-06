// Seeded RNG (mulberry32). Всё состояние — одно целое число в GameState.rng.

/** Следующее число в [0, 1). Меняет state.rng. */
export function nextRandom(holder: { rng: number }): number {
  holder.rng = (holder.rng + 0x6d2b79f5) | 0;
  let t = holder.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Целое в [0, n). */
export function randomInt(holder: { rng: number }, n: number): number {
  return Math.floor(nextRandom(holder) * n);
}
