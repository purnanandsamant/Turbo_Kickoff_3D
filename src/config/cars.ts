// =============================================================
//  CARS, PAINT, BOOST TRAILS AND GOAL EXPLOSIONS
//  To add a new car, copy one of the entries in CARS, give it a new
//  id and name, and change its stats and shape. That's it!
//
//  Stats are multipliers around 1.0. Keep them between 0.85 and 1.15
//  so no car is unbeatable.
// =============================================================

// Optional decorations a car can have.
export type CarExtra =
  | 'spoiler'     // wing on the back
  | 'fins'        // two tall tail fins
  | 'stripe'      // racing stripe down the middle
  | 'checker'     // checkered band along the sides
  | 'taxiSign'    // glowing sign on the roof
  | 'bullBar'     // big chunky front bumper
  | 'rollCage'    // open-top frame instead of a cabin
  | 'roofLights'  // row of lights on the roof
  | 'exhausts';   // twin pipes out the back

// The shape of a car's model. (Every car uses the same physics box,
// so changing the shape is just for looks.)
export interface CarLook {
  bodyLength: number;
  bodyWidth: number;
  bodyHeight: number;
  noseDrop: number;     // 0 = boxy front, up to about 0.6 = wedge nose
  cabinLength: number;  // 0 = no cabin
  cabinHeight: number;
  cabinOffset: number;  // move the cabin forward (+) or back (-)
  cabinSlope: number;   // 0 = upright windshield, 1 = very sloped
  wheelRadius: number;
  wheelWidth: number;
  rideHeight: number;   // gap between the ground and the bottom of the body
  extras: CarExtra[];
}

export interface CarConfig {
  id: string;
  name: string;
  description: string; // shown in the garage
  speed: number;       // top speed
  turning: number;     // how fast it steers
  weight: number;      // heavier cars push others around more but speed up slower
  look: CarLook;
}

