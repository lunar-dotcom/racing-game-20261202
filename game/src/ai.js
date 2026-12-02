// Rival AI: each driver chases a point ahead on the racing line, brakes
// for corners by reading the curvature ahead, drifts the hairpins, uses
// nitro on straights and eases off when a rival is right in front. A
// rubber band keeps the field close for the whole race. The same driver
// also steers the player's car in screenshot scenes and the title demo.
import { angleDiff, clamp } from './random.js';
import { pointAt } from './track.js';
import { steerToward } from './physics.js';

/** Drive `car` for one step. `player` is the human car (for rubber band). */
export function aiInput(car, track, racers, player, dt) {
  const speed = Math.abs(car.speed);
  const lookahead = 110 + speed * 0.45;
  const target = pointAt(track, car.s + lookahead);
  // Each driver holds their own lane offset, wandering gently.
  const lane = car.lane + Math.sin(car.s * 0.004 + car.lanePhase) * 8;
  const nx = -Math.sin(target.angle);
  const ny = Math.cos(target.angle);
  const tx = target.x + nx * lane;
  const ty = target.y + ny * lane;

  // Corner ahead? Read how much the road turns in the next stretch.
  const near = pointAt(track, car.s + 90);
  const far = pointAt(track, car.s + 260);
  let turn = angleDiff(near.angle, far.angle);
  const corner = Math.abs(turn);
  let targetSpeed = car.def.topSpeed * clamp(1 - corner * 0.95, 0.52, 1);
  if (corner > 0.7) targetSpeed *= 0.9;

  // Rubber band: chase the player when behind, ease off when clear ahead.
  if (player && car !== player) {
    const diff = player.progress - car.progress;
    targetSpeed *= clamp(1 + diff / 5200, 0.93, 1.09);
  }

  // Lift off when a rival is right in front of the nose.
  let blocked = false;
  for (const other of racers) {
    if (other === car || other.finished) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const ahead = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
    const side = Math.abs(-dx * Math.sin(car.angle) + dy * Math.cos(car.angle));
    if (ahead > 0 && ahead < 78 && side < 30) {
      blocked = true;
      break;
    }
  }
  if (blocked) targetSpeed = Math.min(targetSpeed, speed * 0.86);

  const steer = steerToward(car, tx, ty);
  const wantBrake = speed > targetSpeed * 1.08;
  const drift = corner > 0.5 && speed > 320 && Math.abs(steer) > 0.55;
  const nitro = car.nitro > 0.6 && corner < 0.12 && speed > 300 && !wantBrake;
  return {
    throttle: !wantBrake,
    brake: wantBrake,
    steer,
    drift,
    nitro,
  };
}
