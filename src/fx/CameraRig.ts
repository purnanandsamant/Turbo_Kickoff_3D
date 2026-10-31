import * as THREE from 'three';
import { CAMERA } from '../config/game';

const X_AXIS = new THREE.Vector3(1, 0, 0);

// One player's camera. It follows behind their car, can switch to
// "ball cam" (stay behind the car but always look at the ball), shakes on
// big hits and widens its view while boosting.
export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.1, 500);
  ballCam = false;
  shakeEnabled = CAMERA.shake; // can be turned off in Settings

  private yaw = 0;      // which way the camera faces, around the vertical axis
  private camY = 0;     // smoothed camera height (so jumps don't jerk the view)
  private fov = CAMERA.fov;
  private trauma = 0;   // 0..1, how much shaking is left
  private time = 0;

  // Scratch objects reused every frame.
  private fwd = new THREE.Vector3();
  private toBall = new THREE.Vector3();
  private look = new THREE.Vector3();

  // Point the camera straight behind the car right away (used at kickoff).
  snap(carPos: THREE.Vector3, carRot: THREE.Quaternion): void {
    this.fwd.copy(X_AXIS).applyQuaternion(carRot);
    this.yaw = Math.atan2(this.fwd.z, this.fwd.x);
    this.camY = carPos.y + CAMERA.height;
    this.trauma = 0;
  }

  // Bigger amount = more shaking. Shakes add up but never go past 1.
  addShake(amount: number): void {
    if (this.shakeEnabled) this.trauma = Math.min(1, this.trauma + amount);
  }

  update(dt: number, carPos: THREE.Vector3, carRot: THREE.Quaternion, ballPos: THREE.Vector3, boosting: boolean): void {
    this.time += dt;

    // ---- Which way should we face? ----
    let targetYaw = this.yaw;
    if (this.ballCam) {
      this.toBall.subVectors(ballPos, carPos).setY(0);
      if (this.toBall.lengthSq() > 1) targetYaw = Math.atan2(this.toBall.z, this.toBall.x);
    } else {
      // Face the way the car points - but ignore it while the car is
      // nose-up or nose-down in a flip, or the camera would spin wildly.
      this.fwd.copy(X_AXIS).applyQuaternion(carRot);
      if (Math.abs(this.fwd.y) < 0.6) targetYaw = Math.atan2(this.fwd.z, this.fwd.x);
    }
    // Turn smoothly, always the short way round.
    let diff = targetYaw - this.yaw;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.yaw += diff * smooth(CAMERA.turnSmoothing, dt);

    // ---- Where should the camera sit? ----
    // Directly behind the car (no lag sideways, so the car never leaves
    // the screen), with smoothed height.
    this.camY += (carPos.y + CAMERA.height - this.camY) * smooth(CAMERA.heightSmoothing, dt);
    const dirX = Math.cos(this.yaw), dirZ = Math.sin(this.yaw);
    this.camera.position.set(carPos.x - dirX * CAMERA.distance, this.camY, carPos.z - dirZ * CAMERA.distance);

    // ---- What should it look at? ----
    if (this.ballCam) {
      // Look at the ball, but don't tilt up so far that our car drops off the screen.
      this.look.copy(ballPos);
      this.look.y = Math.min(ballPos.y, carPos.y + 8);
    } else {
      this.look.set(carPos.x + dirX * CAMERA.lookAhead, carPos.y + 1.5, carPos.z + dirZ * CAMERA.lookAhead);
    }

    // ---- Camera shake ----
    // Shake strength is trauma squared, so small bumps barely shake and
    // big hits shake a lot. Smooth wobbly waves feel nicer than random jumps.
    this.trauma = Math.max(0, this.trauma - dt * 1.5);
    const shake = this.trauma * this.trauma * CAMERA.shakeAmount;
    if (shake > 0) {
      const t = this.time * 30;
      this.camera.position.x += Math.sin(t * 1.1) * shake;
      this.camera.position.y += Math.sin(t * 1.7 + 1) * shake;
      this.camera.position.z += Math.sin(t * 1.3 + 2) * shake;
    }
    this.camera.lookAt(this.look);
    if (shake > 0) this.camera.rotateZ(Math.sin(this.time * 25) * shake * 0.05);

    // ---- Wider view while boosting ----
    const targetFov = boosting ? CAMERA.boostFov : CAMERA.fov;
    this.fov += (targetFov - this.fov) * smooth(4, dt);
    if (Math.abs(this.camera.fov - this.fov) > 0.01) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  setAspect(aspect: number): void {
    if (this.camera.aspect !== aspect) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }
  }
}

// How much of the gap to close this frame, so smoothing feels the same
// at any frame rate.
function smooth(speed: number, dt: number): number {
  return 1 - Math.exp(-speed * dt);
}