export const CARS: CarConfig[] = [
  {
    id: 'bolt', name: 'Bolt', description: 'Low sports car, wedge nose',
    speed: 1.12, turning: 1.0, weight: 0.9,
    look: {
      bodyLength: 4.2, bodyWidth: 2.1, bodyHeight: 0.6, noseDrop: 0.5,
      cabinLength: 1.6, cabinHeight: 0.5, cabinOffset: -0.4, cabinSlope: 0.8,
      wheelRadius: 0.45, wheelWidth: 0.4, rideHeight: 0.25, extras: ['spoiler', 'stripe'],
    },
  },
  {
    id: 'brick', name: 'Brick', description: 'Boxy van, wide bumper',
    speed: 0.88, turning: 0.88, weight: 1.15,
    look: {
      bodyLength: 4.2, bodyWidth: 2.3, bodyHeight: 1.0, noseDrop: 0.1,
      cabinLength: 3.0, cabinHeight: 0.75, cabinOffset: -0.45, cabinSlope: 0.15,
      wheelRadius: 0.45, wheelWidth: 0.45, rideHeight: 0.3, extras: ['bullBar'],
    },
  },
  {
    id: 'dune', name: 'Dune', description: 'Off-road buggy, big wheels',
    speed: 1.0, turning: 1.12, weight: 0.9,
    look: {
      bodyLength: 3.6, bodyWidth: 1.8, bodyHeight: 0.5, noseDrop: 0.3,
      cabinLength: 0, cabinHeight: 0, cabinOffset: 0, cabinSlope: 0,
      wheelRadius: 0.7, wheelWidth: 0.6, rideHeight: 0.55, extras: ['rollCage', 'roofLights'],
    },
  },
  {
    id: 'comet', name: 'Comet', description: 'Futuristic racer with fins',
    speed: 1.1, turning: 1.1, weight: 0.88,
    look: {
      bodyLength: 4.4, bodyWidth: 2.0, bodyHeight: 0.5, noseDrop: 0.6,
      cabinLength: 1.4, cabinHeight: 0.45, cabinOffset: -0.5, cabinSlope: 1,
      wheelRadius: 0.45, wheelWidth: 0.4, rideHeight: 0.2, extras: ['fins', 'exhausts'],
    },
  },
  {
    id: 'rumble', name: 'Rumble', description: 'Monster truck',
    speed: 0.9, turning: 1.0, weight: 1.15,
    look: {
      bodyLength: 3.8, bodyWidth: 2.2, bodyHeight: 0.75, noseDrop: 0.15,
      cabinLength: 1.6, cabinHeight: 0.65, cabinOffset: -0.3, cabinSlope: 0.3,
      wheelRadius: 0.9, wheelWidth: 0.75, rideHeight: 1.0, extras: ['bullBar', 'roofLights'],
    },
  },
  {
    id: 'taxi', name: 'Taxi', description: 'Classic city taxi',
    speed: 1.0, turning: 1.0, weight: 1.0,
    look: {
      bodyLength: 4.2, bodyWidth: 2.1, bodyHeight: 0.7, noseDrop: 0.2,
      cabinLength: 2.0, cabinHeight: 0.6, cabinOffset: -0.2, cabinSlope: 0.5,
      wheelRadius: 0.45, wheelWidth: 0.4, rideHeight: 0.3, extras: ['taxiSign', 'checker'],
    },
  },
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

// ---- Boost trails ----
// Each trail is a stream of glowing dots that shoot out the back of the car.
export interface TrailStyle {
  id: string;
  name: string;
  startColor: string;  // color when a dot is born...
  endColor: string;    // ...and when it fades away
  rainbow?: boolean;   // ignore the colors and cycle through the rainbow
  size: number;        // starting size of each dot
  endSize: number;     // size when it disappears
  life: number;        // seconds each dot lives
  rate: number;        // dots per second
  spread: number;      // how wide the stream is
  speed: number;       // how fast dots fly backward
  rise: number;        // upward drift (negative = sink)
  jitter: number;      // random zig-zag (for lightning)
  glow: boolean;       // true = bright glowing dots, false = see-through (bubbles)
}

export const BOOST_TRAILS: TrailStyle[] = [
  { id: 'fire', name: 'Fire', startColor: '#ffd25a', endColor: '#ff2a0a',
    size: 1.1, endSize: 0.2, life: 0.35, rate: 90, spread: 0.25, speed: 8, rise: 1, jitter: 0, glow: true },
  { id: 'rainbow', name: 'Rainbow', startColor: '#ffffff', endColor: '#ffffff', rainbow: true,
    size: 0.7, endSize: 0.35, life: 0.6, rate: 60, spread: 0.2, speed: 6, rise: 0, jitter: 0, glow: true },
  { id: 'lightning', name: 'Lightning', startColor: '#ffffff', endColor: '#3fa9ff',
    size: 0.7, endSize: 0.1, life: 0.22, rate: 130, spread: 0.1, speed: 10, rise: 0, jitter: 7, glow: true },
  { id: 'bubbles', name: 'Bubbles', startColor: '#e8fbff', endColor: '#8fd6ff',
    size: 0.45, endSize: 0.9, life: 1.0, rate: 40, spread: 0.4, speed: 3, rise: 3, jitter: 0.5, glow: false },
];

// ---- Goal explosions (the effects themselves arrive in Milestone 6) ----
export const GOAL_EXPLOSIONS = [
  { id: 'confetti', name: 'Confetti' },
  { id: 'fireworks', name: 'Fireworks' },
  { id: 'stars', name: 'Stars' },
];

// ---- What each player starts with the very first time ----
export const DEFAULT_LOADOUTS = [
  { car: 'bolt', paint: 'blue', trail: 'fire', explosion: 'confetti' },
  { car: 'rumble', paint: 'orange', trail: 'lightning', explosion: 'fireworks' },
];
