import { BALL, FIELD, GOAL, MATCH } from '../config/game';

// The rules of one match: score, clock, overtime and stats.
// It knows nothing about graphics, so it is easy to test on its own.
//
// Team 0 (blue, Player 1) defends the goal at -X and attacks the goal at +X.
// Team 1 (orange, Player 2) defends +X and attacks -X.

export interface PlayerStats {
  goals: number;
  shots: number;
  saves: number;
  boostUsed: number;
}

interface Vec {
  x: number;
  y: number;
  z: number;
}

// Which end of the field (+1 or -1) a team is trying to score in.
export function attackSide(team: number): number {
  return team === 0 ? 1 : -1;
}

// The goal "sensor box": is the WHOLE ball past the goal line, inside a goal?
// Returns the end it's in (+1 or -1), or 0 if it isn't in a goal.
export function goalContaining(ball: Vec): number {
  const pastLine = Math.abs(ball.x) > FIELD.length / 2 + BALL.radius;
  const betweenPosts = Math.abs(ball.z) < GOAL.width / 2;
  const underBar = ball.y < GOAL.height;
  if (pastLine && betweenPosts && underBar) return Math.sign(ball.x);
  return 0;
}

// Is the ball rolling toward the goal at `side` and on target?
export function headingIntoGoal(ball: Vec, vel: Vec, side: number): boolean {
  if (vel.x * side < 2) return false; // not moving toward that goal (or barely)
  const secondsToLine = (side * FIELD.length / 2 - ball.x) / vel.x;
  if (secondsToLine < 0 || secondsToLine > 4) return false;
  const zAtLine = ball.z + vel.z * secondsToLine;
  return Math.abs(zAtLine) < GOAL.width / 2 + BALL.radius * 0.5;
}

export type ClockResult = 'running' | 'overtime' | 'over';

// How long a match lasts: on the clock, or first to N goals.
export interface MatchRules {
  lengthSeconds: number;
  goalsToWin: number; // 0 = play the clock
}

export class Match {
  score = [0, 0];
  timeLeft: number;
  overtime = false;
  overtimeSeconds = 0;
  stats: PlayerStats[] = [newStats(), newStats()];

  // The shot currently heading at a goal, and who took it.
  private shotBy: number | null = null;

  constructor(readonly rules: MatchRules = { lengthSeconds: MATCH.lengthSeconds, goalsToWin: MATCH.goalsToWin }) {
    this.timeLeft = rules.lengthSeconds;
  }

  // True when the match is played on the clock (not "first to N goals").
  get timed(): boolean {
    return this.rules.goalsToWin === 0;
  }

  // Run the clock. Call only while the ball is in play.
  tick(dt: number): ClockResult {
    if (!this.timed) return 'running';
    if (this.overtime) {
      this.overtimeSeconds += dt;
      return 'running';
    }
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft > 0) return 'running';
    // Time's up! A tie means overtime: next goal wins.
    if (this.score[0] === this.score[1]) {
      this.overtime = true;
      return 'overtime';
    }
    return 'over';
  }

  // `team` scored. Returns true if that goal ends the match.
  goal(team: number): boolean {
    this.score[team]++;
    this.stats[team].goals++;
    this.shotBy = null;
    if (this.overtime) return true;
    return !this.timed && this.score[team] >= this.rules.goalsToWin;
  }

  // The winning team, or null for a tie (only possible if the match is cut short).
  winner(): number | null {
    if (this.score[0] === this.score[1]) return null;
    return this.score[0] > this.score[1] ? 0 : 1;
  }

  // A car from `team` just hit the ball, and it is now moving with `vel`.
  ballTouched(team: number, ball: Vec, vel: Vec): void {
    // Save: the other team's shot was going in, and this touch knocked it away.
    if (this.shotBy !== null && this.shotBy !== team) {
      if (!headingIntoGoal(ball, vel, attackSide(this.shotBy))) {
        this.stats[team].saves++;
        this.shotBy = null;
      }
    }
    // Shot: this touch sends the ball toward the other team's goal.
    // (Extra touches on your own shot - like dribbling - don't count again.)
    if (headingIntoGoal(ball, vel, attackSide(team))) {
      if (this.shotBy !== team) this.stats[team].shots++;
      this.shotBy = team;
    }
  }

  // Call every step: forget a shot once it is no longer heading for the goal
  // (it missed, hit the post, or bounced away).
  ballMoved(ball: Vec, vel: Vec): void {
    if (this.shotBy !== null && !headingIntoGoal(ball, vel, attackSide(this.shotBy))) {
      this.shotBy = null;
    }
  }

  // Forget any shot in progress (used at kickoff).
  clearShot(): void {
    this.shotBy = null;
  }
}

function newStats(): PlayerStats {
  return { goals: 0, shots: 0, saves: 0, boostUsed: 0 };
}
