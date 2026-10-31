import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ARENA_LOOK, BALL, BALL_HITS, FIELD, KICKOFF, MATCH, PHYSICS } from '../config/game';
import { CARS, DEFAULT_PAINT, PAINT_COLORS } from '../config/cars';
import { Physics } from './Physics';
import { Input } from './Input';
import { Match, goalContaining } from './Match';
import { Arena } from '../entities/Arena';
import { Ball } from '../entities/Ball';
import { Car } from '../entities/Car';
import { BoostPads } from '../entities/BoostPads';
import { Hud, formatTime } from '../ui/screens/Hud';
import { ResultsScreen } from '../ui/screens/Results';
import { PauseScreen } from '../ui/screens/Pause';

// The different situations the game can be in.
//   countdown -> playing -> goal -> countdown -> ... -> results
// 'title' and 'garage' arrive with the menus in Milestone 5.
export type GameState = 'title' | 'garage' | 'countdown' | 'playing' | 'goal' | 'paused' | 'results';

const STEP = 1 / PHYSICS.stepsPerSecond;

// The Game owns the 3D scene, the physics world and everything in them,
// and decides what happens next (the "state machine").
export class Game {
  state: GameState = 'countdown';
  private stateTimeLeft = 0;           // seconds left in the countdown or goal celebration
  private pausedFrom: GameState = 'playing';
  private matchEndsAfterGoal = false;

  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private arena: Arena;
  private ball: Ball;
  private cars: Car[] = [];
  private boostPads: BoostPads;
  match = new Match();

  private playerNames: string[];
  private playerColors: string[];
  private hud: Hud;
  private results: ResultsScreen;
  private pause: PauseScreen;

