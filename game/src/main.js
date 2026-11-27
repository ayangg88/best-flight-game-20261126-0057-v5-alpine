// Boot and the one loop: input is read every frame, the valley advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is there.
// The game moves between five screens: title, play, paused, over and mission complete.
//
// ?seed=N fixes the valley and the wind. ?shot=start|cruise|mission|cockpit (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { BEST_KEY, MISSIONS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createTerrain } from './terrain.js';
import { createPlane, EVENT_CRASHED, EVENT_FUEL_EMPTY, EVENT_LANDED, EVENT_REFUELLED, EVENT_STALL, EVENT_TOOK_OFF } from './plane.js';
import { createFlight, FLIGHT_EVENT_COMPLETE, FLIGHT_EVENT_CRASH, FLIGHT_EVENT_CRATE_HIT, FLIGHT_EVENT_CRATE_MISS, FLIGHT_EVENT_HOME, FLIGHT_EVENT_LANDED, FLIGHT_EVENT_PICKUP, FLIGHT_EVENT_RING } from './flight.js';
import { ACTION_CAMERA, ACTION_CONFIRM, ACTION_DROP, ACTION_MISSION_1, ACTION_MISSION_2, ACTION_MISSION_3, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_THROTTLE_WHEEL_DOWN, ACTION_THROTTLE_WHEEL_UP, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COMPLETE, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const terrain = createTerrain(seed);
const plane = createPlane(terrain);
const flight = createFlight(terrain);
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBestTimes() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(BEST_KEY) ?? 'null');
    if (Array.isArray(parsed) && parsed.length === 3) return parsed;
  } catch {
    // Storage can be off (private windows): best times then last this visit only.
  }
  return ['', '', ''];
}

function saveBestTime(missionIndex, seconds) {
  const best = readBestTimes();
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const text = `${mins}:${String(secs).padStart(2, '0')}`;
  const current = best[missionIndex];
  const currentSeconds = current ? Number(current.split(':')[0]) * 60 + Number(current.split(':')[1]) : Infinity;
  if (seconds < currentSeconds) {
    best[missionIndex] = text;
    try {
      window.localStorage.setItem(BEST_KEY, JSON.stringify(best));
    } catch {
      // Best time then lasts this visit only.
    }
  }
  return readBestTimes();
}

function runShot(name) {
  const scene = stageShot(name, plane, flight, terrain);
  let painted = 0;
  function paint() {
    const wind = terrain.windAt(plane.state.distance, plane.state.alt, plane.state.lateral);
    renderer.draw({ plane: plane.state, flight, terrain, screen: scene.screen, best: scene.best, camera: scene.camera, time: 3.2, wind, muted: false });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let camera = 'chase';
  let bestTimes = readBestTimes();
  let selectedMission = 0;
  let accumulator = 0;
  let last = performance.now();
  let clock = 0;
  let muted = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startMission(index) {
    selectedMission = index;
    flight.reset(index);
    plane.reset();
    screen = SCREEN_PLAY;
    accumulator = 0;
    announce(`Flying ${MISSIONS[index].name}. ${MISSIONS[index].goal}`);
  }

  function endFlight() {
    screen = SCREEN_OVER;
    announce(`Down in the valley. Score ${flight.state.score}.`);
  }

  function completeMission() {
    screen = SCREEN_COMPLETE;
    bestTimes = saveBestTime(selectedMission, flight.state.elapsed);
    announce(`Mission complete. Score ${flight.state.score}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      muted = audio.toggleMute();
      return;
    }
    if (actions & ACTION_CAMERA && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED)) {
      camera = camera === 'chase' ? 'cockpit' : 'chase';
      return;
    }
    if (actions & ACTION_MISSION_1) { selectedMission = 0; flight.selectMission(0); }
    if (actions & ACTION_MISSION_2) { selectedMission = 1; flight.selectMission(1); }
    if (actions & ACTION_MISSION_3) { selectedMission = 2; flight.selectMission(2); }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_COMPLETE) startMission(selectedMission);
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Flying.');
      }
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_OVER || screen === SCREEN_COMPLETE || screen === SCREEN_PAUSED)) {
      startMission(selectedMission);
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Flying.');
      }
    }
    if (actions & ACTION_DROP && screen === SCREEN_PLAY) {
      if (flight.dropCrate(plane.state)) announce('Crate away!');
    }
    if (actions & ACTION_THROTTLE_WHEEL_UP) plane.state.throttle = Math.min(1, plane.state.throttle + 0.08);
    if (actions & ACTION_THROTTLE_WHEEL_DOWN) plane.state.throttle = Math.max(0, plane.state.throttle - 0.08);
  }

  function step() {
    clock += STEP;
    const wind = terrain.windAt(plane.state.distance, plane.state.alt, plane.state.lateral);
    const planeEvents = plane.step(STEP, {
      turn: input.turn(),
      pitch: input.pitch(),
      throttle: undefined,
      throttleDelta: input.throttleDelta(),
    }, wind);
    const flightEvents = flight.step(STEP, plane.state, planeEvents);
    audio.update(plane.state);
    if (planeEvents & EVENT_STALL) audio.stall();
    if (planeEvents & EVENT_FUEL_EMPTY) announce('Fuel empty — glide her down gently.');
    if (planeEvents & EVENT_LANDED) audio.landing();
    if (planeEvents & EVENT_TOOK_OFF) announce('Airborne.');
    if (planeEvents & EVENT_REFUELLED) announce('Tank full.');
    if (flightEvents & FLIGHT_EVENT_RING) audio.ring();
    if (flightEvents & FLIGHT_EVENT_CRATE_HIT) audio.crateHit();
    if (flightEvents & FLIGHT_EVENT_CRATE_MISS) audio.crateMiss();
    if (flightEvents & FLIGHT_EVENT_PICKUP) audio.pickup();
    if (flightEvents & FLIGHT_EVENT_HOME) audio.complete();
    if (flightEvents & FLIGHT_EVENT_COMPLETE) completeMission();
    else if (flightEvents & FLIGHT_EVENT_CRASH || planeEvents & EVENT_CRASHED) {
      audio.crash();
      endFlight();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const wind = terrain.windAt(plane.state.distance, plane.state.alt, plane.state.lateral);
    renderer.draw({ plane: plane.state, flight, terrain, screen, best: bestTimes, camera, time: clock, wind, muted });
  }

  // Leaving the tab pauses a running flight rather than letting it fly on unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Alpine Dawn Rescue. Press Space or click to fly. 1, 2 or 3 picks a mission.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
