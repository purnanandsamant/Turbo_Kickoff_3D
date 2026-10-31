import RAPIER from '@dimforge/rapier3d-compat';
import { PHYSICS } from '../config/game';

// A small wrapper around the Rapier physics world.
// Everything that moves or collides lives in `world`.
export class Physics {
  readonly world: RAPIER.World;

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
    this.world.step();
  }
}
