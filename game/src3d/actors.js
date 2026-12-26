// actors.js — Lantern Vale 3D v4: procedural chibi villagers, bicycle, glow sprites.
// Zero network, zero external assets. Everything is built from primitives and
// one canvas-generated radial-gradient texture (cached, shared by all sprites).
//
// Facing convention: BOTH the person and the bicycle face +Z (face features and
// the front wheel / basket are on the +Z side), origin at ground level.
// Heading for movement (dx, dz):  group.rotation.y = Math.atan2(dx, dz).
//
// API (integrator contract):
//   makePerson(THREE, {coat, skin, hat, umbrella}) -> {group, parts:{armL,armR,legL,legR,head,body}}
//   animatePerson(person, t, speed)                -> swings limbs, bobs; t in seconds, speed in units/sec
//   makeBicycle(THREE)                             -> {group, wheels:[rear, front]}  (spin wheels[i].rotation.x)
//   makeGlowSprite(THREE, color, size)             -> additive THREE.Sprite
//
// Option flexibility (all optional, sensible village variety when omitted):
//   coat / skin : hex number or CSS color string. Omitted -> cycles a warm palette
//                 so a crowd spawned with {} still comes out varied.
//   hat         : 'beanie' | 'cap' | 'pointy' (alias wizard/cone) | 'straw' (alias wide)
//                 | 'hood' | 'none' | false | true (beanie) | a color (beanie in that color).
//                 Omitted -> cycles styles. Extra: hatColor overrides the hat color.
//   umbrella    : true, or a color for the canopy. The right arm is raised to hold it
//                 and stops swinging in animatePerson. Extra: umbrellaColor.
//   Extras      : scarf, hair, pants, shoes (colors), lantern:true (glowing hand
//                 lantern on the left arm), scale (uniform), name (group.name).

const COATS = [0xc94f4f, 0x2e8b8b, 0xe0a83c, 0x7a4a8c, 0x4a7c59, 0x4666a3, 0xe07a5f, 0x9c3848, 0x3d7ea6, 0xb5651d];
const SCARVES = [0xf2d492, 0xf6ead2, 0xef8354, 0x9fd8c9, 0xf2a7bb, 0xffd166, 0xcdb4db, 0xa7c957];
const SKINS = [0xf6c89f, 0xeeb287, 0xd99a6c, 0xb97a56, 0x8d5a3b, 0xf9d7b6];
const HAIRS = [0x3a2a20, 0x241a14, 0x5a3d26, 0x7a5230, 0x2e2e38, 0x8a8d93];
const HAT_STYLES = ['beanie', 'cap', 'pointy', 'beanie', 'straw', 'none', 'hood', 'cap'];
const UMBRELLAS = [0xd64550, 0xe9b44c, 0x2a9d8f, 0x7a4a8c, 0xe07a5f];

let personCounter = 0;

// ---------------------------------------------------------------- helpers

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, f) => a + (b - a) * f;

function isColorLike(v) {
  return typeof v === 'number' ||
    (typeof v === 'string' && /^(#|rgb|hsl)/.test(v.trim()));
}

function toColor(THREE, v, fallback) {
  if (v && typeof v === 'object' && typeof v.getHexString === 'function') return v.clone();
  if (isColorLike(v)) {
    try { return new THREE.Color(v); } catch (e) { /* fall through */ }
  }
  return new THREE.Color(fallback);
}

// Shared materials/geometries: a village of NPCs should not allocate per person.
const materialCache = new Map();
function mat(THREE, color, opts = {}) {
  const c = toColor(THREE, color, 0xffffff);
  const rough = opts.roughness !== undefined ? opts.roughness : 0.85;
  const metal = opts.metalness || 0;
  const emissive = opts.emissive !== undefined ? toColor(THREE, opts.emissive, 0x000000) : null;
  const eInt = opts.emissiveIntensity || 0;
  const opacity = opts.opacity !== undefined ? opts.opacity : 1;
  const key = [c.getHexString(), rough, metal, emissive ? emissive.getHexString() : '-',
    eInt, opacity, opts.flat === false ? 's' : 'f', opts.doubleSide ? 'd' : '-'].join('|');
  let m = materialCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: c,
      roughness: rough,
      metalness: metal,
      flatShading: opts.flat !== false,
      transparent: opacity < 1,
      opacity,
      side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    });
    if (emissive) { m.emissive = emissive; m.emissiveIntensity = eInt; }
    materialCache.set(key, m);
  }
  return m;
}

// Slight self-glow so coats/hats still read against the indigo night at distance.
function clothMat(THREE, color) {
  const c = toColor(THREE, color, 0xffffff);
  return mat(THREE, c, { emissive: c, emissiveIntensity: 0.10 });
}

function shade(THREE, color, dl) {
  return toColor(THREE, color, 0xffffff).offsetHSL(0, 0, dl);
}

const geometryCache = new Map();
function geo(key, make) {
  let g = geometryCache.get(key);
  if (!g) { g = make(); geometryCache.set(key, g); }
  return g;
}
const sphereGeo = (THREE, r, w = 18, h = 14) =>
  geo(`s${r},${w},${h}`, () => new THREE.SphereGeometry(r, w, h));
