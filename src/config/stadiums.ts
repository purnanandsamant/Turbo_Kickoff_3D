// =============================================================
//  STADIUMS
//  To add a new stadium, copy an entry and change its settings.
//  Colors are written like '#ff8800' (red, green, blue).
// =============================================================

export interface StadiumConfig {
  id: string;
  name: string;
  description: string;

  sky: { top: string; bottom: string; stars: boolean };
  fog: { color: string; near: number; far: number };

  // The field: 'grass' has mowed stripes, 'snow' is sparkly white,
  // 'grid' is a dark floor with glowing lines.
  field: { pattern: 'grass' | 'snow' | 'grid'; color: string; stripeColor: string };
  outsideColor: string;  // ground around the field
  lineColor: string;     // painted lines
  lineGlow: number;      // 1 = plain paint, bigger = glowing lines
  wallBandColor: string;
  standColor: string;    // seats in the stands

  // Lights. Intensity is brightness; 'exposure' brightens or darkens everything.
  sun: { color: string; intensity: number; position: [number, number, number] };
  skyLight: { sky: string; ground: string; intensity: number };
  exposure: number;
  lightTowers: boolean;  // four tall floodlight towers in the corners

  props: 'trees' | 'pines' | 'skyscrapers' | 'none'; // scenery around the stands
  special: 'birds' | 'fireworks' | 'snow' | 'neonPulse';
  ambient: 'park' | 'night' | 'wind' | 'neon';        // background sound

  grip: number;          // 1 = normal, lower = slippery cars
}

export const STADIUMS: StadiumConfig[] = [
  {
    id: 'sunny', name: 'Sunny Park', description: 'Green grass, blue sky, birds overhead',
    sky: { top: '#3f8fe0', bottom: '#cfe9ff', stars: false },
    fog: { color: '#cfe9ff', near: 120, far: 320 },
    field: { pattern: 'grass', color: '#4caf50', stripeColor: '#43a047' },
    outsideColor: '#3b7d3e', lineColor: '#f5f5f5', lineGlow: 1, wallBandColor: '#2f5f8f', standColor: '#3d6ea8',
    sun: { color: '#fff4dd', intensity: 2.2, position: [30, 60, 25] },
    skyLight: { sky: '#bfe0ff', ground: '#4a6b3a', intensity: 0.9 },
    exposure: 1.0, lightTowers: false,
    props: 'trees', special: 'birds', ambient: 'park', grip: 1.0,
  },
  {
    id: 'night', name: 'Night Lights', description: 'Floodlights, starry sky, fireworks after goals',
    sky: { top: '#050816', bottom: '#1b2550', stars: true },
    fog: { color: '#10173a', near: 110, far: 300 },
    field: { pattern: 'grass', color: '#2f8a3a', stripeColor: '#2a7c34' },
    outsideColor: '#16301b', lineColor: '#f0f0f0', lineGlow: 1, wallBandColor: '#1e2a4a', standColor: '#26324f',
    sun: { color: '#dfe8ff', intensity: 1.8, position: [-35, 70, 30] },
    skyLight: { sky: '#3a4a80', ground: '#101820', intensity: 0.6 },
    exposure: 1.0, lightTowers: true,
    props: 'none', special: 'fireworks', ambient: 'night', grip: 1.0,
  },
  {
    id: 'snow', name: 'Snow Bowl', description: 'Snowy field and pine trees. Slippery!',
    sky: { top: '#8fa4b8', bottom: '#e3ebf2', stars: false },
    fog: { color: '#dfe7ee', near: 70, far: 220 },
    field: { pattern: 'snow', color: '#eef4f8', stripeColor: '#e2ebf2' },
    outsideColor: '#dde6ee', lineColor: '#3b6fd8', lineGlow: 1, wallBandColor: '#5a6f86', standColor: '#6f8296',
    sun: { color: '#e6efff', intensity: 1.3, position: [20, 50, -30] },
    skyLight: { sky: '#dfe9f5', ground: '#9aa9b8', intensity: 0.9 },
    exposure: 0.95, lightTowers: false,
    props: 'pines', special: 'snow', ambient: 'wind', grip: 0.8,
  },
  {
    id: 'neon', name: 'Neon City', description: 'Glowing grid floor that pulses to the music',
    sky: { top: '#05010f', bottom: '#2a0b4a', stars: true },
    fog: { color: '#1a0b33', near: 100, far: 280 },
    field: { pattern: 'grid', color: '#140a26', stripeColor: '#22f3ff' },
    outsideColor: '#0b0618', lineColor: '#ff3df2', lineGlow: 4, wallBandColor: '#3a1066', standColor: '#2a1450',
    sun: { color: '#b48cff', intensity: 1.4, position: [0, 60, 40] },
    skyLight: { sky: '#7a3cff', ground: '#0a0420', intensity: 0.7 },
    exposure: 1.0, lightTowers: false,
    props: 'skyscrapers', special: 'neonPulse', ambient: 'neon', grip: 1.0,
  },
];
