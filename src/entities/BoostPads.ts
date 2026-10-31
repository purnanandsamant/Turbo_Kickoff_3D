import * as THREE from 'three';
import { BOOST, BOOST_PADS } from '../config/game';
import { Car } from './Car';

interface Pad {
  x: number;
  z: number;
  cooldown: number; // seconds until it lights up again (0 = ready)
  glow: THREE.MeshBasicMaterial;
  orb: THREE.Mesh;
}

// Glowing pads on the field. Drive over one to get +25 boost.
export class BoostPads {
  readonly group = new THREE.Group();
  private pads: Pad[] = [];
  private time = 0;
  private readyColor = new THREE.Color(BOOST_PADS.color);
  private usedColor = new THREE.Color('#5a5440');

  constructor() {
    const ringGeo = new THREE.RingGeometry(BOOST_PADS.radius * 0.6, BOOST_PADS.radius, 32);
    const orbGeo = new THREE.OctahedronGeometry(0.5);
    for (const [x, z] of BOOST_PADS.positions) {
      const glow = new THREE.MeshBasicMaterial({ color: BOOST_PADS.color, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(ringGeo, glow);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, 0.03, z);
      this.group.add(ring);

      const orb = new THREE.Mesh(orbGeo, glow);
      orb.position.set(x, 1, z);
      this.group.add(orb);

      this.pads.push({ x, z, cooldown: 0, glow, orb });
    }
  }

  // Runs every physics step: hand out boost to cars driving over ready pads.
  update(cars: Car[], dt: number): void {
    for (const pad of this.pads) {
      if (pad.cooldown > 0) {
        pad.cooldown = Math.max(0, pad.cooldown - dt);
        continue;
      }
      for (const car of cars) {
        const p = car.body.translation();
        const close = Math.hypot(p.x - pad.x, p.z - pad.z) < BOOST_PADS.radius && p.y < 3;
        if (close && car.boost < BOOST.max) {
          car.boost = Math.min(BOOST.max, car.boost + BOOST_PADS.amount);
          pad.cooldown = BOOST_PADS.cooldown;
          break;
        }
      }
    }
  }

  // Runs every frame: ready pads pulse and spin, used pads go dim.
  render(dt: number): void {
    this.time += dt;
    for (const pad of this.pads) {
      const ready = pad.cooldown === 0;
      if (ready) {
        const pulse = 0.75 + 0.25 * Math.sin(this.time * 5);
        pad.glow.color.copy(this.readyColor).multiplyScalar(pulse);
      } else {
        pad.glow.color.copy(this.usedColor);
      }
      pad.orb.visible = ready;
      pad.orb.rotation.y += dt * 2;
      pad.orb.position.y = 1 + Math.sin(this.time * 3) * 0.2;
    }
  }

  reset(): void {
    for (const pad of this.pads) pad.cooldown = 0;
  }
}
