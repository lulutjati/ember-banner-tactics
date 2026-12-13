// ai.js — enemy decision-making. Each foe scores every tile it can reach
// combined with every target it could strike from there, using the same
// forecast maths the player sees, then takes the best-scoring plan.

import { CLASSES, manhattan } from './config.js';
import { movementRange, pathTo, targetsFrom, terrainAt } from './board.js';
import { forecastExchange } from './combat.js';

// How much danger a tile invites: expected counter / next-phase punishment
// is approximated by nearby player threat, so foes prefer cover and range.
function exposure(units, foe, x, y) {
  let threat = 0;
  for (const p of units.filter(u => u.side === 'ally' && u.hp > 0)) {
    const reach = CLASSES[p.cls].move + CLASSES[p.cls].range[1];
    if (Math.abs(p.x - x) + Math.abs(p.y - y) <= reach) threat += CLASSES[p.cls].atk * 0.22;
  }
  return threat;
}

export function planEnemyMove(map, units, foe) {
  const reach = movementRange(map, units, foe);
  const players = units.filter(u => u.side === 'ally' && u.hp > 0);
  if (!players.length) return { path: [{ x: foe.x, y: foe.y }], target: null };
  let best = null;

  for (const node of reach.values()) {
    const path = pathTo(reach, node.x, node.y);
    const movedTiles = path.length - 1;
    const ground = terrainAt(map, node.x, node.y);
    const cover = ground.def * 1.6 + ground.avoid * 0.05;
    const targets = targetsFrom(map, units, foe, node.x, node.y, 'ally');

    if (!targets.length) {
      // No shot from here: advance toward the nearest player, preferring
      // cover and tiles that set up next turn's strike.
      const nearest = Math.min(...players.map(p => manhattan(node, p)));
      const score = -nearest * 2.2 + cover - exposure(units, foe, node.x, node.y) * 0.35
        + (foe.hp < CLASSES[foe.cls].hp * 0.35 && ground.heal ? 6 : 0);
      if (!best || score > best.score) best = { score, path, target: null, dest: node };
      continue;
    }
    for (const target of targets) {
      const fc = forecastExchange(map, units, foe, target, { fromX: node.x, fromY: node.y, movedTiles });
      let score = fc.expected * 2.4 + cover - exposure(units, foe, node.x, node.y) * 0.5;
      if (fc.lethal) score += 26;                                  // finish a unit
      if (target.cls === 'cleric') score += 7;                     // hunt the healer
      if (target.cls === 'mage' || target.cls === 'archer') score += 3.5;
      score += (1 - target.hp / CLASSES[target.cls].hp) * 6;       // focus the wounded
      if (fc.counter) score -= fc.counter.damage * (fc.counter.hit / 100) * 1.1;
      if (CLASSES[foe.cls].splash) {                               // value a cluster
        const clustered = units.filter(u => u.side === 'ally' && u.hp > 0 && u !== target
          && manhattan(u, target) === 1).length;
        score += clustered * CLASSES[foe.cls].splash * 1.4;
      }
      if (!best || score > best.score) best = { score, path, target, dest: node, movedTiles };
    }
  }
  return best;
}

// Turn order: fastest first, ties broken by side then name, stable all map.
export function turnOrder(units) {
  return units.filter(u => u.hp > 0).slice().sort((a, b) =>
    CLASSES[b.cls].spd - CLASSES[a.cls].spd
    || (a.side === b.side ? a.name.localeCompare(b.name) : a.side === 'ally' ? -1 : 1));
}
