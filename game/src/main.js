// main.js — Ember Banner Tactics game state and turn flow.
// Player phase: select a unit, preview its move path, move, then strike,
// heal or wait with a damage forecast before committing. Enemy phase: each
// foe plans with ai.js and acts in turn-order. Three maps, one campaign.

import { GRID_W, GRID_H, TILE, CLASSES, WEAPON_ICON, makeRng, tileKey, manhattan } from './config.js';
import { MAPS, PLAYER_SQUAD } from './maps.js';
import { terrainAt, glyphAt, unitAt, movementRange, pathTo, tilesInRange, targetsFrom, dangerZone } from './board.js';
import { forecastExchange, resolveStrike, splashVictims } from './combat.js';
import { planEnemyMove, turnOrder } from './ai.js';
import { drawBoard, tileCenter } from './render.js';
import { sfx, startMusic, setMuted, isMuted } from './audio.js';

const $ = id => document.getElementById(id);
const canvas = $('board');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const sleep = ms => new Promise(r => setTimeout(r, ms));

const state = {
  mapIndex: 0, map: MAPS[0], units: [], phase: 'title', turn: 1,
  selected: null, mode: 'idle', moveTiles: null, attackTiles: null,
  healTiles: null, targets: [], healTargets: [], path: null,
  cursor: { x: 1, y: 3 }, hover: null, forecastTarget: null,
  danger: null, showDanger: false, floaters: [], effects: [],
  busy: false, current: null, pendingMove: null,
  rng: makeRng(Number(params.get('seed')) || 20261213),
  stats: { kills: 0, strikes: 0, heals: 0, turns: 0 },
  squadHp: {}, logLines: [],
};

function makeUnit(cls, name, side, x, y, hp) {
  return { cls, name, side, x, y, hp: hp ?? CLASSES[cls].hp, acted: false, renderX: x, renderY: y, flash: 0 };
}

function loadMap(index, keepHp) {
  state.mapIndex = index;
  state.map = MAPS[index];
  state.turn = 1;
  state.units = [];
  PLAYER_SQUAD.forEach((member, i) => {
    const start = state.map.playerStart[i];
    let hp = CLASSES[member.cls].hp;
    if (keepHp && state.squadHp[member.name] != null) {
      const carried = state.squadHp[member.name];
      hp = carried <= 0 ? Math.ceil(hp / 2) : Math.min(hp, carried + Math.ceil((hp - carried) / 2));
    }
    state.units.push(makeUnit(member.cls, member.name, 'ally', start.x, start.y, hp));
  });
  for (const foe of state.map.enemies) state.units.push(makeUnit(foe.cls, foe.name, 'foe', foe.x, foe.y));
  clearSelection();
  state.phase = 'player';
  state.danger = dangerZone(state.map, state.units);
  log(`— ${state.map.title} —`, 'sys');
  log(state.map.intro, 'sys');
  updateUI();
}

function allies() { return state.units.filter(u => u.side === 'ally' && u.hp > 0); }
function foes() { return state.units.filter(u => u.side === 'foe' && u.hp > 0); }
function log(text, cls = '') {
  state.logLines.push({ text, cls });
  if (state.logLines.length > 60) state.logLines.shift();
  $('battle-log').innerHTML = state.logLines.map(l => `<div class="${l.cls}">${l.text}</div>`).join('');
  $('battle-log').scrollTop = 1e6;
}
function floater(unit, text, color, size = 26) {
  const { px, py } = tileCenter(unit.renderX ?? unit.x, unit.renderY ?? unit.y);
  state.floaters.push({ x: px, y: py - 34, text, color, size, start: performance.now() });
}

// ---------- selection & overlays ----------
function clearSelection() {
  state.selected = null; state.mode = 'idle'; state.moveTiles = null;
  state.attackTiles = null; state.healTiles = null; state.targets = [];
  state.healTargets = []; state.path = null; state.forecastTarget = null;
  state.pendingMove = null;
}

function selectUnit(unit) {
  clearSelection();
  state.selected = unit;
  state.mode = 'selecting';
  state.moveTiles = movementRange(state.map, state.units, unit);
  refreshActionTiles(unit.x, unit.y);
  sfx.select();
  updateUI();
}

// Red attack ring + green heal ring from a given tile (current or post-move).
function refreshActionTiles(fromX, fromY) {
  const unit = state.selected;
  state.attackTiles = tilesInRange(state.map, unit, fromX, fromY);
  state.targets = targetsFrom(state.map, state.units, unit, fromX, fromY, 'foe');
  if (CLASSES[unit.cls].healPower) {
    state.healTiles = [];
    for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
      const d = Math.abs(x - fromX) + Math.abs(y - fromY);
      if (d >= 1 && d <= 2) state.healTiles.push({ x, y });
    }
    state.healTargets = allies().filter(u => u !== unit && u.hp < CLASSES[u.cls].hp
      && manhattan({ x: fromX, y: fromY }, u) >= 1 && manhattan({ x: fromX, y: fromY }, u) <= 2);
  } else { state.healTiles = null; state.healTargets = []; }
}

