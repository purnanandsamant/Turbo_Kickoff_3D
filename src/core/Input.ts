// Keeps track of which keys are held down and which were just pressed.
// Milestone 2 adds the player control layouts; Milestone 7 adds gamepads.
export class Input {
  private held = new Set<string>();
  private pressed = new Set<string>();

  constructor() {
    window.addEventListener('keydown', (e) => {
      if (!e.repeat) this.pressed.add(e.code);
      this.held.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    // If the window loses focus, forget every key so nothing gets "stuck".
    window.addEventListener('blur', () => this.held.clear());
  }

  isHeld(code: string): boolean {
    return this.held.has(code);
  }

  // True only on the first frame after the key goes down.
  wasPressed(code: string): boolean {
    return this.pressed.has(code);
  }

  // Call once at the end of every frame.
  endFrame(): void {
    this.pressed.clear();
  }
}
