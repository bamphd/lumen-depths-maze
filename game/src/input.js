// Keyboard and mouse input. Held keys steer continuously (the newest
// direction wins), a click on a maze cell plans a lantern-lit route, and
// every press first unlocks the synthesized audio.

import { VIEW } from './config.js';

const KEY_DIRS = {
  ArrowUp: { x: 0, y: -1 }, KeyW: { x: 0, y: -1 },
  ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
  ArrowDown: { x: 0, y: 1 }, KeyS: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
};

export function attachInput(canvas, handlers) {
  const held = [];
  window.addEventListener('keydown', (event) => {
    handlers.unlockAudio();
    const dir = KEY_DIRS[event.code];
    if (dir) {
      event.preventDefault();
      if (!held.includes(event.code)) held.push(event.code);
      handlers.steer(KEY_DIRS[held[held.length - 1]]);
      return;
    }
    if (event.code === 'KeyP' || event.code === 'Escape') handlers.pauseToggle();
    if (event.code === 'KeyR') handlers.restart();
    if (event.code === 'KeyM') handlers.muteToggle();
    if (event.code === 'Enter' || event.code === 'Space') handlers.confirm();
  });
  window.addEventListener('keyup', (event) => {
    const i = held.indexOf(event.code);
    if (i >= 0) held.splice(i, 1);
    handlers.steer(held.length ? KEY_DIRS[held[held.length - 1]] : null);
  });
  canvas.addEventListener('pointerdown', (event) => {
    handlers.unlockAudio();
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * VIEW.width;
    const y = ((event.clientY - rect.top) / rect.height) * VIEW.height;
    handlers.click(x, y);
  });
}