// ---------- animation helpers ----------
async function animatePath(unit, path) {
  for (const step of path.slice(1)) {
    const x0 = unit.renderX, y0 = unit.renderY;
    const t0 = performance.now(), dur = 150;
    sfx.move();
    await new Promise(done => {
      const tick = now => {
        const t = Math.min(1, (now - t0) / dur);
        unit.renderX = x0 + (step.x - x0) * t;
        unit.renderY = y0 + (step.y - y0) * t - Math.sin(t * Math.PI) * 0.12;
        if (t < 1) requestAnimationFrame(tick); else done();
      };
      requestAnimationFrame(tick);
    });
    unit.x = step.x; unit.y = step.y; unit.renderX = step.x; unit.renderY = step.y;
  }
}

async function lunge(unit, toward) {
  const x0 = unit.renderX, y0 = unit.renderY;
  const dx = Math.sign(toward.x - unit.x) * 0.32, dy = Math.sign(toward.y - unit.y) * 0.32;
  const t0 = performance.now();
  await new Promise(done => {
    const tick = now => {
      const t = Math.min(1, (now - t0) / 240);
      const k = Math.sin(t * Math.PI);
      unit.renderX = x0 + dx * k; unit.renderY = y0 + dy * k;
      if (t < 1) requestAnimationFrame(tick); else { unit.renderX = x0; unit.renderY = y0; done(); }
    };
    requestAnimationFrame(tick);
  });
}

async function projectile(from, to, color, arc = 46) {
  const a = tileCenter(from.renderX ?? from.x, from.renderY ?? from.y);
  const b = tileCenter(to.x, to.y);
  const fx = { x0: a.px, y0: a.py - 14, x1: b.px, y1: b.py - 10, start: performance.now(), dur: 300, color, arc, radius: 5.5 };
  state.effects.push(fx);
  await sleep(310);
  state.effects = state.effects.filter(e => e !== fx);
}

// ---------- combat execution ----------
async function performStrike(attacker, defender, movedTiles) {
  const weapon = CLASSES[attacker.cls].weapon;
  if (weapon === 'bow') { sfx.bow(); await projectile(attacker, defender, '#ffd98a'); }
  else if (weapon === 'fire' || weapon === 'hex' || weapon === 'light') {
    sfx.fire(); await projectile(attacker, defender, weapon === 'light' ? '#ffe9a8' : weapon === 'fire' ? '#ff8a3d' : '#b48ae8', 18);
  } else { sfx.sword(); await lunge(attacker, defender); }
  const event = resolveStrike(state.map, state.units, attacker, defender, state.rng, { movedTiles });
  state.stats.strikes++;
  if (event.kind === 'miss') {
    sfx.miss();
    floater(defender, 'MISS', '#d8d8d8', 24);
    log(`${attacker.name} misses ${defender.name} — ${event.why} (needed ≤${event.hit}).`,
      attacker.side === 'ally' ? 'ally-hit' : 'foe-hit');
  } else {
    defender.flash = performance.now() + 220;
    sfx.hurt();
    floater(defender, `${event.kind === 'crit' ? 'CRIT ' : ''}-${event.damage}`,
      event.kind === 'crit' ? '#ffd23d' : defender.side === 'ally' ? '#ff8a7a' : '#ffffff',
      event.kind === 'crit' ? 32 : 27);
    log(`${attacker.name} ${event.kind === 'crit' ? 'crits' : 'hits'} ${defender.name} for ${event.damage}.`,
      attacker.side === 'ally' ? 'ally-hit' : 'foe-hit');
    if (event.died) {
      sfx.death();
      floater(defender, 'FALLEN', '#ff5a4a', 22);
      log(`${defender.name} has fallen!`, 'sys');
      if (defender.side === 'foe') state.stats.kills++;
    }
  }
  updateUI();
  await sleep(360);
  return event;
}

