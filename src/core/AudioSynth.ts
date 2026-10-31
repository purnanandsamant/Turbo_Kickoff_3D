// Makes every sound in the game from scratch, with the browser's built-in
// synthesizer (Web Audio). No sound files to download, and no licenses to
// worry about. Each sound is "recorded" once at startup into a WAV file in
// memory, then played with Howler.js.

const RATE = 22050; // samples per second (plenty for game sounds)

type Builder = (ctx: OfflineAudioContext, out: AudioNode) => void;

// Record `seconds` of sound made by `build` and return it as a WAV file.
async function record(seconds: number, build: Builder): Promise<Blob> {
  const ctx = new OfflineAudioContext(1, Math.ceil(seconds * RATE), RATE);
  const master = ctx.createGain();
  master.gain.value = 0.8;
  master.connect(ctx.destination);
  build(ctx, master);
  return toWav(await ctx.startRendering());
}

// ---------- Little building blocks ----------

function noise(ctx: BaseAudioContext, seconds: number, brown = false): AudioBufferSourceNode {
  const buf = ctx.createBuffer(1, Math.ceil(seconds * ctx.sampleRate), ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    const white = Math.random() * 2 - 1;
    // Brown noise is deeper and rumblier than white noise.
    d[i] = brown ? (last = (last + 0.02 * white) / 1.02) * 3.5 : white;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  return src;
}

function osc(ctx: BaseAudioContext, type: OscillatorType, freq: number): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  return o;
}

function filter(ctx: BaseAudioContext, type: BiquadFilterType, freq: number, q = 1): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

// A volume knob that goes up quickly then fades out: like plucking a string.
function envelope(ctx: BaseAudioContext, at: number, attack: number, decay: number, peak = 1): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  return g;
}

function chain(...nodes: AudioNode[]): AudioNode {
  for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
  return nodes[nodes.length - 1];
}

// Play one note: oscillator -> optional filter -> envelope -> out.
function note(ctx: BaseAudioContext, out: AudioNode, type: OscillatorType, freq: number, at: number, length: number, volume: number, cutoff = 0): void {
  const o = osc(ctx, type, freq);
  const env = envelope(ctx, at, 0.01, length, volume);
  if (cutoff) chain(o, filter(ctx, 'lowpass', cutoff), env, out);
  else chain(o, env, out);
  o.start(at);
  o.stop(at + length + 0.05);
}

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

// ---------- The sounds ----------

