// config.js — unit classes, terrain rules and tuning for Ember Banner Tactics.
// Every number the combat maths uses lives here so the forecast panel, the
// enemy AI and the headless simulation all read the same truth.

export const GRID_W = 12;
export const GRID_H = 9;
export const TILE = 72;

// Terrain keyed by the map glyph. moveCost Infinity = impassable.
export const TERRAIN = {
  '.': { name: 'Plain',  moveCost: 1,        def: 0, avoid: 0,  heal: 0 },
  'f': { name: 'Forest', moveCost: 2,        def: 2, avoid: 20, heal: 0 },
  'h': { name: 'Hill',   moveCost: 2,        def: 1, avoid: 10, heal: 0 },
  'F': { name: 'Fort',   moveCost: 1,        def: 3, avoid: 15, heal: 4 },
  '~': { name: 'River',  moveCost: Infinity, def: 0, avoid: 0,  heal: 0 },
  '=': { name: 'Bridge', moveCost: 1,        def: 0, avoid: 0,  heal: 0 },
  'r': { name: 'Road',   moveCost: 1,        def: 0, avoid: 0,  heal: 0 },
  'w': { name: 'Wall',   moveCost: Infinity, def: 0, avoid: 0,  heal: 0 },
  'g': { name: 'Gate',   moveCost: 1,        def: 2, avoid: 10, heal: 0 },
};

// Class table. range is [min, max] in Manhattan tiles; magic ignores half DEF.
export const CLASSES = {
  knight: {
    label: 'Knight', glyph: '♞', weapon: 'sword', move: 4, range: [1, 1],
    hp: 30, atk: 11, def: 7, spd: 5, skl: 8,
    ability: 'Bulwark', abilityText: 'Adjacent allies take 2 less damage.',
  },
  archer: {
    label: 'Archer', glyph: '➶', weapon: 'bow', move: 5, range: [2, 3],
    hp: 21, atk: 10, def: 3, spd: 9, skl: 11,
    ability: 'High Ground', abilityText: '+1 bow range and +15 hit from a hill.',
  },
  mage: {
    label: 'Ember Mage', glyph: '✦', weapon: 'fire', move: 4, range: [1, 2],
    hp: 19, atk: 13, def: 2, spd: 7, skl: 9, magic: true, splash: 4,
    ability: 'Ember Splash', abilityText: 'Fire scorches foes beside the target for 4.',
  },
  cleric: {
    label: 'Cleric', glyph: '✚', weapon: 'light', move: 5, range: [1, 2],
    hp: 20, atk: 7, def: 3, spd: 8, skl: 8, magic: true, healPower: 12,
    ability: 'Mend', abilityText: 'Heal an ally within 2 tiles for 12 HP instead of attacking.',
  },
  rider: {
    label: 'Banner Rider', glyph: '⚑', weapon: 'lance', move: 7, range: [1, 1],
    hp: 25, atk: 10, def: 5, spd: 11, skl: 9,
    ability: 'Charge', abilityText: '+3 damage after moving 3 or more tiles.',
  },
  brute: {
    label: 'Brute', glyph: '♟', weapon: 'axe', move: 4, range: [1, 1],
    hp: 32, atk: 12, def: 5, spd: 4, skl: 6,
    ability: 'Heavy Axe', abilityText: 'Slow, but hits like a falling gate.',
  },
  skirmisher: {
    label: 'Skirmisher', glyph: '➶', weapon: 'bow', move: 5, range: [2, 3],
    hp: 20, atk: 9, def: 3, spd: 10, skl: 10,
    ability: 'High Ground', abilityText: '+1 bow range and +15 hit from a hill.',
  },
  hexer: {
    label: 'Hexer', glyph: '✦', weapon: 'hex', move: 4, range: [1, 2],
    hp: 18, atk: 12, def: 2, spd: 7, skl: 9, magic: true, splash: 3,
    ability: 'Hex Splash', abilityText: 'Hexes scorch foes beside the target for 3.',
  },
  warg: {
    label: 'Warg Rider', glyph: '⚑', weapon: 'lance', move: 7, range: [1, 1],
    hp: 24, atk: 10, def: 4, spd: 12, skl: 8,
    ability: 'Charge', abilityText: '+3 damage after moving 3 or more tiles.',
  },
  warlord: {
    label: 'Warlord', glyph: '♜', weapon: 'axe', move: 5, range: [1, 1],
    hp: 42, atk: 14, def: 8, spd: 6, skl: 10, boss: true,
    ability: 'Dread Banner', abilityText: 'The ash warlord. Defeat him to end the campaign.',
  },
};

export const WEAPON_ICON = { sword: '⚔', bow: '➶', fire: '✦', light: '✚', lance: '⚑', axe: '🪓', hex: '✦' };

// Small deterministic RNG so ?shot= states and simulations repeat exactly.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const tileKey = (x, y) => `${x},${y}`;
