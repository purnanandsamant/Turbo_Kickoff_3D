import * as THREE from 'three';
import { ARENA_LOOK, BALL, BALL_HITS, CAMERA, FIELD, KICKOFF, MATCH, PHYSICS } from '../config/game';
import { CARS, DEFAULT_PAINT, PAINT_COLORS } from '../config/cars';
import { Physics } from './Physics';
import { Input } from './Input';
import { Match, goalContaining } from './Match';
import { Arena } from '../entities/Arena';
import { Ball } from '../entities/Ball';
import { Car } from '../entities/Car';
import { BoostPads } from '../entities/BoostPads';
import { CameraRig } from '../fx/CameraRig';
import { Hud, formatTime } from '../ui/screens/Hud';
import { ResultsScreen } from '../ui/screens/Results';
import { PauseScreen } from '../ui/screens/Pause';

// The different situations the game can be in.
//   intro -> countdown -> playing -> goal -> countdown -> ... -> results
// 'title' and 'garage' arrive with the menus in Milestone 5.
export type GameState = 'title' | 'garage' | 'intro' | 'countdown' | 'playing' | 'goal' | 'paused' | 'results';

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
  // One follow camera per player, plus a camera for the stadium fly-over.
  private rigs = [new CameraRig(), new CameraRig()];
  private introCamera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
  private introTime = 0;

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
    // The sun doesn't move, so its shadows only need drawing once per frame,
    // not once for each half of the split screen.
    this.renderer.shadowMap.autoUpdate = false;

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
    this.results = new ResultsScreen(() => this.startMatch(false));
    this.pause = new PauseScreen(() => this.togglePause(), () => this.startMatch(false));

    this.startMatch(true);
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

  // A fresh match: 0-0, full clock, new stats. The first match starts with a
  // fly-over of the stadium; rematches skip it and go straight to kickoff.
  startMatch(withIntro: boolean): void {
    this.match = new Match();
    for (const car of this.cars) car.boostUsed = 0;
    this.hud.setScore(this.match.score);
    this.results.hide();
    this.pause.hide();
    this.kickoff();
    if (withIntro) {
      this.state = 'intro';
      this.introTime = 0;
      this.hud.hideBanner();
    }
  }

  // Ball to the middle, cars to their spots, then 3-2-1-GO.
  private kickoff(): void {
    this.ball.reset(new THREE.Vector3(0, KICKOFF.ballHeight, 0));
    this.cars[0].placeAt(-KICKOFF.carDistance, 0, 0);       // blue faces +X
    this.cars[1].placeAt(KICKOFF.carDistance, 0, Math.PI);  // orange faces -X
    this.boostPads.reset();
    this.match.clearShot();
    this.cars.forEach((car, i) => {
      const p = car.body.translation(), r = car.body.rotation();
      this.rigs[i].snap(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion(r.x, r.y, r.z, r.w));
    });
    this.state = 'countdown';
    this.stateTimeLeft = MATCH.countdownSeconds;
  }

  private onGoal(team: number): void {
    this.matchEndsAfterGoal = this.match.goal(team);
    this.hud.setScore(this.match.score);
    this.hud.showBanner('GOAL!', this.playerColors[team], MATCH.goalCelebrationSeconds);
    for (const rig of this.rigs) rig.addShake(0.8);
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
      if (this.input.wasPressed('Enter') || this.input.wasPressed('Space')) this.startMatch(false);
      return;
    }
    if (this.state === 'intro') {
      // The fly-over ends on its own, or players can skip it.
      this.introTime += STEP;
      const skip = this.input.wasPressed('Enter') || this.input.wasPressed('Space');
      if (skip || this.introTime >= CAMERA.introSeconds) this.state = 'countdown';
    }

    this.updateTimers();

    // Cars are locked in place during the intro and countdown.
    const carsCanDrive = this.state === 'playing' || this.state === 'goal';
    this.cars.forEach((car, i) => {
      const controls = this.input.getControls(i);
      if (controls.ballCam && this.state !== 'intro') this.rigs[i].ballCam = !this.rigs[i].ballCam;
      if (carsCanDrive) car.update(controls, STEP);
      // A hard landing gives a little bump.
      if (car.landedImpact > 6) this.rigs[i].addShake(Math.min(car.landedImpact / 40, 0.4));
      car.landedImpact = 0;
    });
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
    const carA = this.cars.findIndex((c) => c.collider.handle === h1);
    const carB = this.cars.findIndex((c) => c.collider.handle === h2);
    if (carA >= 0 && carB >= 0) {
      // Two cars crashed: shake both cameras, more for faster crashes.
      const va = this.cars[carA].body.linvel(), vb = this.cars[carB].body.linvel();
      const crash = Math.hypot(va.x - vb.x, va.y - vb.y, va.z - vb.z);
      for (const rig of this.rigs) rig.addShake(Math.min(crash / 60, 0.6));
      return;
    }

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
    if (car.speed > 20) this.rigs[team].addShake(Math.min((car.speed - 20) / 50, 0.5));

    if (this.state === 'playing') this.match.ballTouched(team, b, this.ball.body.linvel());
  }

  // ---------- Every screen refresh ----------

  // alpha = how far between physics steps we are; dt = seconds since last frame.
  render(alpha: number, dt: number): void {
    this.ball.render(alpha);
    for (const car of this.cars) car.render(alpha, dt);
    this.boostPads.render(dt);
    this.updateHud(dt);

    this.renderer.shadowMap.needsUpdate = true; // draw shadows once this frame
    if (this.state === 'intro') this.renderIntro();
    else this.renderSplitScreen(dt);
  }

  // Two side-by-side views, one per player.
  private renderSplitScreen(dt: number): void {
    const w = window.innerWidth, h = window.innerHeight;
    const half = Math.floor(w / 2);
    const paused = this.state === 'paused';
    this.renderer.setScissorTest(true);
    this.rigs.forEach((rig, i) => {
      const car = this.cars[i];
      if (!paused) rig.update(dt, car.mesh.position, car.mesh.quaternion, this.ball.mesh.position, car.isBoosting);
      const x = i * half;
      const width = i === 0 ? half : w - half;
      rig.setAspect(width / h);
      this.renderer.setViewport(x, 0, width, h);
      this.renderer.setScissor(x, 0, width, h);
      this.renderer.render(this.scene, rig.camera);
    });
    this.renderer.setScissorTest(false);
  }

  // A slow sweep around the stadium, swooping down toward the field.
  private renderIntro(): void {
    const t = Math.min(this.introTime / CAMERA.introSeconds, 1);
    const ease = t * t * (3 - 2 * t);           // smooth start and stop
    const angle = Math.PI * 0.85 - ease * Math.PI * 1.1;
    const radius = 85 - ease * 25;
    const height = 45 - ease * 27;
    this.introCamera.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
    this.introCamera.lookAt(0, 0, 0);
    this.introCamera.aspect = window.innerWidth / window.innerHeight;
    this.introCamera.updateProjectionMatrix();
    this.renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
    this.renderer.render(this.scene, this.introCamera);
  }

  private updateHud(dt: number): void {
    this.cars.forEach((car, i) => this.hud.setBoost(i, car.boost));
    this.rigs.forEach((rig, i) => this.hud.setBallCam(i, rig.ballCam));
    this.hud.setSplit(this.state !== 'intro');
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
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  // ---------- Testing helpers (used by automated checks, not by players) ----------

  debugPlaceBall(x: number, y: number, z: number, vx = 0, vy = 0, vz = 0): void {
    this.ball.reset(new THREE.Vector3(x, y, z), new THREE.Vector3(vx, vy, vz));
  }
}
