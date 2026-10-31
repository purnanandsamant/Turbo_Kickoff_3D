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

// Keeps track of which keys are held down and which were just pressed.
// Milestone 7 adds gamepads.
export class Input {
  private held = new Set<string>();
  private pressed = new Set<string>();
  readonly layouts: KeyLayout[] = [PLAYER1_KEYS, PLAYER2_KEYS];
  private gameKeys: Set<string>;

  constructor() {
    this.gameKeys = new Set(this.layouts.flatMap((l) => Object.values(l).flat()));

    window.addEventListener('keydown', (e) => {
      // Stop game keys from scrolling the page or triggering browser shortcuts.
      if (this.gameKeys.has(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.held.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    // If the window loses focus, forget every key so nothing gets "stuck".
    window.addEventListener('blur', () => this.held.clear());
  }

  // Every key held right now (used by the temporary key-check readout).
  heldKeys(): string[] {
    return [...this.held];
  }

  isHeld(code: string): boolean {
    return this.held.has(code);
  }

  // True only on the first frame after the key goes down.
  wasPressed(code: string): boolean {
    return this.pressed.has(code);
  }

  // Read one player's keys and turn them into car controls.
  getControls(player: number): PlayerControls {
    const keys = this.layouts[player];
    const any = (codes: string[]) => codes.some((c) => this.held.has(c));
    const anyPressed = (codes: string[]) => codes.some((c) => this.pressed.has(c));
    return {
      throttle: (any(keys.forward) ? 1 : 0) - (any(keys.reverse) ? 1 : 0),
      steer: (any(keys.right) ? 1 : 0) - (any(keys.left) ? 1 : 0),
      jump: anyPressed(keys.jump),
      boost: any(keys.boost),
      handbrake: any(keys.handbrake),
      ballCam: anyPressed(keys.ballCam),
    };
  }

  // Menu moves from one player's keys: drive keys move, Jump confirms.
  playerMenuActions(player: number): Set<MenuAction> {
    const keys = this.layouts[player];
    const anyPressed = (codes: string[]) => codes.some((c) => this.pressed.has(c));
    const actions = new Set<MenuAction>();
    if (anyPressed(keys.forward)) actions.add('up');
    if (anyPressed(keys.reverse)) actions.add('down');
    if (anyPressed(keys.left)) actions.add('left');
    if (anyPressed(keys.right)) actions.add('right');
    if (anyPressed(keys.jump)) actions.add('confirm');
    if (anyPressed(keys.pause)) actions.add('back');
    return actions;
  }

  // Menu moves from anyone (both players' keys, plus Enter and Esc).
  menuActions(): Set<MenuAction> {
    const actions = new Set([...this.playerMenuActions(0), ...this.playerMenuActions(1)]);
    if (this.pressed.has('Enter')) actions.add('confirm');
    if (this.pressed.has('Escape')) actions.add('back');
    return actions;
  }

  // Call after every physics step, so "just pressed" keys are seen only once.
  endStep(): void {
    this.pressed.clear();
  }
}