async function performAttack(attacker, defender, movedTiles) {
  const fc = forecastExchange(state.map, state.units, attacker, defender, { movedTiles });
  await performStrike(attacker, defender, movedTiles);
  // Ember/hex splash scorches neighbours of the target.
  for (const splash of splashVictims(state.units, attacker, defender)) {
    splash.unit.hp = Math.max(0, splash.unit.hp - splash.damage);
    floater(splash.unit, `-${splash.damage} 🔥`, '#ffab5e', 21);
    log(`Splash burns ${splash.unit.name} for ${splash.damage}.`, attacker.side === 'ally' ? 'ally-hit' : 'foe-hit');
    if (splash.unit.hp <= 0) { log(`${splash.unit.name} has fallen!`, 'sys'); if (splash.unit.side === 'foe') state.stats.kills++; }
  }
  if (defender.hp > 0 && attacker.hp > 0 && fc.counter) {
    await sleep(140);
    await performStrike(defender, attacker, 0);
  }
  if (fc.strike.doubles && defender.hp > 0 && attacker.hp > 0) {
    log(`${attacker.name} strikes again — speed tells!`, attacker.side === 'ally' ? 'ally-hit' : 'foe-hit');
    await performStrike(attacker, defender, movedTiles);
  }
  state.danger = dangerZone(state.map, state.units);
  updateUI();
}

async function performHeal(cleric, ally) {
  sfx.heal();
  const amount = Math.min(CLASSES[cleric.cls].healPower, CLASSES[ally.cls].hp - ally.hp);
  ally.hp += amount;
  state.stats.heals++;
  floater(ally, `+${amount} ✚`, '#7be382', 27);
  log(`${cleric.name} mends ${ally.name} for ${amount} HP.`, 'ally-hit');
  updateUI();
  await sleep(420);
}

// ---------- turn flow ----------
function checkEnd() {
  if (!allies().length) { endCampaign(false); return true; }
  const bossDown = state.map.bossObjective && !foes().some(u => u.cls === 'warlord');
  if (bossDown || !foes().length) {
    if (state.mapIndex >= MAPS.length - 1) endCampaign(true);
    else mapCleared();
    return true;
  }
  return false;
}

function finishUnit(unit) {
  unit.acted = true;
  clearSelection();
  state.danger = dangerZone(state.map, state.units);
  updateUI();
  if (checkEnd()) return;
  if (state.phase === 'player' && allies().every(u => u.acted)) {
    log('All units have acted — enemy phase.', 'sys');
    setTimeout(() => { if (state.phase === 'player' && !state.busy) enemyPhase(); }, 550);
  }
}

async function enemyPhase() {
  if (state.phase !== 'player') return;
  state.phase = 'enemy';
  clearSelection();
  sfx.turn();
  log(`— Enemy phase · turn ${state.turn} —`, 'sys');
  fortHeal('foe');
  updateUI();
  await sleep(650);
  for (const foe of turnOrder(state.units).filter(u => u.side === 'foe')) {
    if (foe.hp <= 0 || state.phase !== 'enemy') continue;
    state.current = foe;
    updateUI();
    const plan = planEnemyMove(state.map, state.units, foe);
    if (plan.path.length > 1) await animatePath(foe, plan.path);
    if (plan.target && plan.target.hp > 0) {
      state.forecastTarget = null;
      await performAttack(foe, plan.target, plan.movedTiles || (plan.path.length - 1));
    } else {
      await sleep(180);
    }
    foe.acted = true;
    updateUI();
    if (checkEnd()) { state.current = null; return; }
    await sleep(160);
  }
  state.current = null;
  state.turn++;
  state.stats.turns++;
  state.phase = 'player';
  for (const u of state.units) u.acted = false;
  fortHeal('ally');
  state.danger = dangerZone(state.map, state.units);
  sfx.turn();
  log(`— Player phase · turn ${state.turn} —`, 'sys');
  updateUI();
}

function fortHeal(side) {
  for (const u of state.units.filter(u => u.side === side && u.hp > 0)) {
    const ground = terrainAt(state.map, u.x, u.y);
    if (ground.heal && u.hp < CLASSES[u.cls].hp) {
      const amount = Math.min(ground.heal, CLASSES[u.cls].hp - u.hp);
      u.hp += amount;
      floater(u, `+${amount}`, '#7be382', 20);
      log(`${u.name} rests on the fort and recovers ${amount} HP.`, side === 'ally' ? 'ally-hit' : 'foe-hit');
    }
  }
}

