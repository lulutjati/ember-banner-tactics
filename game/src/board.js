// board.js — grid queries: terrain lookup, Dijkstra movement ranges with
// terrain costs, path reconstruction, attack-range rings and danger zones.

import { GRID_W, GRID_H, TERRAIN, CLASSES, tileKey, manhattan } from './config.js';

export function inBounds(x, y) { return x >= 0 && y >= 0 && x < GRID_W && y < GRID_H; }
export function glyphAt(map, x, y) { return map.rows[y][x]; }
export function terrainAt(map, x, y) { return TERRAIN[glyphAt(map, x, y)] || TERRAIN['.']; }
export function unitAt(units, x, y) { return units.find(u => u.hp > 0 && u.x === x && u.y === y) || null; }

// Dijkstra from the unit's tile. Allies may be passed through but not stopped
// on; enemies block entirely. Returns Map key -> {x, y, cost, prev}.
export function movementRange(map, units, unit) {
  const budget = CLASSES[unit.cls].move;
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, prev: null };
  best.set(tileKey(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > best.get(tileKey(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = terrainAt(map, nx, ny).moveCost;
      if (!isFinite(step)) continue;
      const occ = unitAt(units, nx, ny);
      if (occ && occ.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const key = tileKey(nx, ny);
      if (!best.has(key) || cost < best.get(key).cost) {
        const node = { x: nx, y: ny, cost, prev: cur };
        best.set(key, node);
        queue.push(node);
      }
    }
  }
  // Tiles occupied by anyone (except the mover) are not legal stops.
  for (const [key, node] of [...best]) {
    const occ = unitAt(units, node.x, node.y);
    if (occ && occ !== unit) best.delete(key);
  }
  return best;
}

export function pathTo(range, x, y) {
  let node = range.get(tileKey(x, y));
  if (!node) return null;
  const path = [];
  while (node) { path.unshift({ x: node.x, y: node.y }); node = node.prev; }
  return path;
}

// Effective weapon range, including the archer hill bonus.
export function weaponRange(map, unit, fromX = unit.x, fromY = unit.y) {
  const [lo, hi] = CLASSES[unit.cls].range;
  const hillBonus = CLASSES[unit.cls].weapon === 'bow' && glyphAt(map, fromX, fromY) === 'h' ? 1 : 0;
  return [lo, hi + hillBonus];
}

export function tilesInRange(map, unit, fromX, fromY) {
  const [lo, hi] = weaponRange(map, unit, fromX, fromY);
  const tiles = [];
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    const d = Math.abs(x - fromX) + Math.abs(y - fromY);
    if (d >= lo && d <= hi) tiles.push({ x, y });
  }
  return tiles;
}

// Every tile any living enemy could strike next phase (move + weapon ring).
export function dangerZone(map, units) {
  const danger = new Set();
  for (const foe of units.filter(u => u.side === 'foe' && u.hp > 0)) {
    const reach = movementRange(map, units, foe);
    for (const node of reach.values()) {
      for (const t of tilesInRange(map, foe, node.x, node.y)) danger.add(tileKey(t.x, t.y));
    }
  }
  return danger;
}

export function targetsFrom(map, units, unit, fromX, fromY, wantSide) {
  const [lo, hi] = weaponRange(map, unit, fromX, fromY);
  return units.filter(u => u.hp > 0 && u.side === wantSide && u !== unit
    && manhattan({ x: fromX, y: fromY }, u) >= lo
    && manhattan({ x: fromX, y: fromY }, u) <= hi);
}
