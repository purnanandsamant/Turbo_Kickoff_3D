import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { BALL, KICKOFF, PHYSICS } from '../config/game';
import { Physics } from '../core/Physics';

// The giant ball. Physics moves it; we copy its position onto the 3D model.
export class Ball {
  readonly mesh: THREE.Mesh;
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  // A soft dark circle on the ground under the ball. It grows and fades as
  // the ball goes higher, so players can judge where it will land.
  readonly blob: THREE.Mesh;

  // Where the ball was at the last two physics steps. Drawing it part-way
  // between them keeps motion smooth even when the screen refreshes at a
  // different rate than the physics (for example on a 144 Hz monitor).
  private prevPos = new THREE.Vector3();
  private currPos = new THREE.Vector3();
  private prevRot = new THREE.Quaternion();
  private currRot = new THREE.Quaternion();

  // Heavy kickoff state: prevents blasting the very first touch straight into the goal.
  private kickoffHeavy = false;
  private heavyReleaseTimer = 0;

  constructor(physics: Physics) {
    this.body = physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setLinearDamping(BALL.airDrag)
        .setAngularDamping(0.3)
        // CCD = continuous collision detection: stops a fast ball from
        // skipping through a wall between two physics steps.
        .setCcdEnabled(true),
    );
    this.collider = physics.world.createCollider(
      RAPIER.ColliderDesc.ball(BALL.radius)
        .setMass(BALL.mass)
        .setRestitution(BALL.restitution)
        // Use the ball's bounciness even when it hits something less bouncy.
        .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max)
        .setFriction(BALL.friction)
        // Tell us whenever something touches the ball (used for car hits).
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      this.body,
    );

    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL.radius, 32, 24),
      new THREE.MeshStandardMaterial({ map: makeBallTexture(), roughness: 0.45 }),
    );
    this.mesh.castShadow = true;

    this.blob = new THREE.Mesh(
      new THREE.PlaneGeometry(BALL.radius * 2.6, BALL.radius * 2.6),
      new THREE.MeshBasicMaterial({ map: makeBlobTexture(), transparent: true, depthWrite: false }),
    );
    this.blob.rotation.x = -Math.PI / 2;
    this.blob.renderOrder = 1;
  }

  // Put the ball somewhere and give it a push.
  reset(position: THREE.Vector3, velocity = new THREE.Vector3()): void {
    this.body.setTranslation(position, true);
    this.body.setLinvel(velocity, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    this.currPos.copy(position);
    this.prevPos.copy(position);
    this.currRot.identity();
    this.prevRot.identity();
  }

  get isKickoffHeavy(): boolean {
    return this.kickoffHeavy;
  }

  // Make the ball heavy at kickoff so the first touch can't one-shot into the goal.
  setKickoffHeavy(heavy: boolean): void {
    this.kickoffHeavy = heavy;
    this.heavyReleaseTimer = 0;
    this.collider.setMass(heavy ? BALL.mass * KICKOFF.heavyMassScale : BALL.mass);
    this.collider.setRestitution(heavy ? KICKOFF.heavyRestitution : BALL.restitution);
  }

  // Called on the first car touch after kickoff: cap speed and release normal weight shortly after.
  markKickoffTouch(): void {
    if (!this.kickoffHeavy) return;
    if (this.heavyReleaseTimer <= 0) this.heavyReleaseTimer = KICKOFF.heavyReleaseDelay;
    this.clampSpeed(KICKOFF.firstTouchMaxSpeed);
  }

  private clampSpeed(limit: number): void {
    const v = this.body.linvel();
    const speed = Math.hypot(v.x, v.y, v.z);
    if (speed > limit) {
      const k = limit / speed;
      this.body.setLinvel({ x: v.x * k, y: v.y * k, z: v.z * k }, true);
    }
  }

  // Called right after every physics step.
  afterStep(dt = 1 / PHYSICS.stepsPerSecond): void {
    if (this.kickoffHeavy && this.heavyReleaseTimer > 0) {
      this.clampSpeed(KICKOFF.firstTouchMaxSpeed);
      this.heavyReleaseTimer -= dt;
      if (this.heavyReleaseTimer <= 0) this.setKickoffHeavy(false);
    }
    // Soft speed limit: if the ball is too fast, gently scale it back.
    this.clampSpeed(BALL.maxSpeed);

    this.prevPos.copy(this.currPos);
    this.prevRot.copy(this.currRot);
    const p = this.body.translation();
    const r = this.body.rotation();
    this.currPos.set(p.x, p.y, p.z);
    this.currRot.set(r.x, r.y, r.z, r.w);
  }

  // alpha = how far we are between the last physics step and the next (0..1).
  render(alpha: number): void {
    this.mesh.position.lerpVectors(this.prevPos, this.currPos, alpha);
    this.mesh.quaternion.slerpQuaternions(this.prevRot, this.currRot, alpha);
    this.updateBlob();
  }

  // Keep the blob shadow under the ball (also used during replays).
  updateBlob(): void {
    const p = this.mesh.position;
    const height = Math.max(0, p.y - BALL.radius);
    this.blob.position.set(p.x, 0.04, p.z);
    this.blob.scale.setScalar(1 + height * 0.06);
    (this.blob.material as THREE.MeshBasicMaterial).opacity = Math.max(0.15, 0.6 - height * 0.025);
  }
}

// A simple two-color pattern so you can see the ball spin.
function makeBallTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f4f4f4';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#222831';
  for (let i = 0; i < 8; i++) {
    const x = (i + 0.5) * (c.width / 8);
    const y = i % 2 === 0 ? 40 : 88;
    ctx.beginPath();
    ctx.arc(x, y, 14, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// A round shadow: dark in the middle, fading to clear at the edges.
function makeBlobTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.8)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
