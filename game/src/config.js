// Level definitions and colour themes for Lumen Depths.
// Three hand-tuned depths: each is bigger, more braided (more loops to
// choose between), and adds a tool or hazard that changes the route.

export const VIEW = { width: 1280, height: 720 };

export const LEVELS = [
  {
    name: 'Verdant Ruins',
    cols: 21, rows: 15, seed: 1201, braid: 0.06,
    gems: 8, vents: 0, sentries: 0, needsKey: false,
    parSecondsPerCell: 0.62,
    objective: 'Reach the glowing EXIT portal. Watch the map fill as you explore.',
    theme: {
      sky: ['#0b2e2a', '#061a1c'], floor: '#14532d', floorAlt: '#175c33',
      wall: '#2f7d5b', wallTop: '#4ade80', wallEdge: '#0a2e22',
      accent: '#fbbf24', exit: '#34d399', fog: 'rgba(3,20,18,0.72)',
      panel: '#0d2b26', ink: '#ecfdf5', dim: '#a7c4b5',
    },
  },
  {
    name: 'Ember Depths',
    cols: 25, rows: 17, seed: 2202, braid: 0.14,
    gems: 12, vents: 5, sentries: 0, needsKey: true,
    parSecondsPerCell: 0.58,
    objective: 'Find the Sun Key to unseal the EXIT. Ember vents cost +4s.',
    theme: {
      sky: ['#2b1206', '#170a05'], floor: '#431407', floorAlt: '#4c1a08',
      wall: '#9a3412', wallTop: '#fb923c', wallEdge: '#2a0e04',
      accent: '#fde68a', exit: '#4ade80', fog: 'rgba(24,8,2,0.72)',
      panel: '#2b1408', ink: '#fff7ed', dim: '#d6b49a',
    },
  },
  {
    name: 'Void Observatory',
    cols: 29, rows: 19, seed: 3303, braid: 0.22,
    gems: 16, vents: 7, sentries: 2, needsKey: true,
    parSecondsPerCell: 0.54,
    objective: 'Sun Key, vents and patrolling void wisps. A wisp touch costs +6s.',
    theme: {
      sky: ['#1e1b4b', '#0b0926'], floor: '#312e81', floorAlt: '#3730a3',
      wall: '#6d28d9', wallTop: '#c4b5fd', wallEdge: '#1b1040',
      accent: '#67e8f9', exit: '#4ade80', fog: 'rgba(10,6,36,0.72)',
      panel: '#1c1845', ink: '#eef2ff', dim: '#b3b8e0',
    },
  },
];

export const TUNING = {
  cellsPerSecond: 7.5,
  revealRadius: 3.4,
  ventPenaltySeconds: 4,
  wispPenaltySeconds: 6,
  gemScore: 150,
  keyScore: 400,
};
