import { KeyLayout, PLAYER1_KEYS, PLAYER2_KEYS } from '../config/controls';

// What one player is asking their car to do this step.
export interface PlayerControls {
  throttle: number;  // -1 (reverse) .. 1 (forward)
  steer: number;     // -1 (left) .. 1 (right)
  jump: boolean;     // true only on the step the button went down
  boost: boolean;
  handbrake: boolean;
  ballCam: boolean;  // true only on the step the button went down
}

// Menu moves, so every menu works without a mouse.
export type MenuAction = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back';

// Standard gamepad button numbers (Xbox names / PlayStation names).
interface PadMap {
  A: number; B: number; X: number; Y: number;
  LT: number; RT: number; START: number;
  UP: number; DOWN: number; LEFT: number; RIGHT: number;
}
const STANDARD_PAD: PadMap = {
  A: 0,      // Cross
  B: 1,      // Circle
  X: 2,      // Square
  Y: 3,      // Triangle
  LT: 6,     // L2 / left trigger
  RT: 7,     // R2 / right trigger
  START: 9,
  UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15,
};
// Raw Sony PS3 DualShock 3 HID mapping (used on some browsers/OSes when gp.mapping !== 'standard').
const PS3_RAW_PAD: PadMap = {
  A: 14,     // Cross
  B: 13,     // Circle
  X: 15,     // Square
  Y: 12,     // Triangle
  LT: 8,     // L2
  RT: 9,     // R2
  START: 3,
  UP: 4, DOWN: 6, LEFT: 7, RIGHT: 5,
};
const DEADZONE = 0.2; // ignore tiny stick wobbles

function padMapFor(gp: Gamepad): PadMap {
  if (gp.mapping === 'standard') return STANDARD_PAD;
  const id = gp.id.toLowerCase();
  if ((id.includes('054c') && id.includes('0268')) || id.includes('playstation(r)3') || id.includes('ps3')) {
    return PS3_RAW_PAD;
  }
  return STANDARD_PAD;
}

interface PadState {
  id: string;
  map: PadMap;
  buttons: number[];   // how far each button is pressed (0..1)
  stickX: number;
  stickY: number;
  pressed: Set<number>; // buttons that went down this step
  stickPressed: Set<MenuAction>; // stick pushed into a direction this step
}

// Keeps track of the keyboard and gamepads.
export class Input {
  private held = new Set<string>();
  private pressed = new Set<string>();
  layouts: KeyLayout[] = [PLAYER1_KEYS, PLAYER2_KEYS];
  // One player vs the bot: both keyboard layouts (and any gamepad) drive Player 1.
  singlePlayer = false;
  private gameKeys = new Set<string>();
  private capture: ((code: string) => void) | null = null;

  // Which gamepad belongs to which player (null = keyboard only).
  private padSlots: (number | null)[] = [null, null];
  private pads = new Map<number, PadState>();

