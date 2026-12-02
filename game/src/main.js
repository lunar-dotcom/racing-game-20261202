// Ember Circuit — entry point. Wires the screens (title, race, results),
// the fixed-step loop, menus, sound and the deterministic screenshot
// scenes (?shot=title|race|night|results&seed=n).
import { CARS, LAPS, STEP, TRACKS, VIEW_H, VIEW_W } from './config.js';
import { buildTrack } from './track.js';
import { Race } from './race.js';
import { SoundBank } from './audio.js';
import { Input, hitButton } from './input.js';
import {
  SCREEN_RACE,
  SCREEN_RESULTS,
  SCREEN_TITLE,
  createCamera,
  drawPaused,
  drawRace,
  drawResults,
  drawTitle,
  updateCamera,
} from './render.js';
import { aiInput } from './ai.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const input = new Input(canvas);
const sound = new SoundBank();

/** Everything the screens share: selections, built tracks, the live race. */
const game = {
  tracks: TRACKS.map((def, i) => buildTrack(def, 11 + i * 7)),
  selTrack: 0,
  selCar: 0,
  selMode: 'race',
  race: null,
  demoRace: null,
  demoCam: createCamera(),
  screen: SCREEN_TITLE,
  paused: false,
  shotMode: null,
  buttons: {
    race: { x: 420, y: 206, w: 200, h: 52, label: 'RACE — 3 LAPS' },
    time: { x: 660, y: 206, w: 200, h: 52, label: 'TIME ATTACK' },
    again: { x: 440, y: 620, w: 180, h: 52, label: 'RACE AGAIN' },
    change: { x: 660, y: 620, w: 180, h: 52, label: 'CHANGE TRACK' },
  },
  trackCards: [0, 1, 2].map((i) => ({ x: 110 + i * 360, y: 312, w: 340, h: 196, track: TRACKS[i] })),
  carCards: [0, 1, 2].map((i) => ({ x: 110 + i * 360, y: 572, w: 340, h: 148, car: CARS[i] })),
  cam: createCamera(),
};
Object.defineProperty(game, 'track', { get() { return game.tracks[game.selTrack]; } });
Object.defineProperty(game, 'carDef', { get() { return CARS[game.selCar]; } });

/** The title screen's live demo race (AI drives all six cars). */
game.rebuildDemo = function rebuildDemo() {
  const demo = new Race(game.track, game.carDef, 'race', 3);
  demo.demo = true;
  game.demoRace = demo;
  game.demoCam.x = demo.player.x;
  game.demoCam.y = demo.player.y;
  game.demoCam.zoom = 1;
};

game.demoInput = function demoInput() {
  const race = game.demoRace;
  return aiInput(race.player, race.track, race.cars, race.player, STEP);
};

/** Start a race with the current track / car / mode selection. */
game.startRace = function startRace(seed = 7) {
  game.race = new Race(game.track, game.carDef, game.selMode, seed);
  game.screen = SCREEN_RACE;
  game.paused = false;
  game.cam.x = game.race.player.x;
  game.cam.y = game.race.player.y;
  game.cam.zoom = 1;
  sound.unlock();
};

game.toTitle = function toTitle() {
  game.screen = SCREEN_TITLE;
  game.race = null;
  game.paused = false;
  game.rebuildDemo();
};

game.rebuildDemo();

// ---- screenshot scenes: ?shot=title|race|night|results&seed=n ----
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
if (shotName) {
  game.shotMode = shotName;
  const seed = Number.parseInt(params.get('seed') || '11', 10) || 11;
  const staged = stageShot(shotName, game);
  game.screen = staged.screen;
  if (game.race) {
    game.cam.x = game.race.player.x;
    game.cam.y = game.race.player.y;
  }
  if (game.demoRace) {
    game.demoCam.x = game.demoRace.player.x;
    game.demoCam.y = game.demoRace.player.y;
  }
}

// Test hook: play-tests and the screenshot driver read the live state here.
window.__ember = {
  game,
  get screen() { return game.screen; },
  get race() { return game.race; },
  errors: [],
};
window.addEventListener('error', (e) => window.__ember.errors.push(String(e.message)));

function handleTitleInput() {
  const click = input.clicked;
  if (click) {
    if (hitButton(game.buttons.race, click)) {
      game.selMode = 'race';
      game.startRace();
      return;
    }
    if (hitButton(game.buttons.time, click)) {
      game.selMode = 'time';
      game.startRace();
      return;
    }
    game.trackCards.forEach((card, i) => {
      if (hitButton(card, click)) {
        game.selTrack = i;
        game.rebuildDemo();
      }
    });
    game.carCards.forEach((card, i) => {
      if (hitButton(card, click)) game.selCar = i;
    });
  }
  if (input.wasPressed('Enter')) game.startRace();
  if (input.wasPressed('Digit1') || input.wasPressed('Digit2') || input.wasPressed('Digit3')) {
    game.selTrack = Number(input.pressed.has('Digit1') ? 0 : input.pressed.has('Digit2') ? 1 : 2);
    game.rebuildDemo();
  }
  if (input.wasPressed('KeyC')) game.selCar = (game.selCar + 1) % CARS.length;
  if (input.wasPressed('ArrowLeft')) {
    game.selTrack = (game.selTrack + TRACKS.length - 1) % TRACKS.length;
    game.rebuildDemo();
  }
  if (input.wasPressed('ArrowRight')) {
    game.selTrack = (game.selTrack + 1) % TRACKS.length;
    game.rebuildDemo();
  }
  if (input.wasPressed('KeyT')) game.selMode = game.selMode === 'race' ? 'time' : 'race';
}

