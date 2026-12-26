// Lantern Vale 3D: the whole valley, built procedurally.
//
// How it stays cheap while looking dense:
//  - Static scenery is merged into vertex-coloured chunks (Batch / Kit).
//  - Trees, grass, rocks, posts and paper lanterns are InstancedMesh.
//  - Every lantern bakes warm light into nearby vertices ("baked" attribute),
//    so hundreds of lanterns light the village with only 12 real PointLights (5 are quest lamps).
//  - Halos, mist and smoke are camera-facing quads, one draw call per blend mode.
//
// All walkable ground sits at y = 0. Raised scenery (temple hill, terraces,
// cliff) and open water are fenced off by circle colliders.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const WATER_Y = -0.9;
const PLAZA = { x: -10, z: 8, r: 15.5 };
const LAKE = { x: -114, z: 51, rx: 50, rz: 34 };
const RIVER = [[-4, -98], [-4, -92], [-8, -69], [-11, -43], [-18, -17], [-37, 8], [-58, 27], [-72, 39]];
const POOL = { x: -4, z: -88, r: 8.5 };
const TERRACE = { x: 80, z: 65, r0: 17, step: 4.2, rise: 0.75, levels: 7, a0: -0.79, a1: 2.5 };
const HILL = { x: 100, z: -101, top: 6.6 };
const DOCK = { x0: -91, x1: -60, z: 44, hw: 2.4 };
const BRIDGE = { x0: -24, x1: 2, z: -40, hw: 2.1 };
const TRACK_Z = 15;

const ROADS = [
  [[-58, 40], [-40, 23], [-10, 8], [38, 3.5], [82, -0.5], [92, -1]],   // harbour - plaza - station
  [[-10, 8], [-5, -17], [4, -32], [5, -40], [2, -58], [8, -78]],       // plaza - bridge - falls
  [[5, -40], [35, -59], [73, -72], [100, -73.5]],                       // bridge - temple
  [[-23, -40], [-58, -59], [-100, -71], [-116, -77]],                  // bridge - pine forest
  [[-10, 8], [28, 31], [62, 53], [78, 62]],                            // plaza - terraces
  [[-10, 8], [-12, 47], [-34, 69], [-59, 74]],                         // plaza - lighthouse
  [[-58, 40], [-56, 56], [-59, 74]],                                   // harbour - lighthouse shore
  [[82, -0.5], [86, 31], [79, 61]],                                    // station - terraces
  [[100, -52], [100, -66], [100, -81]],                                // temple torii walk
];

const DISTRICTS = [
  { name: "Night Market", x: -10, z: 8, r: 34 },
  { name: "Lake Harbour", x: -64, z: 38, r: 30 },
  { name: "Lighthouse", x: -66, z: 74, r: 26 },
  { name: "Rice Terraces", x: 80, z: 65, r: 46 },
  { name: "Pine Forest", x: -108, z: -75, r: 50 },
  { name: "Hill Temple", x: 100, z: -80, r: 40 },
  { name: "Lantern Falls", x: -4, z: -83, r: 28 },
  { name: "Suspension Bridge", x: -11, z: -40, r: 24 },
  { name: "Vale Station", x: 104, z: -2, r: 34 },
];

// Palette
const GOLD = 0xffb03c, AMBER = 0xff8a2c, RED = 0xff4a26, CREAM = 0xffd890, PINK = 0xff7a9a, TEAL = 0x63dcc8;
const WOOD = 0x6b4630, WOOD_D = 0x3f2a22, WOOD_L = 0x96683f, STONE = 0x8b8896, STONE_D = 0x5c5b6e;
const PLASTER = 0xe6d3b4, VERMILION = 0xc93a26, INK = 0x23202e, WINDOW = 0xffb450, MOSS = 0x4e7a48;

function districtAt(x, z) {
  let best = "Lantern Vale", bd = 1;
  for (let i = 0; i < DISTRICTS.length; i++) {
    const d = DISTRICTS[i];
    const v = Math.hypot(x - d.x, z - d.z) / d.r;
    if (v < bd) { bd = v; best = d.name; }
  }
  return best;
}

function segDist(x, z, pts) {
  let best = 1e12;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], az = pts[i][1], dx = pts[i + 1][0] - ax, dz = pts[i + 1][1] - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    const ex = x - ax - dx * t, ez = z - az - dz * t, d = ex * ex + ez * ez;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

