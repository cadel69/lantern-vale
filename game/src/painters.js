// Lantern Vale — entity painters: every building, tree, boat, person and
// the bicycle, drawn procedurally in a 2.5D top-down style. No image files.

import { TAU } from "./config.js";

export function paintShadow(g, x, y, rx, ry) {
  g.fillStyle = "rgba(20,16,40,0.30)";
  g.beginPath();
  g.ellipse(x + 8, y + 6, rx, ry, 0, 0, TAU);
  g.fill();
}

export function drawHouse(g, h, t) {
  const { x, y, w } = h, hh = h.h;
  paintShadow(g, x, y + hh * 0.42, w * 0.58, hh * 0.3);
  g.fillStyle = h.wall;
  g.fillRect(x - w / 2, y - hh * 0.18, w, hh * 0.62); // walls
  g.fillStyle = "rgba(0,0,0,0.12)";
  g.fillRect(x - w / 2, y + hh * 0.3, w, hh * 0.14);
  // Roof: two slabs and a ridge — the silhouette that reads from above.
  g.fillStyle = h.roof;
  g.beginPath();
  g.moveTo(x - w / 2 - 14, y - hh * 0.14);
  g.lineTo(x - w * 0.3, y - hh * 0.78);
  g.lineTo(x + w * 0.3, y - hh * 0.78);
  g.lineTo(x + w / 2 + 14, y - hh * 0.14);
  g.closePath();
  g.fill();
  g.fillStyle = "rgba(255,255,255,0.14)";
  g.beginPath();
  g.moveTo(x - w * 0.3, y - hh * 0.78);
  g.lineTo(x + w * 0.3, y - hh * 0.78);
  g.lineTo(x + w / 2 + 14, y - hh * 0.14);
  g.lineTo(x, y - hh * 0.14);
  g.closePath();
  g.fill();
  g.strokeStyle = "rgba(0,0,0,0.25)";
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(x - w * 0.3, y - hh * 0.78);
  g.lineTo(x + w * 0.3, y - hh * 0.78);
  g.stroke();
  // Glowing windows and the door.
  const flicker = 0.85 + 0.15 * Math.sin(t * 3 + h.seed * 7);
  g.fillStyle = `rgba(255,${190 * flicker | 0},90,0.95)`;
  g.fillRect(x - w * 0.36, y + hh * 0.02, 17, 21);
  g.fillRect(x + w * 0.36 - 17, y + hh * 0.02, 17, 21);
  g.fillStyle = "#5a4030";
  g.fillRect(x - 11, y + hh * 0.08, 22, hh * 0.36);
  // Flower boxes under the windows, warm against the dusk.
  for (const dx of [-w * 0.36, w * 0.36 - 17]) {
    g.fillStyle = "#6e4a35";
    g.fillRect(x + dx - 2, y + hh * 0.02 + 21, 21, 6);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = ["#e88ca0", "#ffd76a", "#c94f4f", "#f2c4d2"][i];
      g.beginPath(); g.arc(x + dx + 3 + i * 5, y + hh * 0.02 + 20, 3, 0, TAU); g.fill();
    }
  }
  if (h.chim) {
    g.fillStyle = "#7d7466";
    g.fillRect(x + w * 0.22, y - hh * 0.86, 16, 26);
    for (let i = 0; i < 3; i++) {
      const p = (t * 0.25 + h.seed + i / 3) % 1;
      g.fillStyle = `rgba(235,235,245,${0.28 * (1 - p)})`;
      g.beginPath();
      g.arc(x + w * 0.22 + 8 + p * 22, y - hh * 0.9 - p * 46, 7 + p * 13, 0, TAU);
      g.fill();
    }
  }
}

const STALL_GOODS = ["#e08a3c", "#c94f4f", "#d4b13c", "#4f9d69", "#e8d9bd"];

