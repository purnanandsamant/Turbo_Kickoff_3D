import * as THREE from 'three';
import { ARENA_LOOK, BALL, BALL_HITS, CAMERA, FIELD, KICKOFF, MATCH, MATCH_LENGTHS, PHYSICS } from '../config/game';
import { BOOST_TRAILS, CARS, PAINT_COLORS } from '../config/cars';
import { Physics } from './Physics';
import { Input } from './Input';
import { Match, goalContaining } from './Match';
import { Loadout, SaveState, loadSave, writeSave } from './SaveData';
import { Arena } from '../entities/Arena';
import { Ball } from '../entities/Ball';
import { Car } from '../entities/Car';
import { BoostPads } from '../entities/BoostPads';
import { TeamSymbol } from '../entities/CarModel';
import { CameraRig } from '../fx/CameraRig';
import { Particles } from '../fx/Particles';
import { Hud, formatTime } from '../ui/screens/Hud';
import { ResultsScreen } from '../ui/screens/Results';
import { PauseScreen } from '../ui/screens/Pause';
import { TitleScreen } from '../ui/screens/Title';
import { ModeSelectScreen } from '../ui/screens/ModeSelect';
import { GarageScreen } from '../ui/screens/Garage';

// The different situations the game can be in.
//   title -> mode -> garage -> intro -> countdown -> playing -> goal -> countdown -> ... -> results
export type GameState = 'title' | 'mode' | 'garage' | 'intro' | 'countdown' | 'playing' | 'goal' | 'paused' | 'results';

const STEP = 1 / PHYSICS.stepsPerSecond;
const SYMBOLS: TeamSymbol[] = ['circle', 'triangle']; // Player 1, Player 2

// The Game owns the 3D scene, the physics world and everything in them,
// and decides what happens next (the "state machine").
export class Game {
  state: GameState = 'title';
  private stateTimeLeft = 0;           // seconds left in the countdown or goal celebration
  private pausedFrom: GameState = 'playing';
  private matchEndsAfterGoal = false;
  private save: SaveState;

  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  // One follow camera per player, plus a camera for fly-overs and menus.
  private rigs = [new CameraRig(), new CameraRig()];
  private introCamera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
  private introTime = 0;
  private menuTime = 0;

  private arena: Arena;
  private ball: Ball;
  private cars: Car[] = [];
  private boostPads: BoostPads;
  private particles = new Particles();
  match = new Match();

  private playerNames: string[] = [];
  private playerColors: string[] = [];
  private hud: Hud;
  private results: ResultsScreen;
  private pause: PauseScreen;
  private title: TitleScreen;
  private modeSelect: ModeSelectScreen;
  private garage: GarageScreen;

