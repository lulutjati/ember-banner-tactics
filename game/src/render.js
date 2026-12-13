// render.js — draws the whole board each frame: terrain, movement/attack
// overlays that never hide the tiles beneath, unit sprites with name plates
// and HP bars, the keyboard cursor, path preview and floating combat text.

import { GRID_W, GRID_H, TILE, CLASSES, tileKey } from './config.js';
import { glyphAt } from './board.js';
import { drawTerrainTile, drawUnitSprite } from './art.js';

export function tileCenter(x, y) { return { px: x * TILE + TILE / 2, py: y * TILE + TILE / 2 }; }

function overlayTile(ctx, x, y, fill, stroke) {
  ctx.fillStyle = fill;
  ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2.4; ctx.strokeRect(x * TILE + 3, y * TILE + 3, TILE - 6, TILE - 6); }
}

export function drawBoard(ctx, view, now) {
  const { map, units } = view;
  ctx.clearRect(0, 0, GRID_W * TILE, GRID_H * TILE);
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    drawTerrainTile(ctx, glyphAt(map, x, y), x, y, x * TILE, y * TILE);
  }

  // Enemy danger zone (toggled with D): translucent so terrain stays visible.
  if (view.showDanger && view.danger) {
    for (const key of view.danger) {
      const [x, y] = key.split(',').map(Number);
      overlayTile(ctx, x, y, 'rgba(217,58,46,0.30)', null);
    }
  }
  // Movement range: blue wash + cost pips on far tiles.
  if (view.moveTiles) {
    for (const node of view.moveTiles.values()) {
      if (view.selected && node.x === view.selected.x && node.y === view.selected.y) continue;
      overlayTile(ctx, node.x, node.y, 'rgba(46,127,217,0.32)', 'rgba(160,210,255,0.9)');
    }
  }
  // Attack range ring: red wash (only tiles holding a foe get a target mark).
  if (view.attackTiles) {
    for (const t of view.attackTiles) overlayTile(ctx, t.x, t.y, 'rgba(217,58,46,0.34)', 'rgba(255,150,130,0.85)');
  }
  if (view.healTiles) {
    for (const t of view.healTiles) overlayTile(ctx, t.x, t.y, 'rgba(61,163,61,0.40)', 'rgba(170,255,170,0.9)');
  }
  // Hovered path preview with step dots.
  if (view.path && view.path.length > 1) {
    ctx.strokeStyle = 'rgba(255,217,138,0.95)'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    view.path.forEach((p, i) => {
      const { px, py } = tileCenter(p.x, p.y);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.fillStyle = '#fff3d0';
    for (const p of view.path.slice(1)) {
      const { px, py } = tileCenter(p.x, p.y);
      ctx.beginPath(); ctx.arc(px, py, 4.5, 0, 7); ctx.fill();
    }
  }

  // Units, back row first so front sprites overlap naturally.
  const sorted = units.filter(u => u.hp > 0).slice().sort((a, b) => (a.renderY ?? a.y) - (b.renderY ?? b.y));
  for (const unit of sorted) {
    const rx = unit.renderX ?? unit.x, ry = unit.renderY ?? unit.y;
    const { px, py } = tileCenter(rx, ry);
    const idle = Math.sin(now / 480 + unit.x * 1.7 + unit.y) * 1.6;
    const isCurrent = view.current === unit;
    if (view.selected === unit || isCurrent) {
      const pulse = 3 + Math.sin(now / 160) * 1.6;
      ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.ellipse(px, py + 25, 24 + pulse, 9 + pulse * 0.4, 0, 0, 7); ctx.stroke();
    }
    ctx.save();
    if (unit.acted && unit.side === 'ally' && view.phase === 'player') ctx.globalAlpha = 0.55;
    if (unit.flash > now) { ctx.shadowColor = '#fff'; ctx.shadowBlur = 22; }
    drawUnitSprite(ctx, unit, px, py + 4, { bob: idle });
    ctx.restore();
    drawNamePlate(ctx, unit, px, py);
    if (view.targets && view.targets.includes(unit)) drawTargetMark(ctx, px, py, now);
    if (view.healTargets && view.healTargets.includes(unit)) drawHealMark(ctx, px, py, now);
  }

  // Projectiles / spell bolts in flight.
  for (const fx of view.effects || []) {
    const t = Math.min(1, (now - fx.start) / fx.dur);
    const x = fx.x0 + (fx.x1 - fx.x0) * t;
    const y = fx.y0 + (fx.y1 - fx.y0) * t - Math.sin(t * Math.PI) * (fx.arc || 0);
    ctx.fillStyle = fx.color;
    ctx.shadowColor = fx.color; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(x, y, fx.radius || 5, 0, 7); ctx.fill();
    ctx.shadowBlur = 0;
  }

  // Keyboard cursor.
  if (view.cursor) {
    const { x, y } = view.cursor;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    const px = x * TILE, py = y * TILE, L = 16;
    for (const [cx, cy, dx, dy] of [[px,py,1,1],[px+TILE,py,-1,1],[px,py+TILE,1,-1],[px+TILE,py+TILE,-1,-1]]) {
      ctx.beginPath(); ctx.moveTo(cx + dx * 3, cy + dy * (L + 3)); ctx.lineTo(cx + dx * 3, cy + dy * 3); ctx.lineTo(cx + dx * (L + 3), cy + dy * 3); ctx.stroke();
    }
  }

  // Floating combat text: damage, MISS with its reason, heals, level banners.
  ctx.textAlign = 'center';
  for (const f of view.floaters || []) {
    const age = (now - f.start) / 1300;
    if (age > 1) continue;
    ctx.globalAlpha = age < 0.7 ? 1 : 1 - (age - 0.7) / 0.3;
    ctx.font = `bold ${f.size || 26}px Georgia, serif`;
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(20,12,6,0.9)';
    const fy = f.y - age * 44;
    ctx.strokeText(f.text, f.x, fy);
    ctx.fillStyle = f.color || '#fff';
    ctx.fillText(f.text, f.x, fy);
    ctx.globalAlpha = 1;
  }
}

function drawNamePlate(ctx, unit, px, py) {
  const maxHp = CLASSES[unit.cls].hp;
  const w = 58, x = px - w / 2, y = py - 46;
  ctx.fillStyle = 'rgba(20,14,8,0.72)';
  ctx.beginPath(); ctx.roundRect(x - 2, y - 13, w + 4, 24, 6); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 11.5px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(unit.name, px, y - 2);
  ctx.fillStyle = '#171009'; ctx.fillRect(x, y + 2, w, 6.5);
  const frac = Math.max(0, unit.hp / maxHp);
  ctx.fillStyle = frac > 0.5 ? '#5fd35f' : frac > 0.25 ? '#ffb03a' : '#ff5a4a';
  ctx.fillRect(x + 0.5, y + 2.5, (w - 1) * frac, 5.5);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 9px Georgia, serif';
  ctx.fillText(`${unit.hp}/${maxHp}`, px, y + 8.5);
}

function drawTargetMark(ctx, px, py, now) {
  const r = 27 + Math.sin(now / 150) * 2.5;
  ctx.strokeStyle = '#ff4a3a'; ctx.lineWidth = 3.4;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    ctx.beginPath();
    ctx.moveTo(px + Math.cos(a) * (r - 8), py + Math.sin(a) * (r - 8));
    ctx.lineTo(px + Math.cos(a) * r, py + Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.fillStyle = '#ff4a3a'; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('▼', px, py - 52);
}

function drawHealMark(ctx, px, py, now) {
  ctx.fillStyle = '#7be382'; ctx.font = `bold ${19 + Math.sin(now / 180) * 2}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillText('✚', px, py - 50);
}

export { tileKey };
