// Lantern Vale — heads-up display: quest panel, district banner, dialog
// box, minimap and big map, off-screen quest arrow, title and help screens.

import { WORLD, TAU, clamp, dist, LAKE, RIVER, ROADS, LANDMARKS } from "./config.js";
import { player, bike, state, quests, currentQuest } from "./state.js";
import { roundedRect } from "./painters.js";

export function drawPanel(g, x, y, w, h) {
  g.fillStyle = "rgba(24,20,48,0.72)";
  roundedRect(g, x, y, w, h, 14);
  g.fill();
  g.strokeStyle = "rgba(255,196,110,0.45)";
  g.lineWidth = 1.6;
  g.stroke();
}

function drawQuestPanel(g) {
  const quest = currentQuest();
  drawPanel(g, 18, 18, 368, quest ? 132 : 84);
  g.textAlign = "left";
  g.fillStyle = "#ffd76a";
  g.font = "bold 21px Georgia";
  g.fillText("🏮 Lantern Vale", 36, 50);
  const hh = Math.floor(state.clock);
  const mm = Math.floor((state.clock - hh) * 60);
  g.fillStyle = "#e8e2f2";
  g.font = "16px Georgia";
  const clockText = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  const weatherText = state.raining ? "🌧 rain" : "☾ clear";
  const travelText = player.onBike ? "🚲 riding" : "🚶 on foot";
  g.fillText(`${clockText}  ${weatherText}  ${travelText}`, 36, 76);
  // Current district, always readable even after the banner fades.
  g.textAlign = "right";
  g.fillStyle = "#ffb84d";
  g.font = "bold 15px Georgia";
  g.fillText(state.areaName, 368, 50);
  g.textAlign = "left";
  if (quest) {
    g.fillStyle = "#fff3d6";
    g.font = "bold 17px Georgia";
    g.fillText(
      "Quest " + (state.questIndex + 1) + "/" + quests.length + ": " + quest.title
      + (quest.total > 1 ? `  (${quest.done}/${quest.total})` : ""),
      36, 102,
    );
    // Progress pips: filled gold for done, hollow for what remains.
    for (let i = 0; i < quest.total; i++) {
      g.beginPath();
      g.arc(44 + i * 22, 118, 6.5, 0, TAU);
      if (i < quest.done) {
        g.fillStyle = "#ffd76a";
        g.fill();
      } else {
        g.strokeStyle = "rgba(255,215,106,0.7)";
        g.lineWidth = 2;
        g.stroke();
      }
    }
    const target = quest.target();
    if (target) {
      const paces = Math.max(1, Math.round(dist(player.x, player.y, target[0], target[1]) / 10));
      g.fillStyle = "rgba(255,215,106,0.92)";
      g.font = "bold 14.5px Georgia";
      g.fillText("◆ " + paces + " paces", 44 + quest.total * 22 + 8, 123);
    }
    g.fillStyle = "rgba(232,226,242,0.85)";
    g.font = "14.5px Georgia";
    const hint = state.questIndex === 3
      ? quest.hint + "  ·  " + quest.timer.toFixed(1) + "s"
      : quest.hint;
    g.fillText(hint, 36, 142);
  }
}

function drawBanners(g, viewW, viewH) {
  if (state.areaTimer > 0 && !state.showMap) {
    g.globalAlpha = clamp(state.areaTimer, 0, 1);
    g.textAlign = "center";
    g.font = "bold 36px Georgia";
    const w = g.measureText(state.areaName).width + 64;
    // A dark pill behind the district name, so it reads over bright stalls.
    g.fillStyle = "rgba(24,20,48,0.58)";
    roundedRect(g, viewW / 2 - w / 2, 34, w, 56, 28);
    g.fill();
    g.strokeStyle = "rgba(255,196,110,0.5)";
    g.lineWidth = 1.6;
    g.stroke();
    g.fillStyle = "#ffb84d";
    g.font = "20px Georgia";
    g.fillText("🏮", viewW / 2 - w / 2 + 26, 71);
    g.fillText("🏮", viewW / 2 + w / 2 - 26, 71);
    g.fillStyle = "#fff3d6";
    g.font = "bold 36px Georgia";
    g.fillText(state.areaName, viewW / 2, 74);
    g.globalAlpha = 1;
  }
  if (state.bannerTimer > 0) {
    g.globalAlpha = clamp(state.bannerTimer, 0, 1);
    g.textAlign = "center";
    g.fillStyle = "#ffd76a";
    g.font = "bold 24px Georgia";
    g.shadowColor = "rgba(0,0,0,0.65)";
    g.shadowBlur = 10;
    g.fillText(state.banner, viewW / 2, viewH - 118);
    g.shadowBlur = 0;
    g.globalAlpha = 1;
  }
}