const hemiGeo = (THREE, r) =>
  geo(`h${r}`, () => new THREE.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2));
const cylGeo = (THREE, rt, rb, h, seg = 14, open = false) =>
  geo(`c${rt},${rb},${h},${seg},${open}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open));
const coneGeo = (THREE, r, h, seg = 14, open = false) =>
  geo(`k${r},${h},${seg},${open}`, () => new THREE.ConeGeometry(r, h, seg, 1, open));
const boxGeo = (THREE, x, y, z) =>
  geo(`b${x},${y},${z}`, () => new THREE.BoxGeometry(x, y, z));
const torusGeo = (THREE, r, tube, arc = Math.PI * 2, seg = 24) =>
  geo(`t${r},${tube},${arc.toFixed(3)},${seg}`, () => new THREE.TorusGeometry(r, tube, 10, seg, arc));

// addMesh(parent, geometry, material, x,y,z, [sx,sy,sz], [rx,ry,rz]) -> mesh
function makeAdder(THREE) {
  return function addMesh(parent, geometry, material, x = 0, y = 0, z = 0, scale = null, rot = null) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    if (scale) m.scale.set(scale[0], scale[1], scale[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
}

// Cylinder stretched between two points (frame tubes, spokes, umbrella ribs...).
function makeTube(THREE) {
  const up = new THREE.Vector3(0, 1, 0);
  return function tube(parent, ax, ay, az, bx, by, bz, r, material, seg = 10) {
    const a = new THREE.Vector3(ax, ay, az);
    const b = new THREE.Vector3(bx, by, bz);
    const dir = b.clone().sub(a);
    const len = dir.length();
    const g = geo(`tube${r},${len.toFixed(3)},${seg}`,
      () => new THREE.CylinderGeometry(r, r, len, seg));
    const m = new THREE.Mesh(g, material);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(up, dir.normalize());
    m.castShadow = true;
    parent.add(m);
    return m;
  };
}

// ---------------------------------------------------------------- glow sprite

let glowTexture = null;
function getGlowTexture(THREE) {
  if (glowTexture) return glowTexture;
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S; canvas.height = S;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grad.addColorStop(0.0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.22, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.16)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);
  glowTexture = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace !== undefined) glowTexture.colorSpace = THREE.SRGBColorSpace;
  return glowTexture;
}

export function makeGlowSprite(THREE, color = 0xffc46b, size = 1) {
  const material = new THREE.SpriteMaterial({
    map: getGlowTexture(THREE),
    color: toColor(THREE, color, 0xffc46b),
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  if (Array.isArray(size)) sprite.scale.set(size[0], size[1], 1);
  else sprite.scale.set(size, size, 1);
  sprite.name = 'glow';
  return sprite;
}

// ---------------------------------------------------------------- person

function buildHat(THREE, addMesh, style, hatColor, accentColor, coatColor) {
  const hat = new THREE.Group();
  hat.position.y = 0.14;
  const main = clothMat(THREE, hatColor);
  const accent = clothMat(THREE, accentColor);
  const cream = clothMat(THREE, 0xf6ead2);

  if (style === 'beanie') {
    addMesh(hat, hemiGeo(THREE, 0.365), main, 0, 0.06, 0, [1, 0.82, 1]);
    addMesh(hat, cylGeo(THREE, 0.375, 0.385, 0.12, 18), accent, 0, 0.03, 0);
    addMesh(hat, sphereGeo(THREE, 0.115), cream, 0, 0.38, 0);
  } else if (style === 'cap') {
    addMesh(hat, hemiGeo(THREE, 0.36), main, 0, 0.05, 0, [1, 0.72, 1]);
    // brim: flattened ellipse poking out over the face (+Z)
    addMesh(hat, cylGeo(THREE, 0.21, 0.23, 0.035, 16),
      clothMat(THREE, shade(THREE, hatColor, -0.06)), 0, 0.015, 0.40, [1, 1, 1.45], [0.10, 0, 0]);
    addMesh(hat, sphereGeo(THREE, 0.05), accent, 0, 0.315, 0);
  } else if (style === 'pointy') {
    addMesh(hat, cylGeo(THREE, 0.41, 0.43, 0.04, 18), clothMat(THREE, shade(THREE, hatColor, -0.05)), 0, 0.02, 0);
    const cone = addMesh(hat, coneGeo(THREE, 0.345, 0.66, 16), main, 0, 0.34, 0);
    cone.rotation.z = 0.10;
    addMesh(hat, torusGeo(THREE, 0.335, 0.045), accent, 0, 0.07, 0, null, [Math.PI / 2, 0, 0]);
    addMesh(hat, sphereGeo(THREE, 0.095), cream, -0.07, 0.68, 0);
  } else if (style === 'straw') {
    const straw = clothMat(THREE, hatColor);
    addMesh(hat, cylGeo(THREE, 0.54, 0.56, 0.03, 20), straw, 0, 0.02, 0);
    addMesh(hat, hemiGeo(THREE, 0.31), straw, 0, 0.03, 0, [1, 0.68, 1]);
    addMesh(hat, torusGeo(THREE, 0.305, 0.04), accent, 0, 0.055, 0, null, [Math.PI / 2, 0, 0]);
  } else if (style === 'hood') {
    const hoodMat = clothMat(THREE, shade(THREE, coatColor, -0.04));
    addMesh(hat, sphereGeo(THREE, 0.405, 20, 16), hoodMat, 0, -0.10, -0.10, [1, 1.1, 1]);
    addMesh(hat, torusGeo(THREE, 0.335, 0.075, Math.PI * 2, 28), accent, 0, -0.13, 0.10);
    addMesh(hat, coneGeo(THREE, 0.13, 0.34, 12), hoodMat, 0, 0.16, -0.30, null, [-0.7, 0, 0]);
  }
  // 'none' -> hair tuft is added by the caller
  return hat;
}

function buildUmbrella(THREE, addMesh, canopyColor) {
  const g = new THREE.Group();
  g.position.set(-0.30, 0, 0.20); // shaft line; canopy radius covers the head
  const canopy = mat(THREE, canopyColor, {
    emissive: canopyColor, emissiveIntensity: 0.12, doubleSide: true,
  });
  const darkWood = mat(THREE, 0x5a3d26, { roughness: 0.7 });

  // shaft + hook handle
  addMesh(g, cylGeo(THREE, 0.022, 0.022, 1.06, 8), darkWood, 0, 2.02, 0);
  const hook = addMesh(g, torusGeo(THREE, 0.075, 0.02, Math.PI, 16), darkWood, 0.075, 1.49, 0);
  hook.rotation.z = Math.PI;
  // canopy: open cone, cream bobbles on the rim, gold tip
  addMesh(g, coneGeo(THREE, 0.90, 0.38, 10, true), canopy, 0, 2.36, 0);
  addMesh(g, sphereGeo(THREE, 0.05), mat(THREE, 0xffd166, { metalness: 0.6, roughness: 0.35 }), 0, 2.59, 0);
  const cream = clothMat(THREE, 0xf6ead2);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const x = Math.cos(a) * 0.90, z = Math.sin(a) * 0.90;
    addMesh(g, sphereGeo(THREE, 0.048, 10, 8), i % 2 ? cream : canopy, x, 2.175, z);
  }
  return g;
}

export function makePerson(THREE, opts = {}) {
  const addMesh = makeAdder(THREE);
  const tube = makeTube(THREE);
  const idx = personCounter++;

  const coatColor = opts.coat !== undefined ? toColor(THREE, opts.coat, COATS[idx % COATS.length])
    : new THREE.Color(COATS[idx % COATS.length]);
  const skinColor = opts.skin !== undefined ? toColor(THREE, opts.skin, SKINS[idx % SKINS.length])
    : new THREE.Color(SKINS[(idx * 2 + 1) % SKINS.length]);
  const scarfColor = opts.scarf !== undefined ? toColor(THREE, opts.scarf, 0xf2d492)
    : new THREE.Color(SCARVES[(idx * 3 + 2) % SCARVES.length]);
  const hairColor = opts.hair !== undefined ? toColor(THREE, opts.hair, 0x3a2a20)
    : new THREE.Color(HAIRS[(idx * 5 + 1) % HAIRS.length]);
  const pantsColor = toColor(THREE, opts.pants, shade(THREE, coatColor, -0.16));
  const shoeColor = toColor(THREE, opts.shoes, 0x4a3226);

  // Resolve hat style + color from the flexible `hat` option.
  let hatStyle, hatColor;
  const hatPalette = new THREE.Color(SCARVES[(idx * 7 + 4) % SCARVES.length]);
  if (opts.hat === undefined) {
    hatStyle = HAT_STYLES[idx % HAT_STYLES.length];
    hatColor = hatPalette;
  } else if (opts.hat === false || opts.hat === 'none' || opts.hat === null) {
    hatStyle = 'none'; hatColor = hatPalette;
  } else if (opts.hat === true) {
    hatStyle = 'beanie'; hatColor = hatPalette;
  } else if (isColorLike(opts.hat)) {
    hatStyle = 'beanie'; hatColor = toColor(THREE, opts.hat, 0xc94f4f);
  } else {
    const s = String(opts.hat).toLowerCase();
    hatStyle = { wizard: 'pointy', cone: 'pointy', wide: 'straw' }[s] || s;
    if (!['beanie', 'cap', 'pointy', 'straw', 'hood', 'none'].includes(hatStyle)) hatStyle = 'beanie';
    hatColor = hatStyle === 'straw' && opts.hatColor === undefined
      ? new THREE.Color(0xe3c078) : hatPalette;
  }
  if (opts.hatColor !== undefined) hatColor = toColor(THREE, opts.hatColor, 0xc94f4f);

  const hasUmbrella = !!opts.umbrella;
  const umbrellaColor = isColorLike(opts.umbrella)
    ? toColor(THREE, opts.umbrella, 0xd64550)
    : toColor(THREE, opts.umbrellaColor, UMBRELLAS[idx % UMBRELLAS.length]);

  const group = new THREE.Group();
  group.name = opts.name || 'villager';

  const coatMat = clothMat(THREE, coatColor);
  const coatDark = clothMat(THREE, shade(THREE, coatColor, -0.09));
  const skinMat = mat(THREE, skinColor, { roughness: 0.65, flat: false });
  const scarfMat = clothMat(THREE, scarfColor);
  const hairMat = mat(THREE, hairColor, { roughness: 0.9 });

  // ---- legs (pivots at the hip, y=0.56; shoes touch y=0) ----
  function makeLeg(side) { // side: +1 = left (+X), -1 = right
    const leg = new THREE.Group();
    leg.position.set(0.15 * side, 0.56, 0);
    addMesh(leg, cylGeo(THREE, 0.105, 0.09, 0.46, 12), clothMat(THREE, pantsColor), 0, -0.23, 0);
    addMesh(leg, cylGeo(THREE, 0.095, 0.10, 0.09, 12), scarfMat, 0, -0.44, 0); // sock cuff
    addMesh(leg, sphereGeo(THREE, 1, 14, 10), mat(THREE, shoeColor, { roughness: 0.6 }),
      0, -0.515, 0.055, [0.105, 0.065, 0.175]);
    leg.rotation.z = 0.04 * side;
    group.add(leg);
    return leg;
  }
  const legL = makeLeg(1);
  const legR = makeLeg(-1);

  // ---- body (everything above the hips; bobs as one piece) ----
  const body = new THREE.Group();
  body.name = 'body';
  group.add(body);

  // coat: flared cylinder + shoulder dome + hem band
  addMesh(body, cylGeo(THREE, 0.285, 0.425, 0.70, 14), coatMat, 0, 0.83, 0);
  addMesh(body, sphereGeo(THREE, 0.30, 16, 12), coatMat, 0, 1.14, 0, [1.08, 0.72, 0.95]);
  addMesh(body, torusGeo(THREE, 0.425, 0.045, Math.PI * 2, 28), coatDark, 0, 0.50, 0, [1, 1, 1], [Math.PI / 2, 0, 0]);
  // belt + gold buckle + buttons down the front (+Z)
  addMesh(body, cylGeo(THREE, 0.362, 0.382, 0.10, 16), mat(THREE, 0x4a3226, { roughness: 0.7 }), 0, 0.79, 0);
  addMesh(body, boxGeo(THREE, 0.11, 0.075, 0.03),
    mat(THREE, 0xffd166, { metalness: 0.65, roughness: 0.3 }), 0, 0.79, 0.375);
  const buttonMat = mat(THREE, 0xffd166, { metalness: 0.5, roughness: 0.35 });
  addMesh(body, sphereGeo(THREE, 0.034, 10, 8), buttonMat, 0, 1.05, 0.318);
  addMesh(body, sphereGeo(THREE, 0.034, 10, 8), buttonMat, 0, 0.93, 0.348);

  // neck + scarf (torus wrap + fluttering tail)
  addMesh(body, cylGeo(THREE, 0.11, 0.12, 0.16, 12), skinMat, 0, 1.26, 0);
  addMesh(body, torusGeo(THREE, 0.255, 0.095, Math.PI * 2, 26), scarfMat, 0, 1.24, 0, null, [Math.PI / 2, 0, 0]);
  const scarfTail = new THREE.Group();
  scarfTail.position.set(0.17, 1.22, 0.27);
  addMesh(scarfTail, boxGeo(THREE, 0.16, 0.36, 0.045), scarfMat, 0, -0.18, 0.02);
  addMesh(scarfTail, boxGeo(THREE, 0.16, 0.05, 0.05), clothMat(THREE, shade(THREE, scarfColor, -0.1)), 0, -0.375, 0.02);
  scarfTail.rotation.z = 0.10;
  body.add(scarfTail);

  // ---- arms (pivots at the shoulder) ----
  function makeArm(side) {
    const arm = new THREE.Group();
    arm.position.set(0.345 * side, 1.11, 0);
    addMesh(arm, sphereGeo(THREE, 0.125, 12, 10), coatMat, 0, 0, 0); // shoulder ball
    addMesh(arm, cylGeo(THREE, 0.115, 0.092, 0.44, 12), coatMat, 0, -0.22, 0);
    addMesh(arm, cylGeo(THREE, 0.098, 0.105, 0.09, 12), scarfMat, 0, -0.42, 0); // cuff
    addMesh(arm, sphereGeo(THREE, 0.095, 12, 10), skinMat, 0, -0.52, 0); // mitten hand
    arm.rotation.z = 0.15 * side; // slight outward hang
    body.add(arm);
    return arm;
  }
  const armL = makeArm(1);
  const armR = makeArm(-1);

  // optional glowing hand lantern, dangling from the left hand
  if (opts.lantern) {
    const lg = new THREE.Group();
    lg.position.set(0, -0.55, 0.02);
    addMesh(lg, cylGeo(THREE, 0.012, 0.012, 0.12, 6), mat(THREE, 0x333333), 0, -0.05, 0);
    addMesh(lg, cylGeo(THREE, 0.085, 0.07, 0.17, 10),
      mat(THREE, 0xffb45e, { emissive: 0xff9a3c, emissiveIntensity: 1.6, roughness: 0.5 }), 0, -0.20, 0);
    addMesh(lg, cylGeo(THREE, 0.095, 0.095, 0.03, 10), mat(THREE, 0x4a3226), 0, -0.10, 0);
    addMesh(lg, cylGeo(THREE, 0.08, 0.08, 0.03, 10), mat(THREE, 0x4a3226), 0, -0.30, 0);
    const glow = makeGlowSprite(THREE, 0xffb45e, 0.85);
    glow.position.y = -0.20;
    lg.add(glow);
    armL.add(lg);
  }

  // ---- head (big chibi sphere, face on +Z) ----
  const head = new THREE.Group();
  head.name = 'head';
  head.position.y = 1.47;
  body.add(head);

  if (hatStyle !== 'hood') {
    // hair shell behind/around the face sphere
    addMesh(head, sphereGeo(THREE, 0.348, 20, 16), hairMat, 0, 0.05, -0.06, [1, 1.03, 1]);
    if (hatStyle === 'none' || hatStyle === 'cap') {
      // fringe bumps peeking out at the forehead
      for (const fx of [-0.17, 0, 0.17]) {
        addMesh(head, sphereGeo(THREE, 0.115, 12, 10), hairMat, fx, 0.235, 0.225, [1, 0.8, 0.8]);
      }
    }
    if (hatStyle === 'none') {
      // cowlick tuft
      addMesh(head, coneGeo(THREE, 0.07, 0.22, 8), hairMat, 0.05, 0.42, 0, null, [0, 0, -0.35]);
      addMesh(head, coneGeo(THREE, 0.055, 0.17, 8), hairMat, -0.08, 0.40, 0.02, null, [0.2, 0, 0.4]);
    }
  }
  addMesh(head, sphereGeo(THREE, 0.335, 22, 18), skinMat, 0, 0, 0, [1, 1.04, 0.97]);
  // ears
  addMesh(head, sphereGeo(THREE, 0.075, 10, 8), skinMat, 0.33, -0.03, 0, [0.55, 1, 0.8]);
  addMesh(head, sphereGeo(THREE, 0.075, 10, 8), skinMat, -0.33, -0.03, 0, [0.55, 1, 0.8]);
  // eyes with highlights, brows, nose, blush cheeks, smile
  const eyeMat = mat(THREE, 0x26202a, { roughness: 0.35, flat: false });
  const sparkMat = mat(THREE, 0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.7, flat: false });
  for (const side of [1, -1]) {
    addMesh(head, sphereGeo(THREE, 0.047, 12, 10), eyeMat, 0.125 * side, 0.02, 0.30, [1, 1.25, 0.6]);
    addMesh(head, sphereGeo(THREE, 0.016, 8, 6), sparkMat, 0.125 * side + 0.016, 0.045, 0.332);
    addMesh(head, boxGeo(THREE, 0.09, 0.018, 0.02), hairMat, 0.13 * side, 0.125, 0.30, null, [0, 0, -0.12 * side]);
    addMesh(head, sphereGeo(THREE, 0.068, 12, 10),
      mat(THREE, 0xf2998a, { opacity: 0.8, flat: false, emissive: 0xf2998a, emissiveIntensity: 0.15 }),
      0.205 * side, -0.095, 0.255, [1, 0.75, 0.45]);
  }
  addMesh(head, sphereGeo(THREE, 0.04, 10, 8), mat(THREE, shade(THREE, skinColor, -0.05), { flat: false }), 0, -0.055, 0.33);
  const mouth = addMesh(head, torusGeo(THREE, 0.055, 0.013, Math.PI, 16),
    mat(THREE, 0x9c4a3c, { flat: false }), 0, -0.125, 0.305);
  mouth.rotation.set(-0.15, 0, Math.PI);

  if (hatStyle !== 'none') head.add(buildHat(THREE, addMesh, hatStyle, hatColor, scarfColor, coatColor));

  // ---- umbrella (right arm raised to hold the shaft) ----
  let umbrella = null;
  if (hasUmbrella) {
    umbrella = buildUmbrella(THREE, addMesh, umbrellaColor);
    body.add(umbrella);
    armR.rotation.set(-2.62, 0, 0.18);
  }

  if (opts.scale) group.scale.setScalar(opts.scale);

  const parts = { armL, armR, legL, legR, head, body };
  const person = { group, parts };
  group.userData.parts = parts;
  group.userData.anim = {
    phase: null, lastT: null, move: 0,
    umbrella: hasUmbrella, scarfTail, baseBodyY: 0,
  };
  person.userData = group.userData;
  return person;
}

export function animatePerson(person, t, speed = 0) {
  if (!person) return;
  const parts = person.parts || (person.userData && person.userData.parts);
  if (!parts) return;
  const group = person.group || person;
  const st = (group.userData && group.userData.anim) ||
    (group.userData.anim = { phase: null, lastT: null, move: 0, umbrella: false });
  const { armL, armR, legL, legR, head, body } = parts;

  const spd = Math.abs(speed || 0);
  const targetMove = clamp(spd / 2.2, 0, 1); // full swing at a brisk walk
  const freq = 3.2 + Math.min(spd, 6) * 1.9;  // steps get quicker with speed

  // Accumulate phase from dt so speed changes don't make limbs snap;
  // first call / time jumps fall back to a deterministic phase from t.
  const dt = st.lastT === null ? null : t - st.lastT;
  if (dt === null || dt < 0 || dt > 0.5) {
    st.phase = t * freq;
    st.move = targetMove;
  } else {
    st.phase += dt * freq * (speed < 0 ? -1 : 1);
    st.move = lerp(st.move, targetMove, clamp(dt * 10, 0, 1));
  }
  st.lastT = t;

  const m = st.move;
  const s = Math.sin(st.phase);
  const c = Math.cos(st.phase);

  // legs swing opposite the same-side arm
  legL.rotation.x = -s * 0.78 * m;
  legR.rotation.x = s * 0.78 * m;
  legL.rotation.z = 0.04;
  legR.rotation.z = -0.04;

  // arms: counter-swing, plus a gentle idle sway when standing
  const idleSway = Math.sin(t * 1.8) * 0.05 * (1 - m);
  armL.rotation.x = s * 0.68 * m + idleSway;
  armL.rotation.z = 0.15 + Math.abs(c) * 0.05 * m;
  if (st.umbrella) {
    // right arm stays raised on the umbrella shaft, tiny bob only
    armR.rotation.x = -2.62 + Math.sin(st.phase * 2) * 0.04 * m + idleSway * 0.5;
    armR.rotation.z = 0.18;
  } else {
    armR.rotation.x = -s * 0.68 * m - idleSway;
    armR.rotation.z = -0.15 - Math.abs(c) * 0.05 * m;
  }

  // body: two bobs per stride, shoulder twist, slight forward lean;
  // idle breathing when still
  body.position.y = Math.abs(Math.sin(st.phase)) * 0.055 * m +
    Math.sin(t * 2.1) * 0.012 * (1 - m);
  body.rotation.y = s * 0.09 * m;
  body.rotation.z = c * 0.035 * m;
  body.rotation.x = 0.07 * m;

  // head: counter-tilt while walking, slow look-around while idle
  head.rotation.z = -c * 0.05 * m;
  head.rotation.x = Math.sin(st.phase * 2) * 0.03 * m;
  head.rotation.y = Math.sin(t * 0.65) * 0.22 * (1 - m) - s * 0.05 * m;

  // scarf tail flutters behind
  if (st.scarfTail) {
    st.scarfTail.rotation.x = -0.12 - m * 0.45 + Math.sin(t * 3.1) * (0.05 + 0.10 * m);
    st.scarfTail.rotation.z = 0.10 + Math.sin(t * 2.3) * 0.06;
  }
}

// ---------------------------------------------------------------- bicycle

export function makeBicycle(THREE, opts = {}) {
  const addMesh = makeAdder(THREE);
  const tube = makeTube(THREE);
  const group = new THREE.Group();
  group.name = opts.name || 'bicycle';

  const frameColor = toColor(THREE, opts.color, 0x1f7a78);
  const frameMat = mat(THREE, frameColor, {
    roughness: 0.45, metalness: 0.25, emissive: frameColor, emissiveIntensity: 0.08,
  });
  const creamMat = clothMat(THREE, 0xf2e3c2);
  const tireMat = mat(THREE, 0x2b2b33, { roughness: 0.95 });
  const chromeMat = mat(THREE, 0xc9ccd4, { roughness: 0.3, metalness: 0.85 });
  const leatherMat = mat(THREE, 0x7a4a2e, { roughness: 0.75 });
  const wickerMat = mat(THREE, 0xb07a45, { roughness: 0.9, doubleSide: true });

  const WHEEL_R = 0.34;
  const FRONT_Z = 0.62, REAR_Z = -0.62;

  function makeWheel(z) {
    const wheel = new THREE.Group();
    wheel.position.set(0, WHEEL_R, z);
    // tire + rim: torus rotated into the YZ plane so group.rotation.x spins it
    addMesh(wheel, torusGeo(THREE, WHEEL_R, 0.037, Math.PI * 2, 32), tireMat, 0, 0, 0, null, [0, Math.PI / 2, 0]);
    addMesh(wheel, torusGeo(THREE, WHEEL_R - 0.045, 0.014, Math.PI * 2, 32), chromeMat, 0, 0, 0, null, [0, Math.PI / 2, 0]);
    // spokes: 3 crossed diameters + hub along X
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI;
      const dy = Math.cos(a) * (WHEEL_R - 0.05), dz = Math.sin(a) * (WHEEL_R - 0.05);
      tube(wheel, 0, -dy, -dz, 0, dy, dz, 0.007, chromeMat, 5);
    }
    addMesh(wheel, cylGeo(THREE, 0.035, 0.035, 0.11, 10), chromeMat, 0, 0, 0, null, [0, 0, Math.PI / 2]);
    group.add(wheel);
    return wheel;
  }
  const wheelRear = makeWheel(REAR_Z);
  const wheelFront = makeWheel(FRONT_Z);

  // mudguards (fixed to the frame, do not spin with the wheels)
  for (const z of [REAR_Z, FRONT_Z]) {
    const arc = 2.0;
    const guardGeo = geo(`guard${arc}`, () => {
      const g = new THREE.TorusGeometry(WHEEL_R + 0.055, 0.032, 8, 22, arc);
      g.rotateY(Math.PI / 2);
      return g;
    });
    const guard = addMesh(group, guardGeo, creamMat, 0, WHEEL_R, z);
    guard.rotation.x = arc / 2 - 0.15;
    guard.scale.x = 1.6; // flatten into a blade over the tire
  }

  // frame geometry points (x=0 plane, +Z forward)
  const rearAxle = [0, WHEEL_R, REAR_Z];
  const frontAxle = [0, WHEEL_R, FRONT_Z];
  const seatTop = [0, 0.90, -0.30];
  const headTop = [0, 0.94, 0.46];
  const headBot = [0, 0.80, 0.52];
  const bracket = [0, 0.40, -0.06]; // bottom bracket / pedals

  tube(group, ...seatTop, ...headTop, 0.030, frameMat);          // top tube
  tube(group, ...headBot, ...bracket, 0.032, frameMat);          // down tube
  tube(group, ...bracket, ...seatTop, 0.030, frameMat);          // seat tube
  tube(group, ...headTop, ...headBot, 0.036, frameMat);          // head tube
  for (const side of [1, -1]) {                                   // paired stays + fork
    tube(group, 0.045 * side, seatTop[1] - 0.04, seatTop[2], 0.045 * side, rearAxle[1], rearAxle[2], 0.016, frameMat);
    tube(group, 0.045 * side, bracket[1], bracket[2], 0.045 * side, rearAxle[1], rearAxle[2], 0.016, frameMat);
    tube(group, 0.05 * side, headBot[1], headBot[2], 0.05 * side, frontAxle[1], frontAxle[2], 0.018, frameMat);
  }
  // chain (two thin runs on the right side)
  const chainMat = mat(THREE, 0x3a3a42, { roughness: 0.5, metalness: 0.6 });
  tube(group, 0.055, bracket[1] + 0.07, bracket[2], 0.055, rearAxle[1] + 0.045, rearAxle[2], 0.011, chainMat, 6);
  tube(group, 0.055, bracket[1] - 0.07, bracket[2], 0.055, rearAxle[1] - 0.045, rearAxle[2], 0.011, chainMat, 6);

  // seat post + sprung leather saddle
  tube(group, 0, 0.86, -0.31, 0, 0.97, -0.33, 0.022, chromeMat);
  addMesh(group, sphereGeo(THREE, 1, 16, 12), leatherMat, 0, 1.00, -0.34, [0.145, 0.055, 0.23]);
  addMesh(group, sphereGeo(THREE, 1, 12, 10), leatherMat, 0, 0.985, -0.16, [0.055, 0.04, 0.10]);

  // stem + swept handlebar with leather grips and a brass bell
  tube(group, ...headTop, 0, 1.06, 0.42, 0.024, chromeMat);
  for (const side of [1, -1]) {
    tube(group, 0, 1.07, 0.42, 0.20 * side, 1.08, 0.40, 0.018, chromeMat);
    tube(group, 0.20 * side, 1.08, 0.40, 0.30 * side, 1.075, 0.31, 0.018, chromeMat);
    tube(group, 0.255 * side, 1.078, 0.345, 0.315 * side, 1.072, 0.295, 0.028, leatherMat);
  }
  addMesh(group, sphereGeo(THREE, 0.038, 12, 10),
    mat(THREE, 0xffd166, { metalness: 0.8, roughness: 0.25 }), 0.10, 1.10, 0.42, [1, 0.75, 1]);

  // crank + pedals (exposed as .crank so the integrator can spin it too)
  const crank = new THREE.Group();
  crank.position.set(0, bracket[1], bracket[2]);
  addMesh(crank, cylGeo(THREE, 0.085, 0.085, 0.025, 18), chromeMat, 0.045, 0, 0, null, [0, 0, Math.PI / 2]);
  addMesh(crank, boxGeo(THREE, 0.03, 0.34, 0.045), chromeMat, 0, 0, 0);
  addMesh(crank, boxGeo(THREE, 0.17, 0.03, 0.11), tireMat, 0.10, 0.19, 0);
  addMesh(crank, boxGeo(THREE, 0.17, 0.03, 0.11), tireMat, -0.10, -0.19, 0);
  group.add(crank);

  // rear rack + parcel
  addMesh(group, boxGeo(THREE, 0.30, 0.03, 0.42), frameMat, 0, 0.80, -0.55);
  for (const side of [1, -1]) {
    tube(group, 0.13 * side, 0.79, -0.70, 0.045 * side, rearAxle[1], rearAxle[2], 0.012, chromeMat);
  }
  addMesh(group, boxGeo(THREE, 0.26, 0.20, 0.34), clothMat(THREE, 0xc9a06c), 0, 0.92, -0.55);
  addMesh(group, boxGeo(THREE, 0.275, 0.205, 0.05), clothMat(THREE, 0x9c3848), 0, 0.92, -0.55);

  // front basket: wicker cone + rim + weave rings, struts to the fork
  const basket = new THREE.Group();
  basket.position.set(0, 0.84, 0.74);
  addMesh(basket, cylGeo(THREE, 0.255, 0.175, 0.27, 12, true), wickerMat, 0, 0, 0);
  addMesh(basket, cylGeo(THREE, 0.175, 0.175, 0.025, 12), wickerMat, 0, -0.135, 0);
  addMesh(basket, torusGeo(THREE, 0.255, 0.028, Math.PI * 2, 24),
    mat(THREE, 0x8a5a30, { roughness: 0.9 }), 0, 0.135, 0, null, [Math.PI / 2, 0, 0]);
  for (const [ry, rr] of [[-0.06, 0.205], [0.04, 0.235]]) {
    addMesh(basket, torusGeo(THREE, rr, 0.014, Math.PI * 2, 24),
      mat(THREE, 0x8a5a30, { roughness: 0.9 }), 0, ry, 0, null, [Math.PI / 2, 0, 0]);
  }
  group.add(basket);
  for (const side of [1, -1]) {
    tube(group, 0.16 * side, 0.72, 0.66, 0.05 * side, 0.55, 0.58, 0.013, chromeMat);
    tube(group, 0.14 * side, 0.95, 0.60, 0.05 * side, 1.04, 0.43, 0.013, chromeMat);
  }

  // glowing lantern nestled in the basket + market goodies
  const lanternMat = mat(THREE, 0xffc46b, {
    emissive: 0xffa63c, emissiveIntensity: 1.9, roughness: 0.5,
  });
  addMesh(basket, cylGeo(THREE, 0.095, 0.08, 0.19, 12), lanternMat, -0.07, 0.16, 0.02);
  addMesh(basket, cylGeo(THREE, 0.105, 0.105, 0.03, 12), mat(THREE, 0x9c3848), -0.07, 0.27, 0.02);
  addMesh(basket, cylGeo(THREE, 0.09, 0.09, 0.03, 12), mat(THREE, 0x9c3848), -0.07, 0.055, 0.02);
  const basketGlow = makeGlowSprite(THREE, 0xffb45e, 1.15);
  basketGlow.position.set(-0.07, 0.17, 0.02);
  basket.add(basketGlow);
  // apples + a baguette poking out
  addMesh(basket, sphereGeo(THREE, 0.055, 12, 10), clothMat(THREE, 0xd64550), 0.10, 0.14, 0.08);
  addMesh(basket, sphereGeo(THREE, 0.055, 12, 10), clothMat(THREE, 0xa7c957), 0.13, 0.14, -0.05);
  addMesh(basket, sphereGeo(THREE, 0.05, 12, 10), clothMat(THREE, 0xe07a5f), 0.04, 0.15, -0.11);
  const baguette = addMesh(basket, cylGeo(THREE, 0.04, 0.045, 0.42, 10),
    clothMat(THREE, 0xe0aa6e), 0.14, 0.28, -0.10);
  baguette.rotation.z = -0.5;

  // headlamp on the fork with its own small glow
  addMesh(group, cylGeo(THREE, 0.055, 0.065, 0.09, 12), chromeMat, 0, 0.72, 0.66, null, [Math.PI / 2, 0, 0]);
  addMesh(group, sphereGeo(THREE, 0.045, 12, 10), lanternMat, 0, 0.72, 0.705);
  const lampGlow = makeGlowSprite(THREE, 0xffd9a0, 0.55);
  lampGlow.position.set(0, 0.72, 0.74);
  group.add(lampGlow);

  // one warm point light from the basket lantern (the hero bike earns it;
  // pass {light:false} if spawning several bicycles)
  if (opts.light !== false) {
    const light = new THREE.PointLight(0xffb45e, 5, 6.5, 2);
    light.position.set(-0.07, 1.05, 0.78);
    group.add(light);
  }

  // kickstand only when parked (down would look wrong while riding)
  if (opts.parked) {
    tube(group, -0.04, 0.38, -0.20, -0.32, 0.02, -0.38, 0.016, chromeMat);
  }

  if (opts.scale) group.scale.setScalar(opts.scale);

  return { group, wheels: [wheelRear, wheelFront], crank };
}
