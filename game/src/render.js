// Rendering: one canvas, drawn fresh every frame. The maze reads at a
// glance (thick lit walls, dark corridors), fog dims what you have not
// explored, the exit portal beams through the fog, and the HUD keeps the
// timed, counted run in front of the player at all times.

import { VIEW, LEVELS } from './config.js';
import { cellKey } from './maze.js';
import { exploredPercent, formatTime, liveScore, parSeconds } from './state.js';
import { drawMinimap, roundRect } from './minimap.js';

export const MAZE_BOX = { x: 24, y: 88, w: 896, h: 608 };
export const PANEL = { x: 940, y: 88, w: 316, h: 608 };

export function mazeGeometry(game) {
  const cell = Math.min(MAZE_BOX.w / game.maze.cols, MAZE_BOX.h / game.maze.rows);
  return {
    cell,
    ox: MAZE_BOX.x + (MAZE_BOX.w - cell * game.maze.cols) / 2,
    oy: MAZE_BOX.y + (MAZE_BOX.h - cell * game.maze.rows) / 2,
  };
}

export function cellFromPixel(game, px, py) {
  const g = mazeGeometry(game);
  const x = Math.floor((px - g.ox) / g.cell);
  const y = Math.floor((py - g.oy) / g.cell);
  if (x < 0 || y < 0 || x >= game.maze.cols || y >= game.maze.rows) return null;
  return { x, y };
}

export function buttonRects(game) {
  if (game.screen === 'title') {
    return [
      { id: 'play', x: 490, y: 470, w: 300, h: 62, label: '▶  ENTER THE DEPTHS' },
      ...LEVELS.map((l, i) => ({
        id: 'level' + i, x: 400 + i * 170, y: 552, w: 150, h: 46,
        label: 'LEVEL ' + (i + 1), locked: i >= game.unlocked,
      })),
    ];
  }
  if (game.screen === 'complete' || game.screen === 'victory') {
    const last = game.levelIndex >= LEVELS.length - 1;
    return [
      { id: last ? 'again' : 'next', x: 490, y: 556, w: 300, h: 56, label: last ? '↻  PLAY AGAIN' : 'NEXT DEPTH  →' },
      { id: 'title', x: 540, y: 626, w: 200, h: 40, label: 'TITLE' },
    ];
  }
  if (game.screen === 'paused') {
    return [
      { id: 'resume', x: 515, y: 380, w: 250, h: 54, label: 'RESUME' },
      { id: 'restart', x: 515, y: 448, w: 250, h: 54, label: 'RESTART LEVEL' },
      { id: 'title', x: 515, y: 516, w: 250, h: 54, label: 'TITLE' },
    ];
  }
  return [
    { id: 'pause', x: 1188, y: 14, w: 40, h: 40, label: '❚❚' },
    { id: 'mute', x: 1236, y: 14, w: 40, h: 40, label: game.muted ? '✕' : '♪' },
  ];
}

