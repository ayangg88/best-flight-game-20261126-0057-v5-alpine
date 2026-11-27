// The flight model: one bush plane, no drawing and no browser in it. Throttle, lift, stall,
// bank and turn, wind and downdrafts, fuel burn, landing and crash detection. step() takes
// the pilot's controls for one fixed step and returns what happened as bit flags.

import { PLANE } from './config.js';

export const EVENT_NONE = 0;
export const EVENT_LANDED = 1;
export const EVENT_TOOK_OFF = 2;
export const EVENT_CRASHED = 4;
export const EVENT_STALL = 8;
export const EVENT_FUEL_EMPTY = 16;
export const EVENT_REFUELLED = 32;

/** Controls for one step: turn -1..1, pitch -1..1 (up positive), throttleTarget 0..1. */
export function createPlane(terrain) {
  const state = {
    distance: 400,
    lateral: 0,
    alt: 0,
    speed: 0,
    heading: 90,
    pitch: 0,
    roll: 0,
    throttle: 0,
    fuel: PLANE.fuelCapacity,
    damage: 0,
    verticalSpeed: 0,
    onGround: true,
    engineOut: false,
    stalled: false,
    propAngle: 0,
    landedStrip: null,
    parkedTime: 0,
  };

  function reset() {
    state.distance = 400;
    state.lateral = 0;
    state.alt = terrain.strips[0].alt + 1.2;
    state.speed = 0;
    state.heading = 90;
    state.pitch = 0;
    state.roll = 0;
    state.throttle = 0;
    state.fuel = PLANE.fuelCapacity;
    state.damage = 0;
    state.verticalSpeed = 0;
    state.onGround = true;
    state.engineOut = false;
    state.stalled = false;
    state.propAngle = 0;
    state.landedStrip = terrain.strips[0];
    state.parkedTime = 0;
  }

  /**
   * One fixed step. Returns event flags. `controls` is { turn, pitch, throttle, throttleDelta }.
   * Heading 90 means flying down the valley (+distance); turning changes it and the lateral
   * position follows the heading. The ground rises under the plane, so altitude alone never
   * tells the pilot they are safe — height above the floor does.
   */
  function step(dt, controls, wind) {
    let events = EVENT_NONE;
    const wasAirborne = !state.onGround;

    // Throttle lever: direct set, or nudge it up/down a notch.
    if (controls.throttle !== undefined) state.throttle = controls.throttle;
    else if (controls.throttleDelta) state.throttle += controls.throttleDelta * dt * 0.8;
    state.throttle = Math.max(0, Math.min(1, state.throttle));

    // Fuel: the engine drinks with the throttle; an empty tank is a glider.
    if (!state.onGround || state.throttle > 0) {
      state.fuel -= (PLANE.fuelBurnIdle + PLANE.fuelBurnPower * state.throttle * state.throttle) * dt;
    }
    if (state.fuel <= 0) {
      state.fuel = 0;
      if (!state.engineOut) {
        state.engineOut = true;
        events |= EVENT_FUEL_EMPTY;
      }
    }

    const power = state.engineOut ? 0 : state.throttle;
    const targetSpeed = power * PLANE.maxSpeed;
    const accel = state.onGround ? 6.5 : 3.2;
    state.speed += Math.max(-8 * dt, Math.min(accel * dt, targetSpeed - state.speed));
    if (state.speed < 0) state.speed = 0;

    // Bank follows the stick; the heading follows the bank.
    const targetRoll = controls.turn * 0.65;
    state.roll += (targetRoll - state.roll) * Math.min(1, PLANE.rollResponse * dt);
    const headingRate = PLANE.turnRate * Math.sin(state.roll);
    state.heading += (headingRate * 180) / Math.PI * dt;

    // Pitch: the stick asks for a climb or a descent; the wing answers only above stall.
    const stalledNow = state.speed < PLANE.stallSpeed && !state.onGround;
    if (stalledNow && !state.stalled) events |= EVENT_STALL;
    state.stalled = stalledNow;
    const targetPitch = stalledNow ? -0.35 : controls.pitch * 0.28;
    state.pitch += (targetPitch - state.pitch) * Math.min(1, 2.2 * dt);

    // Vertical speed: climb from pitch and power, sink from stall, wind on top.
    let vs;
    if (state.onGround) {
      vs = 0;
      if (state.speed > PLANE.stallSpeed + 4 && state.pitch > 0.06) {
        state.onGround = false;
        state.landedStrip = null;
        events |= EVENT_TOOK_OFF;
      }
    } else if (stalledNow) {
      vs = -PLANE.stallSink + state.pitch * 6;
    } else {
      vs = Math.sin(state.pitch) * state.speed + (power - 0.45) * PLANE.climbRate * 0.6;
    }
    vs += wind.vertical;
    state.verticalSpeed = vs;
    state.alt += vs * dt;

    // Along and across the valley, pushed sideways by the crosswind. Heading 90 is straight
    // down the valley: distance follows sin(heading), lateral follows -cos(heading).
    const headingRad = (state.heading * Math.PI) / 180;
    state.distance += Math.sin(headingRad) * state.speed * dt;
    state.lateral += -Math.cos(headingRad) * state.speed * dt + wind.cross * dt * (state.onGround ? 0.1 : 1);
    if (state.distance < 0) state.distance = 0;
    if (state.distance > 9000) state.distance = 9000;
    if (state.lateral > 420) state.lateral = 420;
    if (state.lateral < -420) state.lateral = -420;

    // The propeller spins with the engine; parked, it winds down.
    state.propAngle += (power * 28 + 2) * dt * (state.engineOut ? 0.2 : 1);

    // The ground: terrain contact is a landing, a hard landing, or a crash.
    const floor = terrain.floorAt(state.distance);
    const ridge = Math.max(terrain.ridgeAt(state.distance, -1), terrain.ridgeAt(state.distance, 1));
    const agl = state.alt - floor;
    if (agl <= 1.2 && !state.onGround) {
      const strip = terrain.stripUnder(state.distance, state.lateral);
      const descent = -state.verticalSpeed;
      if (strip && state.speed < 46 && descent < PLANE.hardTouchdown && Math.abs(state.roll) < 0.35) {
        state.onGround = true;
        state.alt = strip.alt + 1.2;
        state.verticalSpeed = 0;
        state.pitch = 0;
        state.landedStrip = strip;
        if (descent > PLANE.softTouchdown) state.damage += (descent - PLANE.softTouchdown) * 8;
        events |= EVENT_LANDED;
      } else if (agl <= 0.4) {
        state.damage = 100;
        events |= EVENT_CRASHED;
      } else {
        // Rough ground: a bounce off the valley floor costs damage and speed.
        state.alt = floor + 1.2;
        state.verticalSpeed = Math.abs(state.verticalSpeed) * 0.25;
        state.speed *= 0.82;
        state.damage += 18;
        if (state.damage >= 100) events |= EVENT_CRASHED;
      }
    }
    // A ridge wall is not landable: flying into the rock ends the sortie.
    if (!state.onGround && state.alt > ridge - 8 && Math.abs(state.lateral) > 380) {
      state.damage = 100;
      events |= EVENT_CRASHED;
    }

    // Parked on a strip, the tank fills again.
    if (state.onGround && state.landedStrip && state.fuel < PLANE.fuelCapacity) {
      state.fuel = Math.min(PLANE.fuelCapacity, state.fuel + PLANE.refuelRate * dt);
      if (state.fuel >= PLANE.fuelCapacity) events |= EVENT_REFUELLED;
    }
    state.parkedTime = state.onGround ? state.parkedTime + dt : 0;

    return events;
  }

  reset();
  return { state, reset, step };
}