// ---------- player input ----------
async function handleTileClick(x, y) {
  if (state.busy || state.phase !== 'player') return;
  startMusic();
  const clicked = unitAt(state.units, x, y);
  const sel = state.selected;

  if (sel && state.mode === 'moved') {
    if (clicked && state.targets.includes(clicked)) {
      if (state.forecastTarget !== clicked) { state.forecastTarget = clicked; sfx.select(); updateUI(); return; }
      state.busy = true;
      const moved = state.pendingMove.movedTiles;
      clearSelection();
      await performAttack(sel, clicked, moved);
      state.busy = false;
      finishUnit(sel);
      return;
    }
    if (clicked && state.healTargets.includes(clicked)) {
      state.busy = true; clearSelection();
      await performHeal(sel, clicked);
      state.busy = false; finishUnit(sel);
      return;
    }
    if (clicked === sel) { finishUnit(sel); return; } // wait in place
    return;
  }

  if (sel && state.mode === 'selecting') {
    if (clicked && state.targets.includes(clicked)) { // strike without moving
      if (state.forecastTarget !== clicked) { state.forecastTarget = clicked; sfx.select(); updateUI(); return; }
      state.busy = true; clearSelection();
      await performAttack(sel, clicked, 0);
      state.busy = false; finishUnit(sel);
      return;
    }
    if (clicked && state.healTargets.includes(clicked)) {
      state.busy = true; clearSelection();
      await performHeal(sel, clicked);
      state.busy = false; finishUnit(sel);
      return;
    }
    const node = state.moveTiles.get(tileKey(x, y));
    if (node && !clicked) {
      const path = pathTo(state.moveTiles, x, y);
      state.busy = true;
      state.pendingMove = { fromX: sel.x, fromY: sel.y, movedTiles: path.length - 1 };
      state.path = null;
      await animatePath(sel, path);
      state.busy = false;
      state.mode = 'moved';
      state.moveTiles = null;
      refreshActionTiles(sel.x, sel.y);
      state.forecastTarget = null;
      log(`${sel.name} moves${state.pendingMove.movedTiles >= 3 && CLASSES[sel.cls].weapon === 'lance' ? ' — charge ready (+3)' : ''}. Choose: strike, heal or wait.`);
      updateUI();
      return;
    }
    if (clicked === sel) { // stay and act from here
      state.pendingMove = { fromX: sel.x, fromY: sel.y, movedTiles: 0 };
      state.mode = 'moved'; state.moveTiles = null;
      refreshActionTiles(sel.x, sel.y);
      updateUI();
      return;
    }
  }

  if (clicked && clicked.side === 'ally' && !clicked.acted) { selectUnit(clicked); return; }
  clearSelection();
  updateUI();
}

function undoMove() {
  const sel = state.selected;
  if (!sel || state.mode !== 'moved' || !state.pendingMove) return;
  sel.x = state.pendingMove.fromX; sel.y = state.pendingMove.fromY;
  sel.renderX = sel.x; sel.renderY = sel.y;
  selectUnit(sel);
  log(`${sel.name} steps back.`);
}

canvas.addEventListener('click', event => {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((event.clientX - rect.left) / TILE);
  const y = Math.floor((event.clientY - rect.top) / TILE);
  if (x >= 0 && x < GRID_W && y >= 0 && y < GRID_H) { state.cursor = { x, y }; handleTileClick(x, y); }
});
canvas.addEventListener('mousemove', event => {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((event.clientX - rect.left) / TILE);
  const y = Math.floor((event.clientY - rect.top) / TILE);
  if (x < 0 || x >= GRID_W || y < 0 || y >= GRID_H) return;
  if (state.hover && state.hover.x === x && state.hover.y === y) return;
  state.hover = { x, y };
  state.cursor = { x, y };
  if (state.selected && state.mode === 'selecting' && state.moveTiles?.has(tileKey(x, y))) {
    state.path = pathTo(state.moveTiles, x, y);
  } else state.path = null;
  const hovered = unitAt(state.units, x, y);
  if (state.selected && hovered && state.targets.includes(hovered)) {
    if (state.forecastTarget !== hovered) { state.forecastTarget = hovered; updateUI(); }
  }
  updateUnitCard();
});

document.addEventListener('keydown', event => {
  const key = event.key.toLowerCase();
  if (['arrowup','arrowdown','arrowleft','arrowright',' '].includes(key)) event.preventDefault();
  if (state.phase === 'title' && (key === 'enter' || key === ' ')) { startCampaign(); return; }
  const moves = { arrowup:[0,-1], w:[0,-1], arrowdown:[0,1], s:[0,1], arrowleft:[-1,0], a:[-1,0], arrowright:[1,0], d:[1,0] };
  // D is danger toggle, so WASD uses W/A/S + arrows for right; keep D for danger.
  if (key === 'd') { state.showDanger = !state.showDanger; log(`Danger zone ${state.showDanger ? 'shown — red tiles are where foes can strike' : 'hidden'}.`); updateUI(); return; }
  if (moves[key] && key !== 'd') {
    state.cursor.x = Math.max(0, Math.min(GRID_W - 1, state.cursor.x + moves[key][0]));
    state.cursor.y = Math.max(0, Math.min(GRID_H - 1, state.cursor.y + moves[key][1]));
    if (state.selected && state.mode === 'selecting' && state.moveTiles?.has(tileKey(state.cursor.x, state.cursor.y))) {
      state.path = pathTo(state.moveTiles, state.cursor.x, state.cursor.y);
    } else state.path = null;
    updateUnitCard();
    return;
  }
  if (key === 'enter' || key === ' ') handleTileClick(state.cursor.x, state.cursor.y);
  else if (key === 'escape') { if (state.mode === 'moved') undoMove(); else { clearSelection(); updateUI(); } }
  else if (key === 'tab') {
    event.preventDefault();
    const ready = allies().filter(u => !u.acted);
    if (ready.length) {
      const next = ready[(ready.indexOf(state.selected) + 1) % ready.length];
      state.cursor = { x: next.x, y: next.y };
      selectUnit(next);
    }
  }
  else if (key === 'e' && state.phase === 'player' && !state.busy) enemyPhase();
  else if (key === 'm') { setMuted(!isMuted()); log(isMuted() ? 'Sound muted.' : 'Sound on.'); if (!isMuted()) startMusic(); }
  else if (key === 'h') showHelp();
});

