// Screenshot scenes for ?shot=<name>&seed=<n>: each one plays the real
// rules forward from a fresh race for a fixed number of steps, steered by
// the same AI that drives the rivals, so every frame is what a real game
// looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { Race, PHASE_FINISHED } from './race.js';
import { SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';
import { aiInput } from './ai.js';

const RACE_SECONDS = 24;
const NIGHT_SECONDS = 31;
const END_SECONDS = 150;

/**
 * Stage the named scene on `game` (which holds the built tracks and the
 * current selections) and return the screen to draw. The scene runs the
 * full simulation: countdown, AI rivals, boost pads, drift and laps.
 */
export function stageShot(name, game) {
  if (name === 'title') {
    game.selTrack = 0;
    game.selCar = 0;
    game.selMode = 'race';
    game.rebuildDemo();
    for (let i = 0; i < 60 / STEP; i += 1) game.demoRace.step(game.demoInput(), STEP);
    return { screen: SCREEN_TITLE };
  }
  if (name === 'night') {
    game.selTrack = 2;
    game.selCar = 1;
    game.selMode = 'race';
    game.startRace(11);
    const race = game.race;
    for (let i = 0; i < NIGHT_SECONDS / STEP; i += 1) {
      race.step(aiInput(race.player, race.track, race.cars, race.player, STEP), STEP);
      if (race.phase === PHASE_FINISHED) break;
    }
    return { screen: SCREEN_RACE };
  }
  if (name === 'results') {
    game.selTrack = 0;
    game.selCar = 2;
    game.selMode = 'race';
    game.startRace(11);
    const race = game.race;
    for (let i = 0; i < END_SECONDS / STEP; i += 1) {
      race.step(aiInput(race.player, race.track, race.cars, race.player, STEP), STEP);
      if (race.phase === PHASE_FINISHED) break;
    }
    // If the autopilot did not finish in time, force the table: the scene
    // is a results screen, so every car gets a recorded finish.
    if (race.phase !== PHASE_FINISHED) {
      for (const car of race.cars) {
        if (!car.finished) race.finishCar(car);
      }
      race.phase = PHASE_FINISHED;
    }
    return { screen: SCREEN_RESULTS };
  }
  // Default: 'race' — mid-race on Ember Loop, field bunched together.
  game.selTrack = 0;
  game.selCar = 0;
  game.selMode = 'race';
  game.startRace(11);
  const race = game.race;
  for (let i = 0; i < RACE_SECONDS / STEP; i += 1) {
    race.step(aiInput(race.player, race.track, race.cars, race.player, STEP), STEP);
    if (race.phase === PHASE_FINISHED) break;
  }
  return { screen: SCREEN_RACE };
}
