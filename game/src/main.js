// Lumen Depths — boot, game loop and rules.
// Steer with WASD/arrows or click a cell to walk a planned route. The
// lantern reveals fog into the minimap, the Sun Key unseals the EXIT,
// vents and wisps make wrong turns cost time, and every run is timed
// and counted toward the score.

import { VIEW, LEVELS, TUNING } from './config.js';
import { createGame, beginLevel, revealFogAroundPlayer, scoreBreakdown } from './state.js';
import { DIRS, cellKey, findPath } from './maze.js';
import { drawScene, buttonRects, cellFromPixel } from './render.js';
import { attachInput } from './input.js';
import { createSoundEngine } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const SCALE = 1.5; // render above display size so lines and text stay crisp
canvas.width = VIEW.width * SCALE;
canvas.height = VIEW.height * SCALE;

const game = createGame();
game.trail = [];
const sound = createSoundEngine();
let movingTo = null;
let lastBumpAt = 0;
let gemCombo = 0;
let gemComboUntil = 0;

function burst(x, y, colour, count, size) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.4;
    game.particles.push({
      x, y, vx: Math.cos(angle) * 1.7, vy: Math.sin(angle) * 1.7 - 0.6,
      life: 1, colour, size: size || 3.4,
    });
  }
}

function floater(x, y, text, colour) {
  game.floaters.push({ x, y, text, colour, rise: 0, life: 1 });
}

function say(text, seconds) {
  game.message = text;
  game.messageUntil = performance.now() + (seconds || 3.4) * 1000;
}

function startLevel(index) {
  beginLevel(game, index);
  game.trail = [];
  movingTo = null;
  sound.click();
}

function finishLevel() {
  game.lastBreakdown = scoreBreakdown(game);
  game.totalScore += game.lastBreakdown.total;
  game.unlocked = Math.min(LEVELS.length, Math.max(game.unlocked, game.levelIndex + 2));
  game.screen = game.levelIndex >= LEVELS.length - 1 ? 'victory' : 'complete';
  burst(game.objectives.exit.x, game.objectives.exit.y, '#4ade80', 42, 4.4);
  burst(game.objectives.exit.x, game.objectives.exit.y, '#fde68a', 26, 3.4);
  sound.win();
}

function enterCell(x, y, now) {
  game.moves++;
  game.started = true;
  revealFogAroundPlayer(game);
  const k = cellKey(x, y);
  if (game.gemsLeft.has(k)) {
    game.gemsLeft.delete(k);
    game.gemsTaken++;
    game.gemPop = 1;
    gemCombo = now < gemComboUntil ? gemCombo + 1 : 0;
    gemComboUntil = now + 2600;
    burst(x, y, '#22d3ee', 14, 3.2);
    floater(x, y, '+150 GEM', '#67e8f9');
    sound.gem(gemCombo);
  }
  const key = game.objectives.key;
  if (key && !game.keyTaken && x === key.x && y === key.y) {
    game.keyTaken = true;
    game.hasKey = true;
    burst(x, y, '#fbbf24', 30, 4);
    floater(x, y, 'SUN KEY! EXIT UNSEALED', '#fde68a');
    say('Sun Key held — the EXIT portal is unsealed!', 4);
    sound.keyPickup();
  }
  if (game.vents.has(k) && (game.ventCooldown.get(k) || 0) <= now) {
    game.ventCooldown.set(k, now + 6000);
    game.penaltySeconds += TUNING.ventPenaltySeconds;
    game.shake = 0.55;
    game.flash = 0.8;
    burst(x, y, '#fb923c', 22, 4);
    floater(x, y, '+' + TUNING.ventPenaltySeconds + 's VENT!', '#fdba74');
    sound.vent();
  }
  const exit = game.objectives.exit;
  if (x === exit.x && y === exit.y) {
    if (game.level.needsKey && !game.hasKey) {
      floater(x, y, 'SEALED — FIND THE SUN KEY', '#fca5a5');
      say('The portal is sealed. Find the Sun Key first!', 3.6);
      sound.sealed();
    } else {
      finishLevel();
    }
  }
}

function tryStep(dir, now) {
  const { x, y } = game.player;
  const wall = DIRS.find((d) => d.x === dir.x && d.y === dir.y);
  if (game.maze.walls[y * game.maze.cols + x] & wall.wall) {
    if (now - lastBumpAt > 260) {
      lastBumpAt = now;
      game.shake = Math.max(game.shake, 0.16);
      sound.bump();
    }
    return false;
  }
  movingTo = { x: x + dir.x, y: y + dir.y };
  game.player.x = movingTo.x;
  game.player.y = movingTo.y;
  enterCell(movingTo.x, movingTo.y, now);
  sound.step();
  return true;
}

