// Lantern Vale — world constants, seeded random helpers, and the map data
// (lake, river, roads, districts) every other module builds on.

export const WORLD = { w: 3400, h: 2500 };
export const TAU = Math.PI * 2;

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);

// Seeded RNG so the valley is identical on every load.
let seed = 20261225;
export const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
export const rr = (a, b) => a + rnd() * (b - a);
export const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

export const LAKE = { x: 560, y: 1760, rx: 500, ry: 340 };

// River: waterfall (north) -> suspension bridge -> lake (south-west).
export const RIVER = [
  [1660, 330], [1620, 560], [1585, 820], [1520, 1080],
  [1330, 1330], [1120, 1520], [980, 1640],
];

// Roads connect every landmark; lanterns are planted along them.
export const ROADS = [
  [[1060, 1630], [1300, 1460], [1600, 1330], [2080, 1285], [2520, 1245], [2720, 1225]], // harbour-plaza-station
  [[1600, 1330], [1590, 1080], [1585, 850], [1630, 600], [1660, 455]],                  // plaza-bridge-waterfall
  [[1585, 850], [2050, 660], [2430, 530], [2660, 475]],                                 // bridge-temple
  [[1585, 850], [1120, 660], [700, 540], [520, 470]],                                   // bridge-pine forest
  [[1600, 1330], [1980, 1560], [2320, 1780], [2500, 1880]],                             // plaza-terraces
  [[1600, 1330], [1580, 1720], [1360, 1940], [1040, 1990]],                             // plaza-lighthouse
  [[1060, 1630], [1020, 1830], [1040, 1990]],                                           // harbour-lighthouse shore
  [[2520, 1245], [2560, 1560], [2500, 1880]],                                           // station-terraces
];

export const DISTRICTS = [
  { name: "Night Market",      x: 1600, y: 1330, r: 400 },
  { name: "Lake Harbour",      x: 1060, y: 1630, r: 330 },
  { name: "The Lighthouse",    x: 1040, y: 1990, r: 300 },
  { name: "Rice Terraces",     x: 2500, y: 1900, r: 420 },
  { name: "Pine Forest",       x: 620,  y: 500,  r: 460 },
  { name: "Hill Temple",       x: 2700, y: 450,  r: 400 },
  { name: "Lantern Falls",     x: 1660, y: 420,  r: 330 },
  { name: "Suspension Bridge", x: 1585, y: 850,  r: 260 },
  { name: "Vale Station",      x: 2740, y: 1225, r: 360 },
];

export const LANDMARKS = DISTRICTS.map((d) => ({ name: d.name, x: d.x, y: d.y }));