export function drawScene(ctx, game, now) {
  const theme = (game.level || LEVELS[0]).theme;
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, theme.sky[0]);
  grad.addColorStop(1, theme.sky[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawBackdropStars(ctx, theme, now);

  if (game.screen === 'title') { drawTitle(ctx, game, now); return; }

  ctx.save();
  if (game.shake > 0.01) {
    const s = game.shake * game.shake * 10;
    ctx.translate(Math.sin(now / 31) * s, Math.cos(now / 37) * s);
  }
  drawMaze(ctx, game, now);
  ctx.restore();
  drawHud(ctx, game);
  drawSidePanel(ctx, game, now);

  if (game.flash > 0.01) {
    ctx.fillStyle = 'rgba(248,113,113,' + (game.flash * 0.28).toFixed(3) + ')';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  if (game.screen === 'paused') drawOverlayPanel(ctx, game, 'PAUSED', 'The lantern waits. The clock is stopped.');
  if (game.screen === 'complete') drawComplete(ctx, game, false);
  if (game.screen === 'victory') drawComplete(ctx, game, true);
}

function drawBackdropStars(ctx, theme, now) {
  ctx.save();
  for (let i = 0; i < 70; i++) {
    const x = (i * 173.3) % VIEW.width;
    const y = (i * 97.7) % VIEW.height;
    ctx.globalAlpha = 0.12 + 0.1 * Math.sin(now / 900 + i);
    ctx.fillStyle = theme.accent;
    ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawMaze(ctx, game, now) {
  const { maze, level, objectives } = game;
  const theme = level.theme;
  const g = mazeGeometry(game);
  const { cell, ox, oy } = g;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 24;
  ctx.fillStyle = theme.wallEdge;
  roundRect(ctx, ox - 10, oy - 10, cell * maze.cols + 20, cell * maze.rows + 20, 14);
  ctx.fill();
  ctx.restore();

  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      ctx.fillStyle = (x + y) % 2 ? theme.floor : theme.floorAlt;
      ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell + 0.5);
    }
  }
  drawRouteHint(ctx, game, g);
  drawItems(ctx, game, g, now);
  drawWalls(ctx, game, g);
  drawFog(ctx, game, g);
  drawExitPortal(ctx, game, g, now);
  drawSentries(ctx, game, g, now);
  drawPlayer(ctx, game, g, now);
  drawParticles(ctx, game, g);
  drawFloaters(ctx, game, g);
}

function drawRouteHint(ctx, game, g) {
  // Click-to-walk shows its planned route as dotted lantern light.
  if (!game.pathQueue.length) return;
  ctx.save();
  ctx.fillStyle = 'rgba(253,224,71,0.75)';
  for (const step of game.pathQueue) {
    ctx.beginPath();
    ctx.arc(g.ox + (step.x + 0.5) * g.cell, g.oy + (step.y + 0.5) * g.cell, Math.max(2.4, g.cell * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawWalls(ctx, game, g) {
  const { maze, level } = game;
  const theme = level.theme;
  const { cell, ox, oy } = g;
  const thick = Math.max(5, cell * 0.3);
  ctx.save();
  ctx.lineCap = 'round';
  const segments = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const w = maze.walls[y * maze.cols + x];
      if (w & 1) segments.push([ox + x * cell, oy + y * cell, ox + (x + 1) * cell, oy + y * cell]);
      if (w & 8) segments.push([ox + x * cell, oy + y * cell, ox + x * cell, oy + (y + 1) * cell]);
      if (y === maze.rows - 1 && (w & 4)) segments.push([ox + x * cell, oy + (y + 1) * cell, ox + (x + 1) * cell, oy + (y + 1) * cell]);
      if (x === maze.cols - 1 && (w & 2)) segments.push([ox + (x + 1) * cell, oy + y * cell, ox + (x + 1) * cell, oy + (y + 1) * cell]);
    }
  }
  ctx.strokeStyle = theme.wallEdge;
  ctx.lineWidth = thick + 3;
  strokeSegments(ctx, segments, 2.5);
  ctx.strokeStyle = theme.wall;
  ctx.lineWidth = thick;
  strokeSegments(ctx, segments, 0);
  ctx.strokeStyle = theme.wallTop;
  ctx.lineWidth = Math.max(2, thick * 0.34);
  ctx.globalAlpha = 0.9;
  strokeSegments(ctx, segments, -thick * 0.26);
  ctx.restore();
}

function strokeSegments(ctx, segments, dy) {
  ctx.beginPath();
  for (const [x1, y1, x2, y2] of segments) {
    ctx.moveTo(x1, y1 + dy);
    ctx.lineTo(x2, y2 + dy);
  }
  ctx.stroke();
}

function drawFog(ctx, game, g) {
  const { maze, level } = game;
  const { cell, ox, oy } = g;
  ctx.save();
  ctx.fillStyle = level.theme.fog;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!game.explored.has(cellKey(x, y))) {
        ctx.fillRect(ox + x * cell - 1, oy + y * cell - 1, cell + 2, cell + 2);
      }
    }
  }
  const px = ox + (game.player.px + 0.5) * cell;
  const py = oy + (game.player.py + 0.5) * cell;
  const light = ctx.createRadialGradient(px, py, cell * 0.4, px, py, cell * 4.4);
  light.addColorStop(0, 'rgba(254,240,138,0.30)');
  light.addColorStop(0.55, 'rgba(254,240,138,0.10)');
  light.addColorStop(1, 'rgba(254,240,138,0)');
  ctx.fillStyle = light;
  ctx.fillRect(ox - cell, oy - cell, cell * (maze.cols + 2), cell * (maze.rows + 2));
  ctx.restore();
}

