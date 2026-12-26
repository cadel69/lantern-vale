// Lantern Vale 3D v4 — HUD overlay (DOM, no external assets/fonts).
//
//   import { createHud } from "./hud.js";
//   const hud = createHud();
//   hud.setQuest(text, sub, pips)   pips: number done (of 5),
//                                   [done, total], {done, total},
//                                   or boolean[] — all accepted.
//   hud.setDistrict(name)           district line in the top-left panel
//   hud.showBanner(name)            centre pill, auto-fades (also sets panel)
//   hud.dialog(name, text | null)   bottom dialog box; null text hides it
//   hud.setClock(text)              clock / weather line, shown verbatim
//   hud.drawMinimap(state)          state = {
//                                     player: {x, z, angle},
//                                     bike:   {x, z},
//                                     target: {x, z} | null,
//                                     districts: [{name, x, z}],
//                                     lake: {x, z, rx, rz} }
//                                   world x -170..170, z -125..125;
//                                   angle = atan2(dz, dx) in world xz
//                                   (0 = east, +PI/2 = south).
//   hud.showTitle(bool)             title screen overlay
//   hud.showHelp(bool)              controls overlay
//   hud.toast(text)                 transient message, auto-fades
//
// Everything is pointer-events: none; the game keeps all input.

const STYLE_ID = "lv-hud-style";

