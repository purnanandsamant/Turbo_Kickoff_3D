import * as THREE from 'three';
import { BOOST_TRAILS, CARS, GOAL_EXPLOSIONS, PAINT_COLORS } from '../../config/cars';
import { CAR } from '../../config/game';
import { Input } from '../../core/Input';
import { Loadout } from '../../core/SaveData';
import { CarModel, TeamSymbol, buildCarModel, disposeModel } from '../../entities/CarModel';
import { BoostTrail } from '../../fx/BoostTrail';
import { Particles } from '../../fx/Particles';

// The garage: each player gets half the screen with their car spinning on a
// turntable. Up/down picks a row, left/right changes it, Jump means ready.

type Row = 'car' | 'paint' | 'trail' | 'explosion';
const ROWS: { key: Row; label: string }[] = [
  { key: 'car', label: 'Car' },
  { key: 'paint', label: 'Paint' },
  { key: 'trail', label: 'Boost trail' },
  { key: 'explosion', label: 'Goal explosion' },
];
const SYMBOLS: TeamSymbol[] = ['circle', 'triangle'];
const HINTS = ['W / S choose · A / D change · Space = Ready', '↑ / ↓ choose · ← / → change · Enter = Ready'];
const TURNTABLE_X = [-25, 25]; // the two turntables sit far apart in one scene

interface Side {
  root: HTMLDivElement;
  row: number;
  ready: boolean;
  model: CarModel | null;
  holder: THREE.Group;        // spins on the turntable
  camera: THREE.PerspectiveCamera;
  trail: BoostTrail;
}

export class GarageScreen {
  private root = document.createElement('div');
  private scene = new THREE.Scene();
  private particles = new Particles();
  private sides: Side[] = [];
  private loadouts: Loadout[] = [];
  private time = 0;
  private botName: string | null = null; // e.g. "Bot (Hard)" when playing against the bot

  constructor(private onDone: (loadouts: Loadout[]) => void, private onBack: () => void) {
    this.root.className = 'garage';
    this.root.hidden = true;
    document.body.appendChild(this.root);
    this.buildScene();

    for (let i = 0; i < 2; i++) {
      const half = document.createElement('div');
      half.className = `garage-half ${i === 0 ? 'left' : 'right'}`;
      this.root.appendChild(half);

      const holder = new THREE.Group();
      holder.position.set(TURNTABLE_X[i], 0.3 + CAR.height / 2, 0);
      this.scene.add(holder);

      const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
      camera.position.set(TURNTABLE_X[i], 3.6, 10.5);
      camera.lookAt(TURNTABLE_X[i], 0.9, 0);

      this.sides.push({ root: half, row: 0, ready: false, model: null, holder, camera, trail: new BoostTrail() });
    }
  }

  private buildScene(): void {
    this.scene.background = new THREE.Color('#1c2333');
    this.scene.fog = new THREE.Fog('#1c2333', 25, 60);
    this.scene.add(new THREE.HemisphereLight('#cfe0ff', '#2a2f3a', 1.0));
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 60), new THREE.MeshStandardMaterial({ color: '#2b3344', roughness: 0.9 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    for (const x of TURNTABLE_X) {
      // Turntable with a glowing rim.
      const table = new THREE.Mesh(new THREE.CylinderGeometry(4, 4.2, 0.3, 48), new THREE.MeshStandardMaterial({ color: '#3d475c', metalness: 0.5, roughness: 0.4 }));
      table.position.set(x, 0.15, 0);
      table.receiveShadow = true;
      this.scene.add(table);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(4.1, 0.06, 8, 64), new THREE.MeshBasicMaterial({ color: '#ffcf33' }));
      rim.rotation.x = Math.PI / 2;
      rim.position.set(x, 0.31, 0);
      this.scene.add(rim);

      // A spotlight from above, like a car showroom.
      const spot = new THREE.SpotLight('#ffffff', 300, 30, Math.PI / 6, 0.5, 1.5);
      spot.position.set(x + 2, 12, 6);
      spot.target.position.set(x, 0, 0);
      spot.castShadow = true;
      spot.shadow.mapSize.set(1024, 1024);
      this.scene.add(spot, spot.target);
    }
    this.scene.add(this.particles.group);
  }

  // ---------- Opening and closing ----------

