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
};

// ---- Match rules ----
export const MATCH = {
  lengthSeconds: 180,         // 120, 180 or 300 (2, 3 or 5 minutes)
  goalsToWin: 0,              // 0 = play the clock. Set to 5 for "first to 5 goals" (no clock).
  countdownSeconds: 3,        // the 3-2-1 before each kickoff
  goalCelebrationSeconds: 2.5, // cheering after a goal, before the replay
};

// ---- Match lengths to choose from on the mode select screen ----
// seconds = play the clock; goalsToWin = first to that many goals (no clock).
export const MATCH_LENGTHS = [
  { id: '2min', name: '2 minutes', seconds: 120, goalsToWin: 0 },
  { id: '3min', name: '3 minutes', seconds: 180, goalsToWin: 0 },
  { id: '5min', name: '5 minutes', seconds: 300, goalsToWin: 0 },
  { id: 'first5', name: 'First to 5 goals', seconds: 0, goalsToWin: 5 },
];

// ---- Extra "oomph" when a car hits the ball ----
export const BALL_HITS = {
  speedBonus: 0.35, // extra push for every unit of car speed
  boostBonus: 10,   // extra push if the car is boosting
  lift: 0.35,       // how much the hit pops the ball upward (0 = flat)
};

// ---- Car body size (every car uses the same physics box) ----
export const CAR = {
  length: 4,
  width: 2.2,
  height: 1.2,
  mass: 4, // multiplied by each car's weight stat in cars.ts
};

// ---- How cars drive ----
export const DRIVING = {
  maxSpeed: 30,         // top speed without boost
  reverseSpeed: 15,     // top speed going backward
  acceleration: 40,     // how quickly cars speed up
  braking: 70,          // how quickly cars stop when you press reverse
  coastSlowdown: 8,     // how quickly cars slow down when you let go
  turnRate: 2.8,        // how fast cars turn (radians per second)
  grip: 12,             // how hard tires stop sideways sliding (bigger = grippier)
  handbrakeGrip: 1.5,   // grip while holding handbrake (low = drifty)
  handbrakeTurn: 1.5,   // handbrake makes you turn this much sharper
  jumpSpeed: 11,        // upward speed of a jump
  flipSpin: 12,         // how fast the flip spins (radians per second)
  flipPush: 12,         // how much the flip pushes you in its direction
  flipWindow: 1.2,      // seconds after jumping when a second press flips
  airLeveling: 4,       // how strongly cars turn wheels-down in the air
  uprightDelay: 1.5,    // seconds stuck on roof/side before flipping back
};

// ---- Boost ----
export const BOOST = {
  start: 33,          // boost meter at kickoff (0-100)
  max: 100,
  drainPerSecond: 33, // how fast boosting uses the meter
  refillPerSecond: 4, // slow refill when not boosting
  acceleration: 40,   // extra push while boosting
  maxSpeed: 45,       // top speed while boosting
};

// ---- Boost pads on the field ----
export const BOOST_PADS = {
  amount: 25,   // how much boost a pad gives
  cooldown: 4,  // seconds before a used pad lights up again
  radius: 2.2,  // how close you have to drive
  color: '#ffcf33',
  positions: [  // [x, z] spots on the field
    [0, -22], [0, 22],
    [-28, -14], [-28, 14], [28, -14], [28, 14],
    [-42, 0], [42, 0],
  ] as [number, number][],
};

// ---- Where everything starts at kickoff ----
export const KICKOFF = {
  carDistance: 30, // how far from the center each car starts
  ballHeight: 6,   // the ball drops in from this height during the countdown
};

// ---- Cameras ----
export const CAMERA = {
  distance: 11,      // how far behind the car
  height: 4.5,       // how high above the car
  lookAhead: 4,      // look a little in front of the car
  turnSmoothing: 6,  // how quickly the camera swings around behind the car
  heightSmoothing: 5,
  fov: 70,           // field of view (how wide the camera sees)
  boostFov: 80,      // wider while boosting, to feel faster
  shake: true,       // set to false to turn off camera shake
  shakeAmount: 0.7,  // how far the camera jiggles on a big hit
  introSeconds: 4,   // stadium fly-over before the first kickoff
};

// ---- Glow and screen effects ----
export const BLOOM = {
  strength: 0.7,   // how strong the glow is
  radius: 0.45,    // how far the glow spreads
  threshold: 1.0,  // only things brighter than this glow
  vignette: 0.6,   // darker corners (0 = off, 1 = strong)
};

// ---- Goal celebration ----
export const CELEBRATION = {
  slowMotionSeconds: 0.5, // real seconds of slow motion right after a goal
  slowMotionSpeed: 0.25,  // how slow (0.25 = a quarter of normal speed)
  replaySeconds: 3,       // length of the goal replay
};

// ---- Sound volumes (0 = silent, 1 = loudest) ----
export const AUDIO = {
  music: 0.5,
  effects: 0.8,
  crowd: 0.6,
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
  glassHeight: 10, // how high the see-through wall panels go
  leftGoalColor: '#2f7bff',  // blue team defends the left goal (-X)
  rightGoalColor: '#ff8a1f', // orange team defends the right goal (+X)
};
