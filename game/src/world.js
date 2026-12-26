// Lantern Vale — world generation: terrain tests, houses, market stalls,
// trees, road lanterns, boats, colliders, and the static ground pre-render
// (the whole valley floor painted once; each frame blits the camera window).

import { WORLD, TAU, clamp, dist, rnd, rr, pick, LAKE, RIVER, ROADS } from "./config.js";

export const colliders = []; // {x,y,r} circles or {x,y,w,h} rects (top-left)
export const trees = [];
export const lanterns = [];
export const houses = [];
export const stalls = [];
export const boats = [];

function distanceToPath(x, y, path) {
  let best = Infinity;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, ay] = path[i];
    const [bx, by] = path[i + 1];
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    let t = len2 ? ((x - ax) * dx + (y - ay) * dy) / len2 : 0;
    t = clamp(t, 0, 1);
    best = Math.min(best, dist(x, y, ax + dx * t, ay + dy * t));
  }
  return best;
}

export function onRoad(x, y, pad) {
  return ROADS.some((road) => distanceToPath(x, y, road) < pad);
}

export function inLake(x, y, pad = 0) {
  const dx = (x - LAKE.x) / (LAKE.rx + pad);
  const dy = (y - LAKE.y) / (LAKE.ry + pad);
  return dx * dx + dy * dy < 1;
}

export function nearRiver(x, y, pad) {
  return distanceToPath(x, y, RIVER) < pad;
}

export const onBridge = (x, y) => x > 1460 && x < 1710 && y > 800 && y < 900;
export const onDock = (x, y) => x > 850 && x < 1120 && y > 1585 && y < 1685;

export function isWater(x, y) {
  if (onBridge(x, y) || onDock(x, y)) return false;
  return inLake(x, y, -6) || nearRiver(x, y, 52);
}

function clearSpot(x, y, pad) {
  return x > 90 && y > 90 && x < WORLD.w - 90 && y < WORLD.h - 90
    && !isWater(x, y) && !onDock(x, y) && !onBridge(x, y)
    && !onRoad(x, y, pad) && dist(x, y, 1600, 1330) > 300;
}

// Houses: a ring around the plaza plus clusters at harbour, station, terraces.
function generateHouses() {
  const spots = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.25;
    spots.push([1600 + Math.cos(a) * rr(360, 470), 1330 + Math.sin(a) * rr(300, 400)]);
  }
  spots.push(
    [1180, 1500], [1230, 1760], [2500, 1080], [2620, 1400],
    [2280, 2050], [2760, 2050], [820, 760], [2350, 760],
  );
  const roofs = ["#8a4b3a", "#6e4a63", "#54607e", "#7a5a35", "#93524a", "#4f6b5e"];
  const walls = ["#e8d9bd", "#dfc9a8", "#e5cdb4", "#d9d3c0"];
  for (const [x, y] of spots) {
    if (isWater(x, y)) continue;
    const w = rr(96, 138), h = rr(78, 104);
    houses.push({ x, y, w, h, roof: pick(roofs), wall: pick(walls), chim: rnd() < 0.6, seed: rnd() * 10 });
    colliders.push({ x: x - w / 2, y: y - h / 2, w, h: h * 0.72 });
  }
}

// Night-market stalls in a ring around the plaza fountain.
function generateStalls() {
  const cols = ["#c94f4f", "#e08a3c", "#3f7d8c", "#7d5ba6", "#4f9d69", "#d4b13c"];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + 0.12;
    const x = 1600 + Math.cos(a) * 235;
    const y = 1330 + Math.sin(a) * 190;
    stalls.push({ x, y, c: cols[i % cols.length], seed: rnd() * 10 });
    colliders.push({ x: x - 42, y: y - 20, w: 84, h: 44 });
  }
}

