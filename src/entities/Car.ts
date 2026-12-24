import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { BOOST, CAR, DRIVING } from '../config/game';
import { BOOST_TRAILS, CarConfig, TrailStyle } from '../config/cars';
import { Physics } from '../core/Physics';
import { PlayerControls } from '../core/Input';
import { CarModel, TeamSymbol, buildCarModel, disposeModel } from './CarModel';
import { Particles } from '../fx/Particles';
import { BoostTrail } from '../fx/BoostTrail';

const WORLD_UP = new THREE.Vector3(0, 1, 0);

// One car: a single box-shaped physics body with a 3D model on top.
// The car's nose points along its local +X axis, and its right side along +Z.
export class Car {
  readonly mesh = new THREE.Group();
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;

  boost = BOOST.start;
  boostUsed = 0; // total boost burned this match (for the results screen)
  isBoosting = false;
  onWheels = false;
  gripMultiplier = 1; // stadiums can make this lower for slippery fields
  turnSensitivity = 1; // steering sensitivity from Settings (shared by player & bot)
  landedImpact = 0;   // set to the fall speed on the step the car lands; the game resets it
  jumped = false;     // true on the step the car jumps or flips; the game resets it
  drifting = false;   // sliding sideways with the handbrake (for tire smoke)

  // Body animation: lean into turns, squash on landing.
  private lean = 0;
  private squash = 0;

  private airTime = 0;
  private fallSpeed = 0;

  private timeSinceJump = 99;
  private canFlip = false;
  private flipTimeLeft = 0;
  private flipAxis = new THREE.Vector3();
  private stuckTime = 0;

  // The 3D model and its moving parts.
  private model: CarModel;
  private steerVisual = 0;

  // Boost trail.
  trail: TrailStyle = BOOST_TRAILS[0];
  private boostTrail = new BoostTrail();

  // Last two physics positions, for smooth drawing (same idea as Ball).
  private prevPos = new THREE.Vector3();
  private currPos = new THREE.Vector3();
  private prevRot = new THREE.Quaternion();
  private currRot = new THREE.Quaternion();

  // Scratch objects, reused every step so we don't create garbage.
  private q = new THREE.Quaternion();
  private fwd = new THREE.Vector3();
  private up = new THREE.Vector3();
  private right = new THREE.Vector3();
  private vel = new THREE.Vector3();