export function buildWorld(THREE, scene) {
  // ---- Seeded random and noise -------------------------------------------
  let seed = 20261225;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rr = (a, b) => a + rnd() * (b - a);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, z) => {
    const i = Math.floor(x), j = Math.floor(z);
    const u = smooth(0, 1, x - i), v = smooth(0, 1, z - j);
    return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
  };
  const fbm = (x, z) => noise(x, z) * 0.55 + noise(x * 2.1 + 7, z * 2.1) * 0.3 + noise(x * 4.3, z * 4.3 + 3) * 0.15;

  const root = new THREE.Group();
  root.name = "lantern-vale";
  scene.add(root);

  const uTime = { value: 0 };
  const colliders = [];
  const solid = (x, z, r) => colliders.push({ x, z, r });
  const colorCache = new Map();
  const col = (hex) => {
    let c = colorCache.get(hex);
    if (!c) { c = new THREE.Color(hex); colorCache.set(hex, c); }
    return c;
  };

  // ---- Shared light registries -------------------------------------------
  const lamps = [];     // baked lights {x,y,z,r,c,i}
  const papers = [];    // paper lantern instances {x,y,z,s,c}
  const glows = [];     // additive billboards
  const mists = [];     // alpha billboards
  const strings = [];   // line segments
  const placed = [];    // occupied circles, used while scattering

  const lamp = (x, y, z, r, c, i) => lamps.push({ x, y, z, r, c: col(c), i });
  const halo = (x, y, z, size, c, a = 0.5, o = {}) =>
    glows.push({ x, y, z, size, c, a, phase: rnd() * 100, rise: o.rise || 0, speed: o.speed || 0, flick: o.flick ?? 0.12 });
  const mist = (x, y, z, size, c, a, o = {}) =>
    mists.push({ x, y, z, size, c, a, phase: rnd() * 100, rise: o.rise || 0, speed: o.speed || 0, flick: 0 });
  // A hanging paper lantern: body + halo + baked light.
  const lantern = (x, y, z, s = 1, c = GOLD, light = 1) => {
    papers.push({ x, y, z, s, c });
    halo(x, y, z, 2.5 * s + 0.7, c, 0.4);
    if (light > 0) lamp(x, y, z, 6 + 3.6 * s, c, 1.15 * light);
  };

  // ---- Road sampling and terrain -----------------------------------------
  const roadPts = ROADS.map((r) => {
    const curve = new THREE.CatmullRomCurve3(r.map((p) => new THREE.Vector3(p[0], 0, p[1])), false, "centripetal");
    return curve.getSpacedPoints(Math.ceil(curve.getLength() / 2)).map((p) => [p.x, p.z]);
  });
  const riverPts = new THREE.CatmullRomCurve3(RIVER.map((p) => new THREE.Vector3(p[0], 0, p[1])), false, "centripetal")
    .getSpacedPoints(90).map((p) => [p.x, p.z]);

  const roadDist = (x, z) => {
    let b = 1e9;
    for (const r of roadPts) b = Math.min(b, segDist(x, z, r));
    return b;
  };
  const riverDist = (x, z) => Math.min(segDist(x, z, riverPts), Math.hypot(x - POOL.x, z - POOL.z) - POOL.r + 5.6);
  // Approximate signed distance to the lake shore, positive inside.
  const lakeIn = (x, z) => (1 - Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz)) * 38;
  const inTerrace = (x, z, pad = 0) => {
    const dx = x - TERRACE.x, dz = z - TERRACE.z, r = Math.hypot(dx, dz);
    let a = Math.atan2(dz, dx);
    if (a < -2) a += TAU;
    const p = pad / Math.max(r, 8);
    return r > TERRACE.r0 - 1.5 - pad && r < TERRACE.r0 + TERRACE.levels * TERRACE.step + 5 + pad
      && a > TERRACE.a0 - p && a < TERRACE.a1 + p;
  };

  function heightAt(x, z) {
    const ox = Math.max(0, Math.abs(x) - 168), oz = Math.max(0, Math.abs(z) - 122);
    const e = Math.hypot(ox, oz);
    let y = e > 0 ? Math.pow(e, 1.12) * 0.42 * (0.55 + fbm(x * 0.03 + 9, z * 0.03) * 1.1) : 0;
    const rd = riverDist(x, z);
    if (rd < 6 && z < 45) y -= 2.7 * smooth(5.7, 2.9, rd);
    const li = lakeIn(x, z);
    if (li > 0) y = Math.min(y, -3.2 * smooth(0, 5, li));
    return y;
  }

  // ---- Merged geometry builder -------------------------------------------
  const units = {};
  const unit = (name, make) => {
    if (!units[name]) {
      let g = make();
      if (g.index) g = g.toNonIndexed();
      units[name] = g.attributes.position.array;
    }
    return units[name];
  };
  const U = {
    box: () => unit("box", () => new THREE.BoxGeometry(1, 1, 1)),
    cyl: (n) => unit("cyl" + n, () => new THREE.CylinderGeometry(0.5, 0.5, 1, n)),
    cone: (n) => unit("cone" + n, () => new THREE.ConeGeometry(0.5, 1, n)),
    ico: (d) => unit("ico" + d, () => new THREE.IcosahedronGeometry(0.5, d)),
  };

  // Accumulates triangles into chunks so frustum culling still works.
  class Batch {
    constructor(cell = 60) { this.cell = cell; this.map = new Map(); }
    bucket(x, z, emissive) {
      const key = (this.cell ? Math.floor(x / this.cell) + "," + Math.floor(z / this.cell) : "0") + (emissive ? "e" : "s");
      let b = this.map.get(key);
      if (!b) { b = { pos: [], nor: [], col: [], emissive }; this.map.set(key, b); }
      return b;
    }
    geometries() {
      return [...this.map.values()].map((b) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
        g.setAttribute("normal", new THREE.Float32BufferAttribute(b.nor, 3));
        g.setAttribute("color", new THREE.Float32BufferAttribute(b.col, 3));
        return { g, emissive: b.emissive };
      });
    }
  }

  const V = () => new THREE.Vector3();
  const _p = V(), _s = V(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
  const _m = new THREE.Matrix4(), _a = V(), _b = V(), _c = V(), _n = V(), _t = V(), _x = new THREE.Vector3(1, 0, 0);

  // A local coordinate frame that writes primitives into a Batch.
  class Kit {
    constructor(batch, x = 0, y = 0, z = 0, ry = 0, s = 1) {
      this.batch = batch;
      this.M = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s));
      this.s = s;
      this.cx = x; this.cz = z;
    }
    world(x, y, z) { return _t.set(x, y, z).applyMatrix4(this.M); }
    emit(a, b, c, color, shade, e, sa = 1, sb = 1, sc = 1) {
      _n.subVectors(b, a).cross(_p.subVectors(c, a)).normalize();
      const k = this.batch.bucket(this.cx, this.cz, !!e), m = shade * (e || 1);
      k.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      for (let i = 0; i < 3; i++) k.nor.push(_n.x, _n.y, _n.z);
      const R = color.r * m, G = color.g * m, B = color.b * m;
      k.col.push(R * sa, G * sa, B * sa, R * sb, G * sb, B * sb, R * sc, G * sc, B * sc);
    }
    // o: rx ry rz, e (emissive strength), top (taper), g (bottom darkening), j (vertex jitter)
    prim(arr, x, y, z, sx, sy, sz, hex, o = {}) {
      _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0)), _s.set(sx, sy, sz));
      this.put(arr, _m.premultiply(this.M), hex, o);
    }
    put(arr, m, hex, o) {
      const c = col(hex), g = o.g ?? (o.e ? 0 : 0.28), top = o.top ?? 1, j = o.j || 0, js = rnd() * 50;
      const read = (i, v) => {
        let px = arr[i], py = arr[i + 1], pz = arr[i + 2];
        const f = 1 - g * (0.5 - py), w = lerp(1, top, py + 0.5);
        px *= w; pz *= w;
        if (j) {
          const h = hash(Math.round(arr[i] * 40) + js, Math.round(arr[i + 1] * 40) + Math.round(arr[i + 2] * 40) * 7);
          px *= 1 + (h - 0.5) * j; py *= 1 + (hash(h * 90, js) - 0.5) * j; pz *= 1 + (hash(js, h * 70) - 0.5) * j;
        }
        v.set(px, py, pz).applyMatrix4(m);
        return f;
      };
      for (let i = 0; i < arr.length; i += 9) {
        const fa = read(i, _a), fb = read(i + 3, _b), fc = read(i + 6, _c);
        this.emit(_a, _b, _c, c, o.e ? 1 : 0.95 + rnd() * 0.1, o.e, fa, fb, fc);
      }
    }
    box(x, y, z, sx, sy, sz, c, o) { this.prim(U.box(), x, y, z, sx, sy, sz, c, o); return this; }
    cyl(x, y, z, r, h, c, o = {}) { this.prim(U.cyl(o.n || 8), x, y, z, r * 2, h, r * 2, c, o); return this; }
    cone(x, y, z, r, h, c, o = {}) { this.prim(U.cone(o.n || 8), x, y, z, r * 2, h, r * 2, c, o); return this; }
    ball(x, y, z, sx, sy, sz, c, o = {}) { this.prim(U.ico(o.d ?? 1), x, y, z, sx, sy, sz, c, o); return this; }
    // Square bar between two local points.
    beam(ax, ay, az, bx, by, bz, th, c, o = {}) {
      const d = new THREE.Vector3(bx - ax, by - ay, bz - az), len = d.length();
      _q.setFromUnitVectors(_x, d.divideScalar(len || 1));
      _m.compose(_p.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), _q, _s.set(len, th, o.w || th));
      this.put(U.box(), _m.premultiply(this.M), c, o);
      return this;
    }
    // Quad from four local corners, wound to face away from local point `ref`.
    quad(p, hex, shade, ref, e) {
      const w = p.map((q) => new THREE.Vector3(q[0], q[1], q[2]).applyMatrix4(this.M));
      const r = new THREE.Vector3(ref[0], ref[1], ref[2]).applyMatrix4(this.M);
      const n = new THREE.Vector3().subVectors(w[2], w[0]).cross(new THREE.Vector3().subVectors(w[3], w[1]));
      const mid = new THREE.Vector3().addVectors(w[0], w[2]).multiplyScalar(0.5).sub(r);
      if (n.dot(mid) < 0) w.reverse();
      this.emit(w[0], w[1], w[2], col(hex), shade, e);
      this.emit(w[0], w[2], w[3], col(hex), shade, e);
    }
    // Curved hip roof with upturned corners and alternating tile columns.
    roof(x, y, z, w, d, h, hex, o = {}) {
      const rw = o.ridge ?? w * 0.62, lift = o.lift ?? 0.45, curve = o.curve ?? 1.5, nt = 4, ref = [x, y - 6, z];
      const face = (side, alongX) => {
        const full = alongX ? w : d, nu = Math.max(6, Math.round(full / 0.75));
        const P = (u, t) => {
          const a = u * lerp(alongX ? rw / 2 : 0.05, full / 2, t), b = side * lerp(alongX ? 0.05 : rw / 2, (alongX ? d : w) / 2, t);
          const py = y + h * Math.pow(1 - t, curve) + lift * Math.pow(Math.abs(u), 3) * t * t;
          return alongX ? [x + a, py, z + b] : [x + b, py, z + a];
        };
        for (let i = 0; i < nu; i++) {
          const u0 = -1 + (2 * i) / nu, u1 = -1 + (2 * (i + 1)) / nu, tile = i % 2 ? 0.78 : 1.06;
          for (let j = 0; j < nt; j++) {
            const t0 = j / nt, t1 = (j + 1) / nt;
            this.quad([P(u0, t0), P(u1, t0), P(u1, t1), P(u0, t1)], hex, tile * (0.86 + 0.18 * t1), ref);
          }
          const a = P(u0, 1), b = P(u1, 1);
          this.quad([a, b, [b[0], b[1] - 0.2, b[2]], [a[0], a[1] - 0.2, a[2]]], hex, 0.45, [x, y, z]);
        }
      };
      face(1, true); face(-1, true); face(1, false); face(-1, false);
      this.box(x, y + h + 0.06, z, rw + 0.5, 0.26, 0.36, o.cap || INK);
      if (o.gold) for (const s of [-1, 1]) this.box(x + s * (rw / 2 + 0.2), y + h + 0.35, z, 0.22, 0.6, 0.4, 0xe0a63c, { rz: -s * 0.35 });
      return this;
    }
    lantern(x, y, z, s = 1, c = GOLD, light = 1) { const w = this.world(x, y, z); lantern(w.x, w.y, w.z, s * this.s, c, light); return this; }
    lamp(x, y, z, r, c, i) { const w = this.world(x, y, z); lamp(w.x, w.y, w.z, r, c, i); return this; }
    halo(x, y, z, size, c, a, o) { const w = this.world(x, y, z); halo(w.x, w.y, w.z, size, c, a, o); return this; }
    // Lit paper window with frame and lattice. Faces local direction `ry`.
    window(x, y, z, w, h, ry = 0, c = WINDOW, spill = 1) {
      const sn = Math.sin(ry), cs = Math.cos(ry), at = (u, n) => [x + cs * u + sn * n, z - sn * u + cs * n];
      let [px, pz] = at(0, 0);
      this.box(px, y, pz, w + 0.26, h + 0.26, 0.1, WOOD_D, { ry });
      [px, pz] = at(0, 0.05);
      this.box(px, y, pz, w, h, 0.08, c, { ry, e: rr(1.15, 1.7), g: 0.45 });
      const nx = Math.max(2, Math.round(w / 0.45));
      for (let i = 1; i < nx; i++) { [px, pz] = at(-w / 2 + (w * i) / nx, 0.1); this.box(px, y, pz, 0.05, h, 0.05, WOOD_D, { ry }); }
      [px, pz] = at(0, 0.1);
      this.box(px, y, pz, w, 0.05, 0.05, WOOD_D, { ry });
      if (spill) {
        [px, pz] = at(0, 1.2);
        this.lamp(px, y, pz, 5.5, 0xffa040, 0.6 * spill);
        [px, pz] = at(0, 0.35);
        this.halo(px, y, pz, Math.max(w, h) * 2.1, 0xff9a3a, 0.2, { flick: 0.04 });
      }
      return this;
    }
    crate(x, y, z, s, ry = 0) {
      this.box(x, y + s / 2, z, s, s, s, WOOD_L, { ry });
      for (const v of [0.06, 0.94]) this.box(x, y + s * v, z, s * 1.07, s * 0.12, s * 1.07, WOOD, { ry });
      return this;
    }
    barrel(x, y, z, s = 1) {
      this.cyl(x, y + 0.5 * s, z, 0.38 * s, s, WOOD_L, { n: 8 });
      for (const v of [0.22, 0.78]) this.cyl(x, y + v * s, z, 0.41 * s, 0.08 * s, INK, { n: 8 });
      return this;
    }
    // Stone garden lantern.
    toro(x, y, z, s = 1, c = GOLD) {
      this.box(x, y + 0.1 * s, z, 0.9 * s, 0.2 * s, 0.9 * s, STONE_D);
      this.cyl(x, y + 0.65 * s, z, 0.19 * s, 0.9 * s, STONE, { n: 6 });
      this.box(x, y + 1.16 * s, z, 0.72 * s, 0.14 * s, 0.72 * s, STONE_D);
      this.box(x, y + 1.44 * s, z, 0.46 * s, 0.42 * s, 0.46 * s, c, { e: 1.7 });
      for (const a of [-1, 1]) for (const b of [-1, 1]) this.box(x + a * 0.25 * s, y + 1.44 * s, z + b * 0.25 * s, 0.1 * s, 0.44 * s, 0.1 * s, STONE_D);
      this.cone(x, y + 1.86 * s, z, 0.66 * s, 0.44 * s, STONE_D, { n: 4, ry: Math.PI / 4 });
      this.ball(x, y + 2.12 * s, z, 0.2 * s, 0.24 * s, 0.2 * s, STONE, { d: 0 });
      this.halo(x, y + 1.45 * s, z, 2.7 * s, c, 0.5);
      this.lamp(x, y + 1.5 * s, z, 6.5 * s, c, 1.0);
      return this;
    }
    torii(x, y, z, w, h, c = VERMILION) {
      for (const s of [-1, 1]) {
        this.cyl(x + s * w * 0.41, y + h * 0.45, z, w * 0.042, h * 0.9, c, { rz: s * 0.035, n: 8 });
        this.cyl(x + s * w * 0.424, y + 0.3, z, w * 0.058, 0.6, INK, { n: 8 });
      }
      this.box(x, y + h * 0.72, z, w * 0.98, h * 0.06, w * 0.055, c);
      this.box(x, y + h * 0.8, z, w * 0.09, h * 0.12, w * 0.05, 0xe0a63c);
      const n = 10;
      for (let i = 0; i < n; i++) {
        const u0 = -1 + (2 * i) / n, u1 = -1 + (2 * (i + 1)) / n, f = (u) => y + h * 0.9 + Math.pow(Math.abs(u), 2.6) * h * 0.075;
        this.beam(x + u0 * w * 0.6, f(u0), z, x + u1 * w * 0.6, f(u1), z, h * 0.06, c, { w: w * 0.075 });
        this.beam(x + u0 * w * 0.63, f(u0) + h * 0.05, z, x + u1 * w * 0.63, f(u1) + h * 0.05, z, h * 0.045, INK, { w: w * 0.1 });
      }
      return this;
    }
  }

  const land = new Batch(60);
  const kit = (x, y, z, ry, s) => new Kit(land, x, y, z, ry, s);
  const geoOf = (fn) => { const b = new Batch(0); fn(new Kit(b)); return b.geometries()[0].g; };

  // ---- Materials ----------------------------------------------------------
  // Lambert with an extra baked-light attribute and optional wind sway.
  function litMaterial(params, sway = 0) {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...params });
    m.onBeforeCompile = (s) => {
      s.uniforms.uTime = uTime;
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec3 baked; varying vec3 vBaked; uniform float uTime;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vBaked = baked;
          ${sway ? `#ifdef USE_INSTANCING
            float swp = instanceMatrix[3].x * .35 + instanceMatrix[3].z * .27;
            float swk = ${sway.toFixed(4)} * position.y * position.y;
            transformed.x += sin(uTime * 1.3 + swp) * swk;
            transformed.z += cos(uTime * 1.05 + swp * 1.4) * swk * .7;
          #endif` : ""}`);
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vBaked;")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vBaked * diffuseColor.rgb;");
    };
    m.customProgramCacheKey = () => "vale-lit-" + sway;
    return m;
  }
  const matSolid = litMaterial({ side: THREE.DoubleSide });
  const matProp = litMaterial({ side: THREE.DoubleSide }); // matSolid's twin for InstancedMesh, avoids program swaps
  const matGround = litMaterial({});
  const matRoad = litMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const matTree = litMaterial({}, 0.0022);
  const matGrass = litMaterial({ side: THREE.DoubleSide }, 0.16);
  {
    // Tufts carry upward normals; undo the back-face flip so both sides stay lit.
    const base = matGrass.onBeforeCompile;
    matGrass.onBeforeCompile = (s) => {
      base(s);
      s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);");
    };
    matGrass.customProgramCacheKey = () => "vale-grass";
  }
  const matEmissive = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });

  // Cloth: attribute "sway" is 0 at the fixed edge and grows to the free edge.
  const matCloth = litMaterial({ side: THREE.DoubleSide });
  {
    const base = matCloth.onBeforeCompile;
    matCloth.onBeforeCompile = (s) => {
      base(s);
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float sway;")
        .replace("vBaked = baked;", `vBaked = baked;
          float wv = sin(uTime * 3.1 + position.x * 1.3 + position.y * 1.9 + position.z * 1.1);
          transformed.x += wv * sway * .32; transformed.z += cos(uTime * 2.3 + position.y * 2.2 + position.x) * sway * .32;`);
    };
    matCloth.customProgramCacheKey = () => "vale-cloth";
  }

  const linear = (hex) => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(5)},${c.g.toFixed(5)},${c.b.toFixed(5)})`; };
  const MOON = new THREE.Vector3(0.36, 0.4, -0.84).normalize();
  const GLSL_NOISE = `
    float h21(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
    float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }`;
  const GLSL_SKY = `
    const vec3 MOON = vec3(${MOON.x.toFixed(5)},${MOON.y.toFixed(5)},${MOON.z.toFixed(5)});
    vec3 skyColor(vec3 d){
      float h = clamp(d.y, 0., 1.);
      vec3 c = mix(${linear(0x51407f)}, ${linear(0x2b3278)}, smoothstep(.02, .2, h));
      c = mix(c, ${linear(0x11163f)}, smoothstep(.16, .62, h));
      float az = max(dot(normalize(d.xz + 1e-5), normalize(vec2(-.86, -.5))), 0.);
      c += ${linear(0xff7a4a)} * (.10 + .75 * az * az) * exp(-h * 8.5);
      c += ${linear(0xd05a8a)} * (.06 + .30 * az) * exp(-h * 4.2);
      float m = max(dot(d, MOON), 0.);
      c += ${linear(0x9fb4ff)} * (pow(m, 380.) * .5 + pow(m, 34.) * .13);
      return c;
    }`;

  function shader(o) {
    const u = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]);
    u.uTime = uTime;
    Object.assign(u, o.uniforms || {});
    return new THREE.ShaderMaterial({ fog: true, ...o, uniforms: u });
  }
  // Shared fragment tail for additive or alpha effects: fade by fog, never tint.
  const GLSL_FOGFADE = `
    float fogFade(){
      #ifdef USE_FOG
        #ifdef FOG_EXP2
          return exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
        #else
          return 1. - smoothstep(fogNear, fogFar, vFogDepth);
        #endif
      #else
        return 1.;
      #endif
    }`;

  // ---- Sky, stars, moon, light rig ---------------------------------------
  if (!scene.fog) scene.fog = new THREE.FogExp2(0x2c2c63, 0.0062);
  if (!scene.background) scene.background = new THREE.Color(0x181c4a);

  // Drawn at infinity from the camera position, independent of camera.far.
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uTime },
    vertexShader: `varying vec3 vD; void main(){ vD = position;
      vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = vec4(p.xy, p.w * .99999, p.w); }`,
    fragmentShader: `varying vec3 vD; uniform float uTime; ${GLSL_NOISE} ${GLSL_SKY}
      void main(){
        vec3 d = normalize(vD); vec3 c = skyColor(d);
        float m = dot(d, MOON);
        vec2 cr = (d.xy - MOON.xy) * 46.;
        vec3 face = ${linear(0xfff1d2)} * (1.15 - .32 * n2(cr * 1.3 + 3.) - .18 * n2(cr * 3.1));
        c = mix(c, face, smoothstep(.99845, .99868, m));
        vec2 q = d.xz / (d.y + .22);
        float cl = n2(q * vec2(1.5, 4.) + uTime * .006) * .6 + n2(q * vec2(3.4, 9.) - uTime * .008) * .4;
        cl = smoothstep(.5, .86, cl) * smoothstep(.03, .16, d.y) * (1. - smoothstep(.25, .75, d.y));
        c = mix(c, c * .55 + ${linear(0x8a6ab0)} * .2 + ${linear(0xb9c6ff)} * pow(max(m, 0.), 14.) * .3, cl * .7);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  root.add(sky);
  {
    const n = 1100, pos = new Float32Array(n * 3), dat = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const y = 0.06 + 0.94 * Math.pow(rnd(), 1.2), a = rnd() * TAU, r = Math.sqrt(1 - y * y);
      pos.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
      dat.set([1.2 + Math.pow(rnd(), 5) * 3.2, rnd() * 30], i * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("dat", new THREE.BufferAttribute(dat, 2));
    const stars = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime },
      vertexShader: `attribute vec2 dat; uniform float uTime; varying float vA; void main(){
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = vec4(p.xy, p.w * .99998, p.w);
        vA = (.55 + .45 * sin(uTime * 1.6 + dat.y * 7.)) * smoothstep(.04, .3, position.y); gl_PointSize = dat.x * 1.5; }`,
      fragmentShader: `varying float vA; void main(){ float r = length(gl_PointCoord - .5) * 2.;
        gl_FragColor = vec4(.86, .9, 1., vA * (1. - smoothstep(.1, 1., r))); }`,
    }));
    stars.frustumCulled = false;
    stars.renderOrder = -99;
    root.add(stars);
  }
  // Only add global lights if the integrator has not already lit the scene.
  let hasLight = false;
  scene.traverse((o) => { if (o.isLight) hasLight = true; });
  if (!hasLight) {
    root.add(new THREE.HemisphereLight(0x8fa0ff, 0x4a3a5c, 2.3));
    const moon = new THREE.DirectionalLight(0xa9bcff, 2.1);
    moon.position.copy(MOON).multiplyScalar(200);
    root.add(moon);
    const duskFill = new THREE.DirectionalLight(0xff9a78, 0.55);
    duskFill.position.set(-160, 60, 60);
    root.add(duskFill);
  }
  const pointLight = (parent, x, y, z, c, i, dist) => {
    const l = new THREE.PointLight(c, i, dist, 1.5);
    l.position.set(x, y, z);
    parent.add(l);
    return l;
  };

  // ---- Mountains: three hazy layers --------------------------------------
  {
    const pos = [], cols = [], hz = col(0x4b4384), c = new THREE.Color();
    const layers = [
      { r: 236, h: 40, base: 0x20264f, snow: 0, f: 5.0, haze: 0.5 },
      { r: 300, h: 78, base: 0x2f3570, snow: 0.0, f: 3.6, haze: 0.62 },
      { r: 380, h: 128, base: 0x474a8e, snow: 1, f: 2.8, haze: 0.75 },
    ];
    layers.forEach((L, li) => {
      const N = 168, R = 7;
      const P = (i, j) => {
        const a = ((i % N) / N) * TAU, t = j / R, ca = Math.cos(a), sa = Math.sin(a);
        const px = ca * L.f + 40 + li * 17, pz = sa * L.f + 20;
        const ridge = 1 - Math.abs(noise(px * 1.6, pz * 1.6) * 2 - 1);
        const peak = 0.34 + 0.46 * ridge + 0.32 * fbm(px * 3.2, pz * 3.2);
        const jit = (hash(i % N, j + li * 20) - 0.5) * (j === 0 ? 0 : 1);
        const rad = L.r + t * 46 + jit * 13;
        return [ca * rad * 1.12, t * L.h * peak * 1.12 + jit * L.h * 0.055 - 4, sa * rad];
      };
      for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) {
        const q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)];
        for (const tri of [[0, 1, 2], [0, 2, 3]]) {
          _a.fromArray(q[tri[0]]); _b.fromArray(q[tri[1]]); _c.fromArray(q[tri[2]]);
          _n.subVectors(_b, _a).cross(_p.subVectors(_c, _a)).normalize();
          if (_n.y < 0) _n.negate();
          const lit = 0.74 + 0.55 * Math.max(0, _n.dot(MOON)) + 0.22 * Math.max(0, -_n.x);
          for (const v of [_a, _b, _c]) {
            c.copy(col(L.base)).multiplyScalar(lit);
            if (L.snow) c.lerp(col(0xb9c4f2), smooth(56, 84, v.y + (hash(i, j) - 0.5) * 16) * 0.75 * (lit - 0.35));
            c.lerp(hz, (1 - smooth(-4, L.h * 0.62, v.y)) * L.haze);
            pos.push(v.x, v.y, v.z);
            cols.push(c.r, c.g, c.b);
          }
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
    // Clamp depth so a short camera.far cannot slice the peaks off.
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace("#include <project_vertex>",
        "#include <project_vertex>\ngl_Position.z = min(gl_Position.z, gl_Position.w * .99997);");
    };
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    root.add(mesh);
  }

  // ---- Plaza and night market --------------------------------------------
  const flags = { pos: [], nor: [], col: [], sway: [] };
  // Cloth panel from top-left corner; u is across, v is down. Hem moves most.
  function cloth(x, y, z, ux, uz, w, h, hex, hex2) {
    const nx = 3, ny = 5;
    const P = (i, j) => [x + ux * w * (i / nx), y - h * (j / ny), z + uz * w * (i / nx), (j / ny) * 0.8 + (i / nx) * 0.25];
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const q = [P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j)], c = col(hex2 && (j === 1 || j === 3) && i === 1 ? hex2 : hex);
      for (const k of [0, 1, 2, 0, 2, 3]) {
        flags.pos.push(q[k][0], q[k][1], q[k][2]);
        flags.nor.push(-uz, 0.2, ux);
        flags.col.push(c.r, c.g, c.b);
        flags.sway.push(q[k][3]);
      }
    }
  }
  function nobori(x, z, ry, c, c2 = 0xfff0d0) {
    const k = kit(x, 0, z, ry);
    k.cyl(0, 2.3, 0, 0.06, 4.6, WOOD_D, { n: 5 }).beam(0, 4.4, 0, 1, 4.4, 0, 0.05, WOOD_D);
    cloth(x + Math.cos(ry) * 0.08, 4.35, z - Math.sin(ry) * 0.08, Math.cos(ry), -Math.sin(ry), 0.85, 3.1, c, c2);
  }
  // Sagging cord; calls at(x,y,z,i) for each interior knot.
  function cord(a, b, sag, n, at) {
    let px = a[0], py = a[1], pz = a[2];
    for (let i = 1; i <= n; i++) {
      const t = i / n, x = lerp(a[0], b[0], t), z = lerp(a[2], b[2], t), y = lerp(a[1], b[1], t) - sag * 4 * t * (1 - t);
      strings.push(px, py, pz, x, y, z);
      if (at && i < n) at(x, y, z, i);
      px = x; py = y; pz = z;
    }
  }

  {
    const k = kit(PLAZA.x, 0, PLAZA.z);
    // Cobbled rings with a mosaic band
    const tones = [0x8f8478, 0x9c9082, 0x857b78, 0xa39583, 0x7e7784], mosaic = [0xc94f4f, 0xe08a3c, 0xd4b13c, 0x4f9d69, 0x3f7d8c, 0x7d5ba6];
    let ring = 0;
    for (let r = 2.6; r < PLAZA.r - 0.1; r += 0.92, ring++) {
      const n = Math.round((TAU * r) / 1.15), off = ring * 0.37, r1 = Math.min(r + 0.86, PLAZA.r), band = ring === 9;
      for (let i = 0; i < n; i++) {
        const a0 = ((i + 0.03) / n) * TAU + off, a1 = ((i + 0.96) / n) * TAU + off, y = 0.045 + rnd() * 0.02;
        const p = (rad, a) => [Math.cos(a) * rad, y, Math.sin(a) * rad];
        k.quad([p(r, a0), p(r, a1), p(r1, a1), p(r1, a0)], band ? mosaic[i % 6] : pick(tones), rr(0.86, 1.08), [0, -5, 0]);
      }
    }
    k.cyl(0, -0.08, 0, PLAZA.r + 0.35, 0.2, STONE_D, { n: 48 });

    // Tiered fountain; the festival mast rises from its heart
    k.cyl(0, 0.3, 0, 3, 0.6, STONE, { n: 16 }).cyl(0, 0.64, 0, 3.15, 0.14, 0xaaa4ac, { n: 16 });
    k.cyl(0, 0.7, 0, 2.7, 0.05, 0x3f86a8, { n: 16, e: 0.8 });
    k.cyl(0, 1, 0, 0.55, 1.3, STONE, { n: 8 }).cyl(0, 1.7, 0, 1.5, 0.22, STONE, { n: 12 }).cyl(0, 1.83, 0, 1.32, 0.05, 0x5aa6c4, { n: 12, e: 0.9 });
    k.cyl(0, 2.4, 0, 0.36, 1.3, STONE, { n: 8 });
    solid(PLAZA.x, PLAZA.z, 3.3);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.2;
      k.box(Math.cos(a) * 2.93, 0.84, Math.sin(a) * 2.93, 0.26, 0.28, 0.26, i % 2 ? AMBER : CREAM, { e: 1.8, ry: -a });
      k.halo(Math.cos(a) * 2.93, 0.92, Math.sin(a) * 2.93, 1.7, GOLD, 0.5);
    }
    k.lamp(0, 2.6, 0, 9, GOLD, 0.9);
    k.cyl(0, 7, 0, 0.2, 11, VERMILION, { n: 8, top: 0.6 });
    k.cone(0, 12.9, 0, 0.4, 1, 0xe0a63c, { n: 6 });
    // Great crown lantern with a ring of six below
    k.lantern(0, 9.9, 0, 2.7, GOLD, 1.8);
    halo(PLAZA.x, 9.9, PLAZA.z, 15, AMBER, 0.24, { flick: 0.05 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      k.beam(0, 7.7, 0, Math.cos(a) * 1.7, 7.7, Math.sin(a) * 1.7, 0.09, WOOD_D);
      k.lantern(Math.cos(a) * 1.7, 7.05, Math.sin(a) * 1.7, 1.05, i % 2 ? RED : CREAM, 0.7);
    }

    // Festival canopy: 14 radial strings plus two hoops
    const N = 14, palette = [GOLD, AMBER, RED, CREAM, GOLD, PINK, AMBER, TEAL], poles = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU + 0.12, x = PLAZA.x + Math.cos(a) * PLAZA.r, z = PLAZA.z + Math.sin(a) * PLAZA.r;
      poles.push([x, 6.3, z]);
      const q = kit(x, 0, z, -a);
      q.cyl(0, 3.25, 0, 0.13, 6.5, WOOD_D, { n: 6 }).cyl(0, 0.25, 0, 0.3, 0.5, STONE_D, { n: 6 }).ball(0, 6.65, 0, 0.36, 0.36, 0.36, 0xe0a63c, { d: 0 });
      q.beam(0, 4.3, 0, -0.95, 4.3, 0, 0.08, WOOD_D).lantern(-0.9, 3.75, 0, 0.92, i % 3 ? GOLD : RED);
      solid(x, z, 0.35);
      placed.push({ x, z, r: 0.8 });
      cord([PLAZA.x, 11.6, PLAZA.z], poles[i], 1.5, 11, (px, py, pz, j) => {
        if (j < 2) return;
        if (j % 2) lantern(px, py - 0.42, pz, j > 7 ? 0.82 : 0.68, palette[(i * 3 + j) % 8], 0.5);
        else halo(px, py, pz, 0.95, CREAM, 0.85, { flick: 0.3 });
      });
    }
    for (let i = 0; i < N; i++) {
      const p = poles[i], q = poles[(i + 1) % N];
      cord(p, q, 0.75, 8, (x, y, z, j) => {
        if (j === 4 || j === 2 || j === 6) lantern(x, y - 0.36, z, 0.6, palette[(i + j) % 8], 0.4);
        else halo(x, y, z, 0.9, CREAM, 0.8, { flick: 0.3 });
      });
      const mid = (s) => [lerp(PLAZA.x, s[0], 0.55), 7.55, lerp(PLAZA.z, s[2], 0.55)];
      cord(mid(p), mid(q), 0.35, 4, (x, y, z) => halo(x, y, z, 0.9, i % 2 ? CREAM : PINK, 0.75, { flick: 0.3 }));
    }
    pointLight(root, PLAZA.x, 6.5, PLAZA.z, 0xffa84c, 55, 42);
    pointLight(root, PLAZA.x + 3, 3, PLAZA.z + 11, 0xff8a3c, 20, 22);
  }

  function stall(deg, c, i) {
    const a = (deg * Math.PI) / 180, x = PLAZA.x + Math.cos(a) * 12.2, z = PLAZA.z + Math.sin(a) * 12.2;
    const ry = Math.atan2(PLAZA.x - x, PLAZA.z - z), k = kit(x, 0, z, ry), w = 4.1, d = 2.3;
    for (const sx of [-1, 1]) {
      k.box(sx * w / 2, 1.5, d / 2, 0.14, 3, 0.14, WOOD_D).box(sx * w / 2, 1.75, -d / 2, 0.14, 3.5, 0.14, WOOD_D);
      k.lantern(sx * w * 0.42, 2.18, d / 2 + 0.55, 0.66, sx > 0 ? RED : GOLD, 0.7);
    }
    // Counter with plank front, lit back wall, shelves
    k.box(0, 0.5, d / 2 - 0.25, w, 1, 0.75, WOOD).box(0, 1.04, d / 2 - 0.2, w + 0.2, 0.1, 0.95, WOOD_L);
    for (let j = 0; j < 9; j++) k.box(-w / 2 + 0.25 + j * 0.45, 0.5, d / 2 + 0.14, 0.38, 0.84, 0.04, j % 2 ? 0x7d5236 : 0x8e6040);
    k.box(0, 1.7, -d / 2, w, 2.6, 0.08, 0xb87a48);
    k.box(0, 2.62, -d / 2 + 0.08, w * 0.86, 0.32, 0.05, 0xffc36a, { e: 1.5 });
    k.box(0, 1.75, -d / 2 + 0.25, w * 0.9, 0.07, 0.4, WOOD_L);
    // Striped awning and scalloped valance
    const n = 9, sw = (w + 0.9) / n;
    for (let j = 0; j < n; j++) {
      const sx = -(w + 0.9) / 2 + (j + 0.5) * sw, hue = j % 2 ? 0xfff0d6 : c;
      k.beam(sx, 3.62, -d / 2 - 0.3, sx, 2.78, d / 2 + 0.85, 0.07, hue, { w: sw, g: 0 });
      k.box(sx, 2.62, d / 2 + 0.86, sw, 0.3, 0.05, hue, { g: 0.1 });
      k.cyl(sx, 2.47, d / 2 + 0.86, sw / 2, 0.05, hue, { rx: Math.PI / 2, n: 8, g: 0 });
    }
    // Goods heaped in trays
    const goods = [[0xff8a3a, 0xffb84a], [0xe04a3a, 0xff7a5a], [0x8fc45a, 0xc8e07a], [0xffd86a, 0xfff0b0], [0xe88ab0, 0xffc0d8]];
    for (let t = 0; t < 4; t++) {
      const tx = -w / 2 + 0.55 + t * (w - 1.1) / 3, set = goods[(t + i) % 5];
      k.box(tx, 1.14, d / 2 - 0.2, 0.85, 0.12, 0.72, WOOD_D);
      for (let g = 0; g < 9; g++) {
        const s = rr(0.2, 0.28);
        k.ball(tx + ((g % 3) - 1) * 0.24 + rr(-0.03, 0.03), 1.28 + (g === 4 ? 0.16 : rr(0, 0.05)), d / 2 - 0.2 + (Math.floor(g / 3) - 1) * 0.21, s, s, s, pick(set), { d: 0 });
      }
      k.cyl(tx, 1.96, -d / 2 + 0.25, 0.13, rr(0.3, 0.46), pick(set), { n: 6 });
    }
    k.lamp(0, 2.2, 0.3, 6.5, 0xffb050, 1.4).halo(0, 2.1, 0.7, 4.8, 0xff9a40, 0.24);
    if (i % 2) k.crate(w / 2 + 0.7, 0, -0.4, 0.8, 0.3).crate(w / 2 + 0.65, 0.8, -0.4, 0.55, 0.9);
    else k.barrel(-w / 2 - 0.6, 0, -0.2, 1.05).barrel(-w / 2 - 0.5, 0, -1, 0.9);
    solid(x, z, 1.65);
    const tx = Math.cos(ry) * 1.35, tz = -Math.sin(ry) * 1.35;
    solid(x + tx, z + tz, 1.3); solid(x - tx, z - tz, 1.3);
    placed.push({ x, z, r: 3 });
  }
  [52, 73, 112, 134, 180, 202, 224, 246, 302, 328].forEach((deg, i) =>
    stall(deg, [0xd0453f, 0x3f7d8c, 0xe08a3c, 0x7d5ba6, 0x4f9d69, 0xd4a72c][i % 6], i));

  // ---- Houses -------------------------------------------------------------
  const ROOFS = [0x4d5788, 0x7a4452, 0x5d4a78, 0x3f6673, 0x8a4f3c, 0x47506e];
  function house(x, z, ry, o = {}) {
    const w = o.w || rr(6.2, 8.4), d = o.d || rr(5.2, 6.4), h = 2.9, tall = o.tall ?? rnd() < 0.42, rc = o.roof || pick(ROOFS);
    const k = kit(x, 0, z, ry), wall = pick([PLASTER, 0xdcc29c, 0xd9cdbd, 0xcfae8c]), F = d / 2;
    k.box(0, 0.2, 0, w + 0.5, 0.4, d + 0.5, STONE_D).box(0, 0.4 + h / 2, 0, w, h, d, wall);
    k.box(0, 0.75, 0, w + 0.08, 0.7, d + 0.08, WOOD);
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(a * w / 2, 0.4 + h / 2, b * F, 0.28, h, 0.28, WOOD_D);
    k.box(0, h + 0.3, 0, w + 0.14, 0.24, d + 0.14, WOOD_D);
    for (const u of [-0.17, 0.17]) k.box(u * w, 0.4 + h / 2, F + 0.03, 0.18, h, 0.12, WOOD_D);
    // Door, noren curtain, step, veranda
    k.box(0, 1.45, F + 0.03, 1.6, 2.1, 0.1, WOOD_D).box(0, 1.35, F + 0.09, 1.3, 1.85, 0.05, 0xffa948, { e: 1.15, g: 0.4 });
    for (const u of [-0.33, 0, 0.33]) k.box(u, 2.15, F + 0.17, 0.3, 0.62, 0.04, o.noren || (x > 0 ? 0x35508c : 0xb03a30));
    k.box(0, 0.12, F + 0.75, 2.2, 0.24, 0.9, STONE).box(0, 0.36, F + 0.35, w, 0.1, 0.6, WOOD_L);
    const ww = Math.min(1.9, w * 0.26);
    k.window(-w * 0.335, 1.9, F + 0.04, ww, 1.25).window(w * 0.335, 1.9, F + 0.04, ww, 1.25);
    k.window(w / 2 + 0.04, 1.9, 0, 1.7, 1.15, Math.PI / 2, WINDOW, 0.7).window(-w / 2 - 0.04, 1.9, 0, 1.7, 1.15, -Math.PI / 2, WINDOW, 0.7);
    k.window(0, 1.9, -F - 0.04, 2.1, 1.1, Math.PI, WINDOW, 0.7);
    let ty = h + 0.42;
    if (tall) {
      const uw = w * 0.74, ud = d * 0.72, uh = 2.1;
      k.roof(0, ty, 0, w + 2, d + 2, 1.15, rc, { ridge: uw * 0.9, curve: 1.2 });
      ty += 0.75;
      k.box(0, ty + uh / 2, 0, uw, uh, ud, wall).box(0, ty + uh, 0, uw + 0.12, 0.2, ud + 0.12, WOOD_D);
      for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(a * uw / 2, ty + uh / 2, b * ud / 2, 0.22, uh, 0.22, WOOD_D);
      k.window(-uw * 0.25, ty + 1.2, ud / 2 + 0.03, uw * 0.36, 0.95, 0, 0xffc060, 0.6).window(uw * 0.25, ty + 1.2, ud / 2 + 0.03, uw * 0.36, 0.95, 0, 0xffc060, 0.6);
      k.window(0, ty + 1.2, -ud / 2 - 0.03, uw * 0.5, 0.95, Math.PI, WINDOW, 0.5);
      for (const s of [-1, 1]) k.window(s * (uw / 2 + 0.03), ty + 1.2, 0, 1.3, 0.9, s * Math.PI / 2, WINDOW, 0.4);
      ty += uh + 0.1;
      k.roof(0, ty, 0, uw + 1.9, ud + 1.9, 1.9, rc);
    } else k.roof(0, ty, 0, w + 1.9, d + 1.9, 2.5, rc);
    k.lantern(-1.25, 2.35, F + 0.75, 0.66, RED, 0.8).lantern(1.25, 2.35, F + 0.75, 0.66, GOLD, 0.8);
    if (rnd() < 0.7) {
      const cx = w * 0.24, top = ty + (tall ? 2 : 2.4);
      k.box(cx, top - 0.5, -d * 0.12, 0.7, 2, 0.7, STONE_D).box(cx, top + 0.5, -d * 0.12, 0.88, 0.2, 0.88, STONE);
      const p = k.world(cx, top + 0.8, -d * 0.12), px = p.x, py = p.y, pz = p.z;
      for (let i = 0; i < 4; i++) mist(px, py, pz, 2.4, 0x8f8cc0, 0.2, { rise: 7, speed: 0.09 });
    }
    // Clutter by the walls
    if (rnd() < 0.6) k.barrel(w / 2 + 0.6, 0, F * 0.5).barrel(w / 2 + 0.55, 0, F * 0.5 - 0.95, 0.85);
    if (rnd() < 0.6) k.crate(-w / 2 - 0.65, 0, F * 0.4, 0.85, 0.2).crate(-w / 2 - 0.65, 0, F * 0.4 - 1, 0.7, 0.6);
    for (const s of [-1, 1]) {
      k.box(s * w * 0.335, 1.12, F + 0.3, ww, 0.24, 0.34, WOOD_L);
      for (let i = 0; i < 5; i++) k.ball(s * w * 0.335 + (i - 2) * ww * 0.2, 1.34, F + 0.32, 0.28, 0.26, 0.28, pick([0xe86a7a, 0xffc05a, 0xf4a8c8, 0x6a9a50]), { d: 0 });
    }
    const off = Math.max(0, (w - d) / 2) + 0.7, r = d / 2 + 0.25;
    solid(x + Math.cos(ry) * off, z - Math.sin(ry) * off, r);
    solid(x - Math.cos(ry) * off, z + Math.sin(ry) * off, r);
    placed.push({ x, z, r: Math.hypot(w, d) / 2 + 0.9 });
  }

  const reserved = [
    [PLAZA.x, PLAZA.z, 17.5], [100, -82, 24], [100, -101, 24], [104, 4, 23], [122, 8, 20], [-66, 74, 8.5], [-4, -90, 16],
    [80, 65, 17], [-116, -78, 9], [BRIDGE.x0, -40, 7], [BRIDGE.x1 + 2, -40, 7], [-61, 44, 6],
    // Quest lanterns, shrines, checkpoints and spawn stay clear
    [-35, 26, 3], [35, -55, 3], [-58, -55, 3], [29, 27, 3], [-8, 46, 3],
    [15, -85, 5], [-130, -94, 6], [-104, 91, 5], [46, 80, 5], [125, -84, 5],
  ];
  const clearSpot = (x, z, r, roadPad = 2.6) => {
    if (Math.abs(x) > 166 - r || Math.abs(z) > 121 - r) return false;
    if (riverDist(x, z) < 6.2 + r || lakeIn(x, z) > -1.2 - r || inTerrace(x, z, r)) return false;
    if (Math.abs(z - TRACK_Z) < 3 + r && x > 50) return false;
    if (roadDist(x, z) < roadPad + r) return false;
    for (const q of reserved) if (Math.hypot(x - q[0], z - q[1]) < q[2] + r) return false;
    for (const q of placed) if (Math.hypot(x - q.x, z - q.z) < q.r + r) return false;
    return true;
  };

  // Village rings around the market, then homes facing the lanes.
  for (const [rad, n, off] of [[23.5, 16, 0.1], [34, 22, 0.25], [45, 26, 0.05]]) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + off, x = PLAZA.x + Math.cos(a) * (rad + rr(-1, 1)), z = PLAZA.z + Math.sin(a) * (rad + rr(-1, 1));
      if (clearSpot(x, z, 4.7)) house(x, z, Math.atan2(PLAZA.x - x, PLAZA.z - z) + rr(-0.12, 0.12));
    }
  }
  roadPts.forEach((pts, ri) => {
    if (ri === 3 || ri === 8) return;
    for (let i = 4; i < pts.length - 3; i += 5) for (const s of [-1, 1]) {
      if (rnd() > 0.5) continue;
      const [x, z] = pts[i], dx = pts[i + 1][0] - x, dz = pts[i + 1][1] - z, l = Math.hypot(dx, dz);
      const nx = (-dz / l) * s, nz = (dx / l) * s, px = x + nx * 8.6, pz = z + nz * 8.6;
      if (clearSpot(px, pz, 4.5, 2.4)) house(px, pz, Math.atan2(-nx, -nz) + rr(-0.1, 0.1));
    }
  });
  for (const [x, z, t] of [[-46, 46, 104], [-48, 60, -90], [-52, 86, 180], [-127, -66, 120], [72, -18, 20], [120, -16, -10], [138, -10, 0], [78, -60, 10], [120, -62, -40]]) {
    if (clearSpot(x, z, 4.5, 2.4)) house(x, z, (t * Math.PI) / 180);
  }

  // ---- Harbour ------------------------------------------------------------
  {
    const k = kit(DOCK.x1, 0, DOCK.z), len = DOCK.x1 - DOCK.x0;
    for (let i = 0; i < len / 0.62; i++) k.box(-i * 0.62 - 0.3, -0.05, rr(-0.05, 0.05), 0.55, 0.14, DOCK.hw * 2, pick([WOOD_L, 0x85583a, 0x7a5238]));
    for (let x = 1.5; x < len; x += 4.6) for (const s of [-1, 1]) {
      k.cyl(-x, -0.9, s * (DOCK.hw + 0.05), 0.19, 4, WOOD_D, { n: 6 }).cyl(-x, 1.13, s * (DOCK.hw + 0.05), 0.24, 0.1, 0xb5a58c, { n: 6 });
      if (x + 4.6 < len) cord([DOCK.x1 - x, 0.95, DOCK.z + s * 2.45], [DOCK.x1 - x - 4.6, 0.95, DOCK.z + s * 2.45], 0.3, 6);
    }
    for (let x = 4; x < len; x += 6) {
      const s = Math.round(x / 6) % 2 ? 1 : -1;
      k.cyl(-x, 1.6, s * 2.5, 0.09, 3.2, WOOD_D, { n: 6 }).beam(-x, 3.1, s * 2.5, -x, 3.1, s * 1.7, 0.08, WOOD_D).lantern(-x, 2.6, s * 1.75, 0.95, s > 0 ? GOLD : AMBER, 1.1);
    }
    k.crate(-len + 1.2, 0, 1.4, 0.9, 0.2).crate(-len + 1.3, 0.9, 1.4, 0.6, 0.7).barrel(-len + 2.4, 0, 1.6);
    for (let x = DOCK.x0 + 0.3; x < -65; x += 1.5) { solid(x, DOCK.z - 3.1, 0.75); solid(x, DOCK.z + 3.1, 0.75); }
    for (const z of [-2, 0, 2]) solid(DOCK.x0 - 0.6, DOCK.z + z, 1);
    // Quay clutter, net rack and a fishmonger lantern row
    const q = kit(-59, 0, 48);
    q.crate(0, 0, 0, 1, 0.1).crate(1.2, 0, 0.2, 0.9, 0.4).crate(0.5, 1, 0, 0.8, 0.3).barrel(-0.4, 0, 1.4, 1.1).barrel(0.6, 0, 1.6);
    solid(-58.5, 48.4, 1.4);
    placed.push({ x: -58.5, z: 48.4, r: 2 });
    cord([-60, 4.6, 40.6], [-60, 4.6, 47.5], 0.6, 8, (x, y, z, i) => lantern(x, y - 0.35, z, 0.62, i % 2 ? RED : GOLD, 0.5));
    for (const z of [40.6, 47.5]) { kit(-60, 0, z).cyl(0, 2.4, 0, 0.12, 4.8, WOOD_D, { n: 6 }); solid(-60, z, 0.3); }
    nobori(-55.4, 45, 0.5, 0x2f5f94);
    nobori(-55.2, 36.6, 0.5, 0xc23c30);
    pointLight(root, -66, 4, 44, 0xffa24a, 42, 30);
    solid(LAKE.x, LAKE.z, 29);
  }

  // Boats bob in update(); each is one small merged mesh group.
  const boats = [];
  const spriteTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(0.18, "rgba(255,255,255,.62)");
    r.addColorStop(0.45, "rgba(255,255,255,.18)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const glowMat = (c, o = 0.8) => new THREE.SpriteMaterial({ map: spriteTex, color: c, opacity: o, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const glowSprite = (parent, x, y, z, s, mat) => {
    const sp = new THREE.Sprite(mat);
    sp.position.set(x, y, z);
    sp.scale.setScalar(s);
    parent.add(sp);
    return sp;
  };
  const matBoatGlow = glowMat(0xffa640, 0.75);
  // Turns a private batch into child meshes of `group` (baking at the group's position).
  function finish(batch, group) {
    group.updateMatrixWorld(true);
    for (const { g, emissive } of batch.geometries()) {
      if (!emissive) g.userData.bakeAt = group.matrixWorld.clone();
      const m = new THREE.Mesh(g, emissive ? matEmissive : matSolid);
      group.add(m);
      if (!emissive) bakeQueue.push(m.geometry);
    }
  }
  const bakeQueue = [];
  function boat(x, z, ry, c, s = 1) {
    const g = new THREE.Group(), b = new Batch(0), k = new Kit(b), n = 8;
    const hw = (u) => 1.05 * Math.pow(1 - u * u, 0.55) + 0.05, sheer = (u) => 0.55 + 0.75 * Math.pow(Math.abs(u), 3);
    for (let i = 0; i < n; i++) {
      const u0 = -1 + (2 * i) / n, u1 = -1 + (2 * (i + 1)) / n;
      for (const sd of [-1, 1]) {
        const a = [u0 * 3.3, sheer(u0), sd * hw(u0)], e = [u1 * 3.3, sheer(u1), sd * hw(u1)];
        const a2 = [u0 * 2.9, -0.3, sd * hw(u0) * 0.55], e2 = [u1 * 2.9, -0.3, sd * hw(u1) * 0.55];
        const m = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 0.06, (p[2] + q[2]) / 2 * 1.04];
        k.quad([a, e, m(e, e2), m(a, a2)], c, 1, [0, 0.2, 0]);
        k.quad([m(a, a2), m(e, e2), e2, a2], WOOD, 0.8, [0, 0.2, 0]);
        k.beam(a[0], a[1], a[2], e[0], e[1], e[2], 0.12, 0xe8d2a8);
      }
    }
    k.box(0, 0.1, 0, 4.6, 0.08, 1.4, WOOD_L).box(-1.7, 0.42, 0, 0.4, 0.1, 1.7, WOOD_L);
    for (const px of [0.2, 1.8]) for (const pz of [-0.7, 0.7]) k.box(px, 1.05, pz, 0.08, 1.9, 0.08, WOOD_D);
    k.roof(1, 1.95, 0, 2.6, 2.1, 0.5, 0x5a4a6e, { ridge: 1.7, lift: 0.12 });
    k.box(1, 0.95, 0, 1.3, 0.6, 1.1, 0xffb04a, { e: 0.95 });
    k.cyl(-2.8, 1.5, 0, 0.05, 1.5, WOOD_D, { n: 5 }).ball(-2.8, 2.05, 0, 0.46, 0.56, 0.46, GOLD, { e: 2 }).ball(-0.3, 1.62, 0, 0.36, 0.44, 0.36, RED, { e: 2 });
    g.position.set(x, WATER_Y + 0.12, z);
    g.rotation.y = ry;
    g.scale.setScalar(s);
    finish(b, g);
    glowSprite(g, -2.8, 2.05, 0, 3.6, matBoatGlow);
    glowSprite(g, -0.3, 1.5, 0, 3, matBoatGlow);
    lamp(x, 1.4, z, 6, GOLD, 1);
    root.add(g);
    boats.push({ g, ry, p: rnd() * 10 });
  }
  boat(-94, 36, 0.35, 0xc94f4f); boat(-106, 65, -0.7, 0x3f7d8c); boat(-80, 55, 1.1, 0xe08a3c);
  boat(-77, 47.6, 0.05, 0x5e8f5a, 0.85); boat(-122, 44, 2.4, 0xb8506a); boat(-134, 60, 0.5, 0xd8a53c, 0.9);

  // ---- Lighthouse ---------------------------------------------------------
  const beam = new THREE.Group();
  {
    const k = kit(-66, 0, 74);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      k.ball(Math.cos(a) * 4.2, 0.25, Math.sin(a) * 4.2, rr(1.6, 2.6), rr(1.1, 2), rr(1.6, 2.6), pick([STONE_D, 0x6c6a80, 0x4d5068]), { d: 0, j: 0.3 });
    }
    k.cyl(0, 0.7, 0, 4, 1.4, STONE, { n: 12 });
    const R = (y) => lerp(2.9, 1.75, (y - 1.4) / 18);
    for (let i = 0; i < 6; i++) {
      const y0 = 1.4 + i * 3;
      k.cyl(0, y0 + 1.5, 0, R(y0), 3, i % 2 ? 0xc23c30 : 0xf2e6d2, { n: 16, top: R(y0 + 3) / R(y0), g: 0.12 });
    }
    for (let i = 0; i < 5; i++) {
      const y = 4 + i * 3.2, a = i * 1.25 + 0.5, r = R(y);
      k.window(Math.sin(a) * r, y, Math.cos(a) * r, 0.65, 1.05, a, WINDOW, 0.4);
    }
    k.box(0, 2.6, 2.75, 1.4, 2.4, 0.4, WOOD_D).box(0, 2.5, 2.98, 1.05, 2, 0.06, 0xffa948, { e: 1.2 });
    k.cyl(0, 19.55, 0, 2.9, 0.35, INK, { n: 16 }).cyl(0, 19.1, 0, 1.8, 0.6, STONE_D, { n: 16, top: 1.5 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU, b = ((i + 1) / 16) * TAU;
      k.box(Math.cos(a) * 2.75, 20.2, Math.sin(a) * 2.75, 0.07, 1, 0.07, INK);
      for (const y of [20.2, 20.7]) k.beam(Math.cos(a) * 2.75, y, Math.sin(a) * 2.75, Math.cos(b) * 2.75, y, Math.sin(b) * 2.75, 0.07, INK);
    }
    k.cyl(0, 21, 0, 1.35, 2.5, 0xffd68a, { n: 12, e: 2 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.box(Math.cos(a) * 1.4, 21, Math.sin(a) * 1.4, 0.1, 2.5, 0.1, INK); }
    k.cone(0, 23.1, 0, 2.1, 1.8, 0xc23c30, { n: 12 }).ball(0, 24.2, 0, 0.5, 0.5, 0.5, 0xe0a63c, { d: 0 }).cyl(0, 24.8, 0, 0.05, 1.2, INK, { n: 4 });
    k.halo(0, 21, 0, 13, 0xffc870, 0.75, { flick: 0.03 }).halo(0, 21, 0, 30, 0xff9a50, 0.22, { flick: 0.02 });
    k.lamp(0, 21, 0, 14, 0xffd080, 1.5);
    k.toro(3.4, 0, 5.2, 1.1).toro(-3.4, 0, 5.2, 1.1);
    k.lantern(-1.2, 3.6, 3.2, 0.8, RED).lantern(1.2, 3.6, 3.2, 0.8, GOLD);
    solid(-66, 74, 5);
    // Beam: soft additive cones, brightest at the lamp and in the core
    const len = 105, cone = new THREE.CylinderGeometry(9, 0.7, len, 28, 12, true);
    cone.translate(0, len / 2, 0);
    cone.rotateZ(-Math.PI / 2 - 0.035);
    const mat = shader({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying float vT; varying vec3 vN2; varying vec3 vV2;
        void main(){ vT = uv.y; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); vN2 = normalMatrix * normal; vV2 = -mvPosition.xyz;
        gl_Position = projectionMatrix * mvPosition; }`,
      fragmentShader: `varying float vT; varying vec3 vN2; varying vec3 vV2;
        void main(){ float e = abs(dot(normalize(vN2), normalize(vV2)));
          float a = pow(e, 1.8) * pow(1. - vT, 1.7) * .36 * smoothstep(1.5, 12., length(vV2));
          gl_FragColor = vec4(${linear(0xffdf9c)}, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    beam.position.set(-66, 21, 74);
    const other = new THREE.Mesh(cone, mat);
    other.rotation.y = Math.PI;
    beam.add(new THREE.Mesh(cone, mat), other);
    beam.traverse((o) => { o.frustumCulled = false; o.renderOrder = 6; });
    root.add(beam);
  }

  // ---- Waterfall cliff ----------------------------------------------------
  const rockTones = [0x5d6488, 0x4c5377, 0x6a6c8c, 0x555a74, 0x474c6c];
  {
    const k = kit(0, 0, 0);
    for (let x = -46; x <= 40; x += 3.9) {
      const off = Math.abs(x + 4), gap = off < 5.2, tiers = Math.max(1, Math.round(5.2 - off / 10 + noise(x * 0.3, 2) * 1.2));
      for (let t = 0; t < tiers; t++) {
        const front = (gap ? -98.4 : -94.4 - Math.min(off * 0.06, 2.2)) - t * 1.15 + rr(-0.7, 0.7);
        const h = 4.5, dep = 11, y = t * 4.05 + 1.6;
        if (gap && t === tiers - 1) continue;
        k.box(x + rr(-0.5, 0.5), y, front - dep / 2, rr(4.6, 6), h + 0.7, dep, pick(rockTones), { ry: rr(-0.16, 0.16), j: 0.16, g: 0.4 });
        if (!gap && rnd() < 0.75) k.box(x, y + h / 2 + 0.36, front - 0.6, rr(2.6, 4.6), 0.3, rr(1.2, 2.2), pick([MOSS, 0x3f6a4a, 0x5a8450]), { ry: rr(-0.3, 0.3), j: 0.3 });
        if (!gap && t > 0 && rnd() < 0.42) {
          k.toro(x + rr(-1, 1), y + h / 2 + 0.42, front - 0.5, 0.85, pick([GOLD, AMBER, CREAM]));
        }
      }
      solid(x, -98.4, 4.3);
    }
    // Boulders framing the pool
    for (let i = 0; i < 34; i++) {
      const a = rr(0, TAU), r = POOL.r + rr(-0.6, 1.4), x = POOL.x + Math.cos(a) * r, z = POOL.z + Math.sin(a) * r;
      if (z > -84 && Math.abs(x + 5.5) < 5) continue;
      const s = rr(0.9, 2.5);
      k.ball(x, -0.1, z, s * 1.25, s, s * 1.2, pick(rockTones), { d: 0, j: 0.35 });
    }
    for (const s of [-1, 1]) {
      k.ball(-4 + s * 5.4, 18.6, -96.4, 3.6, 4.6, 4, rockTones[1], { d: 0, j: 0.3 });
      k.torii(-4 + s * 11.5, 0, -89.6, 3, 3.4);
    }
    // Cords strung across the falls
    for (const [y, z] of [[9.5, -92.4], [14.5, -93.4]]) {
      cord([-15, y + 1, z], [7, y + 1, z], 2.1, 13, (x, py, pz, i) => lantern(x, py - 0.45, pz, 0.9, [GOLD, RED, CREAM, AMBER][i % 4], 1));
      for (const x of [-15, 7]) k.cyl(x, y - 0.2, z - 0.4, 0.12, 3, WOOD_D, { n: 5 });
    }
    // Floating lanterns drifting on the pool
    for (let i = 0; i < 12; i++) {
      const a = rr(0, TAU), r = rr(2.5, 6), x = POOL.x + Math.cos(a) * r, z = Math.max(POOL.z + Math.sin(a) * r, -91.5);
      k.box(x, WATER_Y + 0.05, z, 0.7, 0.08, 0.7, WOOD_D, { ry: a }).box(x, WATER_Y + 0.36, z, 0.46, 0.5, 0.46, pick([GOLD, CREAM, PINK]), { e: 1.6, ry: a });
      k.halo(x, WATER_Y + 0.4, z, 2.2, GOLD, 0.6).lamp(x, WATER_Y + 0.6, z, 5, GOLD, 0.8);
    }
    for (let i = 0; i < 12; i++) mist(-4 + rr(-4, 4), rr(-0.5, 1), -92.5 + rr(-0.5, 2), rr(3.5, 6), 0xb8d4ff, 0.24, { rise: 4.5, speed: rr(0.12, 0.2) });
    mist(-4, 3, -90, 18, 0x86a8f0, 0.16);
    solid(POOL.x, POOL.z, 7.4);
    pointLight(root, -4, 5, -87, 0x86b8ff, 46, 28);
  }
  {
    const N = 14, M = 34, pos = [], uv = [], idx = [], path = [[-103, 17.6], [-99, 17.4], [-97.2, 16.9], [-96.2, 14.6], [-95.6, 10], [-95, 4], [-94.4, WATER_Y - 0.3]];
    const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(0, p[1], p[0])));
    for (let j = 0; j <= M; j++) {
      const p = curve.getPointAt(j / M);
      for (let i = 0; i <= N; i++) {
        const u = i / N, w = 3.7 + 0.9 * (j / M);
        pos.push(-4 + (u * 2 - 1) * w, p.y, p.z + Math.sin(u * 9 + 1) * 0.3 + Math.cos((u - 0.5) * 3) * 0.7);
        uv.push(u, j / M);
      }
    }
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const falls = new THREE.Mesh(g, shader({
      side: THREE.DoubleSide, transparent: true,
      vertexShader: `varying vec2 vU;
        #include <fog_pars_vertex>
        void main(){ vU = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: `varying vec2 vU; uniform float uTime;
        #include <fog_pars_fragment>
        ${GLSL_NOISE}
        void main(){
          float v = vU.y * vU.y * .4 + vU.y * .6, t = uTime;
          float a = n2(vec2(vU.x * 22., v * 5. - t * 2.1)), b = n2(vec2(vU.x * 48. + 9., v * 9. - t * 3.3)), c = n2(vec2(vU.x * 7., v * 2.4 - t * 1.3));
          float f = a * .45 + b * .25 + c * .4;
          vec3 col = mix(${linear(0x2c5c9c)}, ${linear(0x8fc4f0)}, smoothstep(.3, .62, f));
          col = mix(col, ${linear(0xf2fbff)}, smoothstep(.58, .8, f + vU.y * vU.y * .24));
          col += ${linear(0xffa040)} * .10 * (1. - abs(vU.y - .5) * 2.);
          float e = smoothstep(0., .07, vU.x + a * .04 - .02) * smoothstep(0., .07, 1. - vU.x + b * .04 - .02);
          gl_FragColor = vec4(col, e * .96);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    }));
    root.add(falls);
  }

  // ---- Suspension bridge --------------------------------------------------
  {
    const k = kit(0, 0, BRIDGE.z), W = BRIDGE.hw;
    for (let x = BRIDGE.x0; x < BRIDGE.x1; x += 0.56) k.box(x + 0.25, 0.0, 0, 0.48, 0.12, W * 2, pick([WOOD_L, 0x8a5a3a, 0x7d5034]));
    for (const s of [-1, 1]) k.box((BRIDGE.x0 + BRIDGE.x1) / 2, -0.17, s * (W - 0.25), BRIDGE.x1 - BRIDGE.x0, 0.26, 0.26, WOOD_D);
    const tw = [-20.6, -1.4], top = 8.6;
    for (const x of tw) {
      for (const s of [-1, 1]) {
        k.box(x, 0.2, s * 2.75, 1.3, 1.6, 1.3, STONE_D).cyl(x, 4.7, s * 2.65, 0.32, 8.4, VERMILION, { n: 8, top: 0.8 });
        k.lantern(x, 3.4, s * 1.9, 0.85, GOLD);
        solid(x, BRIDGE.z + s * 2.95, 0.8);
      }
      k.box(x, 5.2, 0, 0.32, 0.36, 5.9, VERMILION).box(x, 8, 0, 0.36, 0.42, 6.4, VERMILION);
      k.roof(x, 8.75, 0, 2.6, 7.6, 0.9, 0x4d5788, { ridge: 0.5, lift: 0.4 });
      k.lantern(x, 6.9, 0, 1.35, RED, 1.2);
    }
    for (const s of [-1, 1]) {
      const z = s * 2.5, y = (x) => { const u = (x + 11) / 9.6; return 2.5 + (top - 2.5) * u * u; };
      let px = tw[0], py = top;
      for (let i = 1; i <= 16; i++) {
        const x = lerp(tw[0], tw[1], i / 16), h = y(x);
        k.beam(px, py, z, x, h, z, 0.13, WOOD_D);
        if (i < 16) {
          k.beam(x, h, z, x, 0, z, 0.05, WOOD_D);
          if (i % 2) k.lantern(x, h - 0.5, z, 0.62, i % 4 === 1 ? GOLD : AMBER, 0.7);
          else k.halo(x, h, z, 0.9, CREAM, 0.8, { flick: 0.3 });
        }
        px = x; py = h;
      }
      k.beam(tw[0], top, z, BRIDGE.x0 - 0.8, 0.2, z, 0.13, WOOD_D).beam(tw[1], top, z, BRIDGE.x1 + 0.8, 0.2, z, 0.13, WOOD_D);
      k.beam(BRIDGE.x0, 1, z, BRIDGE.x1, 1, z, 0.1, WOOD_L).beam(BRIDGE.x0, 0.55, z, BRIDGE.x1, 0.55, z, 0.07, WOOD);
      for (let x = BRIDGE.x0; x <= BRIDGE.x1; x += 2) k.box(x, 0.5, z, 0.12, 1.1, 0.12, WOOD_D);
      for (let x = BRIDGE.x0 + 0.6; x < BRIDGE.x1; x += 1.2) solid(x, BRIDGE.z + s * 3, 0.6);
    }
    // Stone abutments
    for (const x of [-18.4, -4.6]) for (let i = 0; i < 7; i++)
      k.ball(x + rr(-0.8, 0.8), -1.1, -3.6 + i * 1.2, 2.4, 2.2, 2, pick(rockTones), { d: 0, j: 0.3 });
  }

  // ---- Hill temple --------------------------------------------------------
  {
    const k = kit(HILL.x, 0, HILL.z);
    [[19, 0], [16.5, 2.2], [14, 4.4]].forEach(([r, y], t) => {
      k.cyl(0, y + 1.1, 0, r, 2.2, [0x6a6880, 0x757188, 0x807a90][t], { n: 26, top: 0.97, g: 0.45 });
      k.cyl(0, y + 2.22, 0, r * 0.985, 0.16, t === 2 ? 0x8d8794 : MOSS, { n: 26 });
      for (let i = 0; i < 70; i++) {
        const a = rr(0, TAU);
        if (Math.abs(a - Math.PI / 2) < 0.24) continue;
        const rx = rr(0.7, 1.7);
        k.box(Math.cos(a) * r * 0.985, y + rr(0.3, 1.9), Math.sin(a) * r * 0.985, 0.3, rr(0.35, 0.6), rx, pick([0x5a5870, 0x7d7a92, 0x686680]), { ry: -a });
      }
    });
    // Grand stair up the front, lined with stone lanterns
    const steps = 18, z0 = 20.4, z1 = 13.2;
    for (let i = 0; i < steps; i++) {
      const y = ((i + 1) / steps) * HILL.top, z = lerp(z0, z1, i / steps);
      k.box(0, y / 2, z, 5.6, y, 0.5, i % 2 ? 0x9a94a2 : 0x8a8596, { g: 0 });
    }
    for (const s of [-1, 1]) {
      k.beam(s * 3.1, 0.3, z0 + 0.3, s * 3.1, HILL.top + 0.4, z1, 0.6, STONE_D, { w: 0.55 });
      for (let i = 0; i < 5; i++) k.toro(s * 4.1, i * 1.65, lerp(z0 + 0.4, z1 - 0.4, i / 4), 1.05, i % 2 ? AMBER : GOLD);
    }
    // Main hall
    const h = kit(HILL.x, HILL.top, HILL.z + 1);
    h.box(0, 0.4, 0, 14.5, 0.8, 9.6, STONE).box(0, 0.9, 0, 13.6, 0.22, 8.8, WOOD_L);
    h.box(0, 2.9, 0, 11, 4, 6.4, 0x7a3a30);
    for (let i = 0; i < 5; i++) h.window(-4.3 + i * 2.15, 2.9, 3.24, 1.7, 2.7, 0, 0xffbc58, 0.9);
    for (const s of [-1, 1]) for (const z of [-1.6, 1.6]) h.window(s * 5.54, 2.9, z, 2, 2.4, s * Math.PI / 2, 0xffbc58, 0.7);
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
      h.cyl(-6.1 + i * 2.44, 3, s * 4.05, 0.24, 4.2, VERMILION, { n: 8 }).box(-6.1 + i * 2.44, 4.95, s * 4.05, 0.8, 0.3, 0.8, 0xe0a63c);
    }
    h.box(0, 5.2, 0, 13, 0.36, 8.8, VERMILION);
    h.roof(0, 5.3, 0, 17.6, 13, 2.5, 0x3e4a80, { ridge: 9.4, lift: 1.1, curve: 1.35 });
    h.box(0, 7.5, 0, 8.6, 1.5, 3.9, 0x7a3a30).box(0, 7.4, 1.98, 7.6, 0.8, 0.08, 0xffb04a, { e: 1.4 }).box(0, 7.4, -1.98, 7.6, 0.8, 0.08, 0xffb04a, { e: 1.2 });
    h.roof(0, 8.2, 0, 12.6, 8.4, 2.9, 0x3e4a80, { ridge: 6.2, lift: 0.95, gold: true });
    for (let i = 0; i < 7; i++) h.lantern(-6 + i * 2, 4.25, 5, i === 3 ? 1.5 : 0.85, i % 2 ? RED : GOLD, 0.8);
    h.box(0, 1.35, 5.2, 1.8, 0.7, 0.8, WOOD_D);
    // Five-storey pagoda
    const p = kit(HILL.x + 9.4, HILL.top, HILL.z - 5.6);
    p.box(0, 0.3, 0, 5.6, 0.6, 5.6, STONE);
    let y = 0.6;
    for (let t = 0; t < 5; t++) {
      const w = 4.1 - t * 0.45;
      p.box(0, y + 1.1, 0, w, 2.2, w, 0x8a3f32);
      for (const a of [-1, 1]) for (const b of [-1, 1]) p.box(a * w / 2, y + 1.1, b * w / 2, 0.24, 2.2, 0.24, VERMILION);
      for (let q = 0; q < 4; q++) p.window(Math.sin(q * Math.PI / 2) * (w / 2 + 0.03), y + 1.15, Math.cos(q * Math.PI / 2) * (w / 2 + 0.03), w * 0.5, 1.15, q * Math.PI / 2, 0xffb850, 0.35);
      p.roof(0, y + 2.2, 0, w + 3, w + 3, 1.15, 0x44508a, { ridge: 0.6, lift: 0.7, curve: 1.3 });
      for (const a of [-1, 1]) for (const b of [-1, 1]) p.lantern(a * (w / 2 + 1.25), y + 2.25, b * (w / 2 + 1.25), 0.42, t % 2 ? RED : GOLD, 0.3);
      y += 2.95;
    }
    p.cyl(0, y + 1.3, 0, 0.1, 3.4, 0xe0a63c, { n: 6 });
    for (let i = 0; i < 5; i++) p.cyl(0, y + 0.7 + i * 0.4, 0, 0.44 - i * 0.06, 0.1, 0xe0a63c, { n: 8 });
    p.ball(0, y + 3.1, 0, 0.36, 0.5, 0.36, 0xffd070, { e: 1.4, d: 0 }).halo(0, y + 3.1, 0, 2.6, GOLD, 0.5);
    // Bell pavilion to balance the pagoda
    const b = kit(HILL.x - 9.6, HILL.top, HILL.z - 2, 0.2);
    b.box(0, 0.25, 0, 4.4, 0.5, 4.4, STONE);
    for (const s of [-1, 1]) for (const t of [-1, 1]) b.cyl(s * 1.5, 1.9, t * 1.5, 0.17, 3, VERMILION, { n: 6 });
    b.roof(0, 3.4, 0, 5.4, 5.4, 1.7, 0x3e4a80, { ridge: 1.4, lift: 0.6 }).cyl(0, 2.35, 0, 0.62, 1.4, 0x6f8a62, { n: 10, top: 0.75 }).lantern(0, 1.1, 2.2, 0.7, AMBER);
    // Torii walk in front of the stairs; the great gate marks the courtyard
    const w = kit(HILL.x, 0, 0);
    w.torii(0, 0, -76, 8.4, 8);
    solid(HILL.x - 3.5, -76, 0.6); solid(HILL.x + 3.5, -76, 0.6);
    for (const [i, z] of [-71, -67, -63, -59, -55].entries()) {
      w.torii(0, 0, z, 5.8, 5.2 - i * 0.12);
      for (const s of [-1, 1]) {
        solid(HILL.x + s * 2.45, z, 0.4);
        w.toro(s * 3.7, 0, z + 2, 1.15, i % 2 ? AMBER : GOLD);
        solid(HILL.x + s * 3.7, z + 2, 0.55);
      }
    }
    for (const s of [-1, 1]) {
      w.lantern(s * 1.9, 5, -76, 1.25, RED, 1.2);
      // Guardian lions on plinths
      w.box(s * 5.2, 0.6, -78.4, 1.5, 1.2, 1.8, STONE_D).box(s * 5.2, 1.7, -78.6, 0.8, 1, 1.1, 0xa29ca8).ball(s * 5.2, 2.45, -78.1, 0.95, 0.9, 0.95, 0xa9a3ae, { d: 0 }).cone(s * 5.2, 1.7, -79.2, 0.3, 0.9, 0xa29ca8, { n: 5 });
      solid(HILL.x + s * 5.2, -78.4, 1);
      nobori(HILL.x + s * 7.6, -79, s > 0 ? 0 : Math.PI, 0xb8322a);
      cord([HILL.x + s * 3.4, 6.2, -76], [HILL.x + s * 3.1, 7.6, -88], 1, 9, (x, py, z, i) => { if (i % 2) lantern(x, py - 0.35, z, 0.62, i % 4 === 1 ? GOLD : RED, 0.6); });
    }
    solid(HILL.x, HILL.z, 19.3);
    for (const s of [-1, 0, 1]) solid(HILL.x + s * 3, -81.8, 1.6);
    pointLight(root, HILL.x, HILL.top + 5, HILL.z + 11, 0xffa04a, 65, 38);
    halo(HILL.x, HILL.top + 4, HILL.z + 7, 24, 0xff8a3c, 0.2, { flick: 0.03 });
  }

  // ---- Station, track and train ------------------------------------------
  function sign(text, sub, x, y, z, ry, w = 5, h = 1.3, both = true) {
    const c = document.createElement("canvas");
    c.width = 512; c.height = Math.round((512 * h) / w);
    const g = c.getContext("2d"), H = c.height;
    g.fillStyle = "#1d2148"; g.fillRect(0, 0, 512, H);
    g.strokeStyle = "#e9b85c"; g.lineWidth = 8; g.strokeRect(10, 10, 492, H - 20);
    g.fillStyle = "#ffe3a6"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = `bold ${Math.round(H * (sub ? 0.4 : 0.5))}px Georgia, serif`;
    g.fillText(text, 256, H * (sub ? 0.4 : 0.52), 460);
    if (sub) { g.font = `${Math.round(H * 0.2)}px Georgia, serif`; g.fillStyle = "#f0a860"; g.fillText(sub, 256, H * 0.74, 460); }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: t }), geo = new THREE.PlaneGeometry(w, h);
    for (const s of both ? [0, 1] : [0]) {
      const m = new THREE.Mesh(geo, mat);
      m.rotation.y = ry + s * Math.PI;
      m.position.set(x + Math.sin(m.rotation.y) * 0.1, y, z + Math.cos(m.rotation.y) * 0.1);
      root.add(m);
    }
    kit(x, y, z, ry).box(0, 0, 0, w + 0.24, h + 0.24, 0.14, WOOD_D);
    lamp(x, y, z + 1, 5, CREAM, 0.5);
  }
  {
    // Ballast, sleepers, rails
    const k = kit(0, 0, TRACK_Z);
    for (let x = 52; x < 190; x += 6) kit(x, 0, TRACK_Z).box(0, -0.02, 0, 6.1, 0.12, 4, 0x5a5568, { g: 0 });
    for (let x = 52; x < 190; x += 1.15) kit(x, 0, TRACK_Z).box(0, 0.07, 0, 0.42, 0.12, 2.9, WOOD_D);
    for (let x = 52; x < 190; x += 12) for (const s of [-1, 1]) kit(x + 6, 0, TRACK_Z).box(0, 0.19, s * 0.95, 12, 0.13, 0.13, 0xb8bccc);
    k.box(51.4, 0.8, 0, 0.5, 0.5, 3.4, 0xc23c30).box(51.8, 0.4, -1, 0.4, 0.9, 0.4, INK).box(51.8, 0.4, 1, 0.4, 0.9, 0.4, INK);
    // Level crossing: planks flush with the rails, plus warning posts
    k.box(84, 0.12, 0, 4.6, 0.16, 1.7, WOOD_L);
    for (const s of [-1, 1]) {
      const q = kit(84 + s * 3.4, 0, TRACK_Z + s * 3);
      q.cyl(0, 1.6, 0, 0.09, 3.2, 0xe8e2d4, { n: 6 }).box(0, 2.9, 0, 1.5, 0.2, 0.08, 0xf0c040, { rz: 0.6 }).box(0, 2.9, 0, 1.5, 0.2, 0.08, INK, { rz: -0.6 });
      q.ball(0, 2.2, 0.12, 0.34, 0.34, 0.34, 0xff3a2a, { e: 1.8 }).halo(0, 2.2, 0.2, 1.8, 0xff3a2a, 0.5, { flick: 0.8 });
      solid(84 + s * 3.4, TRACK_Z + s * 3, 0.35);
    }
    // Tunnel mouth in the eastern hills
    const t = kit(172, 0, TRACK_Z);
    for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI; t.box(0, 1.8 + Math.sin(a) * 3.6, Math.cos(a) * 3.5, 1.8, 1.4, 1.4, STONE, { rx: -a }); }
    t.box(2, 2.4, 0, 1, 6, 6.4, 0x0a0a18, { g: 0 });
    for (const s of [-1, 1]) t.box(0, 0.9, s * 3.5, 1.8, 2, 1.4, STONE).lantern(-1.3, 3.4, s * 3.9, 0.9);

    // Platform slab stays ankle-low so it is walkable at y = 0
    const p = kit(109, 0, 9);
    for (let x = -24; x < 24; x += 2) for (let z = -3; z < 3; z += 2) p.box(x + 1, 0, z + 1, 1.94, 0.12, 1.94, pick([0x8d8794, 0x969098, 0x837e8e]), { g: 0 });
    p.box(0, 0.05, 3.2, 48, 0.24, 0.4, STONE).box(0, 0.075, 2.6, 48, 0.02, 0.3, 0xf0c040, { g: 0 });
    // Platform canopy
    for (let x = -21; x <= 21; x += 6) {
      p.cyl(x, 2.1, 1.4, 0.14, 4.2, 0x2f5a5a, { n: 8 }).cyl(x, 0.25, 1.4, 0.26, 0.5, INK, { n: 8 });
      p.beam(x, 3.2, 1.4, x, 4.1, 2.7, 0.1, 0x2f5a5a).beam(x, 3.2, 1.4, x, 4.1, 0.1, 0.1, 0x2f5a5a);
      solid(109 + x, 10.4, 0.35);
      p.lantern(x, 3.1, 2.5, 0.85, GOLD, 1.1);
      if (x < 21) p.lantern(x + 3, 3.5, 2.7, 0.7, x % 4 ? RED : AMBER, 0.8);
    }
    p.box(0, 4.2, 1.4, 44, 0.16, 0.2, INK);
    p.roof(0, 4.15, 1.2, 46, 4.6, 0.95, 0x7a4452, { ridge: 43, lift: 0.1, curve: 1.1 });
    // Benches and luggage
    for (const x of [-15, -3, 9, 18]) {
      p.box(x, 0.5, -0.6, 2.2, 0.1, 0.6, WOOD_L).box(x, 0.9, -0.9, 2.2, 0.5, 0.08, WOOD_L);
      for (const s of [-1, 1]) p.box(x + s * 0.9, 0.25, -0.6, 0.1, 0.5, 0.5, INK);
      solid(109 + x, 8.4, 0.9);
    }
    p.box(12.4, 0.4, 0.4, 0.9, 0.7, 0.5, 0x9a4a34).box(13.2, 0.32, 0.5, 0.6, 0.52, 0.4, 0x35508c).box(12.4, 0.95, 0.4, 0.6, 0.4, 0.4, 0xc08a4a);

    // Station house with clock tower
    const s = kit(104, 0, 0.5);
    s.box(0, 0.2, 0, 17.4, 0.4, 7, STONE_D).box(0, 2.3, 0, 16.6, 3.8, 6.2, PLASTER).box(0, 0.9, 0, 16.7, 1, 6.3, 0x8a4f3c);
    for (let i = 0; i <= 8; i++) for (const z of [-1, 1]) s.box(-8.3 + i * 2.075, 2.3, z * 3.12, 0.22, 3.8, 0.14, WOOD_D);
    for (const z of [-1, 1]) for (const i of [0, 1, 2, 5, 6, 7]) s.window(-7.26 + i * 2.075, 2.45, z * 3.13, 1.4, 1.6, z > 0 ? 0 : Math.PI, WINDOW, 0.75);
    for (const z of [-1, 1]) {
      s.box(0, 1.7, z * 3.16, 3.2, 2.8, 0.12, WOOD_D).box(0, 1.6, z * 3.22, 2.7, 2.4, 0.08, 0xffb450, { e: 1.35 });
      s.box(0, 1.6, z * 3.28, 0.12, 2.4, 0.06, WOOD_D);
      for (const x of [-2, 2]) s.lantern(x, 3, z * 3.9, 0.85, RED);
    }
    for (const x of [-1, 1]) s.window(x * 8.34, 2.45, 0, 2.2, 1.6, x * Math.PI / 2);
    s.roof(0, 4.2, 0, 19.6, 9.2, 2.6, 0x7a4452, { ridge: 12.5, lift: 0.5 });
    s.box(0, 7.2, 0, 3.4, 4.6, 3.4, PLASTER);
    for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(a * 1.7, 7.2, b * 1.7, 0.28, 4.6, 0.28, WOOD_D);
    for (let q = 0; q < 4; q++) {
      const a = q * Math.PI / 2, sn = Math.sin(a), cs = Math.cos(a);
      s.cyl(sn * 1.76, 8.1, cs * 1.76, 1.12, 0.1, 0xe0a63c, { n: 20, rx: Math.PI / 2 * Math.abs(cs), rz: Math.PI / 2 * Math.abs(sn) });
      s.cyl(sn * 1.82, 8.1, cs * 1.82, 0.97, 0.1, 0xfff0c8, { n: 20, e: 1.25, rx: Math.PI / 2 * Math.abs(cs), rz: Math.PI / 2 * Math.abs(sn) });
      s.beam(sn * 1.9, 8.1, cs * 1.9, sn * 1.9 + cs * 0.4, 8.45, cs * 1.9 - sn * 0.4, 0.1, INK).beam(sn * 1.9, 8.1, cs * 1.9, sn * 1.9, 8.85, cs * 1.9, 0.08, INK);
      s.halo(sn * 2.2, 8.1, cs * 2.2, 4, 0xffd890, 0.35, { flick: 0.02 });
    }
    s.roof(0, 9.5, 0, 5.4, 5.4, 2.5, 0x7a4452, { ridge: 0.5, lift: 0.5 }).cyl(0, 12.6, 0, 0.06, 1.4, 0xe0a63c, { n: 5 });
    for (let x = -6.6; x <= 6.6; x += 3.3) solid(104 + x, 0.5, 3.5);
    s.crate(10, 0, 1.6, 1, 0.2).crate(10.1, 1, 1.6, 0.7, 0.7).barrel(10.2, 0, 0.2, 1.1);
    solid(114.1, 1.2, 1.1);
    sign("VALE STATION", "Night Market line", 104, 4.75, -4.3, Math.PI, 6.6, 1.5);
    sign("VALE STATION", "", 121, 2.3, 7.2, 0, 4.4, 1.1);
    kit(121, 0, 7.2).cyl(-2, 1.4, 0, 0.08, 2.8, WOOD_D, { n: 5 }).cyl(2, 1.4, 0, 0.08, 2.8, WOOD_D, { n: 5 });
    // Water tower and signal
    const wt = kit(140, 0, 8);
    for (const a of [-1, 1]) for (const b of [-1, 1]) wt.beam(a * 1.5, 0, b * 1.5, a * 1.1, 5, b * 1.1, 0.24, WOOD_D);
    wt.cyl(0, 6.4, 0, 1.9, 2.8, 0x8a4f3c, { n: 12 }).cone(0, 8.5, 0, 2.3, 1.5, 0x4d5788, { n: 12 }).cyl(0, 5.6, 0, 1.96, 0.16, INK, { n: 12 }).cyl(0, 7.2, 0, 1.96, 0.16, INK, { n: 12 });
    wt.lantern(0, 4.3, 1.4, 0.8);
    solid(140, 8, 2);
    const sg = kit(78, 0, 18.6);
    sg.cyl(0, 3, 0, 0.12, 6, 0xe8e2d4, { n: 6 }).box(0.9, 5.4, 0, 1.8, 0.34, 0.08, 0xc23c30, { rz: 0.4 }).ball(-0.2, 5.2, 0, 0.36, 0.36, 0.36, 0x5affa0, { e: 1.6 }).halo(-0.2, 5.2, 0, 2.2, 0x4aff9a, 0.5);
    pointLight(root, 104, 3.4, 11, 0xffa850, 40, 40);
  }

  // Train: locomotive leads toward -x (into the valley from the tunnel).
  // Centred on its group origin and about 42 units long, so set group.position.x freely.
  const trainGroup = new THREE.Group(), puffs = [];
  {
    const b = new Batch(0), k = new Kit(b), GREEN = 0x24453f, BRASS = 0xe0a63c;
    const wheel = (x, r, z) => {
      k.cyl(x, r + 0.24, z, r, 0.2, 0x8a2c24, { n: 14, rx: Math.PI / 2 }).cyl(x, r + 0.24, z * 1.05, r * 0.72, 0.18, INK, { n: 14, rx: Math.PI / 2 }).cyl(x, r + 0.24, z * 1.1, r * 0.25, 0.2, BRASS, { n: 8, rx: Math.PI / 2 });
    };
    // Boiler, bands, smokebox, chimney, dome, cab
    k.box(-16.4, 1.15, 0, 8.6, 0.4, 2.2, INK);
    k.cyl(-17.1, 2.3, 0, 1.02, 5.8, GREEN, { n: 16, rz: Math.PI / 2 });
    for (const x of [-15, -16.6, -18.2]) k.cyl(x, 2.3, 0, 1.06, 0.12, BRASS, { n: 16, rz: Math.PI / 2 });
    k.cyl(-20.3, 2.3, 0, 1.08, 0.8, INK, { n: 16, rz: Math.PI / 2 }).cyl(-20.75, 2.3, 0, 0.8, 0.12, 0x3a3848, { n: 16, rz: Math.PI / 2 });
    k.cyl(-19.4, 3.9, 0, 0.3, 1.5, INK, { n: 10 }).cyl(-19.4, 4.75, 0, 0.44, 0.32, BRASS, { n: 10 }).ball(-17.4, 3.4, 0, 0.95, 0.95, 0.95, BRASS).cyl(-16, 3.4, 0, 0.26, 0.5, BRASS, { n: 8 });
    k.box(-13.2, 2.75, 0, 2.6, 2.7, 2.5, GREEN).box(-13.1, 4.25, 0, 3.3, 0.2, 2.9, 0x8a2c24).box(-13.2, 1.7, 0, 2.7, 0.12, 2.6, BRASS);
    for (const z of [-1, 1]) {
      k.box(-13.3, 3.25, z * 1.26, 1.5, 0.95, 0.05, 0xffa040, { e: 1.8 });
      wheel(-14.6, 0.78, z); wheel(-16.4, 0.78, z); wheel(-18.2, 0.78, z); wheel(-20, 0.42, z);
      k.box(-16.4, 1.05, z * 1.24, 3.9, 0.15, 0.1, 0xc8ccd8).box(-19.7, 1.25, z * 1.1, 1.4, 0.7, 0.5, INK);
      k.beam(-20.2, 1.6, z * 1.1, -14.6, 1.6, z * 1.1, 0.12, BRASS);
    }
    k.beam(-21, 0.95, -1.2, -21, 0.95, 1.2, 0.36, 0xc23c30);
    for (let i = -3; i <= 3; i++) k.beam(-21, 0.85, i * 0.32, -21.9, 0.28, i * 0.18, 0.1, BRASS);
    k.cyl(-20.95, 3.55, 0, 0.36, 0.34, BRASS, { n: 12, rz: Math.PI / 2 }).cyl(-21.14, 3.55, 0, 0.3, 0.08, 0xfff0c0, { n: 12, rz: Math.PI / 2, e: 2.4 });
    // Tender
    k.box(-9.6, 1.95, 0, 3.8, 1.7, 2.4, GREEN).box(-9.6, 2.75, 0, 3.9, 0.14, 2.5, BRASS).box(-9.6, 1.05, 0, 4, 0.3, 2, INK);
    for (let i = 0; i < 16; i++) k.ball(-9.6 + rr(-1.6, 1.6), 2.9 + rr(0, 0.25), rr(-0.9, 0.9), 0.75, 0.6, 0.7, INK, { d: 0, j: 0.3 });
    for (const x of [-10.8, -8.4]) for (const z of [-1, 1]) wheel(x, 0.5, z);
    // Three lamp-lit carriages
    for (let c = 0; c < 3; c++) {
      const cx = -2.2 + c * 9.4, body = [0x8a2f2c, 0x274a78, 0x8a2f2c][c];
      k.box(cx, 1.12, 0, 8.7, 0.34, 2.2, INK).box(cx, 1.85, 0, 8.8, 1.2, 2.5, body).box(cx, 2.48, 0, 8.86, 0.1, 2.56, BRASS);
      k.box(cx, 2.98, 0, 8.6, 1, 2.3, 0xe8d0a0).box(cx, 3.55, 0, 8.9, 0.2, 2.6, body).box(cx, 1.4, 0, 8.86, 0.08, 2.56, BRASS);
      k.cyl(cx, 3.62, 0, 1.36, 9, 0x4a4e6c, { n: 14, rz: Math.PI / 2, top: 1 });
      k.box(cx, 4.95, 0, 6.4, 0.2, 0.9, 0x5c6080);
      for (const z of [-1, 1]) {
        for (let i = 0; i < 7; i++) k.box(cx - 3.6 + i * 1.2, 2.98, z * 1.17, 0.9, 0.76, 0.06, 0xffb850, { e: 1.75, g: 0.3 });
        for (const x of [-3, -2, 2, 3]) wheel(cx + x, 0.44, z);
      }
      k.box(cx - 4.6, 1.2, 0, 0.7, 0.2, 0.3, INK);
    }
    trainGroup.position.set(109.5, 0, TRACK_Z);
    finish(b, trainGroup);
    const matHead = glowMat(0xffd48a, 0.95), matWin = glowMat(0xffa040, 0.32);
    glowSprite(trainGroup, -21.4, 3.55, 0, 6.5, matHead);
    for (let c = 0; c < 3; c++) for (const z of [-1, 1]) for (const x of [-2.4, 2.4]) glowSprite(trainGroup, -2.2 + c * 9.4 + x, 2.9, z * 1.5, 5, matWin);
    for (let i = 0; i < 9; i++) {
      const m = new THREE.SpriteMaterial({ map: spriteTex, color: 0xb7b0d8, transparent: true, opacity: 0, depthWrite: false });
      puffs.push(glowSprite(trainGroup, -19.4, 5, 0, 1, m));
    }
    for (let x = -2.2; x < 18; x += 5) for (const z of [-1, 1]) lamp(109.5 + x, 2.4, TRACK_Z + z * 2.4, 6, 0xffa848, 0.9);
    root.add(trainGroup);
  }

  // ---- Rice terraces ------------------------------------------------------
  const paddyWater = { pos: [], idx: [] };
  const rice = [];
  {
    const T = TERRACE, k = kit(T.x, 0, T.z), SEG = 60;
    const R = (i, a) => T.r0 + i * T.step + Math.sin(a * 3 + i * 0.9) * 0.7 + Math.sin(a * 7 + i * 2) * 0.28;
    const P = (r, a, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
    for (let i = 0; i < T.levels; i++) {
      const y = (i + 1) * T.rise, y0 = i * T.rise, flooded = i % 3 !== 2;
      for (let s = 0; s < SEG; s++) {
        const a0 = lerp(T.a0, T.a1, s / SEG), a1 = lerp(T.a0, T.a1, (s + 1) / SEG);
        const r0 = R(i, a0), r1 = R(i, a1), o0 = R(i + 1, a0), o1 = R(i + 1, a1);
        // Earth wall, grassy lip, and the field itself
        k.quad([P(r0, a0, y0 - 0.2), P(r1, a1, y0 - 0.2), P(r1, a1, y + 0.14), P(r0, a0, y + 0.14)], s % 2 ? 0x6e5440 : 0x7a5e46, rr(0.85, 1.05), P(r0 + 6, a0, y));
        k.quad([P(r0, a0, y + 0.14), P(r1, a1, y + 0.14), P(r1 + 0.6, a1, y + 0.14), P(r0 + 0.6, a0, y + 0.14)], 0x6da050, rr(0.85, 1.1), [0, -20, 0]);
        k.quad([P(r0 + 0.6, a0, y + 0.14), P(r1 + 0.6, a1, y + 0.14), P(r1 + 0.6, a1, y - 0.1), P(r0 + 0.6, a0, y - 0.1)], 0x4c6a3c, 0.8, P(r0 - 5, a0, y));
        if (flooded) {
          const n = paddyWater.pos.length / 3;
          for (const p of [P(r0 + 0.55, a0, y), P(r1 + 0.55, a1, y), P(o1 + 0.1, a1, y), P(o0 + 0.1, a0, y)]) paddyWater.pos.push(T.x + p[0], p[1], T.z + p[2]);
          paddyWater.idx.push(n, n + 2, n + 1, n, n + 3, n + 2);
        } else k.quad([P(r0 + 0.55, a0, y + 0.02), P(r1 + 0.55, a1, y + 0.02), P(o1 + 0.1, a1, y + 0.02), P(o0 + 0.1, a0, y + 0.02)], 0x6f9a48, rr(0.85, 1.05), [0, -20, 0]);
      }
      // Rice rows follow each contour
      for (let row = 0; row < 3; row++) for (let a = T.a0 + 0.02; a < T.a1 - 0.01; a += (flooded ? 0.95 : 0.6) / (T.r0 + i * T.step)) {
        const r = R(i, a) + 1.15 + row * 0.95;
        if (rnd() < (flooded ? 0.72 : 0.95)) rice.push([T.x + Math.cos(a) * r + rr(-0.1, 0.1), y, T.z + Math.sin(a) * r + rr(-0.1, 0.1), flooded ? rr(0.55, 0.8) : rr(0.85, 1.15), flooded ? 0x9ccf5c : 0xc9b850]);
      }
      // Lanterns pacing the lips
      const n = 6 + i;
      for (let j = 0; j < n; j++) {
        const a = lerp(T.a0 + 0.08, T.a1 - 0.08, (j + (i % 2) * 0.5) / n), r = R(i, a) + 0.3, x = Math.cos(a) * r, z = Math.sin(a) * r;
        k.cyl(x, y + 0.7, z, 0.06, 1.4, WOOD_D, { n: 5 }).lantern(x, y + 1.5, z, 0.6, j % 3 ? GOLD : AMBER, 1.1);
      }
    }
    // Hill back slope and side retaining faces
    const top = T.levels * T.rise;
    for (let s = 0; s < SEG; s++) {
      const a0 = lerp(T.a0, T.a1, s / SEG), a1 = lerp(T.a0, T.a1, (s + 1) / SEG), r0 = R(T.levels, a0), r1 = R(T.levels, a1);
      k.quad([P(r0, a0, top), P(r1, a1, top), P(r1 + 1.6, a1, top + 0.3), P(r0 + 1.6, a0, top + 0.3)], 0x557f48, rr(0.85, 1.05), [0, -20, 0]);
      k.quad([P(r0 + 1.6, a0, top + 0.3), P(r1 + 1.6, a1, top + 0.3), P(r1 + 6, a1, -0.1), P(r0 + 6, a0, -0.1)], 0x44693f, rr(0.85, 1.05), [0, -20, 0]);
    }
    for (const [a, side] of [[T.a0, -1], [T.a1, 1]]) {
      for (let i = 0; i < T.levels; i++) {
        const y = (i + 1) * T.rise + 0.16, r = R(i, a), r2 = R(i + 1, a), last = i === T.levels - 1;
        k.quad([P(r, a, -0.2), P(r2 + (last ? 1.6 : 0), a, -0.2), P(r2 + (last ? 1.6 : 0), a, y), P(r, a, y)], 0x6e5440, 0.95, P(r, a - side * 0.4, 1));
        for (let q = 0; q < 3; q++) k.ball(...P(r + q * 1.5 + 0.4, a + side * 0.02, y * rr(0.1, 0.7)), rr(1.2, 2), rr(1, 1.7), rr(1.2, 2), pick(rockTones), { d: 0, j: 0.3 });
      }
      for (let r = T.r0 + 1; r < T.r0 + T.levels * T.step + 5; r += 2.4) solid(T.x + Math.cos(a) * r, T.z + Math.sin(a) * r, 1.6);
    }
    for (let a = T.a0; a <= T.a1; a += 0.15) solid(T.x + Math.cos(a) * (T.r0 + 1.6), T.z + Math.sin(a) * (T.r0 + 1.6), 2);
    for (let a = T.a0; a <= T.a1; a += 0.17) solid(T.x + Math.cos(a) * 46, T.z + Math.sin(a) * 46, 4.6);
    // Farm hut on the fourth step, scarecrow, wayside table
    const ha = 1.02, hr = T.r0 + 4 * T.step + 2.2, hut = kit(T.x + Math.cos(ha) * hr, 5 * T.rise, T.z + Math.sin(ha) * hr, -ha - Math.PI / 2);
    hut.box(0, 1.1, 0, 3.6, 2.2, 2.8, PLASTER).box(0, 0.2, 0, 3.8, 0.4, 3, WOOD_D).window(0.8, 1.3, 1.42, 1.1, 0.9).box(-0.8, 0.95, 1.42, 0.9, 1.7, 0.08, WOOD_D).roof(0, 2.2, 0, 5, 4.2, 1.7, 0xa8874e, { lift: 0.15 }).lantern(-0.1, 1.9, 1.9, 0.6, RED);
    const sc = kit(T.x + 8, 0, T.z + 8, -2.3);
    sc.cyl(0, 1, 0, 0.07, 2, WOOD_D, { n: 5 }).beam(-0.9, 1.5, 0, 0.9, 1.5, 0, 0.09, WOOD_D).box(0, 1.35, 0, 0.75, 0.8, 0.4, 0x35508c).ball(0, 2.05, 0, 0.5, 0.55, 0.5, 0xe0c080).cone(0, 2.4, 0, 0.7, 0.42, 0xc9a04e, { n: 8 });
    solid(T.x + 8, T.z + 8, 0.5);
    // Two low paddies on the bowl floor
    for (const [px, pz, pw, pd] of [[88, 58, 6, 4.6], [73, 74.5, 6.6, 4.6]]) {
      const n = paddyWater.pos.length / 3;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) paddyWater.pos.push(px + a * pw / 2, 0.07, pz + b * pd / 2);
      paddyWater.idx.push(n, n + 2, n + 1, n, n + 3, n + 2);
      const q = kit(px, 0, pz);
      for (const s of [-1, 1]) q.box(0, 0.08, s * pd / 2, pw + 0.6, 0.26, 0.4, 0x628f4a).box(s * pw / 2, 0.08, 0, 0.4, 0.26, pd + 0.4, 0x628f4a);
      for (let x = -pw / 2 + 0.6; x < pw / 2; x += 0.75) for (let z = -pd / 2 + 0.6; z < pd / 2; z += 0.75) rice.push([px + x, 0.05, pz + z, rr(0.6, 0.85), 0x9ccf5c]);
    }
    pointLight(root, T.x + 6, 7, T.z + 12, 0xffa850, 44, 34);
  }

  // ---- Paper lantern posts along every lane -------------------------------
  const QUEST = [[-35, 26], [35, -55], [-58, -55], [29, 27], [-8, 46]];
  const SHRINES = [[15, -85, -0.6], [-130, -94, 0.8], [-104, 91, 3.0], [46, 80, 2.2], [125, -84, -1.2]];
  const posts = [];
  roadPts.forEach((pts, ri) => {
    if (ri === 8) return;
    for (let i = 2, n = 0; i < pts.length - 1; i += 4, n++) {
      const [x, z] = pts[i], dx = pts[i + 1][0] - x, dz = pts[i + 1][1] - z, l = Math.hypot(dx, dz), s = n % 2 ? 1 : -1;
      const nx = (-dz / l) * s, nz = (dx / l) * s, px = x + nx * 2.95, pz = z + nz * 2.95;
      if (Math.hypot(px - PLAZA.x, pz - PLAZA.z) < 17.5 || riverDist(px, pz) < 6 || lakeIn(px, pz) > -0.5) continue;
      if (roadDist(px, pz) < 2.5 || Math.abs(pz - TRACK_Z) < 3.4 && px > 50 || inTerrace(px, pz, 0.5)) continue;
      if (QUEST.some((q) => Math.hypot(px - q[0], pz - q[1]) < 5) || posts.some((q) => Math.hypot(px - q.x, pz - q.z) < 5)) continue;
      if (Math.abs(pz + 40) < 3.4 && px > -26 && px < 4) continue;
      if (placed.some((q) => Math.hypot(px - q.x, pz - q.z) < q.r * 0.6)) continue;
      const ry = Math.atan2(nz, -nx);
      posts.push({ x: px, z: pz, ry });
      placed.push({ x: px, z: pz, r: 0.7 });
      solid(px, pz, 0.3);
      lantern(px - nx * 0.95, 2.72, pz - nz * 0.95, 1.02, ri === 3 ? pick([AMBER, GOLD]) : pick([GOLD, GOLD, AMBER, CREAM, RED]), 1.35);
    }
  });
  // Bunting between facing posts near the market gates
  for (const [x, z, ry, c] of [[8.4, 2.4, 0, 0xc23c30], [8.6, 11, 0, 0x35508c], [-6.6, 26, 1.5, 0xd4a72c], [-17.4, 26, 1.5, 0xc23c30], [-2.6, -9, 1.5, 0x7d5ba6], [-26, 19.6, 0.5, 0x3f7d8c], [36, 7.6, 0, 0xc23c30], [80, 8, 1.5, 0x35508c], [89, 40, 1.5, 0xd4a72c], [44, 45.6, 0.6, 0x3f7d8c]]) {
    if (roadDist(x, z) > 2.2) { nobori(x, z, ry, c); placed.push({ x, z, r: 0.8 }); }
  }
  // Rail fences beside open stretches of lane
  roadPts.forEach((pts, ri) => {
    if (ri === 8) return;
    for (let i = 3; i < pts.length - 4; i += 4) for (const s of [-1, 1]) {
      if (rnd() > 0.34) continue;
      const e = [pts[i], pts[i + 1], pts[i + 2]].map((p, j) => {
        const q = pts[i + j + 1], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz);
        return [p[0] - (dz / l) * s * 3.7, p[1] + (dx / l) * s * 3.7];
      });
      if (!e.every(([x, z]) => clearSpot(x, z, 0.1, 3))) continue;
      const k = kit(e[0][0], 0, e[0][1]), ox = e[0][0], oz = e[0][1];
      e.forEach(([x, z], j) => {
        k.box(x - ox, 0.5, z - oz, 0.16, 1.05, 0.16, WOOD);
        if (j) for (const y of [0.42, 0.82]) k.beam(e[j - 1][0] - ox, y, e[j - 1][1] - oz, x - ox, y, z - oz, 0.09, WOOD_L);
      });
    }
  });

  // ---- Quest lanterns -----------------------------------------------------
  const questAnim = [];
  const questLanterns = QUEST.map(([x, z]) => {
    const group = new THREE.Group(), b = new Batch(0), k = new Kit(b);
    group.position.set(x, 0, z);
    k.cyl(0, 0.15, 0, 1.05, 0.3, STONE_D, { n: 8 }).cyl(0, 0.42, 0, 0.72, 0.26, STONE, { n: 8 }).cyl(0, 1.5, 0, 0.17, 2, VERMILION, { n: 8 });
    k.box(0, 2.52, 0, 1.2, 0.14, 1.2, WOOD_D);
    for (const s of [-1, 1]) for (const t of [-1, 1]) k.box(s * 0.5, 3.12, t * 0.5, 0.11, 1.1, 0.11, WOOD_D);
    k.roof(0, 3.68, 0, 2, 2, 0.7, 0x4d5788, { ridge: 0.3, lift: 0.22 }).ball(0, 4.6, 0, 0.26, 0.34, 0.26, 0xe0a63c, { d: 0 });
    finish(b, group);
    const paperMat = new THREE.MeshBasicMaterial({ color: 0x3a4468 }), flameMat = new THREE.MeshBasicMaterial({ color: 0xfff2c0 });
    const paper = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.02, 0.84), paperMat);
    paper.position.y = 3.1;
    const flame = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 1), flameMat);
    flame.scale.y = 1.7;
    flame.position.y = 5.05;
    const aura = glowSprite(group, 0, 3.15, 0, 7.5, glowMat(0xffaa44, 0.9));
    const poolMat = new THREE.MeshBasicMaterial({ map: spriteTex, color: 0xff9a3c, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(13, 13), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.09;
    group.add(paper, flame, pool);
    // Intensity, not visibility, so toggling never recompiles shaders.
    const light = pointLight(group, 0, 3.4, 0, 0xffa040, 0, 20);
    root.add(group);
    solid(x, z, 1);
    placed.push({ x, z, r: 2 });
    const anim = { lit: false, light, aura, flame };
    questAnim.push(anim);
    const setLit = (lit) => {
      anim.lit = !!lit;
      paperMat.color.set(lit ? 0xffb850 : 0x3a4468);
      if (lit) paperMat.color.multiplyScalar(1.7);
      flame.visible = aura.visible = pool.visible = anim.lit;
      light.intensity = lit ? 48 : 0;
    };
    setLit(false);
    return { x, z, group, setLit };
  });

  // ---- Hidden shrines -----------------------------------------------------
  const matShrineGlow = glowMat(0x7fe8d8, 0.5);
  const shrines = SHRINES.map(([x, z, ry]) => {
    const group = new THREE.Group(), b = new Batch(0), k = new Kit(b);
    group.position.set(x, 0, z);
    group.rotation.y = ry;
    k.box(0, 0.2, 0, 2.4, 0.4, 2.2, STONE_D).box(0, 0.5, -0.1, 1.8, 0.24, 1.6, STONE);
    k.box(0, 1.2, -0.2, 1.15, 1.15, 0.95, WOOD).box(0, 1.2, 0.29, 0.72, 0.78, 0.06, 0x8ff0dc, { e: 1.2 }).box(0, 1.2, 0.33, 0.06, 0.8, 0.05, WOOD_D);
    k.roof(0, 1.78, -0.15, 2.3, 2.1, 0.85, 0x3f6673, { lift: 0.25 });
    k.torii(0, 0, 1.9, 2.3, 2.5);
    for (const s of [-1, 1]) k.box(s * 1.25, 0.45, 0.95, 0.34, 0.9, 0.34, STONE).ball(s * 1.25, 1.05, 0.95, 0.4, 0.44, 0.4, 0xb0aab4).box(s * 1.25, 0.8, 1, 0.42, 0.16, 0.42, 0xc23c30);
    for (let i = 0; i < 9; i++) k.ball(rr(-2.2, 2.2), 0.05, rr(-1.8, 0.2), rr(0.4, 0.9), rr(0.3, 0.6), rr(0.4, 0.9), pick([...rockTones, MOSS]), { d: 0, j: 0.3 });
    finish(b, group);
    glowSprite(group, 0, 1.3, 0.6, 4, matShrineGlow);
    root.add(group);
    lamp(x + Math.sin(ry) * 1.3, 1.3, z + Math.cos(ry) * 1.3, 5.5, 0x70e0d0, 1.1);
    solid(x, z, 1.25);
    placed.push({ x, z, r: 3.4 });
    return { x, z, group };
  });

  // Forest clearing: campfire, logs, glowing mushrooms, a cairn
  {
    const k = kit(-119, 0, -80);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; k.ball(Math.cos(a) * 0.95, 0.12, Math.sin(a) * 0.95, 0.5, 0.42, 0.5, STONE_D, { d: 0 }); }
    for (let i = 0; i < 4; i++) k.cyl(0, 0.3, 0, 0.12, 1.3, WOOD_D, { n: 5, rx: 1.1, ry: i * 0.8 });
    k.cone(0, 0.7, 0, 0.42, 1.2, 0xff7a20, { n: 6, e: 2 }).cone(0, 0.62, 0, 0.24, 0.85, 0xffe080, { n: 5, e: 2.4 });
    k.halo(0, 0.8, 0, 6.5, 0xff7a28, 0.7, { flick: 0.4 }).lamp(0, 1, 0, 12, 0xff8a30, 2);
    for (let i = 0; i < 6; i++) halo(-119, 0.8, -80, 0.35, 0xffa040, 0.9, { rise: 5, speed: rr(0.2, 0.4) });
    for (const a of [0.4, 2.3, 4.4]) k.cyl(Math.cos(a) * 2.7, 0.35, Math.sin(a) * 2.7, 0.34, 2, WOOD, { n: 7, rx: Math.PI / 2, ry: 0 });
    solid(-119, -80, 1.3);
    placed.push({ x: -119, z: -80, r: 5.5 });
    for (let i = 0; i < 70; i++) {
      const x = -108 + rr(-42, 42), z = -76 + rr(-36, 36);
      if (!clearSpot(x, z, 0.4, 2.6)) continue;
      const m = kit(x, 0, z, 0, rr(0.7, 1.5)), c = pick([TEAL, 0x7ab8ff, 0xb48aff]);
      for (let j = 0; j < 3; j++) { const mx = rr(-0.4, 0.4), mz = rr(-0.4, 0.4), mh = rr(0.25, 0.5); m.cyl(mx, mh / 2, mz, 0.05, mh, 0xd8d0c0, { n: 5 }).cone(mx, mh, mz, 0.2, 0.2, c, { n: 7, e: 1.1 }); }
      m.halo(0, 0.4, 0, 1.8, c, 0.38).lamp(0, 0.6, 0, 3, c, 0.7);
    }
  }
  // Market gate straddling the north lane
  {
    const gx = -6.6, gz = -9.4, k = kit(gx, 0, gz);
    sign("NIGHT MARKET", "until the last lantern", gx, 6.2, gz, 0, 5.4, 1.3);
    for (const s of [-1, 1]) {
      k.cyl(s * 3.1, 3.4, 0, 0.2, 6.8, VERMILION, { n: 8 }).lantern(s * 3.1, 4.2, 0.6, 0.9, RED);
      solid(gx + s * 3.1, gz, 0.4);
    }
    k.box(0, 7.1, 0, 7.6, 0.3, 0.4, VERMILION);
  }

  // ---- Terrain mesh -------------------------------------------------------
  // Spatial hash of baked lamps for quick lookup.
  const CELL = 8, grid = new Map();
  const cellKey = (i, j) => i * 4096 + j;
  function indexLamps() {
    for (const L of lamps) {
      for (let i = Math.floor((L.x - L.r) / CELL); i <= Math.floor((L.x + L.r) / CELL); i++)
        for (let j = Math.floor((L.z - L.r) / CELL); j <= Math.floor((L.z + L.r) / CELL); j++) {
          const k = cellKey(i, j);
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(L);
        }
    }
  }
  const lightOut = [0, 0, 0];
  function lightAt(x, y, z, nx, ny, nz) {
    let r = 0, g = 0, b = 0;
    const list = grid.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (list) for (let i = 0; i < list.length; i++) {
      const L = list[i], dx = L.x - x, dy = L.y - y, dz = L.z - z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= L.r * L.r) continue;
      const d = Math.sqrt(d2) || 0.001, f = 1 - d / L.r, nl = Math.max(0, (nx * dx + ny * dy + nz * dz) / d);
      const w = L.i * f * f * (0.3 + 0.9 * nl);
      r += L.c.r * w; g += L.c.g * w; b += L.c.b * w;
    }
    // Soft shoulder keeps overlapping lanterns from blowing out
    const m = Math.max(r, g, b), k = m > 0 ? (1.4 * (1 - Math.exp(-m / 1.15))) / m : 0;
    lightOut[0] = r * k; lightOut[1] = g * k; lightOut[2] = b * k;
    return lightOut;
  }
  function bake(g, matrix) {
    const p = g.attributes.position, n = g.attributes.normal, out = new Float32Array(p.count * 3), a = V(), b = V();
    for (let i = 0; i < p.count; i++) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(n, i);
      if (matrix) { a.applyMatrix4(matrix); b.transformDirection(matrix); }
      out.set(lightAt(a.x, a.y, a.z, b.x, b.y, b.z), i * 3);
    }
    g.setAttribute("baked", new THREE.BufferAttribute(out, 3));
    return g;
  }
  indexLamps();

  {
    const g = new THREE.PlaneGeometry(520, 420, 300, 246);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, cols = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = heightAt(x, z);
      p.setY(i, y);
      const n = fbm(x * 0.06 + 20, z * 0.06 + 20), n3 = noise(x * 0.45, z * 0.45);
      c.copy(col(0x3d6a4c)).lerp(col(0x6b8f4c), smooth(0.35, 0.72, n)).lerp(col(0x2f5a56), smooth(0.55, 0.2, n) * 0.6);
      c.lerp(col(0x2b4640), 0.75 * smooth(58, 36, Math.hypot(x + 108, z + 75)));
      c.lerp(col(0x8a7a86), 0.35 * smooth(46, 20, Math.hypot(x - 100, z + 88)));
      const rd = roadDist(x, z);
      c.lerp(col(0x7c6448), 0.75 * smooth(4.6, 1.8, rd + n3 * 1.2));
      c.lerp(col(0x766350), 0.6 * smooth(27, 16, Math.hypot(x - PLAZA.x, z - PLAZA.z) + n3 * 4));
      const wd = Math.min(riverDist(x, z) - 5.7, -lakeIn(x, z));
      c.lerp(col(0xa8916c), 0.85 * smooth(3.2, 0.2, wd + n3 * 1.4));
      if (y < -0.4) c.lerp(col(0x3a4660), 0.7);
      if (y > 1) c.lerp(col(0x35524f), smooth(1, 14, y) * 0.8);
      c.multiplyScalar(0.84 + n3 * 0.3);
      cols.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    g.computeVertexNormals();
    root.add(new THREE.Mesh(bake(g), matGround));
  }

  // Road ribbons, merged. Seven vertices across so lantern pools read clearly.
  {
    const pos = [], nor = [], cols = [], idx = [], c = new THREE.Color(), A = 6;
    roadPts.forEach((pts, ri) => {
      const stone = ri === 8, half = stone ? 2.3 : 2.05;
      const fine = [];
      for (let i = 0; i < pts.length - 1; i++) for (const t of [0, 0.5]) fine.push([lerp(pts[i][0], pts[i + 1][0], t), lerp(pts[i][1], pts[i + 1][1], t)]);
      fine.push(pts[pts.length - 1]);
      const base = pos.length / 3;
      fine.forEach(([x, z], i) => {
        const a = fine[Math.max(0, i - 1)], b = fine[Math.min(fine.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
        for (let j = 0; j <= A; j++) {
          const u = (j / A) * 2 - 1, edge = Math.abs(u) === 1 ? rr(-0.22, 0.22) : 0, w = u * half + edge;
          pos.push(x - (dz / l) * w, 0.028 + ri * 0.002, z + (dx / l) * w);
          nor.push(0, 1, 0);
          c.set(stone ? 0x928c98 : 0xb08d64).multiplyScalar((Math.abs(u) > 0.9 ? 0.62 : Math.abs(Math.abs(u) - 0.4) < 0.15 ? 0.86 : 1) * rr(0.86, 1.1));
          cols.push(c.r, c.g, c.b);
        }
        // Stop at the plaza rim so ribbons never fight with the cobbles
        if (i && Math.hypot(a[0] - PLAZA.x, a[1] - PLAZA.z) > PLAZA.r - 0.6 && Math.hypot(x - PLAZA.x, z - PLAZA.z) > PLAZA.r - 0.6) for (let j = 0; j < A; j++) {
          const q = base + (i - 1) * (A + 1) + j, r = q + A + 1;
          idx.push(q, q + 1, r, q + 1, r + 1, r);
        }
      });
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    g.setIndex(idx);
    root.add(new THREE.Mesh(bake(g), matRoad));
  }

  // ---- Water --------------------------------------------------------------
  // Greedy spread of lamps for in-shader reflections.
  function reflectLamps(n, gap, test) {
    const out = [];
    for (const L of lamps) {
      if (out.length >= n) break;
      if (L.y < 0 || L.i < 0.4 || !test(L)) continue;
      if (out.every((q) => Math.hypot(q.x - L.x, q.z - L.z) > gap)) out.push(L);
    }
    const p = [], c = [];
    for (let i = 0; i < n; i++) {
      const L = out[i];
      p.push(L ? new THREE.Vector3(L.x, L.y, L.z) : new THREE.Vector3(0, -999, 0));
      c.push(L ? new THREE.Vector3(L.c.r, L.c.g, L.c.b) : new THREE.Vector3());
    }
    return { p, c, n };
  }
  const REFLECT = (n) => `uniform vec3 uLP[${n}]; uniform vec3 uLC[${n}];
    vec3 lampGlints(vec3 w, vec3 R, float sharp){ vec3 s = vec3(0.);
      for (int i = 0; i < ${n}; i++) { vec3 L = uLP[i] - w; float d = length(L);
        s += uLC[i] * pow(max(dot(R, L / d), 0.), sharp) / (1. + d * d * .0022); }
      return s; }`;
  const WORLD_VERT = `varying vec3 vW;
    #include <fog_pars_vertex>
    void main(){ vec4 wp = modelMatrix * vec4(position, 1.); vW = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
    }`;
  function waterMaterial(L, deep, ripple) {
    return shader({
      side: THREE.DoubleSide, uniforms: { uLP: { value: L.p }, uLC: { value: L.c } }, vertexShader: WORLD_VERT,
      fragmentShader: `varying vec3 vW; uniform float uTime;
        #include <fog_pars_fragment>
        ${GLSL_NOISE} ${GLSL_SKY} ${REFLECT(L.n)}
        float hgt(vec2 p){ return n2(p * .55 + vec2(uTime * .35, uTime * .2)) + .5 * n2(p * 1.5 - vec2(uTime * .5, -uTime * .3)) + .22 * n2(p * 3.7 + uTime * .8); }
        void main(){
          vec2 p = vW.xz; vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
          float e = .12, h = hgt(p);
          vec2 g = vec2(hgt(p + vec2(e, 0.)) - h, hgt(p + vec2(0., e)) - h) / e;
          float amp = ${ripple.toFixed(3)} / (1. + dist * .012);
          // Drizzle rings
          vec2 cell = floor(p * .7), f = fract(p * .7) - .5; float rn = h21(cell);
          vec2 o = f - (vec2(rn, h21(cell + 7.)) - .5) * .5; float age = fract(uTime * .7 + rn * 9.), rl = length(o);
          float rg = sin((rl - age * .4) * 60.) * (1. - smoothstep(0., .05, abs(rl - age * .4))) * (1. - age);
          vec3 N = normalize(vec3(-g.x * amp + o.x * rg * 1.2 / (1. + dist * .05), 1., -g.y * amp + o.y * rg * 1.2 / (1. + dist * .05)));
          vec3 R = reflect(-V, N); R.y = abs(R.y) + .015; R = normalize(R);
          float F = .2 + .8 * pow(1. - max(dot(N, V), 0.), 2.6);
          vec3 c = mix(${linear(deep)}, skyColor(R) * 1.1, F);
          c += lampGlints(vW, R, 240.) * 1.5 + lampGlints(vW, R, 26.) * .10;
          c += ${linear(0xdfe6ff)} * pow(max(dot(R, MOON), 0.), 420.) * 1.6;
          c += ${linear(0x9fc0ff)} * smoothstep(1.36, 1.6, h) * .05;
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
  }
  {
    // Lake disc, falls pool and river ribbon share one mesh; the terrain cuts the shoreline.
    const pos = [], idx = [];
    const disc = (x, z, rx, rz, n) => {
      const b = pos.length / 3;
      pos.push(x, WATER_Y, z);
      for (let i = 0; i <= n; i++) pos.push(x + Math.cos((i / n) * TAU) * rx, WATER_Y, z + Math.sin((i / n) * TAU) * rz);
      for (let i = 1; i <= n; i++) idx.push(b, b + i + 1, b + i);
    };
    disc(LAKE.x, LAKE.z, LAKE.rx, LAKE.rz, 72);
    disc(POOL.x, POOL.z, POOL.r, POOL.r, 24);
    const b = pos.length / 3;
    riverPts.forEach(([x, z], i) => {
      const a = riverPts[Math.max(0, i - 1)], c = riverPts[Math.min(riverPts.length - 1, i + 1)], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz);
      pos.push(x - (dz / l) * 5.6, WATER_Y, z + (dx / l) * 5.6, x + (dz / l) * 5.6, WATER_Y, z - (dx / l) * 5.6);
      if (i) { const q = b + i * 2; idx.push(q - 2, q - 1, q, q - 1, q + 1, q); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    lamps.unshift({ x: -66, y: 21, z: 74, r: 1, c: col(0xffd890), i: 1 });
    const L = reflectLamps(22, 6.5, (l) => lakeIn(l.x, l.z) > -8 && l.x < -56 || riverDist(l.x, l.z) < 8.5 && l.y > 1.2);
    lamps.shift();
    root.add(new THREE.Mesh(g, waterMaterial(L, 0x12365c, 0.16)));

    const pg = new THREE.BufferGeometry();
    pg.setAttribute("position", new THREE.Float32BufferAttribute(paddyWater.pos, 3));
    pg.setIndex(paddyWater.idx);
    root.add(new THREE.Mesh(pg, waterMaterial(reflectLamps(14, 9, (l) => inTerrace(l.x, l.z, 1)), 0x21485c, 0.05)));

    // Rain-wet plaza: lantern reflections smeared over the cobbles.
    const W = reflectLamps(16, 4.6, (l) => Math.hypot(l.x - PLAZA.x, l.z - PLAZA.z) < PLAZA.r && l.y > 1.8);
    const wet = new THREE.Mesh(new THREE.RingGeometry(3.1, PLAZA.r, 48, 1), shader({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
      uniforms: { uLP: { value: W.p }, uLC: { value: W.c } }, vertexShader: WORLD_VERT,
      fragmentShader: `varying vec3 vW; uniform float uTime;
        ${GLSL_NOISE} ${GLSL_SKY} ${REFLECT(W.n)}
        void main(){
          vec2 p = vW.xz; vec3 V = normalize(cameraPosition - vW);
          float a = n2(p * 2.6), b = n2(p * 2.6 + 31.);
          float pud = smoothstep(.42, .66, n2(p * .42 + 5.));
          float amp = mix(.22, .035, pud);
          vec3 N = normalize(vec3((a - .5) * amp, 1., (b - .5) * amp));
          vec3 R = reflect(-V, N); float F = .22 + .78 * pow(1. - max(V.y, 0.), 3.);
          vec3 c = lampGlints(vW, R, mix(34., 150., pud)) * mix(.42, 1.1, pud) + skyColor(R) * pud * .5;
          gl_FragColor = vec4(c * F, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    wet.rotation.x = -Math.PI / 2;
    wet.position.set(PLAZA.x, 0.075, PLAZA.z);
    wet.renderOrder = 1;
    root.add(wet);
  }
  // Keep walkers out of open water, leaving the bridge and dock free.
  for (let i = 0; i < riverPts.length; i += 2) {
    const [x, z] = riverPts[i];
    if (Math.abs(z - BRIDGE.z) > 8.4 && z > -96 && lakeIn(x, z) < 6) solid(x, z, 4.9);
  }
  for (const s of [-1, 1]) for (let x = -17.6; x < -4; x += 2.2) solid(x, BRIDGE.z + s * 5.3, 1.75);
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * TAU, x = LAKE.x + Math.cos(a) * (LAKE.rx - 4.4), z = LAKE.z + Math.sin(a) * (LAKE.rz - 4.4);
    if (x > DOCK.x0 - 4 && Math.abs(z - DOCK.z) < DOCK.hw + 4.6) continue;
    solid(x, z, 4);
  }

  // ---- Instanced foliage and rocks ----------------------------------------
  function instanced(geo, mat, items, { litY = 1.5 } = {}) {
    const mesh = new THREE.InstancedMesh(geo, mat, items.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const p = V(), s = V(), c = new THREE.Color(), bk = new Float32Array(items.length * 3);
    items.forEach((t, i) => {
      m.compose(p.set(t.x, t.y || 0, t.z), q.setFromEuler(e.set(t.rx || 0, t.ry || 0, t.rz || 0)), s.set(t.s, t.sy || t.s, t.s));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.set(t.c ?? 0xffffff).multiplyScalar(t.m ?? 1));
      bk.set(lightAt(t.x, (t.y || 0) + litY, t.z, 0, 0.45, 0), i * 3);
    });
    if (mat !== matPaper) geo.setAttribute("baked", new THREE.InstancedBufferAttribute(bk, 3));
    mesh.computeBoundingSphere();
    root.add(mesh);
    return mesh;
  }
  // Paper lantern: glowing ribbed belly with dark caps and a tassel
  const matPaper = new THREE.MeshBasicMaterial({ vertexColors: true });
  matPaper.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace("#include <color_vertex>", `#include <color_vertex>
        #ifdef USE_INSTANCING
          vColor *= .92 + .08 * sin(uTime * 7. + instanceMatrix[3].x * 5.) * sin(uTime * 3.1 + instanceMatrix[3].z * 3.);
        #endif`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float ph = instanceMatrix[3].x * .8 + instanceMatrix[3].z * .6;
          transformed.x += sin(uTime * 1.5 + ph) * .09 * (.6 - position.y); transformed.z += cos(uTime * 1.2 + ph) * .07 * (.6 - position.y);
        #endif`);
  };
  matPaper.customProgramCacheKey = () => "vale-paper";
  {
    const g = geoOf((k) => {
      k.cyl(0, 0.44, 0, 0.17, 0.1, INK, { n: 8 }).cyl(0, -0.44, 0, 0.17, 0.1, INK, { n: 8 }).box(0, -0.62, 0, 0.05, 0.28, 0.05, 0xc23c30);
      const prof = [[0.4, 0.2], [0.26, 0.36], [0.09, 0.44], [-0.09, 0.44], [-0.26, 0.36], [-0.4, 0.2]], n = 10;
      for (let j = 0; j < 5; j++) for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, [y0, r0] = prof[j], [y1, r1] = prof[j + 1];
        k.quad([[Math.cos(a) * r0, y0, Math.sin(a) * r0], [Math.cos(b) * r0, y0, Math.sin(b) * r0], [Math.cos(b) * r1, y1, Math.sin(b) * r1], [Math.cos(a) * r1, y1, Math.sin(a) * r1]],
          0xfff4d8, [1.05, 1.5, 2.0, 1.75, 1.2][j] * (i % 2 ? 0.93 : 1.04), [0, 0, 0]);
      }
    });
    instanced(g, matPaper, papers.map((p) => ({ x: p.x, y: p.y, z: p.z, s: p.s, c: p.c, ry: p.x * 3 })));
  }
  instanced(geoOf((k) => {
    k.box(0, 0.12, 0, 0.5, 0.24, 0.5, STONE_D).box(0, 1.75, 0, 0.17, 3.4, 0.17, WOOD_D).beam(-0.25, 3.32, 0, 1.2, 3.32, 0, 0.12, WOOD_D).beam(0, 2.75, 0, 0.55, 3.28, 0, 0.09, WOOD_D);
    k.box(0.95, 3.22, 0, 0.03, 0.12, 0.03, INK).cone(0.95, 3.55, 0, 0.62, 0.34, 0x4d5788, { n: 4, ry: Math.PI / 4 });
  }), matProp, posts.map((p) => ({ x: p.x, z: p.z, ry: p.ry, s: 1 })), { litY: 2 });

  const pines = [], rounds = [], blossoms = [];
  {
    const nearRoadSolid = (x, z, r) => { if (roadDist(x, z) < 16 || Math.hypot(x - PLAZA.x, z - PLAZA.z) < 40) solid(x, z, r); };
    const pineTones = [0x3f7a62, 0x356a5c, 0x4c8562, 0x2f5f5a], leafTones = [0x6f9a4c, 0x5a8a50, 0x86a24a, 0xc98a3c, 0xb8663a, 0x4f8058], pinks = [0xf4a4c0, 0xf8bcd0, 0xe88aae, 0xffd0dc];
    let tries = 0;
    while (pines.length < 470 && tries++ < 9000) {
      const a = rnd() * TAU, r = Math.sqrt(rnd()) * 58, x = -106 + Math.cos(a) * r * 1.15, z = -74 + Math.sin(a) * r * 0.86;
      if (!clearSpot(x, z, 1.1, 2.3)) continue;
      const s = rr(0.8, 1.5);
      pines.push({ x, z, s, sy: s * rr(0.95, 1.3), ry: rnd() * TAU, c: pick(pineTones), m: rr(0.8, 1.15) });
      placed.push({ x, z, r: 0.95 });
      nearRoadSolid(x, z, 0.55);
    }
    tries = 0;
    while (rounds.length + blossoms.length < 330 && tries++ < 6000) {
      const x = rr(-164, 164), z = rr(-120, 120);
      if (!clearSpot(x, z, 1.7, 2.2)) continue;
      const temple = Math.hypot(x - 100, z + 88) < 52, near = Math.hypot(x - PLAZA.x, z - PLAZA.z) < 52;
      const s = rr(0.85, 1.4), t = { x, z, s, sy: s * rr(0.9, 1.2), ry: rnd() * TAU };
      if (rnd() < (temple ? 0.75 : near ? 0.4 : 0.1)) blossoms.push({ ...t, c: pick(pinks) });
      else if (z < -60 && rnd() < 0.6 || rnd() < 0.16) pines.push({ ...t, c: pick(pineTones) });
      else rounds.push({ ...t, c: pick(leafTones), m: rr(0.8, 1.1) });
      placed.push({ x, z, r: 1.4 });
      nearRoadSolid(x, z, 0.6);
    }
    // Hand-placed frames: temple blossoms on the terrace, pines on the falls cliff
    for (const [x, z, y] of [[88, -93, 4.4], [111.5, -91.5, 4.4], [84, -99, 2.2], [116.8, -99, 2.2], [92, -86, 0], [108.5, -86, 0], [90, -108, 6.6], [100, -112, 6.6], [83, -90, 0], [117, -89, 0]])
      blossoms.push({ x, z, y, s: rr(1, 1.35), ry: rnd() * TAU, c: pick(pinks) });
    for (let x = -46; x < 40; x += 1.9) {
      const off = Math.abs(x + 4), tiers = Math.max(1, Math.round(5.2 - off / 10 + noise(Math.round((x + 46) / 3.9) * 1.17 - 13.8, 2) * 1.2));
      if (off < 6) continue;
      const s = rr(0.7, 1.25);
      pines.push({ x, z: -101 - tiers * 1.1 - rr(0, 5), y: tiers * 4.05 - 0.6, s, ry: rnd() * TAU, c: pick(pineTones), m: 0.95 });
    }
    // Wooded foothills beyond the map edge
    for (let i = 0; i < 1500 && pines.length < 1150; i++) {
      const x = rr(-245, 245), z = rr(-195, 195);
      if (Math.abs(x) < 171 && Math.abs(z) < 126) continue;
      if (Math.abs(z - TRACK_Z) < 7 && x > 0) continue;
      const s = rr(1, 2);
      pines.push({ x, z, y: heightAt(x, z) - 0.4, s, sy: s * 1.2, ry: rnd() * TAU, c: pick(pineTones), m: 0.75 });
    }
  }
  instanced(geoOf((k) => {
    k.cyl(0, 0.7, 0, 0.24, 1.6, 0x5c4034, { n: 5 });
    [[1.55, 1.75, 2.0], [2.75, 1.4, 1.8], [3.85, 1.05, 1.6], [4.85, 0.66, 1.4]].forEach(([y, r, h], i) => k.cone(0, y, 0, r, h, 0xffffff, { n: 7, ry: i * 0.5, g: 0.62 }));
  }), matTree, pines);
  const crown = geoOf((k) => {
    k.cyl(0, 0.85, 0, 0.24, 1.9, 0x6a4638, { n: 5, top: 0.7 }).beam(0, 1.3, 0, 0.8, 2.3, 0.2, 0.15, 0x6a4638).beam(0, 1.2, 0, -0.75, 2.2, -0.3, 0.14, 0x6a4638);
    for (const [x, y, z, s] of [[0, 3.05, 0, 2.5], [1.05, 2.5, 0.3, 1.75], [-1, 2.45, -0.35, 1.8], [0.15, 2.4, -1.05, 1.6], [-0.2, 2.5, 1.05, 1.65]]) k.ball(x, y, z, s, s * 0.82, s, 0xffffff, { g: 0.55, j: 0.12, d: 1 });
  });
  instanced(crown, matTree, rounds, { litY: 2.4 });
  instanced(crown.clone(), matTree, blossoms, { litY: 2.4 });

  {
    const blade = geoOf((k) => {
      for (let i = 0; i < 5; i++) {
        const a = i * 1.257, x = Math.cos(a) * 0.12, z = Math.sin(a) * 0.12, c = Math.cos(a + 1.5) * 0.06, s = Math.sin(a + 1.5) * 0.06, h = 0.42 + (i % 3) * 0.12;
        _a.set(x - c, 0, z - s); _b.set(x + c, 0, z + s); _c.set(x * 2.6, h, z * 2.6);
        k.emit(_a, _b, _c, col(0xffffff), 1, 0, 0.5, 0.5, 1.15);
      }
    });
    // Upward normals make tufts shade like the meadow they stand in.
    const n = blade.attributes.normal;
    for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
    const grass = [], tones = [0x5f9450, 0x76a552, 0x4b7f56, 0x8fae58];
    for (let i = 0; i < 22000 && grass.length < 8200; i++) {
      const close = i % 3 && roadPts[i % 8], p = close ? close[Math.floor(rnd() * close.length)] : null;
      const x = p ? p[0] + rr(-11, 11) : rr(-166, 166), z = p ? p[1] + rr(-11, 11) : rr(-121, 121);
      if (Math.hypot(x - PLAZA.x, z - PLAZA.z) < 16.3 || roadDist(x, z) < 2.35 || riverDist(x, z) < 6 || lakeIn(x, z) > -0.4 || inTerrace(x, z)) continue;
      if (Math.hypot(x - HILL.x, z - HILL.z) < 19.6 || x > 84 && x < 134 && z > -3 && z < 18 || x > 50 && Math.abs(z - TRACK_Z) < 2.4) continue;
      grass.push({ x, z, s: rr(0.8, 1.7), ry: rnd() * TAU, c: pick(tones), m: rr(0.8, 1.15) });
    }
    instanced(blade, matGrass, grass, { litY: 0.3 });
    instanced(blade.clone(), matGrass, rice.map((r) => ({ x: r[0], y: r[1], z: r[2], s: r[3], c: r[4], ry: rnd() * TAU })), { litY: 0.4 });

    // Reeds along the shore and river
    const reeds = [];
    for (let i = 0; i < 1100; i++) {
      const a = rnd() * TAU, r = rr(0.955, 1.025), x = LAKE.x + Math.cos(a) * LAKE.rx * r, z = LAKE.z + Math.sin(a) * LAKE.rz * r;
      if (noise(x * 0.18, z * 0.18) < 0.48 || x > -90 && Math.abs(z - DOCK.z) < 5) continue;
      reeds.push({ x, z, y: Math.max(heightAt(x, z), -1.2), s: rr(1.4, 2.2), sy: rr(2.8, 4.4), ry: rnd() * TAU, c: pick([0x86945a, 0xa89a5c, 0x64864e]) });
    }
    if (reeds.length) instanced(blade.clone(), matGrass, reeds, { litY: 0.8 });

    const flower = geoOf((k) => {
      k.box(0, 0.16, 0, 0.03, 0.32, 0.03, 0x4a6a3a);
      for (let i = 0; i < 5; i++) { const a = i * 1.257; k.ball(Math.cos(a) * 0.09, 0.34, Math.sin(a) * 0.09, 0.13, 0.07, 0.13, 0xffffff, { d: 0 }); }
    });
    const flowers = [];
    for (let i = 0; i < 2600 && flowers.length < 700; i++) {
      const x = rr(-160, 160), z = rr(-115, 115);
      if (noise(x * 0.09 + 50, z * 0.09) < 0.52 || !clearSpot(x, z, 0.1, 2.3)) continue;
      flowers.push({ x, z, s: rr(0.9, 1.6), ry: rnd() * TAU, c: pick([0xffe08a, 0xf6a6c8, 0xe8e4ff, 0xff9a7a, 0xb8a0ff]) });
    }
    instanced(flower, matGrass, flowers, { litY: 0.3 });

    const rocks = [];
    for (let i = 0; i < 2400 && rocks.length < 420; i++) {
      const bank = i % 2, p = pick(riverPts), x = bank ? p[0] + rr(-8, 8) : rr(-164, 164), z = bank ? p[1] + rr(-8, 8) : rr(-120, 120);
      const rd = riverDist(x, z);
      if (roadDist(x, z) < 2.9 || Math.hypot(x - PLAZA.x, z - PLAZA.z) < 16.6 || bank && (rd < 4 || rd > 7.5) || !bank && !clearSpot(x, z, 0.4) || lakeIn(x, z) > 1 || Math.abs(z + 40) < 3.4 && x > -26 && x < 5) continue;
      const s = rr(0.3, bank ? 1.1 : 0.9);
      rocks.push({ x, z, y: heightAt(x, z) + s * 0.12, s, sy: s * rr(0.6, 0.9), ry: rnd() * TAU, rx: rr(-0.3, 0.3), c: pick([0x8a8ca6, 0x747892, 0x9a94a0]) });
    }
    instanced(geoOf((k) => k.ball(0, 0, 0, 1.5, 1.3, 1.4, 0xffffff, { d: 0, j: 0.4 })), matProp, rocks, { litY: 0.4 });

    // Flagstones worn into the lanes
    const flags2 = [];
    roadPts.forEach((pts, ri) => {
      if (ri === 3) return;
      for (const [x, z] of pts) for (let i = 0; i < 3; i++) {
        const px = x + rr(-1.5, 1.5), pz = z + rr(-1.5, 1.5);
        if (Math.hypot(px - PLAZA.x, pz - PLAZA.z) < 16 || Math.abs(pz - TRACK_Z) < 2.4 && px > 50) continue;
        flags2.push({ x: px, z: pz, y: 0.03, s: rr(0.35, 0.72), sy: 0.6, ry: rnd() * TAU, c: pick([0xb09c86, 0x9c8f88, 0xc2a888]) });
      }
    });
    instanced(geoOf((k) => k.cyl(0, 0, 0, 0.62, 0.07, 0xffffff, { n: 6, g: 0 })), matProp, flags2, { litY: 0.2 });
  }

  // ---- Bake and add merged scenery ----------------------------------------
  for (const { g, emissive } of land.geometries()) root.add(new THREE.Mesh(emissive ? g : bake(g), emissive ? matEmissive : matSolid));
  for (const g of bakeQueue) { bake(g, g.userData.bakeAt); delete g.userData.bakeAt; }
  {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(flags.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(flags.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(flags.col, 3));
    g.setAttribute("sway", new THREE.Float32BufferAttribute(flags.sway, 1));
    root.add(new THREE.Mesh(bake(g), matCloth));
    const s = new THREE.BufferGeometry();
    s.setAttribute("position", new THREE.Float32BufferAttribute(strings, 3));
    root.add(new THREE.LineSegments(s, new THREE.LineBasicMaterial({ color: 0x3a2a34 })));
  }
  // Soft contact shadows under everything that was placed
  {
    const spots = placed.filter((p) => p.r > 0.9), g = new THREE.PlaneGeometry(2, 2);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: spriteTex, color: 0x060818, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), spots.length);
    const mt = new THREE.Matrix4();
    spots.forEach((p, i) => { const r = p.r < 2 ? p.r * 2.2 : p.r * 1.35; m.setMatrixAt(i, mt.makeScale(r, 1, r).setPosition(p.x, 0.045, p.z)); });
    m.computeBoundingSphere();
    root.add(m);
  }

  // ---- Atmosphere: sky lanterns, hillside lights, mist --------------------
  for (let i = 0; i < 70; i++) {
    const a = rnd() * TAU, r = 8 + rnd() * 62;
    halo(PLAZA.x + Math.cos(a) * r, 13 + rr(0, 6), PLAZA.z - 14 + Math.sin(a) * r, rr(1.6, 2.8), pick([GOLD, AMBER, AMBER]), 0.95, { rise: 55, speed: rr(0.007, 0.015), flick: 0.15 });
  }
  for (let i = 0; i < 90; i++) {
    const a = rnd() * TAU, x = Math.cos(a) * rr(185, 235), z = Math.sin(a) * rr(138, 185), n = 1 + Math.floor(rnd() * 3);
    for (let j = 0; j < n; j++) { const px = x + rr(-5, 5), pz = z + rr(-5, 5); halo(px, heightAt(px, pz) + 2.2, pz, rr(2, 3.4), pick([GOLD, AMBER, CREAM]), 0.95, { flick: 0.2 }); }
  }
  for (let i = 0; i < 26; i++) mist(LAKE.x + rr(-44, 44), 0.6, LAKE.z + rr(-28, 28), rr(12, 22), 0x7f8ad0, 0.10);
  for (let i = 0; i < 30; i++) mist(-106 + rr(-52, 52), rr(0.8, 2.5), -76 + rr(-42, 42), rr(12, 24), 0x6a86c4, 0.13);
  for (let i = 0; i < 26; i++) { const a = rnd() * TAU; mist(Math.cos(a) * 178, rr(3, 9), Math.sin(a) * 134, rr(34, 60), 0x5a5aa6, 0.17); }
  for (let i = 0; i < 12; i++) { const p = pick(riverPts); mist(p[0], 0, p[1], rr(7, 12), 0x8a9ae0, 0.09); }

  function billboards(list, additive) {
    const g = new THREE.InstancedBufferGeometry(), n = list.length;
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = new Float32Array(n * 4), cl = new Float32Array(n * 4), an = new Float32Array(n * 4);
    list.forEach((b, i) => {
      const c = col(b.c);
      at.set([b.x, b.y, b.z, b.size / 2], i * 4);
      cl.set([c.r, c.g, c.b, b.a], i * 4);
      an.set([b.phase, b.rise, b.speed, b.flick], i * 4);
    });
    g.setAttribute("aAt", new THREE.InstancedBufferAttribute(at, 4));
    g.setAttribute("aCol", new THREE.InstancedBufferAttribute(cl, 4));
    g.setAttribute("aAnim", new THREE.InstancedBufferAttribute(an, 4));
    g.instanceCount = n;
    const m = new THREE.Mesh(g, shader({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `attribute vec4 aAt, aCol, aAnim; uniform float uTime; varying vec2 vP; varying vec4 vC;
        #include <fog_pars_vertex>
        void main(){
          vP = position.xy; vC = aCol; vec3 c = aAt.xyz; float s = aAt.w;
          if (aAnim.y > 0.) {
            float k = fract(aAnim.x + uTime * aAnim.z);
            c.y += k * aAnim.y; c.x += sin(uTime * .3 + aAnim.x * 6.) * k * aAnim.y * .08 + k * aAnim.y * .12;
            vC.a *= smoothstep(0., .12, k) * (1. - smoothstep(.55, 1., k));
            ${additive ? "" : "s *= .6 + k * 1.5;"}
          }
          vC.a *= 1. - aAnim.w * (.5 + .5 * sin(uTime * 5.3 + aAnim.x) * sin(uTime * 2.7 + aAnim.x * 2.));
          vec4 mvPosition = viewMatrix * vec4(c, 1.);
          float near = -mvPosition.z;
          vC.a *= smoothstep(${additive ? ".6, 3.5" : "s * .5, s * 2."}, near);
          // Nudge toward the eye so halos are not cut by their own lantern
          mvPosition.xyz *= 1. - min(${additive ? "s * .35" : "0."}, near * .3) / max(near, .01);
          mvPosition.xy += position.xy * s;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `varying vec2 vP; varying vec4 vC;
        #include <fog_pars_fragment>
        ${GLSL_FOGFADE}
        void main(){
          float r = length(vP); if (r > 1.) discard;
          float a = ${additive ? "pow(1. - r, 2.6) * .8 + exp(-r * r * 38.) * .55" : "pow(1. - r * r, 2.)"};
          gl_FragColor = vec4(vC.rgb, a * vC.a * mix(1., fogFade(), ${additive ? ".62" : ".8"}));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    m.frustumCulled = false;
    m.renderOrder = additive ? 5 : 4;
    root.add(m);
  }
  billboards(mists, false);
  billboards(glows, true);

  // ---- Fireflies ----------------------------------------------------------
  // group.children[i] matches positions[i], so a caught firefly can be hidden.
  const fireflies = { group: new THREE.Group(), positions: [] };
  {
    const mats = [glowMat(0xd8ff7a, 1), glowMat(0xffe27a, 1)];
    let guard = 0;
    while (fireflies.positions.length < 40 && guard++ < 4000) {
      const lake = fireflies.positions.length < 22;
      const a = lake ? rr(-0.5, 2.4) : rnd() * TAU, r = rr(3, 13.5);
      const x = lake ? LAKE.x + Math.cos(a) * (LAKE.rx + rr(1.5, 7)) : TERRACE.x + Math.cos(a) * r;
      const z = lake ? LAKE.z + Math.sin(a) * (LAKE.rz + rr(1.5, 7)) : TERRACE.z + Math.sin(a) * r;
      if (colliders.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 0.8)) continue;
      fireflies.positions.push({ x, z });
      glowSprite(fireflies.group, x, 1.2, z, 0.9, mats[fireflies.positions.length % 2]);
    }
    root.add(fireflies.group);
  }

  // Freeze transforms of everything that never moves.
  root.updateMatrixWorld(true);
  const moving = new Set([root, beam, trainGroup, fireflies.group, ...boats.map((b) => b.g), ...questLanterns.map((q) => q.group), ...shrines.map((s) => s.group)]);
  for (const o of root.children) if (!moving.has(o)) o.matrixAutoUpdate = false;

  // ---- Per-frame animation (allocation-free) ------------------------------
  function update(t, dt) {
    uTime.value = t;
    beam.rotation.y = t * 0.38;
    for (let i = 0; i < boats.length; i++) {
      const b = boats[i];
      b.g.position.y = WATER_Y + 0.12 + Math.sin(t * 0.9 + b.p) * 0.09;
      b.g.rotation.x = Math.sin(t * 0.8 + b.p) * 0.045;
      b.g.rotation.z = Math.sin(t * 0.63 + b.p * 2) * 0.03;
      b.g.rotation.y = b.ry + Math.sin(t * 0.2 + b.p) * 0.08;
    }
    for (let i = 0; i < puffs.length; i++) {
      const k = (t * 0.16 + i / puffs.length) % 1, p = puffs[i];
      p.position.set(-19.4 + k * 6.5, 5 + k * 6.5, Math.sin(i * 2.4 + t * 0.4) * k * 1.2);
      p.scale.setScalar(1.3 + k * 6);
      p.material.opacity = 0.5 * Math.min(1, k * 8) * (1 - k);
    }
    for (let i = 0; i < questAnim.length; i++) {
      const q = questAnim[i];
      if (!q.lit) continue;
      const f = 1 + Math.sin(t * 9 + i * 3) * 0.05 + Math.sin(t * 5.3 + i) * 0.05;
      q.light.intensity = 48 * f;
      q.aura.scale.setScalar(7.5 * f);
      q.flame.scale.set(f, 1.7 * f, f);
    }
    const flies = fireflies.group.children;
    for (let i = 0; i < flies.length; i++) {
      const f = flies[i], o = fireflies.positions[i];
      f.position.set(o.x + Math.sin(t * 0.6 + i * 1.7) * 0.7, 1.25 + Math.sin(t * 0.9 + i * 2.3) * 0.5, o.z + Math.cos(t * 0.5 + i) * 0.7);
      f.scale.setScalar(0.45 + 0.6 * Math.max(0, Math.sin(t * 2.1 + i * 1.9)));
    }
  }
  update(0, 0);

  return {
    colliders,
    questLanterns,
    shrines,
    checkpoints: [{ x: 36, z: 3.7 }, { x: 83, z: 6 }, { x: 85.6, z: 38 }, { x: 45, z: 42.2 }],
    fireflies,
    train: { group: trainGroup },
    update,
    districtAt,
    spawn: { x: -10, z: 16 },
    bikeSpawn: { x: -6, z: 14 },
  };
}
