// Arcade car physics: a velocity vector split into forward and lateral
// parts each step, so drifting, oil and grass genuinely change how the
// car slides. Collisions with the track edge, boost pads, oil slicks and
// other cars are all handled here.
import { angleDiff, clamp } from './random.js';
import { nearestOnTrack } from './track.js';

export const CAR_W = 34;
export const CAR_H = 18;

/** A car on the grid. `def` is a CARS entry, `s` its arc position. */
export function createCar(def, track, s, lateral, name, color, accent, isPlayer) {
  const p = pointAtTrack(track, s);
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  return {
    def,
    name,
    color,
    accent,
    isPlayer: !!isPlayer,
    x: p.x + nx * lateral,
    y: p.y + ny * lateral,
    angle: p.angle,
    vx: 0,
    vy: 0,
    speed: 0,
    s,
    lap: 1,
    progress: 0,
    trackIndex: p.index,
    lane: lateral,
    drifting: false,
    offTrack: false,
    boostT: 0,
    nitro: 0.5,
    nitroActive: false,
    oilT: 0,
    padCooldown: 0,
    finished: false,
    finishTime: 0,
    lapStart: 0,
    lastLap: 0,
    bestLap: Infinity,
    lapTimes: [],
    wrongWayT: 0,
    wrongWay: false,
    prevS: s,
    skid: 0,
    scrape: 0,
    place: 0,
    gap: 0,
  };
}

function pointAtTrack(track, s) {
  const len = track.length;
  const d = ((s % len) + len) % len;
  const idx = Math.floor((d / len) * track.count) % track.count;
  const next = (idx + 1) % track.count;
  return {
    x: track.xs[idx],
    y: track.ys[idx],
    angle: Math.atan2(track.ys[next] - track.ys[idx], track.xs[next] - track.xs[idx]),
    index: idx,
  };
}

/**
 * Advance one car one fixed step. `input` is {throttle, brake, steer,
 * drift, nitro} in [-1, 1] / booleans. Returns events the race layer
 * turns into sound and particles: pad, oil, can, scrape, offroad.
 */
