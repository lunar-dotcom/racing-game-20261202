// Track geometry: a closed Catmull-Rom spline through the circuit's control
// points, resampled to even arc-length spacing, plus the road furniture
// (boost pads, oil slicks, nitro cans) and scenery placed beside the road.
import { clamp, mulberry32 } from './random.js';

const SAMPLES_PER_SEGMENT = 26;

/** Catmull-Rom interpolation of one segment. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/**
 * Build a raceable track from a TRACKS definition. Returns the sampled
 * centreline (evenly spaced), cumulative lengths, bounds, road furniture
 * and scenery. Deterministic for a given definition and seed.
 */
export function buildTrack(def, seed = 7) {
  const pts = def.points;
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT));
    }
  }
  // Resample to even arc-length spacing (512 points) for stable lookups.
  const cumRaw = [0];
  for (let i = 1; i <= raw.length; i += 1) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    cumRaw.push(cumRaw[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const totalRaw = cumRaw[cumRaw.length - 1];
  const count = 512;
  const xs = new Float64Array(count);
  const ys = new Float64Array(count);
  const cum = new Float64Array(count + 1);
  let seg = 0;
  for (let i = 0; i < count; i += 1) {
    const target = (i / count) * totalRaw;
    while (seg < raw.length - 1 && cumRaw[seg + 1] < target) seg += 1;
    const a = raw[seg];
    const b = raw[(seg + 1) % raw.length];
    const span = cumRaw[seg + 1] - cumRaw[seg] || 1;
    const f = clamp((target - cumRaw[seg]) / span, 0, 1);
    xs[i] = a[0] + (b[0] - a[0]) * f;
    ys[i] = a[1] + (b[1] - a[1]) * f;
    cum[i] = target;
  }
  cum[count] = totalRaw;
  const length = totalRaw;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < count; i += 1) {
    minX = Math.min(minX, xs[i]);
    maxX = Math.max(maxX, xs[i]);
    minY = Math.min(minY, ys[i]);
    maxY = Math.max(maxY, ys[i]);
  }

  const track = {
    def,
    xs,
    ys,
    cum,
    count,
    length,
    half: def.roadHalf,
    minX: minX - 260,
    minY: minY - 260,
    maxX: maxX + 260,
    maxY: maxY + 260,
  };

  // Road furniture, placed by lap fraction so every circuit has the same
  // rhythm: boost pads on straights, oil on corner exits, nitro to chase.
  track.pads = [
    placeFurniture(track, 0.1, 0),
    placeFurniture(track, 0.42, 0),
    placeFurniture(track, 0.74, 0),
  ];
  track.oils = [
    placeFurniture(track, 0.28, -22),
    placeFurniture(track, 0.58, 20),
    placeFurniture(track, 0.9, -18),
  ];
  track.nitros = [
    placeFurniture(track, 0.2, 24),
    placeFurniture(track, 0.52, -24),
    placeFurniture(track, 0.84, 22),
  ];
  track.decor = scatterDecor(track, seed);
  track.startAngle = pointAt(track, 40).angle;
  return track;
}

function placeFurniture(track, fraction, lateral) {
  const s = fraction * track.length;
  const p = pointAt(track, s);
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  return { s, x: p.x + nx * lateral, y: p.y + ny * lateral, angle: p.angle, taken: 0 };
}

/** Centreline point, tangent angle and curvature at arc distance `s`. */
export function pointAt(track, s) {
  const len = track.length;
  let d = ((s % len) + len) % len;
  const idx = Math.floor((d / len) * track.count) % track.count;
  const next = (idx + 1) % track.count;
  const segLen = track.cum[idx + 1] - track.cum[idx];
  const f = segLen > 0 ? (d - track.cum[idx]) / segLen : 0;
  const x = track.xs[idx] + (track.xs[next] - track.xs[idx]) * f;
  const y = track.ys[idx] + (track.ys[next] - track.ys[idx]) * f;
  const angle = Math.atan2(track.ys[next] - track.ys[idx], track.xs[next] - track.xs[idx]);
  // Curvature: how much the tangent turns over the next 160 px.
  const ahead = pointAtRaw(track, d + 160);
  const behind = pointAtRaw(track, d - 40);
  let turn = ahead.angle - behind.angle;
  while (turn > Math.PI) turn -= Math.PI * 2;
  while (turn < -Math.PI) turn += Math.PI * 2;
  return { x, y, angle, curvature: turn / 200, index: idx };
}