  constructor(private physics: Physics, private input: Input) {
    // ---- Renderer ----
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap; // smooth shadow edges
    // The sun doesn't move, so its shadows only need drawing once per frame,
    // not once for each half of the split screen.
    this.renderer.shadowMap.autoUpdate = false;
    document.getElementById('app')!.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(ARENA_LOOK.skyColor);
    this.addLights();

    // ---- The world ----
    this.arena = new Arena(physics);
    this.scene.add(this.arena.group);

    this.boostPads = new BoostPads();
    this.scene.add(this.boostPads.group);

    this.ball = new Ball(physics);
    this.scene.add(this.ball.mesh);
    this.scene.add(this.particles.group);

    // ---- Screens ----
    this.hud = new Hud(['#ffffff', '#ffffff']);
    this.results = new ResultsScreen({
      rematch: () => this.startMatch(false),
      changeCars: () => this.showGarage(),
      mainMenu: () => this.showTitle(),
    });
    this.pause = new PauseScreen({
      resume: () => this.togglePause(),
      restart: () => this.startMatch(false),
      quit: () => this.showTitle(),
    });
    this.title = new TitleScreen(() => this.showModeSelect());
    this.modeSelect = new ModeSelectScreen(
      (length) => {
        this.save.matchLength = length;
        writeSave(this.save);
        this.showGarage();
      },
      () => this.showTitle(),
    );
    this.garage = new GarageScreen((loadouts) => this.startFromGarage(loadouts), () => this.showModeSelect());

    // Bring back each player's last car choices.
    this.save = loadSave();
    this.setupPlayers(this.save.loadouts);
    this.showTitle();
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

  // ---------- Menus ----------

  private hideAllScreens(): void {
    this.title.hide();
    this.modeSelect.hide();
    this.garage.hide();
    this.results.hide();
    this.pause.hide();
  }

  showTitle(): void {
    this.hideAllScreens();
    this.hud.setVisible(false);
    this.hud.hideBanner();
    this.placeForKickoff();
    this.particles.clear();
    this.state = 'title';
    this.title.show();
  }

  showModeSelect(): void {
    this.hideAllScreens();
    this.state = 'mode';
    this.modeSelect.show(this.save.matchLength);
  }

  showGarage(): void {
    this.hideAllScreens();
    this.hud.setVisible(false);
    this.state = 'garage';
    this.garage.open(this.save.loadouts);
  }

  private startFromGarage(loadouts: Loadout[]): void {
    this.save.loadouts = loadouts;
    writeSave(this.save);
    this.setupPlayers(loadouts);
    this.hideAllScreens();
    this.startMatch(true);
  }

  // Build both players' cars from their garage choices.
  private setupPlayers(loadouts: Loadout[]): void {
    for (const car of this.cars) car.dispose();
    const paints = loadouts.map((l) => PAINT_COLORS.find((p) => p.id === l.paint)!);
    this.playerNames = paints.map((p) => p.name);
    this.playerColors = paints.map((p) => p.hex);
    this.cars = loadouts.map((l, i) => {
      const car = new Car(this.physics, CARS.find((c) => c.id === l.car)!, this.playerColors[i], SYMBOLS[i]);
      car.trail = BOOST_TRAILS.find((t) => t.id === l.trail)!;
      this.scene.add(car.mesh);
      return car;
    });
    this.hud.setColors(this.playerColors);
    this.arena.setGoalColors(this.playerColors[0], this.playerColors[1]);
    this.placeForKickoff();
  }

  // ---------- Match flow ----------

  // A fresh match: 0-0, full clock, new stats. Coming from the garage starts
  // with a fly-over of the stadium; rematches go straight to kickoff.
  startMatch(withIntro: boolean): void {
    const length = MATCH_LENGTHS.find((m) => m.id === this.save.matchLength) ?? MATCH_LENGTHS[1];
    this.match = new Match({ lengthSeconds: length.seconds, goalsToWin: length.goalsToWin });
    for (const car of this.cars) car.boostUsed = 0;
    this.hud.setScore(this.match.score);
    this.hud.setVisible(true);
    this.hideAllScreens();
    this.kickoff();
    if (withIntro) {
      this.state = 'intro';
      this.introTime = 0;
      this.hud.hideBanner();
    }
  }

  // Ball to the middle, cars to their spots, cameras behind the cars.
  private placeForKickoff(): void {
    this.ball.reset(new THREE.Vector3(0, KICKOFF.ballHeight, 0));
    this.cars[0].placeAt(-KICKOFF.carDistance, 0, 0);       // Player 1 faces +X
    this.cars[1].placeAt(KICKOFF.carDistance, 0, Math.PI);  // Player 2 faces -X
    this.boostPads.reset();
    this.cars.forEach((car, i) => {
      car.render(1, 0);
      this.rigs[i].snap(car.mesh.position, car.mesh.quaternion);
    });
  }

  // Everything back to kickoff, then 3-2-1-GO.
  private kickoff(): void {
    this.placeForKickoff();
    this.match.clearShot();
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
    // Menus only need input; the world stands still behind them.
    switch (this.state) {
      case 'title': this.title.handle(this.input.menuActions()); return;
      case 'mode': this.modeSelect.handle(this.input.menuActions()); return;
      case 'garage': this.garage.handle(this.input); return;
      case 'results': this.results.handle(this.input.menuActions()); return;
      case 'paused': {
        const actions = this.input.menuActions();
        if (actions.has('back')) this.togglePause();
        else this.pause.handle(actions);
        return;
      }
    }

    if (this.input.wasPressed('Escape') && this.state !== 'intro') {
      this.togglePause();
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

    // The goal at +X is attacked by Player 1, the goal at -X by Player 2.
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
    if (this.state === 'garage') {
      this.garage.render(this.renderer, dt);
      return;
    }

    this.ball.render(alpha);
    for (const car of this.cars) car.render(alpha, dt);
    this.boostPads.render(dt);
    if (this.state !== 'paused') {
      for (const car of this.cars) car.emitTrail(this.particles, dt);
      this.particles.update(dt, window.innerHeight);
    }
    this.updateHud(dt);

    this.renderer.shadowMap.needsUpdate = true; // draw shadows once this frame
    if (this.state === 'title' || this.state === 'mode') this.renderMenuBackground(dt);
    else if (this.state === 'intro') this.renderIntro();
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
    this.renderFullScreen(angle, 85 - ease * 25, 45 - ease * 27);
  }

  // Behind the menus, the camera slowly circles the stadium.
  private renderMenuBackground(dt: number): void {
    this.menuTime += dt;
    this.renderFullScreen(this.menuTime * 0.08, 80, 30);
  }

  private renderFullScreen(angle: number, radius: number, height: number): void {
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
    if (!m.timed) this.hud.setClock(`First to ${m.rules.goalsToWin}`, false);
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

  // Skip the menus and start a match with the saved choices.
  debugQuickStart(): void {
    this.startFromGarage(this.save.loadouts);
  }
}
