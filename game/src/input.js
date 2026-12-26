// Lantern Vale — keyboard input and the E/F interactions: lighting lanterns,
// the parcel hand-off, neighbour dialog, and getting on/off the bicycle.

import { dist } from "./config.js";
import { lanterns } from "./world.js";
import { npcs, nearestNpc, nextLine } from "./npcs.js";
import { player, bike, state, quests, say, announce, advanceQuest } from "./state.js";
import { chime } from "./audio.js";

export const keys = {};

export function toggleBike() {
  if (player.onBike) {
    player.onBike = false;
    bike.x = player.x + 34 * player.dir;
    bike.y = player.y + 6;
    bike.dir = player.dir;
  } else if (dist(player.x, player.y, bike.x, bike.y) < 86) {
    player.onBike = true;
    chime([660]);
  } else {
    const paces = Math.round(dist(player.x, player.y, bike.x, bike.y) / 10);
    say("Your bicycle", "It's parked " + paces + " paces away. Follow the red bike on the minimap.");
  }
}

function lightNearestDarkLantern() {
  const quest = quests[0];
  const lantern = lanterns.find(
    (l) => !l.lit && dist(player.x, player.y, l.x, l.y) < 92,
  );
  if (!lantern) return false;
  lantern.lit = true;
  quest.done++;
  chime();
  announce("Lantern lit  " + quest.done + " / " + quest.total);
  if (quest.done >= quest.total) advanceQuest();
  return true;
}

function parcelInteraction() {
  const quest = quests[1];
  if (quest.done === 0 && dist(player.x, player.y, npcs[0].x, npcs[0].y) < 92) {
    quest.done = 1;
    say(npcs[0].name, "Thank you! Pip at Vale Station is waiting for this parcel.");
    return true;
  }
  if (quest.done === 1 && dist(player.x, player.y, npcs[5].x, npcs[5].y) < 92) {
    quest.done = 2;
    say(npcs[5].name, "Mira's parcel! You're a lifesaver. The train can leave happy now.");
    advanceQuest();
    return true;
  }
  return false;
}

export function interact() {
  if (state.questIndex === 0 && lightNearestDarkLantern()) return;
  if (state.questIndex === 1 && parcelInteraction()) return;
  const neighbour = nearestNpc(player.x, player.y, 96);
  if (neighbour) {
    say(neighbour.name, nextLine(neighbour, state.questIndex));
    neighbour.wait = Math.max(neighbour.wait, 3); // face you while talking
    neighbour.dir = player.x > neighbour.x ? 1 : -1;
    return;
  }
  if (dist(player.x, player.y, bike.x, bike.y) < 86 && !player.onBike) toggleBike();
}

export function setupInput(canvas) {
  addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    keys[k] = true;
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
    if (!state.started && (k === "enter" || k === " ")) {
      state.started = true;
      return;
    }
    if (k === "h") state.showHelp = !state.showHelp;
    if (k === "m") state.showMap = !state.showMap;
    if (k === "r") state.raining = !state.raining;
    if (k === "e" && state.started) interact();
    if (k === "f" && state.started) toggleBike();
  });
  addEventListener("keyup", (e) => {
    keys[e.key.toLowerCase()] = false;
  });
  canvas.addEventListener("click", () => {
    if (!state.started) state.started = true;
  });
}
