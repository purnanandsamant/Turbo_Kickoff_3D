import * as THREE from 'three';

// Records where the ball and cars were for the last few seconds, so we can
// play back a goal. Each physics step saves one "frame" into a ring buffer
// (a list that overwrites its oldest entries when full).

const FRAMES = 300;          // 5 seconds at 60 steps per second
const BALL_SIZE = 7;         // position (3) + rotation (4)
const CAR_SIZE = 8;          // position (3) + rotation (4) + boosting (1)

interface Movable {
  mesh: THREE.Object3D;
}
interface Recordable {
  ball: Movable & { body: { translation(): THREE.Vector3Like; rotation(): THREE.QuaternionLike } };
  cars: (Movable & { body: { translation(): THREE.Vector3Like; rotation(): THREE.QuaternionLike }; isBoosting: boolean })[];
}

export class ReplayRecorder {
  private data: Float32Array;
  private frameSize: number;
  private head = 0;   // where the next frame goes
  private count = 0;  // how many frames are saved
  // Frozen copy used while a replay plays.
  private clip: Float32Array | null = null;
  private clipFrames = 0;

  constructor(carCount: number) {
    this.frameSize = BALL_SIZE + CAR_SIZE * carCount;
    this.data = new Float32Array(FRAMES * this.frameSize);
  }

  clear(): void {
    this.head = 0;
    this.count = 0;
  }

  record(w: Recordable): void {
    let o = this.head * this.frameSize;
    const put = (p: THREE.Vector3Like, q: THREE.QuaternionLike) => {
      this.data[o++] = p.x; this.data[o++] = p.y; this.data[o++] = p.z;
      this.data[o++] = q.x; this.data[o++] = q.y; this.data[o++] = q.z; this.data[o++] = q.w;
    };
    put(w.ball.body.translation(), w.ball.body.rotation());
    for (const car of w.cars) {
      put(car.body.translation(), car.body.rotation());
      this.data[o++] = car.isBoosting ? 1 : 0;
    }
    this.head = (this.head + 1) % FRAMES;
    this.count = Math.min(this.count + 1, FRAMES);
  }

  // Copy out the last `seconds` of recording, oldest first, ready to play.
  // Returns how long the clip really is (it may be shorter early in a match).
  makeClip(seconds: number): number {
    this.clipFrames = Math.min(this.count, Math.round(seconds * 60));
    this.clip = new Float32Array(this.clipFrames * this.frameSize);
    for (let i = 0; i < this.clipFrames; i++) {
      const src = ((this.head - this.clipFrames + i + FRAMES) % FRAMES) * this.frameSize;
      this.clip.set(this.data.subarray(src, src + this.frameSize), i * this.frameSize);
    }
    return this.clipFrames / 60;
  }

  // Move the ball and car models to where they were `t` seconds into the clip.
  apply(t: number, w: Recordable): void {
    if (!this.clip || this.clipFrames < 2) return;
    const f = Math.min(Math.max(t * 60, 0), this.clipFrames - 1.001);
    const i = Math.floor(f), mix = f - i;
    const a = i * this.frameSize, b = (i + 1) * this.frameSize;
    const pa = new THREE.Vector3(), pb = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
    const place = (obj: THREE.Object3D, off: number) => {
      pa.fromArray(this.clip!, a + off); pb.fromArray(this.clip!, b + off);
      qa.fromArray(this.clip!, a + off + 3); qb.fromArray(this.clip!, b + off + 3);
      obj.position.lerpVectors(pa, pb, mix);
      obj.quaternion.slerpQuaternions(qa, qb, mix);
    };
    place(w.ball.mesh, 0);
    w.cars.forEach((car, n) => {
      const off = BALL_SIZE + n * CAR_SIZE;
      place(car.mesh, off);
      car.isBoosting = this.clip![a + off + 7] > 0.5;
    });
  }
}