export function drawStall(g, s) {
  paintShadow(g, s.x, s.y + 26, 52, 18);
  g.fillStyle = "#8a6844";
  g.fillRect(s.x - 42, s.y - 6, 84, 34); // counter
  g.fillStyle = "#a98a5f";
  g.fillRect(s.x - 42, s.y - 6, 84, 9);
  for (let i = 0; i < 5; i++) {
    g.fillStyle = STALL_GOODS[i % 5];
    g.beginPath();
    g.arc(s.x - 30 + i * 15, s.y + 10, 7, 0, TAU);
    g.fill();
  }
  // Striped awning.
  for (let i = 0; i < 6; i++) {
    g.fillStyle = i % 2 ? s.c : "#f2e6cf";
    g.beginPath();
    g.moveTo(s.x - 52 + i * 17.4, s.y - 12);
    g.lineTo(s.x - 38 + i * 17.4, s.y - 46);
    g.lineTo(s.x - 21 + i * 17.4, s.y - 46);
    g.lineTo(s.x - 35 + i * 17.4, s.y - 12);
    g.closePath();
    g.fill();
  }
  g.fillStyle = "#5a4632";
  g.fillRect(s.x - 50, s.y - 14, 5, 44);
  g.fillRect(s.x + 45, s.y - 14, 5, 44);
  // Hanging paper lanterns and a painted sign board on every stall.
  for (const dx of [-38, 0, 38]) {
    g.strokeStyle = "rgba(40,30,40,0.8)";
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(s.x + dx, s.y - 12); g.lineTo(s.x + dx, s.y - 2); g.stroke();
    g.fillStyle = dx === 0 ? "#ffd76a" : "#ffb84d";
    g.beginPath(); g.ellipse(s.x + dx, s.y + 5, 6.5, 8, 0, 0, TAU); g.fill();
  }
  g.fillStyle = "#f2e6cf";
  g.fillRect(s.x - 17, s.y + 20, 34, 11);
  g.fillStyle = s.c;
  g.fillRect(s.x - 13, s.y + 24, 26, 3);
}

export function drawTree(g, tr, t) {
  const sway = Math.sin(t * 1.1 + tr.seed) * 2.2;
  paintShadow(g, tr.x, tr.y + tr.r * 0.55, tr.r * 0.95, tr.r * 0.36);
  g.fillStyle = "#5a4030";
  g.fillRect(tr.x - 4, tr.y, 8, tr.r * 0.55);
  if (tr.pine) {
    const greens = ["#274a38", "#2f5a42", "#38684c"];
    for (let i = 0; i < 3; i++) {
      const w = tr.r * (1.15 - i * 0.27);
      const y = tr.y + tr.r * 0.35 - i * tr.r * 0.52;
      g.fillStyle = greens[i];
      g.beginPath();
      g.moveTo(tr.x - w + sway * i * 0.4, y);
      g.lineTo(tr.x + sway * (i + 1) * 0.4, y - tr.r * 0.95);
      g.lineTo(tr.x + w + sway * i * 0.4, y);
      g.closePath();
      g.fill();
    }
  } else {
    const cols = tr.blossom
      ? ["#d98ca6", "#e8a7bc", "#f2c4d2"]
      : ["#3c6b45", "#4a7d50", "#5c8f57"];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + tr.seed;
      g.fillStyle = cols[i % 3];
      g.beginPath();
      g.arc(tr.x + Math.cos(a) * tr.r * 0.45 + sway,
            tr.y - tr.r * 0.35 + Math.sin(a) * tr.r * 0.3, tr.r * 0.55, 0, TAU);
      g.fill();
    }
    g.fillStyle = cols[2];
    g.beginPath();
    g.arc(tr.x + sway, tr.y - tr.r * 0.55, tr.r * 0.6, 0, TAU);
    g.fill();
    g.fillStyle = "rgba(255,190,120,0.20)";
    g.beginPath();
    g.arc(tr.x - tr.r * 0.25 + sway, tr.y - tr.r * 0.8, tr.r * 0.34, 0, TAU);
    g.fill();
  }
}

