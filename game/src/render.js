// Lantern Vale — frame rendering: camera, animated water and string
// lights, y-sorted entities, dusk grade with additive lantern glows,
// lighthouse beam, fireflies, rain, and the HUD on top.

import { WORLD, TAU, clamp, lerp, dist, rnd, rr, LAKE } from "./config.js";
import { ground, trees, lanterns, houses, stalls, boats, inLake } from "./world.js";
import { npcs, villagers } from "./npcs.js";
import { player, bike, state, fireflies, checkpoints, shrines, currentQuest } from "./state.js";
import {
  drawHouse, drawStall, drawTree, drawLanternPost, drawLighthouse,
  drawTemple, drawStation, drawBoat, drawPerson, drawBicycle, drawTrain, drawShrineStone,
} from "./painters.js";
import { drawHud, drawBigMap, drawTitleScreen, drawHelpScreen } from "./hud.js";

function darknessAt(clock) {
  if (clock > 17 && clock < 20.2) return lerp(0.05, 0.46, (clock - 17) / 3.2);
  if (clock >= 20.2 || clock < 4.8) return 0.5;
  if (clock < 7) return lerp(0.5, 0.05, (clock - 4.8) / 2.2);
  return 0.05;
}

const rainDrops = Array.from({ length: 170 }, () => ({ x: rnd(), y: rnd(), s: rr(0.7, 1.3) }));

// Cached warm-glow sprite shared by every lantern, stall and firefly.
const glowSprite = document.createElement("canvas");
glowSprite.width = glowSprite.height = 128;
{
  const gg = glowSprite.getContext("2d");
  const gr = gg.createRadialGradient(64, 64, 2, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,186,92,1)");
  gr.addColorStop(0.4, "rgba(255,170,80,0.45)");
  gr.addColorStop(1, "rgba(255,150,60,0)");
  gg.fillStyle = gr;
  gg.fillRect(0, 0, 128, 128);
}

function cameraPosition(t, viewW, viewH) {
  let camX, camY;
  if (state.started) {
    camX = player.x - viewW / 2;
    camY = player.y - viewH / 2;
  } else {
    // Slow orbit behind the title screen.
    camX = 1600 + Math.cos(t * 0.07) * 260 - viewW / 2;
    camY = 1330 + Math.sin(t * 0.05) * 150 - viewH / 2;
  }
  camX = clamp(camX, 0, Math.max(0, WORLD.w - viewW));
  camY = clamp(camY, 0, Math.max(0, WORLD.h - viewH));
  return [camX, camY];
}

function drawAnimatedWater(g, t, inView) {
  g.strokeStyle = "rgba(255,205,150,0.35)";
  g.lineWidth = 3;
  g.lineCap = "round";
  for (let i = 0; i < 42; i++) {
    const x = LAKE.x - 430 + ((i * 173 + t * 22) % 860);
    const y = LAKE.y - 270 + ((i * 97) % 540);
    if (inLake(x, y, -40) && inView(x, y)) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 26 + 14 * Math.sin(t * 2 + i), y);
      g.stroke();
    }
  }
  // Waterfall streaks and plunge-pool foam.
  for (let i = 0; i < 26; i++) {
    const x = 1596 + ((i * 53) % 128);
    const p = (t * 0.55 + i / 26) % 1;
    g.strokeStyle = `rgba(235,248,255,${0.75 * (1 - p)})`;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(x, 318 + p * 58);
    g.lineTo(x, 336 + p * 58);
    g.stroke();
  }
  g.fillStyle = "rgba(255,255,255,0.5)";
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + t * 0.7;
    g.beginPath();
    g.ellipse(1660 + Math.cos(a) * 74, 392 + Math.sin(a) * 26, 16, 6, 0, 0, TAU);
    g.fill();
  }
  // Plaza fountain spray.
  g.fillStyle = "rgba(215,242,255,0.85)";
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU;
    const p = (t * 0.9 + i / 26) % 1;
    g.beginPath();
    g.arc(1600 + Math.cos(a) * 40 * p, 1312 - 30 * Math.sin(p * Math.PI) + p * 14, 2.6, 0, TAU);
    g.fill();
  }
  g.fillStyle = "#8d8272";
  g.fillRect(1594, 1296, 12, 26);
}

function drawBridgeRopes(g) {
  g.strokeStyle = "#4a3a2c";
  for (const y of [806, 894]) {
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(1465, y + 26);
    g.quadraticCurveTo(1587, y - 34, 1710, y + 26);
    g.stroke();
    g.lineWidth = 2.4;
    for (let x = 1485; x < 1710; x += 28) {
      const sag = Math.sin(((x - 1465) / 245) * Math.PI) * -30;
      g.beginPath();
      g.moveTo(x, y + 24 + sag);
      g.lineTo(x, y + 34);
      g.stroke();
    }
  }
  g.fillStyle = "#5a4632";
  for (const x of [1465, 1700]) g.fillRect(x, 782, 12, 128);
}

