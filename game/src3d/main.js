// Lantern Vale 3D — renderer, camera, movement, quests, NPCs, bicycle,
// rain, and screenshot staging. The world itself lives in world.js, the
// people in actors.js, the overlay in hud.js, the chimes in audio.js.

import * as THREE from "three";
import { buildWorld } from "./world.js";
import { makePerson, animatePerson, makeBicycle, makeGlowSprite } from "./actors.js";
import { createHud } from "./hud.js";
import { createAudio } from "./audio.js";
import { buildSky } from "./effects.js";

const canvas = document.getElementById("game-canvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1738);
scene.fog = new THREE.Fog(0x241d47, 90, 320);

const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 600);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
resize();

// Dusk lighting: indigo ambient, low warm sun remnant, cool moon fill.
scene.add(new THREE.HemisphereLight(0x8d9bff, 0x2c2140, 0.85));
const dusk = new THREE.DirectionalLight(0xffb36b, 1.1);
dusk.position.set(-80, 55, -40);
dusk.castShadow = true;
dusk.shadow.mapSize.set(2048, 2048);
dusk.shadow.camera.left = -70; dusk.shadow.camera.right = 70;
dusk.shadow.camera.top = 70; dusk.shadow.camera.bottom = -70;
dusk.shadow.camera.far = 260;
scene.add(dusk);
scene.add(dusk.target);
const moon = new THREE.DirectionalLight(0xaac4ff, 0.35);
moon.position.set(60, 90, 30);
scene.add(moon);

const sky = buildSky(THREE, scene);
const world = buildWorld(THREE, scene);
const hud = createHud();
const audio = createAudio();

const DISTRICTS = [
  { name: "Night Market", x: -10, z: 8 }, { name: "Lake Harbour", x: -64, z: 38 },
  { name: "The Lighthouse", x: -66, z: 74 }, { name: "Rice Terraces", x: 80, z: 65 },
  { name: "Pine Forest", x: -108, z: -75 }, { name: "Hill Temple", x: 100, z: -80 },
  { name: "Lantern Falls", x: -4, z: -83 }, { name: "Suspension Bridge", x: -11, z: -40 },
  { name: "Vale Station", x: 104, z: -2 },
];

// ---- player, bicycle, neighbours -------------------------------------------
const player = makePerson(THREE, { coat: 0xd94f3d, skin: 0xf2c49b, hat: 0xf6c453 });
scene.add(player.group);
const playerGlow = makeGlowSprite(THREE, 0xffc46b, 3.2);
playerGlow.position.y = 1.6;
player.group.add(playerGlow);
const playerLight = new THREE.PointLight(0xffb45e, 14, 16, 1.8);
playerLight.position.y = 2.2;
player.group.add(playerLight);

const bike = makeBicycle(THREE);
scene.add(bike.group);
bike.group.position.set(world.bikeSpawn.x, 0, world.bikeSpawn.z);