// ---------- sidebar / HUD ----------
function focusUnit() {
  if (state.forecastTarget) return state.selected;
  if (state.hover) { const u = unitAt(state.units, state.hover.x, state.hover.y); if (u) return u; }
  return state.current || state.selected || allies().find(u => !u.acted) || allies()[0] || null;
}

function updateUnitCard() {
  const unit = focusUnit();
  const card = $('unit-card');
  if (!unit) { card.innerHTML = '<p>—</p>'; return; }
  const cls = CLASSES[unit.cls];
  const ground = terrainAt(state.map, unit.x, unit.y);
  const frac = unit.hp / cls.hp;
  card.className = `panel ${unit.side}`;
  card.innerHTML = `
    <div class="uc-head">
      <div class="uc-badge">${cls.glyph}</div>
      <div><div class="uc-name">${unit.name}${cls.boss ? ' 👑' : ''}</div>
      <div class="uc-class">${cls.label} · ${WEAPON_ICON[cls.weapon]} range ${cls.range[0]}–${cls.range[1]}${cls.weapon === 'bow' && glyphAt(state.map, unit.x, unit.y) === 'h' ? '+1' : ''}</div></div>
    </div>
    <div class="hpbar ${frac <= 0.35 ? 'low' : ''}"><div style="width:${frac * 100}%"></div><span>HP ${unit.hp} / ${cls.hp}</span></div>
    <div class="stat-grid">
      <div><b>${cls.atk}</b><i>ATK</i></div><div><b>${cls.def}</b><i>DEF</i></div>
      <div><b>${cls.spd}</b><i>SPD</i></div><div><b>${cls.skl}</b><i>SKL</i></div>
      <div><b>${cls.move}</b><i>MOVE</i></div><div><b>${cls.range[0]}–${cls.range[1]}</b><i>RANGE</i></div>
    </div>
    <p class="ability-line"><b>${cls.ability}:</b> ${cls.abilityText}</p>
    <p class="terrain-line">Standing on ${ground.name}${ground.def ? ` · +${ground.def} DEF` : ''}${ground.avoid ? ` · +${ground.avoid} avoid` : ''}${ground.heal ? ` · heals ${ground.heal}/turn` : ''}${unit.acted ? ' · already acted' : ''}</p>`;
}

function updateForecast() {
  const box = $('forecast');
  const attacker = state.selected, defender = state.forecastTarget;
  if (!attacker || !defender || defender.hp <= 0) { box.className = 'panel hidden'; return; }
  const moved = state.mode === 'moved' && state.pendingMove ? state.pendingMove.movedTiles : 0;
  const fc = forecastExchange(state.map, state.units, attacker, defender, { movedTiles: moved });
  box.className = 'panel';
  box.innerHTML = `
    <h2>⚔ COMBAT FORECAST — click ${defender.name} again to strike</h2>
    <div class="fc-row"><span><b>${attacker.name}</b><br><span class="fc-sub">${WEAPON_ICON[CLASSES[attacker.cls].weapon]} ${CLASSES[attacker.cls].label}</span></span>
      <span class="fc-big">${fc.strike.damage}${fc.strikes > 1 ? ' ×2' : ''}</span>
      <span class="fc-sub">dmg · ${fc.strike.hit}% hit · ${fc.strike.crit}% crit</span></div>
    <div class="fc-vs">▼ vs ${defender.name} · HP ${defender.hp}${fc.lethal ? ' · <span class="fc-kill">LETHAL</span>' : ''} · ${fc.strike.terrainName} cover ▼</div>
    <div class="fc-row"><span class="fc-sub">Counter</span>
      ${fc.counter
        ? `<span class="fc-big" style="color:#ff9a8a">${fc.counter.damage}</span><span class="fc-sub">dmg · ${fc.counter.hit}% hit</span>`
        : '<span class="fc-sub"><b>none — out of their range</b></span>'}</div>`;
}

