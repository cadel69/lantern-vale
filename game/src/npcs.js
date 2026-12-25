// Lantern Vale — the ten named neighbours: where they live, what they say,
// and how they wander their district on waypoint loops.

import { TAU, dist, rnd, rr } from "./config.js";
import { isWater } from "./world.js";

const NPC_DEFS = [
  { name: "Mira the lantern-keeper", c: "#e08a3c", home: [1600, 1330], r: 180, line: "Five lanterns went dark in the rain. Light them, would you? Press E beside each one." },
  { name: "Old Bram", c: "#7d5ba6", home: [1060, 1630], r: 130, line: "Lake's calm tonight. The lighthouse beam means the boats can find home." },
  { name: "Suki", c: "#c94f4f", home: [1600, 1330], r: 230, line: "Night market rule: if it smells like cinnamon, buy two." },
  { name: "Fen", c: "#4f9d69", home: [2500, 1900], r: 200, line: "The terraces mirror the sky after rain. Best view in the Vale." },
  { name: "Abbot Ren", c: "#d4b13c", home: [2700, 450], r: 150, line: "Climb slowly. The temple bell sounds better when you arrive unhurried." },
  { name: "Pip", c: "#3f7d8c", home: [2740, 1225], r: 170, line: "Last train's late again. It always honks twice before the station." },
  { name: "Wren", c: "#93524a", home: [620, 500], r: 220, line: "Fireflies gather where the pines thin out. Follow the gold sparks." },
  { name: "Tomas", c: "#54607e", home: [1660, 455], r: 130, line: "Lantern Falls is loudest right after the rain. Stand on the bridge and listen." },
  { name: "Ada", c: "#4f6b5e", home: [1040, 1990], r: 140, line: "I polish the lighthouse lens every dusk. Ships, boats, lost cyclists — all welcome." },
  { name: "Jun", c: "#b56576", home: [2080, 1285], r: 260, line: "Fastest bike loop? Plaza, bridge, station, terraces, home. Try the checkpoints!" },
];

export const npcs = NPC_DEFS.map((d) => {
  const wps = [];
  for (let i = 0; i < 4; i++) {
    const a = rnd() * TAU;
    wps.push([
      d.home[0] + Math.cos(a) * d.r * rnd(),
      d.home[1] + Math.sin(a) * d.r * 0.75 * rnd(),
    ]);
  }
  return {
    ...d, x: d.home[0], y: d.home[1], wps, wi: 0,
    wait: rr(0, 3), dir: 1, phase: rnd() * 10, speed: rr(38, 58),
  };
});

export function updateNpcs(dt) {
  for (const n of npcs) {
    if (n.wait > 0) { n.wait -= dt; continue; }
    const [tx, ty] = n.wps[n.wi];
    const d = dist(n.x, n.y, tx, ty);
    if (d < 14) {
      n.wi = (n.wi + 1) % n.wps.length;
      n.wait = rr(1.5, 4.5);
      continue;
    }
    n.dir = tx > n.x ? 1 : -1;
    n.phase += dt * 7;
    n.x += ((tx - n.x) / d) * n.speed * dt;
    n.y += ((ty - n.y) / d) * n.speed * dt;
    if (isWater(n.x, n.y)) {
      n.wi = (n.wi + 1) % n.wps.length;
      n.x = n.home[0];
      n.y = n.home[1];
    }
  }
}

export function nearestNpc(x, y, maxDist) {
  let best = null, bestDist = maxDist;
  for (const n of npcs) {
    const d = dist(x, y, n.x, n.y);
    if (d < bestDist) { bestDist = d; best = n; }
  }
  return best;
}