export function drawLanternPost(g, l, t) {
  paintShadow(g, l.x, l.y + 4, 16, 6);
  g.strokeStyle = "#3a3040";
  g.lineWidth = 5;
  g.beginPath(); g.moveTo(l.x, l.y + 6); g.lineTo(l.x, l.y - 52); g.stroke();
  g.beginPath(); g.moveTo(l.x, l.y - 52); g.lineTo(l.x + 14, l.y - 52); g.stroke();
  const sway = Math.sin(t * 1.6 + l.seed) * 2;
  g.fillStyle = l.lit ? "#ffb84d" : "#4a4450";
  g.beginPath();
  g.ellipse(l.x + 14 + sway, l.y - 38, 10, 13, 0, 0, TAU);
  g.fill();
  g.strokeStyle = "rgba(90,50,20,0.8)";
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(l.x + 14 + sway, l.y - 38, 10, 13, 0, 0, TAU);
  g.stroke();
  g.beginPath();
  g.moveTo(l.x + 14 + sway, l.y - 51);
  g.lineTo(l.x + 14 + sway, l.y - 25);
  g.stroke();
  if (!l.lit) {
    g.fillStyle = "#ffd76a";
    g.font = "bold 26px Georgia";
    g.textAlign = "center";
    g.fillText("!", l.x + 14, l.y - 62 + Math.sin(t * 3) * 3);
  }
}

export function drawLighthouse(g) {
  const x = 1040, y = 1990;
  paintShadow(g, x, y + 40, 58, 20);
  for (let i = 0; i < 5; i++) {
    g.fillStyle = i % 2 ? "#e8e2d4" : "#c94f4f";
    const w = 54 - i * 6;
    g.fillRect(x - w / 2, y + 34 - (i + 1) * 34, w, 34);
  }
  g.fillStyle = "#3a3040";
  g.fillRect(x - 24, y - 150, 48, 18);
  g.fillStyle = "#ffd76a";
  g.fillRect(x - 15, y - 146, 30, 26);
  g.fillStyle = "#3a3040";
  g.beginPath();
  g.moveTo(x - 28, y - 150);
  g.lineTo(x, y - 182);
  g.lineTo(x + 28, y - 150);
  g.closePath();
  g.fill();
}

export function drawTemple(g, t = 0) {
  const x = 2700, y = 450;
  paintShadow(g, x, y + 78, 130, 34);
  // Stone steps, a vermilion gate and two stone lanterns on the approach.
  g.fillStyle = "#9a8f7c";
  for (let i = 0; i < 4; i++) g.fillRect(x - 52 + i * 6, y + 78 + i * 13, 104 - i * 12, 11);
  for (const dx of [-118, 118]) {
    g.fillStyle = "#7d7466";
    g.fillRect(x + dx - 7, y + 52, 14, 44);
    g.fillStyle = "#ffb84d";
    g.fillRect(x + dx - 9, y + 34, 18, 20);
    g.fillStyle = "#5b5348";
    g.beginPath();
    g.moveTo(x + dx - 16, y + 34); g.lineTo(x + dx, y + 18); g.lineTo(x + dx + 16, y + 34);
    g.closePath(); g.fill();
  }
  g.fillStyle = "#b03a30";
  g.fillRect(x - 92, y + 118, 13, 96);
  g.fillRect(x + 79, y + 118, 13, 96);
  g.fillRect(x - 112, y + 104, 224, 15);
  g.fillRect(x - 96, y + 140, 192, 11);
  // Prayer banners swaying from the gate beam.
  for (let i = 0; i < 5; i++) {
    const bx = x - 72 + i * 36;
    const sway = Math.sin(t * 2 + i * 1.3) * 4;
    g.fillStyle = ["#ffd76a", "#e88ca0", "#9ad1ff", "#b8e6a0", "#ffb84d"][i];
    g.beginPath();
    g.moveTo(bx, y + 151);
    g.lineTo(bx + 16, y + 151);
    g.lineTo(bx + 8 + sway, y + 182);
    g.closePath(); g.fill();
  }
  g.fillStyle = "#d9c9a8";
  g.fillRect(x - 88, y - 8, 176, 86);
  g.fillStyle = "#e2d2b0";
  g.fillRect(x - 64, y - 56, 128, 50);
  g.fillRect(x - 42, y - 100, 84, 46);
  g.fillStyle = "rgba(255,196,90,0.9)";
  g.fillRect(x - 30, y - 44, 18, 24);
  g.fillRect(x + 12, y - 44, 18, 24);
  g.fillRect(x - 10, y - 90, 20, 24);
  g.fillStyle = "#8a4b3a";
  g.fillRect(x - 20, y + 26, 40, 52);
  g.fillStyle = "rgba(255,196,90,0.95)";
  g.fillRect(x - 66, y + 18, 24, 30);
  g.fillRect(x + 42, y + 18, 24, 30);
  const roof = (cy, w, c) => {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(x - w / 2, cy);
    g.quadraticCurveTo(x, cy - 34, x + w / 2, cy);
    g.lineTo(x + w / 2 - 26, cy + 16);
    g.lineTo(x - w / 2 + 26, cy + 16);
    g.closePath();
    g.fill();
  };
  roof(y - 4, 240, "#54607e");
  roof(y - 52, 182, "#46536f");
  roof(y - 96, 124, "#38455e");
  g.strokeStyle = "#d4b13c";
  g.lineWidth = 4;
  g.beginPath(); g.moveTo(x, y - 128); g.lineTo(x, y - 152); g.stroke();
  g.fillStyle = "#d4b13c";
  g.beginPath(); g.arc(x, y - 158, 7, 0, TAU); g.fill();
}

