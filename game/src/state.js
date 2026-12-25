// Lantern Vale — shared game state and the four-quest chain: light the dark
// lanterns, deliver Mira's parcel, gather fireflies, ride the checkpoints.

import { pick, rr, rnd } from "./config.js";
import { lanterns } from "./world.js";
import { npcs } from "./npcs.js";
import { chime } from "./audio.js";

// Screenshot helper: ?shot=1|lake|temple|map starts the game at a landmark.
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

export function advanceQuest() {
  chime([784, 988, 1174]);
  state.questIndex++;
  if (state.questIndex < quests.length) {
    announce("Quest complete!  Next: " + quests[state.questIndex].title);
  } else {
    announce("All quests complete — the Vale glows because of you. Free roam!");
  }
}
