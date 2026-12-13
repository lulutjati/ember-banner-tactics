// art.js — all board art is drawn procedurally on canvas: terrain tiles with
// trees, hills, rivers, bridges, forts and walls, plus a distinct silhouette
// for every unit class so the grid reads at a glance, even shrunk.

import { TILE } from './config.js';

function hash(x, y) { let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967296; }

const GRASS = ['#7fae4e', '#76a548', '#86b654', '#7aa84c'];

export function drawTerrainTile(ctx, glyph, x, y, px, py) {
  const r = hash(x, y);
  // Base ground: chequered meadow so the grid is always readable.
  ctx.fillStyle = glyph === '~' ? '#2e6fb8' : glyph === 'w' ? '#5c5c66' : GRASS[Math.floor(r * 4)];
  ctx.fillRect(px, py, TILE, TILE);
  if ((x + y) % 2 === 0 && glyph !== '~' && glyph !== 'w') {
    ctx.fillStyle = 'rgba(255,255,220,0.07)'; ctx.fillRect(px, py, TILE, TILE);
  }
  // Grass flecks.
  if ('.fhrF'.includes(glyph)) {
    ctx.strokeStyle = 'rgba(46,90,32,0.5)'; ctx.lineWidth = 1.6;
    for (let i = 0; i < 5; i++) {
      const gx = px + 8 + hash(x * 9 + i, y) * 56, gy = py + 10 + hash(x, y * 7 + i) * 52;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 6); ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 7); ctx.stroke();
    }
  }
  const cx = px + TILE / 2, cy = py + TILE / 2;
  if (glyph === '~') {
    ctx.strokeStyle = 'rgba(200,235,255,0.75)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 20 + r * 6;
      ctx.beginPath();
      ctx.moveTo(px + 8, wy);
      ctx.quadraticCurveTo(px + 24, wy - 7, px + 38, wy);
      ctx.quadraticCurveTo(px + 52, wy + 7, px + 64, wy);
      ctx.stroke();
    }
  } else if (glyph === '=') {
    ctx.fillStyle = '#9a6b3f'; ctx.fillRect(px, py + 6, TILE, TILE - 12);
    ctx.fillStyle = '#b07f4c';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 3 + i * 18, py + 8, 14, TILE - 16);
    ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 2;
    ctx.strokeRect(px + 1, py + 7, TILE - 2, TILE - 14);
    ctx.beginPath(); ctx.moveTo(px, py + 12); ctx.lineTo(px + TILE, py + 12);
    ctx.moveTo(px, py + TILE - 12); ctx.lineTo(px + TILE, py + TILE - 12); ctx.stroke();
  } else if (glyph === 'r') {
    ctx.fillStyle = '#c2a878'; ctx.fillRect(px + 14, py, TILE - 28, TILE);
    ctx.fillStyle = 'rgba(120,92,52,0.5)';
    for (let i = 0; i < 4; i++) ctx.beginPath(), ctx.arc(px + 22 + hash(i, x + y) * 28, py + 10 + i * 17, 3, 0, 7), ctx.fill();
  } else if (glyph === 'f') {
    drawTree(ctx, cx - 16, cy + 8, 0.85); drawTree(ctx, cx + 15, cy + 4, 1.05); drawTree(ctx, cx + 1, cy - 12, 0.7);
  } else if (glyph === 'h') {
    ctx.fillStyle = '#a8a04e';
    ctx.beginPath(); ctx.ellipse(cx, cy + 14, 30, 20, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#bcb45e';
    ctx.beginPath(); ctx.ellipse(cx - 4, cy + 10, 22, 15, 0, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(90,80,30,0.6)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy + 16, 17, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    ctx.fillStyle = '#8d8d99';
    ctx.beginPath(); ctx.arc(cx + 18, cy + 16, 6, 0, 7); ctx.arc(cx - 20, cy + 18, 4.5, 0, 7); ctx.fill();
  } else if (glyph === 'F' || glyph === 'g') {
    ctx.fillStyle = glyph === 'F' ? '#9a9aa6' : '#7a6a55';
    ctx.fillRect(px + 7, py + 7, TILE - 14, TILE - 14);
    ctx.strokeStyle = '#55555f'; ctx.lineWidth = 2.5; ctx.strokeRect(px + 7, py + 7, TILE - 14, TILE - 14);
    ctx.fillStyle = '#b8b8c4';
    for (const [bx, by] of [[7,7],[TILE-19,7],[7,TILE-19],[TILE-19,TILE-19]]) ctx.fillRect(px + bx, py + by, 12, 12);
    if (glyph === 'F') {
      ctx.fillStyle = '#e8641e';
      ctx.beginPath(); ctx.moveTo(cx, py + 12); ctx.lineTo(cx + 13, py + 17); ctx.lineTo(cx, py + 23); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#4a3418'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(cx, py + 11); ctx.lineTo(cx, py + 30); ctx.stroke();
    } else {
      ctx.strokeStyle = '#4a3a26'; ctx.lineWidth = 3;
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(cx + i * 13, py + 12); ctx.lineTo(cx + i * 13, py + TILE - 12); ctx.stroke(); }
    }
  } else if (glyph === 'w') {
    ctx.fillStyle = '#6d6d78'; ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = '#484852'; ctx.lineWidth = 2;
    for (let row = 0; row < 4; row++) {
      ctx.beginPath(); ctx.moveTo(px, py + row * 18); ctx.lineTo(px + TILE, py + row * 18); ctx.stroke();
      for (let col = 0; col < 3; col++) {
        const bx = px + ((col + (row % 2) * 0.5) * 24) % TILE;
        ctx.beginPath(); ctx.moveTo(bx, py + row * 18); ctx.lineTo(bx, py + row * 18 + 18); ctx.stroke();
      }
    }
    ctx.fillStyle = '#83838f'; ctx.fillRect(px, py, TILE, 7);
  }
  ctx.strokeStyle = 'rgba(40,60,25,0.28)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

function drawTree(ctx, x, y, s) {
  ctx.fillStyle = '#6e4a26'; ctx.fillRect(x - 2.5 * s, y - 4 * s, 5 * s, 12 * s);
  ctx.fillStyle = '#2f6b35';
  ctx.beginPath(); ctx.arc(x, y - 14 * s, 14 * s, 0, 7); ctx.fill();
  ctx.fillStyle = '#3a7d40';
  ctx.beginPath(); ctx.arc(x - 6 * s, y - 20 * s, 10 * s, 0, 7); ctx.arc(x + 7 * s, y - 19 * s, 9 * s, 0, 7); ctx.fill();
  ctx.fillStyle = '#4c9950';
  ctx.beginPath(); ctx.arc(x - 3 * s, y - 24 * s, 6.5 * s, 0, 7); ctx.fill();
}

// ---- unit sprites: one silhouette per class, side-coloured cloak/banner ----
const SIDE = {
  ally: { main: '#2e7fd9', dark: '#1d5fa8', trim: '#ffd98a' },
  foe: { main: '#d93a2e', dark: '#a8231a', trim: '#ffb03a' },
};

export function drawUnitSprite(ctx, unit, cx, cy, opts = {}) {
  const c = SIDE[unit.side];
  const bob = opts.bob || 0;
  const big = unit.cls === 'warlord' || unit.cls === 'brute' ? 1.18 : 1;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(big, big);
  // Ground shadow + side ring.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(0, 24, 19, 6.5, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = c.main; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 24, 19, 6.5, 0, 0, 7); ctx.stroke();

  if (unit.cls === 'rider' || unit.cls === 'warg') drawMount(ctx, unit, c);
  else drawBody(ctx, unit, c);
  drawHeadgear(ctx, unit, c);
  drawWeapon(ctx, unit, c);
  ctx.restore();
}

function drawBody(ctx, unit, c) {
  const robe = unit.cls === 'cleric' ? '#f3ead2' : unit.cls === 'mage' || unit.cls === 'hexer' ? '#5a3d8a' : c.main;
  ctx.fillStyle = robe;
  ctx.beginPath();
  ctx.moveTo(-13, 24); ctx.quadraticCurveTo(-15, -2, -8, -10);
  ctx.lineTo(8, -10); ctx.quadraticCurveTo(15, -2, 13, 24); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = c.trim; ctx.fillRect(-9, 6, 18, 3.4); // belt / sash
  if (unit.cls === 'knight' || unit.cls === 'warlord' || unit.cls === 'brute') {
    ctx.fillStyle = '#c8ccd4'; // breastplate
    ctx.beginPath(); ctx.moveTo(-9, -9); ctx.lineTo(9, -9); ctx.lineTo(7, 6); ctx.lineTo(-7, 6); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7a7f8a'; ctx.stroke();
    ctx.fillStyle = c.main; ctx.beginPath(); ctx.arc(0, -2, 3.4, 0, 7); ctx.fill();
  }
  if (unit.cls === 'cleric') {
    ctx.fillStyle = '#e8b93d';
    ctx.fillRect(-1.8, -6, 3.6, 11); ctx.fillRect(-5, -2.5, 10, 3.6);
  }
  // Head.
  ctx.fillStyle = '#f0c297';
  ctx.beginPath(); ctx.arc(0, -17, 8.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#241a12';
  ctx.beginPath(); ctx.arc(-3, -17.5, 1.3, 0, 7); ctx.arc(3, -17.5, 1.3, 0, 7); ctx.fill();
}

function drawMount(ctx, unit, c) {
  const horse = unit.cls === 'rider';
  ctx.fillStyle = horse ? '#8a5a34' : '#5c5c66';
  ctx.beginPath(); ctx.ellipse(-2, 13, 21, 10.5, 0, 0, 7); ctx.fill();      // barrel
  ctx.beginPath(); ctx.ellipse(16, 3, 9, 6, -0.6, 0, 7); ctx.fill();        // neck/head
  ctx.strokeStyle = horse ? '#6e4525' : '#43434c'; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
  for (const lx of [-15, -7, 7, 14]) { ctx.beginPath(); ctx.moveTo(lx, 19); ctx.lineTo(lx + (lx < 0 ? -2 : 2), 27); ctx.stroke(); }
  ctx.strokeStyle = horse ? '#4a3418' : '#33333c'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(-21, 8); ctx.quadraticCurveTo(-27, 16, -24, 24); ctx.stroke(); // tail
  ctx.fillStyle = horse ? '#4a3418' : '#33333c';
  ctx.beginPath(); ctx.moveTo(9, -4); ctx.lineTo(15, -11); ctx.lineTo(17, -3); ctx.closePath(); ctx.fill(); // ear/mane
  ctx.fillStyle = '#241a12'; ctx.beginPath(); ctx.arc(19, 1, 1.6, 0, 7); ctx.fill();
  ctx.fillStyle = c.main; ctx.fillRect(-11, 4, 17, 8);                       // saddle cloth
  ctx.strokeStyle = c.trim; ctx.lineWidth = 1.8; ctx.strokeRect(-11, 4, 17, 8);
  // Rider torso above the saddle.
  ctx.fillStyle = c.main;
  ctx.beginPath(); ctx.moveTo(-8, 6); ctx.quadraticCurveTo(-9, -8, -4, -13);
  ctx.lineTo(5, -13); ctx.quadraticCurveTo(9, -6, 7, 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f0c297'; ctx.beginPath(); ctx.arc(0, -19, 7.6, 0, 7); ctx.fill();
  ctx.fillStyle = '#241a12';
  ctx.beginPath(); ctx.arc(-2.6, -19.5, 1.2, 0, 7); ctx.arc(2.6, -19.5, 1.2, 0, 7); ctx.fill();
}

function drawHeadgear(ctx, unit, c) {
  const top = unit.cls === 'rider' || unit.cls === 'warg' ? -26 : -25;
  if (unit.cls === 'knight' || unit.cls === 'warlord') {
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath(); ctx.arc(0, top + 7, 9.4, Math.PI, 0); ctx.fill();
    ctx.fillRect(-9.4, top + 6, 18.8, 3.4);
    ctx.fillStyle = c.main; // plume
    ctx.beginPath(); ctx.moveTo(-2, top - 3); ctx.quadraticCurveTo(7, top - 9, 11, top + 1);
    ctx.quadraticCurveTo(4, top - 1, -2, top + 2); ctx.closePath(); ctx.fill();
    if (unit.cls === 'warlord') { // dread horns
      ctx.strokeStyle = '#3a2c1e'; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-8, top + 4); ctx.quadraticCurveTo(-17, top - 2, -16, top - 11); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(8, top + 4); ctx.quadraticCurveTo(17, top - 2, 16, top - 11); ctx.stroke();
    }
  } else if (unit.cls === 'mage' || unit.cls === 'hexer') {
    ctx.fillStyle = unit.cls === 'mage' ? '#e8641e' : '#3d2a5e';
    ctx.beginPath(); ctx.moveTo(-11, top + 8); ctx.lineTo(3, top - 15); ctx.lineTo(11, top + 8); ctx.closePath(); ctx.fill();
    ctx.fillRect(-13, top + 7, 26, 3.6);
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(3, top - 15, 3, 0, 7); ctx.fill();
  } else if (unit.cls === 'archer' || unit.cls === 'skirmisher') {
    ctx.fillStyle = unit.cls === 'archer' ? '#2f6b35' : '#4a3a26';
    ctx.beginPath(); ctx.arc(0, top + 8, 10, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-10, top + 8); ctx.lineTo(0, top - 4); ctx.lineTo(10, top + 8); ctx.closePath(); ctx.fill();
  } else if (unit.cls === 'cleric') {
    ctx.fillStyle = '#f7ecd2';
    ctx.beginPath(); ctx.arc(0, top + 8, 9.6, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#e8b93d'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(0, top - 4, 6.5, 2.4, 0, 0, 7); ctx.stroke(); // halo
  } else if (unit.cls === 'brute') {
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-7, top + 4); ctx.quadraticCurveTo(-15, top, -15, top - 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(7, top + 4); ctx.quadraticCurveTo(15, top, 15, top - 8); ctx.stroke();
    ctx.fillStyle = '#5a4630'; ctx.fillRect(-8, top + 5, 16, 4);
  } else { // riders: cap + banner plume
    ctx.fillStyle = c.dark;
    ctx.beginPath(); ctx.arc(0, top + 7, 8.4, Math.PI, 0); ctx.fill();
    ctx.fillStyle = c.trim; ctx.fillRect(-8.4, top + 6, 16.8, 2.8);
  }
}

function drawWeapon(ctx, unit, c) {
  ctx.lineCap = 'round';
  if (unit.cls === 'knight') {
    ctx.fillStyle = c.main; // shield
    ctx.beginPath(); ctx.moveTo(-19, -6); ctx.lineTo(-9, -6); ctx.lineTo(-9, 8);
    ctx.quadraticCurveTo(-14, 15, -19, 8); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = c.trim; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(-14, 2, 3, 0, 7); ctx.fill();
    ctx.strokeStyle = '#dfe3ea'; ctx.lineWidth = 3.4; // sword
    ctx.beginPath(); ctx.moveTo(12, 4); ctx.lineTo(23, -13); ctx.stroke();
    ctx.strokeStyle = '#8a5f14'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(15, 7); ctx.stroke();
  } else if (unit.cls === 'archer' || unit.cls === 'skirmisher') {
    ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 3.2; // bow
    ctx.beginPath(); ctx.arc(13, -2, 15, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(17.5, -16); ctx.lineTo(17.5, 12); ctx.stroke();
    ctx.strokeStyle = '#dfe3ea'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(22, -2); ctx.stroke();
  } else if (unit.cls === 'mage' || unit.cls === 'hexer' || unit.cls === 'cleric') {
    ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 3.2; // staff
    ctx.beginPath(); ctx.moveTo(14, 18); ctx.lineTo(17, -16); ctx.stroke();
    const orb = unit.cls === 'cleric' ? '#ffe9a8' : unit.cls === 'mage' ? '#ff8a3d' : '#b48ae8';
    ctx.fillStyle = orb; ctx.beginPath(); ctx.arc(17.5, -20, 5.6, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(15.8, -22, 1.9, 0, 7); ctx.fill();
  } else if (unit.cls === 'rider' || unit.cls === 'warg') {
    ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 3; // lance
    ctx.beginPath(); ctx.moveTo(6, 2); ctx.lineTo(27, -18); ctx.stroke();
    ctx.fillStyle = '#dfe3ea';
    ctx.beginPath(); ctx.moveTo(27, -18); ctx.lineTo(21, -17); ctx.lineTo(25, -12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c.main; // pennant
    ctx.beginPath(); ctx.moveTo(20, -12); ctx.lineTo(6, -8); ctx.lineTo(18, -4); ctx.closePath(); ctx.fill();
  } else { // brute / warlord axe
    ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(12, 10); ctx.lineTo(20, -14); ctx.stroke();
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath(); ctx.moveTo(20, -16); ctx.quadraticCurveTo(31, -12, 29, -1);
    ctx.quadraticCurveTo(23, -5, 19, -4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7a7f8a'; ctx.lineWidth = 1.6; ctx.stroke();
  }
}