function drawMarketStringLights(g, t) {
  const ring = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    ring.push([1600 + Math.cos(a) * 300, 1330 + Math.sin(a) * 245]);
  }
  const bulbCols = ["#ffb84d", "#ff8a7a", "#ffd76a", "#9ad1ff", "#b8e6a0"];
  g.strokeStyle = "rgba(40,30,40,0.8)";
  g.lineWidth = 2.4;
  for (let i = 0; i < 8; i++) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[(i + 3) % 8];
    g.beginPath();
    g.moveTo(ax, ay - 58);
    g.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 - 6, bx, by - 58);
    g.stroke();
    for (let k = 1; k < 9; k++) {
      const u = k / 9;
      const x = lerp(lerp(ax, (ax + bx) / 2, u), lerp((ax + bx) / 2, bx, u), u);
      const y = lerp(lerp(ay - 58, (ay + by) / 2 - 6, u), lerp((ay + by) / 2 - 6, by - 58, u), u);
      g.fillStyle = bulbCols[(i + k) % 5];
      g.beginPath();
      g.arc(x, y + 7, 4.6 + Math.sin(t * 4 + i + k) * 0.7, 0, TAU);
      g.fill();
    }
  }
  // Radial spokes from the fountain mast, hung with paper lanterns:
  // the festival canopy that sells the Night Market from any angle.
  for (let i = 0; i < 8; i++) {
    const [ax, ay] = ring[i];
    g.strokeStyle = "rgba(40,30,40,0.75)";
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(1600, 1246);
    g.quadraticCurveTo((1600 + ax) / 2, (1246 + ay - 58) / 2 + 26, ax, ay - 58);
    g.stroke();
    for (let k = 1; k < 5; k++) {
      const u = k / 5;
      const x = lerp(lerp(1600, (1600 + ax) / 2, u), lerp((1600 + ax) / 2, ax, u), u);
      const y = lerp(lerp(1246, (1246 + ay - 58) / 2 + 26, u),
        lerp((1246 + ay - 58) / 2 + 26, ay - 58, u), u);
      const sway = Math.sin(t * 1.8 + i * 2 + k) * 3;
      g.fillStyle = bulbCols[(i + k * 2) % 5];
      g.beginPath();
      g.ellipse(x + sway, y + 13, 8.5, 11, 0, 0, TAU);
      g.fill();
      g.strokeStyle = "rgba(90,50,20,0.55)";
      g.lineWidth = 1.4;
      g.beginPath();
      g.ellipse(x + sway, y + 13, 8.5, 11, 0, 0, TAU);
      g.stroke();
    }
  }
  // The mast itself, crowned with the biggest lantern in the Vale.
  g.strokeStyle = "#3a3040";
  g.lineWidth = 6;
  g.beginPath(); g.moveTo(1600, 1330); g.lineTo(1600, 1246); g.stroke();
  g.fillStyle = "#ffb84d";
  g.beginPath(); g.ellipse(1600, 1228, 17, 22, 0, 0, TAU); g.fill();
  g.strokeStyle = "rgba(90,50,20,0.8)";
  g.lineWidth = 2.4;
  g.beginPath(); g.ellipse(1600, 1228, 17, 22, 0, 0, TAU); g.stroke();
}

function drawCheckpointRing(g, t) {
  if (state.questIndex !== 3) return;
  const quest = currentQuest();
  const checkpoint = checkpoints[quest.done];
  if (!checkpoint) return;
  g.strokeStyle = "#ffd76a";
  g.lineWidth = 6;
  g.beginPath();
  g.ellipse(
    checkpoint[0], checkpoint[1],
    62 + Math.sin(t * 4) * 7, 44 + Math.sin(t * 4) * 5, 0, 0, TAU,
  );
  g.stroke();
  g.fillStyle = "#ffd76a";
  g.font = "bold 30px Georgia";
  g.textAlign = "center";
  g.fillText(String(quest.done + 1), checkpoint[0], checkpoint[1] - 66);
}