  // botName = null for two players; otherwise Player 2's side belongs to the bot.
  open(loadouts: Loadout[], botName: string | null = null): void {
    this.loadouts = loadouts.map((l) => ({ ...l }));
    this.botName = botName;
    if (botName) this.loadouts[1] = this.randomLoadout(this.loadouts[0].paint);
    this.sides.forEach((side, i) => {
      side.row = 0;
      side.ready = !!botName && i === 1; // the bot is always ready
      this.rebuildCar(i);
      this.renderPanel(i);
    });
    this.particles.clear();
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }

  // ---------- Input ----------

  handle(input: Input): void {
    if (input.menuActions().has('back')) {
      this.onBack();
      return;
    }
    this.sides.forEach((side, i) => {
      if (this.botName && i === 1) return; // the bot picks for itself
      const a = input.playerMenuActions(i);
      if (a.has('confirm')) {
        side.ready = !side.ready;
        this.renderPanel(i);
      }
      if (side.ready) return; // ready players can't change anything (press Jump again to un-ready)
      if (a.has('up')) side.row = (side.row + ROWS.length - 1) % ROWS.length;
      if (a.has('down')) side.row = (side.row + 1) % ROWS.length;
      if (a.has('left')) this.change(i, -1);
      if (a.has('right')) this.change(i, 1);
      if (a.size) this.renderPanel(i);
    });
    if (this.sides.every((s) => s.ready)) this.onDone(this.loadouts.map((l) => ({ ...l })));
  }

  // Step one option forward (+1) or back (-1) on the player's current row.
  private change(player: number, dir: number, row = ROWS[this.sides[player].row].key): void {
    const l = this.loadouts[player];
    if (row === 'car') l.car = cycle(CARS, l.car, dir);
    if (row === 'trail') l.trail = cycle(BOOST_TRAILS, l.trail, dir);
    if (row === 'explosion') l.explosion = cycle(GOAL_EXPLOSIONS, l.explosion, dir);
    if (row === 'paint') {
      // Skip the color the other player is using.
      const taken = this.loadouts[1 - player].paint;
      do l.paint = cycle(PAINT_COLORS, l.paint, dir);
      while (l.paint === taken);
    }
    if (row === 'car' || row === 'paint') this.rebuildCar(player);
    this.renderPanel(player);
  }

  private rebuildCar(player: number): void {
    const side = this.sides[player];
    if (side.model) {
      side.holder.remove(side.model.group);
      disposeModel(side.model.group);
    }
    const l = this.loadouts[player];
    const car = CARS.find((c) => c.id === l.car)!;
    side.model = buildCarModel(car.look, paintHex(l.paint), SYMBOLS[player]);
    side.holder.add(side.model.group);
  }

  // The bot picks a random car, paint (not yours), trail and explosion.
  private randomLoadout(avoidPaint: string): Loadout {
    const any = <T extends { id: string }>(list: T[]) => list[Math.floor(Math.random() * list.length)].id;
    const paints = PAINT_COLORS.filter((p) => p.id !== avoidPaint);
    return { car: any(CARS), paint: any(paints), trail: any(BOOST_TRAILS), explosion: any(GOAL_EXPLOSIONS) };
  }

  // ---------- The HTML panel for one player ----------

