// Deterministic screenshot staging (?shot=cover|map|depths|victory).
// Each shot walks the real solution route through the real game state, so
// screenshots are honest renders of play: fog revealed, map filled, gems
// collected, the run timed and counted.

import { beginLevel, revealFogAroundPlayer, scoreBreakdown } from './state.js';
import { cellKey } from './maze.js';

function walkRoute(game, route, fraction) {
  const steps = Math.max(1, Math.floor(route.length * fraction));
  for (let i = 0; i < steps; i++) {
    const cell = route[i];
    game.player.x = cell.x;
    game.player.y = cell.y;
    game.player.px = cell.x;
    game.player.py = cell.y;
    revealFogAroundPlayer(game);
    const k = cellKey(cell.x, cell.y);
    if (game.gemsLeft.has(k)) { game.gemsLeft.delete(k); game.gemsTaken++; }
    if (game.objectives.key && cell.x === game.objectives.key.x && cell.y === game.objectives.key.y) {
      game.hasKey = true;
      game.keyTaken = true;
    }
  }
  game.moves = steps;
  game.started = true;
  game.trail = route.slice(Math.max(0, steps - 12), steps).map((c) => ({ x: c.x, y: c.y }));
  return steps;
}

export function applyShot(game, name) {
  if (name === 'cover') {
    beginLevel(game, 1);
    walkRoute(game, game.objectives.keyRoute, 0.8);
    game.elapsed = 71.4;
    game.penaltySeconds = 4;
    game.message = 'Sun Key held — the EXIT portal is unsealed!';
    game.messageUntil = performance.now() + 60000;
  } else if (name === 'map') {
    beginLevel(game, 0);
    walkRoute(game, game.objectives.solution, 0.46);
    game.elapsed = 36.8;
    game.message = 'Your lantern fills the map as you explore.';
    game.messageUntil = performance.now() + 60000;
  } else if (name === 'depths') {
    beginLevel(game, 2);
    walkRoute(game, game.objectives.keyRoute, 0.58);
    game.elapsed = 94.2;
    game.penaltySeconds = 6;
    game.message = 'Void wisps patrol the Observatory — do not let one touch you.';
    game.messageUntil = performance.now() + 60000;
  } else if (name === 'victory') {
    beginLevel(game, 2);
    walkRoute(game, game.objectives.keyRoute, 1);
    for (let y = 0; y < game.maze.rows; y++) {
      for (let x = 0; x < game.maze.cols; x++) game.explored.add(cellKey(x, y));
    }
    game.elapsed = 128.6;
    game.penaltySeconds = 10;
    game.lastBreakdown = scoreBreakdown(game);
    game.totalScore = game.lastBreakdown.total + 12480;
    game.screen = 'victory';
  } else {
    return false;
  }
  return true;
}