const CSS = `
#lv-hud, #lv-hud * { box-sizing: border-box; margin: 0; padding: 0; }
#lv-hud {
  position: fixed; inset: 0; z-index: 50; overflow: hidden;
  pointer-events: none; user-select: none; -webkit-user-select: none;
  font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia,
    "Times New Roman", serif;
  color: #f3e9d2;
}
#lv-hud .lv-panel {
  background: linear-gradient(160deg, rgba(16,24,54,.82), rgba(8,12,32,.78));
  border: 1px solid rgba(232,196,118,.45);
  border-radius: 14px;
  box-shadow: 0 10px 34px rgba(0,0,0,.5), inset 0 1px 0 rgba(255,226,160,.14);
  backdrop-filter: blur(9px); -webkit-backdrop-filter: blur(9px);
}

/* ---- top-left quest panel ---- */
#lv-hud .lv-quest {
  position: absolute; top: 16px; left: 16px; max-width: min(340px, 62vw);
  padding: 13px 17px 14px;
}
#lv-hud .lv-game-title {
  font-size: 21px; font-weight: 700; letter-spacing: .14em;
  text-transform: uppercase; color: #f0d08a; line-height: 1.1;
  text-shadow: 0 0 18px rgba(240,190,90,.45);
}
#lv-hud .lv-game-title .lv-lantern { color: #ffb45e; }
#lv-hud .lv-meta {
  margin-top: 5px; font-size: 13.5px; font-style: italic; color: #c9d2ee;
  display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: baseline;
}
#lv-hud .lv-district { color: #ffe3a3; font-style: normal; letter-spacing: .04em; }
#lv-hud .lv-clock { opacity: .85; }
#lv-hud .lv-rule {
  height: 1px; margin: 10px 0 9px;
  background: linear-gradient(90deg, rgba(232,196,118,.65), rgba(232,196,118,0));
}
#lv-hud .lv-quest-label {
  font-size: 10.5px; letter-spacing: .3em; text-transform: uppercase;
  color: #e8c476; opacity: .9;
}
#lv-hud .lv-quest-text {
  margin-top: 3px; font-size: 16.5px; line-height: 1.35; color: #fdf6e0;
}
#lv-hud .lv-quest-sub {
  margin-top: 2px; font-size: 13px; font-style: italic; line-height: 1.35;
  color: #b9c4e4;
}
#lv-hud .lv-pips { margin-top: 9px; display: flex; gap: 7px; align-items: center; }
#lv-hud .lv-pip {
  width: 11px; height: 11px; border-radius: 50%;
  border: 1px solid rgba(232,196,118,.75);
  background: rgba(20,28,60,.6);
  transition: background .45s ease, box-shadow .45s ease;
}
#lv-hud .lv-pip.lv-lit {
  background: radial-gradient(circle at 50% 42%, #fff3cf, #ffb45e 62%, #e07f2e);
  box-shadow: 0 0 10px 2px rgba(255,180,94,.75);
  border-color: #ffd98f;
}
#lv-hud .lv-pips-label { margin-left: 3px; font-size: 11.5px; color: #c9d2ee; }

/* ---- minimap ---- */
#lv-hud .lv-map-wrap {
  position: absolute; top: 16px; right: 16px; padding: 8px 8px 6px;
  text-align: center;
}
#lv-hud .lv-map-wrap canvas {
  display: block; width: min(180px, 38vw); height: auto; border-radius: 9px;
}
#lv-hud .lv-map-label {
  margin-top: 4px; font-size: 9.5px; letter-spacing: .32em;
  text-transform: uppercase; color: #e8c476; opacity: .85;
}

/* ---- district banner ---- */
#lv-hud .lv-banner {
  position: absolute; top: 15%; left: 50%;
  transform: translate(-50%, -8px); opacity: 0;
  padding: 10px 34px 11px; border-radius: 999px; text-align: center;
  font-size: clamp(19px, 3.4vw, 29px); letter-spacing: .22em;
  text-transform: uppercase; color: #ffe9b8; white-space: nowrap;
  text-shadow: 0 0 22px rgba(255,190,90,.55);
  transition: opacity .55s ease, transform .55s ease;
}
#lv-hud .lv-banner.lv-show { opacity: 1; transform: translate(-50%, 0); }
#lv-hud .lv-banner::before, #lv-hud .lv-banner::after {
  content: ""; display: inline-block; vertical-align: middle;
  width: 26px; height: 1px; margin: 0 14px;
  background: linear-gradient(90deg, transparent, rgba(232,196,118,.8));
}
#lv-hud .lv-banner::after {
  background: linear-gradient(90deg, rgba(232,196,118,.8), transparent);
}

/* ---- dialog ---- */
#lv-hud .lv-dialog {
  position: absolute; left: 50%; bottom: 34px;
  transform: translate(-50%, 14px); opacity: 0;
  width: min(640px, calc(100vw - 40px)); padding: 15px 22px 17px;
  transition: opacity .3s ease, transform .3s ease;
}
#lv-hud .lv-dialog.lv-show { opacity: 1; transform: translate(-50%, 0); }
#lv-hud .lv-dialog-name {
  font-size: 13px; font-weight: 700; letter-spacing: .24em;
  text-transform: uppercase; color: #f0d08a;
}
#lv-hud .lv-dialog-text {
  margin-top: 5px; font-size: 17.5px; line-height: 1.5; color: #fdf6e0;
}
#lv-hud .lv-dialog-hint {
  margin-top: 8px; text-align: right; font-size: 11.5px;
  letter-spacing: .18em; text-transform: uppercase; color: #93a3cf;
}

/* ---- toast ---- */
#lv-hud .lv-toast {
  position: absolute; left: 50%; bottom: 118px;
  transform: translate(-50%, 8px); opacity: 0;
  max-width: min(560px, calc(100vw - 40px)); padding: 9px 22px;
  border-radius: 999px; text-align: center;
  font-size: 15px; font-style: italic; color: #ffe9b8; white-space: nowrap;
  overflow: hidden; text-overflow: ellipsis;
  transition: opacity .35s ease, transform .35s ease;
}
#lv-hud .lv-toast.lv-show { opacity: 1; transform: translate(-50%, 0); }

/* ---- title screen ---- */
#lv-hud .lv-title-screen {
  position: absolute; inset: 0; display: flex; flex-direction: column;
  align-items: center; justify-content: center; text-align: center;
  padding: 24px; opacity: 0; visibility: hidden;
  background:
    radial-gradient(ellipse 70% 46% at 50% 78%, rgba(255,164,70,.20), transparent 70%),
    linear-gradient(180deg, rgba(5,8,26,.62), rgba(5,8,26,.38) 46%, rgba(5,8,26,.72));
  transition: opacity .7s ease, visibility .7s;
}
#lv-hud .lv-title-screen.lv-show { opacity: 1; visibility: visible; }
#lv-hud .lv-title-kicker {
  font-size: 12px; letter-spacing: .5em; text-transform: uppercase;
  color: #c9d2ee; text-indent: .5em;
}
#lv-hud .lv-title-name {
  margin-top: 12px; font-size: clamp(46px, 10vw, 96px); font-weight: 700;
  letter-spacing: .1em; line-height: 1.04; text-transform: uppercase;
  color: #ffe9b8;
  text-shadow: 0 0 34px rgba(255,180,80,.55), 0 4px 26px rgba(0,0,0,.65);
}
#lv-hud .lv-title-rule {
  width: min(420px, 70vw); height: 1px; margin: 22px 0 18px;
  background: linear-gradient(90deg, transparent, rgba(232,196,118,.9), transparent);
}
#lv-hud .lv-title-tagline {
  font-size: clamp(16px, 2.6vw, 21px); font-style: italic; color: #e6ebfb;
  text-shadow: 0 2px 14px rgba(0,0,0,.8);
}
#lv-hud .lv-title-press {
  margin-top: 46px; font-size: 15px; letter-spacing: .34em; text-indent: .34em;
  text-transform: uppercase; color: #ffd98f;
  animation: lv-pulse 2.1s ease-in-out infinite;
}
#lv-hud .lv-title-controls {
  margin-top: 16px; font-size: 13px; color: #aebadd;
  text-shadow: 0 1px 10px rgba(0,0,0,.85);
}
@keyframes lv-pulse { 0%, 100% { opacity: .38; } 50% { opacity: 1; } }

/* ---- help overlay ---- */
#lv-hud .lv-help {
  position: absolute; left: 50%; top: 50%;
  transform: translate(-50%, -46%); opacity: 0; visibility: hidden;
  width: min(420px, calc(100vw - 40px)); padding: 22px 28px 20px;
  transition: opacity .3s ease, transform .3s ease, visibility .3s;
}
#lv-hud .lv-help.lv-show {
  opacity: 1; visibility: visible; transform: translate(-50%, -50%);
}
#lv-hud .lv-help h2 {
  font-size: 17px; letter-spacing: .28em; text-transform: uppercase;
  color: #f0d08a; text-align: center; font-weight: 700;
}
#lv-hud .lv-help table { width: 100%; margin-top: 14px; border-collapse: collapse; }
#lv-hud .lv-help td { padding: 5.5px 0; font-size: 15px; color: #e6ebfb; }
#lv-hud .lv-help td:first-child { width: 128px; }
#lv-hud .lv-key {
  display: inline-block; min-width: 26px; text-align: center;
  padding: 2px 8px; margin-right: 4px; border-radius: 6px;
  border: 1px solid rgba(232,196,118,.55);
  border-bottom-width: 2px;
  background: rgba(24,34,72,.85); color: #ffe9b8;
  font-family: Georgia, "Times New Roman", serif; font-size: 13px;
  letter-spacing: .06em;
}
#lv-hud .lv-help-foot {
  margin-top: 14px; text-align: center; font-size: 12px;
  letter-spacing: .2em; text-transform: uppercase; color: #93a3cf;
}

@media (max-width: 640px) {
  #lv-hud .lv-quest { top: 10px; left: 10px; padding: 10px 13px 11px; }
  #lv-hud .lv-game-title { font-size: 16px; }
  #lv-hud .lv-quest-text { font-size: 14.5px; }
  #lv-hud .lv-map-wrap { top: 10px; right: 10px; }
  #lv-hud .lv-dialog { bottom: 18px; }
  #lv-hud .lv-dialog-text { font-size: 15.5px; }
  #lv-hud .lv-toast { bottom: 96px; font-size: 13.5px; }
}
`;

