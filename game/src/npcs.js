// Lantern Vale — the ten named neighbours and the ambient villagers who
// make the market feel lived-in. Everyone wanders waypoint loops inside
// their district, steers around stalls, houses, the fountain and water,
// and the named neighbours have three lines each that rotate as you talk.

import { TAU, clamp, dist, rnd, rr } from "./config.js";
import { colliders, isWater } from "./world.js";

const NPC_DEFS = [
  { name: "Mira the lantern-keeper", c: "#e08a3c", home: [1600, 1330], r: 180, lines: [
    "Five lanterns went dark in the rain. Light them, would you? Press E beside each one.",
    "A lit lantern is a promise: someone walks this road tonight.",
    "The market glows because everyone tends one small flame. Yours counts too.",
  ] },
  { name: "Old Bram", c: "#7d5ba6", home: [1060, 1630], r: 130, lines: [
    "Lake's calm tonight. The lighthouse beam means the boats can find home.",
    "I counted three sails before dusk. All of them owed me fish.",
    "Rain on the harbour, soup on the stove. That's the whole forecast I need.",
  ] },
  { name: "Suki", c: "#c94f4f", home: [1600, 1330], r: 230, lines: [
    "Night market rule: if it smells like cinnamon, buy two.",
    "Try the plum stall by the fountain. Tell them Suki sent you, they'll pretend not to know me.",
    "I came for one lantern wick and stayed for the whole festival. Every time.",
  ] },
  { name: "Fen", c: "#4f9d69", home: [2500, 1900], r: 200, lines: [
    "The terraces mirror the sky after rain. Best view in the Vale.",
    "Fireflies over the paddies mean the water is clean. Science, probably.",
    "Walk the terrace paths slowly. The frogs are conducting something.",
  ] },
  { name: "Abbot Ren", c: "#d4b13c", home: [2700, 450], r: 150, lines: [
    "Climb slowly. The temple bell sounds better when you arrive unhurried.",
    "The blossom falls whether we watch or not. Watching is still better.",
    "Tea first, enlightenment second. The order matters.",
  ] },
  { name: "Pip", c: "#3f7d8c", home: [2740, 1225], r: 170, lines: [
    "Last train's late again. It always honks twice before the station.",
    "I wave at every train. One day a driver will wave back. I can feel it.",
    "Parcels, postcards, one very patient cat — everything passes through my platform.",
  ] },
  { name: "Wren", c: "#93524a", home: [620, 500], r: 220, lines: [
    "Fireflies gather where the pines thin out. Follow the gold sparks.",
    "The forest keeps the rain off better than any roof in the village.",
    "I named the oldest pine. It has not objected, so the name stands.",
  ] },
  { name: "Tomas", c: "#54607e", home: [1660, 455], r: 130, lines: [
    "Lantern Falls is loudest right after the rain. Stand on the bridge and listen.",
    "The river carries everyone's wishes downhill. Mine keep coming back with leaves.",
    "Best seat in the Vale: the bridge rail, at dusk, with hot tea.",
  ] },
  { name: "Ada", c: "#4f6b5e", home: [1040, 1990], r: 140, lines: [
    "I polish the lighthouse lens every dusk. Ships, boats, lost cyclists — all welcome.",
    "The beam turns all night so nobody has to guess where home is.",
    "Storm or drizzle, the light goes on. That's the whole job and I love it.",
  ] },
  { name: "Jun", c: "#b56576", home: [2080, 1285], r: 260, lines: [
    "Fastest bike loop? Plaza, bridge, station, terraces, home. Try the checkpoints!",
    "Your bicycle has a bell, right? The ducks respect a bell.",
    "Rain makes the roads shine like ribbons. Ride the ribbons, friend.",
  ] },
];

// A spot is walkable when it is dry land and clear of every solid thing:
// stall counters, house walls, trees, the fountain, temple and station.
function blocked(x, y, radius) {
  if (isWater(x, y)) return true;
  for (const c of colliders) {
    if (c.r !== undefined) {
      if (dist(x, y, c.x, c.y) < c.r + radius) return true;
    } else if (
      x > c.x - radius && x < c.x + c.w + radius
      && y > c.y - radius && y < c.y + c.h + radius
    ) return true;
  }
  return false;
}

// Spawn on the first clear ring around home, so nobody starts the game
// standing inside the fountain or a market stall.
function spawnSpot(home) {
  for (let ring = 0; ring < 320; ring += 26) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + ring * 0.01;
      const x = home[0] + Math.cos(a) * ring;
      const y = home[1] + Math.sin(a) * ring * 0.8;
      if (!blocked(x, y, 15)) return [x, y];
    }
  }
  return home;
}

