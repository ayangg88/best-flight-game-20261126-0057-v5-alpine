// Keyboard and pointer input. Held keys give a turn and a pitch; the throttle lever moves in
// notches; one-shot presses (start, drop, pause, camera, mute, mission choice) are queued as
// bit flags and taken once by the loop, so a press between two frames is never lost and never
// counted twice. The mouse steers too: hold and drag sideways to bank, wheel for throttle.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_DROP = 4;
export const ACTION_CAMERA = 8;
export const ACTION_MUTE = 16;
export const ACTION_RESTART = 32;
export const ACTION_MISSION_1 = 64;
export const ACTION_MISSION_2 = 128;
export const ACTION_MISSION_3 = 256;

const TURN_LEFT = new Set(['ArrowLeft', 'KeyA']);
const TURN_RIGHT = new Set(['ArrowRight', 'KeyD']);
const PITCH_UP = new Set(['ArrowUp', 'KeyW']);
const PITCH_DOWN = new Set(['ArrowDown', 'KeyS']);
const THROTTLE_UP = new Set(['Equal', 'NumpadAdd']);
const THROTTLE_DOWN = new Set(['Minus', 'NumpadSubtract']);
const CONFIRM = new Set(['Space', 'Enter']);
const DROP = new Set(['KeyX']);
const PAUSE = new Set(['KeyP', 'Escape']);
const CAMERA = new Set(['KeyC']);
const MUTE = new Set(['KeyM']);
const RESTART = new Set(['KeyR']);
const MISSION = new Map([['Digit1', ACTION_MISSION_1], ['Digit2', ACTION_MISSION_2], ['Digit3', ACTION_MISSION_3]]);

export function createInput(canvas) {
  let left = false;
  let right = false;
  let pitchUp = false;
  let pitchDown = false;
  let throttleUp = false;
  let throttleDown = false;
  let actions = 0;
  let mouseSteer = 0;
  let mouseDown = false;
  let lastMouseX = 0;

  window.addEventListener('keydown', (event) => {
    if (TURN_LEFT.has(event.code)) left = true;
    else if (TURN_RIGHT.has(event.code)) right = true;
    else if (PITCH_UP.has(event.code)) pitchUp = true;
    else if (PITCH_DOWN.has(event.code)) pitchDown = true;
    else if (THROTTLE_UP.has(event.code)) throttleUp = true;
    else if (THROTTLE_DOWN.has(event.code)) throttleDown = true;
    else if (CONFIRM.has(event.code)) { if (!event.repeat) actions |= ACTION_CONFIRM; }
    else if (DROP.has(event.code)) { if (!event.repeat) actions |= ACTION_DROP; }
    else if (PAUSE.has(event.code)) { if (!event.repeat) actions |= ACTION_PAUSE; }
    else if (CAMERA.has(event.code)) { if (!event.repeat) actions |= ACTION_CAMERA; }
    else if (MUTE.has(event.code)) { if (!event.repeat) actions |= ACTION_MUTE; }
    else if (RESTART.has(event.code)) { if (!event.repeat) actions |= ACTION_RESTART; }
    else if (MISSION.has(event.code)) { if (!event.repeat) actions |= MISSION.get(event.code); }
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (TURN_LEFT.has(event.code)) left = false;
    else if (TURN_RIGHT.has(event.code)) right = false;
    else if (PITCH_UP.has(event.code)) pitchUp = false;
    else if (PITCH_DOWN.has(event.code)) pitchDown = false;
    else if (THROTTLE_UP.has(event.code)) throttleUp = false;
    else if (THROTTLE_DOWN.has(event.code)) throttleDown = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = right = pitchUp = pitchDown = throttleUp = throttleDown = false;
    mouseDown = false;
    mouseSteer = 0;
  });
  canvas.addEventListener('pointerdown', (event) => {
    mouseDown = true;
    lastMouseX = event.clientX;
    actions |= ACTION_CONFIRM;
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!mouseDown) return;
    mouseSteer = Math.max(-1, Math.min(1, (event.clientX - lastMouseX) / 90));
  });
  canvas.addEventListener('pointerup', () => {
    mouseDown = false;
    mouseSteer = 0;
  });
  canvas.addEventListener('wheel', (event) => {
    actions |= event.deltaY < 0 ? ACTION_THROTTLE_WHEEL_UP : ACTION_THROTTLE_WHEEL_DOWN;
    event.preventDefault();
  }, { passive: false });

  return {
    /** -1 left, 1 right, 0 neither or both; the mouse drag adds its own bank. */
    turn() {
      const keys = (right ? 1 : 0) - (left ? 1 : 0);
      return Math.max(-1, Math.min(1, keys + mouseSteer));
    },
    /** -1 dive, 1 climb, 0 level. */
    pitch() {
      return (pitchUp ? 1 : 0) - (pitchDown ? 1 : 0);
    },
    /** -1 throttle down, 1 up, 0 holding. */
    throttleDelta() {
      return (throttleUp ? 1 : 0) - (throttleDown ? 1 : 0);
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}

/** Wheel notches ride on the same flag word, in their own bits. */
export const ACTION_THROTTLE_WHEEL_UP = 512;
export const ACTION_THROTTLE_WHEEL_DOWN = 1024;
