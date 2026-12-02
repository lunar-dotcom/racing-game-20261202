// Race state: grid, countdown, laps, timing, positions, ghost recording
// for Time Attack, and the results table. One fixed step at a time.
import { LAPS, STEP } from './config.js';
import { createCar, separateCars, stepCar } from './physics.js';
import { aiInput } from './ai.js';
import { mulberry32 } from './random.js';

export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

/**
 * Build a race. `mode` is 'race' (3 laps vs 5 rivals) or 'time' (solo
 * time attack with a ghost of your best lap). `seed` fixes the rivals'
 * lanes and jitter so screenshot scenes are deterministic.
 */
export class Race {
  constructor(track, carDef, mode, seed = 7) {
    this.track = track;
    this.carDef = carDef;
    this.mode = mode;
    this.seed = seed;
    this.random = mulberry32(seed * 101 + 5);
    this.cars = [];
    this.phase = PHASE_COUNTDOWN;
    this.countdown = 3.0;
    this.countTick = 4;
    this.time = 0;
    this.events = [];
    this.skids = [];
    this.particles = [];
    this.message = '';
    this.messageT = 0;
    this.ghost = null; // best-lap recording: [{t, x, y, angle}]
    this.ghostSamples = [];
    this.lapStartTime = 0;
    this.finishedCount = 0;
    this.results = [];
    this.demo = false; // title-screen attract mode: AI drives everyone
    this.buildGrid();
  }