export function stepCar(car, input, dt, track, events) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  let vf = car.vx * fx + car.vy * fy;
  let vl = -car.vx * fy + car.vy * fx;

  const boosting = car.boostT > 0;
  if (car.boostT > 0) car.boostT -= dt;
  if (car.oilT > 0) car.oilT -= dt;
  if (car.padCooldown > 0) car.padCooldown -= dt;

  const top = car.def.topSpeed * (boosting ? 1.5 : 1) * (car.offTrack ? 0.55 : 1);
  const accel = car.def.accel * (boosting ? 1.9 : 1) * (car.offTrack ? 0.45 : 1);

  if (input.nitro && car.nitro > 0.05 && !car.nitroActive) {
    car.nitroActive = true;
    car.boostT = Math.max(car.boostT, 0.9);
  }
  if (car.nitroActive) {
    car.nitro -= dt * 0.55;
    if (car.nitro <= 0) {
      car.nitro = 0;
      car.nitroActive = false;
    }
  }

  if (input.throttle) vf += accel * dt;
  if (input.brake) {
    if (vf > 30) vf -= 780 * dt;
    else vf -= 260 * dt; // reverse
  }
  // Drag and rolling resistance.
  vf -= vf * 0.22 * dt;
  if (!input.throttle && !input.brake) vf -= vf * 0.35 * dt;
  vf = clamp(vf, -220, top);

  // Steering: stronger at moderate speed, but a slow car can still turn
  // (otherwise a car beached in the grass could never re-orient itself).
  // At very high speed the car understeers: it needs braking or a drift
  // to turn, so corners reward braking early instead of flat-out driving.
  const speedFactor = clamp(Math.abs(vf) / 240, 0.12, 1);
  const highSpeed = clamp((Math.abs(vf) - 420) / 300, 0, 1);
  const driftBonus = input.drift && Math.abs(vf) > 180 ? 1.65 : 1;
  const turnRate = car.def.turn * speedFactor * (1 - 0.45 * highSpeed) * driftBonus * (vf < 0 ? -1 : 1);
  car.angle += clamp(input.steer, -1, 1) * turnRate * dt;

  // Lateral grip: low while drifting, on oil, or off the road.
  let grip = car.def.grip;
  if (input.drift && Math.abs(vf) > 180) grip = 2.1;
  if (car.oilT > 0) grip = 1.1;
  if (car.offTrack) grip = 3.2;
  vl *= Math.exp(-grip * dt);
  car.drifting = input.drift && Math.abs(vf) > 200 && Math.abs(vl) > 60;

  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  car.vx = nfx * vf + -nfy * vl;
  car.vy = nfy * vf + nfx * vl;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);

  // Where am I on the track?
  const near = nearestOnTrack(track, car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  car.offTrack = near.dist > track.half + 4;
  const prevS = car.s;
  let ds = near.s - prevS;
  if (ds < -track.length / 2) ds += track.length;
  if (ds > track.length / 2) ds -= track.length;
  car.s = near.s;
  // Lap counting: crossing the start line forward.
  if (prevS > track.length * 0.85 && near.s < track.length * 0.15 && ds > 0) {
    car.lap += 1;
  } else if (prevS < track.length * 0.15 && near.s > track.length * 0.85 && ds < 0) {
    car.lap -= 1;
  }
  car.progress = (car.lap - 1) * track.length + car.s;

  // Wrong way: moving backwards along the track for a while.
  const forward = car.vx * Math.cos(near.angle) + car.vy * Math.sin(near.angle);
  if (forward < -40 && car.speed > 60) {
    car.wrongWayT += dt;
    car.wrongWay = car.wrongWayT > 0.8;
  } else {
    car.wrongWayT = 0;
    car.wrongWay = false;
  }

  // Soft wall beyond the run-off: push back, scrape speed off.
  if (near.dist > track.half + 30) {
    const push = near.dist - (track.half + 30);
    const ux = (near.x - car.x) / (near.dist || 1);
    const uy = (near.y - car.y) / (near.dist || 1);
    car.x += ux * push;
    car.y += uy * push;
    const vn = car.vx * ux + car.vy * uy;
    if (vn < 0) {
      car.vx -= ux * vn * 1.4;
      car.vy -= uy * vn * 1.4;
    }
    car.vx *= 0.995;
    car.vy *= 0.995;
    if (car.speed > 200 && events) events.push({ type: 'scrape', car });
    car.scrape = 1;
  } else {
    car.scrape = Math.max(0, car.scrape - dt * 3);
  }

  // Boost pads: a burst of speed.
  if (car.padCooldown <= 0) {
    for (const pad of track.pads) {
      const dx = car.x - pad.x;
      const dy = car.y - pad.y;
      if (dx * dx + dy * dy < 34 * 34) {
        car.boostT = Math.max(car.boostT, 1.15);
        car.padCooldown = 4;
        if (events) events.push({ type: 'pad', car });
        break;
      }
    }
  }
  // Oil slicks: the car slides.
  for (const oil of track.oils) {
    const dx = car.x - oil.x;
    const dy = car.y - oil.y;
    if (dx * dx + dy * dy < 30 * 30 && car.oilT <= 0) {
      car.oilT = 0.9;
      if (events) events.push({ type: 'oil', car });
      break;
    }
  }
  // Nitro cans: refill the boost meter.
  for (const can of track.nitros) {
    if (can.taken > 0) continue;
    const dx = car.x - can.x;
    const dy = car.y - can.y;
    if (dx * dx + dy * dy < 30 * 30) {
      can.taken = 8;
      car.nitro = Math.min(1, car.nitro + 0.45);
      if (events) events.push({ type: 'can', car });
      break;
    }
  }
  car.skid = car.drifting ? 1 : Math.max(0, car.skid - dt * 4);
  return car;
}

/** Push two overlapping cars apart (simple circle collision). Positional
 * separation plus an impulse only while the cars are closing, so a car
 * riding another's bumper is not ground to a halt by repeated damping. */
export function separateCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d2 = dx * dx + dy * dy;
  const min = 36;
  if (d2 >= min * min || d2 === 0) return;
  const d = Math.sqrt(d2);
  const push = (min - d) / 2;
  const ux = dx / d;
  const uy = dy / d;
  a.x -= ux * push;
  a.y -= uy * push;
  b.x += ux * push;
  b.y += uy * push;
  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const vn = rvx * ux + rvy * uy;
  if (vn < 0) {
    const imp = -vn * 0.5;
    a.vx -= ux * imp;
    a.vy -= uy * imp;
    b.vx += ux * imp;
    b.vy += uy * imp;
  }
}

/** Signed steering needed to aim at a point ahead. */
export function steerToward(car, tx, ty) {
  const want = Math.atan2(ty - car.y, tx - car.x);
  return clamp(angleDiff(car.angle, want) * 2.4, -1, 1);
}
