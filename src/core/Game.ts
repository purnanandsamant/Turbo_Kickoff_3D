import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AUTO_QUALITY, BALL, BALL_HITS, CAMERA, CELEBRATION, FIELD, GOAL, KICKOFF, MATCH, MATCH_LENGTHS, PHYSICS, QUALITY } from '../config/game';
import { BOOST_TRAILS, CARS, PAINT_COLORS } from '../config/cars';
import { STADIUMS, StadiumConfig } from '../config/stadiums';
import { Physics } from './Physics';
import { Input } from './Input';
import { Match, goalContaining } from './Match';
import { Loadout, SaveState, loadSave, writeSave } from './SaveData';
import { GameAudio } from './Audio';
import { GameSettings, Quality, loadSettings, writeSettings } from './Settings';
import { Bot } from '../ai/Bot';
import { Arena } from '../entities/Arena';
import { Ball } from '../entities/Ball';
import { Car } from '../entities/Car';
import { BoostPads } from '../entities/BoostPads';
import { Stadium } from '../entities/Stadium';
import { TeamSymbol } from '../entities/CarModel';
import { CameraRig } from '../fx/CameraRig';
import { Particles } from '../fx/Particles';
import { PostFX, View } from '../fx/PostFX';
import { ReplayRecorder } from '../fx/Replay';
import { ballTrail, goalExplosion, landingPuff, tireSmoke } from '../fx/Effects';
import { Hud, formatTime } from '../ui/screens/Hud';
import { ResultsScreen } from '../ui/screens/Results';
import { PauseScreen } from '../ui/screens/Pause';
import { TitleScreen } from '../ui/screens/Title';
import { ModeSelectScreen, PlayMode } from '../ui/screens/ModeSelect';
import { SettingsScreen } from '../ui/screens/Settings';
import { GarageScreen } from '../ui/screens/Garage';
import { StadiumSelectScreen } from '../ui/screens/StadiumSelect';

// The different situations the game can be in.
//   title -> mode -> garage -> stadium -> intro -> countdown -> playing
//   -> goal -> replay -> countdown -> ... -> results
export type GameState =
  | 'title' | 'mode' | 'garage' | 'stadium' | 'settings'
  | 'intro' | 'countdown' | 'playing' | 'goal' | 'replay' | 'paused' | 'results';

const STEP = 1 / PHYSICS.stepsPerSecond;
const SYMBOLS: TeamSymbol[] = ['circle', 'triangle']; // Player 1, Player 2

// The Game owns the 3D scene, the physics world and everything in them,
// and decides what happens next (the "state machine").
export class Game {
  state: GameState = 'title';
  timeScale = 1;                       // below 1 = slow motion (main.ts uses this)
  private stateTimeLeft = 0;           // seconds left in the countdown, celebration or replay
  private pausedFrom: GameState = 'playing';
  private matchEndsAfterGoal = false;
  private save: SaveState;
  private settings: GameSettings;
  private theme: StadiumConfig = STADIUMS[0];
  private loadouts: Loadout[] = [];      // the cars in the current match
  private bot: Bot | null = null;        // the computer player, in 1-player mode
  private settingsFrom: 'title' | 'paused' = 'title';
  autoQuality = true;                    // drop to Low quality if the game runs slowly
  private slowSeconds = 0;
  private smoothFps = 60;

  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  private postfx: PostFX;
  // One follow camera per player, plus cameras for fly-overs, menus and replays.
  private rigs = [new CameraRig(), new CameraRig()];
  private wideCamera = new THREE.PerspectiveCamera(50, 1, 0.1, 600);
  private introTime = 0;
  private menuTime = 0;

  private arena: Arena;
  private stadium: Stadium;
  private ball: Ball;
  private cars: Car[] = [];
  private boostPads: BoostPads;
  private particles = new Particles();
  private recorder = new ReplayRecorder(2);
  private audio = new GameAudio();
  match = new Match();