function drawDialogOrControls(g, viewW, viewH) {
  if (state.dialog) {
    const w = Math.min(760, viewW - 60);
    drawPanel(g, (viewW - w) / 2, viewH - 108, w, 86);
    g.textAlign = "left";
    g.fillStyle = "#ffd76a";
    g.font = "bold 18px Georgia";
    g.fillText(state.dialog.name, (viewW - w) / 2 + 22, viewH - 76);
    g.fillStyle = "#f2ecdc";
    g.font = "17px Georgia";
    // Wrap long lines onto a second row instead of running off the panel.
    const words = state.dialog.line.split(" ");
    const rows = [""];
    for (const word of words) {
      const trial = rows[rows.length - 1] ? rows[rows.length - 1] + " " + word : word;
      if (g.measureText(trial).width > w - 44 && rows.length < 2) rows.push(word);
      else rows[rows.length - 1] = trial;
    }
    rows.forEach((row, i) => g.fillText(row, (viewW - w) / 2 + 22, viewH - 48 + i * 22));
  } else {
    g.textAlign = "center";
    g.fillStyle = "rgba(240,235,220,0.75)";
    g.font = "15px Georgia";
    g.fillText(
      "WASD move · Shift run · E interact / talk · F bicycle · M map · R rain · H help",
      viewW / 2, viewH - 18,
    );
  }
}

function drawOffscreenQuestArrow(g, viewW, viewH, camX, camY) {
  const quest = currentQuest();
  const target = quest && quest.target();
  if (!target) return;
  const sx = target[0] - camX;
  const sy = target[1] - camY;
  if (sx >= 40 && sx <= viewW - 40 && sy >= 40 && sy <= viewH - 40) return;
  const angle = Math.atan2(sy - viewH / 2, sx - viewW / 2);
  const ex = clamp(sx, 54, viewW - 54);
  const ey = clamp(sy, 54, viewH - (state.dialog ? 138 : 54));
  g.save();
  g.translate(ex, ey);
  g.rotate(angle);
  g.fillStyle = "#ffd76a";
  g.beginPath();
  g.moveTo(18, 0);
  g.lineTo(-10, -11);
  g.lineTo(-4, 0);
  g.lineTo(-10, 11);
  g.closePath();
  g.fill();
  g.restore();
}

export function drawHud(g, t, viewW, viewH, camX, camY) {
  drawQuestPanel(g);
  drawBanners(g, viewW, viewH);
  drawDialogOrControls(g, viewW, viewH);
  drawMinimap(g, t, viewW - 246, 18, 228, 168, false);
  drawOffscreenQuestArrow(g, viewW, viewH, camX, camY);
}

