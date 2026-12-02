// Ember Circuit — configuration: cars, tracks, tuning and race rules.
// All art, names, tracks and sounds in this game are original.
export const VIEW_W = 1280;
export const VIEW_H = 800;
export const LAPS = 3;
export const RACER_COUNT = 6;
export const STEP = 1 / 120;

/** Rival names: original characters for the Ember Circuit grid. */
export const RIVALS = [
  { name: 'Mira Sol', color: '#e5484d', accent: '#7a1d20' },
  { name: 'Kade Volt', color: '#2f9e44', accent: '#14532d' },
  { name: 'Juno Park', color: '#1971c2', accent: '#0b3d66' },
  { name: 'Rex Marlowe', color: '#f08c00', accent: '#7a4a00' },
  { name: 'Ivy Chen', color: '#9c36b5', accent: '#4a1259' },
];

/** Player cars: three machines that play differently. */
export const CARS = [
  {
    id: 'comet',
    name: 'Comet GT',
    tag: 'Balanced all-rounder',
    color: '#ffcf3f',
    accent: '#8a6d00',
    topSpeed: 640,
    accel: 430,
    grip: 6.2,
    turn: 2.55,
  },
  {
    id: 'falcon',
    name: 'Falcon S',
    tag: 'Top speed, loose tail',
    color: '#ff6b6b',
    accent: '#7a1d20',
    topSpeed: 720,
    accel: 380,
    grip: 5.2,
    turn: 2.3,
  },
  {
    id: 'badger',
    name: 'Badger R',
    tag: 'Grippy, rockets off the line',
    color: '#4dabf7',
    accent: '#0b3d66',
    topSpeed: 590,
    accel: 520,
    grip: 7.4,
    turn: 2.9,
  },
];

/** The three circuits of the Ember Circuit championship. */
export const TRACKS = [
  {
    id: 'ember',
    name: 'Ember Loop',
    place: 'Sunridge Meadows',
    theme: 'day',
    roadHalf: 48,
    sky: '#8ec9ee',
    ground: '#5da24a',
    groundAlt: '#549141',
    road: '#3d3d46',
    roadEdge: '#e8e8e8',
    kerbA: '#e5484d',
    kerbB: '#f8f9fa',
    desc: 'Fast sweepers and one late hairpin. Brake early, carry speed.',
    points: [
      [350, 650], [600, 300], [1050, 220], [1550, 260], [2000, 420],
      [2250, 750], [2150, 1150], [1750, 1400], [1250, 1320], [950, 1500],
      [550, 1420], [280, 1100],
    ],
  },
  {
    id: 'serpent',
    name: 'Twilight Serpent',
    place: 'Dune Hollow',
    theme: 'dusk',
    roadHalf: 46,
    sky: '#e8915a',
    ground: '#c98f4e',
    groundAlt: '#b57f42',
    road: '#43404a',
    roadEdge: '#f1e3c8',
    kerbA: '#f08c00',
    kerbB: '#fff3bf',
    desc: 'A twisty ribbon of S-bends. Grip beats horsepower here.',
    points: [
      [300, 500], [700, 280], [1200, 300], [1500, 550], [1300, 850],
      [1700, 900], [2100, 700], [2250, 1050], [1900, 1300], [1400, 1150],
      [1100, 1400], [650, 1300], [350, 1000], [500, 700],
    ],
  },
  {
    id: 'harbor',
    name: 'Neon Harbor',
    place: 'Port Vela, after dark',
    theme: 'night',
    roadHalf: 50,
    sky: '#0d1230',
    ground: '#232a3d',
    groundAlt: '#1d2334',
    road: '#2e3242',
    roadEdge: '#ffd43b',
    kerbA: '#00e5ff',
    kerbB: '#ff2e88',
    desc: 'Long harbour straights, two hairpins, neon everywhere.',
    points: [
      [300, 300], [1200, 240], [2000, 300], [2300, 600], [1900, 800],
      [2100, 1150], [1500, 1250], [1200, 950], [700, 1100], [350, 900],
      [250, 600],
    ],
  },
];

export const CONTROLS = [
  ['W / Up', 'Accelerate'],
  ['S / Down', 'Brake / reverse'],
  ['A D / Left Right', 'Steer'],
  ['Space', 'Handbrake drift'],
  ['Shift', 'Nitro boost'],
  ['P', 'Pause'],
  ['M', 'Mute'],
  ['R', 'Restart race'],
  ['Mouse', 'Menus and buttons'],
];