export function drawStation(g) {
  const x = 2740, y = 1225;
  paintShadow(g, x, y + 62, 150, 30);
  g.fillStyle = "#e0d0ae";
  g.fillRect(x - 120, y - 20, 240, 84);
  g.fillStyle = "#6e4a63";
  g.beginPath();
  g.moveTo(x - 138, y - 18);
  g.lineTo(x - 84, y - 78);
  g.lineTo(x + 84, y - 78);
  g.lineTo(x + 138, y - 18);
  g.closePath();
  g.fill();
  g.fillStyle = "#f2e6cf";
  g.fillRect(x - 74, y - 52, 148, 30);
  g.fillStyle = "#3a3040";
  g.font = "bold 21px Georgia";
  g.textAlign = "center";
  g.fillText("LANTERN VALE", x, y - 30);
  g.fillStyle = "rgba(255,196,90,0.95)";
  for (const dx of [-88, -44, 44, 88]) g.fillRect(x + dx - 12, y + 6, 24, 32);
  g.fillStyle = "#5a4030";
  g.fillRect(x - 15, y + 2, 30, 62);
}

export function drawBoat(g, b, t) {
  const bob = Math.sin(t * 1.3 + b.seed) * 3;
  g.fillStyle = "rgba(255,255,255,0.25)";
  g.beginPath();
  g.ellipse(b.x, b.y + 16 + bob, 52, 12, 0, 0, TAU);
  g.fill();
  g.fillStyle = b.c;
  g.beginPath();
  g.moveTo(b.x - 48, b.y + bob);
  g.lineTo(b.x + 48, b.y + bob);
  g.lineTo(b.x + 30, b.y + 20 + bob);
  g.lineTo(b.x - 30, b.y + 20 + bob);
  g.closePath();
  g.fill();
  g.strokeStyle = "#5a4632";
  g.lineWidth = 4;
  g.beginPath(); g.moveTo(b.x, b.y + bob); g.lineTo(b.x, b.y - 52 + bob); g.stroke();
  g.fillStyle = "#f2e6cf";
  g.beginPath();
  g.moveTo(b.x + 3, b.y - 50 + bob);
  g.lineTo(b.x + 3, b.y - 6 + bob);
  g.lineTo(b.x + 34, b.y - 6 + bob);
  g.closePath();
  g.fill();
}

