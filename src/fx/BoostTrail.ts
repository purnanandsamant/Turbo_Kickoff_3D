import * as THREE from 'three';
import { TrailStyle } from '../config/cars';
import { Particles } from './Particles';

// Shoots a stream of particles in one of the boost-trail styles from
// config/cars.ts. Used by cars in a match and on the garage turntables.
export class BoostTrail {
  private carry = 0; // fraction of a particle left over from last frame
  private time = 0;
  private start = new THREE.Color();
  private end = new THREE.Color();

  // origin = where the exhaust is, back = direction out of the exhaust,
  // carVel = the car's speed (dots keep a little of it).
  emit(particles: Particles, style: TrailStyle, origin: THREE.Vector3, back: THREE.Vector3, carVel: THREE.Vector3, dt: number): void {
    this.time += dt;
    const pool = style.glow ? particles.glow : particles.soft;
    this.start.set(style.startColor);
    this.end.set(style.endColor);

    this.carry += style.rate * dt;
    const count = Math.floor(this.carry);
    this.carry -= count;
    for (let i = 0; i < count; i++) {
      if (style.rainbow) {
        // Each dot gets the next color of the rainbow.
        this.start.setHSL((this.time * 1.5 + i * 0.03) % 1, 1, 0.5);
        this.end.copy(this.start);
      }
      pool.spawn({
        x: origin.x + rnd() * style.spread,
        y: origin.y + rnd() * style.spread,
        z: origin.z + rnd() * style.spread,
        vx: carVel.x * 0.3 + back.x * style.speed + rnd() * style.jitter,
        vy: carVel.y * 0.3 + back.y * style.speed + style.rise + rnd() * style.jitter,
        vz: carVel.z * 0.3 + back.z * style.speed + rnd() * style.jitter,
        life: style.life * (0.7 + Math.random() * 0.6),
        size: style.size,
        endSize: style.endSize,
        color: this.start,
        endColor: this.end,
        drag: 2,
      });
    }
  }

  stop(): void {
    this.carry = 0;
  }
}

// A random number between -1 and 1.
function rnd(): number {
  return (Math.random() - 0.5) * 2;
}
