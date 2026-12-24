import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { FIELD, GOAL, PHYSICS, ARENA_LOOK } from '../config/game';
import { Physics } from '../core/Physics';

// The arena: the field, the invisible walls and ceiling, and the two goals.
// X runs goal to goal, Z runs side to side, Y is up.
export class Arena {
  readonly group = new THREE.Group();

  private halfLength = FIELD.length / 2;
  private halfWidth = FIELD.width / 2;
  private glassMat = new THREE.MeshStandardMaterial({
    color: '#ffffff', transparent: true, opacity: 0.06, depthWrite: false,
  });
  private bandMat = new THREE.MeshStandardMaterial({ color: ARENA_LOOK.wallBandColor });
  // Materials a stadium theme can change.
  private fieldMat = new THREE.MeshStandardMaterial({ color: ARENA_LOOK.fieldColor, roughness: 0.9 });
  private outsideMat = new THREE.MeshStandardMaterial({ color: ARENA_LOOK.outsideColor, roughness: 1 });
  private lineMat = new THREE.MeshBasicMaterial({ color: ARENA_LOOK.lineColor });
  private lineColor = new THREE.Color(ARENA_LOOK.lineColor);
  private lineGlow = 1;
  // Per-goal materials & sign canvases for the left (-X) and right (+X) goals.
  private goalVisuals: {
    post: THREE.MeshStandardMaterial;
    glow: THREE.MeshBasicMaterial;
    net: THREE.MeshStandardMaterial;
    floor: THREE.MeshBasicMaterial;
    accent: THREE.MeshBasicMaterial;
    signCanvas: HTMLCanvasElement;
    signTexture: THREE.CanvasTexture;
    symbol: 'circle' | 'triangle';
    lastColor: string;
    lastLabel: string;
  }[] = [];

  constructor(private physics: Physics) {
    this.buildGround();
    this.buildFieldMarkings();
    this.buildWalls();
    this.buildGoal(-1, ARENA_LOOK.leftGoalColor, 'circle', 'YOUR GOAL');
    this.buildGoal(1, ARENA_LOOK.rightGoalColor, 'triangle', 'SCORE HERE');
    this.buildCeiling();
  }

  // ---------- Ground ----------

  private buildGround(): void {
    // One big flat physics box. It reaches under the goals too.
    const groundBody = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(this.halfLength + 30, 1, this.halfWidth + 30)
        .setTranslation(0, -1, 0)
        .setFriction(1),
      groundBody,
    );

    // The dark ground outside the field.
    const outside = new THREE.Mesh(
      new THREE.PlaneGeometry(FIELD.length + 400, FIELD.width + 400),
      this.outsideMat,
    );
    outside.rotation.x = -Math.PI / 2;
    outside.position.y = -0.02;
    outside.receiveShadow = true;
    this.group.add(outside);