const NPC_DEFS = [
  { name: "Mira the lantern-keeper", x: -12, z: 12, coat: 0x7c5cbf, hat: 0xf6c453, lines: ["Five lanterns went dark in the rain. Light them, would you? Press E beside each one.", "The vale glows again because of you. Five flames, all tended.", "Rain or shine, the market never really sleeps."] },
  { name: "Suki", x: -4, z: 4, coat: 0x3da08a, hat: 0xe86a92, umbrella: true, lines: ["Best dumplings in the vale, right here. Mind the puddles!", "Mira says the festival canopy took three days to string.", "You smell of rain and adventure."] },
  { name: "Pip the stationmaster", x: 100, z: 2, coat: 0x3d6ad9, hat: 0x2c3e70, lines: ["The evening train is never late. Well. Almost never.", "A parcel from Mira? For me? You are a treasure.", "Four checkpoint rings, if your legs are feeling brave."] },
  { name: "Wren", x: -60, z: 42, coat: 0xe08a3d, hat: 0x7c5cbf, lines: ["Fireflies gather where the lake breathes. Eight should do.", "The lighthouse beam sweeps the whole harbour.", "Boats knock against the pier like sleepy drums."] },
  { name: "Jun", x: 76, z: 60, coat: 0x5da03d, hat: 0xf2e3c4, umbrella: true, lines: ["The terraces hold the sky in little mirrors.", "Shrine stones hide where the vale is quietest.", "Grandmother says rice grows toward lantern light."] },
  { name: "Abbot Ren", x: 96, z: -74, coat: 0xb8b0a4, hat: 0x8a4b2d, lines: ["The temple bell rings itself when the wind is kind.", "Five shrine stones, five quiet places. Seek gently.", "Tea first. Enlightenment can wait its turn."] },
  { name: "Noor", x: -104, z: -70, coat: 0x4b7c8a, hat: 0xd94f3d, lines: ["Pines whisper the weather before it arrives.", "I carved my name on a shrine stone once. It forgave me.", "Follow the lanterns and you cannot truly be lost."] },
  { name: "Bram", x: -14, z: -36, coat: 0x8a5a3d, hat: 0x3d6ad9, umbrella: true, lines: ["This bridge sways, but it has never dropped anyone. Yet.", "The falls sing louder after rain.", "Mind the planks, friend."] },
];
const npcs = NPC_DEFS.map((d, i) => {
  const p = makePerson(THREE, { coat: d.coat, skin: 0xf2c49b, hat: d.hat, umbrella: !!d.umbrella });
  p.group.position.set(d.x, 0, d.z);
  scene.add(p.group);
  return { ...d, person: p, home: { x: d.x, z: d.z }, tx: d.x, tz: d.z, wait: i * 1.7, line: 0, speed: 0 };
});
const villagers = [];
for (let i = 0; i < 14; i++) {
  const coats = [0x7c5cbf, 0x3da08a, 0xe86a92, 0x3d6ad9, 0xe08a3d, 0x5da03d];
  const p = makePerson(THREE, { coat: coats[i % coats.length], skin: 0xf2c49b, hat: coats[(i + 2) % coats.length], umbrella: i % 2 === 0 });
  const a = (i / 14) * Math.PI * 2;
  const hx = -10 + Math.cos(a) * 13, hz = 8 + Math.sin(a) * 11;
  p.group.position.set(hx, 0, hz);
  scene.add(p.group);
  villagers.push({ person: p, home: { x: hx, z: hz }, tx: hx, tz: hz, wait: i, speed: 0 });
}

// Fireflies as drifting points.
let fireflyPts = null;
if (world.fireflies && world.fireflies.positions.length) {
  const n = world.fireflies.positions.length;
  const pos = new Float32Array(n * 3);
  world.fireflies.positions.forEach((p, i) => { pos[i * 3] = p.x; pos[i * 3 + 1] = 1 + (i % 5) * 0.3; pos[i * 3 + 2] = p.z; });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const fc = document.createElement("canvas"); fc.width = fc.height = 64;
  const fx = fc.getContext("2d");
  const grad = fx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,240,180,1)");
  grad.addColorStop(0.4, "rgba(255,220,120,0.55)");
  grad.addColorStop(1, "rgba(255,220,120,0)");
  fx.fillStyle = grad; fx.fillRect(0, 0, 64, 64);
  fireflyPts = new THREE.Points(g, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(fc), color: 0xffe89a, size: 0.9, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(fireflyPts);
}

// Rain: one Points cloud recycled around the camera.
const RAIN_N = 1400;
const rainPos = new Float32Array(RAIN_N * 3);
for (let i = 0; i < RAIN_N; i++) {
  rainPos[i * 3] = (Math.random() - 0.5) * 90;
  rainPos[i * 3 + 1] = Math.random() * 32;
  rainPos[i * 3 + 2] = (Math.random() - 0.5) * 90;
}
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
const rain = new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: 0xbcd2ff, size: 0.14, transparent: true, opacity: 0.55 }));
scene.add(rain);

// ---- state ------------------------------------------------------------------
const S = {
  started: false, help: false, raining: true,
  px: world.spawn.x, pz: world.spawn.z, heading: Math.PI, speedNow: 0,
  riding: false, camYaw: 0.6, camPitch: 0.52, camDist: 26,
  quest: 0, lit: 0, fireflies: 0, shrines: 0, checkpoint: 0, raceStart: 0,
  parcel: false, dialogNpc: null, district: "", minutes: 19 * 60 + 21,
};
player.group.position.set(S.px, 0, S.pz);