  private renderPanel(player: number): void {
    const side = this.sides[player];
    const l = this.loadouts[player];
    const car = CARS.find((c) => c.id === l.car)!;
    const color = paintHex(l.paint);
    const value = (row: Row) =>
      row === 'car' ? car.name
      : row === 'paint' ? `<span class="swatch" style="background:${color}"></span>${PAINT_COLORS.find((p) => p.id === l.paint)!.name}`
      : row === 'trail' ? BOOST_TRAILS.find((t) => t.id === l.trail)!.name
      : GOAL_EXPLOSIONS.find((e) => e.id === l.explosion)!.name;
    // Stats run from 0.85 to 1.15; show them as 15%..85% full bars.
    const bar = (label: string, v: number) =>
      `<div class="stat"><span>${label}</span><div class="bar"><div style="width:${15 + ((v - 0.85) / 0.3) * 70}%;background:${color}"></div></div></div>`;

    const isBot = !!this.botName && player === 1;
    const hint = side.ready ? (isBot ? 'The bot is ready!' : 'Waiting for the other player…')
      : this.botName ? 'W/S or ↑/↓ choose · A/D or ←/→ change · Space or Enter = Ready' : HINTS[player];
    side.root.style.setProperty('--player-color', color);
    side.root.innerHTML = `
      <h2>${isBot ? this.botName : this.botName ? 'You' : `Player ${player + 1}`}</h2>
      <div class="garage-info">
        <div class="car-title">${car.name} <span class="car-desc">${car.description}</span></div>
        <div class="stats-bars">${bar('Speed', car.speed)}${bar('Turning', car.turning)}${bar('Weight', car.weight)}</div>
        <div class="garage-rows">
          ${ROWS.map((r, i) => `
            <div class="garage-row ${i === side.row && !side.ready ? 'focused' : ''}" data-row="${r.key}">
              <button class="arrow" data-dir="-1" aria-label="Previous">‹</button>
              <span class="row-label">${r.label}</span>
              <span class="row-value">${value(r.key)}</span>
              <button class="arrow" data-dir="1" aria-label="Next">›</button>
            </div>`).join('')}
        </div>
        <button class="big-button ready-button ${side.ready ? 'is-ready' : ''}">${side.ready ? 'READY ✓' : 'Ready!'}</button>
        <p class="hint">${hint}</p>
      </div>`;

    // Mouse support: arrows change the row, the big button toggles ready.
    if (isBot) return; // no mouse controls on the bot's side
    side.root.querySelectorAll<HTMLButtonElement>('.arrow').forEach((b) => {
      b.addEventListener('click', () => {
        if (side.ready) return;
        const row = b.closest<HTMLElement>('.garage-row')!.dataset.row as Row;
        side.row = ROWS.findIndex((r) => r.key === row);
        this.change(player, Number(b.dataset.dir), row);
      });
    });
    side.root.querySelector('.ready-button')!.addEventListener('click', () => {
      side.ready = !side.ready;
      this.renderPanel(player);
      if (this.sides.every((s) => s.ready)) this.onDone(this.loadouts.map((x) => ({ ...x })));
    });
  }

  // ---------- Every frame ----------

  render(renderer: THREE.WebGLRenderer, dt: number): void {
    this.time += dt;
    const w = window.innerWidth, h = window.innerHeight;
    const half = Math.floor(w / 2);

    // Spin the cars and show off their boost trail now and then.
    this.sides.forEach((side, i) => {
      side.holder.rotation.y = this.time * 0.6 + i * Math.PI;
      if (!side.model) return;
      const showingTrail = (this.time + i * 1.5) % 4 < 1.6;
      if (showingTrail) {
        side.holder.updateMatrixWorld();
        const origin = side.model.exhaust.clone().applyMatrix4(side.model.group.matrixWorld);
        const back = new THREE.Vector3(-1, 0, 0).applyQuaternion(side.holder.quaternion);
        const style = BOOST_TRAILS.find((t) => t.id === this.loadouts[i].trail)!;
        side.trail.emit(this.particles, style, origin, back, new THREE.Vector3(), dt);
      } else {
        side.trail.stop();
      }
    });
    this.particles.update(dt, h);

    // Fill the whole screen with the garage color first...
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, w, h);
    renderer.setClearColor('#1c2333');
    renderer.clear();

    // ...then draw each car in the open space between the player's title
    // and their panel, so the panel never covers the car.
    renderer.shadowMap.needsUpdate = true;
    renderer.setScissorTest(true);
    this.sides.forEach((side, i) => {
      const x = i * half, width = i === 0 ? half : w - half;
      const top = side.root.querySelector('h2')!.getBoundingClientRect().bottom;
      const bottom = side.root.querySelector('.garage-info')!.getBoundingClientRect().top;
      const height = Math.max(120, bottom - top);
      // Zoom so the car fills the space: about 3.2 units tall, and wide
      // enough for the whole car to fit as it spins.
      const aspect = width / height;
      const span = Math.max(3.2, 6.5 / aspect);
      const distance = side.camera.position.distanceTo(new THREE.Vector3(TURNTABLE_X[i], 0.9, 0));
      side.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(span / 2 / distance));
      side.camera.aspect = aspect;
      side.camera.updateProjectionMatrix();
      // WebGL measures from the bottom of the screen, the page from the top.
      renderer.setViewport(x, h - top - height, width, height);
      renderer.setScissor(x, h - top - height, width, height);
      renderer.render(this.scene, side.camera);
    });
    // Leave the renderer drawing to the whole screen again.
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, w, h);
  }
}

function cycle(list: { id: string }[], current: string, dir: number): string {
  const i = list.findIndex((x) => x.id === current);
  return list[(i + dir + list.length) % list.length].id;
}

function paintHex(id: string): string {
  return PAINT_COLORS.find((p) => p.id === id)!.hex;
}
