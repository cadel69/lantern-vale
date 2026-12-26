// Lantern Vale — shared game state and the five-quest chain: light the dark
// lanterns, deliver Mira's parcel, gather fireflies, ride the checkpoints,
// then hunt the five hidden shrine stones.

import { pick, rr, rnd } from "./config.js";
import { lanterns } from "./world.js";
import { npcs, villagers } from "./npcs.js";
import { chime } from "./audio.js";

// Screenshot helper: ?shot=1|lake|temple|station|map starts the game at a landmark.
const params = new URLSearchParams(location.search);
export const SHOT = params.get("shot");

export const player = { x: 1600, y: 1470, vx: 0, vy: 0, dir: 1, phase: 0, moving: false, onBike: false };
export const bike = { x: 1695, y: 1425, dir: 1 };
if (SHOT === "lake") { player.x = 1120; player.y = 1645; }
if (SHOT === "temple") { player.x = 2700; player.y = 640; }

export const state = {
  started: !!SHOT,
  showHelp: false,
  showMap: SHOT === "map",
  clock: 18.15,          // world time in hours, dusk sliding into night
  raining: true,
  rainAmt: 1,
  areaName: "Night Market",
  areaTimer: 4,
  banner: "",
  bannerTimer: 0,
  dialog: null,          // { name, line, timer }
  trainX: -600,
  trainWait: 6,
  questIndex: 0,
};

export const fireflies = [];
for (let i = 0; i < 46; i++) {
  const c = pick([[620, 500], [900, 1700], [2500, 1900], [1600, 900], [2700, 600]]);
  fireflies.push({
    x: c[0] + rr(-320, 320), y: c[1] + rr(-240, 240),
    seed: rnd() * 10, got: false, quest: i < 8,
  });
}

export const checkpoints = [[1585, 850], [2740, 1330], [2500, 1900], [1600, 1470]];

// Five hidden shrine stones: the post-chain exploration layer. Each sits
// somewhere a hurried player rides past — behind the falls, deep in the
// pines, on the lighthouse shore, among the terraces, below the temple.
export const shrines = [
  { x: 1768, y: 398, name: "Falls Shrine", got: false },
  { x: 438, y: 392, name: "Pine Shrine", got: false },
  { x: 902, y: 2076, name: "Shore Shrine", got: false },
  { x: 2388, y: 2038, name: "Terrace Shrine", got: false },
  { x: 2924, y: 618, name: "Temple Shrine", got: false },
];

export const quests = [
  {
    title: "Light the dark lanterns",
    hint: "Press E beside a lantern marked !",
    total: 5, done: 0,
    target() {
      const l = lanterns.find((lantern) => !lantern.lit);
      return l && [l.x, l.y];
    },
  },
  {
    title: "Deliver Mira's parcel",
    hint: "Pick it up from Mira, take it to Pip at the station",
    total: 2, done: 0,
    target() {
      return quests[1].done === 0
        ? [npcs[0].x, npcs[0].y]
        : [npcs[5].x, npcs[5].y];
    },
  },
  {
    title: "Gather 8 fireflies",
    hint: "Walk into the golden sparks (forest, lake, terraces)",
    total: 8, done: 0,
    target() {
      const f = fireflies.find((fly) => fly.quest && !fly.got);
      return f && [f.x, f.y];
    },
  },
  {
    title: "Checkpoint bike ride",
    hint: "Ride (F) through each glowing ring, in order",
    total: 4, done: 0, timer: 0,
    target() {
      return checkpoints[quests[3].done];
    },
  },
  {
    title: "Find the 5 shrine stones",
    hint: "Hidden gold-glowing stones: falls, pines, shore, terraces, temple",
    total: 5, done: 0,
    target() {
      const stone = shrines.find((shrine) => !shrine.got);
      return stone && [stone.x, stone.y];
    },
  },
];

export function currentQuest() {
  return quests[state.questIndex];
}

export function say(name, line) {
  state.dialog = { name, line, timer: 5 };
}

export function announce(text) {
  state.banner = text;
  state.bannerTimer = 4.5;
}

// Screenshot staging (?shot=…): each scene is a real moment of play —
// a different quest mid-progress, neighbours in place, the bicycle in
// use — so the four screenshots together show the whole game honestly.
function place(actor, x, y, dir = 1) {
  actor.x = x;
  actor.y = y;
  actor.dir = dir;
  actor.wait = 999; // hold the pose for the shutter
}

