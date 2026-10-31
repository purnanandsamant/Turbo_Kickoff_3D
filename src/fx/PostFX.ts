import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';
import { BLOOM } from '../config/game';

// One camera view on the screen, measured in page pixels from the top-left.
export interface View {
  camera: THREE.Camera;
  x: number;
  y: number;
  width: number;
  height: number;
}

// Draws one or more views (split screen!) into the same picture, so the
// effects below run once over the whole screen.
class ViewsPass extends Pass {
  views: View[] = [];

  constructor(private scene: THREE.Scene) {
    super();
    this.needsSwap = false;
  }

  render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget): void {
    const pr = renderer.getPixelRatio();
    const pageHeight = read.height / pr;
    renderer.setRenderTarget(read);
    renderer.clear();
    for (const v of this.views) {
      // Render targets measure from the bottom-left, in real pixels.
      read.viewport.set(v.x * pr, (pageHeight - v.y - v.height) * pr, v.width * pr, v.height * pr);
      read.scissor.copy(read.viewport);
      read.scissorTest = true;
      renderer.setRenderTarget(read);
      renderer.render(this.scene, v.camera);
    }
    read.viewport.set(0, 0, read.width, read.height);
    read.scissor.set(0, 0, read.width, read.height);
    read.scissorTest = false;
  }
}

// The finishing touches on every frame:
//   bloom (glow on boost flames, neon and goal lights), color correction,
//   FXAA (smooths jagged edges) and a light vignette (darker corners).
export class PostFX {
  private composer: EffectComposer;
  private viewsPass: ViewsPass;
  private bloom: UnrealBloomPass;
  enabled = true; // false = draw directly, no effects (Low quality)

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene) {
    this.composer = new EffectComposer(renderer);
    this.viewsPass = new ViewsPass(scene);
    this.composer.addPass(this.viewsPass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), BLOOM.strength, BLOOM.radius, BLOOM.threshold);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.composer.addPass(new FXAAPass());
    const vignette = new ShaderPass(VignetteShader);
    vignette.uniforms.offset.value = BLOOM.vignette; // how far the darkening reaches in
    vignette.uniforms.darkness.value = 1;            // fade toward black
    this.composer.addPass(vignette);
    this.setSize(window.innerWidth, window.innerHeight);
  }

  setSize(width: number, height: number): void {
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(width, height);
  }

  render(views: View[], dt: number): void {
    // Start from the whole screen: another screen (like the garage) may have
    // left the drawing area set to just one corner.
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setViewport(0, 0, w, h);
    this.renderer.setScissor(0, 0, w, h);
    this.renderer.setScissorTest(false);
    if (this.enabled) {
      this.viewsPass.views = views;
      this.composer.render(dt);
      return;
    }
    // No effects: draw each view straight to the screen.
    this.renderer.setRenderTarget(null);
    this.renderer.setScissorTest(true);
    for (const v of views) {
      this.renderer.setViewport(v.x, h - v.y - v.height, v.width, v.height);
      this.renderer.setScissor(v.x, h - v.y - v.height, v.width, v.height);
      this.renderer.render(this.scene, v.camera);
    }
    this.renderer.setScissorTest(false);
  }
}