function drawEntitiesYSorted(g, t, inView) {
  const ents = [];
  for (const tr of trees) if (inView(tr.x, tr.y)) ents.push([tr.y, () => drawTree(g, tr, t)]);
  for (const h of houses) if (inView(h.x, h.y, 240)) ents.push([h.y + h.h * 0.44, () => drawHouse(g, h, t)]);
  for (const s of stalls) if (inView(s.x, s.y)) ents.push([s.y + 28, () => drawStall(g, s)]);
  for (const l of lanterns) if (inView(l.x, l.y)) ents.push([l.y + 6, () => drawLanternPost(g, l, t)]);
  for (const b of boats) if (inView(b.x, b.y)) ents.push([b.y + 20, () => drawBoat(g, b, t)]);
  for (const sh of shrines) if (inView(sh.x, sh.y)) ents.push([sh.y + 14, () => drawShrineStone(g, sh, t)]);
  if (inView(1040, 1990, 300)) ents.push([2034, () => drawLighthouse(g)]);
  if (inView(2700, 450, 380)) ents.push([528, () => drawTemple(g, t)]);
  if (inView(2740, 1225, 320)) ents.push([1289, () => drawStation(g)]);
  if (state.trainWait <= 0 && inView(state.trainX + 320, 1408, 520)) {
    ents.push([1445, () => drawTrain(g, state.trainX, t)]);
  }
  for (const v of villagers) {
    if (!inView(v.x, v.y)) continue;
    ents.push([v.y + 16, () => drawPerson(
      g, v.x, v.y, v.c, v.dir, v.phase, v.wait <= 0, false,
      v.umbrella && state.rainAmt > 0.25,
    )]);
  }
  for (const n of npcs) {
    if (!inView(n.x, n.y)) continue;
    ents.push([n.y + 16, () => {
      drawPerson(g, n.x, n.y, n.c, n.dir, n.phase, n.wait <= 0, false);
      if (dist(player.x, player.y, n.x, n.y) < 210) {
        // Name plate with a dark backing so labels never melt into stalls.
        g.font = "600 15px Georgia";
        const w = g.measureText(n.name).width + 18;
        g.fillStyle = "rgba(24,20,48,0.66)";
        g.beginPath();
        g.roundRect(n.x - w / 2, n.y - 72, w, 22, 11);
        g.fill();
        g.fillStyle = "rgba(255,243,214,0.96)";
        g.textAlign = "center";
        g.fillText(n.name, n.x, n.y - 57);
      }
    }]);
  }
  if (!player.onBike && inView(bike.x, bike.y)) {
    ents.push([bike.y + 16, () => drawBicycle(g, bike.x, bike.y, bike.dir, t, false)]);
  }
  ents.push([player.y + 18, () => {
    // A soft gold ring under the player: you are always findable.
    g.strokeStyle = "rgba(255,215,106,0.85)";
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(player.x, player.y + 17, 24 + Math.sin(t * 3.2) * 2, 10, 0, 0, TAU);
    g.stroke();
    if (player.onBike) {
      drawBicycle(g, player.x, player.y + 4, player.dir, t, player.moving);
      drawPerson(g, player.x - player.dir * 2, player.y - 22, "#2e7d8c",
        player.dir, player.phase, player.moving, true);
    } else {
      drawPerson(g, player.x, player.y, "#2e7d8c",
        player.dir, player.phase, player.moving, true);
    }
  }]);
  ents.sort((a, b) => a[0] - b[0]);
  for (const [, draw] of ents) draw();
}

function drawQuestTargetMarker(g, t) {
  const quest = currentQuest();
  const target = quest && quest.target();
  if (!state.started || !target) return;
  const bobY = Math.sin(t * 3.4) * 7;
  g.fillStyle = "#ffd76a";
  g.beginPath();
  g.moveTo(target[0], target[1] - 86 + bobY);
  g.lineTo(target[0] + 13, target[1] - 64 + bobY);
  g.lineTo(target[0], target[1] - 42 + bobY);
  g.lineTo(target[0] - 13, target[1] - 64 + bobY);
  g.closePath();
  g.fill();
  g.strokeStyle = "rgba(255,215,106,0.75)";
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(target[0], target[1], 34 + Math.sin(t * 3.4) * 5, 20, 0, 0, TAU);
  g.stroke();
}