// Trees: dense pines in the north-west, round trees elsewhere, blossom by the temple.
function generateTrees() {
  let tries = 0;
  while (trees.length < 430 && tries++ < 6000) {
    const x = rr(70, WORLD.w - 70), y = rr(70, WORLD.h - 70);
    if (!clearSpot(x, y, 58)) continue;
    if (dist(x, y, 2500, 1900) < 380) continue; // keep the terraces open
    if (dist(x, y, 2700, 450) < 240) continue;  // temple clearing
    if (trees.some((t) => dist(x, y, t.x, t.y) < 44)) continue;
    const pine = dist(x, y, 620, 500) < 560 || y < 620;
    const blossom = !pine && dist(x, y, 2700, 450) < 620 && rnd() < 0.5;
    trees.push({ x, y, r: rr(26, 44), pine, blossom, seed: rnd() * 10 });
    colliders.push({ x, y: y + 6, r: 11 });
  }
}

// Lanterns along every road plus a plaza ring; five start extinguished (quest 1).
function generateLanterns() {
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i++) {
      const [ax, ay] = road[i], [bx, by] = road[i + 1];
      const len = dist(ax, ay, bx, by);
      const n = Math.floor(len / 210);
      for (let k = 1; k <= n; k++) {
        const t = k / (n + 1);
        const side = (k % 2 ? 1 : -1) * 46;
        const dx = (bx - ax) / len, dy = (by - ay) / len;
        const x = ax + (bx - ax) * t - dy * side;
        const y = ay + (by - ay) * t + dx * side;
        if (isWater(x, y)) continue;
        lanterns.push({ x, y, lit: true, seed: rnd() * 10 });
      }
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    lanterns.push({ x: 1600 + Math.cos(a) * 300, y: 1330 + Math.sin(a) * 245, lit: true, seed: rnd() * 10 });
  }
  const darkSpots = [[1330, 1460], [2050, 660], [1120, 660], [1980, 1560], [1580, 1720]];
  for (const [wx, wy] of darkSpots) {
    let best = null, bestDist = 1e9;
    for (const l of lanterns) {
      const d = dist(wx, wy, l.x, l.y);
      if (d < bestDist) { bestDist = d; best = l; }
    }
    if (best) best.lit = false;
  }
}

generateHouses();
generateStalls();
generateTrees();
generateLanterns();

boats.push(
  { x: 760, y: 1660, c: "#c94f4f", seed: 1 },
  { x: 640, y: 1900, c: "#3f7d8c", seed: 4 },
  { x: 900, y: 1830, c: "#e08a3c", seed: 7 },
);
colliders.push({ x: 1600, y: 1330, r: 64 });              // plaza fountain
colliders.push({ x: 1040, y: 1990, r: 44 });              // lighthouse
colliders.push({ x: 2700 - 95, y: 450 - 70, w: 190, h: 120 });  // temple
colliders.push({ x: 2740 - 120, y: 1225 - 95, w: 240, h: 110 }); // station

// ---- Static ground pre-render -------------------------------------------

export const ground = document.createElement("canvas");
ground.width = WORLD.w;
ground.height = WORLD.h;

function strokePath(g, pts, width, style) {
  g.strokeStyle = style;
  g.lineWidth = width;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.stroke();
}

