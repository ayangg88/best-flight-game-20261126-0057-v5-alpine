// The valley itself: one seeded heightfield down the flight path, the mountain strips cut
// into it, the refuge hut, the frozen lakes, the pine stands and the wind that lives over it.
// Everything here is a pure function of distance and the seed — no drawing, no browser.

import { createNoise, createRandom } from './random.js';

/** The valley runs this far; beyond it the flight turns home. */
export const VALLEY_LENGTH = 9000;
/** The floor's base height; strips and the hut sit on it. */
export const BASE_ALT = 1180;
/** How far left/right of the centreline the flyable valley is, in metres. */
export const VALLEY_HALF_WIDTH = 420;

export const STRIP_HOME = 0;
export const STRIP_HIGH = 1;

/**
 * Build the terrain for a seed. Returns the queries the flight model and the renderer use.
 * Strips: home at 400 m, high strip at 6,200 m. The hut sits at 3,400 m. Rings for the
 * tour mission hang at fixed distances down the valley.
 */
export function createTerrain(seed) {
  const noise = createNoise(createRandom(seed), 512);
  const ridgeNoise = createNoise(createRandom(seed ^ 0x9e3779b9), 256);

  // The floor rises gently toward the head of the valley, with long swells and a few bowls
  // where the frozen lakes sit. Strips are flattened into it afterwards.
  function rawFloor(distance) {
    const s = distance / 1000;
    return (
      BASE_ALT +
      s * 42 +
      26 * noise(s * 0.9) +
      14 * noise(s * 2.3 + 40) +
      6 * noise(s * 5.1 + 90)
    );
  }

  const strips = [
    { id: STRIP_HOME, name: 'BASE', distance: 400, lateral: 0, length: 260, alt: 0, heading: 90 },
    { id: STRIP_HIGH, name: 'HIGH', distance: 6200, lateral: -60, length: 190, alt: 0, heading: 90 },
  ];
  for (const strip of strips) strip.alt = rawFloor(strip.distance);

  const hut = { distance: 3400, lateral: 120, alt: rawFloor(3400) };

  const lakes = [];
  for (const at of [1500, 2750, 4800, 7100, 8300]) {
    lakes.push({ distance: at, lateral: (at % 3 === 0 ? -140 : 150), radius: 90 + (at % 5) * 12, alt: rawFloor(at) });
  }

  // Pine stands: clusters of trees along the floor and lower slopes, placed by distance.
  const pines = [];
  for (let d = 200; d < VALLEY_LENGTH; d += 55) {
    const onStrip = strips.some((s) => Math.abs(d - s.distance) < s.length / 2 + 60);
    if (onStrip) continue;
    const side = d % 110 < 55 ? -1 : 1;
    const lat = side * (140 + ((d * 37) % 180));
    pines.push({ distance: d, lateral: lat, size: 14 + ((d * 13) % 16), alt: rawFloor(d) });
  }

  // Ring gates for the tour: a winding line down the valley, low over the floor.
  const rings = [];
  for (let i = 0; i < 8; i += 1) {
    const distance = 900 + i * 950;
    const lateral = Math.round(190 * Math.sin(i * 1.35));
    rings.push({
      index: i,
      distance,
      lateral,
      alt: rawFloor(distance) + 55 + 30 * Math.sin(i * 2.1),
      radius: 30,
      passed: false,
    });
  }

  /** Height of the valley floor at a distance along the path. */
  function floorAt(distance) {
    const d = Math.max(0, Math.min(VALLEY_LENGTH, distance));
    let h = rawFloor(d);
    for (const strip of strips) {
      const half = strip.length / 2;
      const over = Math.abs(d - strip.distance);
      if (over < half + 80) {
        const blend = over < half ? 1 : 1 - (over - half) / 80;
        h = h * (1 - blend) + strip.alt * blend;
      }
    }
    return h;
  }

  /** Height of the ridge wall on one side (-1 left, +1 right) at a distance. */
  function ridgeAt(distance, side) {
    const s = distance / 1000;
    const n = ridgeNoise(s * 0.55 + (side < 0 ? 31 : 77));
    const n2 = ridgeNoise(s * 1.7 + (side < 0 ? 13 : 53));
    return floorAt(distance) + 340 + 260 * Math.max(0, n) + 120 * Math.max(0, n2);
  }

  /**
   * The wind at a point: a steady valley breeze that grows with height, gusts that roll
   * through on the noise field, and a downdraft hugging the ridge walls.
   */
  function windAt(distance, alt, lateral) {
    const s = distance / 1000;
    const gust = noise(s * 1.9 + 7) * 3.2 + noise(s * 6.3 + 21) * 1.4;
    const heightFactor = Math.min(1, Math.max(0, (alt - floorAt(distance)) / 260));
    const cross = (2.2 + 3.5 * heightFactor) * Math.sin(s * 0.8 + 1.2) + gust;
    const down = Math.abs(lateral) > 300 ? -1.6 * heightFactor : 0;
    return { cross, vertical: down + gust * 0.25 };
  }

  /** Which strip, if any, the aircraft is over (within its length and width). */
  function stripUnder(distance, lateral) {
    for (const strip of strips) {
      if (Math.abs(distance - strip.distance) < strip.length / 2 && Math.abs(lateral - strip.lateral) < 70) return strip;
    }
    return null;
  }

  return { strips, hut, lakes, pines, rings, floorAt, ridgeAt, windAt, stripUnder };
}
