// The minimap that fills as you go: explored corridors light up and stay
// lit, unexplored ground stays black, and the exit beacon is always
// marked so the way out is worth finding from the first step.

import { cellKey } from './maze.js';
import { exploredPercent } from './state.js';

export function drawMinimap(ctx, game, x, y, w, h) {
  const { maze, level, objectives } = game;
  const theme = level.theme;
  ctx.save();
  ctx.fillStyle = '#05070d';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const pad = 10;
  const cw = (w - pad * 2) / maze.cols;
  const ch = (h - pad * 2 - 26) / maze.rows;
  const cell = Math.min(cw, ch);
  const ox = x + (w - cell * maze.cols) / 2;
  const oy = y + 8 + (h - 26 - cell * maze.rows) / 2;

  for (let cy = 0; cy < maze.rows; cy++) {
    for (let cx = 0; cx < maze.cols; cx++) {
      const seen = game.explored.has(cellKey(cx, cy));
      ctx.fillStyle = seen ? theme.wallTop : 'rgba(255,255,255,0.055)';
      ctx.globalAlpha = seen ? 0.62 : 1;
      ctx.fillRect(ox + cx * cell, oy + cy * cell, cell + 0.5, cell + 0.5);
    }
  }
  ctx.globalAlpha = 1;
  // Explored walls are inked in, so the filled map reads as corridors.
  ctx.strokeStyle = 'rgba(2,8,6,0.85)';
  ctx.lineWidth = Math.max(1.4, cell * 0.22);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let cy = 0; cy < maze.rows; cy++) {
    for (let cx = 0; cx < maze.cols; cx++) {
      if (!game.explored.has(cellKey(cx, cy))) continue;
      const w = maze.walls[cy * maze.cols + cx];
      if (w & 1) { ctx.moveTo(ox + cx * cell, oy + cy * cell); ctx.lineTo(ox + (cx + 1) * cell, oy + cy * cell); }
      if (w & 8) { ctx.moveTo(ox + cx * cell, oy + cy * cell); ctx.lineTo(ox + cx * cell, oy + (cy + 1) * cell); }
      if (w & 4) { ctx.moveTo(ox + cx * cell, oy + (cy + 1) * cell); ctx.lineTo(ox + (cx + 1) * cell, oy + (cy + 1) * cell); }
      if (w & 2) { ctx.moveTo(ox + (cx + 1) * cell, oy + cy * cell); ctx.lineTo(ox + (cx + 1) * cell, oy + (cy + 1) * cell); }
    }
  }
  ctx.stroke();

  // Exit beacon: always marked, pulsing so the eye finds it at a glance.
  const ex = ox + (objectives.exit.x + 0.5) * cell;
  const ey = oy + (objectives.exit.y + 0.5) * cell;
  const pulse = 3 + Math.sin(performance.now() / 280) * 1.4;
  ctx.fillStyle = theme.exit;
  ctx.beginPath(); ctx.arc(ex, ey, Math.max(3.4, cell * 0.34), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = theme.exit;
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(ex, ey, Math.max(5, cell * 0.34) + pulse, 0, Math.PI * 2); ctx.stroke();

  if (objectives.key && !game.keyTaken && game.explored.has(cellKey(objectives.key.x, objectives.key.y))) {
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(ox + (objectives.key.x + 0.5) * cell, oy + (objectives.key.y + 0.5) * cell, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const px = ox + (game.player.px + 0.5) * cell;
  const py = oy + (game.player.py + 0.5) * cell;
  ctx.fillStyle = '#fff7ed';
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(px, py, Math.max(3.6, cell * 0.36), 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  ctx.fillStyle = theme.ink;
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MAP FILLS AS YOU EXPLORE — ' + exploredPercent(game) + '%', x + w / 2, y + h - 10);
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
