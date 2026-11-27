// The sortie: which mission is flying, what its goal is, and whether it is done. The flight
// model owns the aeroplane; this owns the reason to fly it — rings to thread, crates to drop,
// a climber to fetch — plus the clock, the score and the end of the flight.

import { MISSIONS, SCORE } from './config.js';
import { EVENT_CRASHED, EVENT_LANDED, EVENT_TOOK_OFF } from './plane.js';

export const FLIGHT_EVENT_NONE = 0;
export const FLIGHT_EVENT_RING = 1;
export const FLIGHT_EVENT_CRATE_HIT = 2;
export const FLIGHT_EVENT_CRATE_MISS = 4;
export const FLIGHT_EVENT_PICKUP = 8;
export const FLIGHT_EVENT_HOME = 16;
export const FLIGHT_EVENT_COMPLETE = 32;
export const FLIGHT_EVENT_CRASH = 64;
export const FLIGHT_EVENT_LANDED = 128;

export function createFlight(terrain) {
  const state = {
    mission: MISSIONS[0],
    phase: 'ready',
    elapsed: 0,
    timeLeft: MISSIONS[0].timeLimit,
    score: 0,
    ringsPassed: 0,
    cratesLeft: 0,
    cratesDropped: 0,
    cratesHit: 0,
    pickedUp: false,
    landedHome: false,
    message: '',
    messageTime: 0,
    bestTime: null,
    fallingCrates: [],
    softLanding: false,
    lastDamage: 0,
  };

  function selectMission(index) {
    state.mission = MISSIONS[index];
    state.timeLeft = state.mission.timeLimit;
    state.cratesLeft = state.mission.crates;
  }

  function reset(missionIndex) {
    selectMission(missionIndex);
    for (const ring of terrain.rings) ring.passed = false;
    state.phase = 'flying';
    state.elapsed = 0;
    state.score = 0;
    state.ringsPassed = 0;
    state.cratesDropped = 0;
    state.cratesHit = 0;
    state.pickedUp = false;
    state.landedHome = false;
    state.message = state.mission.brief;
    state.messageTime = 6;
    state.fallingCrates = [];
    state.softLanding = false;
  }

  function announce(text, seconds) {
    state.message = text;
    state.messageTime = seconds;
  }

  function dropCrate(planeState) {
    if (state.mission.crates === 0 || state.cratesLeft <= 0) return false;
    if (planeState.onGround) return false;
    state.cratesLeft -= 1;
    state.cratesDropped += 1;
    state.fallingCrates.push({
      distance: planeState.distance,
      lateral: planeState.lateral,
      alt: planeState.alt,
      speed: planeState.speed,
      landed: false,
    });
    return true;
  }

  function finish() {
    state.phase = 'complete';
    const bonus = Math.max(0, Math.round(state.timeLeft)) * SCORE.timeBonusPerSecond;
    state.score += bonus;
    announce(`Mission complete! Time bonus +${bonus}.`, 8);
    return FLIGHT_EVENT_COMPLETE;
  }

  /**
   * Advance the sortie one fixed step. `planeEvents` are the flight model's flags for this
   * step; `planeState` is the aeroplane. Returns flight event flags for sounds and the HUD.
   */
  function step(dt, planeState, planeEvents) {
    let events = FLIGHT_EVENT_NONE;
    if (state.phase !== 'flying') return events;
    state.elapsed += dt;
    state.timeLeft -= dt;
    if (state.messageTime > 0) state.messageTime -= dt;

    // Falling crates: they keep the plane's speed, fall fast, and land where they land.
    for (const crate of state.fallingCrates) {
      if (crate.landed) continue;
      crate.distance += crate.speed * dt;
      crate.alt -= 26 * dt;
      const floor = terrain.floorAt(crate.distance);
      if (crate.alt <= floor + 1) {
        crate.landed = true;
        const hut = terrain.hut;
        const hit = Math.abs(crate.distance - hut.distance) < 55 && Math.abs(crate.lateral - hut.lateral) < 55;
        if (hit) {
          state.cratesHit += 1;
          state.score += SCORE.crateHit;
          announce(`Crate on target! ${state.cratesHit} of ${state.mission.crates} delivered.`, 4);
          events |= FLIGHT_EVENT_CRATE_HIT;
        } else {
          state.score += SCORE.crateMiss;
          announce('Crate down, off the target — closer next time.', 3);
          events |= FLIGHT_EVENT_CRATE_MISS;
        }
      }
    }

    // Rings: thread the glowing gate and it counts.
    if (state.mission.rings > 0) {
      for (const ring of terrain.rings) {
        if (ring.passed) continue;
        const dDist = Math.abs(planeState.distance - ring.distance);
        if (dDist < 14) {
          const dLat = planeState.lateral - ring.lateral;
          const dAlt = planeState.alt - ring.alt;
          if (Math.hypot(dLat, dAlt) < ring.radius) {
            ring.passed = true;
            state.ringsPassed += 1;
            state.score += SCORE.ring;
            announce(`Ring ${state.ringsPassed} of ${state.mission.rings}! +${SCORE.ring}`, 3);
            events |= FLIGHT_EVENT_RING;
          }
        }
      }
    }

    // The high strip: park there a moment and the climber climbs aboard.
    if (state.mission.id === 0 && !state.pickedUp && planeState.onGround && planeState.landedStrip && planeState.landedStrip.id === 1) {
      if (planeState.parkedTime > 2.5) {
        state.pickedUp = true;
        state.score += SCORE.pickup;
        announce('Climber aboard! Now fly them home to BASE strip.', 5);
        events |= FLIGHT_EVENT_PICKUP;
      }
    }

    if (planeEvents & EVENT_CRASHED) {
      state.phase = 'crashed';
      announce('Crashed. The mountains keep this one.', 8);
      return events | FLIGHT_EVENT_CRASH;
    }

    if (planeEvents & EVENT_LANDED) {
      events |= FLIGHT_EVENT_LANDED;
      const strip = planeState.landedStrip;
      const soft = planeState.damage - state.lastDamage < 5;
      if (soft && state.phase === 'flying') {
        state.score += SCORE.softLanding;
        state.softLanding = true;
      }
      if (strip && strip.id === 0 && state.phase === 'flying') {
        const done =
          (state.mission.id === 0 && state.pickedUp) ||
          (state.mission.id === 1 && state.cratesHit === state.mission.crates && state.cratesDropped === state.mission.crates) ||
          (state.mission.id === 2 && state.ringsPassed === state.mission.rings);
        if (done) {
          state.landedHome = true;
          state.score += SCORE.homeLanding;
          events |= FLIGHT_EVENT_HOME;
          return events | finish();
        }
        if (state.mission.id === 0 && !state.pickedUp) announce('Refuelling at BASE. The climber waits on the HIGH strip.', 4);
        else if (state.mission.id === 1 && state.cratesHit < state.mission.crates) announce('Refuelling at BASE. The hut still needs crates.', 4);
        else if (state.mission.id === 2 && state.ringsPassed < state.mission.rings) announce('Refuelling at BASE. Rings still hang in the valley.', 4);
      }
    }

    if (planeEvents & EVENT_TOOK_OFF) announce('Airborne. Fly smooth, watch the fuel.', 3);

    if (state.timeLeft <= 0) {
      state.phase = 'crashed';
      state.timeLeft = 0;
      announce('Out of time — the sun cleared the ridge.', 8);
      return events | FLIGHT_EVENT_CRASH;
    }
    state.lastDamage = planeState.damage;
    return events;
  }

  return { state, selectMission, reset, dropCrate, step, announce };
}
