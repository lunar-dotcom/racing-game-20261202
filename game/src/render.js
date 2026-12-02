// All drawing: the track and scenery, the cars, skid marks, particles,
// the HUD (lap, position, speed, times, minimap), and the title, pause
// and results screens. Canvas 2D only, no images.
import { LAPS, VIEW_W, VIEW_H } from './config.js';
import { clamp, formatTime, formatTimeShort } from './random.js';
import { PHASE_COUNTDOWN, PHASE_RACING } from './race.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_RACE = 'race';
export const SCREEN_RESULTS = 'results';

/** Camera that follows the player with a little look-ahead. */
export function createCamera() {
  return { x: 0, y: 0, zoom: 1, shake: 0 };
}

export function updateCamera(cam, race, dt) {
  const p = race.player;
  const lookX = p.x + Math.cos(p.angle) * 60;
  const lookY = p.y + Math.sin(p.angle) * 60;
  cam.x += (lookX - cam.x) * Math.min(1, dt * 5);
  cam.y += (lookY - cam.y) * Math.min(1, dt * 5);
  const speedRatio = Math.min(1, p.speed / p.def.topSpeed);
  cam.zoom += ((speedRatio > 0.85 ? 0.92 : 1) - cam.zoom) * Math.min(1, dt * 2);
  cam.shake = Math.max(0, cam.shake - dt * 2);
  if (p.scrape > 0.4) cam.shake = 0.35;
}