  constructor(private physics: Physics, readonly stats: CarConfig, color: string, symbol?: TeamSymbol) {
    const hx = CAR.length / 2, hy = CAR.height / 2, hz = CAR.width / 2;
    const mass = CAR.mass * stats.weight;

    this.body = physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setCcdEnabled(true).setAngularDamping(0.5),
    );
    // How hard the box is to spin around each axis (standard box formula).
    const inertia = {
      x: (mass / 12) * (CAR.height ** 2 + CAR.width ** 2),
      y: (mass / 12) * (CAR.length ** 2 + CAR.width ** 2),
      z: (mass / 12) * (CAR.length ** 2 + CAR.height ** 2),
    };
    this.collider = physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(hx, hy, hz)
        // A low center of mass keeps the car from tipping over in turns.
        .setMassProperties(mass, { x: 0, y: -hy * 0.6, z: 0 }, inertia, { x: 0, y: 0, z: 0, w: 1 })
        // Low friction: our driving code decides how the car moves, not the tires.
        .setFriction(0.2)
        .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min)
        .setRestitution(0.2)
        // Tell us when the car bumps into things (for camera shake).
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      this.body,
    );

    this.model = buildCarModel(stats.look, color, symbol);
    this.mesh.add(this.model.group);
  }

  // Remove the car from the physics world and free its model.
  dispose(): void {
    this.physics.world.removeRigidBody(this.body);
    this.mesh.removeFromParent();
    disposeModel(this.mesh);
  }

  // ---------- Placing the car ----------

  // Put the car on the ground at (x, z), facing `yaw` radians (0 = toward +X).
  placeAt(x: number, z: number, yaw: number): void {
    const pos = new THREE.Vector3(x, CAR.height / 2 + 0.05, z);
    const rot = new THREE.Quaternion().setFromAxisAngle(WORLD_UP, yaw);
    this.body.setTranslation(pos, true);
    this.body.setRotation(rot, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.prevPos.copy(pos);
    this.currPos.copy(pos);
    this.prevRot.copy(rot);
    this.currRot.copy(rot);
    this.boost = BOOST.start;
    this.timeSinceJump = 99;
    this.canFlip = false;
    this.flipTimeLeft = 0;
    this.stuckTime = 0;
  }

  get speed(): number {
    const v = this.body.linvel();
    return Math.hypot(v.x, v.y, v.z);
  }

  // ---------- Driving (runs every physics step) ----------

  update(c: PlayerControls, dt: number): void {
    const r = this.body.rotation();
    this.q.set(r.x, r.y, r.z, r.w);
    this.fwd.set(1, 0, 0).applyQuaternion(this.q);
    this.up.set(0, 1, 0).applyQuaternion(this.q);
    this.right.set(0, 0, 1).applyQuaternion(this.q);
    const lv = this.body.linvel();
    this.vel.set(lv.x, lv.y, lv.z);

    this.timeSinceJump += dt;
    this.onWheels = this.checkOnWheels();
    this.drifting = false;

    // Notice landings: how fast were we falling when the wheels touched down?
    if (!this.onWheels) {
      this.airTime += dt;
      this.fallSpeed = Math.max(0, -this.vel.y);
    } else {
      if (this.airTime > 0.3) {
        this.landedImpact = this.fallSpeed;
        this.squash = Math.min(this.fallSpeed / 60, 0.22);
      }
      this.airTime = 0;
    }

    // Boost meter: drains while boosting, slowly refills when you let go.
    // (No refilling while the button is held, or an empty meter would
    // sputter out tiny boosts.)
    this.isBoosting = c.boost && this.boost > 0;
    if (this.isBoosting) {
      const used = Math.min(this.boost, BOOST.drainPerSecond * dt);
      this.boost -= used;
      this.boostUsed += used;
    } else if (!c.boost) this.boost = Math.min(BOOST.max, this.boost + BOOST.refillPerSecond * dt);

    if (this.onWheels) this.drive(c, dt);
    else this.fly(c, dt);

    this.checkUpright(dt);
    this.steerVisual = c.steer;
  }

  // Shoot a short ray straight down out of the car's floor. If it hits
  // something and the car is the right way up, the wheels are on the ground.
  private checkOnWheels(): boolean {
    if (this.timeSinceJump < 0.25) return false; // just jumped: definitely airborne
    if (this.up.y < 0.7) return false;           // tipped too far over
    const p = this.body.translation();
    const ray = new RAPIER.Ray(p, { x: -this.up.x, y: -this.up.y, z: -this.up.z });
    const hit = this.physics.world.castRay(ray, CAR.height / 2 + 0.35, true, undefined, undefined, this.collider);
    return hit !== null;
  }

  private drive(c: PlayerControls, dt: number): void {
    const s = this.stats;
    // Split the car's speed into "forward", "sideways" and "up" parts.
    let forward = this.vel.dot(this.fwd);
    let side = this.vel.dot(this.right);
    const upward = this.vel.dot(this.up);

    // A gamepad trigger (or the bot) can press the gas part of the way:
    // half throttle means half top speed.
    const topSpeed = DRIVING.maxSpeed * s.speed * (c.throttle > 0 ? c.throttle : 1);
    const accel = DRIVING.acceleration / s.weight;

    // Gas, brake and reverse.
    if (c.throttle > 0) {
      if (forward < 0) forward += DRIVING.braking * dt;
      else if (forward < topSpeed) forward = Math.min(topSpeed, forward + accel * dt);
    } else if (c.throttle < 0) {
      if (forward > 0) forward -= DRIVING.braking * dt;
      else if (forward > -DRIVING.reverseSpeed) forward = Math.max(-DRIVING.reverseSpeed, forward - accel * dt);
    } else {
      forward = moveToward(forward, 0, DRIVING.coastSlowdown * dt);
    }

    // Boost pushes you past normal top speed. Without boost, you slowly
    // drop back down to it.
    const boostTop = BOOST.maxSpeed * s.speed;
    if (this.isBoosting) {
      if (forward < boostTop) forward = Math.min(boostTop, forward + BOOST.acceleration * dt);
    } else if (forward > topSpeed) {
      forward = moveToward(forward, topSpeed, DRIVING.coastSlowdown * dt);
    }

    // Tires grip the road and kill sideways sliding. The handbrake lets you slide.
    const grip = (c.handbrake ? DRIVING.handbrakeGrip : DRIVING.grip) * this.gripMultiplier;
    this.drifting = c.handbrake && Math.abs(side) > 5;
    side *= Math.exp(-grip * dt);

    const v = new THREE.Vector3()
      .addScaledVector(this.fwd, forward)
      .addScaledVector(this.right, side)
      .addScaledVector(this.up, upward);

    // Jump straight up from the car's roof direction.
    if (c.jump) {
      v.addScaledVector(this.up, DRIVING.jumpSpeed);
      this.timeSinceJump = 0;
      this.jumped = true;
      this.canFlip = true;
    }
    this.body.setLinvel(v, true);

    // Steering only works while moving, and flips when reversing (like a real car).
    const moving = Math.min(1, Math.abs(forward) / 8);
    const direction = forward >= 0 ? 1 : -1;
    const sharpness = c.handbrake ? DRIVING.handbrakeTurn : 1;
    const yawRate = -c.steer * DRIVING.turnRate * s.turning * this.turnSensitivity * moving * direction * sharpness;
    this.body.setAngvel(this.up.clone().multiplyScalar(yawRate), true);
  }

  private fly(c: PlayerControls, dt: number): void {
    // Second jump press in the air = flip in the direction you're steering.
    if (c.jump && this.canFlip && this.timeSinceJump < DRIVING.flipWindow) {
      this.startFlip(c);
    }

    if (this.flipTimeLeft > 0) {
      // Keep spinning at a steady speed until one full turn is done.
      this.flipTimeLeft -= dt;
      const spin = this.flipTimeLeft > 0 ? DRIVING.flipSpin : 0;
      this.body.setAngvel(this.flipAxis.clone().multiplyScalar(spin), true);
    } else {
      // Gently turn the car wheels-down so it lands nicely, and let the
      // player turn left/right in the air.
      const level = new THREE.Vector3().crossVectors(this.up, WORLD_UP).multiplyScalar(DRIVING.airLeveling);
      level.addScaledVector(WORLD_UP, -c.steer * 2.5 * this.turnSensitivity);
      this.body.setAngvel(level, true);
    }

    // Boost still pushes in the air.
    if (this.isBoosting && this.vel.dot(this.fwd) < BOOST.maxSpeed * this.stats.speed) {
      this.body.applyImpulse(this.fwd.clone().multiplyScalar(BOOST.acceleration * dt * this.body.mass()), true);
    }
  }

  private startFlip(c: PlayerControls): void {
    this.canFlip = false;
    this.jumped = true;
    const push = new THREE.Vector3();
    if (c.steer !== 0) {
      // Side flip: roll around the nose, push sideways.
      this.flipAxis.copy(this.fwd).multiplyScalar(c.steer);
      push.copy(this.right).multiplyScalar(c.steer);
    } else if (c.throttle < 0) {
      // Back flip.
      this.flipAxis.copy(this.right);
      push.copy(this.fwd).negate();
    } else {
      // Front flip.
      this.flipAxis.copy(this.right).negate();
      push.copy(this.fwd);
    }
    push.y = 0;
    push.normalize().multiplyScalar(DRIVING.flipPush);
    this.body.setLinvel({ x: this.vel.x + push.x, y: Math.max(this.vel.y, 0) + 4, z: this.vel.z + push.z }, true);
    this.flipTimeLeft = (Math.PI * 2) / DRIVING.flipSpin;
  }

  // If the car is stuck on its roof or side, flip it back onto its wheels.
  private checkUpright(dt: number): void {
    const stuck = !this.onWheels && this.up.y < 0.5 && this.speed < 8;
    this.stuckTime = stuck ? this.stuckTime + dt : 0;
    if (this.stuckTime < DRIVING.uprightDelay) return;

    // Keep the direction the car was facing, but stand it upright.
    const dir = Math.abs(this.fwd.y) < 0.9 ? this.fwd : this.right;
    const yaw = Math.atan2(-dir.z, dir.x);
    const p = this.body.translation();
    this.body.setTranslation({ x: p.x, y: CAR.height / 2 + 1, z: p.z }, true);
    this.body.setRotation(new THREE.Quaternion().setFromAxisAngle(WORLD_UP, yaw), true);
    this.body.setLinvel({ x: 0, y: 3, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.stuckTime = 0;
  }

  // ---------- Drawing ----------

  // Called right after every physics step.
  afterStep(): void {
    this.prevPos.copy(this.currPos);
    this.prevRot.copy(this.currRot);
    const p = this.body.translation();
    const r = this.body.rotation();
    this.currPos.set(p.x, p.y, p.z);
    this.currRot.set(r.x, r.y, r.z, r.w);
  }

  render(alpha: number, dt: number): void {
    this.mesh.position.lerpVectors(this.prevPos, this.currPos, alpha);
    this.mesh.quaternion.slerpQuaternions(this.prevRot, this.currRot, alpha);

    // Wheels spin with speed and turn with steering.
    const forward = this.vel.dot(this.fwd);
    for (const s of this.model.wheelSpinners) s.rotation.z -= (forward / this.model.wheelRadius) * dt;
    for (const p of this.model.frontWheelPivots) p.rotation.y = -this.steerVisual * 0.45;

    // Lean into turns (more when going fast) and squash a little on landing.
    const targetLean = this.onWheels ? this.steerVisual * Math.min(Math.abs(forward) / 30, 1) * 0.07 : 0;
    this.lean += (targetLean - this.lean) * (1 - Math.exp(-8 * dt));
    this.squash *= Math.exp(-7 * dt);
    this.model.group.rotation.x = this.lean;
    this.model.group.scale.set(1 + this.squash * 0.5, 1 - this.squash, 1 + this.squash * 0.5);
  }

  // Where the back tires touch the ground, in world space (for tire smoke).
  rearWheelPositions(): THREE.Vector3[] {
    this.mesh.updateMatrixWorld();
    return this.model.wheelSpinners.slice(2).map((w) => w.getWorldPosition(new THREE.Vector3()).setY(0.1));
  }

    // Shoot boost-trail particles out of the exhaust while boosting.
  // Runs every frame, after render() has moved the model.
  emitTrail(particles: Particles, dt: number): void {
    if (!this.isBoosting) {
      this.boostTrail.stop();
      return;
    }
    this.mesh.updateMatrixWorld();
    const origin = this.model.exhaust.clone().applyMatrix4(this.mesh.matrixWorld);
    const back = new THREE.Vector3(-1, 0, 0).applyQuaternion(this.mesh.quaternion);
    this.boostTrail.emit(particles, this.trail, origin, back, this.vel, dt);
  }
}

function moveToward(value: number, target: number, maxStep: number): number {
  if (value < target) return Math.min(target, value + maxStep);
  return Math.max(target, value - maxStep);
}
