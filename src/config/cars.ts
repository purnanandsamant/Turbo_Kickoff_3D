// =============================================================
//  CARS
//  To add a new car, copy one of the entries below, give it a new
//  id and name, and change its stats. That's it!
//
//  Stats are multipliers around 1.0. Keep them between 0.85 and 1.15
//  so no car is unbeatable.
// =============================================================

export interface CarConfig {
  id: string;
  name: string;
  look: string;    // a short description shown in the garage
  model?: string;  // file in public/models/cars/ (leave out to use a built-in shape)
  speed: number;   // top speed
  turning: number; // how fast it steers
  weight: number;  // heavier cars push others around more but speed up slower
}

export const CARS: CarConfig[] = [
  { id: 'bolt',   name: 'Bolt',   look: 'Low sports car, wedge nose',  speed: 1.12, turning: 1.0,  weight: 0.9 },
  { id: 'brick',  name: 'Brick',  look: 'Boxy van, wide bumper',       speed: 0.88, turning: 0.88, weight: 1.15 },
  { id: 'dune',   name: 'Dune',   look: 'Off-road buggy, big wheels',  speed: 1.0,  turning: 1.12, weight: 0.9 },
  { id: 'comet',  name: 'Comet',  look: 'Futuristic racer with fins',  speed: 1.1,  turning: 1.1,  weight: 0.88 },
  { id: 'rumble', name: 'Rumble', look: 'Monster truck',               speed: 0.9,  turning: 1.0,  weight: 1.15 },
  { id: 'taxi',   name: 'Taxi',   look: 'Classic city taxi',           speed: 1.0,  turning: 1.0,  weight: 1.0 },
];

// ---- Paint colors ----
export const PAINT_COLORS = [
  { id: 'red',    name: 'Red',    hex: '#e8383d' },
  { id: 'orange', name: 'Orange', hex: '#ff8a1f' },
  { id: 'yellow', name: 'Yellow', hex: '#ffd23f' },
  { id: 'green',  name: 'Green',  hex: '#3cc35a' },
  { id: 'teal',   name: 'Teal',   hex: '#1fc7b6' },
  { id: 'blue',   name: 'Blue',   hex: '#2f7bff' },
  { id: 'purple', name: 'Purple', hex: '#9b5cff' },
  { id: 'pink',   name: 'Pink',   hex: '#ff6fb5' },
];

export const DEFAULT_PAINT = { player1: 'blue', player2: 'orange' };

// ---- Boost trails and goal explosions ----
export const BOOST_TRAILS = ['Fire', 'Rainbow', 'Lightning', 'Bubbles'];
export const GOAL_EXPLOSIONS = ['Confetti', 'Fireworks', 'Stars'];
