// combat.js — damage forecasts and strike resolution. The forecast the
// player reads before committing is computed by the exact function the
// enemy AI scores with, so preview and outcome can never drift apart.

import { CLASSES, clamp, manhattan } from './config.js';
import { glyphAt, terrainAt, weaponRange } from './board.js';

// Damage one strike would deal, before hit/crit rolls.
// opts: { movedTiles } for the rider Charge bonus; fromX/fromY = attacker tile.
export function forecastStrike(map, units, attacker, defender, opts = {}) {
  const aCls = CLASSES[attacker.cls];
  const dCls = CLASSES[defender.cls];
  const fromX = opts.fromX ?? attacker.x;
  const fromY = opts.fromY ?? attacker.y;
  const ground = terrainAt(map, defender.x, defender.y);

  let atk = aCls.atk;
  if (aCls.weapon === 'lance' && (opts.movedTiles || 0) >= 3) atk += 3; // Charge
  // Bulwark: a friendly knight beside the defender blunts the blow.
  const bulwark = units.some(u => u.hp > 0 && u !== defender && u.side === defender.side
    && u.cls === 'knight' && manhattan(u, defender) === 1) ? 2 : 0;
  const armour = aCls.magic ? Math.floor(dCls.def / 2) : dCls.def;
  const damage = Math.max(1, atk - armour - ground.def - bulwark);

  let hit = 82 + (aCls.skl - dCls.spd) * 3 - ground.avoid;
  if (aCls.weapon === 'bow' && glyphAt(map, fromX, fromY) === 'h') hit += 15;
  hit = clamp(hit, 35, 100);
  const crit = clamp(4 + aCls.skl - dCls.spd, 0, 30);
  const doubles = aCls.spd >= dCls.spd + 4; // fast units strike twice
  return { damage, hit, crit, doubles, bulwark, terrainDef: ground.def, terrainName: ground.name };
}

// Can `defender` counterattack `attacker` standing at (fromX, fromY)?
export function canCounter(map, defender, fromX, fromY) {
  const [lo, hi] = weaponRange(map, defender);
  const d = Math.abs(defender.x - fromX) + Math.abs(defender.y - fromY);
  return d >= lo && d <= hi;
}

// Full exchange preview: attacker's strikes plus the counter, if any.
export function forecastExchange(map, units, attacker, defender, opts = {}) {
  const fromX = opts.fromX ?? attacker.x;
  const fromY = opts.fromY ?? attacker.y;
  const strike = forecastStrike(map, units, attacker, defender, opts);
  const counter = canCounter(map, defender, fromX, fromY)
    ? forecastStrike(map, units, defender, attacker, { fromX: defender.x, fromY: defender.y })
    : null;
  // Counter damage is computed against the attacker's destination terrain:
  // approximate by re-running with the attacker virtually relocated.
  let counterFixed = counter;
  if (counter && (fromX !== attacker.x || fromY !== attacker.y)) {
    const ghost = { ...attacker, x: fromX, y: fromY };
    const units2 = units.map(u => (u === attacker ? ghost : u));
    counterFixed = forecastStrike(map, units2, defender, ghost, { fromX: defender.x, fromY: defender.y });
  }
  const strikes = strike.doubles ? 2 : 1;
  return {
    strike, counter: counterFixed, strikes,
    lethal: strike.damage * strikes >= defender.hp,
    expected: strike.damage * strikes * (strike.hit / 100),
  };
}

// Resolve one strike with the supplied RNG. Mutates defender.hp; the caller
// turns the returned event into animation, sound and log lines.
export function resolveStrike(map, units, attacker, defender, rng, opts = {}) {
  const fc = forecastStrike(map, units, attacker, defender, opts);
  const roll = Math.floor(rng() * 100);
  if (roll >= fc.hit) {
    const why = fc.terrainName === 'Forest' ? 'forest cover'
      : fc.terrainName === 'Fort' ? 'the fort wall'
      : fc.terrainName === 'Hill' ? 'the high ground' : 'a quick sidestep';
    return { kind: 'miss', attacker, defender, why, hit: fc.hit };
  }
  const crit = Math.floor(rng() * 100) < fc.crit;
  const damage = crit ? fc.damage * 2 : fc.damage;
  defender.hp = Math.max(0, defender.hp - damage);
  return { kind: crit ? 'crit' : 'hit', attacker, defender, damage, died: defender.hp <= 0 };
}

// Splash victims for fire/hex weapons: foes of the attacker beside the target.
export function splashVictims(units, attacker, target) {
  const splash = CLASSES[attacker.cls].splash || 0;
  if (!splash) return [];
  return units.filter(u => u.hp > 0 && u !== target && u.side !== attacker.side
    && manhattan(u, target) === 1)
    .map(u => ({ unit: u, damage: splash }));
}
