import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ARENA_LOOK, BALL, FIELD } from '../config/game';
import { Physics } from './Physics';
import { Input } from './Input';
import { Arena } from '../entities/Arena';
import { Ball } from '../entities/Ball';

// The different situations the game can be in.
// Milestone 1 only uses 'playing'; menus and matches arrive in later milestones.
export type GameState = 'title' | 'garage' | 'countdown' | 'playing' | 'goal' | 'paused' | 'results';

// The Game owns the 3D scene, the physics world and everything in them.
export class Game {
  state: GameState = 'playing';

  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private arena: Arena;
  private ball: Ball;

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

    this.ball = new Ball(physics);
    this.scene.add(this.ball.mesh);
    this.dropBall();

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

  // Drop the ball from above the center with a random sideways push,
  // so you can watch it bounce off the walls.
  dropBall(): void {
    const angle = Math.random() * Math.PI * 2;
    const push = 25;
    this.ball.reset(
      new THREE.Vector3(0, BALL.dropHeight, 0),
      new THREE.Vector3(Math.cos(angle) * push, 0, Math.sin(angle) * push),
    );
  }

  // Runs exactly 60 times per second (see main.ts).
  fixedUpdate(): void {
    if (this.input.wasPressed('KeyR')) this.dropBall();
    this.physics.step();
    this.ball.afterStep();
  }

  // Runs once per screen refresh.
  render(alpha: number): void {
    this.ball.render(alpha);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  private onResize(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }
}
