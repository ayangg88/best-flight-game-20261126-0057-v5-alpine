// The screenshot scenes behind ?shot=start|cruise|mission|cockpit. Each one plays the real
// rules forward from a fresh seeded world, steered by a simple autopilot (bank toward the
// next thing that matters, hold a safe height over the floor, throttle up when slow), so the
// frame is what a short flight really looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { EVENT_CRASHED } from './plane.js';
import { FLIGHT_EVENT_CRASH } from './flight.js';
import { SCREEN_COMPLETE, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/**
 * The autopilot's controls for one step: it aims at `target` (a ring, the hut, a strip),
 * keeps a margin over the valley floor, and never lets the speed fall near the stall.
 */
function autopilot(planeState, terrain, target, dropWindow) {
  const floor = terrain.floorAt(planeState.distance);
  const agl = planeState.alt - floor;
  const wantAlt = target ? target.alt + 18 : floor + 90;
  const pitch = wantAlt > planeState.alt + 8 ? 1 : wantAlt < planeState.alt - 8 ? -0.6 : 0;
  let turn = 0;
  if (target) {
    const dLat = target.lateral - planeState.lateral;
    // Steer at the target, but damp with the heading error so the bank settles level.
    const headingError = ((planeState.heading - 90 + 540) % 360) - 180;
    turn = Math.max(-1, Math.min(1, dLat / 60 - headingError / 22));
  }
  const throttle = planeState.speed < 34 ? 0.9 : planeState.speed > 48 ? 0.55 : 0.75;
  const drop = dropWindow && target && Math.abs(planeState.distance - target.distance) < 90;
  return { turn, pitch, throttle, throttleDelta: 0, drop };
}

function flyForward(plane, flight, terrain, seconds, target, dropWindow) {
  for (let i = 0; i < seconds / STEP; i += 1) {
    const controls = autopilot(plane.state, terrain, target, dropWindow);
    const wind = terrain.windAt(plane.state.distance, plane.state.alt, plane.state.lateral);
    const planeEvents = plane.step(STEP, controls, wind);
    const flightEvents = flight.step(STEP, plane.state, planeEvents);
    if (controls.drop) flight.dropCrate(plane.state);
    if (planeEvents & EVENT_CRASHED || flightEvents & FLIGHT_EVENT_CRASH) break;
    if (flight.state.phase === 'complete') break;
  }
}

/**
 * Set the world to the named scene and return the screen to draw, the camera, and the best
 * times to show. Names: start (title over the base strip), cruise (chase view threading a
 * ring), mission (supply drop over the hut), cockpit (cockpit view mid-valley).
 */
export function stageShot(name, plane, flight, terrain) {
  const missionIndex = name === 'mission' ? 1 : 0;
  const ringMission = name === 'cruise' || name === 'cockpit';
  flight.reset(ringMission ? 2 : missionIndex);
  plane.reset();
  if (name !== 'cruise' && name !== 'mission' && name !== 'cockpit') {
    // Title: the plane parked on the base strip at dawn, valley behind it.
    return { screen: SCREEN_TITLE, camera: 'chase', best: ['', '', ''] };
  }
  // Get airborne first: full throttle, gentle climb, straight down the valley.
  for (let i = 0; i < 14 / STEP; i += 1) {
    const wind = terrain.windAt(plane.state.distance, plane.state.alt, plane.state.lateral);
    const planeEvents = plane.step(STEP, { turn: 0, pitch: 1, throttle: 1, throttleDelta: 0 }, wind);
    flight.step(STEP, plane.state, planeEvents);
    if (!plane.state.onGround) break;
  }
  if (name === 'cruise') {
    const nextRing = terrain.rings[1];
    flyForward(plane, flight, terrain, 34, nextRing, false);
    return { screen: SCREEN_PLAY, camera: 'chase', best: ['', '', ''] };
  }
  if (name === 'mission') {
    // Fly toward the hut; the moment the target slides underneath, let the crates go,
    // then hold the frame a beat while the first crate is still falling.
    const target = { distance: terrain.hut.distance - 120, lateral: terrain.hut.lateral - 40, alt: terrain.hut.alt + 60 };
    for (let i = 0; i < 100 / STEP; i += 1) {
      const controls = autopilot(plane.state, terrain, target, true);
      const wind = terrain.windAt(plane.state.distance, plane.state.alt, plane.state.lateral);
      const planeEvents = plane.step(STEP, controls, wind);
      const flightEvents = flight.step(STEP, plane.state, planeEvents);
      if (controls.drop) flight.dropCrate(plane.state);
      if (planeEvents & EVENT_CRASHED || flightEvents & FLIGHT_EVENT_CRASH) break;
      if (flight.state.cratesDropped > 0) {
        for (let j = 0; j < 0.8 / STEP; j += 1) {
          const wind2 = terrain.windAt(plane.state.distance, plane.state.alt, plane.state.lateral);
          const pe = plane.step(STEP, autopilot(plane.state, terrain, target, false), wind2);
          flight.step(STEP, plane.state, pe);
        }
        break;
      }
    }
    return { screen: SCREEN_PLAY, camera: 'chase', best: ['', '', ''] };
  }
  // Cockpit: mid-valley, a ring hanging ahead, instruments lit.
  const nextRing = terrain.rings[2];
  flyForward(plane, flight, terrain, 55, nextRing, false);
  return { screen: SCREEN_PLAY, camera: 'cockpit', best: ['', '', ''] };
}