function updateActions() {
  const box = $('actions');
  const sel = state.selected;
  let html = '';
  if (state.phase === 'player' && sel && state.mode === 'moved') {
    html += `<span class="hint"><b>${sel.name}</b> — ${state.targets.length ? 'click a red-marked foe to strike' : 'no foe in range'}${state.healTargets.length ? ', or a ✚ ally to heal' : ''}.</span>`;
    if (state.forecastTarget) html += `<button class="danger" id="btn-strike">⚔ Strike ${state.forecastTarget.name}</button>`;
    html += `<button id="btn-wait">Wait</button><button class="secondary" id="btn-undo">↩ Undo move</button>`;
  } else if (state.phase === 'player' && sel) {
    html += `<span class="hint"><b>${sel.name}</b> selected — blue tiles are the move range (forest/hill cost 2), red ring is weapon range. Click a tile to move, a foe to strike from here.</span>`;
    if (state.forecastTarget) html += `<button class="danger" id="btn-strike">⚔ Strike ${state.forecastTarget.name}</button>`;
    html += `<button class="secondary" id="btn-cancel">Cancel</button>`;
  } else if (state.phase === 'player') {
    const ready = allies().filter(u => !u.acted).length;
    html += `<span class="hint">${ready} unit${ready === 1 ? '' : 's'} ready. Click a blue-banner unit, or press Tab.</span>`;
  } else if (state.phase === 'enemy') {
    html += `<span class="hint">Enemy phase — ${state.current ? `${state.current.name} is acting…` : 'the foe moves…'}</span>`;
  }
  if (state.phase === 'player') {
    html += `<button id="btn-danger" class="secondary">${state.showDanger ? 'Hide' : 'Show'} danger zone (D)</button>`;
    html += `<button id="btn-end" class="danger">End turn ⏭ (E)</button>`;
  }
  box.innerHTML = html;
  $('btn-end')?.addEventListener('click', () => { if (!state.busy) enemyPhase(); });
  $('btn-danger')?.addEventListener('click', () => { state.showDanger = !state.showDanger; updateUI(); });
  $('btn-wait')?.addEventListener('click', () => { if (state.selected) finishUnit(state.selected); });
  $('btn-undo')?.addEventListener('click', undoMove);
  $('btn-cancel')?.addEventListener('click', () => { clearSelection(); updateUI(); });
  $('btn-strike')?.addEventListener('click', () => {
    if (state.forecastTarget) handleTileClick(state.forecastTarget.x, state.forecastTarget.y);
  });
}

function updateTurnOrder() {
  const order = turnOrder(state.units);
  $('turn-order').innerHTML = order.map(u => {
    const cls = CLASSES[u.cls];
    const current = state.current === u || state.selected === u;
    return `<span class="order-chip ${u.side} ${u.acted ? 'done' : ''} ${current ? 'current' : ''}" title="${u.name} · ${cls.label} · SPD ${cls.spd}">
      <span class="dot">${cls.glyph}</span>${u.name}${u.acted ? ' ✓' : ''}</span>`;
  }).join('');
}

function updateUI() {
  const banner = $('phase-banner');
  banner.textContent = state.phase === 'enemy' ? '⚔ ENEMY PHASE' : state.phase === 'over' ? 'BATTLE OVER' : '⚑ PLAYER PHASE';
  banner.className = state.phase === 'enemy' ? 'enemy' : '';
  $('turn-counter').textContent = `${state.map.title} · Turn ${state.turn}`;
  $('objective-text').textContent = state.map.objective;
  $('enemy-count').textContent = `· ${foes().length} foe${foes().length === 1 ? '' : 's'} left`;
  updateTurnOrder();
  updateUnitCard();
  updateForecast();
  updateActions();
}

// ---------- overlays ----------
function showOverlay(html) { const o = $('overlay'); o.innerHTML = html; o.className = 'show'; }
function hideOverlay() { const o = $('overlay'); o.className = ''; o.innerHTML = ''; }

function showTitle() {
  state.phase = 'title';
  showOverlay(`<div class="sheet">
    <div class="kicker">A TURN-BASED TACTICS CAMPAIGN · 3 MAPS</div>
    <h1><span class="ember">EMBER</span> BANNER</h1>
    <p>Lead five banner-companions across a river ford, through a thornwood ambush
    and into the ashen keep. Positioning is everything: forests blunt arrows, hills
    extend them, forts mend wounds — and every strike shows its forecast first.</p>
    <div class="roster"><span>♞ Bram · Knight</span><span>➶ Sella · Archer</span><span>✦ Ivo · Ember Mage</span><span>✚ Maren · Cleric</span><span>⚑ Tamsin · Rider</span></div>
    <button id="btn-start">⚑ Begin the campaign</button>
    <button id="btn-how" class="secondary">How to play</button>
    <p style="font-size:13px;color:#8a5f14">Mouse + keyboard · D danger zone · Tab next unit · E end turn</p>
  </div>`);
  $('btn-start').addEventListener('click', startCampaign);
  $('btn-how').addEventListener('click', showHelp);
  updateUI();
}

