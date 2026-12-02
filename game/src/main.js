// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, countdown, play, paused and race over.
//
// ?seed=N fixes the race. ?shot=start|play|end (with &seed=N) stages that scene instead of
// running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BOOST, EVENT_FINISH, EVENT_LAP, EVENT_SPIN } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastCountdown = 4;

  function readBest() {
    try {
      return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
    } catch {
      return 0;
    }
  }

  function saveBest(value) {
    try {
      window.localStorage.setItem(BEST_KEY, String(value));
    } catch {
      // Storage can be off (private windows): the best time then lasts this visit only.
    }
  }

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    lastCountdown = 4;
    screen = SCREEN_COUNTDOWN;
    announce('Race starting. Three, two, one, go.');
  }

  function endRace() {
    screen = SCREEN_OVER;
    audio.engine(0);
    audio.finish();
    const player = world.state.cars[0];
    if (player.finished && player.finishMs > 0 && (best === 0 || player.finishMs < best)) {
      best = player.finishMs;
      saveBest(best);
    }
    announce(`Race over. You finished ${player.position}.`);
  }

  function playerControl() {
    return {
      steer: input.steer(),
      throttle: input.throttle(),
      brake: input.brake(),
      drift: input.handbrake(),
    };
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) audio.setMuted(!audio.isMuted());
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_OVER || screen === SCREEN_COUNTDOWN)) {
      startRace();
      return;
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startRace();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN) {
        screen = SCREEN_PAUSED;
        audio.engine(0);
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Racing.');
      }
    }
  }

  function step() {
    if (screen === SCREEN_COUNTDOWN) {
      const before = Math.ceil(world.state.countdown);
      world.step(STEP, playerControl());
      const after = Math.ceil(world.state.countdown);
      if (after !== before && after >= 0) audio.countdown(after === 0);
      if (world.state.running) screen = SCREEN_PLAY;
      return;
    }
    const events = world.step(STEP, playerControl());
    if (events & EVENT_LAP) {
      audio.lap();
      announce(`Lap ${world.state.cars[0].lap} of 3.`);
    }
    if (events & EVENT_BOOST) announce('Boost!');
    if (events & EVENT_SPIN) announce('Oil slick! You spun.');
    if (events & EVENT_FINISH) endRace();
    else if (world.state.raceOver && screen === SCREEN_PLAY) endRace();
    audio.engine(Math.min(1, world.state.cars[0].speed / 520));
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const countdownNumber = screen === SCREEN_COUNTDOWN ? Math.ceil(world.state.countdown) : 0;
    renderer.draw(world.state, screen, best, countdownNumber);
  }

  // Leaving the tab pauses a running race rather than letting rivals drive unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN)) {
      screen = SCREEN_PAUSED;
      audio.engine(0);
      announce('Paused.');
    }
  });

  announce('Sunset Ridge Rush. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