function drawItems(ctx, game, g, now) {
  const { objectives } = game;
  const { cell, ox, oy } = g;
  const centre = (c) => [ox + (c.x + 0.5) * cell, oy + (c.y + 0.5) * cell];
  ctx.save();
  for (const gem of objectives.gems) {
    if (!game.gemsLeft.has(cellKey(gem.x, gem.y))) continue;
    if (!game.explored.has(cellKey(gem.x, gem.y))) continue;
    const [x, y] = centre(gem);
    const bob = Math.sin(now / 420 + gem.x * 1.7 + gem.y) * cell * 0.06;
    drawGem(ctx, x, y + bob, cell * 0.3);
  }
  for (const vent of objectives.vents) {
    if (!game.explored.has(cellKey(vent.x, vent.y))) continue;
    const [x, y] = centre(vent);
    const cooling = (game.ventCooldown.get(cellKey(vent.x, vent.y)) || 0) > now;
    drawVent(ctx, x, y, cell, now, cooling);
  }
  if (objectives.key && !game.keyTaken && game.explored.has(cellKey(objectives.key.x, objectives.key.y))) {
    const [x, y] = centre(objectives.key);
    const bob = Math.sin(now / 380) * cell * 0.07;
    const glow = ctx.createRadialGradient(x, y + bob, 2, x, y + bob, cell * 1.15);
    glow.addColorStop(0, 'rgba(251,191,36,0.55)');
    glow.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y + bob, cell * 1.15, 0, Math.PI * 2); ctx.fill();
    drawKey(ctx, x, y + bob, cell * 0.42);
    label(ctx, 'SUN KEY', x, y - cell * 0.72, '#fde68a', Math.max(11, cell * 0.36));
  }
  ctx.restore();
}

export function drawGem(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#22d3ee';
  ctx.strokeStyle = '#ecfeff';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -r); ctx.lineTo(r * 0.78, -r * 0.18); ctx.lineTo(0, r); ctx.lineTo(-r * 0.78, -r * 0.18);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.moveTo(0, -r); ctx.lineTo(r * 0.4, -r * 0.18); ctx.lineTo(-r * 0.4, -r * 0.18);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

export function drawKey(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.5);
  ctx.strokeStyle = '#fbbf24';
  ctx.fillStyle = '#f59e0b';
  ctx.lineWidth = Math.max(3, r * 0.34);
  ctx.beginPath(); ctx.arc(-r * 0.55, 0, r * 0.52, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-r * 0.08, 0); ctx.lineTo(r * 1.15, 0); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(r * 0.78, 0); ctx.lineTo(r * 0.78, r * 0.5);
  ctx.moveTo(r * 1.12, 0); ctx.lineTo(r * 1.12, r * 0.66);
  ctx.stroke();
  ctx.restore();
}

