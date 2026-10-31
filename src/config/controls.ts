// =============================================================
//  KEYBOARD CONTROLS
//  Each action can have more than one key. Key names come from
//  https://developer.mozilla.org/en-US/docs/Web/API/UI_Events/Keyboard_event_code_values
//  These are the normal keys. Players can change them on the Settings screen.
// =============================================================

export interface KeyLayout {
  forward: string[];
  reverse: string[];
  left: string[];
  right: string[];
  jump: string[];
  boost: string[];
  handbrake: string[];
  ballCam: string[];
  pause: string[];
}

export const PLAYER1_KEYS: KeyLayout = {
  forward: ['KeyW'],
  reverse: ['KeyS'],
  left: ['KeyA'],
  right: ['KeyD'],
  jump: ['Space'],
  boost: ['ShiftLeft'],
  // The PRD also lists Left Ctrl here, but Ctrl + W closes the browser tab
  // and the game can't stop that - so Player 1's handbrake is just C.
  handbrake: ['KeyC'],
  ballCam: ['KeyQ'],
  pause: ['Escape'],
};

export const PLAYER2_KEYS: KeyLayout = {
  forward: ['ArrowUp'],
  reverse: ['ArrowDown'],
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  jump: ['ControlRight', 'Enter'],
  boost: ['ShiftRight'],
  handbrake: ['Slash'],
  ballCam: ['Period'],
  pause: ['Escape'],
};
