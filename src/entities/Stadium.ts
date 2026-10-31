import * as THREE from 'three';
import { FIELD, GOAL } from '../config/game';
import { StadiumConfig } from '../config/stadiums';
import { Arena } from './Arena';
import { Crowd, Seat } from '../fx/Crowd';
import { Particles } from '../fx/Particles';
import { fireworkBurst } from '../fx/Effects';

// Everything around the field that changes from stadium to stadium:
// sky, lights, stands and crowd, scenery, and each stadium's special touch.

const L = FIELD.length / 2;
const W = FIELD.width / 2;
const STEP_DEPTH = 1.6;  // each row of the stands
const STEP_HEIGHT = 1.2;
const ROWS = 5;

export class Stadium {
  readonly group = new THREE.Group();
  readonly crowd: Crowd;
  theme!: StadiumConfig;

  private sun = new THREE.DirectionalLight('#ffffff', 2);
  private hemi = new THREE.HemisphereLight('#ffffff', '#444444', 1);
  private skyUniforms = { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() } };
  private stars: THREE.Points;
  private standMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  private props: Record<string, THREE.Group> = {};
  private towers = new THREE.Group();
  private birds = new THREE.Group();
  private time = 0;
  private fireworksLeft = 0;     // fireworks still to launch after a goal
  private fireworkTimer = 0;
  private fireworkColor = '#ffffff';
  private textures = new Map<string, { map: THREE.Texture; glow: THREE.Texture | null }>();

  constructor(private scene: THREE.Scene, private arena: Arena) {
    // ---- Lights ----
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const s = this.sun.shadow.camera;
    s.left = -L - 12; s.right = L + 12; s.top = W + 12; s.bottom = -W - 12; s.near = 1; s.far = 200;
    this.group.add(this.sun, this.sun.target, this.hemi);

    // ---- Sky: a giant ball around everything, colored top to bottom ----
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(450, 32, 16),
      new THREE.ShaderMaterial({
        uniforms: this.skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        vertexShader: `varying float vHeight;
          void main() { vHeight = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform vec3 top; uniform vec3 bottom; varying float vHeight;
          void main() { gl_FragColor = vec4(mix(bottom, top, clamp(vHeight * 1.6, 0.0, 1.0)), 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    sky.renderOrder = -1;
    this.group.add(sky);
    this.stars = makeStars();
    this.group.add(this.stars);

    // ---- Stands and crowd ----
    const seats = this.buildStands();
    this.crowd = new Crowd(seats);
    this.group.add(this.crowd.mesh);

    // ---- Scenery (only one set is shown at a time) ----
    this.props.trees = makeTrees();
    this.props.pines = makePines();
    this.props.skyscrapers = makeSkyscrapers();
    for (const g of Object.values(this.props)) this.group.add(g);
    this.buildTowers();
    this.buildBirds();

    scene.add(this.group);
  }

  // ---------- Switching stadiums ----------

  apply(theme: StadiumConfig, renderer: THREE.WebGLRenderer): void {
    this.theme = theme;
    this.skyUniforms.top.value.set(theme.sky.top);
    this.skyUniforms.bottom.value.set(theme.sky.bottom);
    this.stars.visible = theme.sky.stars;
    this.scene.fog = new THREE.Fog(theme.fog.color, theme.fog.near, theme.fog.far);
    this.scene.background = new THREE.Color(theme.sky.bottom);

    this.sun.color.set(theme.sun.color);
    this.sun.intensity = theme.sun.intensity;
    this.sun.position.set(...theme.sun.position);
    this.hemi.color.set(theme.skyLight.sky);
    this.hemi.groundColor.set(theme.skyLight.ground);
    this.hemi.intensity = theme.skyLight.intensity;
    renderer.toneMappingExposure = theme.exposure;

    const tex = this.fieldTextures(theme);
    this.arena.applyTheme({
      fieldColor: theme.field.color, fieldTexture: tex.map, glowTexture: tex.glow, glowColor: theme.field.stripeColor,
      outsideColor: theme.outsideColor, lineColor: theme.lineColor, lineGlow: theme.lineGlow, wallBandColor: theme.wallBandColor,
    });
    this.standMat.color.set(theme.standColor);

    for (const [name, g] of Object.entries(this.props)) g.visible = name === theme.props;
    this.towers.visible = theme.lightTowers;
    this.birds.visible = theme.special === 'birds';
    this.fireworksLeft = 0;
  }

  // ---------- Events ----------

  // A goal was scored: Night Lights sets off fireworks in the scorer's color.
  celebrate(color: string): void {
    this.crowd.cheer();
    if (this.theme.special === 'fireworks') {
      this.fireworksLeft = 8;
      this.fireworkColor = color;
    }
  }

  // ---------- Every frame ----------

  // beat = 0 right on a music beat, rising to 1 just before the next one.
  update(dt: number, particles: Particles, beat: number): void {
    this.time += dt;
    this.crowd.update(dt);
    const special = this.theme.special;

    if (special === 'snow') {
      // Keep snowflakes drifting down over the whole stadium.
      const flakes = Math.floor(dt * 140 + Math.random());
      const white = new THREE.Color('#ffffff');
      for (let i = 0; i < flakes; i++) {
        particles.soft.spawn({
          x: (Math.random() - 0.5) * 150, y: 32, z: (Math.random() - 0.5) * 100,
          vx: 1.2, vy: -3.5 - Math.random() * 1.5, vz: (Math.random() - 0.5),
          life: 9, size: 0.35, endSize: 0.3, color: white, endColor: white,
        });
      }
    }

    if (special === 'neonPulse') {
      // The glowing lines flash on every beat and fade until the next one.
      this.arena.setLinePulse(Math.pow(1 - beat, 3));
    }

    if (special === 'birds') {
      this.birds.children.forEach((bird, i) => {
        const r = 70 + i * 8, speed = 0.08 + i * 0.015, a = this.time * speed + i * 1.3;
        bird.position.set(Math.cos(a) * r, 42 + Math.sin(this.time * 0.5 + i) * 4, Math.sin(a) * r * 0.7);
        bird.rotation.y = -a; // face along the circle
        const flap = Math.sin(this.time * 9 + i) * 0.6;
        bird.children[0].rotation.x = flap;
        bird.children[1].rotation.x = -flap;
      });
    }

    if (this.fireworksLeft > 0) {
      this.fireworkTimer -= dt;
      if (this.fireworkTimer <= 0) {
        this.fireworkTimer = 0.35;
        this.fireworksLeft--;
        const at = new THREE.Vector3((Math.random() - 0.5) * 120, 38 + Math.random() * 14, (Math.random() - 0.5) * 80);
        fireworkBurst(particles, at, Math.random() < 0.6 ? this.fireworkColor : '#ffffff');
      }
    }
  }

  // ---------- Building ----------

  // Stepped stands along the sides and behind the goals. Returns where each fan stands.
  private buildStands(): Seat[] {
    const seats: Seat[] = [];
    const wallGap = 3;

    // Long sides (along X), facing the field.
    for (const side of [-1, 1]) {
      for (let row = 0; row < ROWS; row++) {
        const z = side * (W + wallGap + row * STEP_DEPTH + STEP_DEPTH / 2);
        const h = (row + 1) * STEP_HEIGHT;
        this.addBlock(0, h / 2, z, 2 * (L - FIELD.cornerRadius) + 4, h, STEP_DEPTH);
        for (let x = -L + FIELD.cornerRadius; x <= L - FIELD.cornerRadius; x += 0.85) {
          seats.push({ x: x + (Math.random() - 0.5) * 0.2, y: h, z, faceYaw: side > 0 ? Math.PI / 2 : -Math.PI / 2, team: x < 0 ? 0 : 1 });
        }
      }
    }
    // Behind each goal: Player 1's fans behind their own goal (-X), Player 2's behind theirs.
    for (const side of [-1, 1]) {
      for (let row = 0; row < ROWS; row++) {
        const x = side * (L + GOAL.depth + wallGap + row * STEP_DEPTH + STEP_DEPTH / 2);
        const h = (row + 1) * STEP_HEIGHT + 1.5;
        this.addBlock(x, h / 2, 0, STEP_DEPTH, h, 2 * (W - FIELD.cornerRadius) + 4);
        for (let z = -W + FIELD.cornerRadius; z <= W - FIELD.cornerRadius; z += 0.85) {
          seats.push({ x, y: h, z: z + (Math.random() - 0.5) * 0.2, faceYaw: side > 0 ? Math.PI : 0, team: side < 0 ? 0 : 1 });
        }
      }
    }
    return seats;
  }

  private addBlock(x: number, y: number, z: number, sx: number, sy: number, sz: number): void {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), this.standMat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    this.group.add(m);
  }

  // Night Lights: four floodlight towers in the corners with glowing lamps.
  private buildTowers(): void {
    const pole = new THREE.MeshStandardMaterial({ color: '#5a6170', metalness: 0.6, roughness: 0.4 });
    const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fffbe8').multiplyScalar(6) });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const x = sx * (L + 18), z = sz * (W + 16);
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 40, 10), pole);
        p.position.set(x, 20, z);
        this.towers.add(p);
        const panel = new THREE.Mesh(new THREE.BoxGeometry(6, 3.5, 0.6), lamp);
        panel.position.set(x, 41, z);
        panel.lookAt(0, 0, 0);
        this.towers.add(panel);
      }
    }
    this.group.add(this.towers);
  }

  // Sunny Park: a few birds circling high above.
  private buildBirds(): void {
    const mat = new THREE.MeshBasicMaterial({ color: '#2b2f38', side: THREE.DoubleSide });
    const wing = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.5, 0, 1.6), new THREE.Vector3(0.6, 0, 0),
    ]);
    const wing2 = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.6, 0, 0), new THREE.Vector3(-0.5, 0, -1.6),
    ]);
    for (let i = 0; i < 6; i++) {
      const bird = new THREE.Group();
      bird.add(new THREE.Mesh(wing, mat), new THREE.Mesh(wing2, mat));
      this.birds.add(bird);
    }
    this.group.add(this.birds);
  }

  // Field patterns are drawn once per stadium on a small canvas and repeated.
  private fieldTextures(theme: StadiumConfig): { map: THREE.Texture; glow: THREE.Texture | null } {
    const cached = this.textures.get(theme.id);
    if (cached) return cached;
    const f = theme.field;
    const map = canvasTexture((ctx, size) => {
      ctx.fillStyle = f.color;
      ctx.fillRect(0, 0, size, size);
      if (f.pattern === 'grass') {
        // Mowed stripes: two shades of green, side by side.
        ctx.fillStyle = f.stripeColor;
        ctx.fillRect(size / 2, 0, size / 2, size);
        speckle(ctx, size, 'rgba(0,0,0,0.05)', 1500);
        speckle(ctx, size, 'rgba(255,255,255,0.04)', 1500);
      } else if (f.pattern === 'snow') {
        speckle(ctx, size, 'rgba(150,180,220,0.18)', 900);
        speckle(ctx, size, 'rgba(255,255,255,0.9)', 400);
      } else {
        speckle(ctx, size, 'rgba(255,255,255,0.03)', 600);
      }
    });
    let glow: THREE.Texture | null = null;
    if (f.pattern === 'grid') {
      // Glowing grid lines: white on black, tinted by the stadium's glow color.
      glow = canvasTexture((ctx, size) => {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, size, size);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 4;
        for (let i = 0; i <= 2; i++) {
          const p = (i * size) / 2;
          ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
        }
      });
    }
    const result = { map, glow };
    this.textures.set(theme.id, result);
    return result;
  }
}

// ---------- Helpers that build scenery ----------

// One canvas tile = 10 x 10 units of field.
function canvasTexture(draw: (ctx: CanvasRenderingContext2D, size: number) => void): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(0.1, 0.1);
  t.anisotropy = 8;
  return t;
}

function speckle(ctx: CanvasRenderingContext2D, size: number, color: string, count: number): void {
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
}

function makeStars(): THREE.Points {
  const n = 800, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, h = 0.15 + Math.random() * 0.85;
    const r = Math.sqrt(1 - h * h) * 430;
    pos.set([Math.cos(a) * r, h * 430, Math.sin(a) * r], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, fog: false }));
}

// Places `count` things in a ring between two distances from the center,
// staying clear of the stands.
function ringSpots(count: number, minR: number, maxR: number): { x: number; z: number; s: number }[] {
  const spots = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.1;
    const r = minR + Math.random() * (maxR - minR);
    spots.push({ x: Math.cos(a) * r, z: Math.sin(a) * r * 0.75, s: 0.8 + Math.random() * 0.6 });
  }
  return spots;
}

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, spots: { x: number; z: number; s: number }[], scaleY = 1): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
  const m = new THREE.Matrix4();
  spots.forEach((p, i) => {
    m.compose(new THREE.Vector3(p.x, 0, p.z), new THREE.Quaternion(), new THREE.Vector3(p.s, p.s * scaleY, p.s));
    mesh.setMatrixAt(i, m);
  });
  return mesh;
}

function makeTrees(): THREE.Group {
  const g = new THREE.Group();
  const spots = ringSpots(70, 95, 140);
  g.add(instanced(new THREE.CylinderGeometry(0.5, 0.7, 4, 6).translate(0, 2, 0), new THREE.MeshStandardMaterial({ color: '#6b4a2b' }), spots));
  g.add(instanced(new THREE.IcosahedronGeometry(3.2, 0).translate(0, 6, 0), new THREE.MeshStandardMaterial({ color: '#3f9b46', flatShading: true }), spots));
  return g;
}

function makePines(): THREE.Group {
  const g = new THREE.Group();
  const spots = ringSpots(90, 90, 140);
  const green = new THREE.MeshStandardMaterial({ color: '#2f5d47', flatShading: true });
  const snow = new THREE.MeshStandardMaterial({ color: '#f4f8fb', flatShading: true });
  g.add(instanced(new THREE.ConeGeometry(3.2, 5, 7).translate(0, 3.5, 0), green, spots));
  g.add(instanced(new THREE.ConeGeometry(2.4, 4, 7).translate(0, 6.5, 0), green, spots));
  g.add(instanced(new THREE.ConeGeometry(1.3, 2.4, 7).translate(0, 9.2, 0), snow, spots));
  return g;
}

function makeSkyscrapers(): THREE.Group {
  const g = new THREE.Group();
  // Windows: a dark tower texture with random glowing windows.
  const windows = canvasTexture((ctx, size) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, size, size);
    const colors = ['#22f3ff', '#ff3df2', '#ffd23f', '#9b5cff'];
    for (let y = 8; y < size; y += 16) {
      for (let x = 8; x < size; x += 16) {
        if (Math.random() < 0.45) {
          ctx.fillStyle = colors[Math.floor(Math.random() * colors.length)];
          ctx.fillRect(x, y, 8, 8);
        }
      }
    }
  });
  windows.repeat.set(1, 3);
  const spots = ringSpots(46, 120, 170);
  spots.forEach((p) => {
    const h = 30 + Math.random() * 60, w = 8 + Math.random() * 6;
    const tex = windows.clone();
    tex.needsUpdate = true;
    tex.repeat.set(w / 16, h / 16);
    const mat = new THREE.MeshStandardMaterial({ color: '#120a24', emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 1.6, roughness: 0.6 });
    const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), mat);
    tower.position.set(p.x, h / 2, p.z);
    g.add(tower);
  });
  return g;
}