  constructor(private physics: Physics, private input: Input) {
    // ---- Renderer ----
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap; // smooth shadow edges
    document.getElementById('app')!.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(ARENA_LOOK.skyColor);

    // ---- Camera: a view from high above the side of the field ----
    // (Milestone 4 replaces this with a follow camera for each player.)
    this.camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 500);
    this.camera.position.set(0, 55, 75);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 0, 0);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.05; // don't look from under the floor

    this.addLights();

    // ---- The world ----
    this.arena = new Arena(physics);
    this.scene.add(this.arena.group);

    this.boostPads = new BoostPads();
    this.scene.add(this.boostPads.group);

    this.ball = new Ball(physics);
    this.scene.add(this.ball.mesh);

    // Two cars for now (Milestone 5 lets players pick their own in the garage).
    const paints = [DEFAULT_PAINT.player1, DEFAULT_PAINT.player2].map((id) => PAINT_COLORS.find((p) => p.id === id)!);
    this.playerNames = paints.map((p) => p.name);
    this.playerColors = paints.map((p) => p.hex);
    for (const color of this.playerColors) {
      const car = new Car(physics, CARS.find((c) => c.id === 'taxi')!, color);
      this.cars.push(car);
      this.scene.add(car.mesh);
    }

    // ---- Screens ----
    this.hud = new Hud(this.playerColors);
    this.results = new ResultsScreen(() => this.startMatch());
    this.pause = new PauseScreen(() => this.togglePause(), () => this.startMatch());

    this.startMatch();
    window.addEventListener('resize', () => this.onResize());
  }

  private addLights(): void {
    // Soft light from the sky and ground.
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#555555', 1.2));

    // The "sun", which casts shadows.
    const sun = new THREE.DirectionalLight('#ffffff', 2.2);
    sun.position.set(30, 60, 25);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const s = sun.shadow.camera;
    s.left = -FIELD.length / 2 - 10;
    s.right = FIELD.length / 2 + 10;
    s.top = FIELD.width / 2 + 10;
    s.bottom = -FIELD.width / 2 - 10;
    s.near = 1;
    s.far = 150;
    this.scene.add(sun);
  }

  // ---------- Match flow ----------

  // A fresh match: 0-0, full clock, new stats.
  startMatch(): void {
    this.match = new Match();
    for (const car of this.cars) car.boostUsed = 0;
    this.hud.setScore(this.match.score);
    this.results.hide();
    this.pause.hide();
    this.kickoff();
  }

  // Ball to the middle, cars to their spots, then 3-2-1-GO.
  private kickoff(): void {
    this.ball.reset(new THREE.Vector3(0, KICKOFF.ballHeight, 0));
    this.cars[0].placeAt(-KICKOFF.carDistance, 0, 0);       // blue faces +X
    this.cars[1].placeAt(KICKOFF.carDistance, 0, Math.PI);  // orange faces -X
    this.boostPads.reset();
    this.match.clearShot();
    this.state = 'countdown';
    this.stateTimeLeft = MATCH.countdownSeconds;
  }

  private onGoal(team: number): void {
    this.matchEndsAfterGoal = this.match.goal(team);
    this.hud.setScore(this.match.score);
    this.hud.showBanner('GOAL!', this.playerColors[team], MATCH.goalCelebrationSeconds);
    this.state = 'goal';
    this.stateTimeLeft = MATCH.goalCelebrationSeconds;
  }

  private endMatch(): void {
    this.cars.forEach((car, i) => (this.match.stats[i].boostUsed = car.boostUsed));
    this.hud.hideBanner();
    this.state = 'results';
    this.results.show(this.match.score, this.match.stats, this.match.winner(), this.playerNames, this.playerColors);
  }

  togglePause(): void {
    if (this.state === 'paused') {
      this.state = this.pausedFrom;
      this.pause.hide();
    } else if (this.state === 'countdown' || this.state === 'playing' || this.state === 'goal') {
      this.pausedFrom = this.state;
      this.state = 'paused';
      this.pause.show();
    }
  }

  // ---------- Every physics step (60 times per second) ----------

  fixedUpdate(): void {
    if (this.input.wasPressed('Escape')) this.togglePause();
    if (this.state === 'paused') return;
    if (this.state === 'results') {
      if (this.input.wasPressed('Enter') || this.input.wasPressed('Space')) this.startMatch();
      return;
    }

    this.updateTimers();

    // Cars are locked in place during the countdown.
    const carsCanDrive = this.state === 'playing' || this.state === 'goal';
    if (carsCanDrive) this.cars.forEach((car, i) => car.update(this.input.getControls(i), STEP));
    this.boostPads.update(this.cars, STEP);

    this.physics.step();
    this.physics.forEachNewContact((h1, h2) => this.onContact(h1, h2));
    this.ball.afterStep();
    for (const car of this.cars) car.afterStep();

    if (this.state === 'playing') this.checkGoalAndClock();
  }

  private updateTimers(): void {
    if (this.state === 'countdown') {
      this.stateTimeLeft -= STEP;
      if (this.stateTimeLeft > 0) {
        this.hud.showBanner(String(Math.ceil(this.stateTimeLeft)));
      } else {
        this.state = 'playing';
        this.hud.showBanner('GO!', '#ffd23f', 0.8);
      }
    } else if (this.state === 'goal') {
      this.stateTimeLeft -= STEP;
      if (this.stateTimeLeft <= 0) {
        if (this.matchEndsAfterGoal) this.endMatch();
        else this.kickoff();
      }
    }
  }

  private checkGoalAndClock(): void {
    const b = this.ball.body.translation();
    this.match.ballMoved(b, this.ball.body.linvel());

    // The goal at +X is attacked by team 0 (blue), the goal at -X by team 1.
    const goalEnd = goalContaining(b);
    if (goalEnd !== 0) {
      this.onGoal(goalEnd === 1 ? 0 : 1);
      return;
    }

    const clock = this.match.tick(STEP);
    if (clock === 'overtime') this.hud.showBanner('OVERTIME!', '#ffd23f', 2);
    else if (clock === 'over') this.endMatch();
  }

  // Something just touched something else. If it's a car hitting the ball,
  // give the ball an extra kick - faster cars (and boosting cars) hit harder -
  // and let the match count shots and saves.
  private onContact(h1: number, h2: number): void {
    const ballHandle = this.ball.collider.handle;
    if (h1 !== ballHandle && h2 !== ballHandle) return;
    const other = h1 === ballHandle ? h2 : h1;
    const team = this.cars.findIndex((c) => c.collider.handle === other);
    if (team < 0) return;
    const car = this.cars[team];

    const b = this.ball.body.translation();
    const c = car.body.translation();
    const dir = new THREE.Vector3(b.x - c.x, 0, b.z - c.z).normalize();
    dir.y = BALL_HITS.lift;
    dir.normalize();
    const strength = car.speed * BALL_HITS.speedBonus + (car.isBoosting ? BALL_HITS.boostBonus : 0);
    this.ball.body.applyImpulse(dir.multiplyScalar(strength * BALL.mass), true);

    if (this.state === 'playing') this.match.ballTouched(team, b, this.ball.body.linvel());
  }

  // ---------- Every screen refresh ----------

  // alpha = how far between physics steps we are; dt = seconds since last frame.
  render(alpha: number, dt: number): void {
    this.ball.render(alpha);
    for (const car of this.cars) car.render(alpha, dt);
    this.boostPads.render(dt);
    this.updateHud(dt);

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  private updateHud(dt: number): void {
    this.cars.forEach((car, i) => this.hud.setBoost(i, car.boost));
    const m = this.match;
    if (!m.timed) this.hud.setClock(`First to ${MATCH.goalsToWin}`, false);
    else if (m.overtime) this.hud.setClock(`+${formatTime(m.overtimeSeconds)}`, true);
    else this.hud.setClock(formatTime(m.timeLeft), false);
    if (this.state !== 'paused') this.hud.update(dt);
    this.showHeldKeys();
  }

  // Temporary: list the keys held right now, so we can check whether the
  // keyboard can handle both players pressing lots of keys at once.
  private showHeldKeys(): void {
    const el = document.getElementById('keys');
    if (!el) return;
    const text = this.input.heldKeys().join(' + ') || 'none';
    if (el.textContent !== text) el.textContent = text;
  }

  private onResize(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  // ---------- Testing helpers (used by automated checks, not by players) ----------

  debugPlaceBall(x: number, y: number, z: number, vx = 0, vy = 0, vz = 0): void {
    this.ball.reset(new THREE.Vector3(x, y, z), new THREE.Vector3(vx, vy, vz));
  }
}
