// Drawing only: the world's state and the current screen in, pixels out. The whole
// 1280x720 circuit is on screen at once, scaled to fit the window and centred. The track
// is drawn as a thick asphalt polyline with red-white curbs, a chequered start line, boost
// pads and oil slicks on it, trees and tyre stacks on the grass, then the cars, then the
// HUD (lap, speed, position, times) or a panel for the screen the game is on.

import { CAR, FIELD, FONT, LAPS, PALETTE, ROAD_HALF } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 620, top: 150, line: 34, bottom: 76 };

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function formatMs(ms) {
  if (!ms || ms <= 0) return '--:--.---';
  const total = Math.floor(ms);
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const lapLabel = cachedLabel('LAP ');
  const speedLabel = cachedLabel('');
  const posLabel = cachedLabel('');
  const timeLabel = cachedLabel('');
  const lastLabel = cachedLabel('LAST ');
  const bestLabel = cachedLabel('BEST ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function tracePath(points, close) {
    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) context.lineTo(points[i].x, points[i].y);
    if (close) context.closePath();
  }

  function drawGrass(state) {
    context.fillStyle = PALETTE.grass;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Mown stripes across the infield, for depth.
    context.fillStyle = PALETTE.grassDark;
    for (let y = 0; y < FIELD.height; y += 96) {
      context.fillRect(0, y, FIELD.width, 48);
    }
  }

  function drawTrack(state) {
    const track = state.track;
    // Curb ring: a wider stroke under the asphalt, in curb colours by dash.
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.strokeStyle = PALETTE.curbRed;
    context.lineWidth = ROAD_HALF * 2 + 12;
    tracePath(track.points, true);
    context.stroke();
    context.strokeStyle = PALETTE.curbWhite;
    context.setLineDash([26, 26]);
    context.lineWidth = ROAD_HALF * 2 + 12;
    tracePath(track.points, true);
    context.stroke();
    context.setLineDash([]);
    // Asphalt.
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = ROAD_HALF * 2;
    tracePath(track.points, true);
    context.stroke();
    // Centre dashes.
    context.strokeStyle = 'rgba(232, 230, 223, 0.55)';
    context.setLineDash([18, 30]);
    context.lineWidth = 4;
    tracePath(track.points, true);
    context.stroke();
    context.setLineDash([]);
  }

  function drawStartLine(state) {
    const track = state.track;
    const p = track.points[0];
    const h = track.headings[0];
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    const cell = 13;
    for (let row = -3; row < 3; row += 1) {
      for (let col = -4; col < 4; col += 1) {
        const even = (row + col) % 2 === 0;
        context.fillStyle = even ? PALETTE.startLine : '#20242c';
        const cx = p.x + Math.cos(h) * (row + 0.5) * cell + nx * (col + 0.5) * cell;
        const cy = p.y + Math.sin(h) * (row + 0.5) * cell + ny * (col + 0.5) * cell;
        context.save();
        context.translate(cx, cy);
        context.rotate(h);
        context.fillRect(-cell / 2, -cell / 2, cell, cell);
        context.restore();
      }
    }
  }

  function drawPadsAndSlicks(state) {
    for (const pad of state.boostPads) {
      context.fillStyle = PALETTE.boost;
      context.beginPath();
      context.arc(pad.x, pad.y, 30, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#0e1420';
      context.font = `bold 26px ${FONT}`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText('»', pad.x, pad.y + 1);
    }
    for (const slick of state.oilSlicks) {
      context.fillStyle = PALETTE.oil;
      context.beginPath();
      context.ellipse(slick.x, slick.y, 30, 20, 0.4, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = 'rgba(255, 255, 255, 0.25)';
      context.beginPath();
      context.ellipse(slick.x - 8, slick.y - 6, 10, 5, 0.4, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawScenery(state) {
    for (const tree of state.trees) {
      context.fillStyle = PALETTE.tree;
      context.beginPath();
      context.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.treeTop;
      context.beginPath();
      context.arc(tree.x - 2, tree.y - 2, tree.r * 0.7, 0, Math.PI * 2);
      context.fill();
    }
    for (const stack of state.stacks) {
      context.fillStyle = '#20242c';
      context.beginPath();
      context.arc(stack.x, stack.y, stack.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#e8e6df';
      context.beginPath();
      context.arc(stack.x, stack.y, stack.r * 0.45, 0, Math.PI * 2);
      context.fill();
    }
    // Grandstand on the start straight's outside.
    const track = state.track;
    const p = track.points[Math.floor(track.total * 0.06)];
    const h = track.headings[Math.floor(track.total * 0.06)];
    context.save();
    context.translate(p.x - Math.sin(h) * (ROAD_HALF + 58), p.y + Math.cos(h) * (ROAD_HALF + 58));
    context.rotate(h);
    context.fillStyle = PALETTE.stand;
    context.fillRect(-70, -18, 140, 36);
    context.fillStyle = PALETTE.standRoof;
    context.fillRect(-76, -26, 152, 12);
    context.fillStyle = PALETTE.text;
    context.font = `bold 15px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('SUNSET RIDGE', 0, 2);
    context.restore();
  }

  function drawCar(car) {
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.angle);
    // Shadow.
    context.fillStyle = 'rgba(0, 0, 0, 0.35)';
    context.fillRect(-CAR.length / 2 + 3, -CAR.width / 2 + 4, CAR.length, CAR.width);
    // Body.
    context.fillStyle = car.color;
    context.beginPath();
    const l = CAR.length / 2;
    const w = CAR.width / 2;
    context.moveTo(l, 0);
    context.lineTo(l * 0.55, -w);
    context.lineTo(-l * 0.7, -w);
    context.lineTo(-l, -w * 0.6);
    context.lineTo(-l, w * 0.6);
    context.lineTo(-l * 0.7, w);
    context.lineTo(l * 0.55, w);
    context.closePath();
    context.fill();
    // Cabin and nose stripe.
    context.fillStyle = 'rgba(14, 20, 32, 0.85)';
    context.fillRect(-2, -w * 0.62, 12, w * 1.24);
    context.fillStyle = 'rgba(255, 255, 255, 0.85)';
    context.fillRect(l * 0.62, -3, 6, 6);
    // Boost flame.
    if (car.boost > 0) {
      context.fillStyle = '#7df3ff';
      context.beginPath();
      context.moveTo(-l, -5);
      context.lineTo(-l - 14 - Math.random() * 10, 0);
      context.lineTo(-l, 5);
      context.closePath();
      context.fill();
    }
    context.restore();
    // Name tag above the car.
    context.font = `bold 13px ${FONT}`;
    context.fillStyle = PALETTE.text;
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    context.fillText(car.isPlayer ? 'YOU' : car.name, car.x, car.y - CAR.width - 6);
  }

  function drawHud(state) {
    const player = state.cars[0];
    const kmh = Math.round(player.speed * 0.45);
    // Top-left: lap and race time.
    context.textBaseline = 'alphabetic';
    text(lapLabel(`${Math.min(player.lap, LAPS)}/${LAPS}`), 24, 46, 30, PALETTE.text, 'left');
    text(timeLabel(formatMs(player.totalMs)), 24, 78, 20, PALETTE.muted, 'left');
    // Top-centre: position, big.
    text(posLabel(ordinal(player.position)), FIELD.width / 2, 58, 44, player.position === 1 ? PALETTE.gold : PALETTE.text, 'center');
    text('POSITION', FIELD.width / 2, 84, 15, PALETTE.muted, 'center');
    // Top-right: speed.
    text(speedLabel(String(kmh)), FIELD.width - 24, 58, 44, PALETTE.text, 'right');
    text('KM/H', FIELD.width - 24, 84, 15, PALETTE.muted, 'right');
    // Bottom-left: last and best lap.
    text(lastLabel(formatMs(player.lastLapMs)), 24, FIELD.height - 44, 18, PALETTE.muted, 'left');
    text(bestLabel(formatMs(player.bestLapMs)), 24, FIELD.height - 18, 18, PALETTE.muted, 'left');
    // Bottom-right: off-road warning / boost indicator (only while still racing).
    if (!player.finished) {
      if (player.boost > 0) text('BOOST!', FIELD.width - 24, FIELD.height - 18, 20, PALETTE.boost, 'right');
      else if (player.offroad) text('OFF TRACK — SLOW', FIELD.width - 24, FIELD.height - 18, 20, PALETTE.curbRed, 'right');
    }
    // Position tower on the right edge.
    const ranked = [...state.cars].sort((a, b) => a.position - b.position);
    ranked.forEach((car, i) => {
      const y = 130 + i * 26;
      context.fillStyle = car.color;
      context.fillRect(FIELD.width - 108, y - 14, 14, 14);
      context.font = `15px ${FONT}`;
      context.fillStyle = PALETTE.text;
      context.textAlign = 'left';
      context.fillText(`${car.position}  ${car.name}`, FIELD.width - 88, y);
    });
  }

  function drawCountdown(number) {
    const label = number > 0 ? String(number) : 'GO!';
    context.font = `bold 120px ${FONT}`;
    context.fillStyle = number > 0 ? PALETTE.gold : '#7dff8a';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(label, FIELD.width / 2, FIELD.height / 2 - 40);
  }

  function drawPanel(title, lines, prompt, dim = true) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    if (dim) {
      context.fillStyle = 'rgba(14, 20, 32, 0.82)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 48, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 40, 24, PALETTE.gold, 'center');
  }

  function resultsLines(state) {
    const ranked = [...state.cars].sort((a, b) => a.position - b.position);
    const lines = ranked.map((car) => {
      const time = car.finished ? formatMs(car.finishMs) : `LAP ${Math.min(car.lap, LAPS)}/${LAPS}`;
      const best = car.bestLapMs ? `  ·  best ${formatMs(car.bestLapMs)}` : '';
      return `${car.position}. ${car.name} — ${time}${best}`;
    });
    lines.push('');
    lines.push(`Your best lap: ${formatMs(state.cars[0].bestLapMs)}`);
    return lines;
  }

  /** Paint one frame: the circuit, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, countdownNumber) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawGrass(state);
    drawTrack(state);
    drawStartLine(state);
    drawPadsAndSlicks(state);
    drawScenery(state);
    for (const car of state.cars) drawCar(car);
    if (screen === SCREEN_TITLE) {
      drawPanel(
        'Sunset Ridge Rush',
        ['Three laps. Three rivals. One chequered flag.', 'Brake early for the hairpin. Ride the blue boost pads.', 'Dodge the oil slicks — grass is slow.', 'Steer ← → or A D · Accelerate ↑ or W · Brake ↓ or S', 'Handbrake Space · Pause P · Restart R'],
        'Press Space or click to start',
        false,
      );
      return;
    }
    drawHud(state);
    if (screen === SCREEN_COUNTDOWN) drawCountdown(countdownNumber);
    else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The race will wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const player = state.cars[0];
      const title = player.position === 1 ? 'You win!' : `Finished ${ordinal(player.position)}`;
      drawPanel(title, resultsLines(state), 'Press Space or click to race again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, formatMs };
}
