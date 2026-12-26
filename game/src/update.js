// Lantern Vale — per-frame update: clock and weather, district banners,
// NPC wandering, the passing train, player movement and collision, and
// quest progress that happens by walking (fireflies, bike checkpoints).

import { WORLD, TAU, clamp, lerp, dist, rr, DISTRICTS } from "./config.js";
import { colliders, isWater } from "./world.js";
import { updateNpcs } from "./npcs.js";
import {
  player, bike, state, quests, fireflies, checkpoints, shrines, announce, advanceQuest,
} from "./state.js";
import { keys } from "./input.js";
import { chime } from "./audio.js";

export function collideWithWorld(p, radius) {
  p.x = clamp(p.x, 60, WORLD.w - 60);
  p.y = clamp(p.y, 120, WORLD.h - 50);
  if (isWater(p.x, p.y)) {
    // Push back toward the nearest land.
    for (let a = 0; a < TAU; a += TAU / 16) {
      const nx = p.x + Math.cos(a) * 8;
      const ny = p.y + Math.sin(a) * 8;
      if (!isWater(nx, ny)) { p.x = nx; p.y = ny; break; }
    }
  }
  for (const c of colliders) {
    if (c.r !== undefined) {
      const d = dist(p.x, p.y, c.x, c.y);
      if (d < c.r + radius && d > 0.01) {
        p.x = c.x + ((p.x - c.x) / d) * (c.r + radius);
        p.y = c.y + ((p.y - c.y) / d) * (c.r + radius);
      }
    } else {
      const nx = clamp(p.x, c.x, c.x + c.w);
      const ny = clamp(p.y, c.y, c.y + c.h);
      const d = dist(p.x, p.y, nx, ny);
      if (d < radius) {
        if (d > 0.01) {
          p.x = nx + ((p.x - nx) / d) * radius;
          p.y = ny + ((p.y - ny) / d) * radius;
        } else {
          p.y = c.y + c.h + radius;
        }
      }
    }
  }
}

function updateClockAndWeather(dt) {
  state.clock += dt / 150; // about 2.5 real minutes per game hour
  if (state.clock >= 24) state.clock -= 24;
  state.rainAmt = clamp(state.rainAmt + (state.raining ? dt : -dt) * 0.7, 0, 1);
  if (state.areaTimer > 0) state.areaTimer -= dt;
  if (state.bannerTimer > 0) state.bannerTimer -= dt;
  if (state.dialog) {
    state.dialog.timer -= dt;
    if (state.dialog.timer <= 0) state.dialog = null;
  }
}

function updateDistrictBanner() {
  let here = "Lantern Vale";
  for (const d of DISTRICTS) {
    if (dist(player.x, player.y, d.x, d.y) < d.r) { here = d.name; break; }
  }
  if (here !== state.areaName) {
    state.areaName = here;
    state.areaTimer = 3.6;
  }
}

function updateTrain(dt) {
  if (state.trainWait > 0) {
    state.trainWait -= dt;
  } else {
    state.trainX += dt * 620;
    if (state.trainX > WORLD.w + 700) {
      state.trainX = -700;
      state.trainWait = rr(14, 26);
    }
  }
}

function updatePlayerMovement(dt) {
  let mx = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
  let my = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0);
  const len = Math.hypot(mx, my) || 1;
  mx /= len;
  my /= len;
  const speed = player.onBike ? 470 : keys.shift ? 305 : 195;
  const ease = 1 - Math.pow(0.0001, dt);
  player.vx = lerp(player.vx, mx * speed, ease);
  player.vy = lerp(player.vy, my * speed, ease);
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.moving = Math.hypot(player.vx, player.vy) > 24;
  if (Math.abs(player.vx) > 18) player.dir = player.vx > 0 ? 1 : -1;
  if (player.moving) player.phase += dt * (player.onBike ? 11 : 9);
  collideWithWorld(player, 17);
  if (player.onBike) {
    bike.x = player.x;
    bike.y = player.y;
    bike.dir = player.dir;
  }
}

function updateFireflyQuest() {
  if (state.questIndex !== 2) return;
  for (const f of fireflies) {
    if (f.quest && !f.got && dist(player.x, player.y, f._x ?? f.x, f._y ?? f.y) < 56) {
      f.got = true;
      quests[2].done++;
      chime([1046]);
      announce("Firefly gathered  " + quests[2].done + " / 8");
      if (quests[2].done >= 8) advanceQuest();
    }
  }
}

function updateCheckpointQuest(dt) {
  if (state.questIndex !== 3) return;
  const quest = quests[3];
  quest.timer += dt;
  const checkpoint = checkpoints[quest.done];
  if (checkpoint && dist(player.x, player.y, checkpoint[0], checkpoint[1]) < 78) {
    quest.done++;
    chime([880, 1318]);
    if (quest.done >= 4) {
      announce("Checkpoint ride finished in " + quest.timer.toFixed(1) + "s!");
      advanceQuest();
    } else {
      announce("Checkpoint " + quest.done + " / 4 — keep rolling!");
    }
  }
}

function updateShrineQuest() {
  if (state.questIndex !== 4) return;
  for (const shrine of shrines) {
    if (!shrine.got && dist(player.x, player.y, shrine.x, shrine.y) < 64) {
      shrine.got = true;
      quests[4].done++;
      chime([659, 988, 1318]);
      announce(shrine.name + " found  " + quests[4].done + " / 5");
      if (quests[4].done >= 5) advanceQuest();
    }
  }
}

export function updateGame(dt) {
  updateClockAndWeather(dt);
  updateDistrictBanner();
  updateNpcs(dt);
  updateTrain(dt);
  if (!state.started) return;
  updatePlayerMovement(dt);
  updateFireflyQuest();
  updateCheckpointQuest(dt);
  updateShrineQuest();
}
