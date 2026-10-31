import RAPIER from '@dimforge/rapier3d-compat';
import { PHYSICS } from '../config/game';

// A small wrapper around the Rapier physics world.
// Everything that moves or collides lives in `world`.
export class Physics {
  readonly world: RAPIER.World;
  // Collects "these two things just touched" messages during each step.
  readonly events = new RAPIER.EventQueue(true);

  private constructor() {
    this.world = new RAPIER.World({ x: 0, y: PHYSICS.gravity, z: 0 });
    this.world.timestep = 1 / PHYSICS.stepsPerSecond;
  }

  // Rapier is written in Rust and compiled to WebAssembly, which has to
  // load before we can use it - so creating the world is async.
  static async create(): Promise<Physics> {
    await RAPIER.init();
    return new Physics();
  }

  // Move the simulation forward by one fixed step (1/60 of a second).
  step(): void {
    this.world.step(this.events);
  }

  // Call `fn` for every pair of colliders that started touching this step.
  forEachNewContact(fn: (handle1: number, handle2: number) => void): void {
    this.events.drainCollisionEvents((h1, h2, started) => {
      if (started) fn(h1, h2);
    });
  }
}