const QUESTS = [
  { text: "Quest 1/5: Light the dark lanterns", sub: "Press E beside a lantern marked ◆", total: 5 },
  { text: "Quest 2/5: Deliver Mira's parcel to Pip", sub: "Pip waits at Vale Station, east along the road", total: 1 },
  { text: "Quest 3/5: Gather eight fireflies", sub: "They drift over the lake shore and terraces", total: 8 },
  { text: "Quest 4/5: Ride the four checkpoint rings", sub: "Mount your bicycle with F, follow the gold rings", total: 4 },
  { text: "Quest 5/5: Find the five shrine stones", sub: "Falls, pines, shore, terraces, temple — quiet places", total: 5 },
  { text: "The festival is lit. Free roam!", sub: "Every lantern in the vale burns for you", total: 5 },
];
function questProgress() {
  return [S.lit, S.parcel ? 1 : 0, S.fireflies, S.checkpoint, S.shrines, 5][S.quest];
}
function questTarget() {
  if (S.quest === 0) { const l = world.questLanterns.find((q) => !q.lit); return l ? { x: l.x, z: l.z } : null; }
  if (S.quest === 1) return { x: 100, z: 2 };
  if (S.quest === 2) { const f = nearestFirefly(); return f ? { x: f.x, z: f.z } : null; }
  if (S.quest === 3) { const c = world.checkpoints[S.checkpoint]; return c ? { x: c.x, z: c.z } : null; }
  if (S.quest === 4) { const s = world.shrines.find((q) => !q.found); return s ? { x: s.x, z: s.z } : null; }
  return null;
}
function refreshQuest() {
  const q = QUESTS[S.quest];
  const t = questTarget();
  const paces = t ? Math.round(Math.hypot(t.x - S.px, t.z - S.pz)) : 0;
  hud.setQuest(q.text, t ? `${q.sub}  ◆ ${paces} paces` : q.sub, [questProgress(), q.total]);
}
function advanceQuest(toast) {
  S.quest++;
  audio.questDone();
  if (toast) hud.toast(toast);
  refreshQuest();
}

// Target marker: floating gold diamond.
const marker = new THREE.Mesh(
  new THREE.OctahedronGeometry(0.55),
  new THREE.MeshBasicMaterial({ color: 0xffd76b })
);
scene.add(marker);
const markerGlow = makeGlowSprite(THREE, 0xffd76b, 4);
marker.add(markerGlow);

// Checkpoint rings.
const rings = world.checkpoints.map((c) => {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(2.2, 0.14, 10, 36),
    new THREE.MeshBasicMaterial({ color: 0xffd76b, transparent: true, opacity: 0.35 })
  );
  ring.position.set(c.x, 2.2, c.z);
  scene.add(ring);
  return ring;
});

function nearestFirefly() {
  if (!world.fireflies) return null;
  let best = null, bd = 1e9;
  for (const f of world.fireflies.positions) {
    if (f.taken) continue;
    const d = Math.hypot(f.x - S.px, f.z - S.pz);
    if (d < bd) { bd = d; best = f; }
  }
  return best;
}

// ---- input ------------------------------------------------------------------
const keys = {};
let dragging = false, lastMX = 0, lastMY = 0;
window.addEventListener("keydown", (e) => {
  keys[e.key.toLowerCase()] = true;
  if (e.key === "Enter" && !S.started) startGame();
  if (!S.started) return;
  const k = e.key.toLowerCase();
  if (k === "e") interact();
  if (k === "f") toggleBike();
  if (k === "r") { S.raining = !S.raining; audio.setRain(S.raining); hud.toast(S.raining ? "Rain over the vale" : "The rain eases"); }
  if (k === "h") { S.help = !S.help; hud.showHelp(S.help); }
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
});
window.addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });
canvas.addEventListener("pointerdown", (e) => {
  if (!S.started) { startGame(); return; }
  dragging = true; lastMX = e.clientX; lastMY = e.clientY;
});
window.addEventListener("pointerup", () => { dragging = false; });
window.addEventListener("pointermove", (e) => {
  if (!dragging) return;
  S.camYaw -= (e.clientX - lastMX) * 0.005;
  S.camPitch = Math.max(0.18, Math.min(1.15, S.camPitch + (e.clientY - lastMY) * 0.004));
  lastMX = e.clientX; lastMY = e.clientY;
});
window.addEventListener("wheel", (e) => {
  S.camDist = Math.max(12, Math.min(46, S.camDist + Math.sign(e.deltaY) * 2.5));
}, { passive: true });