function paintMeadow(g) {
  const base = g.createLinearGradient(0, 0, 0, WORLD.h);
  base.addColorStop(0, "#3d5a44");
  base.addColorStop(0.55, "#46684a");
  base.addColorStop(1, "#3a5c46");
  g.fillStyle = base;
  g.fillRect(0, 0, WORLD.w, WORLD.h);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(${40 + rnd() * 50 | 0},${90 + rnd() * 60 | 0},${50 + rnd() * 40 | 0},0.16)`;
    g.beginPath();
    g.ellipse(rr(0, WORLD.w), rr(0, WORLD.h), rr(30, 150), rr(18, 80), rnd() * TAU, 0, TAU);
    g.fill();
  }
  // Pine-forest floor and the temple hill.
  g.fillStyle = "rgba(28,48,38,0.55)";
  g.beginPath(); g.ellipse(620, 500, 580, 470, 0, 0, TAU); g.fill();
  for (let i = 5; i > 0; i--) {
    g.fillStyle = `rgba(${70 + i * 9},${96 + i * 8},${62 + i * 6},0.28)`;
    g.beginPath(); g.ellipse(2700, 450, 120 + i * 72, 95 + i * 58, 0, 0, TAU); g.fill();
  }
}

function paintTerraces(g) {
  // Stepped rings alternating crop green with sky-mirror water.
  for (let i = 7; i > 0; i--) {
    g.fillStyle = i % 2 ? "#5d8f52" : "#7fa8a0";
    g.beginPath(); g.ellipse(2500, 1920, i * 64, i * 46, 0, 0, TAU); g.fill();
    g.strokeStyle = "rgba(46,74,44,0.8)";
    g.lineWidth = 5;
    g.stroke();
    if (i % 2 === 0) {
      g.fillStyle = "rgba(255,190,120,0.20)";
      g.beginPath(); g.ellipse(2500, 1920 - i * 46 + 16, i * 52, 10, 0, 0, TAU); g.fill();
    }
  }
}

function paintSpeckle(g) {
  const cols = ["rgba(255,214,140,.5)", "rgba(240,160,180,.45)", "rgba(190,230,170,.4)", "rgba(255,255,255,.35)"];
  for (let i = 0; i < 2600; i++) {
    const x = rr(0, WORLD.w), y = rr(0, WORLD.h);
    if (isWater(x, y)) continue;
    g.fillStyle = pick(cols);
    g.fillRect(x, y, 3, 3);
  }
}

function paintWater(g) {
  // Lake: sand shore, deep gradient, a dusk reflection band.
  g.fillStyle = "#c9b183";
  g.beginPath(); g.ellipse(LAKE.x, LAKE.y, LAKE.rx + 26, LAKE.ry + 24, 0, 0, TAU); g.fill();
  const lg = g.createRadialGradient(LAKE.x - 120, LAKE.y - 90, 80, LAKE.x, LAKE.y, LAKE.rx);
  lg.addColorStop(0, "#4d7d96");
  lg.addColorStop(0.6, "#35607e");
  lg.addColorStop(1, "#24465f");
  g.fillStyle = lg;
  g.beginPath(); g.ellipse(LAKE.x, LAKE.y, LAKE.rx, LAKE.ry, 0, 0, TAU); g.fill();
  g.fillStyle = "rgba(255,170,90,0.07)";
  g.beginPath(); g.ellipse(LAKE.x + 150, LAKE.y - 40, 260, 95, -0.25, 0, TAU); g.fill();
  // River and the waterfall cliff with its plunge pool.
  strokePath(g, RIVER, 116, "#c9b183");
  strokePath(g, RIVER, 96, "#35607e");
  strokePath(g, RIVER, 58, "#41748f");
  g.fillStyle = "#5b5f73";
  g.beginPath(); g.ellipse(1660, 300, 230, 120, 0, 0, TAU); g.fill();
  g.fillStyle = "#6d7186";
  g.beginPath(); g.ellipse(1660, 275, 190, 92, 0, 0, TAU); g.fill();
  g.fillStyle = "#4d7d96";
  g.beginPath(); g.ellipse(1660, 385, 120, 52, 0, 0, TAU); g.fill();
}

function paintRoadsAndPlaza(g) {
  for (const road of ROADS) {
    strokePath(g, road, 64, "rgba(74,58,40,0.85)");
    strokePath(g, road, 50, "#a98a5f");
    strokePath(g, road, 38, "#b99a6b");
  }
  g.setLineDash([16, 26]);
  for (const road of ROADS) strokePath(g, road, 4, "rgba(240,225,190,0.55)");
  g.setLineDash([]);
  // Plaza stone circle and the central fountain.
  g.fillStyle = "#8d8272";
  g.beginPath(); g.ellipse(1600, 1330, 320, 258, 0, 0, TAU); g.fill();
  g.fillStyle = "#9a8f7c";
  g.beginPath(); g.ellipse(1600, 1330, 292, 232, 0, 0, TAU); g.fill();
  g.strokeStyle = "rgba(90,80,64,0.6)";
  g.lineWidth = 3;
  for (const r of [90, 160, 230]) {
    g.beginPath(); g.ellipse(1600, 1330, r, r * 0.8, 0, 0, TAU); g.stroke();
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    g.beginPath();
    g.moveTo(1600 + Math.cos(a) * 60, 1330 + Math.sin(a) * 48);
    g.lineTo(1600 + Math.cos(a) * 290, 1330 + Math.sin(a) * 232);
    g.stroke();
  }
  g.fillStyle = "#7d7466";
  g.beginPath(); g.ellipse(1600, 1330, 58, 46, 0, 0, TAU); g.fill();
  g.fillStyle = "#4d7d96";
  g.beginPath(); g.ellipse(1600, 1330, 46, 36, 0, 0, TAU); g.fill();
  // Coloured mosaic ring in the plaza stone, and a wet sheen over it all
  // so the market floor mirrors the lanterns after rain.
  const mosaic = ["#c94f4f", "#e08a3c", "#d4b13c", "#4f9d69", "#3f7d8c", "#7d5ba6"];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    g.fillStyle = mosaic[i % mosaic.length];
    g.globalAlpha = 0.5;
    g.beginPath();
    g.ellipse(1600 + Math.cos(a) * 262, 1330 + Math.sin(a) * 210, 15, 10, a, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;
  const sheen = g.createRadialGradient(1600, 1290, 40, 1600, 1330, 330);
  sheen.addColorStop(0, "rgba(255,205,140,0.20)");
  sheen.addColorStop(1, "rgba(255,205,140,0)");
  g.fillStyle = sheen;
  g.beginPath(); g.ellipse(1600, 1330, 320, 258, 0, 0, TAU); g.fill();
  // Puddles on the roads catching the dusk.
  for (let i = 0; i < 90; i++) {
    const road = pick(ROADS);
    const seg = Math.floor(rnd() * (road.length - 1));
    const t = rnd();
    const x = road[seg][0] + (road[seg + 1][0] - road[seg][0]) * t + rr(-14, 14);
    const y = road[seg][1] + (road[seg + 1][1] - road[seg][1]) * t + rr(-10, 10);
    g.fillStyle = "rgba(170,205,235,0.28)";
    g.beginPath(); g.ellipse(x, y, rr(16, 42), rr(6, 13), rnd() * 0.6, 0, TAU); g.fill();
    g.fillStyle = "rgba(255,205,140,0.20)";
    g.beginPath(); g.ellipse(x - 6, y - 2, rr(7, 18), 3.5, 0, 0, TAU); g.fill();
  }
  // Stone-slab approach climbing to the temple gate.
  for (let i = 0; i < 9; i++) {
    const x = 2700 + Math.sin(i * 1.7) * 16;
    const y = 700 - i * 17;
    g.fillStyle = i % 2 ? "#8d8272" : "#9a8f7c";
    g.beginPath(); g.ellipse(x, y, 34, 12, 0, 0, TAU); g.fill();
  }
  // Harbour crates and barrels waiting by the dock.
  for (const [x, y] of [[1150, 1588], [1196, 1618], [1164, 1652], [908, 1706], [948, 1732]]) {
    g.fillStyle = "#8a6844";
    g.fillRect(x - 20, y - 16, 40, 32);
    g.strokeStyle = "rgba(50,36,22,0.75)";
    g.lineWidth = 3;
    g.strokeRect(x - 20, y - 16, 40, 32);
    g.beginPath();
    g.moveTo(x - 20, y - 16); g.lineTo(x + 20, y + 16);
    g.moveTo(x + 20, y - 16); g.lineTo(x - 20, y + 16);
    g.stroke();
  }
  for (const [x, y] of [[1228, 1580], [880, 1748]]) {
    g.fillStyle = "#7a5c3e";
    g.beginPath(); g.ellipse(x, y, 17, 20, 0, 0, TAU); g.fill();
    g.strokeStyle = "rgba(50,36,22,0.8)";
    g.lineWidth = 3;
    g.beginPath(); g.ellipse(x, y, 17, 20, 0, 0, TAU); g.stroke();
    g.beginPath(); g.ellipse(x, y, 17, 7, 0, 0, TAU); g.stroke();
  }
}

function paintStructures(g) {
  // Harbour dock planks and posts.
  g.fillStyle = "#7a5c3e";
  g.fillRect(880, 1608, 230, 54);
  g.fillStyle = "#5a4030";
  for (const px of [895, 965, 1035, 1095]) {
    for (const py of [1602, 1662]) {
      g.beginPath(); g.arc(px, py, 7, 0, TAU); g.fill();
    }
  }
  g.strokeStyle = "rgba(50,36,22,0.7)";
  g.lineWidth = 2;
  for (let x = 892; x < 1110; x += 22) {
    g.beginPath(); g.moveTo(x, 1608); g.lineTo(x, 1662); g.stroke();
  }
  // Suspension-bridge deck.
  g.fillStyle = "#8a6844";
  g.fillRect(1465, 812, 245, 76);
  g.strokeStyle = "rgba(50,36,22,0.8)";
  for (let x = 1475; x < 1710; x += 20) {
    g.beginPath(); g.moveTo(x, 812); g.lineTo(x, 888); g.stroke();
  }
  // Station platform and rails running east-west.
  g.fillStyle = "#8d8272";
  g.fillRect(2480, 1300, 560, 64);
  g.fillStyle = "#6e6355";
  g.fillRect(2300, 1386, 1100, 44);
  g.strokeStyle = "#c8c8d0";
  g.lineWidth = 4;
  for (const dy of [1398, 1418]) {
    g.beginPath(); g.moveTo(2300, dy); g.lineTo(3400, dy); g.stroke();
  }
  g.strokeStyle = "#5a4632";
  g.lineWidth = 5;
  for (let x = 2310; x < 3400; x += 34) {
    g.beginPath(); g.moveTo(x, 1390); g.lineTo(x, 1426); g.stroke();
  }
}

function paintMountainRim(g) {
  const peak = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(x - w / 2, y);
    g.lineTo(x - w * 0.18, y - h);
    g.lineTo(x + w * 0.08, y - h * 0.62);
    g.lineTo(x + w * 0.3, y - h * 0.9);
    g.lineTo(x + w / 2, y);
    g.closePath();
    g.fill();
    g.fillStyle = "rgba(240,240,255,0.75)";
    g.beginPath();
    g.moveTo(x - w * 0.18, y - h);
    g.lineTo(x - w * 0.10, y - h * 0.82);
    g.lineTo(x - w * 0.26, y - h * 0.82);
    g.closePath();
    g.fill();
  };
  for (let x = 60; x < WORLD.w; x += 210) peak(x, 96, 300, rr(130, 210), "#3c3a5e");
  for (let x = 140; x < WORLD.w; x += 250) peak(x, WORLD.h + 30, 340, rr(120, 190), "#353354");
  for (let y = 180; y < WORLD.h; y += 260) {
    peak(26, y + 120, 240, 150, "#3c3a5e");
    peak(WORLD.w - 26, y + 120, 240, 150, "#3c3a5e");
  }
  for (let i = 0; i < 26; i++) {
    g.fillStyle = "rgba(220,225,245,0.07)";
    g.beginPath();
    g.ellipse(rr(0, WORLD.w), rr(0, 420), rr(160, 380), rr(18, 40), 0, 0, TAU);
    g.fill();
  }
}

(function paintGround() {
  const g = ground.getContext("2d");
  paintMeadow(g);
  paintTerraces(g);
  paintSpeckle(g);
  paintWater(g);
  paintRoadsAndPlaza(g);
  paintStructures(g);
  paintMountainRim(g);
})();