function drawVent(ctx, x, y, cell, now, cooling) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = cooling ? '#57534e' : '#7c2d12';
  ctx.strokeStyle = cooling ? '#a8a29e' : '#fb923c';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, cell * 0.34, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // A flickering flame teardrop marks the hazard at a glance.
  const flicker = Math.sin(now / 130 + x) * cell * 0.03;
  ctx.fillStyle = cooling ? '#a8a29e' : '#f97316';
  ctx.beginPath();
  ctx.moveTo(0, -cell * 0.3 + flicker);
  ctx.quadraticCurveTo(cell * 0.2, -cell * 0.02, cell * 0.13, cell * 0.16);
  ctx.quadraticCurveTo(0, cell * 0.26, -cell * 0.13, cell * 0.16);
  ctx.quadraticCurveTo(-cell * 0.2, -cell * 0.02, 0, -cell * 0.3 + flicker);
  ctx.fill();
  ctx.fillStyle = cooling ? '#e7e5e4' : '#fde68a';
  ctx.beginPath();
  ctx.arc(0, cell * 0.1, cell * 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawExitPortal(ctx, game, g, now) {
  // The way out is marked through the fog: a beam, a glowing arch and an
  // EXIT label, sealed red until the Sun Key is carried in.
  const { objectives, level } = game;
  const { cell, ox, oy } = g;
  const x = ox + (objectives.exit.x + 0.5) * cell;
  const y = oy + (objectives.exit.y + 0.5) * cell;
  const sealed = level.needsKey && !game.hasKey;
  const colour = sealed ? '#f87171' : level.theme.exit;
  ctx.save();
  const beam = ctx.createLinearGradient(x, y - cell * 5.2, x, y);
  beam.addColorStop(0, 'rgba(74,222,128,0)');
  beam.addColorStop(1, sealed ? 'rgba(248,113,113,0.4)' : 'rgba(74,222,128,0.5)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(x - cell * 0.16, y);
  ctx.lineTo(x - cell * 0.55, y - cell * 5.2);
  ctx.lineTo(x + cell * 0.55, y - cell * 5.2);
  ctx.lineTo(x + cell * 0.16, y);
  ctx.closePath(); ctx.fill();

  const pulse = 1 + Math.sin(now / 300) * 0.07;
  ctx.translate(x, y);
  ctx.scale(pulse, pulse);
  ctx.shadowColor = colour;
  ctx.shadowBlur = 22;
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(3.5, cell * 0.13);
  ctx.beginPath();
  ctx.arc(0, cell * 0.18, cell * 0.4, Math.PI, 0);
  ctx.lineTo(cell * 0.4, cell * 0.44);
  ctx.moveTo(-cell * 0.4, cell * 0.44);
  ctx.lineTo(-cell * 0.4, cell * 0.18);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = sealed ? 'rgba(248,113,113,0.3)' : 'rgba(74,222,128,0.38)';
  ctx.beginPath();
  ctx.arc(0, cell * 0.18, cell * 0.34, Math.PI, 0);
  ctx.lineTo(cell * 0.34, cell * 0.44);
  ctx.lineTo(-cell * 0.34, cell * 0.44);
  ctx.closePath(); ctx.fill();
  if (sealed) {
    ctx.strokeStyle = '#fecaca';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-cell * 0.3, -cell * 0.28); ctx.lineTo(cell * 0.3, cell * 0.36);
    ctx.moveTo(cell * 0.3, -cell * 0.28); ctx.lineTo(-cell * 0.3, cell * 0.36);
    ctx.stroke();
  }
  ctx.restore();
  label(ctx, sealed ? 'EXIT · SEALED' : 'EXIT', x, y - cell * 0.78, colour, Math.max(13, cell * 0.44));
}

function label(ctx, text, x, y, colour, size) {
  ctx.save();
  ctx.font = '900 ' + size + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(0,0,0,0.72)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawSentries(ctx, game, g, now) {
  ctx.save();
  for (const s of game.sentries) {
    if (!game.explored.has(cellKey(Math.round(s.x), Math.round(s.y)))) continue;
    const x = g.ox + (s.x + 0.5) * g.cell;
    const y = g.oy + (s.y + 0.5) * g.cell + Math.sin(now / 260 + s.x) * 3;
    const glow = ctx.createRadialGradient(x, y, 2, x, y, g.cell * 0.95);
    glow.addColorStop(0, 'rgba(192,132,252,0.65)');
    glow.addColorStop(1, 'rgba(192,132,252,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y, g.cell * 0.95, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e9d5ff';
    ctx.beginPath(); ctx.arc(x, y, g.cell * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4c1d95';
    ctx.beginPath(); ctx.arc(x - g.cell * 0.1, y - g.cell * 0.04, g.cell * 0.055, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + g.cell * 0.1, y - g.cell * 0.04, g.cell * 0.055, 0, Math.PI * 2); ctx.fill();
    label(ctx, 'WISP', x, y - g.cell * 0.52, '#d8b4fe', Math.max(10, g.cell * 0.32));
  }
  ctx.restore();
}

function drawPlayer(ctx, game, g, now) {
  const x = g.ox + (game.player.px + 0.5) * g.cell;
  const y = g.oy + (game.player.py + 0.5) * g.cell;
  const r = g.cell * 0.34;
  ctx.save();
  if (game.trail) {
    game.trail.forEach((p, i) => {
      ctx.globalAlpha = (i / game.trail.length) * 0.35;
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(g.ox + (p.x + 0.5) * g.cell, g.oy + (p.y + 0.5) * g.cell, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }
  const bob = Math.sin(now / 180) * 1.6;
  ctx.translate(x, y + bob);
  ctx.shadowColor = '#f59e0b';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff7ed';
  ctx.beginPath(); ctx.arc(0, -r * 0.12, r * 0.66, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#78350f';
  ctx.beginPath(); ctx.arc(-r * 0.24, -r * 0.2, r * 0.1, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(r * 0.24, -r * 0.2, r * 0.1, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, r * 0.05, r * 0.3, 0.25, Math.PI - 0.25); ctx.stroke();
  // The lantern that reveals the map.
  ctx.fillStyle = '#fde68a';
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 2;
  roundRect(ctx, r * 0.72, r * 0.18, r * 0.52, r * 0.66, 3);
  ctx.fill(); ctx.stroke();
  ctx.restore();
  label(ctx, 'YOU', x, y - r - 9, '#fde68a', Math.max(11, g.cell * 0.34));
}

function drawParticles(ctx, game, g) {
  ctx.save();
  for (const p of game.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(g.ox + (p.x + 0.5) * g.cell, g.oy + (p.y + 0.5) * g.cell, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFloaters(ctx, game, g) {
  for (const f of game.floaters) {
    label(ctx, f.text, g.ox + (f.x + 0.5) * g.cell, g.oy + (f.y + 0.5) * g.cell - f.rise, f.colour, 19);
  }
}

function chip(ctx, x, y, w, title, value, theme, pop) {
  ctx.save();
  ctx.translate(x + w / 2, y + 23);
  const scale = 1 + (pop || 0) * 0.12;
  ctx.scale(scale, scale);
  ctx.translate(-w / 2, -23);
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  roundRect(ctx, 0, 0, w, 46, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.stroke();
  ctx.fillStyle = theme.dim;
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, 12, 17);
  ctx.fillStyle = theme.ink;
  ctx.font = '900 21px system-ui, sans-serif';
  ctx.fillText(value, 12, 39);
  ctx.restore();
}

function drawHud(ctx, game) {
  const theme = game.level.theme;
  ctx.save();
  ctx.fillStyle = theme.ink;
  ctx.font = '900 27px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LUMEN DEPTHS', 24, 40);
  ctx.fillStyle = theme.accent;
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText('LEVEL ' + (game.levelIndex + 1) + ' · ' + game.level.name.toUpperCase()
    + ' · PAR ' + formatTime(parSeconds(game)), 24, 63);

  const total = game.elapsed + game.penaltySeconds;
  chip(ctx, 452, 12, 150, '⏱ TIME' + (game.penaltySeconds ? ' (+' + game.penaltySeconds + 's)' : ''), formatTime(total), theme);
  chip(ctx, 612, 12, 118, 'MOVES', String(game.moves), theme);
  chip(ctx, 740, 12, 132, '◆ GEMS', game.gemsTaken + ' / ' + game.objectives.gems.length, theme, game.gemPop);
  chip(ctx, 882, 12, 132, 'SUN KEY', game.level.needsKey ? (game.hasKey ? 'HELD ✓' : 'FIND IT') : 'NO SEAL', theme);
  chip(ctx, 1024, 12, 152, 'SCORE', String(liveScore(game)), theme);
  for (const b of buttonRects(game)) drawButton(ctx, b, theme, true);
  ctx.restore();
}

function drawSidePanel(ctx, game, now) {
  const theme = game.level.theme;
  const { x, y, w } = PANEL;
  ctx.save();
  ctx.fillStyle = theme.panel;
  roundRect(ctx, x, y, w, PANEL.h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.stroke();

  ctx.fillStyle = theme.ink;
  ctx.font = '900 18px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CARTOGRAPHER’S MAP', x + 18, y + 32);
  drawMinimap(ctx, game, x + 18, y + 46, w - 36, 226);

  ctx.fillStyle = theme.accent;
  ctx.font = '900 14px system-ui, sans-serif';
  ctx.fillText('OBJECTIVE', x + 18, y + 300);
  ctx.fillStyle = theme.ink;
  ctx.font = '600 16.5px system-ui, sans-serif';
  wrapText(ctx, game.level.objective, x + 18, y + 324, w - 36, 22);

  const legendY = y + 386;
  ctx.fillStyle = theme.accent;
  ctx.font = '900 14px system-ui, sans-serif';
  ctx.fillText('LEGEND', x + 18, legendY);
  legendRow(ctx, x + 30, legendY + 24, theme, 'player', 'You + lantern (reveals map)');
  legendRow(ctx, x + 30, legendY + 49, theme, 'exit', game.level.needsKey && !game.hasKey ? 'EXIT portal — sealed' : 'EXIT portal — open');
  legendRow(ctx, x + 30, legendY + 74, theme, 'key', game.hasKey ? 'Sun Key — carried ✓' : 'Sun Key — unseals exit');
  legendRow(ctx, x + 30, legendY + 99, theme, 'gem', 'Gem +150 · wrong turns cost time');
  if (game.level.vents) legendRow(ctx, x + 30, legendY + 124, theme, 'vent', 'Ember vent +4s penalty');
  if (game.level.sentries) legendRow(ctx, x + 30, legendY + 149, theme, 'wisp', 'Void wisp +6s + checkpoint');

  ctx.fillStyle = theme.dim;
  ctx.font = '600 14.5px system-ui, sans-serif';
  ctx.fillText('WASD / arrows · click a cell to walk', x + 18, y + PANEL.h - 42);
  ctx.fillText('P pause · R restart · M mute · explored ' + exploredPercent(game) + '%', x + 18, y + PANEL.h - 18);

  if (game.message && now < game.messageUntil) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, MAZE_BOX.x + 90, MAZE_BOX.y + MAZE_BOX.h - 58, MAZE_BOX.w - 180, 44, 10);
    ctx.fill();
    ctx.fillStyle = '#fef9c3';
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(game.message, MAZE_BOX.x + MAZE_BOX.w / 2, MAZE_BOX.y + MAZE_BOX.h - 30);
  }
  ctx.restore();
}

function legendRow(ctx, x, y, theme, kind, text) {
  ctx.save();
  if (kind === 'player') {
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.arc(x, y - 5, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff7ed';
    ctx.beginPath(); ctx.arc(x, y - 6, 6, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'exit') {
    ctx.strokeStyle = theme.exit; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(x, y - 1, 9, Math.PI, 0); ctx.lineTo(x + 9, y + 6);
    ctx.moveTo(x - 9, y + 6); ctx.lineTo(x - 9, y - 1); ctx.stroke();
  } else if (kind === 'key') drawKey(ctx, x, y - 5, 11);
  else if (kind === 'gem') drawGem(ctx, x, y - 5, 10);
  else if (kind === 'vent') drawVent(ctx, x, y - 5, 30, performance.now(), false);
  else if (kind === 'wisp') {
    ctx.fillStyle = '#e9d5ff';
    ctx.beginPath(); ctx.arc(x, y - 5, 9, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = theme.ink;
  ctx.font = '600 15.5px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(text, x + 24, y);
  ctx.restore();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', cy = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word; cy += lineHeight;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, cy);
}

function drawButton(ctx, b, theme, small) {
  ctx.save();
  ctx.fillStyle = b.locked ? 'rgba(255,255,255,0.08)' : theme.accent;
  roundRect(ctx, b.x, b.y, b.w, b.h, small ? 10 : 14);
  ctx.fill();
  ctx.fillStyle = b.locked ? theme.dim : '#1c1005';
  ctx.font = '900 ' + (small ? 17 : 21) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(b.locked ? '🔒 ' + b.label : b.label, b.x + b.w / 2, b.y + b.h / 2 + (small ? 6 : 7));
  ctx.restore();
}

function drawTitle(ctx, game, now) {
  const theme = LEVELS[0].theme;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = theme.accent;
  ctx.font = '900 84px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(251,191,36,0.55)';
  ctx.shadowBlur = 34;
  ctx.fillText('LUMEN DEPTHS', VIEW.width / 2, 168);
  ctx.shadowBlur = 0;
  ctx.fillStyle = theme.ink;
  ctx.font = '700 25px system-ui, sans-serif';
  ctx.fillText('A timed maze of fog, keys and a map that fills as you explore', VIEW.width / 2, 212);

  const cards = [
    ['SEE THE MAZE', 'Three themed depths,\nwalls that read at a glance'],
    ['FIND THE WAY OUT', 'The EXIT portal beams through\nfog, sealed by a Sun Key'],
    ['FILL THE MAP', 'Your lantern reveals corridors;\nthe minimap remembers'],
    ['BEAT THE CLOCK', 'Every run is timed and counted;\nwrong turns cost you'],
  ];
  cards.forEach(([title, body], i) => {
    const x = 110 + i * 272;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    roundRect(ctx, x, 252, 252, 168, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.stroke();
    ctx.fillStyle = theme.accent;
    ctx.font = '900 19px system-ui, sans-serif';
    ctx.fillText(title, x + 126, 296);
    ctx.fillStyle = theme.ink;
    ctx.font = '600 16.5px system-ui, sans-serif';
    body.split('\n').forEach((line, j) => ctx.fillText(line, x + 126, 334 + j * 26));
  });

  for (const b of buttonRects(game)) drawButton(ctx, b, theme, false);
  ctx.fillStyle = theme.dim;
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText('WASD / arrow keys move · click any explored cell to walk there · P pause · M mute', VIEW.width / 2, 652);
  ctx.restore();
}

function drawOverlayPanel(ctx, game, title, subtitle) {
  ctx.save();
  ctx.fillStyle = 'rgba(2,6,12,0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = game.level.theme.panel;
  roundRect(ctx, 440, 190, 400, 400, 20);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = game.level.theme.ink;
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText(title, VIEW.width / 2, 268);
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillStyle = game.level.theme.dim;
  ctx.fillText(subtitle, VIEW.width / 2, 304);
  for (const b of buttonRects(game)) drawButton(ctx, b, game.level.theme, false);
  ctx.restore();
}

function drawComplete(ctx, game, victory) {
  const theme = game.level.theme;
  const b = game.lastBreakdown;
  ctx.save();
  ctx.fillStyle = 'rgba(2,6,12,0.58)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = theme.panel;
  roundRect(ctx, 370, 92, 540, 590, 22);
  ctx.fill();
  ctx.strokeStyle = theme.exit;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = theme.exit;
  ctx.font = '900 38px system-ui, sans-serif';
  ctx.fillText(victory ? 'ALL DEPTHS CLEARED' : '✓ EXIT REACHED', VIEW.width / 2, 162);
  ctx.fillStyle = theme.ink;
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText('Level ' + (game.levelIndex + 1) + ' · ' + game.level.name, VIEW.width / 2, 196);

  if (b) {
    const rows = [
      ['⏱ Time (par ' + formatTime(b.par) + ')', formatTime(b.totalTime), b.timeBonus],
      ['Moves counted', String(game.moves), b.routeBonus],
      ['◆ Gems ' + game.gemsTaken + ' / ' + game.objectives.gems.length, '', b.gemBonus],
      ['Sun Key', game.keyTaken ? 'carried ✓' : '—', b.keyBonus],
      ['Map explored', exploredPercent(game) + '%', b.exploreBonus],
    ];
    ctx.font = '700 19px system-ui, sans-serif';
    rows.forEach(([name, value, points], i) => {
      const y = 252 + i * 42;
      ctx.textAlign = 'left';
      ctx.fillStyle = theme.dim;
      ctx.fillText(name, 430, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = theme.ink;
      ctx.fillText((value ? value + '   ' : '') + '+' + points, 850, y);
    });
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.moveTo(430, 466); ctx.lineTo(850, 466); ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.accent;
    ctx.font = '900 27px system-ui, sans-serif';
    ctx.fillText('LEVEL SCORE', 430, 508);
    ctx.textAlign = 'right';
    ctx.fillText(String(b.total), 850, 508);
    if (victory) {
      ctx.textAlign = 'center';
      ctx.fillStyle = theme.ink;
      ctx.font = '800 20px system-ui, sans-serif';
      ctx.fillText('Campaign total: ' + game.totalScore, VIEW.width / 2, 542);
    }
  }
  for (const btn of buttonRects(game)) drawButton(ctx, btn, theme, false);
  ctx.restore();
}
