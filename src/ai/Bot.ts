import * as THREE from 'three';
import { BALL, BOT, BotSettings, FIELD } from '../config/game';
import { PlayerControls } from '../core/Input';
import { attackSide } from '../core/Match';

export type BotLevel = 'easy' | 'medium' | 'hard';

// What the bot needs to know about its car and the ball.
interface CarView {
  body: { translation(): THREE.Vector3Like; rotation(): THREE.QuaternionLike; linvel(): THREE.Vector3Like };
  boost: number;
  onWheels: boolean;
}
interface BallView {
  body: { translation(): THREE.Vector3Like; linvel(): THREE.Vector3Like };
}

const L = FIELD.length / 2;
const W = FIELD.width / 2;

// A simple computer-controlled player. It drives to a spot behind the ball,
// lined up with the other team's goal, then drives through the ball.
// Easy bots are slow, react late and aim badly on purpose.
export class Bot {
  private s: BotSettings;
  private target = new THREE.Vector3();
  private thinkTimer = 0;
  private aimError = 0;
  private errorTimer = 0;
  private stuckTime = 0;
  private reverseTime = 0;
  private jumpCooldown = 0;
  private hesitateTime = 0;

  constructor(readonly team: number, level: BotLevel) {
    this.s = BOT[level];
  }

  // opponent = the other car (used to aim around it when it guards the goal).
  think(dt: number, car: CarView, ball: BallView, opponent?: CarView): PlayerControls {
    const s = this.s;
    const p = car.body.translation();
    const pos = new THREE.Vector3(p.x, 0, p.z);
    const r = car.body.rotation();
    const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w)).setY(0).normalize();
    const v = car.body.linvel();
    const speed = Math.hypot(v.x, v.z);

    const b = ball.body.translation(), bv = ball.body.linvel();
    // Guess where the ball is going to be in a moment.
    const ballAt = new THREE.Vector3(b.x + bv.x * s.anticipation, 0, b.z + bv.z * s.anticipation);
    ballAt.x = THREE.MathUtils.clamp(ballAt.x, -L + 3, L - 3);
    ballAt.z = THREE.MathUtils.clamp(ballAt.z, -W + 3, W - 3);

    // Easy bots sometimes stop for a moment, like someone still learning.
    if (this.hesitateTime > 0) {
      this.hesitateTime -= dt;
      return { throttle: 0, steer: 0, jump: false, boost: false, handbrake: false, ballCam: false };
    }
    if (Math.random() < s.hesitate * dt) this.hesitateTime = 0.8 + Math.random() * 0.6;

    // ---- Decide where to go (only every so often: slower bots react late) ----
    this.thinkTimer -= dt;
    this.errorTimer -= dt;
    if (this.errorTimer <= 0) {
      this.errorTimer = 2;
      this.aimError = (Math.random() * 2 - 1) * s.aimError; // a deliberate miss
    }
    if (this.thinkTimer <= 0) {
      this.thinkTimer = s.reaction;
      const o = opponent?.body.translation();
      this.chooseTarget(pos, ballAt, o ? new THREE.Vector3(o.x, 0, o.z) : null);
    }

    // ---- Steer toward the target ----
    const toTarget = this.target.clone().sub(pos);
    const dist = toTarget.length();
    const cross = fwd.x * toTarget.z - fwd.z * toTarget.x; // + = target on the right
    const angle = Math.atan2(cross, fwd.dot(toTarget));
    let steer = THREE.MathUtils.clamp(angle * 2.5, -1, 1);
    let throttle = s.maxThrottle;

    // Target right behind us and close: back up instead of a big circle.
    if (Math.abs(angle) > 2.3 && dist < 12) {
      throttle = -1;
      steer = -steer; // steering flips when reversing
    }

    // Stuck against a wall? Back up for a moment.
    this.stuckTime = speed < 2 && throttle > 0 ? this.stuckTime + dt : 0;
    if (this.stuckTime > 1) {
      this.reverseTime = 0.8;
      this.stuckTime = 0;
    }
    if (this.reverseTime > 0) {
      this.reverseTime -= dt;
      throttle = -1;
      steer = -steer;
    }

    // Jump at a bouncing ball when close (Hard only).
    this.jumpCooldown -= dt;
    const ballDist = Math.hypot(b.x - p.x, b.z - p.z);
    let jump = false;
    if (s.jumps && this.jumpCooldown <= 0 && car.onWheels && ballDist < 8 && b.y > BALL.radius + 1.5 && Math.abs(angle) < 0.5) {
      jump = true;
      this.jumpCooldown = 1.5;
    }

    return {
      throttle,
      steer,
      jump,
      boost: s.boostDistance > 0 && dist > s.boostDistance && Math.abs(angle) < 0.3 && car.boost > 0 && throttle > 0,
      handbrake: Math.abs(angle) > 1.4 && speed > 12 && throttle > 0,
      ballCam: false,
    };
  }

  private chooseTarget(pos: THREE.Vector3, ballAt: THREE.Vector3, opponent: THREE.Vector3 | null): void {
    const side = attackSide(this.team);
    // Where in the goal to aim. A big aim error means aiming past the posts,
    // which is how easier bots miss on purpose.
    let aimZ = this.aimError;
    // Someone guarding the goal? Aim for the side they're not covering.
    if (opponent && Math.abs(opponent.x - side * L) < 15 && Math.abs(opponent.z) < 12) {
      aimZ += -Math.sign(opponent.z || 1) * 6;
    }
    const goal = new THREE.Vector3(side * L, 0, aimZ);
    const ownGoal = new THREE.Vector3(-side * L, 0, 0);
    // The direction a shot should travel: from the ball into the goal.
    const shot = goal.clone().sub(ballAt).normalize();
    const carToGoal = pos.distanceTo(goal);
    const ballToGoal = ballAt.distanceTo(goal);

    let target: THREE.Vector3;
    if (carToGoal > ballToGoal + 1) {
      // We're on the right side of the ball. Lined up? Go straight through it.
      const toBall = ballAt.clone().sub(pos).normalize();
      if (toBall.dot(shot) > 0.85) target = ballAt.clone();
      else target = ballAt.clone().addScaledVector(shot, -(BALL.radius + 4)); // a spot behind the ball
    } else {
      // Wrong side of the ball: loop around it (not through it, or we'd
      // knock it toward our own goal).
      const around = Math.sign(pos.z - ballAt.z) || 1;
      target = new THREE.Vector3(ballAt.x - side * 9, 0, ballAt.z + around * 9);
      // Ball close to our goal? Get back and defend first.
      if (ballAt.distanceTo(ownGoal) < 30) target.set(-side * (L - 4), 0, THREE.MathUtils.clamp(ballAt.z, -7, 7));
    }
    target.x = THREE.MathUtils.clamp(target.x, -L + 2, L - 2);
    target.z = THREE.MathUtils.clamp(target.z, -W + 2, W - 2);
    this.target.copy(target);
  }
}
