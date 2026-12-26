const TAU = Math.PI * 2;

// The same soft falloff works for a circular glow and a stretched mist bank.
function radialMap(THREE, size, stops) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const r = size / 2;
  const gradient = ctx.createRadialGradient(r, r, 0, r, r, r);
  for (const [at, color] of stops) gradient.addColorStop(at, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeDome(THREE) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, toneMapped: false,
    uniforms: {
      zenith: { value: new THREE.Color(0x0c1035) },
      dusk: { value: new THREE.Color(0x383973) },
      horizon: { value: new THREE.Color(0x82719a) },
      amber: { value: new THREE.Color(0xffac59) }
    },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 direction;
      uniform vec3 zenith, dusk, horizon, amber;
      void main() {
        vec3 d = normalize(direction);
        float h = max(d.y, 0.0);
        vec3 sky = mix(horizon, dusk, smoothstep(0.0, 0.29, h));
        sky = mix(sky, zenith, smoothstep(0.18, 0.88, h));
        float west = pow(max(-d.x, 0.0), 3.0);
        sky = mix(sky, amber, west * exp(-8.0 * h));
        gl_FragColor = vec4(sky, 1.0);
        #include <colorspace_fragment>
      }`
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), material);
  dome.renderOrder = -1000;
  // The opaque dome draws before its transparent children. Move the whole sky
  // together, after culling, so even the map edges have the same horizon.
  dome.onBeforeRender = function (renderer, scene, camera) {
    this.position.setFromMatrixPosition(camera.matrixWorld);
    this.scale.setScalar(camera.far * 0.95);
    this.updateMatrixWorld(true);
  };
  return dome;
}

function makeStars(THREE) {
  const count = 900;
  const positions = new Float32Array(count * 3);
  const traits = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * TAU;
    const y = 0.08 + Math.random() * 0.92;
    const radius = Math.sqrt(1 - y * y);
    positions[3 * i] = radius * Math.cos(angle);
    positions[3 * i + 1] = y;
    positions[3 * i + 2] = radius * Math.sin(angle);
    traits[4 * i] = 1.4 + 2.8 * Math.random() ** 3;
    traits[4 * i + 1] = (0.35 + Math.random() * 0.65) * Math.min(1, y * 4);
    traits[4 * i + 2] = Math.random() * TAU;
    traits[4 * i + 3] = 0.7 + Math.random() * 2.2;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('traits', new THREE.BufferAttribute(traits, 4));
  const material = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    toneMapped: false,
    vertexShader: `
      uniform float time;
      attribute vec4 traits;
      varying float brightness;
      void main() {
        float pulse = sin(traits.z + time * traits.w);
        brightness = traits.y * (0.76 + 0.24 * pulse);
        gl_PointSize = traits.x + 0.25 * pulse;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying float brightness;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        float alpha = brightness * (1.0 - smoothstep(0.08, 0.5, r));
        gl_FragColor = vec4(0.8, 0.87, 1.0, alpha);
        #include <colorspace_fragment>
      }`
  });
  const stars = new THREE.Points(geometry, material);
  stars.scale.setScalar(0.98);
  stars.renderOrder = -30;
  return stars;
}

function makeMoon(THREE) {
  // A sharp paper-white disc and its diffuse halo share one billboard.
  const map = radialMap(THREE, 512, [
    [0, '#fffef1'], [0.185, '#fff0cc'], [0.195, '#fffbe4'],
    [0.2, 'rgba(255,231,186,.53)'], [0.3, 'rgba(255,221,183,.23)'],
    [0.55, 'rgba(237,208,199,.09)'], [1, 'rgba(213,198,255,0)']
  ]);
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({
    map, fog: false, depthWrite: false, toneMapped: false
  }));
  moon.position.set(-0.36, 0.34, -1).setLength(0.93);
  moon.scale.set(0.38, 0.38, 1);
  moon.renderOrder = -29;
  return moon;
}

function makeClouds(THREE) {
  const clusters = 18;
  const clouds = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshBasicMaterial({
      transparent: true, opacity: 0.29, depthWrite: false, fog: false, toneMapped: false
    }), clusters * 5
  );
  const puff = new THREE.Object3D();
  const tint = new THREE.Color();
  for (let i = 0; i < clusters; i++) {
    const a = TAU * (i + Math.random() * 0.6) / clusters;
    const h = 0.085 + Math.random() * 0.25;
    const width = 0.045 + Math.random() * 0.07;
    for (let j = -2; j <= 2; j++) {
      const offset = j * width * 0.72;
      puff.position.set(0.7 * Math.sin(a) + offset * Math.cos(a),
        h + Math.random() * 0.012, 0.7 * Math.cos(a) - offset * Math.sin(a));
      puff.scale.set(width, width * (0.32 - 0.09 * Math.abs(j)), 0.045);
      puff.rotation.y = a;
      puff.updateMatrix();
      const index = i * 5 + j + 2;
      clouds.setMatrixAt(index, puff.matrix);
      clouds.setColorAt(index, tint.setHex(j === 0 ? 0x68639b : 0x393864));
    }
  }
  clouds.renderOrder = -28;
  return clouds;
}

function makeMist(THREE, scene, map) {
  const plane = new THREE.PlaneGeometry(1, 1);
  const material = new THREE.MeshBasicMaterial({
    map, color: 0xb4b3e5, transparent: true, opacity: 0.22,
    depthWrite: false, side: THREE.DoubleSide, toneMapped: false
  });
  material.forceSinglePass = true;
  const bands = [];
  function band(x, y, z, width, height, yaw) {
    const mesh = new THREE.Mesh(plane, material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    mesh.scale.set(width, height, 1);
    scene.add(mesh);
    bands.push({ mesh, x, y, z, dx: Math.cos(yaw), dz: -Math.sin(yaw) });
  }
  // Lake far shore, then up the river through the bridge and falls.
  band(-119, 2.1, 69, 87, 7, 0.18);
  band(-135, 3.6, 49, 71, 10, 1.35);
  band(-107, 1.5, 32, 95, 5, -0.22);
  band(-57, 3.1, 21, 73, 7, 0.65);
  band(-20, 4.5, -29, 76, 9, 1.15);
  band(-3, 6.2, -68, 108, 13, -0.14);
  band(55, 5.1, -52, 93, 10, 0.4);
  return bands;
}

function makeLanterns(THREE, scene, glowMap) {
  // Wrap the octagonal shade in luminous paper, with ribs and bound edges.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const paper = ctx.createLinearGradient(0, 0, 0, 128);
  paper.addColorStop(0, '#ef5824');
  paper.addColorStop(0.55, '#ffae39');
  paper.addColorStop(0.86, '#fff6ae');
  paper.addColorStop(1, '#ffb33f');
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(142,43,18,.3)';
  for (let x = 0; x < 128; x += 16) ctx.fillRect(x, 0, 1, 128);
  ctx.fillStyle = '#a8371a';
  ctx.fillRect(0, 0, 128, 5);
  ctx.fillRect(0, 121, 128, 7);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const bodies = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.38, 0.28, 0.92, 8),
    new THREE.MeshStandardMaterial({
      color: 0x261005, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: 1.6
    }), 40
  );
  bodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  // The initial instance bounds would go stale as the lanterns ascend.
  bodies.frustumCulled = false;
  scene.add(bodies);
  const glowMaterial = new THREE.SpriteMaterial({
    map: glowMap, color: 0xff922e, opacity: 0.72, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false
  });
  const flights = [];
  for (let i = 0; i < bodies.count; i++) {
    const glow = new THREE.Sprite(glowMaterial);
    scene.add(glow);
    const angle = Math.random() * TAU;
    const radius = Math.sqrt(Math.random());
    flights.push({
      glow, x: -10 + Math.cos(angle) * radius * 57, z: 8 + Math.sin(angle) * radius * 42,
      phase: Math.random() * TAU, size: 0.68 + Math.random() * 0.52,
      progress: (i + Math.random()) / bodies.count, speed: 0.009 + Math.random() * 0.011
    });
  }
  const body = new THREE.Object3D();
  return function updateLanterns(t, dt) {
    for (let i = 0; i < flights.length; i++) {
      const f = flights[i];
      f.progress = (f.progress + dt * f.speed) % 1;
      const p = f.progress;
      const sway = Math.sin(t * 0.57 + f.phase);
      const size = f.size * Math.min(1, p * 16, (1 - p) * 10);
      body.position.set(f.x + sway * 1.35 + p * 5, 6 + p * 34,
        f.z + Math.cos(t * 0.39 + f.phase) * 1.8);
      body.rotation.set(0, f.phase, sway * 0.11);
      body.scale.setScalar(size);
      body.updateMatrix();
      bodies.setMatrixAt(i, body.matrix);
      f.glow.position.copy(body.position);
      f.glow.scale.setScalar(size * (4.6 + 0.22 * Math.sin(4 * t + f.phase)));
    }
    bodies.instanceMatrix.needsUpdate = true;
  };
}

export function buildSky(THREE, scene) {
  const dome = makeDome(THREE);
  const stars = makeStars(THREE);
  const clouds = makeClouds(THREE);
  dome.add(stars, makeMoon(THREE), clouds);
  dome.traverse(object => { object.frustumCulled = false; });
  scene.add(dome);

  const softMap = radialMap(THREE, 128, [
    [0, '#fff'], [0.22, 'rgba(255,255,255,.62)'],
    [0.55, 'rgba(255,255,255,.18)'], [1, 'rgba(255,255,255,0)']
  ]);
  const bands = makeMist(THREE, scene, softMap);
  const updateLanterns = makeLanterns(THREE, scene, softMap);

  function update(t, dt) {
    stars.material.uniforms.time.value = t;
    clouds.rotation.y = t * 0.004;
    for (let i = 0; i < bands.length; i++) {
      const b = bands[i];
      const shift = 5 * Math.sin(t * 0.065 + i * 2.3);
      b.mesh.position.set(b.x + shift * b.dx, b.y + 0.25 * Math.sin(t * 0.13 + i),
        b.z + shift * b.dz);
    }
    updateLanterns(t, dt);
  }
  update(0, 0);
  return { update };
}