  // Goal celebration and replay.
  private slowMotionLeft = 0;
  private replayTime = 0;
  private replayLength = 0;
  private scoringSide = 1;   // which goal the last goal went in (+1 or -1)
  private lastBanner = '';
  private lastThrottle = [0, 0];
  private wasBoosting = [false, false];
  private firstKickoff = true;

  private playerNames: string[] = [];
  private playerColors: string[] = [];
  private hud: Hud;
  private results: ResultsScreen;
  private pause: PauseScreen;
  private title: TitleScreen;
  private modeSelect: ModeSelectScreen;
  private garage: GarageScreen;
  private stadiumSelect: StadiumSelectScreen;
  private settingsScreen: SettingsScreen;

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
    // Film-like colors: bright things glow without turning flat white.
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    document.getElementById('app')!.appendChild(this.renderer.domElement);
    this.settings = loadSettings();
    this.input.setLayouts(this.settings.keys);

    // A soft "room" reflection on everything, so shiny cars look glossy.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.35;
    this.postfx = new PostFX(this.renderer, this.scene);

    // ---- The world ----
    this.arena = new Arena(physics);
    this.scene.add(this.arena.group);
    this.stadium = new Stadium(this.scene, this.arena);

    this.boostPads = new BoostPads();
    this.scene.add(this.boostPads.group);