function showHelp() {
  const wasTitle = state.phase === 'title';
  showOverlay(`<div class="sheet">
    <div class="kicker">HOW TO PLAY</div>
    <h1 style="font-size:36px">Win the grid</h1>
    <table>
      <tr><td><b>Move</b></td><td>Click a unit: blue tiles = move range. Forest &amp; hill cost 2, rivers block, bridges cross.</td></tr>
      <tr><td><b>Strike</b></td><td>Red ring = weapon range. Click a foe to see the forecast — damage, hit %, crit, counter — click again to commit.</td></tr>
      <tr><td><b>Speed</b></td><td>SPD 4+ above the foe strikes twice. The turn-order bar (top) shows who acts fastest.</td></tr>
      <tr><td><b>Terrain</b></td><td>Forest +2 DEF/+20 avoid · Hill +1 DEF, archer +1 range · Fort +3 DEF, heals 4 a turn.</td></tr>
      <tr><td><b>Combos</b></td><td>Knight's Bulwark shields neighbours · Mage splash burns clusters · Rider Charge +3 · Cleric Mend +12.</td></tr>
      <tr><td><b>Keys</b></td><td>Arrows/WAS cursor · Enter confirm · Tab next unit · D danger zone · E end turn · M mute.</td></tr>
    </table>
    <button id="btn-close-help">Back to battle</button>
  </div>`);
  $('btn-close-help').addEventListener('click', () => { if (wasTitle) showTitle(); else hideOverlay(); });
}

function mapCleared() {
  state.phase = 'over';
  for (const u of state.units.filter(u => u.side === 'ally')) state.squadHp[u.name] = u.hp;
  sfx.victory();
  const next = MAPS[state.mapIndex + 1];
  showOverlay(`<div class="sheet">
    <div class="kicker">${state.map.title.toUpperCase()} — CLEARED</div>
    <h1 style="font-size:42px">⚑ <span class="ember">Victory!</span></h1>
    <p>The banner still flies. The squad recovers half its wounds on the march
    (the fallen return at half strength).</p>
    <div class="stats">
      <div><b>${state.turn}</b><i>TURNS</i></div>
      <div><b>${state.stats.kills}</b><i>FOES FELLED</i></div>
      <div><b>${allies().length}/5</b><i>STANDING</i></div>
    </div>
    <p><b>Next: ${next.title}</b> — ${next.objective}.</p>
    <button id="btn-next">March on ⏭</button>
  </div>`);
  $('btn-next').addEventListener('click', () => { hideOverlay(); loadMap(state.mapIndex + 1, true); });
  updateUI();
}

function endCampaign(won) {
  state.phase = 'over';
  clearSelection();
  if (won) sfx.victory(); else sfx.defeat();
  const totalTurns = state.stats.turns + state.turn;
  const grade = !won ? 'The banner falls…' : totalTurns <= 16 ? 'S — Legend of the Ford' : totalTurns <= 24 ? 'A — Banner Captain' : 'B — Ember Veteran';
  showOverlay(`<div class="sheet">
    <div class="kicker">${won ? 'THE ASHEN KEEP HAS FALLEN' : 'THE SQUAD HAS FALLEN'}</div>
    <h1 style="font-size:46px">${won ? '👑 <span class="ember">Campaign won!</span>' : '💀 Defeat'}</h1>
    <p>${won ? 'Warlord Karvath is defeated and the ember banner flies over the keep. The valley is free.' : 'The raiders hold the valley… this time. Regroup, use the terrain, and try again.'}</p>
    <div class="stats">
      <div><b>${state.stats.turns + state.turn}</b><i>TOTAL TURNS</i></div>
      <div><b>${state.stats.kills}</b><i>FOES FELLED</i></div>
      <div><b>${state.stats.heals}</b><i>MENDS</i></div>
      <div><b>${grade.split(' ')[0]}</b><i>GRADE</i></div>
    </div>
    <p><b>${grade}</b></p>
    <button id="btn-again">↻ Play again</button>
  </div>`);
  $('btn-again').addEventListener('click', startCampaign);
  updateUI();
}

function startCampaign() {
  hideOverlay();
  state.squadHp = {};
  state.stats = { kills: 0, strikes: 0, heals: 0, turns: 0 };
  state.logLines = [];
  state.rng = makeRng(Number(params.get('seed')) || (Date.now() % 2147483647));
  loadMap(0, false);
  startMusic();
}