function updateMovement(dt, now) {
  const p = game.player;
  if (movingTo) {
    const dx = movingTo.x - p.px, dy = movingTo.y - p.py;
    const dist = Math.hypot(dx, dy);
    const step = TUNING.cellsPerSecond * dt;
    if (dist <= step) {
      p.px = movingTo.x; p.py = movingTo.y;
      movingTo = null;
    } else {
      p.px += (dx / dist) * step;
      p.py += (dy / dist) * step;
    }
  }
  if (!movingTo && game.screen === 'playing') {
    if (game.pathQueue.length) {
      const next = game.pathQueue[0];
      const dir = { x: Math.sign(next.x - p.x), y: Math.sign(next.y - p.y) };
      if (tryStep(dir, now)) game.pathQueue.shift();
      else game.pathQueue = [];
    } else if (game.heldDir) {
      tryStep(game.heldDir, now);
    }
  }
  game.trail.push({ x: p.px, y: p.py });
  if (game.trail.length > 14) game.trail.shift();
}

function updateSentries(dt, now) {
  for (const s of game.sentries) {
    if (s.path.length < 2) continue;
    s.t += dt * 2.1;
    while (s.t >= 1) {
      s.t -= 1;
      s.index += s.dir;
      if (s.index >= s.path.length - 1) { s.index = s.path.length - 1; s.dir = -1; }
      if (s.index <= 0) { s.index = 0; s.dir = 1; }
    }
    const a = s.path[s.index];
    const b = s.path[Math.min(s.path.length - 1, Math.max(0, s.index + s.dir))];
    s.x = a.x + (b.x - a.x) * s.t;
    s.y = a.y + (b.y - a.y) * s.t;
    const caught = Math.hypot(s.x - game.player.px, s.y - game.player.py) < 0.45;
    if (caught && game.screen === 'playing' && now > (game.wispGraceUntil || 0)) {
      game.wispGraceUntil = now + 2500;
      game.penaltySeconds += TUNING.wispPenaltySeconds;
      game.shake = 0.8;
      game.flash = 1;
      floater(game.player.x, game.player.y, '+' + TUNING.wispPenaltySeconds + 's WISP!', '#d8b4fe');
      say('A void wisp caught you — back to the start, +' + TUNING.wispPenaltySeconds + 's.', 3.6);
      game.player.x = game.checkpoint.x;
      game.player.y = game.checkpoint.y;
      game.player.px = game.checkpoint.x;
      game.player.py = game.checkpoint.y;
      movingTo = null;
      game.pathQueue = [];
      revealFogAroundPlayer(game);
      sound.wispHit();
    }
  }
}

function updateEffects(dt) {
  for (const p of game.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 2.4 * dt; p.life -= dt * 1.5;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  for (const f of game.floaters) { f.rise += dt * 34; f.life -= dt * 0.75; }
  game.floaters = game.floaters.filter((f) => f.life > 0);
  game.shake = Math.max(0, game.shake - dt * 2.6);
  game.flash = Math.max(0, game.flash - dt * 2.2);
  game.gemPop = Math.max(0, game.gemPop - dt * 3.4);
}

function handleButton(id) {
  sound.unlock();
  if (id === 'play') { game.totalScore = 0; startLevel(0); }
  else if (id.startsWith('level')) {
    const i = Number(id.slice(5));
    if (i < game.unlocked) { game.totalScore = 0; startLevel(i); }
  } else if (id === 'next') startLevel(game.levelIndex + 1);
  else if (id === 'again') { game.totalScore = 0; startLevel(0); }
  else if (id === 'resume') game.screen = 'playing';
  else if (id === 'restart') startLevel(game.levelIndex);
  else if (id === 'title') game.screen = 'title';
  else if (id === 'pause' && game.screen === 'playing') game.screen = 'paused';
  else if (id === 'mute') game.muted = sound.toggleMute();
}

attachInput(canvas, {
  unlockAudio: () => sound.unlock(),
  steer(dir) {
    if (dir) game.pathQueue = [];
    game.heldDir = dir;
  },
  pauseToggle() {
    if (game.screen === 'playing') game.screen = 'paused';
    else if (game.screen === 'paused') game.screen = 'playing';
  },
  restart() { if (game.level) startLevel(game.levelIndex); },
  muteToggle() { game.muted = sound.toggleMute(); },
  confirm() {
    if (game.screen === 'title') handleButton('play');
    else if (game.screen === 'complete') handleButton('next');
    else if (game.screen === 'victory') handleButton('again');
  },
  click(x, y) {
    for (const b of buttonRects(game)) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        handleButton(b.id);
        return;
      }
    }
    if (game.screen !== 'playing') return;
    const cell = cellFromPixel(game, x, y);
    if (!cell) return;
    const path = findPath(game.maze, { x: game.player.x, y: game.player.y }, cell);
    if (path && path.length) {
      game.pathQueue = path;
      say('Walking the lantern route — ' + path.length + ' steps. Any key takes over.', 2.2);
      sound.click();
    }
  },
});

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot && applyShot(game, shot)) {
  // staged screenshot state
} else if (params.get('level')) {
  game.unlocked = LEVELS.length;
  startLevel(Math.min(LEVELS.length - 1, Math.max(0, Number(params.get('level')) - 1)));
}
window.__lumenDepths = game;

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (game.screen === 'playing') {
    if (game.started) game.elapsed += dt;
    updateMovement(dt, now);
    updateSentries(dt, now);
  }
  updateEffects(dt);
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  drawScene(ctx, game, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