function makeWalker(home, r, speed) {
  const wps = [];
  for (let i = 0; i < 5; i++) {
    const a = rnd() * TAU;
    wps.push([
      home[0] + Math.cos(a) * r * (0.35 + rnd() * 0.65),
      home[1] + Math.sin(a) * r * 0.75 * (0.35 + rnd() * 0.65),
    ]);
  }
  const [sx, sy] = spawnSpot(home);
  return {
    x: sx, y: sy, home, wps, wi: 0,
    wait: rr(0, 3), dir: 1, phase: rnd() * 10, speed, stuck: 0,
  };
}

export const npcs = NPC_DEFS.map((d) => ({
  ...d, ...makeWalker(d.home, d.r, rr(38, 58)), talks: 0,
}));

// Ambient villagers: unnamed neighbours with umbrellas who crowd the
// market, harbour and station so the districts never look empty.
const VILLAGER_HOMES = [
  [1600, 1330, 265], [1600, 1330, 265], [1600, 1330, 300], [1600, 1330, 230],
  [1600, 1330, 320], [1060, 1630, 180], [1060, 1630, 150], [2740, 1225, 210],
  [2500, 1900, 240], [2080, 1285, 200], [1600, 1330, 285], [2700, 560, 170],
];
const VILLAGER_COLS = ["#8a6ba8", "#4f7d9d", "#a85d68", "#5d8a5a", "#b5894a", "#6b7fa8"];
export const villagers = VILLAGER_HOMES.map(([hx, hy, r], i) => ({
  ...makeWalker([hx, hy], r, rr(34, 52)),
  c: VILLAGER_COLS[i % VILLAGER_COLS.length],
  umbrella: i % 3 !== 2,
  seed: rnd() * 10,
}));

function stepWalker(n, dt) {
  if (n.wait > 0) { n.wait -= dt; return; }
  const [tx, ty] = n.wps[n.wi];
  const d = dist(n.x, n.y, tx, ty);
  if (d < 14) {
    n.wi = (n.wi + 1) % n.wps.length;
    n.wait = rr(1.5, 4.5);
    n.stuck = 0;
    return;
  }
  const vx = ((tx - n.x) / d) * n.speed * dt;
  const vy = ((ty - n.y) / d) * n.speed * dt;
  // Axis-separated movement: slide along a stall or the fountain rim
  // instead of clipping through it, and give up on a waypoint that
  // stays unreachable so nobody walks into a wall forever.
  let moved = false;
  if (!blocked(n.x + vx, n.y, 13)) { n.x += vx; moved = true; }
  if (!blocked(n.x, n.y + vy, 13)) { n.y += vy; moved = true; }
  if (moved) {
    n.dir = vx > 0.4 ? 1 : vx < -0.4 ? -1 : n.dir;
    n.phase += dt * 7;
    n.stuck = 0;
  } else {
    n.stuck += dt;
    if (n.stuck > 0.8) {
      n.wi = (n.wi + 1) % n.wps.length;
      n.wait = rr(0.6, 1.6);
      n.stuck = 0;
    }
  }
  n.x = clamp(n.x, 70, 3330);
  n.y = clamp(n.y, 130, 2430);
}

export function updateNpcs(dt) {
  for (const n of npcs) stepWalker(n, dt);
  for (const v of villagers) stepWalker(v, dt);
}

export function nearestNpc(x, y, maxDist) {
  let best = null, bestDist = maxDist;
  for (const n of npcs) {
    const d = dist(x, y, n.x, n.y);
    if (d < bestDist) { bestDist = d; best = n; }
  }
  return best;
}

// Lantern Echoes: neighbours remember what you have done. Once a quest
// is complete, its echo joins that neighbour's rotation — the village
// talks about your deeds back to you.
const ECHOES = {
  "Mira the lantern-keeper": [1, "The vale glows again because of you. Five flames, all tended."],
  "Pip": [2, "That parcel you carried? The train left happy because of it."],
  "Wren": [3, "I saw you chasing gold sparks through the pines. The fireflies approve."],
  "Jun": [4, "Checkpoint loop, done and dusted! The ducks are still talking about it."],
  "Abbot Ren": [5, "Five shrine stones, five quiet places. You walk the Vale properly now."],
};

// Each conversation moves to the neighbour's next line, so talking twice
// is worth it and the village feels like it remembers you.
export function nextLine(npc, questsDone = 0) {
  const echo = ECHOES[npc.name];
  const lines = echo && questsDone >= echo[0]
    ? [...npc.lines, echo[1]]
    : npc.lines;
  const line = lines[npc.talks % lines.length];
  npc.talks++;
  return line;
}
