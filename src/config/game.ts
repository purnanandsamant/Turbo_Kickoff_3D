// =============================================================
//  GAME SETTINGS
//  Change these numbers to change how the game plays!
//  Distances are in "units". A car is about 4 units long.
// =============================================================

// ---- The playing field ----
export const FIELD = {
  length: 100,        // from goal line to goal line (along X)
  width: 60,          // side wall to side wall (along Z)
  cornerRadius: 10,   // how round the corners are (bigger = rounder)
  cornerSegments: 6,  // how many flat pieces make up each round corner
  ceilingHeight: 30,  // invisible roof so the ball can't fly away
  wallThickness: 2,
};

// ---- The goals (one at each end) ----
export const GOAL = {
  width: 18,  // post to post
  height: 7,  // ground to crossbar
  depth: 6,   // how far back the net goes
};

// ---- The ball ----
export const BALL = {
  radius: 2.25,      // about 3x as tall as a car
  mass: 3,
  restitution: 0.75, // bounciness: 0 = no bounce, 1 = bounces forever
  friction: 0.5,
  airDrag: 0.15,     // slows the ball a little while it flies
  maxSpeed: 60,      // speed limit so the ball can't zip through walls
  dropHeight: 15,    // how high the ball starts at kickoff
};

// ---- Physics ----
export const PHYSICS = {
  gravity: -30,          // stronger than real life so things feel snappy
  stepsPerSecond: 60,    // physics updates per second (keep at 60)
  wallRestitution: 0.6,  // how bouncy the walls are
};

// ---- Colors of the arena while it is still plain gray ----
// (Milestone 6 replaces these with the stadium themes in stadiums.ts)
export const ARENA_LOOK = {
  fieldColor: '#7a7f87',
  lineColor: '#e8e8e8',
  outsideColor: '#4a4e55',
  wallBandColor: '#2f3640',
  skyColor: '#a9c6e8',
  leftGoalColor: '#2f7bff',  // blue team defends the left goal (-X)
  rightGoalColor: '#ff8a1f', // orange team defends the right goal (+X)
};
