import './style.css';
import { PHYSICS } from './config/game';
import { Physics } from './core/Physics';
import { Input } from './core/Input';
import { Game } from './core/Game';

// Boot the game, then run the game loop forever.
async function main(): Promise<void> {
  const physics = await Physics.create();
  const input = new Input();
  const game = new Game(physics, input);
  document.getElementById('loading')?.remove();

  // ---- The game loop ----
  // Physics always moves in fixed 1/60 second steps, no matter how fast the
  // screen refreshes. We save up the real time that has passed and spend it
  // in fixed-size chunks. This keeps gameplay identical on every computer.
  const step = 1 / PHYSICS.stepsPerSecond;
  let accumulator = 0;
  let last = performance.now();

  function frame(now: number): void {
    // If the tab was hidden for a while, don't try to catch up all at once.
    const dt = Math.min((now - last) / 1000, 0.25);
    last = now;
    accumulator += dt;

    let steps = 0;
    while (accumulator >= step) {
      game.fixedUpdate();
      accumulator -= step;
      steps++;
    }
    // Only forget "just pressed" keys after a physics step has seen them.
    // (On fast screens some frames have no physics step at all.)
    if (steps > 0) input.endFrame();

    // Draw the scene part-way between the last two physics steps.
    game.render(accumulator / step, dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

main().catch((err) => {
  console.error(err);
  const el = document.getElementById('loading');
  if (el) el.textContent = 'Oops, the game failed to start. See the browser console.';
});
