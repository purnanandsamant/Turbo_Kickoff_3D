import { Howl, Howler } from 'howler';
import { AUDIO } from '../config/game';
import { SOUNDS, makeSound } from './AudioSynth';

// Plays all the game's sounds with Howler.js. Sounds are grouped so each
// group can have its own volume slider: music, effects and crowd.

export type SoundGroup = 'music' | 'effects' | 'crowd';

const GROUP: Record<string, SoundGroup> = {
  music: 'music',
  murmur: 'crowd', cheer: 'crowd',
  ambientPark: 'crowd', ambientNight: 'crowd', ambientWind: 'crowd', ambientNeon: 'crowd',
};
const LOOPS = new Set(['music', 'engine', 'murmur', 'ambientPark', 'ambientNight', 'ambientWind', 'ambientNeon']);
const MUSIC_BEAT = 0.5; // seconds per beat in the music loop

export class GameAudio {
  private howls: Record<string, Howl> = {};
  private ready = false;
  private started = false;
  private volumes: Record<SoundGroup, number> = { ...AUDIO };
  private musicId: number | null = null;
  private murmurId: number | null = null;
  private ambient: { name: string; id: number } | null = null;
  private engineIds: number[] = [];

  // Make every sound (takes a moment), then get them ready to play.
  async init(): Promise<void> {
    const names = Object.keys(SOUNDS);
    const urls = await Promise.all(names.map((n) => makeSound(n)));
    names.forEach((name, i) => {
      this.howls[name] = new Howl({ src: [urls[i]], format: ['wav'], loop: LOOPS.has(name), preload: true });
    });
    this.ready = true;
    if (this.started) this.startMusic();
  }

  // Browsers only allow sound after the player clicks or presses a key,
  // so the title screen's Play button calls this.
  start(): void {
    if (this.started) return;
    this.started = true;
    if (this.ready) this.startMusic();
  }

  private startMusic(): void {
    this.musicId = this.howls.music.play();
    this.howls.music.volume(this.volumes.music, this.musicId);
  }

  // ---------- One-off sounds ----------

  // volume 0..1, rate 1 = normal pitch, pan -1 (left) .. 1 (right).
  play(name: string, volume = 1, rate = 1, pan = 0): void {
    if (!this.ready || !this.started) return;
    const h = this.howls[name];
    const id = h.play();
    h.volume(volume * this.volumes[GROUP[name] ?? 'effects'], id);
    if (rate !== 1) h.rate(rate, id);
    if (pan !== 0) h.stereo(pan, id);
  }

  // ---------- Match sounds ----------

  // Crowd murmur, the stadium's own background sound, and one engine per car.
  startMatchSounds(ambient: string, cars: number): void {
    if (!this.ready || !this.started) return;
    this.stopMatchSounds();
    this.murmurId = this.howls.murmur.play();
    this.howls.murmur.volume(0.6 * this.volumes.crowd, this.murmurId);
    const name = 'ambient' + ambient[0].toUpperCase() + ambient.slice(1);
    if (this.howls[name]) {
      const id = this.howls[name].play();
      this.howls[name].volume(this.volumes.crowd, id);
      this.ambient = { name, id };
    }
    for (let i = 0; i < cars; i++) {
      const id = this.howls.engine.play();
      this.howls.engine.volume(0, id);
      this.howls.engine.stereo(i === 0 ? -0.6 : 0.6, id); // Player 1 on the left speaker
      this.engineIds.push(id);
    }
  }

  stopMatchSounds(): void {
    if (!this.ready) return;
    if (this.murmurId !== null) this.howls.murmur.stop(this.murmurId);
    if (this.ambient) this.howls[this.ambient.name].stop(this.ambient.id);
    for (const id of this.engineIds) this.howls.engine.stop(id);
    this.murmurId = null;
    this.ambient = null;
    this.engineIds = [];
  }

  // Engine pitch rises with speed; louder when pressing the gas.
  setEngine(car: number, speed: number, throttle: number): void {
    const id = this.engineIds[car];
    if (id === undefined) return;
    const h = this.howls.engine;
    h.rate(0.6 + Math.min(speed, 50) / 35, id);
    h.volume((0.12 + Math.abs(throttle) * 0.12 + Math.min(speed, 45) / 200) * this.volumes.effects, id);
  }

  // Pause or resume the looping match sounds (for the pause menu).
  setPaused(paused: boolean): void {
    if (!this.ready) return;
    const loops: [Howl, number | null][] = [[this.howls.murmur, this.murmurId], ...this.engineIds.map((id) => [this.howls.engine, id] as [Howl, number])];
    if (this.ambient) loops.push([this.howls[this.ambient.name], this.ambient.id]);
    for (const [h, id] of loops) {
      if (id === null) continue;
      if (paused) h.pause(id);
      else h.play(id);
    }
  }

  // ---------- Music timing ----------

  // 0 right on a beat, rising to 1 just before the next one.
  // Neon City pulses its field lines to this.
  beatPhase(): number {
    if (this.musicId === null) return (performance.now() / 1000 / MUSIC_BEAT) % 1;
    const t = this.howls.music.seek(this.musicId) as number;
    return (t / MUSIC_BEAT) % 1;
  }

  // ---------- Volume sliders ----------

  setVolume(group: SoundGroup, volume: number): void {
    this.volumes[group] = volume;
    if (!this.ready) return;
    if (group === 'music' && this.musicId !== null) this.howls.music.volume(volume, this.musicId);
    if (group === 'crowd') {
      if (this.murmurId !== null) this.howls.murmur.volume(0.6 * volume, this.murmurId);
      if (this.ambient) this.howls[this.ambient.name].volume(volume, this.ambient.id);
    }
  }

  getVolume(group: SoundGroup): number {
    return this.volumes[group];
  }

  muteAll(muted: boolean): void {
    Howler.mute(muted);
  }
}