if (SHOT === "1") {
  state.clock = 19.35;
  quests[0].done = 3;
  let lit = 0;
  for (const l of lanterns) if (!l.lit && lit++ < 3) l.lit = true;
  place(player, 1604, 1452, -1);
  place(bike, 1718, 1548, 1);
  place(npcs[0], 1564, 1434, -1);        // Mira by the fountain
  place(npcs[2], 1772, 1412, -1);        // Suki browsing the stalls
  const crowd = [[1382, 1246], [1466, 1148], [1752, 1152], [1864, 1306],
    [1846, 1512], [1366, 1448], [1478, 1588], [1768, 1596]];
  crowd.forEach(([x, y], i) => place(villagers[i === 7 ? 10 : i], x, y, i % 2 ? -1 : 1));
  say(npcs[0].name, npcs[0].lines[0]);
  state.dialog.timer = 999;
} else if (SHOT === "lake") {
  state.clock = 20.05;
  state.raining = false; state.rainAmt = 0; // clear night, beam on show
  state.areaName = "Lake Harbour";
  state.questIndex = 2;
  quests[0].done = 5;
  quests[1].done = 2;
  quests[2].done = 5;
  fireflies.forEach((f, i) => { if (f.quest && i < 5) f.got = true; });
  const sparks = [[1090, 1760], [1180, 1870], [1010, 1905]];
  sparks.forEach(([x, y], i) => { fireflies[5 + i].x = x; fireflies[5 + i].y = y; });
  place(player, 1288, 1924, -1);
  player.onBike = true;
  player.moving = true;
  place(bike, player.x, player.y, -1);
  place(npcs[1], 988, 1638, 1);          // Old Bram on the dock
  place(villagers[5], 1136, 1568, 1);
  place(villagers[6], 1248, 1622, -1);
  say(npcs[1].name, npcs[1].lines[0]);
  state.dialog.timer = 999;
} else if (SHOT === "temple") {
  state.clock = 18.85;
  state.raining = false; state.rainAmt = 0; // last clear light on the hill
  state.areaName = "Hill Temple";
  state.questIndex = 2;
  quests[0].done = 5;
  quests[1].done = 2;
  quests[2].done = 5;
  fireflies.forEach((f, i) => { if (f.quest && i < 5) f.got = true; });
  const templeSparks = [[2520, 760], [2790, 716], [2880, 640]];
  templeSparks.forEach(([x, y], i) => { fireflies[5 + i].x = x; fireflies[5 + i].y = y; });
  place(player, 2658, 696, 1);
  place(bike, 2548, 606, 1);             // parked by the temple road
  place(npcs[4], 2704, 592, -1);         // Abbot Ren below the temple
  place(villagers[11], 2836, 648, -1);
  say(npcs[4].name, npcs[4].lines[0]);
  state.dialog.timer = 999;
} else if (SHOT === "station") {
  // The train rolling in while the checkpoint ride is mid-loop: the
  // living-world shot — station, passengers, steam, quest in motion.
  state.clock = 20.35;
  state.raining = false; state.rainAmt = 0;
  state.areaName = "Vale Station";
  state.questIndex = 3;
  quests[0].done = 5;
  quests[1].done = 2;
  quests[2].done = 8;
  quests[3].done = 1;
  quests[3].timer = 24.6;
  state.trainWait = 0;
  state.trainX = 2405;
  place(player, 2546, 1288, 1);
  player.onBike = true;
  player.moving = true;
  place(bike, player.x, player.y, 1);
  place(npcs[5], 2722, 1288, -1);       // Pip on the platform
  place(villagers[7], 2812, 1318, -1);
  place(villagers[9], 2462, 1306, 1);
  say(npcs[5].name, "There it is — two honks, right on time. Keep rolling, checkpoint two is the station!");
  state.dialog.timer = 999;
} else if (SHOT === "map") {
  state.clock = 19.5;
  state.questIndex = 1;
  quests[0].done = 5;
  quests[1].done = 1;
  place(player, 1600, 1470, 1);
}

export function advanceQuest() {
  chime([784, 988, 1174]);
  state.questIndex++;
  if (state.questIndex < quests.length) {
    announce("Quest complete!  Next: " + quests[state.questIndex].title);
  } else {
    announce("All five quests complete — the Vale glows because of you. Free roam!");
  }
}