export const SOUNDS: Record<string, { seconds: number; build: Builder }> = {
  // Engine hum: loops perfectly (whole numbers of waves fit in 1 second).
  engine: {
    seconds: 1,
    build: (ctx, out) => {
      const g = ctx.createGain();
      g.gain.value = 0.5;
      const lp = filter(ctx, 'lowpass', 420);
      for (const [type, f, v] of [['sawtooth', 60, 0.6], ['square', 120, 0.25], ['sine', 30, 0.8]] as const) {
        const o = osc(ctx, type, f);
        const og = ctx.createGain();
        og.gain.value = v;
        chain(o, og, lp);
        o.start();
      }
      // A fast wobble so it rumbles.
      const lfo = osc(ctx, 'sine', 20);
      const depth = ctx.createGain();
      depth.gain.value = 0.25;
      chain(lfo, depth).connect(g.gain);
      lfo.start();
      chain(lp, g, out);
    },
  },
  boost: {
    seconds: 0.7,
    build: (ctx, out) => {
      const n = noise(ctx, 0.7);
      const bp = filter(ctx, 'bandpass', 400, 1.2);
      bp.frequency.exponentialRampToValueAtTime(2800, 0.5);
      chain(n, bp, envelope(ctx, 0, 0.05, 0.6, 1.2), out);
      n.start();
    },
  },
  jump: {
    seconds: 0.25,
    build: (ctx, out) => {
      const o = osc(ctx, 'sine', 300);
      o.frequency.exponentialRampToValueAtTime(760, 0.15);
      chain(o, envelope(ctx, 0, 0.01, 0.2, 0.7), out);
      o.start();
    },
  },
  land: {
    seconds: 0.35,
    build: (ctx, out) => {
      const o = osc(ctx, 'sine', 95);
      o.frequency.exponentialRampToValueAtTime(40, 0.25);
      chain(o, envelope(ctx, 0, 0.005, 0.3, 1), out);
      o.start();
      const n = noise(ctx, 0.3);
      chain(n, filter(ctx, 'lowpass', 400), envelope(ctx, 0, 0.005, 0.2, 0.5), out);
      n.start();
    },
  },
  kick: {
    seconds: 0.35,
    build: (ctx, out) => {
      const o = osc(ctx, 'sine', 170);
      o.frequency.exponentialRampToValueAtTime(48, 0.18);
      chain(o, envelope(ctx, 0, 0.003, 0.3, 1.2), out);
      o.start();
      const n = noise(ctx, 0.05);
      chain(n, filter(ctx, 'highpass', 1500), envelope(ctx, 0, 0.001, 0.04, 0.8), out);
      n.start();
    },
  },
  bump: {
    seconds: 0.3,
    build: (ctx, out) => {
      const o = osc(ctx, 'square', 190);
      o.frequency.exponentialRampToValueAtTime(80, 0.2);
      chain(o, filter(ctx, 'lowpass', 900), envelope(ctx, 0, 0.003, 0.25, 0.5), out);
      o.start();
      const n = noise(ctx, 0.2);
      chain(n, filter(ctx, 'bandpass', 900, 2), envelope(ctx, 0, 0.002, 0.15, 0.8), out);
      n.start();
    },
  },
  beep: { seconds: 0.25, build: (ctx, out) => note(ctx, out, 'sine', 660, 0, 0.2, 0.7) },
  go: {
    seconds: 0.6,
    build: (ctx, out) => {
      note(ctx, out, 'sine', 990, 0, 0.5, 0.6);
      note(ctx, out, 'triangle', 1980, 0, 0.4, 0.2);
    },
  },
  whistle: {
    seconds: 1.0,
    build: (ctx, out) => {
      const o = osc(ctx, 'sine', 2500);
      // A fast flutter, like the pea rattling inside a real whistle.
      const lfo = osc(ctx, 'square', 28);
      const depth = ctx.createGain();
      depth.gain.value = 160;
      chain(lfo, depth).connect(o.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, 0);
      g.gain.linearRampToValueAtTime(0.5, 0.03);
      g.gain.setValueAtTime(0.5, 0.75);
      g.gain.linearRampToValueAtTime(0, 0.95);
      chain(o, g, out);
      o.start(); lfo.start();
    },
  },
  horn: {
    seconds: 1.8,
    build: (ctx, out) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, 0);
      g.gain.linearRampToValueAtTime(0.35, 0.05);
      g.gain.setValueAtTime(0.35, 1.4);
      g.gain.linearRampToValueAtTime(0, 1.75);
      const lp = filter(ctx, 'lowpass', 1400);
      for (const f of [233, 294, 349]) {
        const o = osc(ctx, 'sawtooth', f);
        o.connect(lp);
        o.start();
      }
      chain(lp, g, out);
    },
  },
  cheer: {
    seconds: 4,
    build: (ctx, out) => {
      // A roaring crowd: lots of noise that swells up then fades...
      const n = noise(ctx, 4);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, 0);
      g.gain.linearRampToValueAtTime(0.9, 0.4);
      g.gain.setValueAtTime(0.9, 2.2);
      g.gain.linearRampToValueAtTime(0, 3.9);
      chain(n, filter(ctx, 'bandpass', 900, 0.6), g, out);
      n.start();
      // ...plus lots of "wooo!" voices sliding around.
      for (let i = 0; i < 24; i++) {
        const at = Math.random() * 2.2;
        const o = osc(ctx, 'sawtooth', 300 + Math.random() * 300);
        o.frequency.linearRampToValueAtTime(500 + Math.random() * 500, at + 0.6);
        chain(o, filter(ctx, 'bandpass', 1000, 3), envelope(ctx, at, 0.1, 0.8, 0.07), out);
        o.start(at);
        o.stop(at + 1);
      }
    },
  },
  murmur: {
    seconds: 6,
    build: (ctx, out) => {
      const n = noise(ctx, 6, true);
      const g = ctx.createGain();
      g.gain.value = 0.5;
      // Slowly rises and falls (3 times per loop, so the loop is seamless).
      const lfo = osc(ctx, 'sine', 0.5);
      const depth = ctx.createGain();
      depth.gain.value = 0.15;
      chain(lfo, depth).connect(g.gain);
      chain(n, filter(ctx, 'bandpass', 350, 0.5), g, out);
      n.start(); lfo.start();
    },
  },
  ambientPark: {
    seconds: 8,
    build: (ctx, out) => {
      // Birds: quick little chirps here and there.
      for (let i = 0; i < 12; i++) {
        const at = Math.random() * 7.5;
        for (let k = 0; k < 3; k++) {
          const t = at + k * 0.09;
          const o = osc(ctx, 'sine', 2600 + Math.random() * 600);
          o.frequency.exponentialRampToValueAtTime(4200, t + 0.06);
          chain(o, envelope(ctx, t, 0.005, 0.07, 0.12), out);
          o.start(t);
          o.stop(t + 0.1);
        }
      }
    },
  },
  ambientNight: {
    seconds: 8,
    build: (ctx, out) => {
      // Crickets: very high chirps in quick bursts.
      for (let t = 0; t < 7.8; t += 0.5 + Math.random() * 0.4) {
        for (let k = 0; k < 4; k++) {
          const at = t + k * 0.035;
          note(ctx, out, 'sine', 4600, at, 0.025, 0.05);
        }
      }
    },
  },
  ambientWind: {
    seconds: 8,
    build: (ctx, out) => {
      const n = noise(ctx, 8);
      const bp = filter(ctx, 'bandpass', 500, 0.8);
      // The wind's "whoosh" sweeps up and down twice per loop.
      const lfo = osc(ctx, 'sine', 0.25);
      const depth = ctx.createGain();
      depth.gain.value = 300;
      chain(lfo, depth).connect(bp.frequency);
      const g = ctx.createGain();
      g.gain.value = 0.35;
      chain(n, bp, g, out);
      n.start(); lfo.start();
    },
  },
  ambientNeon: {
    seconds: 8,
    build: (ctx, out) => {
      // A deep electric hum with a slowly opening filter.
      const lp = filter(ctx, 'lowpass', 300, 4);
      const lfo = osc(ctx, 'sine', 0.25);
      const depth = ctx.createGain();
      depth.gain.value = 200;
      chain(lfo, depth).connect(lp.frequency);
      for (const f of [65, 98, 65.5]) {
        const o = osc(ctx, 'sawtooth', f);
        o.connect(lp);
        o.start();
      }
      const g = ctx.createGain();
      g.gain.value = 0.18;
      chain(lp, g, out);
      lfo.start();
    },
  },
  // The background music: 8 bars of upbeat pop at 120 beats per minute.
  music: {
    seconds: 16,
    build: (ctx, out) => {
      const beat = 0.5; // seconds per beat at 120 bpm
      const comp = ctx.createDynamicsCompressor();
      comp.connect(out);
      // Chords, two bars each: C, A minor, F, G.
      const chords = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]];
      for (let bar = 0; bar < 8; bar++) {
        const chord = chords[Math.floor(bar / 2)];
        const barStart = bar * 4 * beat;
        for (let b = 0; b < 4; b++) {
          const t = barStart + b * beat;
          // Kick drum on every beat.
          const k = osc(ctx, 'sine', 150);
          k.frequency.setValueAtTime(150, t);
          k.frequency.exponentialRampToValueAtTime(45, t + 0.12);
          chain(k, envelope(ctx, t, 0.002, 0.2, 0.9), comp);
          k.start(t); k.stop(t + 0.3);
          // Snare clap on beats 2 and 4.
          if (b % 2 === 1) {
            const n = noise(ctx, 0.2);
            chain(n, filter(ctx, 'bandpass', 1800, 0.8), envelope(ctx, t, 0.002, 0.15, 0.5), comp);
            n.start(t);
          }
          // Hi-hats on every half beat.
          for (const h of [0, 0.5]) {
            const n = noise(ctx, 0.05);
            chain(n, filter(ctx, 'highpass', 7000), envelope(ctx, t + h * beat, 0.001, 0.04, h ? 0.18 : 0.25), comp);
            n.start(t + h * beat);
          }
          // Bouncy bass: root note, jumping up an octave on the off-beat.
          note(ctx, comp, 'square', midi(chord[0] - 24), t, beat * 0.4, 0.22, 700);
          note(ctx, comp, 'square', midi(chord[0] - 12), t + beat / 2, beat * 0.3, 0.16, 700);
          // Sparkly arpeggio running up and down the chord.
          for (let s = 0; s < 4; s++) {
            const pattern = [0, 1, 2, 1];
            note(ctx, comp, 'triangle', midi(chord[pattern[s]] + 12), t + (s * beat) / 4, beat / 4, 0.08);
          }
        }
        // Soft chord pad held for the whole bar.
        for (const n of chord) note(ctx, comp, 'sawtooth', midi(n), barStart, 4 * beat, 0.025, 1500);
      }
    },
  },
};

export async function makeSound(name: string): Promise<string> {
  const s = SOUNDS[name];
  return URL.createObjectURL(await record(s.seconds, s.build));
}

// Turn recorded sound into a WAV file (16-bit, mono).
function toWav(buffer: AudioBuffer): Blob {
  const samples = buffer.getChannelData(0);
  const bytes = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(bytes);
  const text = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  text(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); text(8, 'WAVE');
  text(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, buffer.sampleRate, true); v.setUint32(28, buffer.sampleRate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  text(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, s * 0x7fff, true);
  }
  return new Blob([bytes], { type: 'audio/wav' });
}
