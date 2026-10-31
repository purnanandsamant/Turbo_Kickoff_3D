import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ARENA_LOOK, BALL, BALL_HITS, FIELD, KICKOFF, PHYSICS } from '../config/game';
import { CARS, DEFAULT_PAINT, PAINT_COLORS } from '../config/cars';
import { Physics } from './Physics';
import { Input } from './Input';
import { Arena } from '../entities/Arena';
import { Ball } from '../entities/Ball';
import { Car } from '../entities/Car';
import { BoostPads } from '../entities/BoostPads';
import { Hud } from '../ui/screens/Hud';

// The different situations the game can be in.
// For now the game is always 'playing'; menus and matches arrive in later milestones.
export type GameState = 'title' | 'garage' | 'countdown' | 'playing' | 'goal' | 'paused' | 'results';

const STEP = 1 / PHYSICS.stepsPerSecond;

// The Game owns the 3D scene, the physics world and everything in them.
export class Game {
  state: GameState = 'playing';

  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private arena: Arena;
  private ball: Ball;
  private cars: Car[] = [];
  private boostPads: BoostPads;
  private hud: Hud;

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
    const colors = [paintHex(DEFAULT_PAINT.player1), paintHex(DEFAULT_PAINT.player2)];
    for (const color of colors) {
      const car = new Car(physics, CARS.find((c) => c.id === 'taxi')!, color);
      this.cars.push(car);
      this.scene.add(car.mesh);
    }
    this.hud = new Hud(colors);

    this.kickoff();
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

  // Put the ball in the middle and each car on its own half, facing the ball.
  kickoff(): void {
    this.ball.reset(new THREE.Vector3(0, BALL.dropHeight, 0));
    this.cars[0].placeAt(-KICKOFF.carDistance, 0, 0);       // blue faces +X
    this.cars[1].placeAt(KICKOFF.carDistance, 0, Math.PI);  // orange faces -X
    this.boostPads.reset();
  }

  // Runs exactly 60 times per second (see main.ts).
  fixedUpdate(): void {
    if (this.input.wasPressed('KeyR')) this.kickoff();

    this.cars.forEach((car, i) => car.update(this.input.getControls(i), STEP));
    this.boostPads.update(this.cars, STEP);

    this.physics.step();
    this.physics.forEachNewContact((h1, h2) => this.onContact(h1, h2));

    this.ball.afterStep();
    for (const car of this.cars) car.afterStep();
  }

  // Something just touched something else. If it's a car hitting the ball,
  // give the ball an extra kick - faster cars (and boosting cars) hit harder.
  private onContact(h1: number, h2: number): void {
    const ballHandle = this.ball.collider.handle;
    if (h1 !== ballHandle && h2 !== ballHandle) return;
    const other = h1 === ballHandle ? h2 : h1;
    const car = this.cars.find((c) => c.collider.handle === other);
    if (!car) return;

    const b = this.ball.body.translation();
    const c = car.body.translation();
    const dir = new THREE.Vector3(b.x - c.x, 0, b.z - c.z).normalize();
    dir.y = BALL_HITS.lift;
    dir.normalize();
    const strength = car.speed * BALL_HITS.speedBonus + (car.isBoosting ? BALL_HITS.boostBonus : 0);
    this.ball.body.applyImpulse(dir.multiplyScalar(strength * BALL.mass), true);
  }

  // Runs once per screen refresh. dt = seconds since the last frame.
  render(alpha: number, dt: number): void {
    this.ball.render(alpha);
    for (const car of this.cars) car.render(alpha, dt);
    this.boostPads.render(dt);
    this.cars.forEach((car, i) => this.hud.setBoost(i, car.boost));
    this.showHeldKeys();

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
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
}

function paintHex(id: string): string {
  return PAINT_COLORS.find((p) => p.id === id)!.hex;
}
