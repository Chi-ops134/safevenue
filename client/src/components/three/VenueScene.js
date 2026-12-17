// SafeVenue hero scene: an evening garden venue built entirely in code with Three.js.
// A domed pavilion, banquet tables, strings of fairy lights, floating lanterns and falling
// marigold petals under a dusk sky. No external models or textures are loaded.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const PALETTE = {
  skyTop: new THREE.Color('#0b2a33'),
  skyHorizon: new THREE.Color('#c2603f'),
  fog: new THREE.Color('#2a3a40'),
  grass: new THREE.Color('#123b36'),
  marble: new THREE.Color('#efe7dc'),
  gold: new THREE.Color('#d4a24c'),
  cloth: new THREE.Color('#f6f1ea'),
  warmLight: new THREE.Color('#ffc46b'),
  petals: ['#f59e0b', '#f97316', '#fbbf24', '#e11d48', '#fb7185'].map((c) => new THREE.Color(c)),
};

// Deterministic random so the scene looks the same on every load
function rng(seed = 7) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export class VenueScene {
  constructor(container, { reducedMotion = false, quality = 'high' } = {}) {
    this.container = container;
    this.reducedMotion = reducedMotion;
    this.quality = quality;
    this.clock = new THREE.Timer();
    this.pointer = new THREE.Vector2(0, 0);
    this.lookTarget = new THREE.Vector3();
    this.pointerTarget = new THREE.Vector2(0, 0);
    this.running = false;
    this.disposables = [];
    this.random = rng(11);

    this.#initRenderer();
    this.#buildSky();
    this.#buildGround();
    this.#buildPavilion();
    this.#buildTables();
    this.#buildFairyLights();
    this.#buildLanterns();
    this.#buildPetals();
    this.#buildLights();
    this.#initPost();

    this.onResize = this.onResize.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.tick = this.tick.bind(this);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    this.onResize();
  }

  // ---------- setup ----------
  #initRenderer() {
    const { clientWidth: w, clientHeight: h } = this.container;
    this.renderer = new THREE.WebGLRenderer({ antialias: this.quality === 'high', alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.quality === 'high' ? 1.75 : 1.25));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    this.renderer.domElement.style.display = 'block';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(PALETTE.fog, 0.017);
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 200);
    this.camera.position.set(0, 8, 24);
  }

  #track(...items) {
    this.disposables.push(...items);
    return items[0];
  }

  #buildSky() {
    const geo = this.#track(new THREE.SphereGeometry(90, 32, 16));
    const mat = this.#track(new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { top: { value: PALETTE.skyTop }, horizon: { value: PALETTE.skyHorizon } },
      vertexShader: `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; varying vec3 vPos;
        void main(){ float h = normalize(vPos).y; float t = smoothstep(-0.05, 0.55, h);
          gl_FragColor = vec4(mix(horizon, top, t), 1.0); }`,
    }));
    this.scene.add(new THREE.Mesh(geo, mat));

    // A few stars in the upper sky
    const count = 260;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const theta = this.random() * Math.PI * 2;
      const phi = 0.15 + this.random() * 1.1;
      pos.set([Math.cos(theta) * Math.sin(phi) * 80, Math.cos(phi) * 80, Math.sin(theta) * Math.sin(phi) * 80], i * 3);
    }
    const sg = this.#track(new THREE.BufferGeometry());
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const sm = this.#track(new THREE.PointsMaterial({ size: 0.35, color: '#fff6e0', transparent: true, opacity: 0.8, fog: false }));
    this.stars = new THREE.Points(sg, sm);
    this.scene.add(this.stars);
  }

  #buildGround() {
    const grass = this.#track(new THREE.CircleGeometry(60, 64));
    const grassMat = this.#track(new THREE.MeshStandardMaterial({ color: PALETTE.grass, roughness: 1 }));
    const ground = new THREE.Mesh(grass, grassMat);
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(ground);

    // Marble platform and an aisle leading to it
    const marbleMat = this.#track(new THREE.MeshStandardMaterial({ color: PALETTE.marble, roughness: 0.35, metalness: 0.05 }));
    const platform = new THREE.Mesh(this.#track(new THREE.CylinderGeometry(5.2, 5.6, 0.5, 48)), marbleMat);
    platform.position.y = 0.25;
    this.scene.add(platform);
    const aisle = new THREE.Mesh(this.#track(new THREE.BoxGeometry(2.4, 0.06, 16)), marbleMat);
    aisle.position.set(0, 0.03, 12);
    this.scene.add(aisle);
  }

  #buildPavilion() {
    const gold = this.#track(new THREE.MeshStandardMaterial({ color: PALETTE.gold, metalness: 0.75, roughness: 0.3 }));
    const cream = this.#track(new THREE.MeshStandardMaterial({ color: PALETTE.marble, roughness: 0.6, emissive: '#5a3a1c', emissiveIntensity: 0.35 }));
    const pillarGeo = this.#track(new THREE.CylinderGeometry(0.22, 0.28, 5.2, 16));
    const archGeo = this.#track(new THREE.TorusGeometry(2.8, 0.12, 10, 32, Math.PI));
    const pavilion = new THREE.Group();
    const r = 4;
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const pillar = new THREE.Mesh(pillarGeo, gold);
      pillar.position.set(Math.cos(a) * r, 3.1, Math.sin(a) * r);
      pavilion.add(pillar);
      // Arch spanning to the next pillar
      const b = ((i + 1) / 4) * Math.PI * 2 + Math.PI / 4;
      const mid = new THREE.Vector3((Math.cos(a) + Math.cos(b)) * r / 2, 5.7, (Math.sin(a) + Math.sin(b)) * r / 2);
      const arch = new THREE.Mesh(archGeo, gold);
      arch.position.copy(mid);
      arch.rotation.y = -Math.atan2(mid.z, mid.x) + Math.PI / 2;
      arch.scale.set(1, 0.45, 1);
      pavilion.add(arch);
    }
    const ring = new THREE.Mesh(this.#track(new THREE.TorusGeometry(r, 0.16, 10, 48)), gold);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 5.75;
    pavilion.add(ring);
    const dome = new THREE.Mesh(this.#track(new THREE.SphereGeometry(4.1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2)), cream);
    dome.position.y = 5.8;
    dome.scale.y = 0.6;
    pavilion.add(dome);
    const finial = new THREE.Mesh(this.#track(new THREE.ConeGeometry(0.25, 1.2, 12)), gold);
    finial.position.y = 8.6;
    pavilion.add(finial);

    // A glowing chandelier under the dome
    const glowMat = this.#track(new THREE.MeshBasicMaterial({ color: new THREE.Color(PALETTE.warmLight).multiplyScalar(2.5), toneMapped: false, fog: false }));
    this.chandelier = new THREE.Mesh(this.#track(new THREE.IcosahedronGeometry(0.45, 1)), glowMat);
    this.chandelier.position.y = 4.6;
    pavilion.add(this.chandelier);
    this.scene.add(pavilion);
    this.pavilion = pavilion;
  }

  #buildTables() {
    const tables = 10;
    const tableGeo = this.#track(new THREE.CylinderGeometry(1.1, 1.25, 0.9, 24));
    const chairGeo = this.#track(new THREE.BoxGeometry(0.4, 0.9, 0.4));
    const clothMat = this.#track(new THREE.MeshStandardMaterial({ color: PALETTE.cloth, roughness: 0.8 }));
    const chairMat = this.#track(new THREE.MeshStandardMaterial({ color: PALETTE.gold, metalness: 0.5, roughness: 0.45 }));
    const candleMat = this.#track(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd08a').multiplyScalar(2), toneMapped: false }));
    const tableMesh = new THREE.InstancedMesh(tableGeo, clothMat, tables);
    const chairMesh = new THREE.InstancedMesh(chairGeo, chairMat, tables * 6);
    const candleMesh = new THREE.InstancedMesh(this.#track(new THREE.SphereGeometry(0.12, 8, 8)), candleMat, tables);
    const m = new THREE.Matrix4();
    let c = 0;
    for (let i = 0; i < tables; i += 1) {
      // Leave a gap where the aisle is
      const a = (i / tables) * Math.PI * 1.6 + Math.PI * 0.7;
      const x = Math.cos(a) * 11;
      const z = Math.sin(a) * 11;
      m.makeTranslation(x, 0.45, z);
      tableMesh.setMatrixAt(i, m);
      m.makeTranslation(x, 1.05, z);
      candleMesh.setMatrixAt(i, m);
      for (let k = 0; k < 6; k += 1) {
        const ca = (k / 6) * Math.PI * 2;
        m.makeTranslation(x + Math.cos(ca) * 1.75, 0.45, z + Math.sin(ca) * 1.75);
        chairMesh.setMatrixAt(c, m);
        c += 1;
      }
    }
    this.scene.add(tableMesh, chairMesh, candleMesh);
  }

  #buildFairyLights() {
    // Catenary strands from the dome ring out to poles around the lawn
    const poles = 12;
    const bulbsPerStrand = 26;
    const poleGeo = this.#track(new THREE.CylinderGeometry(0.07, 0.07, 6, 6));
    const poleMat = this.#track(new THREE.MeshStandardMaterial({ color: '#3b2f25', roughness: 0.9 }));
    const bulbGeo = this.#track(new THREE.SphereGeometry(0.075, 8, 8));
    // Not tone mapped and not fogged, so the bulbs stay bright enough to bloom
    const bulbMat = this.#track(new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, fog: false }));
    const total = poles * bulbsPerStrand;
    this.bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, total);
    this.bulbPhase = new Float32Array(total);
    const wireMat = this.#track(new THREE.LineBasicMaterial({ color: '#2b2118', transparent: true, opacity: 0.6 }));
    const m = new THREE.Matrix4();
    let n = 0;
    for (let p = 0; p < poles; p += 1) {
      const a = (p / poles) * Math.PI * 2;
      const end = new THREE.Vector3(Math.cos(a) * 16, 6, Math.sin(a) * 16);
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(end.x, 3, end.z);
      this.scene.add(pole);
      const start = new THREE.Vector3(Math.cos(a) * 4, 5.8, Math.sin(a) * 4);
      const points = [];
      for (let k = 0; k <= bulbsPerStrand; k += 1) {
        const t = k / bulbsPerStrand;
        const pt = start.clone().lerp(end, t);
        pt.y -= Math.sin(t * Math.PI) * 1.6; // sag
        points.push(pt);
        if (k < bulbsPerStrand) {
          m.makeTranslation(pt.x, pt.y - 0.12, pt.z);
          this.bulbs.setMatrixAt(n, m);
          this.bulbs.setColorAt(n, PALETTE.warmLight);
          this.bulbPhase[n] = this.random() * Math.PI * 2;
          n += 1;
        }
      }
      const wireGeo = this.#track(new THREE.BufferGeometry().setFromPoints(points));
      this.scene.add(new THREE.Line(wireGeo, wireMat));
    }
    this.scene.add(this.bulbs);
  }

  #buildLanterns() {
    const count = this.quality === 'high' ? 46 : 24;
    const geo = this.#track(new THREE.CylinderGeometry(0.22, 0.16, 0.45, 10, 1, true));
    const mat = this.#track(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffa94d').multiplyScalar(1.8), side: THREE.DoubleSide, transparent: true, opacity: 0.95, toneMapped: false, fog: false }));
    this.lanterns = new THREE.InstancedMesh(geo, mat, count);
    this.lanternData = Array.from({ length: count }, () => ({
      x: (this.random() - 0.5) * 44,
      z: (this.random() - 0.5) * 36 - 6,
      y: this.random() * 22,
      speed: 0.35 + this.random() * 0.45,
      sway: this.random() * Math.PI * 2,
      scale: 0.7 + this.random() * 0.7,
    }));
    this.scene.add(this.lanterns);
    this.#updateLanterns(0, 0);
  }

  #buildPetals() {
    const count = this.quality === 'high' ? 700 : 300;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    this.petalSeeds = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      pos.set([(this.random() - 0.5) * 40, this.random() * 18, (this.random() - 0.5) * 30], i * 3);
      const c = PALETTE.petals[Math.floor(this.random() * PALETTE.petals.length)];
      col.set([c.r, c.g, c.b], i * 3);
      this.petalSeeds[i] = this.random() * 100;
    }
    const geo = this.#track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = this.#track(new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false }));
    this.petals = new THREE.Points(geo, mat);
    this.scene.add(this.petals);
  }

  #buildLights() {
    this.scene.add(new THREE.HemisphereLight('#ffd9b0', '#0e2a2a', 0.55));
    const moon = new THREE.DirectionalLight('#9fc7ff', 0.45);
    moon.position.set(-20, 30, -10);
    this.scene.add(moon);
    this.warm = new THREE.PointLight(PALETTE.warmLight, 60, 30, 1.8);
    this.warm.position.set(0, 4.5, 0);
    this.scene.add(this.warm);
    const rim = new THREE.PointLight('#ff8a5c', 25, 40, 1.6);
    rim.position.set(10, 6, 10);
    this.scene.add(rim);
  }

  #initPost() {
    this.composer = null;
    if (this.quality !== 'high') return;
    const { clientWidth: w, clientHeight: h } = this.container;
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.9, 0.6, 0.85);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  // ---------- animation ----------
  #updateLanterns(t, dt) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    this.lanternData.forEach((l, i) => {
      l.y += l.speed * dt;
      if (l.y > 24) l.y = -1;
      p.set(l.x + Math.sin(t * 0.4 + l.sway) * 0.6, l.y + 2, l.z + Math.cos(t * 0.3 + l.sway) * 0.4);
      q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.sin(t + l.sway) * 0.08);
      s.setScalar(l.scale);
      m.compose(p, q, s);
      this.lanterns.setMatrixAt(i, m);
    });
    this.lanterns.instanceMatrix.needsUpdate = true;
  }

  #updatePetals(t, dt) {
    const pos = this.petals.geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const seed = this.petalSeeds[i];
      let y = pos.getY(i) - dt * (0.6 + (seed % 1) * 0.5);
      let x = pos.getX(i) + Math.sin(t * 0.8 + seed) * dt * 0.6;
      if (y < 0) { y = 18; x = ((seed * 9301) % 40) - 20; }
      pos.setXY(i, x, y);
    }
    pos.needsUpdate = true;
  }

  #updateBulbs(t) {
    const c = new THREE.Color();
    for (let i = 0; i < this.bulbPhase.length; i += 1) {
      const k = 0.65 + 0.35 * Math.sin(t * 2.2 + this.bulbPhase[i]);
      c.copy(PALETTE.warmLight).multiplyScalar(0.9 + k * 1.6);
      this.bulbs.setColorAt(i, c);
    }
    this.bulbs.instanceColor.needsUpdate = true;
  }

  tick() {
    if (!this.running) return;
    this.frame = requestAnimationFrame(this.tick);
    this.clock.update();
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.getElapsed();
    this.#animate(t, dt);
    this.#render();
  }

  #animate(t, dt) {
    // Slow orbit plus a gentle parallax that follows the pointer
    this.pointer.lerp(this.pointerTarget, 0.04);
    const angle = t * 0.045 + this.pointer.x * 0.25;
    const radius = 28;
    this.camera.position.set(Math.sin(angle) * radius, 8.5 + this.pointer.y * 1.5, Math.cos(angle) * radius);
    // On wide screens, aim left of the pavilion so it sits on the right, clear of the headline
    const shift = this.camera.aspect > 1.2 ? -7 : 0;
    this.lookTarget.set(Math.cos(angle) * shift, 3.6, -Math.sin(angle) * shift);
    this.camera.lookAt(this.lookTarget);

    this.#updateLanterns(t, dt);
    this.#updatePetals(t, dt);
    this.#updateBulbs(t);
    this.warm.intensity = 55 + Math.sin(t * 3.1) * 4 + Math.sin(t * 7.3) * 2;
    this.chandelier.rotation.y = t * 0.3;
    this.stars.rotation.y = t * 0.004;
  }

  #render() {
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  // Render one still frame (used for reduced motion)
  renderStill(t = 6) {
    for (let i = 0; i < 30; i += 1) this.#animate(t + i * 0.1, 0.1);
    this.#render();
  }

  start() {
    if (this.running) return;
    if (this.reducedMotion) { this.renderStill(); return; }
    this.running = true;
    this.clock.update();
    this.tick();
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.frame);
  }

  onResize() {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    // Pull the camera back a bit on narrow screens so the pavilion stays in view
    this.camera.fov = w < 700 ? 58 : 42;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    if (!this.running) this.#render();
  }

  onPointerMove(e) {
    this.pointerTarget.set((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1));
  }

  dispose() {
    this.stop();
    this.clock.dispose?.();
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointermove', this.onPointerMove);
    this.disposables.forEach((d) => d.dispose?.());
    this.lanterns.dispose();
    this.bulbs.dispose();
    this.composer?.dispose?.();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

export function webglAvailable() {
  try {
    const canvas = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (canvas.getContext('webgl2') || canvas.getContext('webgl')));
  } catch {
    return false;
  }
}
