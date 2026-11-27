// Alpine Dawn Rescue — every tuning number, colour and mission definition in one place.
// The view is a fixed 1280x720 logical field; the renderer scales it to the window, so no
// rule below depends on the screen size. Distances are metres, speeds metres per second,
// altitudes metres above sea level; the HUD converts to feet and knots for display.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Where the best time for each mission is kept between visits (this browser only). */
export const BEST_KEY = 'alpine-dawn-rescue.best-times';

export const PLANE = {
  /** Top speed at full throttle, level flight. */
  maxSpeed: 62,
  /** Below this the wing stops flying and the nose drops. */
  stallSpeed: 21,
  /** How fast the engine answers the throttle lever. */
  throttleResponse: 0.9,
  /** Climb you get at full power, clean. */
  climbRate: 7.5,
  /** Sink when stalled, and how hard a stall drops the nose. */
  stallSink: 9,
  /** Turn rate at full bank, radians per second. */
  turnRate: 0.55,
  /** How quickly the bank follows the stick. */
  rollResponse: 2.4,
  /** Fuel in litres; the tank is small on purpose — strips are the plan. */
  fuelCapacity: 60,
  /** Litres per second at idle, plus this times throttle squared. */
  fuelBurnIdle: 0.02,
  fuelBurnPower: 0.11,
  /** Landing is safe below this descent rate; harder costs damage. */
  softTouchdown: 3.2,
  hardTouchdown: 6.5,
  /** Refuel rate while parked on a strip, litres per second. */
  refuelRate: 6,
};

export const MISSIONS = [
  {
    id: 0,
    key: '1',
    name: 'Climber Pickup',
    short: 'PICKUP',
    brief: 'A climber waits on the high strip at 6,200 m. Land there, pick them up, and bring them home to base strip.',
    goal: 'Land on the high strip, then land back home.',
    timeLimit: 360,
    rings: 0,
    crates: 0,
  },
  {
    id: 1,
    key: '2',
    name: 'Supply Drop',
    short: 'SUPPLY',
    brief: 'The refuge hut at 3,400 m is snowed in. Drop all 3 crates on the orange target, then land home.',
    goal: 'Drop 3 crates on the hut target, then land home.',
    timeLimit: 300,
    rings: 0,
    crates: 3,
  },
  {
    id: 2,
    key: '3',
    name: 'Sunrise Ring Tour',
    short: 'RINGS',
    brief: 'Eight dawn rings hang down the valley. Thread them all before the sun clears the ridge, then land home.',
    goal: 'Fly through all 8 rings, then land home.',
    timeLimit: 240,
    rings: 8,
    crates: 0,
  },
];

/** Points for each thing worth doing. */
export const SCORE = {
  ring: 250,
  crateHit: 400,
  crateMiss: 25,
  pickup: 1000,
  homeLanding: 1000,
  softLanding: 150,
  timeBonusPerSecond: 5,
};

/** Dawn palette: one cold alpine style across sky, rock, snow and glass. */
export const PALETTE = {
  backdrop: '#0d1226',
  skyTop: '#1a2148',
  skyMid: '#4a4a80',
  skyLow: '#c65f3c',
  horizonGlow: '#ffb36b',
  sunCore: '#ffd9a0',
  sunHalo: '#ff9a4d',
  ridgeFar: '#8b96c0',
  ridgeMid: '#5d6a8c',
  ridgeNear: '#39415e',
  snow: '#e8ecf7',
  snowShade: '#b9c2dd',
  rock: '#4a5468',
  valleyFloor: '#6b543c',
  valleyLit: '#a87c52',
  meadow: '#3f5a3a',
  pine: '#1d2f22',
  pineLit: '#2e4a2c',
  lake: '#a8c8de',
  lakeLine: '#d8e8f4',
  strip: '#c9c2b2',
  stripLine: '#f2ead8',
  fog: 'rgba(255, 214, 178, 0.10)',
  fogDeep: 'rgba(200, 210, 235, 0.12)',
  ring: '#ffb03a',
  ringDone: '#7ee787',
  target: '#ff7a3c',
  panel: 'rgba(13, 18, 38, 0.78)',
  panelEdge: 'rgba(255, 179, 107, 0.45)',
  text: '#f4ead9',
  muted: '#b9b3a6',
  amber: '#ffb03a',
  red: '#ff5a4d',
  green: '#7ee787',
  glass: 'rgba(20, 28, 52, 0.62)',
  glassEdge: 'rgba(244, 234, 217, 0.28)',
  dialFace: '#1a2138',
  dialGlow: '#ffd9a0',
  needle: '#ffb03a',
  planeCream: '#f2e8d5',
  planeRed: '#c0392b',
  planeDark: '#2b2f3a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