    // The field itself, cut in the same rounded shape as the walls.
    const field = new THREE.Mesh(
      new THREE.ShapeGeometry(this.roundedRectShape(), FIELD.cornerSegments),
      this.fieldMat,
    );
    field.rotation.x = -Math.PI / 2;
    field.receiveShadow = true;
    this.group.add(field);
  }

  private roundedRectShape(): THREE.Shape {
    const L = this.halfLength, W = this.halfWidth, R = FIELD.cornerRadius;
    const s = new THREE.Shape();
    s.moveTo(-L + R, -W);
    s.lineTo(L - R, -W);
    s.absarc(L - R, -W + R, R, -Math.PI / 2, 0, false);
    s.lineTo(L, W - R);
    s.absarc(L - R, W - R, R, 0, Math.PI / 2, false);
    s.lineTo(-L + R, W);
    s.absarc(-L + R, W - R, R, Math.PI / 2, Math.PI, false);
    s.lineTo(-L, -W + R);
    s.absarc(-L + R, -W + R, R, Math.PI, Math.PI * 1.5, false);
    return s;
  }

  // ---------- Painted lines ----------

  private buildFieldMarkings(): void {
    const mat = this.lineMat;
    const y = 0.01; // just above the field so the lines don't flicker
    const line = 0.4; // line thickness

    const addStrip = (x: number, z: number, sx: number, sz: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      this.group.add(m);
    };

    // Center line and center circle.
    addStrip(0, 0, line, FIELD.width);
    const circle = new THREE.Mesh(new THREE.RingGeometry(9 - line, 9, 48), mat);
    circle.rotation.x = -Math.PI / 2;
    circle.position.y = y;
    this.group.add(circle);

    // A box in front of each goal.
    const boxDepth = 12, boxWidth = GOAL.width + 12;
    for (const side of [-1, 1]) {
      const front = side * (this.halfLength - boxDepth);
      addStrip(front, 0, line, boxWidth);
      addStrip(side * (this.halfLength - boxDepth / 2), boxWidth / 2, boxDepth, line);
      addStrip(side * (this.halfLength - boxDepth / 2), -boxWidth / 2, boxDepth, line);
    }
  }

  // ---------- Walls ----------

  // Walk around the rounded rectangle and place a wall box on every
  // straight piece. The two end walls leave a gap where the goals go.
  private buildWalls(): void {
    const L = this.halfLength, W = this.halfWidth, R = FIELD.cornerRadius;
    const top = FIELD.ceilingHeight;
    const P = (x: number, z: number) => new THREE.Vector2(x, z);

    // Long side walls.
    this.addWall(P(-L + R, -W), P(L - R, -W), 0, top);
    this.addWall(P(-L + R, W), P(L - R, W), 0, top);

    // End walls, split around the goal mouth.
    const g = GOAL.width / 2;
    for (const side of [-1, 1]) {
      const x = side * L;
      this.addWall(P(x, -W + R), P(x, -g), 0, top);
      this.addWall(P(x, g), P(x, W - R), 0, top);
      this.addWall(P(x, -g), P(x, g), GOAL.height, top); // above the crossbar
    }

    // Round corners, made of several short flat pieces.
    const corners = [
      { cx: L - R, cz: -W + R, start: -Math.PI / 2 },
      { cx: L - R, cz: W - R, start: 0 },
      { cx: -L + R, cz: W - R, start: Math.PI / 2 },
      { cx: -L + R, cz: -W + R, start: Math.PI },
    ];
    const n = FIELD.cornerSegments;
    for (const c of corners) {
      for (let i = 0; i < n; i++) {
        const a0 = c.start + (i / n) * (Math.PI / 2);
        const a1 = c.start + ((i + 1) / n) * (Math.PI / 2);
        this.addWall(
          P(c.cx + Math.cos(a0) * R, c.cz + Math.sin(a0) * R),
          P(c.cx + Math.cos(a1) * R, c.cz + Math.sin(a1) * R),
          0, top,
        );
      }
    }
  }

  // Place one wall box whose inside face runs from p0 to p1 (points on the ground).
  private addWall(p0: THREE.Vector2, p1: THREE.Vector2, yBottom: number, yTop: number): void {
    const t = FIELD.wallThickness;
    const dir = p1.clone().sub(p0);
    const length = dir.length();
    dir.normalize();

    // Push the box outward by half its thickness so the inside face sits on the line.
    const mid = p0.clone().add(p1).multiplyScalar(0.5);
    const normal = new THREE.Vector2(dir.y, -dir.x);
    if (normal.dot(mid) < 0) normal.negate();
    const center = mid.clone().addScaledVector(normal, t / 2);

    const height = yTop - yBottom;
    const angle = Math.atan2(-dir.y, dir.x); // turn around the Y axis
    const rot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);

    // Physics box (slightly longer so neighbouring pieces overlap with no gaps).
    const body = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(length / 2 + t / 2, height / 2, t / 2)
        .setTranslation(center.x, yBottom + height / 2, center.y)
        .setRotation(rot)
        .setRestitution(PHYSICS.wallRestitution),
      body,
    );

    // See-through glass so you can tell where the wall is. It only goes up
    // 10 units (the invisible wall goes all the way up): big see-through
    // panels are slow to draw, because everything behind them is drawn too.
    const glassTop = Math.min(yTop, ARENA_LOOK.glassHeight);
    if (glassTop > yBottom) {
      const glassH = glassTop - yBottom;
      const glass = new THREE.Mesh(new THREE.BoxGeometry(length, glassH, t * 0.2), this.glassMat);
      glass.position.set(center.x, yBottom + glassH / 2, center.y);
      glass.quaternion.copy(rot);
      this.group.add(glass);
    }

    // ...plus a solid band along the bottom.
    if (yBottom === 0) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(length + 0.05, 1.5, t), this.bandMat);
      band.position.set(center.x, 0.75, center.y);
      band.quaternion.copy(rot);
      band.castShadow = true;
      band.receiveShadow = true;
      this.group.add(band);
    }
  }

  private buildCeiling(): void {
    const body = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(this.halfLength + 10, 1, this.halfWidth + 10)
        .setTranslation(0, FIELD.ceilingHeight + 1, 0),
      body,
    );
  }

  // ---------- Goals ----------

  // side = -1 for the left goal, +1 for the right goal.
  private buildGoal(side: number, color: string, symbol: 'circle' | 'triangle', label: string): void {
    const x0 = side * this.halfLength;          // goal line
    const x1 = side * (this.halfLength + GOAL.depth); // back of the net
    const g = GOAL.width / 2, h = GOAL.height, t = FIELD.wallThickness;
    const xMid = (x0 + x1) / 2;

    // Physics: back wall, two side walls and a roof make a box the ball can roll into.
    const body = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const add = (hx: number, hy: number, hz: number, x: number, y: number, z: number) =>
      this.physics.world.createCollider(
        RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRestitution(0.3),
        body,
      );
    add(t / 2, h / 2, g + t, x1 + side * (t / 2), h / 2, 0);  // back
    add(GOAL.depth / 2, h / 2, t / 2, xMid, h / 2, -g - t / 2); // side
    add(GOAL.depth / 2, h / 2, t / 2, xMid, h / 2, g + t / 2);  // side
    add(GOAL.depth / 2, t / 2, g + t, xMid, h + t / 2, 0);      // roof

    // Team-colored materials for this goal.
    const postMat = new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 0.45, metalness: 0.25, roughness: 0.35,
    });
    const backFrameMat = new THREE.MeshStandardMaterial({ color: '#e6ebf2', metalness: 0.25, roughness: 0.45 });
    const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.4) });
    const accentMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.35) });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#141822', metalness: 0.4, roughness: 0.5 });

    // Thick, bold team-colored front posts and crossbar so the goal mouth pops from across the field.
    const frontR = 0.52;
    const backR = 0.32;
    const post = (px: number, pz: number, r: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 14), mat);
      m.position.set(px, h / 2, pz);
      m.castShadow = true;
      this.group.add(m);
    };
    post(x0, -g, frontR, postMat);
    post(x0, g, frontR, postMat);
    post(x1, -g, backR, backFrameMat);
    post(x1, g, backR, backFrameMat);

    // Base pedestals and bright corner beacons on the front posts.
    for (const pz of [-g, g]) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.0, 0.45, 14), darkMat);
      base.position.set(x0, 0.225, pz);
      this.group.add(base);

      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.35, 14), glowMat);
      collar.position.set(x0, 0.55, pz);
      this.group.add(collar);

      // Corner joint sphere + glowing beacon cap at the top of each front post.
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.72, 14, 10), glowMat);
      cap.position.set(x0, h, pz);
      this.group.add(cap);

      // Vertical neon light strip along the field-facing front edge of each post.
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.18, h - 0.8, 0.28), glowMat);
      strip.position.set(x0 - side * (frontR - 0.02), h / 2, pz);
      this.group.add(strip);
    }

    const bar = (ax: number, az: number, bx: number, bz: number, r: number, mat: THREE.Material) => {
      const len = Math.hypot(bx - ax, bz - az);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 14), mat);
      m.position.set((ax + bx) / 2, h, (az + bz) / 2);
      // Lay the cylinder flat, pointing from a to b.
      m.rotation.z = Math.PI / 2;
      m.rotation.y = -Math.atan2(bz - az, bx - ax);
      m.castShadow = true;
      this.group.add(m);
    };
    bar(x0, -g, x0, g, frontR, postMat); // bold front crossbar
    bar(x1, -g, x1, g, backR, backFrameMat);
    bar(x0, -g, x1, -g, backR, backFrameMat);
    bar(x0, g, x1, g, backR, backFrameMat);

    // Glowing neon trim bar along the front face of the crossbar.
    const crossTrim = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, GOAL.width - 0.6), glowMat);
    crossTrim.position.set(x0 - side * (frontR - 0.02), h, 0);
    this.group.add(crossTrim);

    // Crisp diamond-mesh net texture tinted with the team color so the goal pocket reads clearly.
    const netTex = makeNetTexture();
    const netMat = new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 0.35,
      map: netTex, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false,
    });

    const addNetPlane = (w: number, hh: number, x: number, y: number, z: number, rx: number, ry: number) => {
      const geo = new THREE.PlaneGeometry(w, hh);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * (w / 2.2), uv.getY(i) * (hh / 2.2));
      }
      const m = new THREE.Mesh(geo, netMat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, 0);
      this.group.add(m);
    };
    addNetPlane(GOAL.width, h, x1, h / 2, 0, 0, Math.PI / 2);
    addNetPlane(GOAL.depth, h, xMid, h / 2, -g, 0, 0);
    addNetPlane(GOAL.depth, h, xMid, h / 2, g, 0, 0);
    addNetPlane(GOAL.depth, GOAL.width, xMid, h, 0, -Math.PI / 2, 0);

    // Tinted floor inside the goal box so the pocket stands out from the grass/snow/grid.
    const floorMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35 });
    const goalFloor = new THREE.Mesh(new THREE.PlaneGeometry(GOAL.depth, GOAL.width), floorMat);
    goalFloor.rotation.x = -Math.PI / 2;
    goalFloor.position.set(xMid, 0.015, 0);
    this.group.add(goalFloor);

    // Wide glowing goal line across the mouth.
    const goalLine = new THREE.Mesh(new THREE.PlaneGeometry(1.1, GOAL.width), glowMat);
    goalLine.rotation.x = -Math.PI / 2;
    goalLine.position.set(x0, 0.025, 0);
    this.group.add(goalLine);

    // Team-colored accent strip on the end-wall bottom bands next to the goal posts
    // so you immediately recognize which end of the arena you're facing.
    const wallSpan = this.halfWidth - FIELD.cornerRadius - g;
    if (wallSpan > 1) {
      for (const zSign of [-1, 1]) {
        const zCenter = zSign * (g + wallSpan / 2);
        const wallAccent = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.55, wallSpan - 0.6), accentMat);
        wallAccent.position.set(x0 + side * 0.02, 1.55, zCenter);
        this.group.add(wallAccent);
      }
    }

    // Subtle team-colored floor chevrons in front of the goal box pointing into the goal mouth.
    const chevronGeo = makeChevronGeometry(4.2, 2.2, 0.75);
    for (const dist of [5.5, 9.5]) {
      const ch = new THREE.Mesh(chevronGeo, floorMat);
      ch.rotation.x = -Math.PI / 2;
      // Chevron points along +X by default; flip to -X for the left goal.
      if (side < 0) ch.rotation.z = Math.PI;
      ch.position.set(x0 - side * dist, 0.02, 0);
      this.group.add(ch);
    }

    // Overhead goal signboard above the crossbar (sits behind the x = ±L physics wall).
    const signW = 13.5, signH = 2.6, signY = h + 2.1;
    const signX = x0 + side * 0.48;
    const signBox = new THREE.Mesh(new THREE.BoxGeometry(0.45, signH + 0.3, signW + 0.3), darkMat);
    signBox.position.set(signX, signY, 0);
    this.group.add(signBox);

    // Two support struts connecting the signboard down to the crossbar.
    for (const sz of [-4.2, 4.2]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.0, 8), darkMat);
      strut.position.set(signX, h + 0.5, sz);
      this.group.add(strut);
    }

    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 112;
    drawGoalSign(signCanvas, label, color, symbol);
    const signTexture = new THREE.CanvasTexture(signCanvas);
    signTexture.colorSpace = THREE.SRGBColorSpace;
    const signFaceMat = new THREE.MeshBasicMaterial({ map: signTexture });
    const signFace = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), signFaceMat);
    // Face into the field (-side along X).
    signFace.position.set(signX - side * 0.24, signY, 0);
    signFace.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    this.group.add(signFace);

    this.goalVisuals.push({
      post: postMat,
      glow: glowMat,
      net: netMat,
      floor: floorMat,
      accent: accentMat,
      signCanvas,
      signTexture,
      symbol,
      lastColor: color,
      lastLabel: label,
    });
  }

  // Color and label each goal so players can immediately tell which end to defend vs score in.
  // left = the goal at -X (Player 1's), right = the goal at +X (Player 2 / Bot's).
  setGoalColors(left: string, right: string, labels?: [string, string]): void {
    const colors = [left, right];
    this.goalVisuals.forEach((gv, i) => {
      const color = colors[i];
      const label = labels ? labels[i] : gv.lastLabel;
      gv.post.color.set(color);
      gv.post.emissive.set(color);
      gv.glow.color.set(color).multiplyScalar(2.4); // bright enough to pop with bloom
      gv.accent.color.set(color).multiplyScalar(1.35);
      gv.net.color.set(color);
      gv.net.emissive.set(color);
      gv.floor.color.set(color);
      if (color !== gv.lastColor || label !== gv.lastLabel) {
        gv.lastColor = color;
        gv.lastLabel = label;
        drawGoalSign(gv.signCanvas, label, color, gv.symbol);
        gv.signTexture.needsUpdate = true;
      }
    });
  }

  // ---------- Stadium themes ----------

  // Repaint the field, lines and walls for a stadium. `fieldTexture` is the
  // pattern (stripes, snow, grid); `glowTexture` makes parts of it glow.
  applyTheme(t: {
    fieldColor: string; fieldTexture: THREE.Texture; glowTexture: THREE.Texture | null; glowColor: string;
    outsideColor: string; lineColor: string; lineGlow: number; wallBandColor: string;
  }): void {
    this.fieldMat.color.set('#ffffff');
    this.fieldMat.map = t.fieldTexture;
    this.fieldMat.emissiveMap = t.glowTexture;
    this.fieldMat.emissive.set(t.glowTexture ? t.glowColor : '#000000');
    this.fieldMat.emissiveIntensity = 1;
    this.fieldMat.needsUpdate = true;
    this.outsideMat.color.set(t.outsideColor);
    this.lineColor.set(t.lineColor);
    this.lineGlow = t.lineGlow;
    this.setLinePulse(0);
    this.bandMat.color.set(t.wallBandColor);
  }

  // Make glowing lines brighter for a moment (0 = normal, 1 = brightest).
  // Neon City uses this to pulse the field to the beat of the music.
  setLinePulse(pulse: number): void {
    const glow = this.lineGlow * (1 + pulse * 0.8);
    this.lineMat.color.copy(this.lineColor).multiplyScalar(glow);
    if (this.fieldMat.emissiveMap) this.fieldMat.emissiveIntensity = 1 + pulse * 1.5;
  }
}

