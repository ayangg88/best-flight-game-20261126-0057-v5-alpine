// A small seeded random number generator (mulberry32): the same seed gives the same valley,
// the same wind and the same rings, which is what makes the screenshot scenes repeatable
// and the game fair from one visit to the next.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A smooth 1-D noise value in [-1, 1] built from a seeded table, for ridges and gusts. */
export function createNoise(random, size) {
  const table = new Float32Array(size);
  for (let i = 0; i < size; i += 1) table[i] = random() * 2 - 1;
  return function noise(x) {
    const xi = Math.floor(x);
    const xf = x - xi;
    const a = table[((xi % size) + size) % size];
    const b = table[(((xi + 1) % size) + size) % size];
    const u = xf * xf * (3 - 2 * xf);
    return a + (b - a) * u;
  };
}