// ---------- deterministic screenshot states (?shot=…) ----------
function place(name, x, y, hp, acted = false) {
  const u = state.units.find(u => u.name === name);
  if (u) { u.x = x; u.y = y; u.renderX = x; u.renderY = y; if (hp != null) u.hp = hp; u.acted = acted; }
  return u;
}

function setupShot(name) {
  hideOverlay();
  if (name === 'cover') {
    loadMap(0, false);
    state.turn = 3;
    place('Bram', 5, 4, 24); place('Sella', 4, 3, 21); place('Ivo', 3, 5, 16);
    place('Maren', 3, 4, 20, true); place('Tamsin', 6, 5, 19);
    place('Ghor', 8, 4, 18); place('Vex', 7, 3, 20); place('Mogg', 8, 6, 32);
    place('Sister Ash', 9, 4, 18); place('Rusk', 8, 7, 24); place('Pell', 10, 6, 13);
    state.logLines = [];
    log('— Player phase · turn 3 —', 'sys');
    log('Tamsin charges Rusk for 9 — charge bonus!', 'ally-hit');
    log('Vex misses Bram — forest cover (needed ≤58).', 'foe-hit');
    log('Maren mends Bram for 12 HP.', 'ally-hit');
    const sella = state.units.find(u => u.name === 'Sella');
    selectUnit(sella);
    state.forecastTarget = state.units.find(u => u.name === 'Vex');
    state.cursor = { x: 7, y: 2 };
    updateUI();
  } else if (name === 'ambush') {
    loadMap(1, false);
    state.turn = 2;
    place('Bram', 5, 5, 22); place('Sella', 4, 6, 17); place('Ivo', 6, 6, 19);
    place('Maren', 5, 7, 20); place('Tamsin', 6, 4, 25);
    place('Ghor', 6, 2, 26); place('Mogg', 3, 4, 32);
    state.showDanger = true;
    state.danger = dangerZone(state.map, state.units);
    state.logLines = [];
    log('— Map 2 · Thornwood Ambush —', 'sys');
    log('Danger zone shown — red tiles are where foes can strike.', 'sys');
    log('Fen hits Ivo for 7.', 'foe-hit');
    const tamsin = state.units.find(u => u.name === 'Tamsin');
    selectUnit(tamsin);
    state.path = pathTo(state.moveTiles, 9, 3) || pathTo(state.moveTiles, 8, 3);
    state.cursor = { x: 9, y: 3 };
    updateUI();
  } else if (name === 'keep') {
    loadMap(2, false);
    state.turn = 4;
    state.phase = 'enemy';
    place('Bram', 5, 5, 18); place('Sella', 4, 6, 14); place('Ivo', 7, 6, 11);
    place('Maren', 6, 7, 20); place('Tamsin', 6, 4, 16);
    place('Karvath', 6, 3, 31); place('Ghor', 4, 3, 20); place('Mogg', 8, 3, 32);
    state.current = state.units.find(u => u.name === 'Karvath');
    state.selected = null;
    state.attackTiles = tilesInRange(state.map, state.current, 6, 3);
    state.targets = [state.units.find(u => u.name === 'Tamsin')];
    state.showDanger = true;
    state.danger = dangerZone(state.map, state.units);
    state.logLines = [];
    log('— Enemy phase · turn 4 —', 'sys');
    log('Karvath hits Tamsin for 9.', 'foe-hit');
    log('Sister Ash misses Bram — the fort wall (needed ≤61).', 'foe-hit');
    const tamsin = state.units.find(u => u.name === 'Tamsin');
    const bram = state.units.find(u => u.name === 'Bram');
    floater(tamsin, '-9', '#ff8a7a', 30);
    floater(bram, 'MISS', '#d8d8d8', 24);
    state.cursor = { x: 6, y: 3 };
    updateUI();
  } else if (name === 'victory') {
    loadMap(2, false);
    state.turn = 6;
    state.stats = { kills: 19, strikes: 41, heals: 5, turns: 9 };
    place('Bram', 5, 3, 16); place('Sella', 4, 4, 14); place('Ivo', 7, 4, 9);
    place('Maren', 6, 5, 20); place('Tamsin', 6, 2, 12);
    for (const foe of foes()) foe.hp = 0;
    state.logLines = [];
    log('Karvath has fallen!', 'sys');
    endCampaign(true);
  }
}

// ---------- boot & render loop ----------
loadMap(0, false);
const shot = params.get('shot');
if (shot) setupShot(shot); else showTitle();

function frame(now) {
  state.floaters = state.floaters.filter(f => now - f.start < 1300);
  drawBoard(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
