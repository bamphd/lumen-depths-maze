// Run state: the timed, counted heart of the game. Every step is counted,
// the clock runs from the first move, penalties are itemised, and the
// score rewards a fast, direct, gem-rich route over a wandering one.

import { LEVELS, TUNING } from './config.js';
import { generateMaze, placeObjectives, verifySolvable, cellKey } from './maze.js';

export function createGame() {
  return {
    screen: 'title', // title | playing | paused | complete | victory
    levelIndex: 0,
    level: null, maze: null, objectives: null,
    player: { x: 0, y: 0, px: 0, py: 0 },
    checkpoint: { x: 0, y: 0 },
    explored: new Set(),
    gemsLeft: new Set(), vents: new Set(), ventCooldown: new Map(),
    hasKey: false, keyTaken: false,
    moves: 0, elapsed: 0, penaltySeconds: 0, gemsTaken: 0,
    started: false, finishedAt: null,
    sentries: [], particles: [], floaters: [],
    shake: 0, flash: 0, gemPop: 0, message: '', messageUntil: 0,
    totalScore: 0, lastBreakdown: null, unlocked: 1,
    pathQueue: [], heldDir: null, muted: false,
  };
}

export function beginLevel(game, levelIndex) {
  const level = LEVELS[levelIndex];
  const maze = generateMaze(level);
  const objectives = placeObjectives(maze, level);
  if (!verifySolvable(maze, objectives)) throw new Error('unsolvable level generated');
  Object.assign(game, {
    screen: 'playing', levelIndex, level, maze, objectives,
    player: { x: objectives.start.x, y: objectives.start.y, px: objectives.start.x, py: objectives.start.y },
    checkpoint: { ...objectives.start },
    explored: new Set(),
    gemsLeft: new Set(objectives.gems.map((g) => cellKey(g.x, g.y))),
    vents: new Set(objectives.vents.map((v) => cellKey(v.x, v.y))),
    ventCooldown: new Map(),
    hasKey: false, keyTaken: false,
    moves: 0, elapsed: 0, penaltySeconds: 0, gemsTaken: 0,
    started: false, finishedAt: null,
    sentries: objectives.sentries.map((s, i) => ({
      path: [{ ...s.a }, ...s.path], index: 0, dir: 1, t: i * 0.5, x: s.a.x, y: s.a.y,
    })),
    particles: [], floaters: [], shake: 0, flash: 0, gemPop: 0,
    message: level.objective, messageUntil: performance.now() + 5200,
    pathQueue: [], heldDir: null,
  });
  revealFogAroundPlayer(game);
  return game;
}

export function revealFogAroundPlayer(game) {
  // The map fills as you go: cells within lantern range are remembered
  // forever, everything else stays under fog on both maze and minimap.
  const r = TUNING.revealRadius;
  const { x, y } = game.player;
  for (let cy = Math.max(0, Math.floor(y - r)); cy <= Math.min(game.maze.rows - 1, Math.ceil(y + r)); cy++) {
    for (let cx = Math.max(0, Math.floor(x - r)); cx <= Math.min(game.maze.cols - 1, Math.ceil(x + r)); cx++) {
      if (Math.hypot(cx - x, cy - y) <= r) game.explored.add(cellKey(cx, cy));
    }
  }
}

export function exploredPercent(game) {
  return Math.round((game.explored.size / (game.maze.cols * game.maze.rows)) * 100);
}

export function parSeconds(game) {
  return Math.round(game.objectives.keyRoute.length * game.level.parSecondsPerCell);
}

export function scoreBreakdown(game) {
  const par = parSeconds(game);
  const totalTime = game.elapsed + game.penaltySeconds;
  const timeBonus = Math.max(0, Math.round(3000 * Math.min(1, par / Math.max(1, totalTime))));
  const routeBonus = Math.max(0, 2000 - Math.max(0, game.moves - game.objectives.keyRoute.length) * 8);
  const gemBonus = game.gemsTaken * TUNING.gemScore;
  const keyBonus = game.keyTaken ? TUNING.keyScore : 0;
  const exploreBonus = exploredPercent(game) * 5;
  return {
    par, totalTime, timeBonus, routeBonus, gemBonus, keyBonus, exploreBonus,
    total: timeBonus + routeBonus + gemBonus + keyBonus + exploreBonus,
  };
}

export function liveScore(game) {
  return scoreBreakdown(game).total;
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return String(m).padStart(2, '0') + ':' + s.toFixed(1).padStart(4, '0');
}
