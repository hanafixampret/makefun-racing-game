// The race rules and state, with no drawing and no browser in it: the four cars, arcade
// physics with drift, the spline-following rivals, lap counting, boost pads, oil slicks and
// car-to-car bumps. step() advances one fixed step and returns what happened as bit flags,
// so the caller can react without the world knowing about screens or sound. Nothing here
// allocates after createWorld returns.

import { BOOST_SPOTS, CAR, CAR_COUNT, FIELD, LAPS, OIL_SPOTS, PLAYER, RIVALS } from './config.js';
import { buildTrack, lateralOffset, nearestSample, nearestSampleFull, offRoad } from './track.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_BUMP = 4;
export const EVENT_BOOST = 8;
export const EVENT_SPIN = 16;

const TWO_PI = Math.PI * 2;

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= TWO_PI;
  while (d < -Math.PI) d += TWO_PI;
  return d;
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function createWorld(random) {
  const track = buildTrack();
  const cars = [];
  for (let i = 0; i < CAR_COUNT; i += 1) {
    const rival = i === 0 ? null : RIVALS[i - 1];
    cars.push({
      isPlayer: i === 0,
      name: i === 0 ? PLAYER.name : rival.name,
      color: i === 0 ? PLAYER.color : rival.color,
      topSpeed: i === 0 ? CAR.maxSpeed : rival.topSpeed,
      nerve: i === 0 ? 1 : rival.nerve,
      wobble: i === 0 ? 0 : rival.wobble,
      x: 0, y: 0, angle: 0, vx: 0, vy: 0,
      speed: 0, sample: 0, progress: 0, lap: 1,
      boost: 0, spin: 0, offroad: false,
      lapStart: 0, lastLapMs: 0, bestLapMs: 0, totalMs: 0,
      finished: false, finishMs: 0, position: i + 1,
      boostCooldown: 0, oilCooldown: 0,
    });
  }
  const boostPads = BOOST_SPOTS.map((f) => ({ sample: Math.floor(f * track.total), x: 0, y: 0 }));
  const oilSlicks = OIL_SPOTS.map((f) => ({ sample: Math.floor(f * track.total), x: 0, y: 0 }));
  for (const pad of boostPads) {
    const p = track.points[pad.sample];
    pad.x = p.x;
    pad.y = p.y;
  }
  for (const slick of oilSlicks) {
    const p = track.points[slick.sample];
    slick.x = p.x;
    slick.y = p.y;
  }
  // A few trees and tyre stacks placed off the road for the renderer, seeded so they never move.
  const trees = [];
  const stacks = [];
  for (let i = 0; i < 46; i += 1) {
    const x = 40 + random() * 1200;
    const y = 40 + random() * 640;
    const near = nearestSample(track, x, y, 0);
    if (near.dist < 95) continue;
    if (random() < 0.72) trees.push({ x, y, r: 9 + random() * 7 });
    else stacks.push({ x, y, r: 8 + random() * 4 });
  }

  const state = {
    cars, track, boostPads, oilSlicks, trees, stacks,
    time: 0, countdown: 0, running: false, over: false,
    playerFinished: false, raceOver: false,
  };

  /** Line the cars up on the grid behind the start line, player at the back. */
  function reset() {
    state.time = 0;
    state.countdown = 3.6;
    state.running = false;
    state.over = false;
    state.playerFinished = false;
    state.raceOver = false;
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      // Grid slots just past the start line, staggered two abreast, player at the back.
      const ahead = 30 + i * 34;
      const side = i % 2 === 0 ? -24 : 24;
      const sample = Math.floor(ahead / (track.length / track.total)) % track.total;
      const p = track.points[sample];
      const h = track.headings[sample];
      car.x = p.x + Math.cos(h + Math.PI / 2) * side;
      car.y = p.y + Math.sin(h + Math.PI / 2) * side;
      car.angle = h;
      car.vx = 0;
      car.vy = 0;
      car.speed = 0;
      car.sample = sample;
      car._prevSample = sample;
      car.progress = track.lengths[sample];
      car.lap = 1;
      car.boost = 0;
      car.spin = 0;
      car.boostCooldown = 0;
      car.oilCooldown = 0;
      car.lapStart = 0;
      car.lastLapMs = 0;
      car.bestLapMs = 0;
      car.totalMs = 0;
      car.finished = false;
      car.finishMs = 0;
      car.position = i + 1;
    }
  }

  function driveAi(car, dt) {
    // Look ahead along the spline: further when fast, closer in the corners. Off the road,
    // aim at a near point instead, so the car steers back onto the asphalt.
    const look = car.offroad ? 4 : Math.floor(8 + car.speed * 0.03);
    const target = track.points[(car.sample + look) % track.total];
    const wobble = Math.sin(state.time * 0.7 + car.sample * 0.02) * car.wobble * 30;
    const tx = target.x + Math.cos(track.headings[(car.sample + look) % track.total] + Math.PI / 2) * wobble;
    const ty = target.y + Math.sin(track.headings[(car.sample + look) % track.total] + Math.PI / 2) * wobble;
    const want = Math.atan2(ty - car.y, tx - car.x);
    const steer = clamp(angleDiff(want, car.angle) * 2.2, -1, 1);
    // Brake for the corner ahead: the sharpest turn in the next stretch sets the target
    // speed, so the car slows before a hairpin instead of sliding across the infield.
    let worstCurve = 0;
    for (let k = 8; k < 70; k += 1) {
      const c = track.curve[(car.sample + k) % track.total];
      if (c > worstCurve) worstCurve = c;
    }
    const cornerSpeed = Math.max(140, 520 - worstCurve * 320);
    let targetSpeed = Math.min(car.topSpeed * car.nerve + 18, cornerSpeed);
    if (car.offroad) targetSpeed = Math.min(targetSpeed, 220);
    // A rival a long way behind the leader gets a little help to keep the field close.
    let leaderDist = 0;
    for (const other of cars) {
      const d = (other.lap - 1) * track.length + other.progress;
      if (d > leaderDist) leaderDist = d;
    }
    const gap = leaderDist - ((car.lap - 1) * track.length + car.progress);
    if (gap > 700) targetSpeed *= 1.06;
    if (gap < -700) targetSpeed *= 0.97;
    return { steer, throttle: car.speed < targetSpeed, brake: car.speed > targetSpeed + 60, drift: false };
  }

  function stepCar(car, control, dt) {
    if (car.finished) {
      // A finished car coasts gently to the pit straight and stops pushing.
      control = { steer: 0, throttle: false, brake: true, drift: false };
    }
    if (car.spin > 0) {
      car.spin = Math.max(0, car.spin - dt);
      car.angle += 7.5 * dt;
    } else {
      const steerRate = control.drift ? CAR.driftSteer : CAR.steer;
      const gripFactor = car.offroad ? 0.45 : 1;
      car.angle += control.steer * steerRate * gripFactor * clamp(car.speed / 160, -1, 1) * dt;
    }
    const forwardX = Math.cos(car.angle);
    const forwardY = Math.sin(car.angle);
    const forwardSpeed = car.vx * forwardX + car.vy * forwardY;
    if (control.throttle) {
      const cap = car.boost > 0 ? CAR.boostSpeed : car.topSpeed;
      if (forwardSpeed < cap) {
        car.vx += forwardX * CAR.accel * dt;
        car.vy += forwardY * CAR.accel * dt;
      }
    }
    if (control.brake) {
      if (forwardSpeed > 20) {
        car.vx -= forwardX * CAR.brake * dt;
        car.vy -= forwardY * CAR.brake * dt;
      } else if (car.isPlayer) {
        car.vx -= forwardX * CAR.accel * 0.5 * dt;
        car.vy -= forwardY * CAR.accel * 0.5 * dt;
      }
    }
    // Grip: bleed off sideways velocity, less of it on grass or while drifting.
    const rightX = -forwardY;
    const rightY = forwardX;
    const lateral = car.vx * rightX + car.vy * rightY;
    const grip = (control.drift ? CAR.grip * 0.35 : CAR.grip) * (car.offroad ? 0.5 : 1);
    const bleed = clamp(grip * dt, 0, 1);
    car.vx -= rightX * lateral * bleed;
    car.vy -= rightY * lateral * bleed;
    // Drag: rolling drag always, extra on grass.
    const drag = car.offroad ? CAR.offroadDrag : 0.35;
    car.vx -= car.vx * drag * dt * 0.4;
    car.vy -= car.vy * drag * dt * 0.4;
    car.x += car.vx * dt;
    car.y += car.vy * dt;
    // Stay inside the field: the whole circuit is on screen, so a car that slides off
    // the grass stops at the edge instead of driving out of view.
    const margin = 24;
    if (car.x < margin) { car.x = margin; if (car.vx < 0) car.vx = 0; }
    if (car.x > FIELD.width - margin) { car.x = FIELD.width - margin; if (car.vx > 0) car.vx = 0; }
    if (car.y < margin) { car.y = margin; if (car.vy < 0) car.vy = 0; }
    if (car.y > FIELD.height - margin) { car.y = FIELD.height - margin; if (car.vy > 0) car.vy = 0; }
    car.speed = Math.hypot(car.vx, car.vy);
    if (car.boost > 0) car.boost = Math.max(0, car.boost - dt);
    if (car.boostCooldown > 0) car.boostCooldown -= dt;
    if (car.oilCooldown > 0) car.oilCooldown -= dt;

    // Track progress: nearest sample near the last one; progress is the distance along
    // the loop from the start line, and the lap wrap is caught by the caller. If the car
    // cut a corner across the infield, the windowed search lags far behind, so re-acquire
    // over the whole loop whenever the windowed answer is far from the car.
    let found = nearestSample(track, car.x, car.y, car.sample);
    if (found.dist > 130) found = nearestSampleFull(track, car.x, car.y);
    car.sample = found.index;
    car.offroad = offRoad(track, car.sample, car.x, car.y);
    car.progress = track.lengths[car.sample];
  }

  function step(dt, playerControl) {
    let events = 0;
    if (state.countdown > 0) {
      state.countdown -= dt;
      if (state.countdown <= 0) {
        state.running = true;
        state.countdown = 0;
      }
      return events;
    }
    state.time += dt;
    for (const car of cars) {
      if (!car.finished) car.totalMs += dt * 1000;
    }
    // Drive every car.
    for (const car of cars) {
      const control = car.isPlayer ? playerControl : driveAi(car, dt);
      stepCar(car, control, dt);
    }
    // Lap bookkeeping, from the sample wrap each car made this step: the sample jumped
    // from the end of the loop back to the start, i.e. the car crossed the line. The car
    // must be near the line itself, so a re-acquired sample on the far side of a
    // corner-cut cannot count a lap the car never drove.
    for (const car of cars) {
      if (car.finished) continue;
      const nearLine = Math.hypot(car.x - track.points[0].x, car.y - track.points[0].y) < 100;
      if (nearLine && car.sample < 40 && car._prevSample > track.total - 40) {
        car.lap += 1;
        const lapMs = car.totalMs - car.lapStart;
        car.lastLapMs = lapMs;
        if (car.bestLapMs === 0 || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
        car.lapStart = car.totalMs;
        if (car.isPlayer) events |= EVENT_LAP;
        if (car.lap > LAPS) {
          car.finished = true;
          car.finishMs = car.totalMs;
          car.lap = LAPS;
          if (car.isPlayer) {
            events |= EVENT_FINISH;
            state.playerFinished = true;
          }
        }
      }
      car._prevSample = car.sample;
    }
    // Boost pads and oil slicks.
    for (const car of cars) {
      if (car.finished) continue;
      for (const pad of boostPads) {
        if (car.boostCooldown <= 0 && Math.hypot(car.x - pad.x, car.y - pad.y) < 46) {
          car.boost = 1.6;
          car.boostCooldown = 3;
          car.vx += Math.cos(car.angle) * 190;
          car.vy += Math.sin(car.angle) * 190;
          if (car.isPlayer) events |= EVENT_BOOST;
        }
      }
      for (const slick of oilSlicks) {
        if (car.oilCooldown <= 0 && car.spin <= 0 && Math.hypot(car.x - slick.x, car.y - slick.y) < 34) {
          car.spin = CAR.spinTime;
          car.oilCooldown = 4;
          car.vx *= 0.55;
          car.vy *= 0.55;
          if (car.isPlayer) events |= EVENT_SPIN;
        }
      }
    }
    // Car-to-car bumps: push apart, trade a little speed.
    for (let a = 0; a < cars.length; a += 1) {
      for (let b = a + 1; b < cars.length; b += 1) {
        const ca = cars[a];
        const cb = cars[b];
        const dx = cb.x - ca.x;
        const dy = cb.y - ca.y;
        const dist = Math.hypot(dx, dy);
        const min = CAR.length * 0.82;
        if (dist > 0.01 && dist < min) {
          const push = (min - dist) / 2;
          const nx = dx / dist;
          const ny = dy / dist;
          ca.x -= nx * push;
          ca.y -= ny * push;
          cb.x += nx * push;
          cb.y += ny * push;
          const along = (cb.vx - ca.vx) * nx + (cb.vy - ca.vy) * ny;
          if (along < 0) {
            ca.vx += nx * along * 0.4;
            ca.vy += ny * along * 0.4;
            cb.vx -= nx * along * 0.4;
            cb.vy -= ny * along * 0.4;
            if ((ca.isPlayer || cb.isPlayer) && Math.abs(along) > 120) events |= EVENT_BUMP;
          }
        }
      }
    }
    // Race position by total distance covered.
    const ranked = [...cars].sort((a, b) => {
      const da = (a.finished ? 1e9 - a.finishMs : (a.lap - 1) * track.length + a.progress);
      const db = (b.finished ? 1e9 - b.finishMs : (b.lap - 1) * track.length + b.progress);
      return db - da;
    });
    ranked.forEach((car, i) => {
      car.position = i + 1;
    });
    if (state.playerFinished && !state.raceOver) {
      // The race ends when every car is home, or 25 s after the player finished.
      const sinceFinish = state.time * 1000 - cars[0].finishMs;
      if (cars.every((c) => c.finished) || sinceFinish > 25000) {
        state.raceOver = true;
      }
    }
    return events;
  }

  reset();
  return { state, reset, step };
}
