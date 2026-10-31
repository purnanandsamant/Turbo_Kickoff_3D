import { AUDIO, CAMERA } from '../config/game';
import { KeyLayout, PLAYER1_KEYS, PLAYER2_KEYS } from '../config/controls';

// Settings the player can change on the Settings screen. Saved in the
// browser's localStorage, so they're remembered next time.

export type Quality = 'low' | 'medium' | 'high';

export interface GameSettings {
  volumes: { music: number; effects: number; crowd: number };
  quality: Quality;
  keys: KeyLayout[];       // keyboard controls for Player 1 and Player 2
  shake: boolean;          // camera shake
  flash: boolean;          // white screen flash on goals
  slowMotion: boolean;     // slow motion on goals
}

const KEY = 'turbo-kickoff-3d/settings';

export function defaultKeys(): KeyLayout[] {
  return [PLAYER1_KEYS, PLAYER2_KEYS].map((l) => JSON.parse(JSON.stringify(l)));
}

export function defaultSettings(): GameSettings {
  return {
    volumes: { ...AUDIO },
    quality: 'medium',
    keys: defaultKeys(),
    shake: CAMERA.shake,
    flash: true,
    slowMotion: true,
  };
}

export function loadSettings(): GameSettings {
  const d = defaultSettings();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return d;
    const s = JSON.parse(raw) as Partial<GameSettings>;
    const vol = (v: unknown, fallback: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : fallback);
    return {
      volumes: {
        music: vol(s.volumes?.music, d.volumes.music),
        effects: vol(s.volumes?.effects, d.volumes.effects),
        crowd: vol(s.volumes?.crowd, d.volumes.crowd),
      },
      quality: s.quality === 'low' || s.quality === 'high' || s.quality === 'medium' ? s.quality : d.quality,
      keys: validKeys(s.keys) ? s.keys! : d.keys,
      shake: typeof s.shake === 'boolean' ? s.shake : d.shake,
      flash: typeof s.flash === 'boolean' ? s.flash : d.flash,
      slowMotion: typeof s.slowMotion === 'boolean' ? s.slowMotion : d.slowMotion,
    };
  } catch {
    return d; // storage blocked or broken: use the defaults
  }
}

export function writeSettings(s: GameSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Storage blocked (for example in a private window). The game still works.
  }
}

// Saved key layouts must have every action, each with a list of key names.
function validKeys(keys: unknown): keys is KeyLayout[] {
  if (!Array.isArray(keys) || keys.length !== 2) return false;
  const actions = Object.keys(PLAYER1_KEYS);
  return keys.every((l) => l && actions.every((a) => Array.isArray(l[a]) && l[a].every((k: unknown) => typeof k === 'string')));
}