export function drawMinimap(g, t, x, y, w, h, big) {
  drawPanel(g, x - 8, y - 8, w + 16, h + 16);
  const sx = w / WORLD.w, sy = h / WORLD.h;
  const X = (wx) => x + wx * sx;
  const Y = (wy) => y + wy * sy;
  g.save();
  roundedRect(g, x, y, w, h, 10);
  g.clip();
  g.fillStyle = "#33513e";
  g.fillRect(x, y, w, h);
  // District tints that match the world: forest, terraces, temple hill.
  g.fillStyle = "rgba(24,46,36,0.8)";
  g.beginPath(); g.ellipse(X(620), Y(500), 560 * sx, 450 * sy, 0, 0, TAU); g.fill();
  g.fillStyle = "rgba(93,143,82,0.85)";
  g.beginPath(); g.ellipse(X(2500), Y(1920), 440 * sx, 320 * sy, 0, 0, TAU); g.fill();
  g.fillStyle = "rgba(127,168,160,0.7)";
  g.beginPath(); g.ellipse(X(2500), Y(1920), 300 * sx, 215 * sy, 0, 0, TAU); g.fill();
  g.fillStyle = "rgba(110,128,86,0.8)";
  g.beginPath(); g.ellipse(X(2700), Y(450), 400 * sx, 320 * sy, 0, 0, TAU); g.fill();
  if (big) {
    // Terrace rings, pine-forest dots and the mountain rim, so the big
    // map matches the world the player actually crosses.
    for (let i = 6; i > 0; i--) {
      g.strokeStyle = i % 2 ? "rgba(46,74,44,0.75)" : "rgba(190,225,215,0.55)";
      g.lineWidth = 3.4;
      g.beginPath(); g.ellipse(X(2500), Y(1920), i * 64 * sx, i * 46 * sy, 0, 0, TAU); g.stroke();
    }
    g.fillStyle = "rgba(20,42,30,0.9)";
    for (let i = 0; i < 130; i++) {
      const a = (i * 2.39996) % TAU;              // golden-angle scatter
      const rad = 90 + ((i * 173) % 430);
      const fx = 620 + Math.cos(a) * rad;
      const fy = 500 + Math.sin(a) * rad * 0.78;
      g.beginPath();
      g.moveTo(X(fx) - 5, Y(fy) + 5);
      g.lineTo(X(fx), Y(fy) - 8);
      g.lineTo(X(fx) + 5, Y(fy) + 5);
      g.closePath(); g.fill();
    }
    g.fillStyle = "#3c3a5e";
    for (let i = 0; i < 15; i++) {
      const mx = x + (i / 14) * w;
      g.beginPath();
      g.moveTo(mx - w * 0.045, y + h * 0.055);
      g.lineTo(mx, y + 2);
      g.lineTo(mx + w * 0.045, y + h * 0.055);
      g.closePath(); g.fill();
    }
    // Compass rose in the corner.
    g.fillStyle = "#ffd76a";
    g.font = "bold 19px Georgia";
    g.textAlign = "center";
    g.fillText("N", x + w - 24, y + 30);
    g.beginPath();
    g.moveTo(x + w - 24, y + 36);
    g.lineTo(x + w - 31, y + 56);
    g.lineTo(x + w - 17, y + 56);
    g.closePath(); g.fill();
  }
  // Lake, river, then the road network.
  g.fillStyle = "#35607e";
  g.beginPath(); g.ellipse(X(LAKE.x), Y(LAKE.y), LAKE.rx * sx, LAKE.ry * sy, 0, 0, TAU); g.fill();
  g.strokeStyle = "#41748f";
  g.lineWidth = big ? 7 : 3.4;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(X(RIVER[0][0]), Y(RIVER[0][1]));
  for (const p of RIVER) g.lineTo(X(p[0]), Y(p[1]));
  g.stroke();
  g.strokeStyle = "rgba(220,195,150,0.85)";
  g.lineWidth = big ? 4.4 : 2;
  for (const road of ROADS) {
    g.beginPath();
    g.moveTo(X(road[0][0]), Y(road[0][1]));
    for (const p of road) g.lineTo(X(p[0]), Y(p[1]));
    g.stroke();
  }
  for (const lm of LANDMARKS) {
    g.fillStyle = "#ffb84d";
    g.beginPath();
    g.arc(X(lm.x), Y(lm.y), big ? 5.5 : 3.2, 0, TAU);
    g.fill();
    if (big) {
      g.font = "600 17px Georgia";
      const lw = g.measureText(lm.name).width;
      g.fillStyle = "rgba(18,24,20,0.55)";
      roundedRect(g, X(lm.x) + 7, Y(lm.y) - 11, lw + 12, 23, 8);
      g.fill();
      g.fillStyle = "#fff3d6";
      g.textAlign = "left";
      g.fillText(lm.name, X(lm.x) + 13, Y(lm.y) + 6);
    }
  }
  if (!player.onBike) {
    g.fillStyle = "#ff6b5e";
    g.font = (big ? "22px" : "15px") + " Georgia";
    g.textAlign = "center";
    g.fillText("🚲", X(bike.x), Y(bike.y) + 5);
  }
  const quest = currentQuest();
  const target = quest && quest.target();
  if (target) {
    g.strokeStyle = "#ffd76a";
    g.lineWidth = 2.6;
    g.beginPath();
    g.arc(X(target[0]), Y(target[1]), (big ? 13 : 8) + Math.sin(t * 4) * 2.4, 0, TAU);
    g.stroke();
  }
  g.fillStyle = "#ffffff";
  g.strokeStyle = "#2e7d8c";
  g.lineWidth = 3;
  g.beginPath();
  g.arc(X(player.x), Y(player.y), big ? 8 : 5.4, 0, TAU);
  g.fill();
  g.stroke();
  if (!big) {
    g.fillStyle = "rgba(255,243,214,0.9)";
    g.font = "bold 13px Georgia";
    g.textAlign = "left";
    g.fillText("M — map", x + 4, y + h - 6);
  }
  g.restore();
}

