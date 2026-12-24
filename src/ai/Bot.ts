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
  private aroundSide = 1;
  private orbitTime = 0;
  private orbitDir = 0;
  private lastBallDist = Infinity;
  private breakCircleTime = 0;

  constructor(readonly team: number, level: BotLevel) {
    this.s = BOT[level];
  }

  // Clear timers between kickoffs so the bot starts every play fresh.
  reset(): void {
    this.thinkTimer = 0;
    this.stuckTime = 0;
    this.reverseTime = 0;
    this.hesitateTime = 0;
    this.orbitTime = 0;
    this.orbitDir = 0;
    this.lastBallDist = Infinity;
    this.breakCircleTime = 0;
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
    const ballDist = Math.hypot(b.x - p.x, b.z - p.z);
    const toBallNow = new THREE.Vector3(b.x - p.x, 0, b.z - p.z);
    const angleToBall = Math.atan2(fwd.x * toBallNow.z - fwd.z * toBallNow.x, fwd.dot(toBallNow));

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
    const absAngle = Math.abs(angle);
    let steer = THREE.MathUtils.clamp(angle * 2.5, -1, 1);
    let throttle = s.maxThrottle;

    // Slow down during sharp turns (especially when close to the target) so the
    // car's turning circle stays smaller than the distance to the target instead
    // of orbiting around it in endless circles.
    if (absAngle > 0.5) {
      let turnFactor = THREE.MathUtils.clamp(1 - (absAngle - 0.5) * 0.55, 0.28, 1);
      if (dist < 18 && absAngle > 0.7) {
        turnFactor = Math.min(turnFactor, 0.3 + (dist / 18) * 0.35);
      }
      throttle = s.maxThrottle * turnFactor;
    }

    // Target close and behind (or sharply off to the side): reverse to square up
    // cleanly instead of looping in a wide circle.
    if ((absAngle > 2.0 && dist < 14) || (absAngle > 1.35 && dist < 7.5)) {
      throttle = -0.85;
      steer = -Math.sign(angle || 1); // steering flips when reversing
    }

    // Detect circling: sustained full-lock steering in the same direction without
    // getting closer to the ball triggers a brief square-up maneuver.
    if (this.breakCircleTime > 0) {
      this.breakCircleTime -= dt;
      this.orbitTime = 0;
      if (Math.abs(angleToBall) > 0.85) {
        throttle = -0.85;
        steer = -Math.sign(angleToBall || 1);
      } else {
        throttle = s.maxThrottle * 0.7;
        steer = THREE.MathUtils.clamp(angleToBall * 2.5, -1, 1);
      }
    } else if (throttle > 0 && speed > 5 && Math.abs(steer) > 0.75) {
      const dir = Math.sign(steer);
      if (dir === this.orbitDir && ballDist >= this.lastBallDist - 0.03) {
        this.orbitTime += dt;
      } else {
        this.orbitTime = 0;
        this.orbitDir = dir;
      }
      if (this.orbitTime > 1.3) {
        this.breakCircleTime = 0.65;
        this.orbitTime = 0;
      }
    } else {
      this.orbitTime = Math.max(0, this.orbitTime - dt * 2);
    }
    this.lastBallDist = ballDist;

    // Stuck against a wall? Back up for a moment.
    this.stuckTime = speed < 2 && throttle > 0 ? this.stuckTime + dt : 0;
    if (this.stuckTime > 1) {
      this.reverseTime = 0.8;
      this.stuckTime = 0;
    }
    if (this.reverseTime > 0) {
      this.reverseTime -= dt;
      throttle = -1;
      steer = -Math.sign(angle || 1);
    }

    // Jump at a bouncing ball when close (Hard only).
    this.jumpCooldown -= dt;
    let jump = false;
    if (s.jumps && this.jumpCooldown <= 0 && car.onWheels && ballDist < 8 && b.y > BALL.radius + 1.5 && Math.abs(angleToBall) < 0.5) {
      jump = true;
      this.jumpCooldown = 1.5;
    }

    return {
      throttle,
      steer,
      jump,
      boost: s.boostDistance > 0 && dist > s.boostDistance && absAngle < 0.3 && car.boost > 0 && throttle > 0,
      // Only handbrake when there is room to powerslide-turn; drifting right next to
      // the target makes the car slide wide and orbit.
      handbrake: absAngle > 1.5 && speed > 14 && dist > 10 && throttle > 0,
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
    const ballDist = pos.distanceTo(ballAt);

    let target: THREE.Vector3;
    if (carToGoal > ballToGoal + 1 || (ballDist < 7.5 && carToGoal > ballToGoal - 1.5)) {
      // We're on the right side of the ball. Lined up or already close? Drive straight through it.
      const toBall = ballAt.clone().sub(pos).normalize();
      if (toBall.dot(shot) > 0.8 || ballDist < 7.5) target = ballAt.clone();
      else target = ballAt.clone().addScaledVector(shot, -(BALL.radius + 4)); // a spot behind the ball
    } else {
      // Wrong side of the ball: loop around it on the open side (away from the walls),
      // keeping hysteresis so we don't flip-flop sides when lined up along Z.
      if (ballAt.z > W - 12) this.aroundSide = -1;
      else if (ballAt.z < -W + 12) this.aroundSide = 1;
      else if (Math.abs(pos.z - ballAt.z) > 3) this.aroundSide = Math.sign(pos.z - ballAt.z);

      target = new THREE.Vector3(ballAt.x - side * 8, 0, ballAt.z + this.aroundSide * 8);
      // Ball close to our goal? Get back and defend first.
      if (ballAt.distanceTo(ownGoal) < 30) target.set(-side * (L - 4), 0, THREE.MathUtils.clamp(ballAt.z, -7, 7));
    }
    target.x = THREE.MathUtils.clamp(target.x, -L + 3, L - 3);
    target.z = THREE.MathUtils.clamp(target.z, -W + 3, W - 3);
    this.target.copy(target);
  }
}
