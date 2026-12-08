// Générateur pseudo-aléatoire déterministe (mulberry32). L'état est stocké dans
// la partie pour que tous les clients d'une partie en ligne obtiennent le même résultat.

export function nextRandom(seedRef: { rng: number }): number {
  let t = (seedRef.rng = (seedRef.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randInt(seedRef: { rng: number }, max: number): number {
  return Math.floor(nextRandom(seedRef) * max);
}

export function pick<T>(seedRef: { rng: number }, arr: readonly T[]): T {
  return arr[randInt(seedRef, arr.length)];
}

export function shuffle<T>(seedRef: { rng: number }, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(seedRef, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
