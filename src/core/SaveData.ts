import { BOOST_TRAILS, CARS, DEFAULT_LOADOUTS, GOAL_EXPLOSIONS, PAINT_COLORS } from '../config/cars';
import { MATCH_LENGTHS } from '../config/game';
import { STADIUMS } from '../config/stadiums';
import type { PlayMode } from '../ui/screens/ModeSelect';

// Remembers each player's choices between visits, using the browser's
// localStorage. Only game choices are stored - no personal data.

export interface Loadout {
  car: string;
  paint: string;
  trail: string;
  explosion: string;
}

export interface SaveState {
  loadouts: Loadout[];
  matchLength: string;
  stadium: string;
  mode: PlayMode;
}

const KEY = 'turbo-kickoff-3d/save';

export function loadSave(): SaveState {
  const fallback: SaveState = {
    loadouts: DEFAULT_LOADOUTS.map((l) => ({ ...l })),
    matchLength: '3min',
    stadium: 'sunny',
    mode: 'two',
  };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fallback;
    const data = JSON.parse(raw) as Partial<SaveState>;
    // Only keep values that still exist in the config (a car might have been removed).
    const loadouts = fallback.loadouts.map((def, i) => {
      const saved = data.loadouts?.[i] ?? def;
      return {
        car: pick(saved.car, CARS, def.car),
        paint: pick(saved.paint, PAINT_COLORS, def.paint),
        trail: pick(saved.trail, BOOST_TRAILS, def.trail),
        explosion: pick(saved.explosion, GOAL_EXPLOSIONS, def.explosion),
      };
    });
    // Two players can't share a paint color.
    if (loadouts[0].paint === loadouts[1].paint) loadouts[1].paint = fallback.loadouts[1].paint;
    return {
      loadouts,
      matchLength: pick(data.matchLength, MATCH_LENGTHS, fallback.matchLength),
      stadium: pick(data.stadium, STADIUMS, fallback.stadium),
      mode: (['two', 'easy', 'medium', 'hard'] as PlayMode[]).includes(data.mode as PlayMode) ? data.mode! : fallback.mode,
    };
  } catch {
    return fallback; // storage blocked or data broken: just use the defaults
  }
}

export function writeSave(state: SaveState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage blocked (for example in a private window). The game still works.
  }
}

function pick(id: string | undefined, list: { id: string }[], fallback: string): string {
  return list.some((x) => x.id === id) ? id! : fallback;
}