export function drawBigMap(g, t, viewW, viewH) {
  g.fillStyle = "rgba(12,10,34,0.66)";
  g.fillRect(0, 0, viewW, viewH);
  const h = Math.min(viewH * 0.78, 760);
  const w = (h * WORLD.w) / WORLD.h;
  g.textAlign = "center";
  g.fillStyle = "#ffd76a";
  g.font = "bold 34px Georgia";
  g.fillText("Lantern Vale", viewW / 2, (viewH - h) / 2 - 24);
  drawMinimap(g, t, (viewW - w) / 2, (viewH - h) / 2 + 8, w, h, true);
  g.fillStyle = "rgba(240,235,220,0.85)";
  g.font = "16px Georgia";
  g.fillText(
    "Gold ring = quest target · 🚲 = your bicycle · press M to close",
    viewW / 2, (viewH + h) / 2 + 44,
  );
}

export function drawTitleScreen(g, t, viewW, viewH) {
  const w = Math.min(680, viewW - 48);
  const x = (viewW - w) / 2;
  const y = viewH * 0.16;
  g.fillStyle = "rgba(18,14,44,0.62)";
  roundedRect(g, x, y, w, 372, 24);
  g.fill();
  g.strokeStyle = "rgba(255,196,110,0.65)";
  g.lineWidth = 2;
  g.stroke();
  g.textAlign = "center";
  g.fillStyle = "#ffb84d";
  g.font = "54px Georgia";
  g.fillText("🏮", viewW / 2, y + 74);
  g.fillStyle = "#ffd76a";
  g.font = "bold 64px Georgia";
  g.fillText("LANTERN VALE", viewW / 2, y + 148);
  g.fillStyle = "#f2ecdc";
  g.font = "italic 20px Georgia";
  g.fillText("a tiny open-world village at dusk, in the rain", viewW / 2, y + 186);
  g.font = "17.5px Georgia";
  g.fillStyle = "rgba(240,235,220,0.92)";
  g.fillText("Explore the lake harbour, night market, rice terraces, pine forest,", viewW / 2, y + 226);
  g.fillText("hill temple, waterfall and station. Light lanterns, help neighbours,", viewW / 2, y + 252);
  g.fillText("gather fireflies, and ride the checkpoint loop.", viewW / 2, y + 278);
  g.fillStyle = "#ffd76a";
  g.font = "bold 19px Georgia";
  g.fillText("WASD move · E interact · F bicycle · M map · R rain", viewW / 2, y + 316);
  g.globalAlpha = 0.65 + 0.35 * Math.sin(t * 3.2);
  g.fillStyle = "#ffffff";
  g.font = "bold 22px Georgia";
  g.fillText("Press ENTER or click to begin", viewW / 2, y + 352);
  g.globalAlpha = 1;
}

export function drawHelpScreen(g, viewW, viewH) {
  const w = Math.min(560, viewW - 48);
  const x = (viewW - w) / 2;
  const y = viewH * 0.2;
  g.fillStyle = "rgba(18,14,44,0.88)";
  roundedRect(g, x, y, w, 330, 20);
  g.fill();
  g.strokeStyle = "rgba(255,196,110,0.6)";
  g.lineWidth = 2;
  g.stroke();
  g.textAlign = "left";
  g.fillStyle = "#ffd76a";
  g.font = "bold 28px Georgia";
  g.fillText("How to play", x + 34, y + 52);
  g.fillStyle = "#f2ecdc";
  g.font = "18px Georgia";
  const lines = [
    "WASD / arrow keys — walk",
    "Shift — run",
    "E — talk, light lanterns, hand over items",
    "F — get on / off your bicycle",
    "M — big map of the Vale",
    "R — toggle the rain",
    "H — this help",
    "Follow the gold diamond and minimap ring to your quest.",
  ];
  lines.forEach((line, i) => g.fillText(line, x + 34, y + 96 + i * 30));
}
