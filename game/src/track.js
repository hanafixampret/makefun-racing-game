// The circuit: a closed Catmull-Rom spline through TRACK_POINTS, sampled into a flat
// polyline, with helpers the cars and the renderer share. Progress along the track is a
// sample index (0..TRACK_SAMPLES); a lap is one full wrap past the start line. No drawing
// and no browser in here, only geometry.

import { ROAD_HALF, TRACK_POINTS, TRACK_SAMPLES } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

/** Build the sampled centreline once: points, headings, curvature and cumulative length. */
export function buildTrack() {
  const count = TRACK_POINTS.length;
  const points = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = TRACK_POINTS[(i - 1 + count) % count];
    const p1 = TRACK_POINTS[i];
    const p2 = TRACK_POINTS[(i + 1) % count];
    const p3 = TRACK_POINTS[(i + 2) % count];
    const per = Math.floor(TRACK_SAMPLES / count);
    for (let s = 0; s < per; s += 1) points.push(catmullRom(p0, p1, p2, p3, s / per));
  }
  while (points.length < TRACK_SAMPLES) points.push(points[points.length - 1]);
  const total = points.length;
  const headings = new Array(total);
  const lengths = new Array(total + 1);
  lengths[0] = 0;
  for (let i = 0; i < total; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % total];
    headings[i] = Math.atan2(b.y - a.y, b.x - a.x);
    lengths[i + 1] = lengths[i] + Math.hypot(b.x - a.x, b.y - a.y);
  }
  // Curvature ahead: the heading change over the next stretch, for AI braking.
  const curve = new Array(total);
  for (let i = 0; i < total; i += 1) {
    let turn = 0;
    for (let k = 0; k < 24; k += 1) {
      let d = headings[(i + k + 1) % total] - headings[(i + k) % total];
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      turn += d;
    }
    curve[i] = Math.abs(turn);
  }
  return { points, headings, lengths, curve, total, length: lengths[total] };
}

/**
 * The sample nearest (x, y), searched only around `near` so a car can never jump across
 * the loop to the far side of the track. Returns { index, dist }.
 */
export function nearestSample(track, x, y, near) {
  const window = 48;
  let bestIndex = near;
  let bestDist = Infinity;
  for (let off = -window; off <= window; off += 1) {
    const i = (near + off + track.total) % track.total;
    const p = track.points[i];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestDist) {
      bestDist = d;
      bestIndex = i;
    }
  }
  return { index: bestIndex, dist: Math.sqrt(bestDist) };
}

/** The sample nearest (x, y) over the whole loop (a full search, for re-acquiring). */
export function nearestSampleFull(track, x, y) {
  let bestIndex = 0;
  let bestDist = Infinity;
  for (let i = 0; i < track.total; i += 1) {
    const p = track.points[i];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestDist) {
      bestDist = d;
      bestIndex = i;
    }
  }
  return { index: bestIndex, dist: Math.sqrt(bestDist) };
}

/** Signed distance from the centreline: negative is left of the driving direction. */
export function lateralOffset(track, index, x, y) {
  const p = track.points[index];
  const h = track.headings[index];
  return (x - p.x) * -Math.sin(h) + (y - p.y) * Math.cos(h);
}

/** True when (x, y) is off the asphalt (past the road edge). */
export function offRoad(track, index, x, y) {
  return Math.abs(lateralOffset(track, index, x, y)) > ROAD_HALF;
}
