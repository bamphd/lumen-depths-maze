// Seeded maze generation with a solvability proof.
// A randomized depth-first carve makes a spanning tree (every cell
// reachable), then braiding knocks out extra walls at dead ends so the
// player faces real route choices. Objectives are placed by BFS distance
// and the finished level is verified solvable before it is handed over.

import { mulberry32, shuffleWith, pickSpread } from './random.js';

export const DIRS = [
  { x: 0, y: -1, wall: 1, opposite: 4 }, // north
  { x: 1, y: 0, wall: 2, opposite: 8 }, // east
  { x: 0, y: 1, wall: 4, opposite: 1 }, // south
  { x: -1, y: 0, wall: 8, opposite: 2 }, // west
];

export function cellKey(x, y) {
  return x + ',' + y;
}

export function generateMaze(level) {
  const rng = mulberry32(level.seed);
  const { cols, rows } = level;
  const walls = new Uint8Array(cols * rows).fill(15);
  const visited = new Uint8Array(cols * rows);
  const stack = [{ x: 0, y: rows - 1 }];
  visited[stack[0].y * cols + stack[0].x] = 1;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = cur.x + d.x, ny = cur.y + d.y;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !visited[ny * cols + nx];
    });
    if (!options.length) { stack.pop(); continue; }
    const dir = options[Math.floor(rng() * options.length)];
    const nx = cur.x + dir.x, ny = cur.y + dir.y;
    walls[cur.y * cols + cur.x] &= ~dir.wall;
    walls[ny * cols + nx] &= ~dir.opposite;
    visited[ny * cols + nx] = 1;
    stack.push({ x: nx, y: ny });
  }
  braidDeadEnds(rng, walls, cols, rows, level.braid);
  return { cols, rows, walls };
}

function braidDeadEnds(rng, walls, cols, rows, braid) {
  // Opening a wall at a dead end turns a forced backtrack into a loop:
  // wrong turns still cost time and moves, but routes can be planned.
  const deadEnds = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const w = walls[y * cols + x];
      const open = DIRS.filter((d) => !(w & d.wall)).length;
      if (open === 1) deadEnds.push({ x, y });
    }
  }
  for (const cell of shuffleWith(rng, deadEnds)) {
    if (rng() > braid) continue;
    const closed = DIRS.filter((d) => {
      const nx = cell.x + d.x, ny = cell.y + d.y;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && (walls[cell.y * cols + cell.x] & d.wall);
    });
    if (!closed.length) continue;
    const dir = closed[Math.floor(rng() * closed.length)];
    walls[cell.y * cols + cell.x] &= ~dir.wall;
    walls[(cell.y + dir.y) * cols + (cell.x + dir.x)] &= ~dir.opposite;
  }
}

export function openNeighbours(maze, x, y) {
  const w = maze.walls[y * maze.cols + x];
  const out = [];
  for (const d of DIRS) {
    if (!(w & d.wall)) out.push({ x: x + d.x, y: y + d.y, dir: d });
  }
  return out;
}

export function bfsDistances(maze, from) {
  const dist = new Map([[cellKey(from.x, from.y), 0]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d = dist.get(cellKey(cur.x, cur.y));
    for (const next of openNeighbours(maze, cur.x, cur.y)) {
      const k = cellKey(next.x, next.y);
      if (!dist.has(k)) { dist.set(k, d + 1); queue.push(next); }
    }
  }
  return dist;
}

export function findPath(maze, from, to) {
  if (from.x === to.x && from.y === to.y) return [];
  const prev = new Map([[cellKey(from.x, from.y), null]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const next of openNeighbours(maze, cur.x, cur.y)) {
      const k = cellKey(next.x, next.y);
      if (prev.has(k)) continue;
      prev.set(k, cur);
      if (next.x === to.x && next.y === to.y) {
        const path = [];
        let node = next;
        while (node && !(node.x === from.x && node.y === from.y)) {
          path.unshift({ x: node.x, y: node.y });
          node = prev.get(cellKey(node.x, node.y));
        }
        return path;
      }
      queue.push(next);
    }
  }
  return null;
}

export function placeObjectives(maze, level) {
  // Exit goes to the farthest reachable cell from the start; the Sun Key
  // sits on a long detour (far from both start and exit) so grabbing it
  // is a genuine route decision. Gems reward exploring dead ends; vents
  // sit on through-routes where they threaten the fast line.
  const rng = mulberry32(level.seed * 7 + 13);
  const start = { x: 0, y: maze.rows - 1 };
  const fromStart = bfsDistances(maze, start);
  let exit = start, best = -1;
  for (const [k, d] of fromStart) {
    if (d > best) { best = d; const [x, y] = k.split(',').map(Number); exit = { x, y }; }
  }
  const fromExit = bfsDistances(maze, exit);
  const all = [];
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) all.push({ x, y });
  const reserved = new Set([cellKey(start.x, start.y), cellKey(exit.x, exit.y)]);

  let key = null;
  if (level.needsKey) {
    let keyScore = -1;
    for (const cell of all) {
      const k = cellKey(cell.x, cell.y);
      if (reserved.has(k)) continue;
      const detour = fromStart.get(k) + fromExit.get(k) - best;
      const score = detour * 2 + Math.min(fromStart.get(k), fromExit.get(k));
      if (score > keyScore) { keyScore = score; key = cell; }
    }
    reserved.add(cellKey(key.x, key.y));
  }

  const deadEnds = all.filter((c) => openNeighbours(maze, c.x, c.y).length === 1
    && !reserved.has(cellKey(c.x, c.y)));
  const throughRoutes = all.filter((c) => openNeighbours(maze, c.x, c.y).length >= 2
    && !reserved.has(cellKey(c.x, c.y))
    && fromStart.get(cellKey(c.x, c.y)) > 6);
  const gems = pickSpread(rng, deadEnds.concat(throughRoutes), level.gems, 4)
    .filter((c) => !reserved.has(cellKey(c.x, c.y)));
  for (const g of gems) reserved.add(cellKey(g.x, g.y));
  const vents = pickSpread(rng, throughRoutes.filter((c) => !reserved.has(cellKey(c.x, c.y))), level.vents, 5);
  for (const v of vents) reserved.add(cellKey(v.x, v.y));

  const sentries = [];
  for (let i = 0; i < level.sentries; i++) {
    const anchors = all.filter((c) => fromStart.get(cellKey(c.x, c.y)) > best * 0.45
      && !reserved.has(cellKey(c.x, c.y)));
    if (!anchors.length) break;
    const a = anchors[Math.floor(rng() * anchors.length)];
    const far = bfsDistances(maze, a);
    let b = a, bd = -1;
    for (const [k, d] of far) {
      if (d > bd && d <= 14) { bd = d; const [x, y] = k.split(',').map(Number); b = { x, y }; }
    }
    sentries.push({ a, b, path: findPath(maze, a, b) || [] });
    reserved.add(cellKey(a.x, a.y));
  }

  const solution = findPath(maze, start, exit) || [];
  const keyRoute = key
    ? (findPath(maze, start, key) || []).concat(findPath(maze, key, exit) || [])
    : solution;
  return { start, exit, key, gems, vents, sentries, solution, keyRoute };
}

export function verifySolvable(maze, objectives) {
  // Every objective must be reachable, and the key route must exist:
  // a level that cannot be finished never reaches the player.
  const reach = bfsDistances(maze, objectives.start);
  const targets = [objectives.exit, objectives.key, ...objectives.gems, ...objectives.vents]
    .filter(Boolean);
  return targets.every((t) => reach.has(cellKey(t.x, t.y)))
    && objectives.keyRoute.length > 0;
}