  constructor() {
    this.setLayouts(this.layouts);

    window.addEventListener('keydown', (e) => {
      // Waiting for a key on the Settings screen? Give it this key instead.
      if (this.capture) {
        e.preventDefault();
        const done = this.capture;
        this.capture = null;
        done(e.code);
        return;
      }
      // Stop game keys from scrolling the page or triggering browser shortcuts.
      if (this.gameKeys.has(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.held.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    // If the window loses focus, forget every key so nothing gets "stuck".
    window.addEventListener('blur', () => this.held.clear());

    // A new gamepad takes over the next free player slot.
    window.addEventListener('gamepadconnected', (e) => {
      const free = this.padSlots.indexOf(null);
      if (free >= 0 && !this.padSlots.includes(e.gamepad.index)) this.padSlots[free] = e.gamepad.index;
    });
    window.addEventListener('gamepaddisconnected', (e) => {
      this.padSlots = this.padSlots.map((s) => (s === e.gamepad.index ? null : s));
      this.pads.delete(e.gamepad.index);
    });
  }

  setLayouts(layouts: KeyLayout[]): void {
    this.layouts = layouts;
    this.gameKeys = new Set(layouts.flatMap((l) => Object.values(l).flat()));
    this.gameKeys.add('Enter').add('Escape').add('Space');
  }

  // The next key pressed goes to `callback` instead of the game (for remapping).
  captureNextKey(callback: (code: string) => void): void {
    this.capture = callback;
  }

  // Which players have a gamepad (shown on the Settings screen).
  padFor(player: number): number | null {
    return this.padSlots[player];
  }

  // Short display name of the gamepad assigned to `player` (or null).
  padName(player: number): string | null {
    const slot = this.padSlots[player];
    if (slot === null) return null;
    const raw = this.pads.get(slot)?.id;
    if (!raw) return 'Connected';
    const clean = raw.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
    return clean.length > 22 ? clean.slice(0, 21) + '…' : clean || 'Connected';
  }

  // ---------- Keyboard ----------

  // Every key held right now.
  heldKeys(): string[] {
    return [...this.held];
  }

  isHeld(code: string): boolean {
    return this.held.has(code);
  }

  // True only on the first step after the key goes down.
  wasPressed(code: string): boolean {
    return this.pressed.has(code);
  }

  // ---------- Gamepads ----------

  // Read every gamepad. Call once at the start of each physics step.
  pollGamepads(): void {
    const list = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of list) {
      if (!gp) continue;
      // Some browsers only report a pad after a button press: claim a slot then.
      if (!this.padSlots.includes(gp.index)) {
        const free = this.padSlots.indexOf(null);
        if (free < 0) continue;
        this.padSlots[free] = gp.index;
      }
      const prev = this.pads.get(gp.index);
      const map = padMapFor(gp);
      const buttons = gp.buttons.map((b) => (typeof b === 'object' ? b.value || (b.pressed ? 1 : 0) : Number(b)));
      const pressed = new Set<number>();
      buttons.forEach((v, i) => {
        if (v > 0.5 && !(prev && (prev.buttons[i] ?? 0) > 0.5)) pressed.add(i);
      });
      const stickX = Math.abs(gp.axes[0] ?? 0) > DEADZONE ? gp.axes[0] : 0;
      const stickY = Math.abs(gp.axes[1] ?? 0) > DEADZONE ? gp.axes[1] : 0;
      // Pushing the stick firmly counts as a menu move (once per push).
      const stickPressed = new Set<MenuAction>();
      const was = (v: number | undefined, sign: number) => (v ?? 0) * sign > 0.6;
      if (stickY < -0.6 && !was(prev?.stickY, -1)) stickPressed.add('up');
      if (stickY > 0.6 && !was(prev?.stickY, 1)) stickPressed.add('down');
      if (stickX < -0.6 && !was(prev?.stickX, -1)) stickPressed.add('left');
      if (stickX > 0.6 && !was(prev?.stickX, 1)) stickPressed.add('right');
      this.pads.set(gp.index, { id: gp.id, map, buttons, stickX, stickY, pressed, stickPressed });
    }
  }

  // The gamepads that drive a player (in one-player mode, any gamepad).
  private padsFor(player: number): PadState[] {
    if (this.singlePlayer) return player === 0 ? [...this.pads.values()] : [];
    const slot = this.padSlots[player];
    const pad = slot === null ? undefined : this.pads.get(slot);
    return pad ? [pad] : [];
  }

  // ---------- Combined controls ----------

  // The keyboard layouts that drive a player.
  private layoutsFor(player: number): KeyLayout[] {
    if (this.singlePlayer) return player === 0 ? this.layouts : [];
    return [this.layouts[player]];
  }

  // Read one player's keys and gamepad and turn them into car controls.
  getControls(player: number): PlayerControls {
    const held = (pick: (l: KeyLayout) => string[]) => this.layoutsFor(player).some((l) => pick(l).some((c) => this.held.has(c)));
    const hit = (pick: (l: KeyLayout) => string[]) => this.layoutsFor(player).some((l) => pick(l).some((c) => this.pressed.has(c)));
    let throttle = (held((l) => l.forward) ? 1 : 0) - (held((l) => l.reverse) ? 1 : 0);
    let steer = (held((l) => l.right) ? 1 : 0) - (held((l) => l.left) ? 1 : 0);
    let jump = hit((l) => l.jump);
    let boost = held((l) => l.boost);
    let handbrake = held((l) => l.handbrake);
    let ballCam = hit((l) => l.ballCam);

    for (const pad of this.padsFor(player)) {
      const m = pad.map;
      const btn = (idx: number) => pad.buttons[idx] ?? 0;
      // Triggers can be pressed part of the way for gentle driving.
      const padThrottle = btn(m.RT) - btn(m.LT);
      if (throttle === 0 && Math.abs(padThrottle) > 0.05) throttle = padThrottle;
      if (steer === 0 && pad.stickX !== 0) steer = pad.stickX;
      if (steer === 0) steer = (btn(m.RIGHT) > 0.5 ? 1 : 0) - (btn(m.LEFT) > 0.5 ? 1 : 0);
      jump ||= pad.pressed.has(m.A);
      boost ||= btn(m.B) > 0.5;
      handbrake ||= btn(m.X) > 0.5;
      ballCam ||= pad.pressed.has(m.Y);
    }
    return { throttle, steer, jump, boost, handbrake, ballCam };
  }

  // ---------- Menus ----------

  // Menu moves from one player's keys and gamepad: drive keys or the
  // d-pad/stick move, Jump (A) confirms, B or Esc goes back.
  playerMenuActions(player: number): Set<MenuAction> {
    const actions = new Set<MenuAction>();
    const hit = (pick: (l: KeyLayout) => string[]) => this.layoutsFor(player).some((l) => pick(l).some((c) => this.pressed.has(c)));
    if (hit((l) => l.forward)) actions.add('up');
    if (hit((l) => l.reverse)) actions.add('down');
    if (hit((l) => l.left)) actions.add('left');
    if (hit((l) => l.right)) actions.add('right');
    if (hit((l) => l.jump)) actions.add('confirm');
    if (hit((l) => l.pause)) actions.add('back');
    for (const pad of this.padsFor(player)) {
      const m = pad.map;
      if (pad.pressed.has(m.UP)) actions.add('up');
      if (pad.pressed.has(m.DOWN)) actions.add('down');
      if (pad.pressed.has(m.LEFT)) actions.add('left');
      if (pad.pressed.has(m.RIGHT)) actions.add('right');
      pad.stickPressed.forEach((a) => actions.add(a));
      if (pad.pressed.has(m.A)) actions.add('confirm');
      if (pad.pressed.has(m.B) || pad.pressed.has(m.START)) actions.add('back');
    }
    return actions;
  }

  // Menu moves from anyone (both players, plus Enter and Esc).
  menuActions(): Set<MenuAction> {
    const actions = new Set([...this.playerMenuActions(0), ...this.playerMenuActions(1)]);
    if (this.pressed.has('Enter')) actions.add('confirm');
    if (this.pressed.has('Escape')) actions.add('back');
    return actions;
  }

  // Esc or a gamepad's Start button.
  pausePressed(): boolean {
    if (this.pressed.has('Escape')) return true;
    return [...this.pads.values()].some((p) => p.pressed.has(p.map.START));
  }

  // Enter, Space or a gamepad's A button (used to skip the fly-over and replays).
  skipPressed(): boolean {
    if (this.pressed.has('Enter') || this.pressed.has('Space')) return true;
    return [...this.pads.values()].some((p) => p.pressed.has(p.map.A));
  }

  // Call after every physics step, so "just pressed" keys are seen only once.
  endStep(): void {
    this.pressed.clear();
    for (const p of this.pads.values()) {
      p.pressed.clear();
      p.stickPressed.clear();
    }
  }
}