function startGame() {
  S.started = true;
  hud.showTitle(false);
  audio.chime(0);
  audio.setRain(S.raining);
  refreshQuest();
}

function nearestNpc(maxD) {
  let best = null, bd = maxD;
  for (const n of npcs) {
    const d = Math.hypot(n.person.group.position.x - S.px, n.person.group.position.z - S.pz);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}

function interact() {
  // Quest lanterns first.
  if (S.quest === 0) {
    for (const l of world.questLanterns) {
      if (!l.lit && Math.hypot(l.x - S.px, l.z - S.pz) < 3.2) {
        l.lit = true;
        l.setLit(true);
        S.lit++;
        audio.chime(S.lit);
        hud.toast(`Lantern lit  ${S.lit} / 5`);
        if (S.lit >= 5) { S.parcel = false; advanceQuest("Mira presses a parcel into your hands — for Pip at the station"); }
        else refreshQuest();
        return;
      }
    }
  }
  const n = nearestNpc(4);
  if (n) {
    n.person.group.rotation.y = Math.atan2(S.px - n.person.group.position.x, S.pz - n.person.group.position.z);
    if (S.quest === 1 && n.name.startsWith("Pip")) {
      S.parcel = true;
      hud.dialog(n.name, n.lines[1]);
      advanceQuest("Parcel delivered. Wren mentioned fireflies by the lake");
      return;
    }
    const echo = (S.quest >= 1 && n.name.startsWith("Mira")) ? 1 : 0;
    hud.dialog(n.name, n.lines[(n.line + echo) % n.lines.length]);
    n.line++;
    S.dialogNpc = n;
    audio.chime(2);
    return;
  }
  if (S.dialogNpc) { hud.dialog(null, null); S.dialogNpc = null; }
}

function toggleBike() {
  if (S.riding) {
    S.riding = false;
    bike.group.position.set(S.px + Math.sin(S.heading) * 1.6, 0, S.pz + Math.cos(S.heading) * 1.6);
    bike.group.rotation.y = S.heading;
    hud.toast("You park the bicycle");
  } else if (Math.hypot(bike.group.position.x - S.px, bike.group.position.z - S.pz) < 4) {
    S.riding = true;
    hud.toast("Riding — Shift to pedal faster, F to hop off");
    audio.chime(3);
  } else {
    hud.toast("Your bicycle is marked on the minimap");
  }
}

// ---- collision ---------------------------------------------------------------
function collide(x, z, r) {
  for (const c of world.colliders) {
    const dx = x - c.x, dz = z - c.z;
    const d2 = dx * dx + dz * dz, rr = c.r + r;
    if (d2 < rr * rr && d2 > 0.0001) {
      const d = Math.sqrt(d2);
      x = c.x + (dx / d) * rr;
      z = c.z + (dz / d) * rr;
    }
  }
  return { x: Math.max(-166, Math.min(166, x)), z: Math.max(-121, Math.min(121, z)) };
}
function inLake(x, z) {
  const dx = (x + 114) / 48, dz = (z - 51) / 32;
  return dx * dx + dz * dz < 1;
}

// ---- screenshot staging -------------------------------------------------------
const shot = new URLSearchParams(location.search).get("shot");
function stageShot() {
  if (!shot) { hud.showTitle(true); return; }
  S.started = true;
  hud.showTitle(false);
  const place = (x, z, yaw, pitch, dist, heading) => {
    S.px = x; S.pz = z; S.camYaw = yaw; S.camPitch = pitch; S.camDist = dist; S.heading = heading;
    player.group.position.set(x, 0, z);
    player.group.rotation.y = heading;
  };
  if (shot === "1" || shot === "cover") {
    world.questLanterns.forEach((l, i) => { if (i < 3) { l.lit = true; l.setLit(true); } });
    S.lit = 3;
    place(-6.5, 18.5, 0.15, 0.58, 31, Math.PI);
    const mira = npcs[0];
    mira.person.group.position.set(-9.5, 0, 15.5);
    bike.group.position.set(-4, 0, 17);
    hud.dialog(mira.name, mira.lines[0]);
    S.raining = true;
  } else if (shot === "lake") {
    S.quest = 2; S.fireflies = 5; S.riding = true; S.raining = false;
    place(-55, 47, -0.9, 0.46, 24, -2.2);
  } else if (shot === "temple") {
    S.quest = 4; S.shrines = 2; S.raining = false;
    place(86, -60, 0.85, 0.5, 30, 2.35);
    bike.group.position.set(84, 0, -58);
  } else if (shot === "station") {
    S.quest = 3; S.checkpoint = 1; S.riding = true; S.raining = false;
    place(90, 8, 1.35, 0.42, 27, 1.57);
    S.freezeTrain = 112;
  }
  refreshQuest();
}
stageShot();
refreshQuest();

// ---- main loop ----------------------------------------------------------------
const clock = new THREE.Clock();
let elapsed = 0, hudTick = 0;

function wander(a, dt, radius) {
  const g = a.person.group;
  if (S.dialogNpc && a.name === S.dialogNpc.name) { a.speed = 0; return; }
  a.wait -= dt;
  const dx = a.tx - g.position.x, dz = a.tz - g.position.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.6 || a.wait < -14) {
    if (a.wait <= 0) {
      const ang = Math.random() * Math.PI * 2, rad = Math.random() * radius;
      a.tx = a.home.x + Math.cos(ang) * rad;
      a.tz = a.home.z + Math.sin(ang) * rad;
      a.wait = 2 + Math.random() * 5;
    }
    a.speed = 0;
    return;
  }
  if (a.wait > 0) { a.speed = 0; return; }
  const sp = 1.6;
  a.speed = sp;
  let nx = g.position.x + (dx / d) * sp * dt;
  let nz = g.position.z + (dz / d) * sp * dt;
  const c = collide(nx, nz, 0.5);
  g.position.x = c.x; g.position.z = c.z;
  g.rotation.y = Math.atan2(dx, dz);
}

