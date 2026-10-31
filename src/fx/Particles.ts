import * as THREE from 'three';

// A pool of glowing dots drawn in a single batch. New particles reuse the
// slots of old ones instead of creating new objects every frame, so the
// game stays smooth. Used for boost trails, smoke, confetti and more.

export interface ParticleSpawn {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number;      // seconds
  size: number;      // starting size
  endSize: number;
  color: THREE.Color;
  endColor: THREE.Color;
  gravity?: number;  // how much it falls (negative = floats up)
  drag?: number;     // how quickly it slows down
}

const VERTEX = /* glsl */ `
  attribute float size;
  attribute float alpha;
  attribute vec3 color;
  varying vec3 vColor;
  varying float vAlpha;
  uniform float uScale;
  void main() {
    vColor = color;
    vAlpha = alpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * uScale / -mv.z;  // further away = smaller
    gl_Position = projectionMatrix * mv;
  }`;

const FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  uniform float uIntensity;
  void main() {
    // Round, soft-edged dots.
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float edge = smoothstep(0.5, 0.15, d);
    gl_FragColor = vec4(vColor * uIntensity, vAlpha * edge);
  }`;

export class ParticlePool {
  readonly points: THREE.Points;
  private positions: Float32Array;
  private colors: Float32Array;
  private sizes: Float32Array;
  private alphas: Float32Array;
  // Per-particle state that the GPU doesn't need.
  private vel: Float32Array;
  private age: Float32Array;
  private life: Float32Array;
  private size0: Float32Array;
  private size1: Float32Array;
  private color0: Float32Array;
  private color1: Float32Array;
  private gravity: Float32Array;
  private drag: Float32Array;
  private next = 0;
  private alive = 0; // how many particles were alive last frame
  private material: THREE.ShaderMaterial;

  constructor(private max: number, glow: boolean) {
    this.positions = new Float32Array(max * 3);
    this.colors = new Float32Array(max * 3);
    this.sizes = new Float32Array(max);
    this.alphas = new Float32Array(max);
    this.vel = new Float32Array(max * 3);
    this.age = new Float32Array(max).fill(1);
    this.life = new Float32Array(max).fill(1);
    this.size0 = new Float32Array(max);
    this.size1 = new Float32Array(max);
    this.color0 = new Float32Array(max * 3);
    this.color1 = new Float32Array(max * 3);
    this.gravity = new Float32Array(max);
    this.drag = new Float32Array(max);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('size', new THREE.BufferAttribute(this.sizes, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.alphas, 1).setUsage(THREE.DynamicDrawUsage));

    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      // Glowing dots add their light together, so each one is a bit dimmer
      // or a dense trail would turn into a white blob.
      uniforms: { uScale: { value: 400 }, uIntensity: { value: glow ? 0.65 : 1 } },
      transparent: true,
      depthWrite: false,
      // Glowing particles add their light together; others just blend.
      blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false; // particles fly everywhere
  }

  // How big particles look depends on screen height.
  setScreenHeight(px: number): void {
    this.material.uniforms.uScale.value = px * 0.9;
  }

  spawn(p: ParticleSpawn): void {
    const i = this.next;
    this.next = (this.next + 1) % this.max; // reuse the oldest slot
    const i3 = i * 3;
    this.positions[i3] = p.x; this.positions[i3 + 1] = p.y; this.positions[i3 + 2] = p.z;
    this.vel[i3] = p.vx; this.vel[i3 + 1] = p.vy; this.vel[i3 + 2] = p.vz;
    this.age[i] = 0;
    this.life[i] = p.life;
    this.size0[i] = p.size;
    this.size1[i] = p.endSize;
    this.color0[i3] = p.color.r; this.color0[i3 + 1] = p.color.g; this.color0[i3 + 2] = p.color.b;
    this.color1[i3] = p.endColor.r; this.color1[i3 + 1] = p.endColor.g; this.color1[i3 + 2] = p.endColor.b;
    this.gravity[i] = p.gravity ?? 0;
    this.drag[i] = p.drag ?? 0;
  }

  update(dt: number): void {
    let alive = 0;
    for (let i = 0; i < this.max; i++) {
      if (this.age[i] >= this.life[i]) {
        this.sizes[i] = 0;
        continue;
      }
      alive++;
      this.age[i] += dt;
      const t = Math.min(this.age[i] / this.life[i], 1); // 0 = just born, 1 = gone
      const i3 = i * 3;
      const slow = 1 - Math.min(this.drag[i] * dt, 1);
      this.vel[i3] *= slow;
      this.vel[i3 + 1] = this.vel[i3 + 1] * slow - this.gravity[i] * dt;
      this.vel[i3 + 2] *= slow;
      this.positions[i3] += this.vel[i3] * dt;
      this.positions[i3 + 1] += this.vel[i3 + 1] * dt;
      this.positions[i3 + 2] += this.vel[i3 + 2] * dt;
      this.sizes[i] = this.size0[i] + (this.size1[i] - this.size0[i]) * t;
      this.alphas[i] = 1 - t * t; // fade out near the end
      for (let k = 0; k < 3; k++) this.colors[i3 + k] = this.color0[i3 + k] + (this.color1[i3 + k] - this.color0[i3 + k]) * t;
    }
    // Nothing alive now or last frame? Then there's nothing new to send to
    // the graphics card.
    const changed = alive > 0 || this.alive > 0;
    this.alive = alive;
    this.points.visible = alive > 0;
    if (!changed) return;
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = true;
    a.color.needsUpdate = true;
    a.size.needsUpdate = true;
    a.alpha.needsUpdate = true;
  }

  clear(): void {
    this.age.fill(1);
    this.life.fill(1);
  }
}

// Two pools: one for glowing effects (fire, sparks) and one for soft
// see-through ones (bubbles, smoke).
export class Particles {
  readonly glow = new ParticlePool(4000, true);
  readonly soft = new ParticlePool(4500, false); // big enough for falling snow too
  readonly group = new THREE.Group();

  constructor() {
    this.group.add(this.glow.points, this.soft.points);
  }

  update(dt: number, screenHeight: number): void {
    this.glow.setScreenHeight(screenHeight);
    this.soft.setScreenHeight(screenHeight);
    this.glow.update(dt);
    this.soft.update(dt);
  }

  clear(): void {
    this.glow.clear();
    this.soft.clear();
  }
}
