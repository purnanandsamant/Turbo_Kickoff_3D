import * as THREE from 'three';
import { Particles } from './Particles';

// Ready-made particle effects: goal explosions, fireworks, dust, smoke and
// the ball's speed trail. Each one just spawns dots into the shared pools.

const tmpA = new THREE.Color();
const tmpB = new THREE.Color();
const rnd = () => (Math.random() - 0.5) * 2; // -1 .. 1

// A random direction on a sphere, scaled to `speed`.
function burstDir(speed: number): THREE.Vector3 {
  const v = new THREE.Vector3(rnd(), rnd(), rnd());
  if (v.lengthSq() < 0.01) v.set(0, 1, 0);
  return v.normalize().multiplyScalar(speed);
}

// The goal explosion each player picks in the garage.
export function goalExplosion(p: Particles, kind: string, at: THREE.Vector3, color: string): void {
  const team = new THREE.Color(color);
  if (kind === 'fireworks') {
    for (let b = 0; b < 4; b++) {
      const center = at.clone().add(new THREE.Vector3(rnd() * 4, 4 + Math.random() * 6, rnd() * 6));
      fireworkBurst(p, center, b % 2 ? '#ffffff' : color, 70);
    }
  } else if (kind === 'stars') {
    // Twinkling stars that spiral up out of the goal.
    for (let i = 0; i < 160; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 4 + Math.random() * 8;
      tmpA.copy(Math.random() < 0.5 ? team : tmpB.set('#fff4a0')).multiplyScalar(2.5);
      p.glow.spawn({
        x: at.x + rnd(), y: at.y + Math.random() * 2, z: at.z + rnd() * 4,
        vx: Math.cos(angle) * speed, vy: 8 + Math.random() * 10, vz: Math.sin(angle) * speed,
        life: 1.5 + Math.random(), size: 1.2, endSize: 0.1,
        color: tmpA, endColor: tmpA, gravity: 6, drag: 1.2,
      });
    }
  } else {
    // Confetti: lots of colorful pieces that flutter down slowly.
    const palette = [team, new THREE.Color('#ffffff'), team.clone().offsetHSL(0.08, 0, 0.1), new THREE.Color('#ffd23f')];
    for (let i = 0; i < 260; i++) {
      const v = burstDir(10 + Math.random() * 12);
      v.y = Math.abs(v.y) + 6;
      const c = palette[i % palette.length];
      p.soft.spawn({
        x: at.x, y: at.y + 1, z: at.z + rnd() * 5,
        vx: v.x, vy: v.y, vz: v.z,
        life: 2.5 + Math.random() * 1.5, size: 0.55, endSize: 0.45,
        color: c, endColor: c, gravity: 7, drag: 1.8,
      });
    }
  }
}

// One firework: a ball of sparks that falls and fades.
export function fireworkBurst(p: Particles, at: THREE.Vector3, color: string, count = 90): void {
  tmpA.set(color).multiplyScalar(3); // extra bright so it glows
  tmpB.set(color).multiplyScalar(0.4);
  for (let i = 0; i < count; i++) {
    const v = burstDir(9 + Math.random() * 3);
    p.glow.spawn({
      x: at.x, y: at.y, z: at.z, vx: v.x, vy: v.y, vz: v.z,
      life: 1.2 + Math.random() * 0.6, size: 0.9, endSize: 0.2,
      color: tmpA, endColor: tmpB, gravity: 5, drag: 1.5,
    });
  }
}

// A puff of dust (or snow) when a car lands hard.
export function landingPuff(p: Particles, at: THREE.Vector3, color: string, strength: number): void {
  tmpA.set(color);
  const n = Math.min(40, Math.floor(strength * 2));
  for (let i = 0; i < n; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 2 + Math.random() * strength * 0.25;
    p.soft.spawn({
      x: at.x + Math.cos(angle) * 1.5, y: 0.3, z: at.z + Math.sin(angle) * 1.5,
      vx: Math.cos(angle) * speed, vy: 1 + Math.random() * 2, vz: Math.sin(angle) * speed,
      life: 0.6 + Math.random() * 0.4, size: 0.8, endSize: 1.8,
      color: tmpA, endColor: tmpA, gravity: 2, drag: 3,
    });
  }
}

// Tire smoke while drifting.
export function tireSmoke(p: Particles, at: THREE.Vector3, color: string): void {
  tmpA.set(color);
  p.soft.spawn({
    x: at.x + rnd() * 0.2, y: at.y + 0.1, z: at.z + rnd() * 0.2,
    vx: rnd() * 0.5, vy: 0.8 + Math.random(), vz: rnd() * 0.5,
    life: 0.8 + Math.random() * 0.5, size: 0.7, endSize: 2.2,
    color: tmpA, endColor: tmpA, gravity: -0.5, drag: 1,
  });
}

// A faint streak behind the ball when it's flying fast.
export function ballTrail(p: Particles, at: THREE.Vector3, speed: number): void {
  const strength = Math.min(1, (speed - 25) / 30);
  tmpA.setRGB(1, 1, 1).multiplyScalar(0.6 + strength);
  tmpB.set('#7fb8ff').multiplyScalar(0.3);
  p.glow.spawn({
    x: at.x + rnd() * 0.8, y: at.y + rnd() * 0.8, z: at.z + rnd() * 0.8,
    vx: 0, vy: 0, vz: 0,
    life: 0.35, size: 1.4 + strength * 1.2, endSize: 0.2,
    color: tmpA, endColor: tmpB,
  });
}