function pointAtRaw(track, s) {
  const len = track.length;
  const d = ((s % len) + len) % len;
  const idx = Math.floor((d / len) * track.count) % track.count;
  const next = (idx + 1) % track.count;
  return { angle: Math.atan2(track.ys[next] - track.ys[idx], track.xs[next] - track.xs[idx]) };
}

/**
 * Closest centreline sample to (x, y), searching a window around `hint`
 * (the previous closest index). Returns arc distance, lateral distance
 * (signed), the point and the index.
 */
export function nearestOnTrack(track, x, y, hint = 0) {
  const window = 48;
  let best = -1;
  let bestD2 = Infinity;
  for (let k = -window; k <= window; k += 1) {
    const i = (hint + k + track.count * 2) % track.count;
    const dx = track.xs[i] - x;
    const dy = track.ys[i] - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  // Refine with the two neighbour segments for a smooth arc distance.
  const i0 = best;
  const i1 = (best + 1) % track.count;
  const ax = track.xs[i0];
  const ay = track.ys[i0];
  const bx = track.xs[i1];
  const by = track.ys[i1];
  const abx = bx - ax;
  const aby = by - ay;
  const ab2 = abx * abx + aby * aby || 1;
  let t = ((x - ax) * abx + (y - ay) * aby) / ab2;
  t = clamp(t, 0, 1);
  const px = ax + abx * t;
  const py = ay + aby * t;
  const s = track.cum[i0] + Math.sqrt(ab2) * t;
  const dx = x - px;
  const dy = y - py;
  const dist = Math.hypot(dx, dy);
  const angle = Math.atan2(aby, abx);
  // Signed lateral offset: positive = left of the direction of travel.
  const lateral = dx * -Math.sin(angle) + dy * Math.cos(angle);
  return { s, dist, lateral, x: px, y: py, index: best, angle };
}

/** Scatter trees, tyre stacks, stands and rocks beside the road. */
function scatterDecor(track, seed) {
  const random = mulberry32(seed * 7919 + 13);
  const decor = [];
  const kinds = track.def.theme === 'night'
    ? ['lamp', 'tower', 'barrier', 'crate']
    : track.def.theme === 'dusk'
      ? ['cactus', 'rock', 'tree', 'stand']
      : ['tree', 'tree', 'bush', 'stand', 'rock', 'tires'];
  let guard = 0;
  while (decor.length < 240 && guard < 4000) {
    guard += 1;
    const x = track.minX + random() * (track.maxX - track.minX);
    const y = track.minY + random() * (track.maxY - track.minY);
    // Keep scenery off the road: check against the sampled centreline.
    let clear = true;
    for (let i = 0; i < track.count; i += 8) {
      const dx = track.xs[i] - x;
      const dy = track.ys[i] - y;
      if (dx * dx + dy * dy < (track.half + 42) * (track.half + 42)) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;
    const kind = kinds[Math.floor(random() * kinds.length)];
    decor.push({ kind, x, y, r: 10 + random() * 26, rot: random() * Math.PI * 2, shade: 0.75 + random() * 0.4 });
  }
  // Grandstand + start gantry near the start line.
  const start = pointAt(track, 0);
  decor.push({ kind: 'stand', x: start.x - Math.cos(start.angle) * 0 + -Math.sin(start.angle) * -(track.half + 90), y: start.y + Math.cos(start.angle) * -(track.half + 90), r: 60, rot: start.angle, shade: 1 });
  return decor;
}