export function drawPerson(g, x, y, c, dir, phase, moving, isPlayer, umbrella = false) {
  const bob = moving ? Math.abs(Math.sin(phase)) * 3.4 : Math.sin(phase * 0.4) * 0.8;
  paintShadow(g, x, y + 16, 17, 7);
  // Swinging arms under the cloak line, opposite the step.
  const swing = moving ? Math.sin(phase) * 6 : 0;
  g.strokeStyle = c;
  g.lineWidth = 6;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(x - 10, y - 8 - bob);
  g.lineTo(x - 15, y + 4 - bob + swing);
  g.moveTo(x + 10, y - 8 - bob);
  g.lineTo(x + 15, y + 4 - bob - swing);
  g.stroke();
  g.fillStyle = c; // cloak / coat
  g.beginPath();
  g.moveTo(x - 13, y + 16 - bob * 0.3);
  g.quadraticCurveTo(x - 15, y - 16 - bob, x, y - 18 - bob);
  g.quadraticCurveTo(x + 15, y - 16 - bob, x + 13, y + 16 - bob * 0.3);
  g.closePath();
  g.fill();
  g.fillStyle = "#f0c8a0"; // head
  g.beginPath(); g.arc(x, y - 26 - bob, 10.5, 0, TAU); g.fill();
  g.fillStyle = isPlayer ? "#c94f4f" : "#3a3040"; // hat / hair
  g.beginPath(); g.arc(x, y - 30 - bob, 10.5, Math.PI, TAU); g.fill();
  g.fillRect(x - 13, y - 31 - bob, 26, 4);
  if (isPlayer) {
    // Red scarf trailing against the movement.
    g.strokeStyle = "#e0574f";
    g.lineWidth = 5;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(x, y - 18 - bob);
    g.quadraticCurveTo(
      x - dir * 16, y - 12 - bob + Math.sin(phase * 1.4) * 3,
      x - dir * 26, y - 4 - bob,
    );
    g.stroke();
  }
  g.fillStyle = "#2c2434"; // eyes
  g.fillRect(x + dir * 3 - 4, y - 27 - bob, 3, 3);
  g.fillRect(x + dir * 3 + 3, y - 27 - bob, 3, 3);
  if (umbrella) {
    // A rain umbrella in the coat's colour, tilted against the drizzle:
    // the detail that makes a wet market crowd read at a glance.
    const ux = x + dir * 4, uy = y - 44 - bob;
    g.strokeStyle = "#3a3040";
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(x + dir * 8, y - 6 - bob); g.lineTo(ux, uy + 4); g.stroke();
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(ux - 30, uy + 8);
    g.quadraticCurveTo(ux, uy - 22, ux + 30, uy + 8);
    g.quadraticCurveTo(ux + 15, uy + 1, ux, uy + 8);
    g.quadraticCurveTo(ux - 15, uy + 1, ux - 30, uy + 8);
    g.closePath();
    g.fill();
    g.fillStyle = "rgba(255,255,255,0.22)";
    g.beginPath();
    g.moveTo(ux - 30, uy + 8);
    g.quadraticCurveTo(ux, uy - 22, ux + 6, uy - 12);
    g.quadraticCurveTo(ux - 12, uy - 2, ux - 30, uy + 8);
    g.closePath();
    g.fill();
  }
}

export function drawBicycle(g, x, y, dir, t, moving) {
  const wobble = moving ? Math.sin(t * 14) * 1.2 : 0;
  for (const dx of [-24, 24]) {
    g.strokeStyle = "#2c2434";
    g.lineWidth = 4;
    g.beginPath(); g.arc(x + dx * dir, y + 14, 13, 0, TAU); g.stroke();
    g.strokeStyle = "rgba(200,200,215,0.8)";
    g.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const a = t * (moving ? 7 : 0) + (i * TAU) / 3;
      g.beginPath();
      g.moveTo(x + dx * dir, y + 14);
      g.lineTo(x + dx * dir + Math.cos(a) * 12, y + 14 + Math.sin(a) * 12);
      g.stroke();
    }
  }
  g.strokeStyle = "#c94f4f"; // frame
  g.lineWidth = 5;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(x - 24 * dir, y + 14);
  g.lineTo(x - 2 * dir, y - 8 + wobble);
  g.lineTo(x + 24 * dir, y + 14);
  g.moveTo(x - 2 * dir, y - 8 + wobble);
  g.lineTo(x + 14 * dir, y - 14 + wobble);
  g.lineTo(x + 24 * dir, y + 14);
  g.stroke();
  g.strokeStyle = "#3a3040"; // handlebar
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(x + 14 * dir, y - 14 + wobble);
  g.lineTo(x + 20 * dir, y - 24 + wobble);
  g.stroke();
  g.fillStyle = "#5a4030"; // saddle
  g.fillRect(x - 10 * dir - 7, y - 14 + wobble, 14, 5);
}

