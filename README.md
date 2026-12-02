# EMBER CIRCUIT

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/lunar-dotcom/racing-game-20261202/rank.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/lunar-dotcom/racing-game-20261202/reward.svg)](https://make.fun/c/best-racing-game-20261202-2000)

An original top-down racing game built for the [make.fun best racing game bounty](https://make.fun/c/best-racing-game-20261202-2000).

**EMBER CIRCUIT** — three circuits, six drivers, one champion. Out-brake
the field, ride the boost pads, drift the hairpins, and beat your own ghost.

## The circuits

- **Ember Loop** (Sunridge Meadows, day) — fast sweepers and one late hairpin.
- **Twilight Serpent** (Dune Hollow, dusk) — a twisty ribbon of S-bends where grip beats horsepower.
- **Neon Harbor** (Port Vela, night) — long harbour straights, two hairpins, neon everywhere.

## The machines

- **Comet GT** — balanced all-rounder.
- **Falcon S** — top speed, loose tail.
- **Badger R** — grippy, rockets off the line.

## How to play

- **W / Up** — accelerate · **S / Down** — brake / reverse
- **A D / Left Right** — steer · **Space** — handbrake drift
- **Shift** — nitro boost (refill at the yellow N cans)
- **P** — pause · **M** — mute · **R** — restart · **T** — title screen
- **Mouse** — pick a circuit, a car, and a mode on the title screen

Race 3 laps against five rivals (Mira Sol, Kade Volt, Juno Park, Rex Marlowe,
Ivy Chen) with a rubber band that keeps the field close, or run Time Attack
solo against the ghost of your best lap. Cyan boost pads fire you forward,
oil slicks break your grip, and the minimap, lap counter, live speed readout
and best-lap timer keep you honest.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

All sound is synthesised live with WebAudio — no audio files, no network.
Screenshots are staged with `?shot=title|race|night|results&seed=11`, which
plays the real rules forward deterministically (see `shots.json`).

## Layout

- `game/index.html` — the page
- `game/src/config.js` — cars, circuits, tuning
- `game/src/track.js` — spline circuits, road furniture, scenery
- `game/src/physics.js` — car physics, collisions, pads, oil, nitro
- `game/src/ai.js` — rival drivers and the autopilot
- `game/src/race.js` — grid, countdown, laps, timing, ghost, results
- `game/src/render.js` — track, cars, HUD, menus
- `game/src/audio.js` — synthesised engine, skid, beeps, chimes
- `game/src/input.js` — keyboard and mouse
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/main.js` — screens and the fixed-step loop
- `main.ts` — hands the game in (copies `game/` + `screenshots/`, writes `dossier.json`)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
