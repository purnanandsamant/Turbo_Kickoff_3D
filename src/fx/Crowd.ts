import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Thousands of little fans in the stands, drawn as ONE InstancedMesh so the
// computer only has to draw one object. The bobbing is done on the graphics
// card (in the vertex shader), so it costs almost nothing.

export interface Seat {
  x: number;
  y: number;     // top of the step the fan stands on
  z: number;
  faceYaw: number; // which way the fan looks (toward the field)
  team: number;    // 0 = Player 1's fans, 1 = Player 2's fans
}

export class Crowd {
  readonly mesh: THREE.InstancedMesh;
  private uniforms = { uTime: { value: 0 }, uExcite: { value: 0 } };
  private excite = 0;
  private seats: Seat[];

  constructor(seats: Seat[]) {
    this.seats = seats;
    // One fan = a body and a head, merged into one shape.
    const body = new THREE.BoxGeometry(0.55, 0.8, 0.35).translate(0, 0.4, 0);
    const head = new THREE.BoxGeometry(0.4, 0.4, 0.4).translate(0, 1.0, 0);
    const geo = mergeGeometries([body, head])!;

    // Every fan gets its own random "phase" so they don't all bob together.
    const phases = new Float32Array(seats.length);
    for (let i = 0; i < seats.length; i++) phases[i] = Math.random() * Math.PI * 2;
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));

    const mat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.uniforms.uTime;
      shader.uniforms.uExcite = this.uniforms.uExcite;
      shader.vertexShader = 'attribute float aPhase;\nuniform float uTime;\nuniform float uExcite;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        // Bob up and down gently - and jump high when excited.
        float bob = sin(uTime * (3.0 + uExcite * 6.0) + aPhase) * 0.5 + 0.5;
        transformed.y += bob * (0.08 + uExcite * 0.9);
        // Excited fans sway from side to side, like waving.
        transformed.x += sin(uTime * 9.0 + aPhase) * 0.18 * uExcite * position.y;`,
      );
    };

    this.mesh = new THREE.InstancedMesh(geo, mat, seats.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    seats.forEach((s, i) => {
      q.setFromAxisAngle(up, s.faceYaw);
      m.compose(new THREE.Vector3(s.x, s.y, s.z), q, new THREE.Vector3(1, 0.9 + Math.random() * 0.25, 1));
      this.mesh.setMatrixAt(i, m);
    });
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  // Dress each half of the crowd in a player's paint color (with some variety).
  setTeamColors(colors: string[]): void {
    const base = colors.map((c) => new THREE.Color(c));
    const c = new THREE.Color();
    this.seats.forEach((s, i) => {
      c.copy(base[s.team]).offsetHSL((Math.random() - 0.5) * 0.04, 0, (Math.random() - 0.5) * 0.25);
      if (Math.random() < 0.12) c.set('#e8e8e8'); // a few fans in white shirts
      this.mesh.setColorAt(i, c);
    });
    this.mesh.instanceColor!.needsUpdate = true;
  }

  // How many fans there are in total.
  get total(): number {
    return this.seats.length;
  }

  // Show only some fans (fewer on low graphics quality).
  setCount(n: number): void {
    this.mesh.count = Math.min(n, this.seats.length);
  }

  // Goal! Everyone jumps and waves for a few seconds.
  cheer(): void {
    this.excite = 1;
  }

  update(dt: number): void {
    this.uniforms.uTime.value += dt;
    this.excite = Math.max(0, this.excite - dt * 0.25);
    this.uniforms.uExcite.value = this.excite;
  }
}
