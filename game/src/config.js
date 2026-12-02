// Every tuning number, colour and circuit point in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size. Sunset Ridge is one closed loop: a fast top straight, a downhill S, a
// tight hairpin at the bottom, and a sweeping final corner back onto the start straight.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in a race. */
export const LAPS = 3;

/** How many cars race, player included. */
export const CAR_COUNT = 4;

/** The circuit's centreline, in order, as a closed Catmull-Rom loop. */
export const TRACK_POINTS = [
  { x: 250, y: 130 },
  { x: 520, y: 100 },
  { x: 820, y: 110 },
  { x: 1030, y: 170 },
  { x: 1105, y: 350 },
  { x: 990, y: 510 },
  { x: 770, y: 575 },
  { x: 705, y: 430 },
  { x: 520, y: 465 },
  { x: 430, y: 595 },
  { x: 235, y: 575 },
  { x: 150, y: 380 },
];

/** Half the road's width, in pixels. */
export const ROAD_HALF = 52;

/** How many samples the spline is cut into (one sample is about 4 px of road). */
export const TRACK_SAMPLES = 1024;

/** Fractions of a lap where the boost pads sit (0 is the start line). */
export const BOOST_SPOTS = [0.22, 0.68];

/** Fractions of a lap where the oil slicks sit. */
export const OIL_SPOTS = [0.42, 0.88];

/** Player and rival handling. Speeds are px/s; the HUD shows km/h at 0.45 per px/s. */
export const CAR = {
  length: 34,
  width: 18,
  accel: 420,
  brake: 620,
  reverseMax: 160,
  maxSpeed: 520,
  boostSpeed: 700,
  grip: 8.0,
  offroadGrip: 3.2,
  offroadDrag: 1.6,
  steer: 3.4,
  driftSteer: 4.2,
  spinTime: 0.9,
};

/** The three rivals: name, colour, top speed and cornering nerve (higher = later braking). */
export const RIVALS = [
  { name: 'VEX', color: '#2dd4bf', topSpeed: 486, nerve: 0.92, wobble: 0.05 },
  { name: 'NOVA', color: '#a78bfa', topSpeed: 472, nerve: 0.86, wobble: 0.09 },
  { name: 'PIP', color: '#a3e635', topSpeed: 458, nerve: 0.8, wobble: 0.13 },
];

export const PLAYER = { name: 'YOU', color: '#ff7a1a' };

/** Where the best race time is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-ridge-rush.best-ms';

export const PALETTE = {
  backdrop: '#0e1420',
  grass: '#2c5d33',
  grassDark: '#26522c',
  asphalt: '#3a3f47',
  asphaltEdge: '#2c3038',
  curbRed: '#d43d2f',
  curbWhite: '#e8e6df',
  startLine: '#f5f2ea',
  boost: '#38e1ff',
  oil: '#14161c',
  tree: '#1d4023',
  treeTop: '#3f7d46',
  stand: '#7c5a2e',
  standRoof: '#b8452f',
  panel: '#171d29',
  panelEdge: '#2b3547',
  text: '#f2f4f7',
  muted: '#9aa5b5',
  gold: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