    this.ball = new Ball(physics);
    this.scene.add(this.ball.mesh, this.ball.blob);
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
      settings: () => this.openSettings('paused'),
      quit: () => this.showTitle(),
    });
    this.title = new TitleScreen(
      () => {
        this.audio.start(); // the first click is allowed to start sound
        this.showModeSelect();
      },
      () => {
        this.audio.start();
        this.openSettings('title');
      },
    );
    this.modeSelect = new ModeSelectScreen(
      (mode, length) => {
        this.save.mode = mode;
        this.save.matchLength = length;
        writeSave(this.save);
        this.setPlayMode(mode);
        this.showGarage();
      },
      () => this.showTitle(),
    );
    this.settingsScreen = new SettingsScreen(this.input, (s) => this.applySettings(s), () => this.closeSettings());
    this.garage = new GarageScreen((loadouts) => this.fromGarage(loadouts), () => this.showModeSelect());
    this.stadiumSelect = new StadiumSelectScreen((id) => this.fromStadiumSelect(id), () => this.showGarage());

    // Bring back each player's last choices.
    this.save = loadSave();
    this.setPlayMode(this.save.mode);
    this.setupPlayers(this.save.loadouts);
    this.makeStadiumPreviews();
    this.applyStadium(this.save.stadium);
    this.applySettings(this.settings);
    this.showTitle();
    this.audio.init().catch((e) => console.error('Sound failed to load', e));
    window.addEventListener('resize', () => this.onResize());
  }

  // ---------- Menus ----------

  private hideAllScreens(): void {
    this.title.hide();
    this.modeSelect.hide();
    this.garage.hide();
    this.stadiumSelect.hide();
    this.results.hide();
    this.pause.hide();
  }

  showTitle(): void {
    this.hideAllScreens();
    this.audio.stopMatchSounds();
    this.hud.setVisible(false);
    this.hud.hideBanner();
    this.hud.setReplay(false);
    this.timeScale = 1;
    this.placeForKickoff();
    this.particles.clear();
    this.state = 'title';
    this.title.show(this.input.layouts);
  }

  showModeSelect(): void {
    this.hideAllScreens();
    this.state = 'mode';
    this.modeSelect.show(this.save.mode, this.save.matchLength);
  }

  // Two players, or one player against the bot.
  private setPlayMode(mode: PlayMode): void {
    this.bot = mode === 'two' ? null : new Bot(1, mode);
    this.input.singlePlayer = mode !== 'two';
    this.hud.setSinglePlayer(mode !== 'two');
    if (this.playerColors.length === 2) {
      this.arena.setGoalColors(this.playerColors[0], this.playerColors[1], this.goalLabels());
    }
  }

  private goalLabels(): [string, string] {
    return this.bot ? ['YOUR GOAL', 'SCORE HERE'] : ['P1 GOAL', 'P2 GOAL'];
  }

  private get botName(): string {
    return `Bot (${this.save.mode[0].toUpperCase()}${this.save.mode.slice(1)})`;
  }

  showGarage(): void {
    this.hideAllScreens();
    this.audio.stopMatchSounds();
    this.hud.setVisible(false);
    this.state = 'garage';
    this.garage.open(this.save.loadouts, this.bot ? this.botName : null);
  }

  private fromGarage(loadouts: Loadout[]): void {
    // Remember Player 1's choices (and Player 2's, unless it was the bot).
    this.save.loadouts = this.bot ? [loadouts[0], this.save.loadouts[1]] : loadouts;
    if (this.save.loadouts[1].paint === loadouts[0].paint) this.save.loadouts[1] = { ...this.save.loadouts[1], paint: loadouts[1].paint };
    writeSave(this.save);
    this.setupPlayers(loadouts);
    this.hideAllScreens();
    this.state = 'stadium';
    this.stadiumSelect.show(this.save.stadium);
  }

  private fromStadiumSelect(id: string): void {
    this.save.stadium = id;
    writeSave(this.save);
    this.applyStadium(id);
    this.startMatch(true);
  }

  // Build both players' cars from their garage choices.
  private setupPlayers(loadouts: Loadout[]): void {
    for (const car of this.cars) car.dispose();
    this.loadouts = loadouts.map((l) => ({ ...l }));
    const paints = loadouts.map((l) => PAINT_COLORS.find((p) => p.id === l.paint)!);
    this.playerNames = this.bot ? ['You', this.botName] : paints.map((p) => p.name);
    this.playerColors = paints.map((p) => p.hex);
    this.cars = loadouts.map((l, i) => {
      const car = new Car(this.physics, CARS.find((c) => c.id === l.car)!, this.playerColors[i], SYMBOLS[i]);
      car.trail = BOOST_TRAILS.find((t) => t.id === l.trail)!;
      car.gripMultiplier = this.theme.grip;
      car.turnSensitivity = this.settings.sensitivity;
      this.scene.add(car.mesh);
      return car;
    });
    this.hud.setColors(this.playerColors);
    this.arena.setGoalColors(this.playerColors[0], this.playerColors[1], this.goalLabels());
    this.stadium.crowd.setTeamColors(this.playerColors);
    this.placeForKickoff();
  }

  // ---------- Settings ----------

  private openSettings(from: 'title' | 'paused'): void {
    this.settingsFrom = from;
    this.title.hide();
    this.pause.hide();
    this.state = 'settings';
    this.settingsScreen.open(this.settings);
  }

  private closeSettings(): void {
    writeSettings(this.settings);
    this.settingsScreen.hide();
    if (this.settingsFrom === 'title') {
      this.state = 'title';
      this.title.show(this.input.layouts, true);
    } else {
      this.state = 'paused';
      this.pause.show(this.input.layouts, this.input.singlePlayer, true);
    }
  }

  // Use the current settings everywhere (called whenever one changes).
  private applySettings(s: GameSettings): void {
    this.settings = s;
    this.audio.setVolume('music', s.volumes.music);
    this.audio.setVolume('effects', s.volumes.effects);
    this.audio.setVolume('crowd', s.volumes.crowd);
    this.input.setLayouts(s.keys);
    for (const car of this.cars) car.turnSensitivity = s.sensitivity;
    for (const rig of this.rigs) rig.shakeEnabled = s.shake;
    this.applyQuality(s.quality);
    writeSettings(s);
  }

  // Low: no shadows, no glow, fewer fans. Medium and High: everything on.
  private applyQuality(q: Quality): void {
    const preset = QUALITY[q];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.maxPixelRatio));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.postfx.setSize(window.innerWidth, window.innerHeight);
    this.postfx.enabled = preset.effects;
    if (this.renderer.shadowMap.enabled !== preset.shadows) {
      this.renderer.shadowMap.enabled = preset.shadows;
      // Every material has to be rebuilt to start (or stop) using shadows.
      this.scene.traverse((o) => {
        const m = (o as THREE.Mesh).material;
        if (m) (Array.isArray(m) ? m : [m]).forEach((x) => (x.needsUpdate = true));
      });
    }
    this.stadium.crowd.setCount(Math.round(this.stadium.crowd.total * preset.crowd));
  }

  // If the game keeps running slowly during a match, switch to Low quality.
  private watchFrameRate(dt: number): void {
    if (!this.autoQuality || this.state !== 'playing' || this.settings.quality === 'low' || dt <= 0) return;
    this.smoothFps += (1 / dt - this.smoothFps) * 0.1;
    this.slowSeconds = this.smoothFps < AUTO_QUALITY.minFps ? this.slowSeconds + dt : 0;
    if (this.slowSeconds >= AUTO_QUALITY.seconds) {
      this.slowSeconds = 0;
      this.settings.quality = 'low';
      this.applySettings(this.settings);
      this.hud.toast('Graphics set to Low so the game runs smoothly');
    }
  }

  private applyStadium(id: string): void {
    this.theme = STADIUMS.find((s) => s.id === id) ?? STADIUMS[0];
    this.stadium.apply(this.theme, this.renderer);
    for (const car of this.cars) car.gripMultiplier = this.theme.grip;
  }

  // A picture of each stadium for the stadium select cards.
  private makeStadiumPreviews(): void {
    const w = 480, h = 270;
    const target = new THREE.WebGLRenderTarget(w, h);
    const pixels = new Uint8Array(w * h * 4);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 600);
    camera.position.set(-48, 26, 52);
    camera.lookAt(5, 0, 0);
    const images: Record<string, string> = {};
    const exposure = this.renderer.toneMappingExposure;
    for (const s of STADIUMS) {
      this.stadium.apply(s, this.renderer);
      this.renderer.shadowMap.needsUpdate = true;
      this.renderer.setRenderTarget(target);
      this.renderer.render(this.scene, camera);
      this.renderer.readRenderTargetPixels(target, 0, 0, w, h, pixels);
      // The picture comes out upside down, so flip it while copying.
      const img = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) img.data.set(pixels.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
      ctx.putImageData(img, 0, 0);
      images[s.id] = canvas.toDataURL('image/jpeg', 0.85);
    }
    this.renderer.setRenderTarget(null);
    this.renderer.toneMappingExposure = exposure;
    target.dispose();
    this.stadiumSelect.setPreviews(images);
  }

  // ---------- Match flow ----------

  // A fresh match: 0-0, full clock, new stats. Coming from the menus starts
  // with a fly-over of the stadium; rematches go straight to kickoff.
  startMatch(withIntro: boolean): void {
    const length = MATCH_LENGTHS.find((m) => m.id === this.save.matchLength) ?? MATCH_LENGTHS[1];
    this.match = new Match({ lengthSeconds: length.seconds, goalsToWin: length.goalsToWin });
    for (const car of this.cars) car.boostUsed = 0;
    this.hud.setScore(this.match.score);
    this.hud.setVisible(true);
    this.hud.setReplay(false);
    this.hideAllScreens();
    this.particles.clear();
    this.audio.startMatchSounds(this.theme.ambient, this.cars.length);
    this.firstKickoff = true;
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
    this.ball.setKickoffHeavy(true);
    this.ball.render(1);
    this.cars[0].placeAt(-KICKOFF.carDistance, 0, 0);       // Player 1 faces +X
    this.cars[1].placeAt(KICKOFF.carDistance, 0, Math.PI);  // Player 2 faces -X
    this.bot?.reset();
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
    this.recorder.clear();
    this.timeScale = 1;
    this.hud.setReplay(false);
    this.state = 'countdown';
    this.stateTimeLeft = MATCH.countdownSeconds;
    this.lastBanner = '';
  }

  private onGoal(team: number, side: number): void {
    this.matchEndsAfterGoal = this.match.goal(team);
    this.scoringSide = side;
    const color = this.playerColors[team];
    this.hud.setScore(this.match.score);
    this.hud.showBanner('GOAL!', color, CELEBRATION.slowMotionSeconds + 1.5);
    this.hud.goalFlash(team, this.settings.flash);
    for (const rig of this.rigs) rig.addShake(0.8);

    // Slow motion (unless turned off in Settings), an explosion in the goal,
    // and the crowd goes wild.
    if (this.settings.slowMotion) {
      this.slowMotionLeft = CELEBRATION.slowMotionSeconds;
      this.timeScale = CELEBRATION.slowMotionSpeed;
    }
    const explosion = this.loadouts[team].explosion;
    goalExplosion(this.particles, explosion, new THREE.Vector3(side * (FIELD.length / 2 + 2), GOAL.height / 2, 0), color);
    this.stadium.celebrate(color);
    this.audio.play('horn');
    this.audio.play('cheer');

    this.state = 'goal';
    this.stateTimeLeft = MATCH.goalCelebrationSeconds;
  }

  // After the celebration, show the last few seconds again.
  private startReplay(): void {
    this.replayLength = this.recorder.makeClip(CELEBRATION.replaySeconds);
    if (this.replayLength < 0.5) {
      this.afterReplay();
      return;
    }
    this.replayTime = 0;
    this.timeScale = 1;
    this.particles.clear();
    this.hud.setReplay(true);
    this.hud.hideBanner();
    this.state = 'replay';
  }

  private afterReplay(): void {
    this.hud.setReplay(false);
    if (this.matchEndsAfterGoal) this.endMatch();
    else this.kickoff();
  }

  private endMatch(): void {
    this.cars.forEach((car, i) => (this.match.stats[i].boostUsed = car.boostUsed));
    this.hud.hideBanner();
    this.timeScale = 1;
    this.audio.play('whistle');
    this.audio.stopMatchSounds();
    this.state = 'results';
    this.results.show(this.match.score, this.match.stats, this.match.winner(), this.playerNames, this.playerColors);
  }

  togglePause(): void {
    if (this.state === 'paused') {
      this.state = this.pausedFrom;
      this.pause.hide();
      this.audio.setPaused(false);
    } else if (this.state === 'countdown' || this.state === 'playing' || this.state === 'goal' || this.state === 'replay') {
      this.pausedFrom = this.state;
      this.state = 'paused';
      this.pause.show(this.input.layouts, this.input.singlePlayer);
      this.audio.setPaused(true);
    }
  }

  // ---------- Every physics step (60 times per second) ----------

  fixedUpdate(): void {
    this.input.pollGamepads();
    // Menus only need input; the world stands still behind them.
    switch (this.state) {
      case 'settings': this.settingsScreen.handle(this.input.menuActions()); return;
      case 'title': this.title.handle(this.input.menuActions()); return;
      case 'mode': this.modeSelect.handle(this.input.menuActions()); return;
      case 'garage': this.garage.handle(this.input); return;
      case 'stadium': this.stadiumSelect.handle(this.input.menuActions()); return;
      case 'results': this.results.handle(this.input.menuActions()); return;
      case 'paused': {
        const actions = this.input.menuActions();
        if (actions.has('back')) this.togglePause();
        else this.pause.handle(actions);
        return;
      }
    }

    if (this.input.pausePressed() && this.state !== 'intro') {
      this.togglePause();
      return;
    }
    const skip = this.input.skipPressed();
    if (this.state === 'intro') {
      // The fly-over ends on its own, or players can skip it.
      this.introTime += STEP;
      if (skip || this.introTime >= CAMERA.introSeconds) this.state = 'countdown';
    }
    if (this.state === 'replay') {
      // The replay plays in render(); players can skip it.
      if (skip) this.afterReplay();
      return;
    }

    this.updateTimers();

    // Cars are locked in place during the intro and countdown.
    const carsCanDrive = this.state === 'playing' || this.state === 'goal';
    this.cars.forEach((car, i) => {
      // In 1-player mode, the bot drives the second car.
      const controls = this.bot && i === 1 && carsCanDrive ? this.bot.think(STEP, car, this.ball, this.cars[0]) : this.input.getControls(i);
      if (controls.ballCam && this.state !== 'intro') this.rigs[i].ballCam = !this.rigs[i].ballCam;
      this.lastThrottle[i] = carsCanDrive ? controls.throttle : 0;
      if (carsCanDrive) car.update(controls, STEP);
      this.carSounds(car, i);
    });
    this.boostPads.update(this.cars, STEP);

    this.physics.step();
    this.physics.forEachNewContact((h1, h2) => this.onContact(h1, h2));
    this.ball.afterStep(STEP);
    for (const car of this.cars) car.afterStep();

    if (this.state === 'playing') {
      this.recorder.record({ ball: this.ball, cars: this.cars });
      this.checkGoalAndClock();
    }
  }

  // Jumps, landings and boost: sounds, shakes and dust.
  private carSounds(car: Car, i: number): void {
    const pan = i === 0 ? -0.5 : 0.5;
    if (car.jumped) this.audio.play('jump', 0.6, 1, pan);
    car.jumped = false;
    if (car.landedImpact > 6) {
      // A hard landing gives a little bump, a thud and a puff of dust.
      this.rigs[i].addShake(Math.min(car.landedImpact / 40, 0.4));
      this.audio.play('land', Math.min(car.landedImpact / 25, 1), 1, pan);
      landingPuff(this.particles, car.mesh.position, this.dustColor(), car.landedImpact);
    }
    car.landedImpact = 0;
    if (car.isBoosting && !this.wasBoosting[i]) this.audio.play('boost', 0.7, 1, pan);
    this.wasBoosting[i] = car.isBoosting;
  }

  private dustColor(): string {
    const p = this.theme.field.pattern;
    return p === 'snow' ? '#ffffff' : p === 'grid' ? '#b48cff' : '#cfc6a6';
  }

  private updateTimers(): void {
    if (this.state === 'countdown') {
      this.stateTimeLeft -= STEP;
      if (this.stateTimeLeft > 0) {
        const text = String(Math.ceil(this.stateTimeLeft));
        if (text !== this.lastBanner) {
          this.hud.showBanner(text);
          this.audio.play('beep');
          this.lastBanner = text;
        }
      } else {
        this.state = 'playing';
        this.hud.showBanner('GO!', '#ffd23f', 0.8);
        this.audio.play('go');
        if (this.firstKickoff) this.audio.play('whistle', 0.7);
        this.firstKickoff = false;
      }
    } else if (this.state === 'goal') {
      this.stateTimeLeft -= STEP;
      if (this.stateTimeLeft <= 0) this.startReplay();
    }
  }

  private checkGoalAndClock(): void {
    const b = this.ball.body.translation();
    this.match.ballMoved(b, this.ball.body.linvel());

    // The goal at +X is attacked by Player 1, the goal at -X by Player 2.
    const goalEnd = goalContaining(b);
    if (goalEnd !== 0) {
      this.onGoal(goalEnd === 1 ? 0 : 1, goalEnd);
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
      if (crash > 4) this.audio.play('bump', Math.min(crash / 40, 1));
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
    const heavyKickoff = this.ball.isKickoffHeavy;
    const dir = new THREE.Vector3(b.x - c.x, 0, b.z - c.z).normalize();
    dir.y = heavyKickoff ? BALL_HITS.lift * 0.4 : BALL_HITS.lift;
    dir.normalize();
    const baseStrength = car.speed * BALL_HITS.speedBonus + (car.isBoosting ? BALL_HITS.boostBonus : 0);
    const strength = heavyKickoff ? baseStrength * KICKOFF.firstTouchPower : baseStrength;
    this.ball.body.applyImpulse(dir.multiplyScalar(strength * BALL.mass), true);
    if (heavyKickoff) {
      // Heavy first touch: also absorb some of the car's forward charge so it feels weighty.
      const cv = car.body.linvel();
      car.body.setLinvel({ x: cv.x * 0.6, y: cv.y, z: cv.z * 0.6 }, true);
      this.ball.markKickoffTouch();
    }
    if (car.speed > 20) this.rigs[team].addShake(Math.min((car.speed - 20) / 50, 0.5));
    // Harder hits sound louder and a little deeper (first kickoff touch sounds extra heavy).
    const pitch = heavyKickoff ? 0.65 : 1.15 - Math.min(car.speed / 120, 0.3);
    this.audio.play('kick', Math.min(0.3 + car.speed / 40, 1), pitch, team === 0 ? -0.4 : 0.4);

    if (this.state === 'playing') this.match.ballTouched(team, b, this.ball.body.linvel());
  }

  // ---------- Every screen refresh ----------

  // alpha = how far between physics steps we are; dt = real seconds since last frame.
  render(alpha: number, dt: number): void {
    if (this.state === 'garage') {
      this.garage.render(this.renderer, dt);
      return;
    }

    // Slow motion lasts a fixed number of real seconds.
    if (this.slowMotionLeft > 0) {
      this.slowMotionLeft -= dt;
      if (this.slowMotionLeft <= 0) this.timeScale = 1;
    }
    const paused = this.frozen;
    const gameDt = paused ? 0 : dt * this.timeScale;
    this.watchFrameRate(dt);

    if (this.state === 'replay') {
      this.replayTime += dt;
      this.recorder.apply(this.replayTime, { ball: this.ball, cars: this.cars });
      this.ball.updateBlob();
      if (this.replayTime >= this.replayLength) this.afterReplay();
    } else {
      this.ball.render(alpha);
      for (const car of this.cars) car.render(alpha, gameDt);
    }
    this.boostPads.render(gameDt);

    if (!paused) {
      for (const car of this.cars) car.emitTrail(this.particles, gameDt);
      this.spawnEffects(gameDt);
      this.stadium.update(gameDt, this.particles, this.audio.beatPhase());
      this.particles.update(gameDt, window.innerHeight);
    }
    this.cars.forEach((car, i) => this.audio.setEngine(i, paused ? 0 : car.speed, this.lastThrottle[i]));
    this.updateHud(dt);

    this.renderer.shadowMap.needsUpdate = true; // draw shadows once this frame
    this.postfx.render(this.views(dt), dt);
  }

  // Tire smoke and the ball's speed streak.
  private spawnEffects(dt: number): void {
    if (dt <= 0 || this.state === 'replay') return;
    for (const car of this.cars) {
      if (car.drifting && Math.random() < dt * 30) {
        for (const p of car.rearWheelPositions()) tireSmoke(this.particles, p, this.theme.field.pattern === 'snow' ? '#ffffff' : '#d8d8d8');
      }
    }
    const v = this.ball.body.linvel();
    const speed = Math.hypot(v.x, v.y, v.z);
    if (speed > 25) ballTrail(this.particles, this.ball.mesh.position, speed);
  }

  // Which cameras to draw, and where on the screen.
  private views(dt: number): View[] {
    const w = window.innerWidth, h = window.innerHeight;
    const full = (camera: THREE.PerspectiveCamera): View[] => {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      return [{ camera, x: 0, y: 0, width: w, height: h }];
    };

    const menu = this.state === 'title' || this.state === 'mode' || this.state === 'stadium';
    if (menu || (this.state === 'settings' && this.settingsFrom === 'title')) {
      // Behind the menus, the camera slowly circles the stadium.
      this.menuTime += dt;
      this.placeWideCamera(this.menuTime * 0.08, 80, 30);
      return full(this.wideCamera);
    }
    if (this.state === 'intro') {
      // A sweep around the stadium, swooping down toward the field.
      const t = Math.min(this.introTime / CAMERA.introSeconds, 1);
      const ease = t * t * (3 - 2 * t);
      this.placeWideCamera(Math.PI * 0.85 - ease * Math.PI * 1.1, 85 - ease * 25, 45 - ease * 27);
      return full(this.wideCamera);
    }
    if (this.state === 'replay' || (this.frozen && this.pausedFrom === 'replay')) {
      // A slow cinematic orbit around the goal that was scored in.
      const t = this.replayLength ? this.replayTime / this.replayLength : 0;
      const goal = new THREE.Vector3(this.scoringSide * (FIELD.length / 2), 3, 0);
      const base = this.scoringSide > 0 ? Math.PI : 0;
      const a = base - 0.8 + t * 1.6;
      // Low and wide, like a TV camera, so the stands and sky are in the shot.
      this.wideCamera.position.set(goal.x + Math.cos(a) * 30, 7, goal.z + Math.sin(a) * 30);
      // Follow the ball, leaning a little toward the goal mouth.
      const look = this.ball.mesh.position.clone().lerp(goal, 0.3);
      look.y = Math.max(look.y, 2.5);
      this.wideCamera.lookAt(look);
      return full(this.wideCamera);
    }

    // One player: their camera fills the screen.
    const paused = this.frozen;
    if (this.bot) {
      const rig = this.rigs[0], car = this.cars[0];
      if (!paused) rig.update(dt, car.mesh.position, car.mesh.quaternion, this.ball.mesh.position, car.isBoosting);
      rig.setAspect(w / h);
      return [{ camera: rig.camera, x: 0, y: 0, width: w, height: h }];
    }

    // Split screen: one view per player.
    const half = Math.floor(w / 2);
    return this.rigs.map((rig, i) => {
      const car = this.cars[i];
      if (!paused) rig.update(dt, car.mesh.position, car.mesh.quaternion, this.ball.mesh.position, car.isBoosting);
      const width = i === 0 ? half : w - half;
      rig.setAspect(width / h);
      return { camera: rig.camera, x: i * half, y: 0, width, height: h };
    });
  }

  // True while the match is paused (including the Settings screen opened from pause).
  private get frozen(): boolean {
    return this.state === 'paused' || (this.state === 'settings' && this.settingsFrom === 'paused');
  }

  private placeWideCamera(angle: number, radius: number, height: number): void {
    this.wideCamera.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
    this.wideCamera.lookAt(0, 0, 0);
  }

  private updateHud(dt: number): void {
    this.cars.forEach((car, i) => this.hud.setBoost(i, car.boost));
    this.rigs.forEach((rig, i) => this.hud.setBallCam(i, rig.ballCam));
    this.hud.setSplit(this.state !== 'intro');
    const m = this.match;
    if (!m.timed) this.hud.setClock(`First to ${m.rules.goalsToWin}`, false);
    else if (m.overtime) this.hud.setClock(`+${formatTime(m.overtimeSeconds)}`, true);
    else this.hud.setClock(formatTime(m.timeLeft), false);
    if (!this.frozen) this.hud.update(dt);
  }

  private onResize(): void {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.postfx.setSize(window.innerWidth, window.innerHeight);
  }

  // ---------- Testing helpers (used by automated checks, not by players) ----------

  debugSetMode(mode: PlayMode): void {
    this.save.mode = mode;
    this.setPlayMode(mode);
  }

  debugPlaceBall(x: number, y: number, z: number, vx = 0, vy = 0, vz = 0): void {
    this.ball.reset(new THREE.Vector3(x, y, z), new THREE.Vector3(vx, vy, vz));
  }

  // Skip the menus and start a match with the saved choices.
  debugQuickStart(stadium = this.save.stadium): void {
    this.setupPlayers(this.save.loadouts);
    this.applyStadium(stadium);
    this.startMatch(true);
  }
}
