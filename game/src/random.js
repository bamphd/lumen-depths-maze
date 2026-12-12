// Deterministic seeded randomness: the same seed always builds the same
// maze, so a run is reproducible and the par time is fair. Gameplay never
// touches Math.random.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWith(rng, items) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function pickSpread(rng, candidates, count, minGap) {
  // Greedily pick candidates that stay at least minGap cells apart, so
  // gems and vents spread over the whole maze instead of clustering.
  const chosen = [];
  for (const cell of shuffleWith(rng, candidates)) {
    if (chosen.length >= count) break;
    if (chosen.every((c) => Math.abs(c.x - cell.x) + Math.abs(c.y - cell.y) >= minGap)) {
      chosen.push(cell);
    }
  }
  return chosen;
}