/** Draw the whole race view into `ctx` (already sized VIEW_W x VIEW_H). */
export function drawRace(ctx, race, cam, now, opts = {}) {
  const showHud = opts.hud !== false;
  const track = race.track;
  const theme = track.def.theme;
  ctx.save();
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  const shx = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake * 14 : 0;
  const shy = cam.shake > 0 ? (Math.random() - 0.5) * cam.shake * 14 : 0;
  ctx.translate(VIEW_W / 2 + shx, VIEW_H / 2 + shy);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  // Ground.
  const vx0 = cam.x - VIEW_W / 2 - 60;
  const vy0 = cam.y - VIEW_H / 2 - 60;
  const vw = VIEW_W + 120;
  const vh = VIEW_H + 120;
  ctx.fillStyle = track.def.ground;
  ctx.fillRect(vx0, vy0, vw, vh);
  // Ground texture: soft alternating patches.
  ctx.fillStyle = track.def.groundAlt;
  const patch = 260;
  const startPX = Math.floor(vx0 / patch) * patch;
  const startPY = Math.floor(vy0 / patch) * patch;
  for (let x = startPX; x < vx0 + vw; x += patch) {
    for (let y = startPY; y < vy0 + vh; y += patch) {
      if (((x / patch + y / patch) % 2 + 2) % 2 === 0) ctx.fillRect(x, y, patch, patch);
    }
  }
  if (theme === 'night') {
    ctx.fillStyle = 'rgba(8, 10, 26, 0.35)';
    ctx.fillRect(vx0, vy0, vw, vh);
  }

  drawDecor(ctx, track, vx0, vy0, vw, vh);
  drawTrack(ctx, track, now);
  drawFurniture(ctx, race);
  drawSkids(ctx, race);
  const ghost = race.mode === 'time' ? race.ghostAt() : null;
  if (ghost) drawCar(ctx, ghost.x, ghost.y, ghost.angle, '#ffffff', '#94a3b8', 'GHOST', true);
  for (const car of race.cars) {
    if (car.finished) continue;
    drawCar(ctx, car.x, car.y, car.angle, car.color, car.accent, car.name, false, car.isPlayer, car.drifting);
  }
  drawParticles(ctx, race);
  ctx.restore();

  // Night vignette + headlight glow around the player.
  if (theme === 'night') {
    const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 120, VIEW_W / 2, VIEW_H / 2, 560);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(2,4,18,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  drawSpeedLines(ctx, race);
  if (showHud) {
    drawHUD(ctx, race, now);
    drawRaceMessages(ctx, race);
  }
}

function drawDecor(ctx, track, vx0, vy0, vw, vh) {
  for (const d of track.decor) {
    if (d.x < vx0 - 80 || d.x > vx0 + vw + 80 || d.y < vy0 - 80 || d.y > vy0 + vh + 80) continue;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.globalAlpha = 0.95;
    if (d.kind === 'tree') {
      ctx.fillStyle = `rgba(20, 60, 25, ${0.55 * d.shade})`;
      ctx.beginPath();
      ctx.arc(0, 0, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(46, 125, 50, ${d.shade})`;
      ctx.beginPath();
      ctx.arc(-d.r * 0.15, -d.r * 0.15, d.r * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(120, 72, 20, 0.9)';
      ctx.beginPath();
      ctx.arc(d.r * 0.3, d.r * 0.35, d.r * 0.16, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'bush') {
      ctx.fillStyle = `rgba(38, 105, 45, ${d.shade})`;
      ctx.beginPath();
      ctx.arc(0, 0, d.r * 0.7, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'rock') {
      ctx.fillStyle = `rgba(120, 118, 112, ${d.shade})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, d.r, d.r * 0.7, d.rot, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'cactus') {
      ctx.strokeStyle = `rgba(34, 139, 34, ${d.shade})`;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, d.r);
      ctx.lineTo(0, -d.r);
      ctx.moveTo(0, 0);
      ctx.lineTo(-d.r * 0.7, -d.r * 0.4);
      ctx.moveTo(0, -d.r * 0.3);
      ctx.lineTo(d.r * 0.7, -d.r * 0.7);
      ctx.stroke();
    } else if (d.kind === 'tires') {
      ctx.fillStyle = '#1c1c22';
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.arc(-d.r * 0.5 + i * d.r * 0.5, (i % 2) * d.r * 0.4, d.r * 0.42, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#3a3a44';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    } else if (d.kind === 'lamp') {
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -d.r * 1.6);
      ctx.stroke();
      ctx.fillStyle = '#ffe066';
      ctx.beginPath();
      ctx.arc(0, -d.r * 1.6, 7, 0, Math.PI * 2);
      ctx.fill();
      const g = ctx.createRadialGradient(0, -d.r * 1.6, 2, 0, -d.r * 1.6, 46);
      g.addColorStop(0, 'rgba(255, 224, 102, 0.35)');
      g.addColorStop(1, 'rgba(255, 224, 102, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, -d.r * 1.6, 46, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'tower') {
      ctx.fillStyle = `rgba(52, 58, 84, ${d.shade})`;
      ctx.fillRect(-d.r * 0.5, -d.r * 1.4, d.r, d.r * 1.4);
      ctx.fillStyle = '#00e5ff';
      ctx.fillRect(-d.r * 0.5, -d.r * 1.4, d.r, 5);
    } else if (d.kind === 'barrier') {
      ctx.fillStyle = '#f08c00';
      ctx.fillRect(-d.r, -6, d.r * 2, 12);
      ctx.fillStyle = '#fff';
      ctx.fillRect(-d.r * 0.5, -6, d.r * 0.5, 12);
      ctx.fillRect(d.r * 0.5, -6, d.r * 0.5, 12);
    } else if (d.kind === 'crate') {
      ctx.fillStyle = `rgba(139, 94, 52, ${d.shade})`;
      ctx.fillRect(-d.r * 0.6, -d.r * 0.6, d.r * 1.2, d.r * 1.2);
      ctx.strokeStyle = 'rgba(60, 35, 10, 0.8)';
      ctx.lineWidth = 2;
      ctx.strokeRect(-d.r * 0.6, -d.r * 0.6, d.r * 1.2, d.r * 1.2);
    } else if (d.kind === 'stand') {
      ctx.rotate(d.rot);
      ctx.fillStyle = '#5c4a7a';
      ctx.fillRect(-70, -34, 140, 68);
      ctx.fillStyle = '#e9ecef';
      for (let i = 0; i < 5; i += 1) ctx.fillRect(-64 + i * 4, -28 + i * 11, 128, 7);
      ctx.fillStyle = '#ffcf3f';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('EMBER CIRCUIT', 0, -42);
    }
    ctx.restore();
  }
}

function traceCentreline(ctx, track) {
  ctx.beginPath();
  ctx.moveTo(track.xs[0], track.ys[0]);
  for (let i = 1; i < track.count; i += 1) ctx.lineTo(track.xs[i], track.ys[i]);
  ctx.closePath();
}

function drawTrack(ctx, track, now) {
  const def = track.def;
  // Kerbs: two offset strokes, dashed red/white, just outside the asphalt.
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.lineWidth = 10;
    ctx.strokeStyle = def.kerbA;
    ctx.setLineDash([26, 26]);
    ctx.lineDashOffset = side * 13;
    traceOffsetPath(ctx, track, side * (track.half + 5));
    ctx.stroke();
    ctx.strokeStyle = def.kerbB;
    ctx.lineDashOffset = side * 13 + 26;
    traceOffsetPath(ctx, track, side * (track.half + 5));
    ctx.stroke();
    ctx.restore();
  }
  // Asphalt.
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = def.road;
  ctx.lineWidth = track.half * 2;
  traceCentreline(ctx, track);
  ctx.stroke();
  // Edge lines.
  ctx.strokeStyle = def.roadEdge;
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.85;
  traceOffsetPath(ctx, track, track.half - 5);
  ctx.stroke();
  traceOffsetPath(ctx, track, -(track.half - 5));
  ctx.stroke();
  ctx.globalAlpha = 1;
  // Centre dashes.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([30, 42]);
  traceCentreline(ctx, track);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  // Start / finish gantry and chequered line.
  const start = pointAt(track, 0);
  drawFinishLine(ctx, track, start);
}

/** Stroke a path parallel to the centreline, offset by `off` px. */
function traceOffsetPath(ctx, track, off) {
  ctx.beginPath();
  for (let i = 0; i <= track.count; i += 1) {
    const idx = i % track.count;
    const next = (idx + 1) % track.count;
    const angle = Math.atan2(track.ys[next] - track.ys[idx], track.xs[next] - track.xs[idx]);
    const x = track.xs[idx] + -Math.sin(angle) * off;
    const y = track.ys[idx] + Math.cos(angle) * off;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function pointAt(track, s) {
  const len = track.length;
  const d = ((s % len) + len) % len;
  const idx = Math.floor((d / len) * track.count) % track.count;
  const next = (idx + 1) % track.count;
  return {
    x: track.xs[idx],
    y: track.ys[idx],
    angle: Math.atan2(track.ys[next] - track.ys[idx], track.xs[next] - track.xs[idx]),
  };
}

function drawFinishLine(ctx, track, start) {
  const half = track.half;
  const nx = -Math.sin(start.angle);
  const ny = Math.cos(start.angle);
  const sq = 12;
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.angle);
  for (let r = -2; r < 2; r += 1) {
    for (let c = 0; c < Math.ceil((half * 2) / sq); c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(r * sq, -half + c * sq, sq, sq);
    }
  }
  // Gantry posts and banner.
  ctx.fillStyle = '#212529';
  ctx.fillRect(-8, -half - 16, 16, 16);
  ctx.fillRect(-8, half, 16, 16);
  ctx.fillStyle = '#ffcf3f';
  ctx.fillRect(-8, -half - 16, 16, 4);
  ctx.fillRect(-8, half, 16, 4);
  ctx.restore();
  void nx;
  void ny;
}

function drawFurniture(ctx, race) {
  const track = race.track;
  const now = performance.now() / 1000;
  // Boost pads: pulsing cyan chevrons.
  for (const pad of track.pads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    const pulse = 0.65 + 0.35 * Math.sin(now * 5);
    ctx.fillStyle = `rgba(0, 229, 255, ${0.35 + pulse * 0.4})`;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * 16 - 8, -26);
      ctx.lineTo(i * 16 + 8, 0);
      ctx.lineTo(i * 16 - 8, 26);
      ctx.lineTo(i * 16 - 2, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  // Oil slicks.
  for (const oil of track.oils) {
    ctx.save();
    ctx.translate(oil.x, oil.y);
    ctx.fillStyle = 'rgba(12, 10, 20, 0.85)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 16, oil.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(90, 60, 160, 0.5)';
    ctx.beginPath();
    ctx.ellipse(-6, -3, 12, 6, oil.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Nitro cans.
  for (const can of track.nitros) {
    if (can.taken > 0) continue;
    ctx.save();
    ctx.translate(can.x, can.y);
    const bob = Math.sin(now * 4 + can.s) * 2;
    ctx.translate(0, bob);
    ctx.fillStyle = '#ffd43b';
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7a4a00';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#7a4a00';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', 0, 1);
    ctx.restore();
  }
}

function drawSkids(ctx, race) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const s of race.skids) {
    ctx.strokeStyle = `rgba(15, 15, 20, ${s.life * 0.5})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(s.x - Math.cos(s.angle) * 12, s.y - Math.sin(s.angle) * 12);
    ctx.lineTo(s.x + Math.cos(s.angle) * 12, s.y + Math.sin(s.angle) * 12);
    ctx.stroke();
  }
  ctx.restore();
}

function drawParticles(ctx, race) {
  for (const p of race.particles) {
    ctx.save();
    ctx.globalAlpha = clamp(p.life * 1.4, 0, 1);
    if (p.color === 'smoke') ctx.fillStyle = '#adb5bd';
    else if (p.color === 'spark') ctx.fillStyle = '#ffd43b';
    else ctx.fillStyle = '#c9a86a';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.5 + p.life * 0.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** One car: body, nose, windshield, spoiler, number and headlights. */
function drawCar(ctx, x, y, angle, color, accent, label, ghost = false, isPlayer = false, drifting = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = ghost ? 0.45 : 1;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 20, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body.
  ctx.fillStyle = color;
  roundRect(ctx, -19, -10, 38, 20, 6);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Nose + windshield.
  ctx.fillStyle = 'rgba(20, 30, 50, 0.85)';
  roundRect(ctx, 4, -7, 12, 14, 3);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillRect(-19, -10, 5, 20);
  // Spoiler.
  ctx.fillStyle = accent;
  ctx.fillRect(-22, -12, 4, 24);
  // Wheels.
  ctx.fillStyle = '#14141a';
  ctx.fillRect(-12, -12, 8, 4);
  ctx.fillRect(-12, 8, 8, 4);
  ctx.fillRect(8, -12, 8, 4);
  ctx.fillRect(8, 8, 8, 4);
  // Headlights.
  ctx.fillStyle = '#fff9c4';
  ctx.fillRect(17, -8, 2, 4);
  ctx.fillRect(17, 4, 2, 4);
  if (drifting) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DRIFT', 0, -16);
  }
  ctx.restore();
  // Player marker + name tag (screen-space, not rotated).
  if (isPlayer) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.lineTo(-7, -40);
    ctx.lineTo(7, -40);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  if (!ghost) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, 0, 28);
    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSpeedLines(ctx, race) {
  const p = race.player;
  const ratio = clamp(p.speed / p.def.topSpeed, 0, 1);
  if (ratio < 0.72) return;
  const strength = (ratio - 0.72) / 0.28;
  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${0.25 * strength})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 10; i += 1) {
    const edge = i % 2 === 0;
    const x = edge ? 30 + Math.random() * 120 : VIEW_W - 150 + Math.random() * 120;
    const y = Math.random() * VIEW_H;
    const len = 40 + Math.random() * 90 * strength;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + len);
    ctx.stroke();
  }
  ctx.restore();
}

function panel(ctx, x, y, w, h, alpha = 0.82) {
  ctx.save();
  ctx.fillStyle = `rgba(12, 14, 22, ${alpha})`;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function drawHUD(ctx, race, now) {
  const p = race.player;
  const track = race.track;
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap + position.
  panel(ctx, 16, 14, 218, 86);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.min(p.lap, LAPS)}/${LAPS}`, 30, 46);
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillStyle = '#ffcf3f';
  ctx.fillText(`P${p.place} / ${race.cars.length}`, 30, 76);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#adb5bd';
  ctx.fillText(race.mode === 'time' ? 'TIME ATTACK' : track.def.name.toUpperCase(), 130, 76);

  // Top-centre: race clock + best lap.
  panel(ctx, VIEW_W / 2 - 130, 14, 260, 62);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(formatTimeShort(race.time), VIEW_W / 2, 40);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#adb5bd';
  ctx.fillText(`BEST ${formatTime(p.bestLap)}   LAST ${formatTime(p.lastLap)}`, VIEW_W / 2, 62);

  // Top-right: track + weather chip.
  panel(ctx, VIEW_W - 234, 14, 218, 62);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(track.def.name, VIEW_W - 30, 40);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#adb5bd';
  ctx.fillText(`${track.def.place} · ${track.def.theme.toUpperCase()}`, VIEW_W - 30, 62);

  // Bottom-right: speed + nitro.
  panel(ctx, VIEW_W - 234, VIEW_H - 108, 218, 92);
  ctx.textAlign = 'right';
  const kmh = Math.round(Math.abs(p.speed) * 0.55);
  ctx.fillStyle = p.boostT > 0 ? '#00e5ff' : '#fff';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(`${kmh}`, VIEW_W - 78, VIEW_H - 46);
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillStyle = '#adb5bd';
  ctx.fillText('km/h', VIEW_W - 34, VIEW_H - 46);
  // Nitro bar.
  ctx.fillStyle = '#343a46';
  roundRect(ctx, VIEW_W - 218, VIEW_H - 36, 186, 10, 5);
  ctx.fill();
  ctx.fillStyle = p.nitro > 0.05 ? '#ffd43b' : '#495057';
  if (p.nitro > 0) {
    roundRect(ctx, VIEW_W - 218, VIEW_H - 36, 186 * p.nitro, 10, 5);
    ctx.fill();
  }
  ctx.fillStyle = '#adb5bd';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('NITRO [SHIFT]', VIEW_W - 218, VIEW_H - 44);
  if (p.boostT > 0) {
    ctx.fillStyle = '#00e5ff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('BOOST!', VIEW_W - 30, VIEW_H - 118);
  }

  drawMinimap(ctx, race);
  if (p.wrongWay) {
    ctx.fillStyle = '#e5484d';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚠ WRONG WAY ⚠', VIEW_W / 2, 130);
  }
  if (race.phase === PHASE_COUNTDOWN) {
    const n = Math.ceil(race.countdown);
    ctx.fillStyle = 'rgba(10, 12, 20, 0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = n <= 0 ? '#2f9e44' : '#fff';
    ctx.font = 'bold 120px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(race.countdown <= 0.6 ? 'GO!' : String(Math.max(1, n)), VIEW_W / 2, VIEW_H / 2 + 40);
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = '#ffcf3f';
    ctx.fillText(`${track.def.name} — ${LAPS} LAPS`, VIEW_W / 2, VIEW_H / 2 + 90);
  }
  ctx.restore();
}

function drawMinimap(ctx, race) {
  const track = race.track;
  const w = 190;
  const h = 120;
  const x0 = 16;
  const y0 = VIEW_H - 16 - h;
  panel(ctx, x0, y0, w, h, 0.78);
  const sx = (w - 24) / (track.maxX - track.minX);
  const sy = (h - 24) / (track.maxY - track.minY);
  const s = Math.min(sx, sy);
  const ox = x0 + 12 + ((w - 24) - (track.maxX - track.minX) * s) / 2;
  const oy = y0 + 12 + ((h - 24) - (track.maxY - track.minY) * s) / 2;
  const mx = (x) => ox + (x - track.minX) * s;
  const my = (y) => oy + (y - track.minY) * s;
  ctx.save();
  ctx.strokeStyle = '#e9ecef';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(mx(track.xs[0]), my(track.ys[0]));
  for (let i = 1; i < track.count; i += 4) ctx.lineTo(mx(track.xs[i]), my(track.ys[i]));
  ctx.closePath();
  ctx.stroke();
  // Start line tick.
  const st = pointAt(track, 0);
  ctx.strokeStyle = '#ffcf3f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(mx(st.x) - 5, my(st.y));
  ctx.lineTo(mx(st.x) + 5, my(st.y));
  ctx.stroke();
  for (const car of race.cars) {
    ctx.fillStyle = car.isPlayer ? '#fff' : car.color;
    ctx.beginPath();
    ctx.arc(mx(car.x), my(car.y), car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawRaceMessages(ctx, race) {
  if (race.messageT > 0 && race.phase === PHASE_RACING) {
    ctx.save();
    ctx.globalAlpha = clamp(race.messageT, 0, 1);
    ctx.fillStyle = '#ffcf3f';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 12;
    ctx.fillText(race.message, VIEW_W / 2, 200);
    ctx.restore();
  }
}

/** Title screen: name, mode buttons, track cards, car cards, controls. */
export function drawTitle(ctx, game, now) {
  const track = game.track;
  ctx.save();
  // Backdrop: the track, slowly panning, with the demo race behind.
  ctx.fillStyle = track.def.ground;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.restore();
  if (game.demoRace) drawRaceBackdrop(ctx, game.demoRace, game.demoCam);

  ctx.save();
  ctx.fillStyle = 'rgba(8, 10, 20, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffcf3f';
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 18;
  ctx.fillText('EMBER CIRCUIT', VIEW_W / 2, 118);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('Three circuits. Six drivers. One champion.', VIEW_W / 2, 156);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#ced4da';
  ctx.fillText('Out-brake the field, ride the boost pads, drift the hairpins — and beat your ghost.', VIEW_W / 2, 182);

  // Mode buttons.
  drawButton(ctx, game.buttons.race, game.selMode === 'race');
  drawButton(ctx, game.buttons.time, game.selMode === 'time');

  // Track cards.
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CHOOSE YOUR CIRCUIT', 110, 300);
  game.trackCards.forEach((card, i) => {
    const t = card.track;
    const sel = i === game.selTrack;
    panel(ctx, card.x, card.y, card.w, card.h, sel ? 0.95 : 0.75);
    if (sel) {
      ctx.strokeStyle = '#ffcf3f';
      ctx.lineWidth = 3;
      roundRect(ctx, card.x, card.y, card.w, card.h, 10);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffcf3f';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(t.name, card.x + 16, card.y + 30);
    ctx.fillStyle = '#fff';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(`${t.place} · ${t.theme}`, card.x + 16, card.y + 52);
    ctx.fillStyle = '#adb5bd';
    ctx.font = '12px system-ui, sans-serif';
    wrapText(ctx, t.desc, card.x + 16, card.y + 72, card.w - 32, 16);
    // Track thumbnail: the centreline.
    ctx.save();
    ctx.translate(card.x + card.w - 92, card.y + 88);
    ctx.strokeStyle = '#e9ecef';
    ctx.lineWidth = 5;
    ctx.beginPath();
    const mini = game.tracks[i];
    const sx = 130 / (mini.maxX - mini.minX);
    const sy = 74 / (mini.maxY - mini.minY);
    const sc = Math.min(sx, sy);
    for (let k = 0; k <= mini.count; k += 4) {
      const idx = k % mini.count;
      const px = (mini.xs[idx] - mini.minX) * sc;
      const py = (mini.ys[idx] - mini.minY) * sc;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  });

  // Car cards.
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText('CHOOSE YOUR MACHINE', 110, 560);
  game.carCards.forEach((card, i) => {
    const c = card.car;
    const sel = i === game.selCar;
    panel(ctx, card.x, card.y, card.w, card.h, sel ? 0.95 : 0.75);
    if (sel) {
      ctx.strokeStyle = '#ffcf3f';
      ctx.lineWidth = 3;
      roundRect(ctx, card.x, card.y, card.w, card.h, 10);
      ctx.stroke();
    }
    // Car swatch.
    ctx.save();
    ctx.translate(card.x + 34, card.y + 34);
    ctx.fillStyle = c.color;
    roundRect(ctx, -20, -10, 40, 20, 6);
    ctx.fill();
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(c.name, card.x + 64, card.y + 28);
    ctx.fillStyle = '#adb5bd';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(c.tag, card.x + 64, card.y + 48);
    // Stat bars.
    const stats = [
      ['SPEED', c.topSpeed / 720],
      ['ACCEL', c.accel / 520],
      ['GRIP', c.grip / 7.4],
    ];
    stats.forEach(([label, v], si) => {
      const by = card.y + 66 + si * 16;
      ctx.fillStyle = '#868e96';
      ctx.font = '10px system-ui, sans-serif';
      ctx.fillText(label, card.x + 16, by);
      ctx.fillStyle = '#343a46';
      ctx.fillRect(card.x + 66, by - 8, 150, 7);
      ctx.fillStyle = '#ffcf3f';
      ctx.fillRect(card.x + 66, by - 8, 150 * v, 7);
    });
  });

  // Controls footer.
  ctx.fillStyle = '#ced4da';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WASD / Arrows drive · Space drifts · Shift fires nitro · P pauses · M mutes · Click a card to pick it, then RACE', VIEW_W / 2, 764);
  ctx.restore();
}

function drawRaceBackdrop(ctx, race, cam) {
  // A dimmed live race behind the title, so the menu itself shows the game.
  ctx.save();
  ctx.globalAlpha = 0.9;
  drawRace(ctx, race, cam, 0, { hud: false });
  ctx.restore();
}

function drawButton(ctx, btn, selected) {
  ctx.save();
  panel(ctx, btn.x, btn.y, btn.w, btn.h, selected ? 0.95 : 0.7);
  if (selected) {
    ctx.strokeStyle = '#ffcf3f';
    ctx.lineWidth = 3;
    roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 10);
    ctx.stroke();
  }
  ctx.fillStyle = selected ? '#ffcf3f' : '#fff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 8);
  ctx.restore();
}

function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy);
      line = word;
      yy += lineH;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, yy);
}

/** Results screen: standings table with times and best laps. */
export function drawResults(ctx, game) {
  const race = game.race;
  ctx.save();
  ctx.fillStyle = 'rgba(8, 10, 20, 0.88)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  const won = race.standings()[0] && race.standings()[0].isPlayer;
  ctx.fillStyle = won ? '#ffcf3f' : '#fff';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText(won ? '🏆 YOU WIN!' : 'RACE COMPLETE', VIEW_W / 2, 96);
  ctx.fillStyle = '#ced4da';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText(`${race.track.def.name} · ${race.mode === 'time' ? 'Time Attack' : 'Grand Prix'} · ${LAPS} laps`, VIEW_W / 2, 132);

  const rows = race.standings();
  const x0 = VIEW_W / 2 - 340;
  const y0 = 180;
  const rowH = 52;
  panel(ctx, x0, y0 - 14, 680, rows.length * rowH + 46, 0.9);
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillStyle = '#868e96';
  ctx.textAlign = 'left';
  ctx.fillText('POS', x0 + 24, y0 + 12);
  ctx.fillText('DRIVER', x0 + 90, y0 + 12);
  ctx.textAlign = 'right';
  ctx.fillText('TIME', x0 + 480, y0 + 12);
  ctx.fillText('BEST LAP', x0 + 640, y0 + 12);
  rows.forEach((row, i) => {
    const y = y0 + 24 + i * rowH;
    ctx.fillStyle = row.isPlayer ? 'rgba(255, 207, 63, 0.16)' : 'rgba(255,255,255,0.03)';
    ctx.fillRect(x0 + 8, y, 664, rowH - 6);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(`${i + 1}`, x0 + 24, y + 30);
    ctx.fillStyle = row.color;
    ctx.beginPath();
    ctx.arc(x0 + 72, y + 22, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = row.isPlayer ? '#ffcf3f' : '#fff';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(row.name + (row.isPlayer ? '  (YOU)' : ''), x0 + 92, y + 29);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText(row.time ? formatTime(row.time) : `LAP ${Math.min(row.lap || 1, LAPS)}/${LAPS}`, x0 + 480, y + 29);
    ctx.fillText(formatTime(row.bestLap), x0 + 640, y + 29);
  });

  drawButton(ctx, game.buttons.again, false);
  drawButton(ctx, game.buttons.change, false);
  ctx.fillStyle = '#868e96';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press R to race again · T for the title screen', VIEW_W / 2, 748);
  ctx.restore();
}

/** Pause overlay. */
export function drawPaused(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(8, 10, 20, 0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#ced4da';
  ctx.fillText('P to resume · R to restart · T for the title screen', VIEW_W / 2, VIEW_H / 2 + 30);
  ctx.restore();
}

/** How-to-play strip drawn under the HUD during the countdown. */
export function drawHelpHint(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(12, 14, 22, 0.7)';
  roundRect(ctx, VIEW_W / 2 - 260, VIEW_H - 44, 520, 28, 8);
  ctx.fill();
  ctx.fillStyle = '#ced4da';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WASD drive · Space drift · Shift nitro · cyan pads boost · oil slides · grab the N cans', VIEW_W / 2, VIEW_H - 25);
  ctx.restore();
}
