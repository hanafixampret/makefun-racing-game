// The screenshot scenes behind ?shot=start|play|end. Each one plays the real race forward
// from a fresh world for a fixed amount of time, the player's car driven by the same
// racing-line autopilot the rivals use, so the frame is what a real race looks like and
// the same seed always gives the same frame.

import { STEP } from './config.js';
import { EVENT_FINISH } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 24;
const END_LIMIT_SECONDS = 600;

/** Steer the player's car like a rival: aim at a point ahead on the centreline. */
function autopilot(world) {
  const car = world.state.cars[0];
  const track = world.state.track;
  // Off the road, aim at a near point instead, so the car steers back onto the asphalt.
  const look = car.offroad ? 4 : Math.floor(10 + car.speed * 0.03);
  const target = track.points[(car.sample + look) % track.total];
  const want = Math.atan2(target.y - car.y, target.x - car.x);
  let d = want - car.angle;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, d * 2.2));
  // Brake for the sharpest corner in the next stretch, so the car slows before a
  // hairpin instead of sliding across the infield.
  let worstCurve = 0;
  for (let k = 8; k < 70; k += 1) {
    const c = track.curve[(car.sample + k) % track.total];
    if (c > worstCurve) worstCurve = c;
  }
  const cornerSpeed = Math.max(140, 520 - worstCurve * 320);
  const cap = car.offroad ? Math.min(520, cornerSpeed, 220) : Math.min(520, cornerSpeed);
  return {
    steer,
    throttle: car.speed < cap,
    brake: car.speed > cap + 60,
    drift: false,
  };
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return
 * the screen to draw over it and the best time to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    // Hold the cars on the grid under the title panel.
    world.state.countdown = 0;
    world.state.running = true;
    return { screen: SCREEN_TITLE, best: 0 };
  }
  world.state.countdown = 0;
  world.state.running = true;
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  let events = 0;
  for (let index = 0; index < limit / STEP; index += 1) {
    events = world.step(STEP, autopilot(world));
    if (name === 'end' && events & EVENT_FINISH) break;
    if (name === 'end' && world.state.raceOver) break;
  }
  const over = world.state.raceOver || world.state.playerFinished;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.cars[0].bestLapMs };
}
