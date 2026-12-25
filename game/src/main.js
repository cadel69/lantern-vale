// Lantern Vale — entry point: canvas sizing, input wiring, and the
// requestAnimationFrame loop that updates then renders each frame.
// A tiny open-world village at dusk: explore nine districts on foot or by
// bicycle, light the dark lanterns, help the neighbours, gather fireflies,
// and ride the checkpoint loop. Fully offline, zero network requests.

import { clamp } from "./config.js";
import { setupInput } from "./input.js";
import { updateGame } from "./update.js";
import { renderFrame } from "./render.js";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

let viewW = 1280;
let viewH = 800;

function resizeCanvas() {
  viewW = canvas.width = window.innerWidth;
  viewH = canvas.height = window.innerHeight;
}

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
setupInput(canvas);

let last = performance.now();

function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  updateGame(dt);
  renderFrame(ctx, now / 1000, viewW, viewH);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