function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;
  const t = elapsed;

  // Movement (camera-relative).
  let mx = 0, mz = 0;
  if (S.started) {
    if (keys["w"] || keys["arrowup"]) mz += 1;
    if (keys["s"] || keys["arrowdown"]) mz -= 1;
    if (keys["a"] || keys["arrowleft"]) mx -= 1;
    if (keys["d"] || keys["arrowright"]) mx += 1;
  }
  const moving = mx !== 0 || mz !== 0;
  const run = keys["shift"] ? 1.7 : 1;
  const speed = (S.riding ? 13 : 6.5) * run;
  S.speedNow = moving ? speed : 0;
  if (moving) {
    const len = Math.hypot(mx, mz);
    const sin = Math.sin(S.camYaw), cos = Math.cos(S.camYaw);
    const wx = (mx / len) * cos - (mz / len) * sin;
    const wz = -(mx / len) * sin - (mz / len) * cos;
    let nx = S.px + wx * speed * dt;
    let nz = S.pz + wz * speed * dt;
    if (!inLake(nx, nz)) {
      const c = collide(nx, nz, 0.55);
      S.px = c.x; S.pz = c.z;
    }
    const targetHeading = Math.atan2(wx, wz);
    let dh = targetHeading - S.heading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    S.heading += dh * Math.min(1, dt * 10);
    if (S.dialogNpc) { hud.dialog(null, null); S.dialogNpc = null; }
  }
  const bob = S.riding ? 0.95 : 0;
  player.group.position.set(S.px, bob, S.pz);
  player.group.rotation.y = S.heading;
  animatePerson(player, t, S.speedNow);
  if (S.riding) {
    bike.group.position.set(S.px, 0, S.pz);
    bike.group.rotation.y = S.heading;
    if (bike.wheels) for (const w of bike.wheels) w.rotation.x += S.speedNow * dt * 1.4;
  }

  // Camera follow.
  const cx = S.px - Math.sin(S.camYaw) * Math.cos(S.camPitch) * S.camDist;
  const cz = S.pz + Math.cos(S.camYaw) * Math.cos(S.camPitch) * S.camDist;
  const cy = Math.sin(S.camPitch) * S.camDist + 2;
  camera.position.lerp(new THREE.Vector3(cx, cy, cz), shot ? 1 : Math.min(1, dt * 4));
  camera.lookAt(S.px, 2.2, S.pz);
  dusk.position.set(S.px - 80, 55, S.pz - 40);
  dusk.target.position.set(S.px, 0, S.pz);

  // NPCs + villagers.
  for (const n of npcs) { wander(n, dt, 7); animatePerson(n.person, t + n.home.x, n.speed); }
  for (const v of villagers) { wander(v, dt, 12); animatePerson(v.person, t + v.home.z, v.speed); }

  // World animation + train pass.
  if (world.update) world.update(t, dt);
  if (sky && sky.update) sky.update(t, dt);
  if (world.train && world.train.group) {
    const cycle = (t % 46) / 46;
    world.train.group.position.x = S.freezeTrain || (cycle < 0.55 ? 150 - (cycle / 0.55) * 72 : 78 + ((cycle - 0.55) / 0.45) * 72);
  }
  if (fireflyPts) fireflyPts.position.y = Math.sin(t * 1.4) * 0.25;

  // Rain around camera target.
  rain.visible = S.raining;
  if (S.raining) {
    const p = rainGeo.attributes.position.array;
    for (let i = 0; i < RAIN_N; i++) {
      p[i * 3 + 1] -= dt * 26;
      p[i * 3] += dt * 3;
      if (p[i * 3 + 1] < 0) p[i * 3 + 1] = 32;
    }
    rainGeo.attributes.position.needsUpdate = true;
    rain.position.set(S.px, 0, S.pz);
  }

  // Quest proximity checks.
  if (S.started && S.quest === 2) {
    const f = nearestFirefly();
    if (f && Math.hypot(f.x - S.px, f.z - S.pz) < 2.6) {
      f.taken = true;
      S.fireflies++;
      audio.chime(S.fireflies);
      hud.toast(`Firefly gathered  ${S.fireflies} / 8`);
      if (S.fireflies >= 8) advanceQuest("Eight fireflies in a jar. Pip mentioned checkpoint rings");
      else refreshQuest();
    }
  }
  if (S.started && S.quest === 3) {
    const c = world.checkpoints[S.checkpoint];
    if (c && Math.hypot(c.x - S.px, c.z - S.pz) < 3.4) {
      S.checkpoint++;
      audio.chime(S.checkpoint + 2);
      hud.toast(`Checkpoint  ${S.checkpoint} / 4`);
      if (S.checkpoint >= 4) advanceQuest("All four rings! Abbot Ren speaks of five shrine stones");
      else refreshQuest();
    }
  }
  if (S.started && S.quest === 4) {
    for (const s of world.shrines) {
      if (!s.found && Math.hypot(s.x - S.px, s.z - S.pz) < 3) {
        s.found = true;
        S.shrines++;
        audio.chime(S.shrines + 1);
        hud.toast(`Shrine stone found  ${S.shrines} / 5`);
        if (S.shrines >= 5) advanceQuest("Every shrine stone found. The vale is yours");
        else refreshQuest();
      }
    }
  }
  rings.forEach((ring, i) => {
    ring.material.opacity = S.quest === 3 && i === S.checkpoint ? 0.95 : 0.22;
    ring.rotation.y = t * 0.8;
    ring.position.y = 2.2 + Math.sin(t * 2 + i) * 0.25;
  });

  // Target marker.
  const target = questTarget();
  marker.visible = !!target && S.started;
  if (target) {
    marker.position.set(target.x, 3.4 + Math.sin(t * 2.4) * 0.4, target.z);
    marker.rotation.y = t * 2;
  }

  // HUD tick (district, clock, minimap) at ~6 Hz.
  hudTick += dt;
  if (hudTick > 0.16) {
    hudTick = 0;
    S.minutes += 0.16 * 2;
    const hh = Math.floor(S.minutes / 60) % 24, mm = Math.floor(S.minutes % 60);
    hud.setClock(`${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}  ${S.raining ? "🌧 rain" : "☾ clear"}  ${S.riding ? "🚲 riding" : "on foot"}`);
    const d = world.districtAt ? world.districtAt(S.px, S.pz) : "Lantern Vale";
    if (d !== S.district) {
      S.district = d;
      hud.setDistrict(d);
      if (S.started && !shot) hud.showBanner(d);
    }
    hud.drawMinimap({
      player: { x: S.px, z: S.pz, angle: Math.atan2(Math.cos(S.heading), Math.sin(S.heading)) },
      bike: { x: bike.group.position.x, z: bike.group.position.z },
      target,
      districts: DISTRICTS,
      lake: { x: -114, z: 51, rx: 50, rz: 34 },
    });
    if (S.started) refreshQuest();
  }

  renderer.render(scene, camera);
}
tick();

// Exposed for headless smoke tests.
window.__lanternVale = { S, world, npcs, interact, toggleBike, startGame, scene, camera, renderer };