// ---------- Helpers for goal visuals ----------

// Repeating diagonal diamond-mesh texture for the goal nets.
function makeNetTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  // Subtle translucent backing so the net stays visible from far away.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(0, 0, size, size);
  // Crisp diagonal mesh ropes.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, size / 2); ctx.lineTo(size / 2, 0);
  ctx.moveTo(0, size); ctx.lineTo(size, 0);
  ctx.moveTo(size / 2, size); ctx.lineTo(size, size / 2);
  ctx.moveTo(size / 2, 0); ctx.lineTo(size, size / 2);
  ctx.moveTo(0, 0); ctx.lineTo(size, size);
  ctx.moveTo(0, size / 2); ctx.lineTo(size / 2, size);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

// Flat chevron arrow pointing along +X (lies flat on the turf once rotated).
function makeChevronGeometry(width: number, depth: number, thickness: number): THREE.ShapeGeometry {
  const hw = width / 2;
  const s = new THREE.Shape();
  s.moveTo(-depth / 2, hw);
  s.lineTo(-depth / 2 + thickness, hw);
  s.lineTo(depth / 2, 0);
  s.lineTo(-depth / 2 + thickness, -hw);
  s.lineTo(-depth / 2, -hw);
  s.lineTo(depth / 2 - thickness, 0);
  s.closePath();
  return new THREE.ShapeGeometry(s);
}

// Draw a high-contrast overhead signboard with the team color, emblem and label.
function drawGoalSign(
  canvas: HTMLCanvasElement,
  label: string,
  color: string,
  symbol: 'circle' | 'triangle',
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Dark slate backboard with a thick glowing team-color border.
  ctx.fillStyle = '#0e131d';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = color;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, w - 10, h - 10);

  // Team-colored side accent bars.
  ctx.fillStyle = color;
  ctx.fillRect(10, 10, 18, h - 20);
  ctx.fillRect(w - 28, 10, 18, h - 20);

  // Draw the team emblem on both sides of the label so color-blind players recognize it too.
  const drawSymbol = (cx: number, cy: number) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    if (symbol === 'circle') {
      ctx.arc(cx, cy, 17, 0, Math.PI * 2);
    } else {
      ctx.moveTo(cx, cy - 18);
      ctx.lineTo(cx + 18, cy + 14);
      ctx.lineTo(cx - 18, cy + 14);
      ctx.closePath();
    }
    ctx.fill();
  };
  drawSymbol(62, h / 2);
  drawSymbol(w - 62, h / 2);

  // Bold high-contrast label text.
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 50px system-ui, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, w / 2, h / 2 + 2);
}