function drawDuskGradeAndGlows(g, t, viewW, viewH, camX, camY, inView) {
  const dark = darknessAt(state.clock);
  const sunset = g.createLinearGradient(0, 0, 0, viewH);
  sunset.addColorStop(0, `rgba(255,122,72,${0.20 * (1 - dark)})`);
  sunset.addColorStop(0.5, "rgba(120,70,140,0.05)");
  sunset.addColorStop(1, `rgba(16,14,48,${dark})`);
  g.fillStyle = sunset;
  g.fillRect(0, 0, viewW, viewH);

  g.save();
  g.translate(-camX, -camY);
  g.globalCompositeOperation = "lighter";
  const glow = (x, y, r, a) => {
    if (!inView(x, y, r)) return;
    // One cached radial sprite, tinted by alpha: dozens of lantern
    // glows a frame without allocating a gradient for each.
    g.globalAlpha = clamp(a, 0, 1);
    g.drawImage(glowSprite, x - r, y - r, r * 2, r * 2);
    g.globalAlpha = 1;
  };
  for (const l of lanterns) {
    if (l.lit) glow(l.x + 14, l.y - 38, 118, 0.34 + 0.05 * Math.sin(t * 5 + l.seed));
  }
  for (const s of stalls) glow(s.x, s.y - 24, 96, 0.13);
  glow(1600, 1280, 330, 0.09);            // plaza heart
  glow(player.x, player.y - 16, 120, 0.20); // the player's own lantern light
  for (const sh of shrines) {
    if (!sh.got) glow(sh.x, sh.y - 18, 86, 0.26 + 0.08 * Math.sin(t * 2.6 + sh.x));
  }
  // Lighthouse rotating beam.
  if (inView(1040, 1900, 900)) {
    const a = t * 0.45;
    const gr = g.createRadialGradient(
      1040, 1862, 10,
      1040 + Math.cos(a) * 560, 1862 + Math.sin(a) * 190, 560,
    );
    gr.addColorStop(0, "rgba(255,230,160,0.34)");
    gr.addColorStop(1, "rgba(255,230,160,0)");
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(1040, 1862);
    g.lineTo(1040 + Math.cos(a - 0.09) * 620, 1862 + Math.sin(a - 0.09) * 230);
    g.lineTo(1040 + Math.cos(a + 0.09) * 620, 1862 + Math.sin(a + 0.09) * 230);
    g.closePath();
    g.fill();
  }
  // Fireflies drift and pulse; quest ones glow bigger.
  for (const f of fireflies) {
    if (f.got) continue;
    const x = f.x + Math.sin(t * 0.9 + f.seed) * 36;
    const y = f.y + Math.cos(t * 1.2 + f.seed) * 24;
    f._x = x;
    f._y = y;
    const a = 0.45 + 0.55 * Math.abs(Math.sin(t * 2.2 + f.seed));
    glow(x, y, f.quest ? 54 : 34, 0.5 * a);
    g.fillStyle = `rgba(255,236,160,${a})`;
    g.beginPath();
    g.arc(x, y, f.quest ? 4.4 : 3, 0, TAU);
    g.fill();
  }
  g.restore();
  g.globalCompositeOperation = "source-over";
}

function drawRainAndVignette(g, t, viewW, viewH) {
  if (state.rainAmt > 0.02) {
    g.strokeStyle = `rgba(190,215,240,${0.4 * state.rainAmt})`;
    g.lineWidth = 1.6;
    g.beginPath();
    for (const d of rainDrops) {
      const x = ((d.x + t * 0.06 * d.s) % 1) * viewW;
      const y = ((d.y + t * 0.85 * d.s) % 1) * viewH;
      g.moveTo(x, y);
      g.lineTo(x - 7, y + 20 * d.s);
    }
    g.stroke();
  }
  const vg = g.createRadialGradient(
    viewW / 2, viewH / 2, Math.min(viewW, viewH) * 0.42,
    viewW / 2, viewH / 2, Math.max(viewW, viewH) * 0.78,
  );
  vg.addColorStop(0, "rgba(10,8,32,0)");
  vg.addColorStop(1, "rgba(10,8,32,0.42)");
  g.fillStyle = vg;
  g.fillRect(0, 0, viewW, viewH);
}

export function renderFrame(g, t, viewW, viewH) {
  const [camX, camY] = cameraPosition(t, viewW, viewH);
  const inView = (x, y, margin = 190) =>
    x > camX - margin && x < camX + viewW + margin
    && y > camY - margin && y < camY + viewH + margin;

  g.fillStyle = "#241f45";
  g.fillRect(0, 0, viewW, viewH);
  g.drawImage(ground, camX, camY, viewW, viewH, 0, 0, viewW, viewH);

  g.save();
  g.translate(-camX, -camY);
  drawAnimatedWater(g, t, inView);
  drawBridgeRopes(g);
  drawMarketStringLights(g, t);
  drawCheckpointRing(g, t);
  drawEntitiesYSorted(g, t, inView);
  drawQuestTargetMarker(g, t);
  g.restore();

  drawDuskGradeAndGlows(g, t, viewW, viewH, camX, camY, inView);
  drawRainAndVignette(g, t, viewW, viewH);

  if (state.started) {
    drawHud(g, t, viewW, viewH, camX, camY);
    if (state.showMap) drawBigMap(g, t, viewW, viewH);
  } else {
    drawTitleScreen(g, t, viewW, viewH);
  }
  if (state.showHelp) drawHelpScreen(g, viewW, viewH);
}