function handleRaceInput() {
  if (input.wasPressed('KeyP') || input.wasPressed('Escape')) {
    game.paused = !game.paused;
    return;
  }
  if (input.wasPressed('KeyR')) {
    game.startRace();
    return;
  }
  if (input.wasPressed('KeyT')) {
    game.toTitle();
    return;
  }
  if (input.wasPressed('KeyM')) sound.toggleMute();
}

function handleResultsInput() {
  const click = input.clicked;
  if (click) {
    if (hitButton(game.buttons.again, click)) {
      game.startRace();
      return;
    }
    if (hitButton(game.buttons.change, click)) {
      game.toTitle();
      return;
    }
  }
  if (input.wasPressed('KeyR') || input.wasPressed('Enter')) game.startRace();
  if (input.wasPressed('KeyT')) game.toTitle();
}

// ---- fixed-step main loop ----
let last = performance.now();
let acc = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;

  sound.unlock();
  if (input.wasPressed('KeyM') && game.screen !== SCREEN_RACE) sound.toggleMute();

  if (game.shotMode) {
    // Screenshot scene: the staged frame, rendered as-is, never advanced.
    render(now);
    input.endFrame();
    return;
  }

  if (game.screen === SCREEN_TITLE) {
    handleTitleInput();
    acc += dt;
    while (acc >= STEP && game.demoRace) {
      game.demoRace.step(game.demoInput(), STEP);
      acc -= STEP;
    }
    if (game.demoRace) updateCamera(game.demoCam, game.demoRace, dt);
  } else if (game.screen === SCREEN_RACE) {
    handleRaceInput();
    // The input handlers can switch screens mid-frame (R restarts, T goes
    // to the title): only step the race while still on it.
    if (game.screen === SCREEN_RACE && game.race && !game.paused) {
      acc += dt;
      let guard = 0;
      while (acc >= STEP && guard < 12) {
        game.race.step(input.drive(), STEP);
        acc -= STEP;
        guard += 1;
        for (const ev of game.race.events) handleRaceEvent(ev);
      }
      if (guard >= 12) acc = 0;
      updateCamera(game.cam, game.race, dt);
      const p = game.race.player;
      sound.updateEngine(Math.min(1, Math.abs(p.speed) / p.def.topSpeed), p.drifting, game.race.phase !== 'finished');
      if (game.race.phase === 'finished' || game.race.player.finished) {
        saveBestTime();
        game.screen = SCREEN_RESULTS;
      }
    }
  } else if (game.screen === SCREEN_RESULTS) {
    handleResultsInput();
  }

  render(now);
  updateStatus();
  input.endFrame();
}

function handleRaceEvent(ev) {
  if (ev.type === 'count') sound.countdownTick(ev.final);
  else if (ev.type === 'pad') sound.chime();
  else if (ev.type === 'can') sound.chime();
  else if (ev.type === 'oil') sound.thud();
  else if (ev.type === 'scrape') sound.thud();
  else if (ev.type === 'lap') sound.beep(1046, 0.18, 'triangle', 0.14);
  else if (ev.type === 'finish') sound.fanfare();
}

function saveBestTime() {
  try {
    const key = `ember-best-${game.race.track.def.id}-${game.race.mode}`;
    const prev = Number(window.localStorage.getItem(key) || '0');
    const t = game.race.player.finishTime;
    if (t > 0 && (prev === 0 || t < prev)) window.localStorage.setItem(key, String(t));
  } catch {
    // Storage unavailable (private mode): best times just do not persist.
  }
}

function render(now) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (game.screen === SCREEN_TITLE) {
    drawTitle(ctx, game, now);
  } else if (game.screen === SCREEN_RACE) {
    drawRace(ctx, game.race, game.cam, now);
    if (game.paused) drawPaused(ctx);
  } else if (game.screen === SCREEN_RESULTS) {
    drawResults(ctx, game);
  }
}

function updateStatus() {
  if (!statusEl) return;
  if (game.screen === SCREEN_RACE && game.race) {
    const p = game.race.player;
    statusEl.textContent = `Lap ${Math.min(p.lap, LAPS)} of ${LAPS}, position ${p.place} of ${game.race.cars.length}, ${Math.round(Math.abs(p.speed) * 0.55)} kilometres per hour.`;
  } else if (game.screen === SCREEN_RESULTS) {
    statusEl.textContent = 'Race complete. Results are shown.';
  } else {
    statusEl.textContent = 'Ember Circuit title screen. Choose a circuit and a car, then race.';
  }
}

requestAnimationFrame(frame);