function el(tag, className, parent, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  if (parent) parent.appendChild(node);
  return node;
}

// Normalise the many shapes `pips` may arrive in -> {done, total} | null.
function readPips(pips) {
  if (pips == null) return null;
  if (typeof pips === "number" && isFinite(pips)) {
    return { done: Math.max(0, Math.round(pips)), total: 5 };
  }
  if (Array.isArray(pips)) {
    if (pips.length && typeof pips[0] === "boolean") {
      return { done: pips.filter(Boolean).length, total: pips.length };
    }
    if (pips.length >= 2) {
      return { done: Math.max(0, pips[0] | 0), total: Math.max(0, pips[1] | 0) };
    }
    if (pips.length === 1) return { done: Math.max(0, pips[0] | 0), total: 5 };
    return null;
  }
  if (typeof pips === "object") {
    const total = pips.total != null ? pips.total : 5;
    const done = pips.done != null ? pips.done : (pips.lit != null ? pips.lit : 0);
    return { done: Math.max(0, done | 0), total: Math.max(0, total | 0) };
  }
  return null;
}

export function createHud() {
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  const root = el("div", null, document.body);
  root.id = "lv-hud";

  // --- top-left panel: title / district / clock / quest ---
  const panel = el("div", "lv-panel lv-quest", root);
  const title = el("div", "lv-game-title", panel);
  el("span", "lv-lantern", title, "✦ ");
  title.appendChild(document.createTextNode("Lantern Vale"));
  const meta = el("div", "lv-meta", panel);
  const districtEl = el("span", "lv-district", meta, "Lantern Vale");
  const clockEl = el("span", "lv-clock", meta, "");
  el("div", "lv-rule", panel);
  const questWrap = el("div", null, panel);
  el("div", "lv-quest-label", questWrap, "Quest");
  const questText = el("div", "lv-quest-text", questWrap, "");
  const questSub = el("div", "lv-quest-sub", questWrap, "");
  const pipsEl = el("div", "lv-pips", questWrap);
  questWrap.style.display = "none";

  // --- minimap ---
  const mapWrap = el("div", "lv-panel lv-map-wrap", root);
  const canvas = el("canvas", null, mapWrap);
  canvas.width = 180;
  canvas.height = 140;
  el("div", "lv-map-label", mapWrap, "Lantern Vale");
  const ctx = canvas.getContext("2d");

  // --- centre banner, dialog, toast ---
  const bannerEl = el("div", "lv-panel lv-banner", root, "");
  const dialogEl = el("div", "lv-panel lv-dialog", root);
  const dialogName = el("div", "lv-dialog-name", dialogEl, "");
  const dialogText = el("div", "lv-dialog-text", dialogEl, "");
  el("div", "lv-dialog-hint", dialogEl, "E — continue");
  const toastEl = el("div", "lv-panel lv-toast", root, "");

  // --- title screen ---
  const titleScreen = el("div", "lv-title-screen", root);
  el("div", "lv-title-kicker", titleScreen, "A dusk-lit mountain village");
  el("div", "lv-title-name", titleScreen, "Lantern Vale");
  el("div", "lv-title-rule", titleScreen);
  el("div", "lv-title-tagline", titleScreen,
    "Light the five lanterns, and bring the festival home.");
  el("div", "lv-title-press", titleScreen, "Press Enter");
  el("div", "lv-title-controls", titleScreen,
    "WASD move · Shift run · E talk · F ride · drag mouse for camera · H help");

  // --- help overlay ---
  const helpEl = el("div", "lv-panel lv-help", root);
  el("h2", null, helpEl, "How to wander");
  const table = el("table", null, helpEl);
  const rows = [
    [["W", "A", "S", "D"], "Move"],
    [["Shift"], "Run"],
    [["E"], "Talk · interact"],
    [["F"], "Ride / leave the bicycle"],
    [["M"], "Minimap"],
    [["R"], "Rain"],
    [["H"], "This help"],
    [["Mouse drag"], "Move the camera"],
  ];
  for (const [keys, label] of rows) {
    const tr = el("tr", null, table);
    const tdKeys = el("td", null, tr);
    for (const k of keys) el("span", "lv-key", tdKeys, k);
    el("td", null, tr, label);
  }
  el("div", "lv-help-foot", helpEl, "H — close");

  // --- transient timers ---
  let bannerTimer = 0;
  let toastTimer = 0;

  function setQuest(text, sub, pips) {
    if (text == null && sub == null && pips == null) {
      questWrap.style.display = "none";
      return;
    }
    questWrap.style.display = "";
    questText.textContent = text != null ? String(text) : "";
    questText.style.display = text ? "" : "none";
    questSub.textContent = sub != null ? String(sub) : "";
    questSub.style.display = sub ? "" : "none";
    const p = readPips(pips);
    pipsEl.textContent = "";
    if (p && p.total > 0) {
      pipsEl.style.display = "";
      const done = Math.min(p.done, p.total);
      for (let i = 0; i < p.total; i++) {
        el("span", "lv-pip" + (i < done ? " lv-lit" : ""), pipsEl);
      }
      el("span", "lv-pips-label", pipsEl, done + " / " + p.total);
    } else {
      pipsEl.style.display = "none";
    }
  }

  function setDistrict(name) {
    districtEl.textContent = name ? String(name) : "Lantern Vale";
  }

  function showBanner(name) {
    if (!name) return;
    bannerEl.textContent = String(name);
    setDistrict(name);
    bannerEl.classList.remove("lv-show");
    // Restart the transition even if the same banner fires twice in a row.
    void bannerEl.offsetWidth;
    bannerEl.classList.add("lv-show");
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => bannerEl.classList.remove("lv-show"), 2800);
  }

  function dialog(name, text) {
    if (text == null || text === "") {
      dialogEl.classList.remove("lv-show");
      return;
    }
    dialogName.textContent = name ? String(name) : "";
    dialogName.style.display = name ? "" : "none";
    dialogText.textContent = String(text);
    dialogEl.classList.add("lv-show");
  }

  function setClock(text) {
    clockEl.textContent = text != null ? String(text) : "";
    clockEl.style.display = text ? "" : "none";
  }

  function toast(text) {
    if (!text) {
      toastEl.classList.remove("lv-show");
      clearTimeout(toastTimer);
      return;
    }
    toastEl.textContent = String(text);
    toastEl.classList.add("lv-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("lv-show"), 3400);
  }

  function showTitle(show) {
    titleScreen.classList.toggle("lv-show", !!show);
  }

  function showHelp(show) {
    helpEl.classList.toggle("lv-show", !!show);
  }

  // --- minimap ---
  // World x -170..170 (east), z -125..125 (south) -> canvas, north up.
  const W = 180, H = 140, PAD = 7;
  const sx = (x) => PAD + ((x + 170) / 340) * (W - PAD * 2);
  const sz = (z) => PAD + ((z + 125) / 250) * (H - PAD * 2);
  const scaleX = (W - PAD * 2) / 340;
  const scaleZ = (H - PAD * 2) / 250;

  function drawMinimap(state) {
    if (!ctx || !state) return;
    const now = (typeof performance !== "undefined" ? performance.now() : Date.now());

    // Ground: deep indigo with a soft lantern-warm heart.
    const bg = ctx.createRadialGradient(W / 2, H / 2, 8, W / 2, H / 2, W * 0.72);
    bg.addColorStop(0, "#232c58");
    bg.addColorStop(0.55, "#141c40");
    bg.addColorStop(1, "#0a0f2a");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Faint contour speckle so empty ground still reads as terrain.
    ctx.fillStyle = "rgba(160,175,230,0.10)";
    for (let i = 0; i < 46; i++) {
      const gx = ((i * 67) % 170) + 5;
      const gy = ((i * 41) % 128) + 6;
      ctx.fillRect(gx, gy, 1.4, 1.4);
    }

    // Lake.
    const lake = state.lake;
    if (lake && isFinite(lake.x) && isFinite(lake.z)) {
      const lx = sx(lake.x), lz = sz(lake.z);
      const lrx = Math.max(2, (lake.rx || 0) * scaleX);
      const lrz = Math.max(2, (lake.rz || 0) * scaleZ);
      ctx.beginPath();
      ctx.ellipse(lx, lz, lrx + 1.6, lrz + 1.6, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(120,150,220,0.28)"; // shore glow
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(lx, lz, lrx, lrz, 0, 0, Math.PI * 2);
      const water = ctx.createRadialGradient(lx, lz, 1, lx, lz, lrx);
      water.addColorStop(0, "#3d6fb8");
      water.addColorStop(1, "#22477f");
      ctx.fillStyle = water;
      ctx.fill();
    }

    // Districts: gold dot + tiny label.
    const districts = Array.isArray(state.districts) ? state.districts : [];
    ctx.font = "7px Georgia, 'Times New Roman', serif";
    ctx.textBaseline = "middle";
    for (const d of districts) {
      if (!d || !isFinite(d.x) || !isFinite(d.z)) continue;
      const dx = sx(d.x), dz = sz(d.z);
      ctx.beginPath();
      ctx.arc(dx, dz, 2.1, 0, Math.PI * 2);
      ctx.fillStyle = "#e8c476";
      ctx.fill();
      ctx.strokeStyle = "rgba(10,14,36,0.85)";
      ctx.lineWidth = 0.8;
      ctx.stroke();
      if (d.name) {
        const flip = dx > W - 58;
        ctx.textAlign = flip ? "right" : "left";
        const tx = flip ? dx - 4 : dx + 4;
        ctx.fillStyle = "rgba(6,9,26,0.75)";
        ctx.fillText(String(d.name), tx + 0.7, dz + 0.7);
        ctx.fillStyle = "rgba(243,233,210,0.88)";
        ctx.fillText(String(d.name), tx, dz);
      }
    }

    // Bicycle: two pale wheels.
    const bike = state.bike;
    if (bike && isFinite(bike.x) && isFinite(bike.z)) {
      const bx = sx(bike.x), bz = sz(bike.z);
      ctx.strokeStyle = "#bfe6ff";
      ctx.lineWidth = 1.1;
      for (const off of [-2.4, 2.4]) {
        ctx.beginPath();
        ctx.arc(bx + off, bz, 1.7, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(bx - 2.4, bz);
      ctx.lineTo(bx, bz - 2.6);
      ctx.lineTo(bx + 2.4, bz);
      ctx.strokeStyle = "rgba(191,230,255,0.8)";
      ctx.stroke();
    }

    // Quest target: pulsing gold ring.
    const target = state.target;
    if (target && isFinite(target.x) && isFinite(target.z)) {
      const tx = sx(target.x), tz = sz(target.z);
      const pulse = 0.5 + 0.5 * Math.sin(now / 260);
      ctx.beginPath();
      ctx.arc(tx, tz, 4.6 + pulse * 2.6, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255,196,92," + (0.85 - pulse * 0.45).toFixed(3) + ")";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(tx, tz, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = "#ffc45c";
      ctx.fill();
      ctx.strokeStyle = "rgba(10,14,36,0.9)";
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // Player: warm arrow, angle = atan2(dz, dx) in world xz.
    const player = state.player;
    if (player && isFinite(player.x) && isFinite(player.z)) {
      const px = sx(player.x), pz = sz(player.z);
      const a = isFinite(player.angle) ? player.angle : -Math.PI / 2;
      const fx = Math.cos(a), fz = Math.sin(a);   // forward (map space)
      const rx = -fz, rz = fx;                    // right
      ctx.beginPath();
      ctx.arc(px, pz, 6.4, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,180,94,0.22)";    // lantern halo
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(px + fx * 6.2, pz + fz * 6.2);
      ctx.lineTo(px - fx * 4.2 + rx * 3.6, pz - fz * 4.2 + rz * 3.6);
      ctx.lineTo(px - fx * 2.0, pz - fz * 2.0);
      ctx.lineTo(px - fx * 4.2 - rx * 3.6, pz - fz * 4.2 - rz * 3.6);
      ctx.closePath();
      ctx.fillStyle = "#fff3cf";
      ctx.fill();
      ctx.strokeStyle = "#b97a26";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // North marker + inner frame.
    ctx.font = "bold 8px Georgia, 'Times New Roman', serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(232,196,118,0.9)";
    ctx.fillText("N", W - 10, 9);
    ctx.strokeStyle = "rgba(232,196,118,0.35)";
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, W - 1, H - 1);
  }

  drawMinimap({ player: null, bike: null, target: null, districts: [], lake: null });

  return {
    setQuest, setDistrict, showBanner, dialog, setClock,
    drawMinimap, showTitle, showHelp, toast,
  };
}