export function roundedRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export function drawShrineStone(g, shrine, t) {
  const { x, y } = shrine;
  paintShadow(g, x, y + 12, 24, 8);
  // Weathered standing stone with a carved lantern glyph.
  g.fillStyle = shrine.got ? "#7d7466" : "#8d8272";
  g.beginPath();
  g.moveTo(x - 15, y + 12);
  g.quadraticCurveTo(x - 17, y - 26, x - 6, y - 38);
  g.quadraticCurveTo(x + 8, y - 44, x + 14, y - 30);
  g.quadraticCurveTo(x + 17, y - 6, x + 15, y + 12);
  g.closePath();
  g.fill();
  g.fillStyle = "rgba(255,255,255,0.14)";
  g.beginPath();
  g.moveTo(x - 15, y + 12);
  g.quadraticCurveTo(x - 17, y - 26, x - 6, y - 38);
  g.quadraticCurveTo(x - 2, y - 10, x - 4, y + 12);
  g.closePath();
  g.fill();
  const pulse = shrine.got ? 0.25 : 0.65 + 0.35 * Math.sin(t * 2.6 + x);
  g.fillStyle = `rgba(255,205,110,${pulse})`;
  g.beginPath();
  g.ellipse(x + 1, y - 18, 6.5, 9, 0, 0, TAU);
  g.fill();
  g.strokeStyle = "rgba(90,50,20,0.7)";
  g.lineWidth = 1.6;
  g.beginPath();
  g.ellipse(x + 1, y - 18, 6.5, 9, 0, 0, TAU);
  g.stroke();
  // Offering lanterns at the base.
  for (const dx of [-22, 22]) {
    g.fillStyle = "#ffb84d";
    g.beginPath();
    g.ellipse(x + dx, y + 6, 5, 6.5, 0, 0, TAU);
    g.fill();
  }
}

export function drawTrain(g, trainX, t = 0) {
  const y = 1408;
  const carCols = ["#54607e", "#6e4a63", "#4f6b5e"];
  for (let i = 0; i < 3; i++) {
    const x = trainX - i * 196;
    g.fillStyle = carCols[i];
    roundedRect(g, x, y - 58, 182, 62, 12);
    g.fill();
    g.fillStyle = "#3a3040";
    roundedRect(g, x + 8, y - 70, 166, 20, 8);
    g.fill();
    g.fillStyle = "rgba(255,214,140,0.95)";
    for (let k = 0; k < 4; k++) g.fillRect(x + 18 + k * 42, y - 42, 28, 26);
    g.fillStyle = "#241f30";
    for (const dx of [30, 150]) {
      g.beginPath(); g.arc(x + dx, y + 8, 13, 0, TAU); g.fill();
    }
  }
  // Steam puffs drifting back over the cars.
  for (let i = 0; i < 9; i++) {
    const p = ((t * 0.55 + i / 9) % 1);
    g.fillStyle = `rgba(240,242,248,${0.5 * (1 - p)})`;
    g.beginPath();
    g.arc(trainX + 150 - p * 190, y - 82 - p * 44, 8 + p * 20, 0, TAU);
    g.fill();
  }
  g.fillStyle = "#ffd76a"; // headlamp
  g.beginPath(); g.arc(trainX + 188, y - 30, 9, 0, TAU); g.fill();
}
