// =============================================================
//  STADIUMS
//  To add a new stadium, copy an entry and change its settings.
//  (These are used from Milestone 6 onward.)
// =============================================================

export interface StadiumConfig {
  id: string;
  name: string;
  fieldColor: string;  // main grass / floor color
  skyColor: string;
  fogColor: string;
  sunColor: string;
  sunIntensity: number;
  grip: number;        // 1 = normal, lower = slippery
  special: string;     // the stadium's special touch
}

export const STADIUMS: StadiumConfig[] = [
  { id: 'sunny', name: 'Sunny Park',   fieldColor: '#4caf50', skyColor: '#87ceeb', fogColor: '#bfe3f5', sunColor: '#fff6e0', sunIntensity: 2.5, grip: 1.0,  special: 'Birds fly over, cheering crowd' },
  { id: 'night', name: 'Night Lights', fieldColor: '#2e7d32', skyColor: '#0b1026', fogColor: '#10173a', sunColor: '#c8d4ff', sunIntensity: 0.6, grip: 1.0,  special: 'Fireworks after goals' },
  { id: 'snow',  name: 'Snow Bowl',    fieldColor: '#e8f0f5', skyColor: '#b8c6d1', fogColor: '#d5dee6', sunColor: '#e0ecff', sunIntensity: 1.4, grip: 0.8,  special: 'Falling snow, slightly slippery cars' },
  { id: 'neon',  name: 'Neon City',    fieldColor: '#1a0f2e', skyColor: '#090414', fogColor: '#1a0b33', sunColor: '#b388ff', sunIntensity: 0.8, grip: 1.0,  special: 'Pulsing field lines to the music' },
];