  buildGrid() {
    const track = this.track;
    const lanes = [-26, 26, -26, 26, -26, 26];
    const backs = [46, 46, 92, 92, 138, 138];
    const defs = [this.carDef];
    // Rivals get slightly varied machines.
    const rivalDefs = [
      { ...this.carDef, topSpeed: this.carDef.topSpeed * 0.985, accel: this.carDef.accel * 1.02 },
      { ...this.carDef, topSpeed: this.carDef.topSpeed * 0.97, accel: this.carDef.accel * 0.99 },
      { ...this.carDef, topSpeed: this.carDef.topSpeed * 1.0, accel: this.carDef.accel * 1.0 },
      { ...this.carDef, topSpeed: this.carDef.topSpeed * 0.96, accel: this.carDef.accel * 1.04 },
      { ...this.carDef, topSpeed: this.carDef.topSpeed * 0.975, accel: this.carDef.accel * 0.97 },
    ];
    const names = ['Mira Sol', 'Kade Volt', 'Juno Park', 'Rex Marlowe', 'Ivy Chen'];
    const colors = ['#e5484d', '#2f9e44', '#1971c2', '#f08c00', '#9c36b5'];
    const accents = ['#7a1d20', '#14532d', '#0b3d66', '#7a4a00', '#4a1259'];
    const grid = [];
    grid.push(createCar(this.carDef, track, backs[0], lanes[0], 'You', this.carDef.color, this.carDef.accent, true));
    for (let i = 0; i < 5; i += 1) {
      grid.push(createCar(rivalDefs[i], track, backs[i + 1], lanes[i + 1], names[i], colors[i], accents[i], false));
    }
    // Shuffle the grid order a little so the player does not always start last.
    if (this.mode === 'race') {
      const order = [0, 1, 2, 3, 4, 5];
      for (let i = order.length - 1; i > 0; i -= 1) {
        const j = Math.floor(this.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      // Player keeps a mid-grid slot.
      const playerSlot = order.indexOf(0);
      if (playerSlot < 2) {
        const swapWith = order[2 + Math.floor(this.random() * 3)];
        order[order.indexOf(swapWith)] = 0;
        order[playerSlot] = swapWith;
      }
      const placed = order.map((gi, slot) => {
        const car = grid[gi];
        const lane = lanes[slot];
        const back = backs[slot];
        const p = this.trackPoint(back, lane);
        car.x = p.x;
        car.y = p.y;
        car.s = back;
        car.prevS = car.s;
        car.lane = lane * 0.6;
        car.lanePhase = this.random() * Math.PI * 2;
        car.angle = p.angle;
        return car;
      });
      this.cars = placed;
    } else {
      const car = grid[0];
      const p = this.trackPoint(46, 0);
      car.x = p.x;
      car.y = p.y;
      car.s = 46;
      car.prevS = car.s;
      car.lane = 0;
      car.lanePhase = 0;
      car.angle = p.angle;
      this.cars = [car];
    }
    this.player = this.cars.find((c) => c.isPlayer);
    this.updatePlaces();
  }

  trackPoint(s, lateral) {
    const len = this.track.length;
    const d = ((s % len) + len) % len;
    const idx = Math.floor((d / len) * this.track.count) % this.track.count;
    const next = (idx + 1) % this.track.count;
    const angle = Math.atan2(this.track.ys[next] - this.track.ys[idx], this.track.xs[next] - this.track.xs[idx]);
    return { x: this.track.xs[idx] + -Math.sin(angle) * lateral, y: this.track.ys[idx] + Math.cos(angle) * lateral, angle };
  }

  get playerFinished() {
    return this.player.finished;
  }

  /** One fixed step. `input` is the player's controls; AI drives the rest. */
  step(input, dt = STEP) {
    this.events.length = 0;
    if (this.phase === PHASE_COUNTDOWN) {
      this.countdown -= dt;
      const tick = Math.ceil(this.countdown);
      if (tick !== this.countTick && tick > 0) {
        this.countTick = tick;
        this.events.push({ type: 'count', final: false });
      }
      if (this.countdown <= 0.6 && this.countTick !== 0) {
        this.countTick = 0;
        this.events.push({ type: 'count', final: true });
      }
      if (this.countdown <= 0) {
        this.phase = PHASE_RACING;
        this.time = 0;
        this.lapStartTime = 0;
        for (const car of this.cars) {
          car.lapStart = 0;
          car.lap = 1;
        }
        this.showMessage('GO!', 0.9);
      }
      return;
    }
    if (this.phase !== PHASE_RACING) return;
    this.time += dt;

    for (const car of this.cars) {
      if (car.finished) continue;
      const ctrl = car.isPlayer && !this.demo
        ? input
        : aiInput(car, this.track, this.cars, this.player, dt);
      const beforeLap = car.lap;
      stepCar(car, ctrl, dt, this.track, this.events);
      // Lap timing.
      if (car.lap > beforeLap && car.lap > 1) {
        const lapTime = this.time - car.lapStart;
        car.lapTimes.push(lapTime);
        car.lastLap = lapTime;
        if (lapTime < car.bestLap) car.bestLap = lapTime;
        car.lapStart = this.time;
        if (car.isPlayer) {
          if (this.mode === 'time') this.recordGhostLap(lapTime);
          if (car.lap === LAPS) this.showMessage('FINAL LAP', 1.6);
          else if (car.lap <= LAPS) this.showMessage(`LAP ${car.lap}`, 1.2);
          this.events.push({ type: 'lap', car, lapTime });
        }
        if (car.lap > LAPS) this.finishCar(car);
      }
      if (car.isPlayer && this.mode === 'time' && !car.finished) {
        this.ghostSamples.push({ t: this.time - car.lapStart, x: car.x, y: car.y, angle: car.angle });
      }
    }

    // Car-to-car collisions.
    for (let i = 0; i < this.cars.length; i += 1) {
      for (let j = i + 1; j < this.cars.length; j += 1) {
        separateCars(this.cars[i], this.cars[j]);
      }
    }

    // Nitro cans respawn.
    for (const can of this.track.nitros) {
      if (can.taken > 0) can.taken -= dt;
    }

    // Skid marks and particles.
    for (const car of this.cars) {
      if (car.drifting) {
        this.skids.push({ x: car.x, y: car.y, angle: car.angle, life: 1 });
        if (this.skids.length > 420) this.skids.splice(0, this.skids.length - 420);
        if (Math.random() < 0.5) {
          this.particles.push({ x: car.x, y: car.y, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40, life: 0.7, size: 5 + Math.random() * 7, color: 'smoke' });
        }
      }
      if (car.scrape > 0 && Math.random() < 0.6) {
        this.particles.push({ x: car.x, y: car.y, vx: (Math.random() - 0.5) * 120, vy: (Math.random() - 0.5) * 120, life: 0.4, size: 2 + Math.random() * 2, color: 'spark' });
      }
      if (car.offTrack && car.speed > 150 && Math.random() < 0.4) {
        this.particles.push({ x: car.x, y: car.y, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30, life: 0.6, size: 4 + Math.random() * 5, color: 'dust' });
      }
    }
    for (const s of this.skids) s.life -= dt * 0.12;
    this.skids = this.skids.filter((s) => s.life > 0);
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    if (this.messageT > 0) this.messageT -= dt;
    this.updatePlaces();

    // Race over when the player finishes (rivals keep their order by progress).
    if (this.player.finished && this.phase === PHASE_RACING) {
      this.phase = PHASE_FINISHED;
      this.events.push({ type: 'finish' });
    }
  }

  recordGhostLap(lapTime) {
    if (!this.ghost || lapTime < this.ghost.best) {
      this.ghost = { best: lapTime, samples: this.ghostSamples.slice() };
    }
    this.ghostSamples = [];
  }

  /** Ghost car position at the current lap time, or null. */
  ghostAt() {
    if (!this.ghost) return null;
    const t = this.time - this.player.lapStart;
    const samples = this.ghost.samples;
    if (samples.length < 2) return null;
    let lo = 0;
    let hi = samples.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (samples[mid].t <= t) lo = mid;
      else hi = mid;
    }
    const a = samples[lo];
    const b = samples[Math.min(lo + 1, samples.length - 1)];
    const f = b.t > a.t ? Math.min(1, (t - a.t) / (b.t - a.t)) : 0;
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, angle: a.angle + (b.angle - a.angle) * f };
  }

  finishCar(car) {
    car.finished = true;
    car.finishTime = this.time;
    this.finishedCount += 1;
    this.results.push({ name: car.name, color: car.color, time: this.time, bestLap: car.bestLap, isPlayer: car.isPlayer });
    if (car.isPlayer) this.showMessage('FINISH!', 2.2);
  }

  updatePlaces() {
    const sorted = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    sorted.forEach((car, i) => {
      car.place = i + 1;
      car.gap = car === sorted[0] ? 0 : sorted[0].progress - car.progress;
    });
  }

  showMessage(text, dur) {
    this.message = text;
    this.messageT = dur;
  }

  /** Final standings, best first, with gaps to the winner. */
  standings() {
    const done = this.results.slice();
    const racing = this.cars.filter((c) => !c.finished).sort((a, b) => b.progress - a.progress);
    const rows = done.map((r) => ({ ...r }));
    for (const car of racing) {
      rows.push({ name: car.name, color: car.color, time: null, bestLap: car.bestLap, isPlayer: car.isPlayer, progress: car.progress, lap: car.lap });
    }
    return rows;
  }
}
