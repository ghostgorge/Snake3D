// 舞台：把 Sim 的状态画出来。镜头、灯光、六面方块、机关、道具、粒子都在这里。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AX, carry, cross, faceU, faceV, opp } from './topo.js';
import { HUES } from './worlds.js';
import { CRUMBLE, BOLT, TWIST } from './sim.js';
import { fruitGeo, goldGeo, decorGeo, rockGeo, runeTexture, beamTexture, iceTexture, beltTexture, bugGeo, sporeGeo, boltGeo } from './art.js';
import { SnakeMesh } from './snake3d.js';

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const pop = (x) => { x = clamp(x); return 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2); };     // 带回弹的出现
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), T3 = new THREE.Vector3(), COL = new THREE.Color(), COL2 = new THREE.Color();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const FOV = 32, TILT = 0.50;
const SPARE = 60;                                 // 开局之后还会冒出来的石头、冰和岩浆，预留这么多位置

/** 多面体的格子不是正方形。材质打上这个补丁，就按每格自己的四个角把方砖拉成风筝形；立方体用不到 */
const quadMat = (mat, taper = 0) => {
  mat.onBeforeCompile = (s) => { s.vertexShader = 'attribute vec4 qa; attribute vec2 qb;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n{ vec2 p = transformed.xy * (1. + ${(taper / 0.32).toFixed(3)} * min(0., transformed.z)); transformed.xy = p.x * qa.xy + p.y * qa.zw + p.x * p.y * qb; }`); };
  mat.customProgramCacheKey = () => `quad${taper}`; return mat;
};

export class Stage {
  constructor(canvas) {
    this.lite = matchMedia('(pointer: coarse)').matches;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.02;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 120);
    const pm = new THREE.PMREMGenerator(r); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    this.scene.environmentIntensity = 0.35;
    this.sun = new THREE.DirectionalLight(0xffffff, 2.5); this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(this.lite ? 1024 : 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 3;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1.25);
    this.lamp = new THREE.PointLight(0xffdfa8, 0, 7.5, 1.1);             // 天黑时蛇头自带的一圈灯光
    this.scene.add(this.sun, this.sun.target, this.hemi, this.lamp);
    this._sky(); this._motes(); this._particles(); this._rain();
    this.cubeG = new THREE.Group(); this.scene.add(this.cubeG);
    this.itemsG = new THREE.Group(); this.scene.add(this.itemsG);
    this.fxG = new THREE.Group(); this.scene.add(this.fxG);
    this.fruitMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38 });
    this.goldMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.45, emissive: 0xffa800, emissiveIntensity: 0.25 });
    this.fruitGeos = [0, 1, 2, 3, 4, 5].map(fruitGeo); this.goldG = goldGeo();
    this.beamTex = beamTexture(); this.beamGeo = new THREE.CylinderGeometry(0.34, 0.2, 2.8, 14, 1, true).rotateX(Math.PI / 2).translate(0, 0, 1.45);
    this.tokenGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.13, 28).rotateX(Math.PI / 2);
    this.runeTex = {};
    this.time = 0; this.slow = 1; this.qCam = new THREE.Quaternion(); this.qFace = new THREE.Quaternion();
    this.punch = 0; this.shake = 0; this.dist = 30; this.shift = new THREE.Vector2(); this.view = 'title'; this.orbit = 0; this.zoom = 1;
    this.calm = false; this.portals = []; this.rings = []; this.look = new THREE.Vector3(); this.dive = null;
    this.resize();
  }

  // ---------------------------------------------------------------- 背景
  _sky() {
    this.skyMat = new THREE.ShaderMaterial({
      depthWrite: false, depthTest: false, toneMapped: false,
      uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, star: { value: 0 }, t: { value: 0 }, asp: { value: 1 }, lum: { value: 1 }, flash: { value: 0 } },
      vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = vec4(position.xy, 1., 1.); }',
      fragmentShader: `varying vec2 p; uniform vec3 a, b; uniform float star, t, asp, lum, flash;
        float h(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){ float y = p.y * .5 + .5; vec3 c = mix(b, a, smoothstep(0., 1., y));
          vec2 q = p * vec2(asp, 1.); float d = length(q - vec2(0., -.12)); c += (b - a) * .16 * smoothstep(1.3, .1, d);
          if (star > 0.) { vec2 g = q * 17.; vec2 i = floor(g); float r = h(i); vec2 o = vec2(h(i + 3.), h(i + 7.)) * .7 + .15;
            c += star * step(.8, r) * smoothstep(.09, .0, length(fract(g) - o)) * (.55 + .45 * sin(t * 2. + r * 40.)); }
          c = mix(c * lum, vec3(.86, .92, 1.), flash);
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }` });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.skyMat); m.frustumCulled = false; m.renderOrder = -10; this.scene.add(m);
    this.skyA = new THREE.Color(); this.skyB = new THREE.Color();
  }
  /** 远处漂浮的小方块：镜头一转它们就动，立体感一半靠这个 */
  _motes() {
    const n = this.nm = 46;
    this.motes = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 2, 0.16), new THREE.MeshStandardMaterial({ roughness: 0.6, transparent: true, opacity: 0.85 }), n);
    this.motes.frustumCulled = false; this.moteD = [];
    for (let i = 0; i < n; i++) { const d = new THREE.Vector3().randomDirection().multiplyScalar(13 + Math.random() * 13); this.moteD.push({ p: d, s: 0.16 + Math.random() ** 2 * 0.85, a: new THREE.Vector3().randomDirection(), w: 0.1 + Math.random() * 0.4, o: Math.random() * 6 }); }
    this.scene.add(this.motes);
  }
  /** 雨丝挂在镜头前后，随镜头转，所以永远是从屏幕上方落下来 */
  _rain() {
    const n = this.nr = this.lite ? 110 : 190;
    this.rain = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.035, 1), new THREE.MeshBasicMaterial({ color: 0xdcecff, transparent: true, opacity: 0.34, depthWrite: false, toneMapped: false }), n);
    this.rain.frustumCulled = false; this.rain.visible = false; this.scene.add(this.rain);
    this.drops = Array.from({ length: n }, () => ({ x: Math.random() - 0.5, y: Math.random(), z: Math.random() - 0.5, v: 0.8 + Math.random() * 0.5, l: 0.6 + Math.random() * 0.9 }));
  }
  _particles() {
    const n = this.np = 420;
    this.parts = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 1, 0.2), new THREE.MeshStandardMaterial({ roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.08 }), n);
    this.parts.frustumCulled = false; this.parts.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    this.pd = Array.from({ length: n }, () => ({ life: 0 })); this.pi = 0; this.scene.add(this.parts);
    M.makeScale(0, 0, 0); for (let i = 0; i < n; i++) this.parts.setMatrixAt(i, M);
  }
  burst(p, up, color, n = 14, speed = 3.4, size = 0.13, life = 0.75) {
    for (let i = 0; i < n; i++) {
      const d = this.pd[this.pi], v = new THREE.Vector3().randomDirection(); if (v.dot(up) < 0) v.reflect(up);
      Object.assign(d, { life: life * (0.6 + Math.random() * 0.6), max: life * 1.2, p: p.clone().addScaledVector(up, 0.25), v: v.addScaledVector(up, 0.6).multiplyScalar(speed * (0.4 + Math.random() * 0.8)), up: up.clone(), s: size * (0.5 + Math.random()), a: new THREE.Vector3().randomDirection(), w: 6 + Math.random() * 10 });
      this.parts.setColorAt(this.pi, COL.set(Array.isArray(color) ? color[i % color.length] : color).offsetHSL(0, 0, (Math.random() - 0.5) * 0.12));
      this.pi = (this.pi + 1) % this.np;
    }
    this.parts.instanceColor.needsUpdate = true;
  }

  theme(w, instant) {
    this.w = w;
    this.toA = new THREE.Color(w.sky[0]); this.toB = new THREE.Color(w.sky[1]);
    if (instant) { this.skyA.copy(this.toA); this.skyB.copy(this.toB); }
    this.star = w.id === 'void' || w.stars ? 1 : w.id === 'market' ? 0.55 : 0;
    this.sun.color.set(w.sun); this.hemi.color.set(w.amb[0]); this.hemi.groundColor.set(w.amb[1]);
    this.sunI = w.dark ? 2.7 : 2.35; this.hemiI = w.dark ? 1.35 : 1.2;
    this.motes.material.color.set(w.mote); this.motes.material.emissive.set(w.dark ? w.mote : 0); this.motes.material.emissiveIntensity = w.dark ? 0.35 : 0;
  }

  // ---------------------------------------------------------------- 搭建一个立方体（或多面体）
  /** 一批贴在格子上的实例。多面体上额外带着每格的形状 */
  _sheet(geo, mat, max, list) {
    const q = this.cube.quads; if (q) { geo = geo.clone(); quadMat(mat, this.cube.taper); }
    const m = new THREE.InstancedMesh(geo, mat, max); m.frustumCulled = false; m.receiveShadow = true; m.count = list ? list.length : max;
    if (q) { m.userData.own = true; geo.setAttribute('qa', new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4)); geo.setAttribute('qb', new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2)); m.customDepthMaterial = quadMat(new THREE.MeshDepthMaterial(), this.cube.taper); for (let i = 0; i < m.count; i++) this._shape(m, i, list ? list[i] : i); }
    this.cubeG.add(m); return m;
  }
  /** 把第 i 个实例拉成格子 c 的形状：a、b 是两条中线，k 是扭曲量，都换算到这一格自己的平面坐标里 */
  _shape(m, i, c) {
    const Q0 = this.cube.quads; if (!Q0) return; const [p0, p1, p2, p3] = Q0[c].v, x = X3.copy(X).applyQuaternion(this.frames[c]), y = Y3.copy(Y).applyQuaternion(this.frames[c]);
    const on = (f) => [0, 1, 2].reduce(([u, v], k) => { const w = f(p0[k], p1[k], p2[k], p3[k]); return [u + w * x.getComponent(k), v + w * y.getComponent(k)]; }, [0, 0]);
    const a = on((a, b, c, d) => (a + b - c - d) / 2), b = on((a, b, c, d) => (b + c - a - d) / 2), k = on((a, b, c, d) => b + d - a - c);
    m.geometry.attributes.qa.setXYZW(i, a[0], a[1], b[0], b[1]); m.geometry.attributes.qb.setXY(i, k[0], k[1]); m.geometry.attributes.qa.needsUpdate = m.geometry.attributes.qb.needsUpdate = true;
  }
  /** 砖缝底下的芯。凸多面体整体缩一圈，积木体每个角沿相邻的面往里收 */
  _core(q) {
    const at = [], key = (v) => v.map((x) => Math.round(x * 1e3)).join(), push = new Map(), flat = q.blocky ? 0 : 1 - 0.18 / Math.min(...q.quads.map((c) => Math.abs(c.c[0] * c.n[0] + c.c[1] * c.n[1] + c.c[2] * c.n[2])));
    if (q.blocky) for (const c of q.quads) for (const v of c.v) { const k = key(v); if (!push.has(k)) push.set(k, new Map()); push.get(k).set(key(c.n), c.n); }
    for (const c of q.quads) { const p = c.v.map((v) => (q.blocky ? [...push.get(key(v)).values()].reduce((a, n) => [a[0] - n[0] * 0.18, a[1] - n[1] * 0.18, a[2] - n[2] * 0.18], v) : v.map((x) => x * flat))); for (const i of [0, 1, 2, 0, 2, 3]) at.push(...p[i]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.computeVertexNormals(); return g;
  }
  hue(f) { return HUES[this.cube.hue[f]]; }
  /** 某一格的坐标系：x、y 在面内，z 是法线 */
  cellQ(c) { return this.frames ? this.frames[c] : this.basis[this.cube.face[c]]; }
  build(sim, skin, { instant = false } = {}) {
    this.sim = sim; const cube = this.cube = sim.cube, N = cube.N, w = sim.world, n = cube.count;
    this.theme(w, instant);
    for (const g of [this.cubeG, this.itemsG, this.fxG]) { for (const c of [...g.children]) { g.remove(c); if (c.isInstancedMesh) c.dispose(); c.traverse?.((m) => m.userData.own && m.geometry?.dispose()); } }
    this.portals = []; this.rings = []; this.views = new Map(); this.dive = null; this.tw = null; this.marks = []; this.strikes = []; this.flash = 0; this.lum = 1;

    this.frames = cube.quads ? cube.quads.map((q) => { const x = V(q.d[0]), z = V(q.n); return new THREE.Quaternion().setFromRotationMatrix(M.makeBasis(x, z.clone().cross(x), z)); }) : null;
    const core = new THREE.Mesh(cube.quads ? this._core(cube) : new RoundedBoxGeometry(N - 0.34, N - 0.34, N - 0.34, 3, 0.22), new THREE.MeshStandardMaterial({ color: w.core, roughness: 0.8 }));
    core.geometry.userData = {}; core.userData.own = true; core.receiveShadow = true; this.core = core; this.cubeG.add(core);

    this.basis = AX.map((a, f) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(AX[faceU(f)]), V(AX[faceV(f)]), V(a))));
    const tile = this.tileGeo ||= new RoundedBoxGeometry(0.955, 0.955, 0.32, 1, 0.07).translate(0, 0, -0.16);
    this.tiles = this._sheet(tile, new THREE.MeshStandardMaterial({ roughness: 0.62 }), n); this.tiles.castShadow = true;
    this.base = []; this.lit = [];
    for (let c = 0; c < n; c++) {
      this.base.push(new THREE.Color()); this.lit.push(new THREE.Color()); this._tint(c);
    }
    this.paintAt = new Float32Array(n).fill(1e9); this.hopAt = new Float32Array(n).fill(-9); this.hopH = new Float32Array(n);
    this.fly = new Float32Array(n); this.spin = [];
    for (let c = 0; c < n; c++) { this.fly[c] = Math.random(); this.spin.push(new THREE.Vector3().randomDirection()); }
    this.inAt = instant ? -9 : this.time; this.outAt = 1e9; this.fresh = false; this.isle = -1;

    // 花草长在格线交点上，不占格子中心，不会被误认成障碍
    this.decor = []; const dg = decorGeo(w.decor), hue = [];
    const sprout = (p, c, f) => { this.decor.push({ p, c, q: this.cellQ(c), r: Math.random() * 6.3, s: 1.15 + Math.random() * 0.75 }); hue.push(COL.set(this.hue(f).lit).lerp(COL2.set(0xffffff), 0.35 + Math.random() * 0.5).getHex()); };
    if (cube.quads) {                       // 只长在四周都是同一个面的格线交点上
      const at = new Map(); cube.quads.forEach((q, c) => q.v.forEach((v) => { const k = v.map((x) => Math.round(x * 1e3)).join(), e = at.get(k) || at.set(k, { v, c, f: new Set(), n: new Set() }).get(k); e.f.add(q.f); e.n.add(q.n.map((x) => x.toFixed(2)).join()); }));
      for (const e of at.values()) if (e.f.size === 1 && e.n.size === 1 && Math.random() < 0.34) sprout(V(e.v), e.c, [...e.f][0]);
    } else for (let f = 0; f < 6; f++) for (let v = 1; v < N; v++) for (let u = 1; u < N; u++) if (Math.random() < 0.34) {
      const p = V(AX[f]).multiplyScalar(N / 2).addScaledVector(V(AX[faceU(f)]), u - N / 2 + (Math.random() - 0.5) * 0.12).addScaledVector(V(AX[faceV(f)]), v - N / 2 + (Math.random() - 0.5) * 0.12);
      sprout(p, f * N * N + v * N + u, f);
    }
    this.dec = new THREE.InstancedMesh(dg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: w.decor === 'lantern' ? 0xff7a2a : 0, emissiveIntensity: w.decor === 'lantern' ? 0.45 : 0 }), this.decor.length);
    this.dec.castShadow = !this.lite; this.dec.frustumCulled = false; M.makeScale(0, 0, 0);
    this.decor.forEach((d, i) => { this.dec.setMatrixAt(i, M); this.dec.setColorAt(i, COL.set(hue[i])); });
    this.cubeG.add(this.dec);

    const list = (arr) => { const o = []; for (let c = 0; c < n; c++) if (arr(c)) o.push(c); return o; };
    this.rocks = list((c) => sim.solid[c]); this.rockM = null; this.risen = new Map(); const more = w.more || {};
    if (this.rocks.length || more.rocks) {
      const max = this.rocks.length + SPARE; this.rockM = new THREE.InstancedMesh(rockGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, flatShading: true }), max); this.rockM.count = this.rocks.length;
      this.rockM.castShadow = this.rockM.receiveShadow = true; this.rockM.frustumCulled = false; this.rockDirty = true;
      for (let i = 0; i < max; i++) this.rockM.setColorAt(i, COL.set(w.rock).offsetHSL(0, 0, ((Math.sin(i * 127.1) * 43758.5453) % 1) * 0.054));
      this.cubeG.add(this.rockM);
    }
    this.ices = list((c) => sim.ice[c]); this.iceM = null;
    if (this.ices.length || more.ice) this.iceM = this._sheet(this.iceGeo ||= new RoundedBoxGeometry(0.99, 0.99, 0.08, 2, 0.03), new THREE.MeshStandardMaterial({ map: this.iceTex ||= iceTexture(), roughness: 0.08, metalness: 0.05, envMapIntensity: 2 }), this.ices.length + SPARE, this.ices);
    this.lavas = list((c) => sim.lava[c] >= 0); this.lavaM = null;
    if (this.lavas.length || more.lava) { this.lavaM = this._sheet(this.lavaGeo ||= new RoundedBoxGeometry(0.88, 0.88, 0.06, 1, 0.03), new THREE.MeshBasicMaterial({ toneMapped: false }), this.lavas.length + SPARE, this.lavas); this.lavaHot = new Uint8Array(this.lavas.length + SPARE); }
    this.belts = list((c) => sim.belt[c] >= 0); this.beltM = null;
    if (this.belts.length) {
      const g = new THREE.PlaneGeometry(0.9, 1);
      this.beltM = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ map: this.beltTex ||= beltTexture(), roughness: 0.55 }), this.belts.length);
      this.beltM.receiveShadow = true; this.beltM.frustumCulled = false; this.cubeG.add(this.beltM);
    }
    this.bugM = null; this.bugV = new Map();
    if (sim.bugMax && !sim.zen) {
      this.bugM = new THREE.InstancedMesh(this.bugG ||= bugGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }), 16);
      this.bugM.castShadow = true; this.bugM.frustumCulled = false; this.cubeG.add(this.bugM);
    }
    this.water = null;
    if (w.tide && !sim.zen) {
      const g = this.water = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0x1fa3cf, transparent: true, opacity: 0.42, roughness: 0.12, depthWrite: false });
      const body = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat), foam = new THREE.MeshBasicMaterial({ color: 0xf4fdff, transparent: true, opacity: 0.85, toneMapped: false }), L = cube.half[0] * 2 + 0.95;
      body.userData.own = true; body.renderOrder = 3; g.add(body); g.body = body; g.foam = new THREE.Group();
      for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(L + 0.1, 0.1, 0.1), foam); b.userData.own = true; b.renderOrder = 4; b.rotation.y = i * Math.PI / 2; b.position.set(Math.sin(i * Math.PI / 2) * L / 2, 0, Math.cos(i * Math.PI / 2) * L / 2); g.foam.add(b); }
      g.add(g.foam); g.visible = false; this.cubeG.add(g);
    }
    this.rain.visible = !!w.storm;
    if (this.snake) { this.scene.remove(this.snake.group); this.snake.dispose(); }
    this.snake = new SnakeMesh(skin); this.scene.add(this.snake.group);
    this.dropRival();
    this.hide = 0; this.dead = false; this.snake.group.visible = instant;
    this.sun.shadow.camera.left = this.sun.shadow.camera.bottom = -N * 0.98; this.sun.shadow.camera.right = this.sun.shadow.camera.top = N * 0.98;
    this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = N * 5; this.sun.shadow.camera.updateProjectionMatrix();
    for (const it of sim.items.values()) this.addItem(it);
    this.faceQuat(this.qFace);
    if (instant) this.qCam.copy(this.qFace);
    this.resize();
  }
  /** 一格的底色和点亮色；岩浆格压暗。魔方扭转之后要重新算 */
  _tint(c) {
    const f = this.cube.face[c], N = this.cube.N, i = c % (N * N), k = this.cube.quads ? this.cube.quads[c].k : ((i % N) + Math.floor(i / N)) & 1, wob = ((Math.sin(c * 127.1) * 43758.5453) % 1) * 0.018;
    this.base[c].set(this.w.tile[k]).offsetHSL(0, 0, wob); this.lit[c].set(this.hue(f).lit).offsetHSL(0, k ? -0.02 : 0, (k ? -0.035 : 0.02) + wob);
    if (this.sim.lava[c] >= 0) { this.base[c].lerp(COL.set(0x2b1114), 0.72); this.lit[c].lerp(COL.set(0x2b1114), 0.62); }
  }
  dropRival() { if (this.rival) { this.scene.remove(this.rival.group); this.rival.dispose(); this.rival = null; } }

  cellPos(c, h = 0, out = new THREE.Vector3()) { const p = this.cube.pos, n = this.cube.normal(c); return out.set(p[c * 3] + n[0] * h, p[c * 3 + 1] + n[1] * h, p[c * 3 + 2] + n[2] * h); }
  normal(c) { return V(this.cube.normal(c)); }

  // ---------------------------------------------------------------- 道具
  addItem(it) {
    if (this.views.has(it.id)) return;
    const g = new THREE.Group(), f = this.cube.face[it.cell], spin = new THREE.Group();
    g.position.copy(this.cellPos(it.cell)); g.quaternion.copy(this.cellQ(it.cell));
    let col = this.hue(f).fruit, m;
    if (it.kind === 'rune') {
      const t = this.runeTex[it.rune] ||= runeTexture(it.rune), side = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }), face = new THREE.MeshStandardMaterial({ map: t, roughness: 0.4, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.25 });
      m = new THREE.Mesh(this.tokenGeo, [side, face, face]); col = 0xffffff;
    } else if (it.kind === 'spore') { m = new THREE.Mesh(this.sporeG ||= sporeGeo(), this.fruitMat); col = 0x9b4dff; }
    else m = new THREE.Mesh(it.kind === 'gold' ? this.goldG : this.fruitGeos[this.cube.hue[it.face]], it.kind === 'gold' ? this.goldMat : this.fruitMat);
    if (it.kind === 'gold') col = 0xffd23a;
    m.castShadow = true; m.scale.setScalar(it.kind === 'gold' ? 1.15 : 1.08); spin.add(m); g.add(spin);
    const beam = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ map: this.beamTex, color: COL.set(col).lerp(COL2.set(0xffffff), 0.25), transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    beam.scale.set(it.kind === 'gold' ? 1.5 : 1, it.kind === 'gold' ? 1.5 : 1, it.kind === 'gold' ? 1.5 : 1); g.add(beam); beam.visible = it.kind !== 'spore';
    this.itemsG.add(g);
    this.views.set(it.id, { it, g, m, spin, beam, n: this.normal(it.cell), t0: this.time + (this.inAt > this.time - 1.2 ? 1.0 + Math.random() * 0.3 : 0), o: Math.random() * 6 });
  }
  dropItem(it, burst) {
    const v = this.views.get(it.id); if (!v) return; this.views.delete(it.id);
    this.itemsG.remove(v.g); v.beam.material.dispose();
    if (burst) this.burst(v.g.position, v.n, it.kind === 'fruit' ? [this.hue(it.face).fruit, this.hue(it.face).lit, 0xffffff] : it.kind === 'gold' ? [0xffc21a, 0xffe88a] : it.kind === 'spore' ? [0x6d28b8, 0xc6ff4a] : 0xffffff, it.kind === 'gold' ? 22 : 8, it.kind === 'gold' ? 6 : 5, it.kind === 'gold' ? 0.11 : 0.085, 0.42);
  }

  // ---------------------------------------------------------------- 方块动作
  ripple(cell, { speed = 17, height = 0.3, face = -1, paint = 0, limit = 99 } = {}) {
    const full = this.cube.dist(cell, null), d = full.map((x) => (x > limit ? -1 : x));
    if (paint > 0) {                    // 从落点开始由近及远上色，直到涂满 paint 比例
      const list = this.cube.cells[face].slice();
      const done = list.filter((c) => this.paintAt[c] < 1e8).length, todo = Math.round(paint * list.length) - done;
      list.filter((c) => this.paintAt[c] > 1e8).sort((a, b) => full[a] - full[b] || (a * 7919) % 13 - (b * 7919) % 13).slice(0, Math.max(0, todo)).forEach((c) => { this.paintAt[c] = this.time + full[c] / speed; });
    }
    for (let c = 0; c < d.length; c++) if (d[c] >= 0 && (face < 0 || this.cube.face[c] === face || d[c] < 3)) { this.hopAt[c] = this.time + d[c] / speed; this.hopH[c] = height * Math.max(0.15, 1 - d[c] / (limit === 99 ? 26 : limit + 1)); }
  }
  ring(cell, color, size = 2.2, life = 0.5) {
    const m = new THREE.Mesh(this.ringGeo ||= new THREE.RingGeometry(0.82, 1, 40), new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    m.position.copy(this.cellPos(cell, 0.06)); m.quaternion.copy(this.cellQ(cell)); this.fxG.add(m); this.rings.push({ m, t: this.time, size, life });
  }
  portal(cell, color) {
    const g = new THREE.Group(); g.position.copy(this.cellPos(cell, 0.03)); g.quaternion.copy(this.cellQ(cell));
    const hole = new THREE.Mesh(this.discGeo ||= new THREE.CircleGeometry(0.5, 32), new THREE.MeshBasicMaterial({ color: 0x0b1216, toneMapped: false }));
    const rim = new THREE.Mesh(this.rimGeo ||= new THREE.TorusGeometry(0.52, 0.055, 8, 36), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
    g.add(hole, rim); this.fxG.add(g); this.portals.push({ g, cell, t: this.time, gone: 0 });
  }
  leave() { this.outAt = this.time; for (const v of [...this.views.values()]) this.dropItem(v.it, true); }

  // ---------------------------------------------------------------- 事件 → 画面
  on(e) {
    const s = this.snake, P = e.cell !== undefined ? this.cellPos(e.cell) : null, n = e.cell !== undefined ? this.normal(e.cell) : null;
    switch (e.type) {
      case 'spawn': this.addItem(e.item); break;
      case 'gone': this.dropItem(e.item); break;
      case 'steal': this.dropItem(e.item, true); break;
      case 'pull': this.dropItem(e.item, true); break;
      case 'eat': this.dropItem(e.item, true); s.gulp(); this.punch = 0.5; this.ripple(e.cell, { height: 0.22, face: e.item.face, paint: e.frac < 1 ? e.frac * 0.72 : 0, limit: 5 }); this.ring(e.cell, 0xffffff, 1.7, 0.4); break;
      case 'gold': this.dropItem(e.item, true); s.gulp(); this.punch = 1; this.ripple(e.cell, { height: 0.34, limit: 9 }); this.ring(e.cell, 0xffd23a, 3.4, 0.6); break;
      case 'rune': this.dropItem(e.item, true); s.gulp(); this.ring(e.cell, 0xffffff, 2.6, 0.5); break;
      case 'light': this.ripple(e.cell, { height: 0.62, face: e.face, paint: 1, speed: 13 }); this.punch = 1.6; this.burst(P, n, [this.hue(e.face).lit, this.hue(e.face).fruit, 0xffffff], 44, 6, 0.17, 1.1); break;
      case 'turn': case 'belt': { const a = this._h0 ||= new THREE.Vector3(), b = this._h1 ||= new THREE.Vector3(), h = this.sim.body.head, d = h.dout; h.dout = e.old; SnakeMesh.headAt(this.cube, this.sim.body, a, e.t); h.dout = d; SnakeMesh.headAt(this.cube, this.sim.body, b, e.t); s.kick.add(a.sub(b)); break; }
      case 'close': this.burst(P, n, 0xffffff, 10, 3, 0.09, 0.4); this.punch = -0.6; break;
      case 'dive': this.portal(e.from, 0xffffff); this.portal(e.to, 0xffffff); this.ring(e.to, 0xffffff, 4, 0.7); this.ripple(e.to, { height: 0.42, limit: 6 }); this.burst(this.cellPos(e.to), this.normal(e.to), [0xffffff, this.w.tile[0]], 22, 5); this.dive = { t: 0, from: (this.frames ? this.qCam : this.qFace).clone() }; this.faceQuat(this.qFace); break;
      case 'edge': this.faceQuat(this.qFace); break;
      case 'cut': for (const c of e.cells) this.burst(this.cellPos(c), this.normal(c), s.skin.head, 5, 2.6, 0.14, 0.6); break;
      case 'hurt': this.shake = 1; this.punch = -1.5; this.burst(this.snake.pos, n, [0xff6b7a, 0xffffff], 30, 5, 0.14, 0.8); this.ring(e.cell, 0xff6b7a, 4, 0.6); this.ripple(e.cell, { height: 0.35, limit: 7 }); break;
      case 'smash': { const i = this.rocks.indexOf(e.cell); if (i >= 0) this.rocks[i] = -1; this.rockDirty = true; this.burst(P, n, [this.w.rock, this.w.tile[1], 0xffd23a], 26, 6, 0.17, 0.8); this.shake = 0.45; this.ripple(e.cell, { height: 0.25, limit: 4 }); break; }
      case 'bug': this.ring(e.cell, 0xff4d6d, 2, 0.6); break;
      case 'bugdie': this.bugV.delete(e.id); this.burst(P, n, [0xff4d6d, 0x2a2140, 0xffffff], 20, 5, 0.13, 0.7); this.ring(e.cell, 0xffffff, 2, 0.4); break;
      case 'squash': this.dropItem(e.item, true); break;
      case 'spore': this.dropItem(e.item, true); s.gulp(); if (!e.good) { this.shake = 0.35; this.ring(e.cell, 0x9b4dff, 3, 0.6); this.burst(P, n, [0x9b4dff, 0xc6ff4a], 18, 3, 0.12, 0.8); } break;
      case 'mark': this.mark(e.bolt); break;
      case 'bolt': this.strike(e.bolt); break;
      case 'zap': this.burst(P, n, [0xfff3a0, s.skin.head], 16, 5, 0.13, 0.7); break;
      case 'twistwarn': this.twAt = this.time; break;
      case 'tide': this.isle = this.sim.isle; this.fresh = false; break;
      case 'rise': this._rise(e); break;
      case 'flip': this.beltDirty = true; for (const c of this.belts) { this.hopAt[c] = this.time; this.hopH[c] = 0.16; } break;
      case 'twist': this.turnSlab(e); break;
      case 'crack': this.hopAt[e.cell] = this.time; this.hopH[e.cell] = -0.09; break;
      case 'fall': this.burst(P, n, this.w.tile[0], 4, 1.4, 0.12, 0.5); break;
      case 'rival': this.rival = new SnakeMesh({ id: 'shadow', head: 0x1a1d2b, line: 0xff4d6d, hat: 'horn', glow: true, draw(g) { g.fillStyle = '#1a1d2b'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#ff4d6d'; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(i * 64 + 8, 128); g.lineTo(i * 64 + 32, 100); g.lineTo(i * 64 + 56, 128); g.lineTo(i * 64 + 32, 156); g.fill(); } } }, 40); this.scene.add(this.rival.group); this.ring(e.cell, 0xff4d6d, 3, 0.7); break;
      case 'rivaldie': for (const c of e.cells) this.burst(this.cellPos(c), this.normal(c), [0xff4d6d, 0xffd23a], 8, 4); this.dropRival(); this.shake = 0.5; break;
      case 'die': this.dead = true; this.shake = 1; this.burst(this.snake.pos, n, [s.skin.head, 0xffffff], 26, 5, 0.15, 0.9); this.ripple(e.cell, { height: -0.3, limit: 10 }); break;
      case 'win': this.punch = 2; this.shake = 0.3; break;
    }
  }

  /** 关卡中途冒出来的石头、冰面、岩浆口：地面先拱一下，东西再弹出来 */
  _rise({ kind, cells }) {
    const [list, mesh] = kind === 'rock' ? [this.rocks, this.rockM] : kind === 'ice' ? [this.ices, this.iceM] : [this.lavas, this.lavaM];
    for (const c of cells) {
      if (!mesh || list.length >= mesh.instanceMatrix.count) return; const i = list.push(c) - 1; mesh.count = list.length; this.risen.set(c, this.time); if (kind !== 'rock') this._shape(mesh, i, c);
      if (kind === 'lava') { this._tint(c); this.hopAt[c] = this.time; this.hopH[c] = 0.2; } else if (kind === 'rock') this.ripple(c, { height: 0.24, limit: 2 });
      this.burst(this.cellPos(c), this.normal(c), kind === 'ice' ? [0xffffff, 0xbfe6ff] : kind === 'lava' ? [0xff7a1c, 0x3a2329] : [this.w.rock, this.w.tile[1]], kind === 'rock' ? 12 : 3, 3.4, 0.12, 0.6);
    }
  }

  /** 落雷点：中心加四邻，红圈越收越紧 */
  mark(b) {
    const g = new THREE.Group(), red = new THREE.MeshBasicMaterial({ color: 0xff3b4e, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false });
    for (const c of b.cells) { const d = new THREE.Mesh(this.padGeo ||= new THREE.PlaneGeometry(0.86, 0.86), red); this.cellPos(c, 0.035, d.position); d.quaternion.copy(this.cellQ(c)); g.add(d); }
    const r = new THREE.Mesh(this.ringGeo ||= new THREE.RingGeometry(0.82, 1, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    this.cellPos(b.cell, 0.07, r.position); r.quaternion.copy(this.cellQ(b.cell)); g.add(r); this.fxG.add(g); this.marks.push({ g, r, red, b });
  }
  strike(b) {
    const k = this.marks.findIndex((m) => m.b === b); if (k >= 0) { const m = this.marks.splice(k, 1)[0]; this.fxG.remove(m.g); m.red.dispose(); m.r.material.dispose(); }
    const m = new THREE.Mesh(boltGeo(), new THREE.MeshBasicMaterial({ color: 0xfffbd6, transparent: true, toneMapped: false })); this.cellPos(b.cell, 0, m.position); m.quaternion.copy(this.cellQ(b.cell));
    this.fxG.add(m); this.strikes.push({ m, t: this.time }); this.flash = this.calm ? 0.25 : 0.8; this.shake = Math.max(this.shake, 0.35);
    this.burst(this.cellPos(b.cell), this.normal(b.cell), [0xfff3a0, 0xffffff, 0x9fd0ff], 26, 6, 0.12, 0.6); this.ripple(b.cell, { height: 0.3, limit: 4 }); this.ring(b.cell, 0xfff3a0, 3, 0.45);
  }
  /** 魔方扭转：规则那边已经一步到位，这里把整层先摆回原位再转过去 */
  turnSlab({ axis, sign, map, items }) {
    const to = new Map(), at = new THREE.Color(); for (const [c, d] of map) { this.tiles.getColorAt(c, at); to.set(d, at.clone()); }
    for (const k of ['rocks', 'ices', 'lavas', 'belts']) this[k] = this[k].map((c) => map.get(c) ?? c);
    for (const d of map.values()) this._tint(d);
    for (const it of items) { const v = this.views.get(it.id); if (!v) continue; const f = this.cube.face[it.cell]; v.p0 = this.cellPos(it.cell); v.q0 = this.basis[f]; v.n = V(AX[f]); }
    this.tw = { t: this.time, axis: V(AX[axis]), sign, to, items: items.map((i) => i.id) }; this.shake = Math.max(this.shake, 0.3);
  }

  /** 屏幕标架（右、上、朝向镜头）→ 四元数 */
  faceQuat(out) { const s = this.sim; if (this.frames) return this._aim(out); return out.setFromRotationMatrix(M.makeBasis(V(AX[s.right]), V(AX[s.up]), V(AX[s.face]))); }

  resize() {
    const w = innerWidth, h = innerHeight; if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, [this.lite ? 1.75 : 2, 1.25, 1][this.q || 0])); this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.skyMat.uniforms.asp.value = w / h;
    const N = this.cube?.N || 9, tv = Math.tan(FOV * Math.PI / 360), th = tv * this.camera.aspect;
    this.fit = N * 0.5 + Math.max((0.545 * N) / th, (0.73 * N) / tv);
    this.portrait = h > w * 1.05;
  }

  // ---------------------------------------------------------------- 每帧
  update(dt, simDt = dt) {
    this.time += dt;
    const { sim, cube, snake } = this, N = cube.N, now = this.time;
    if (!this.dead) {
      let near = 9; const look = this.look; let bd = 1e9, has = false;
      for (const v of this.views.values()) if (v.it.kind !== 'rune' && v.it.kind !== 'spore') { const d = v.g.position.distanceTo(snake.pos); if (d < bd) { bd = d; look.copy(v.g.position); has = true; } }
      near = bd; snake.update(simDt, sim.body, { near, hide: this.hide, look: has ? look : null });
    } else snake.update(dt, sim.body, { dead: true, hide: this.hide });
    snake.setGhost(!!sim.effects.ghost && (sim.effects.ghost > 1.5 || now * 8 % 2 < 1));
    const star = sim.effects.star || 0; snake.setStar(star > 0 && (star > 1.4 || now * 7 % 2 < 1) ? 0.5 + 0.5 * Math.sin(now * 11) : 0);
    if (this.rival && sim.rival) this.rival.update(simDt, sim.rival);

    // 方块
    const inn = (now - this.inAt) / 1.25, out = (now - this.outAt) / 1.0, moving = inn < 1.6 || out > 0;
    let tw = this.tw; if (tw && now - tw.t > TWIST.turn) { for (const id of tw.items) { const v = this.views.get(id); if (v) { v.g.position.copy(v.p0); v.g.quaternion.copy(v.q0); } } for (const c of tw.to.keys()) this.wasOn[c] = 1; tw = this.tw = null; this.fresh = false; }
    const all = moving || !this.fresh || !!tw, warn = sim.twist, back = tw ? QT.setFromAxisAngle(tw.axis, -tw.sign * Math.PI / 2 * (1 - smooth((now - tw.t) / TWIST.turn))) : null, twk = tw ? smooth((now - tw.t) / TWIST.turn) : 1;
    const place = (mesh, i, c, h, sc, zs = 1, q0 = null) => {
      if (c < 0) { mesh.setMatrixAt(i, M.makeScale(0, 0, 0)); return; }
      this.cellPos(c, h, T3); Q.copy(q0 || this.cellQ(c)); let k = sc; const up = this.risen.get(c); if (up && mesh !== this.tiles) k *= pop((now - up) / 0.45);
      if (back && tw.to.has(c)) { T3.applyQuaternion(back); Q.premultiply(back); }
      if (inn < 1.6) { const e = smooth((inn - this.fly[c] * 0.55) / 0.75); T3.multiplyScalar(1 + (1 - e) * (1.1 + this.fly[c])); k *= e; Q.multiply(QS.setFromAxisAngle(this.spin[c], (1 - e) * 3.4)); }
      if (out > 0) { const e = smooth((out - this.fly[c] * 0.4) / 0.7); T3.multiplyScalar(1 + e * e * (1.5 + this.fly[c] * 1.5)); k *= 1 - e; Q.multiply(QS.setFromAxisAngle(this.spin[c], e * 4)); }
      mesh.setMatrixAt(i, M.compose(T3, Q, S.set(k, k, k * zs)));
    };
    const isle = this.isle >= 0 && sim.tidal ? this.isle : -1; if (isle < 0 && this.isle >= 0) { this.isle = -1; this.fresh = false; }
    for (let c = 0; c < cube.count; c++) {
      const a = now - this.hopAt[c], p = clamp((now - this.paintAt[c]) / 0.22), crk = sim.crack[c], turning = (tw && tw.to.has(c)) || (warn && warn.map.has(c)), safe = isle >= 0 && cube.face[c] === isle;
      if (!turning && !safe && !(a >= 0 && a < 0.6) && !(p > 0 && p < 1) && !crk && !moving && this.fresh) { if (!this.wasOn?.[c]) continue; }
      this.wasOn ||= new Uint8Array(1); if (this.wasOn.length !== cube.count) this.wasOn = new Uint8Array(cube.count);
      this.wasOn[c] = (a >= 0 && a < 0.6) || (p > 0 && p < 1) || crk || turning || safe ? 1 : 0;
      let h = a >= 0 && a < 0.5 ? Math.sin((a / 0.5) * Math.PI) * this.hopH[c] : 0, k = 1;
      COL.copy(this.base[c]); if (p > 0) COL.lerp(this.lit[c], p);
      if (h > 0 && sim.occ[c]) h = 0;            // 蛇身底下的方块不抬，否则会把蛇吞进去
      if (crk) {
        const age = sim.crackT[c] - crk;
        if (age < CRUMBLE.crack) { h -= 0.05 + Math.random() * 0.05; COL.multiplyScalar(0.72); }
        else { const f = age - CRUMBLE.crack, back = clamp(1 - (crk - CRUMBLE.crack + 0.5) / 0.5); h -= f * f * 5; k = Math.max(0.0001, 1 - f * 2.4); if (crk < CRUMBLE.crack + 0.5) { h = -0.5 * (1 - back); k = Math.max(0.0001, back); } if (crk < CRUMBLE.crack) { h = 0; k = 1; } }
      }
      if (tw && tw.to.has(c)) COL.lerp(tw.to.get(c), 1 - twk);
      else if (turning) { const f = now - this.twAt; h += Math.abs(Math.sin(f * 15 + c)) * 0.05; COL.lerp(COL2.set(0xffffff), 0.3 + 0.3 * Math.sin(f * 15)); }
      if (safe) COL.lerp(COL2.set(0xffe27a), 0.28 + 0.24 * Math.sin(now * 6));          // 大潮里唯一露出水面的那一面，一直闪金光
      place(this.tiles, c, c, h, k); this.tiles.setColorAt(c, COL);
    }
    this.fresh = !moving; this.tiles.instanceMatrix.needsUpdate = true; if (this.tiles.instanceColor) this.tiles.instanceColor.needsUpdate = true;
    this.core.scale.setScalar(Math.max(0.001, out > 0 ? 1 - smooth(out * 1.6) : smooth(inn * 1.3)));
    let rising = false; for (const t of this.risen.values()) if (now - t < 0.5) rising = true;
    if (this.rockM && (all || rising || this.rockDirty)) { this.rockDirty = rising; this.rocks.forEach((c, i) => place(this.rockM, i, c, 0, 1)); this.rockM.instanceMatrix.needsUpdate = true; }
    if (this.iceM && (all || rising || this.iceDirty)) { this.iceDirty = rising; this.ices.forEach((c, i) => place(this.iceM, i, c, 0.02, 1)); this.iceM.instanceMatrix.needsUpdate = true; }
    if (this.beltM) {
      if (all || this.beltDirty) { this.beltDirty = false; this.belts.forEach((c, i) => place(this.beltM, i, c, 0.012 + (this.frames ? 0.02 : 0), cube.size(c), 1, this._dirQuat(c, sim.belt[c], QB))); this.beltM.instanceMatrix.needsUpdate = true; }
      this.beltTex.offset.y = -((now * 1.1) % 1);
    }
    if (this.bugM) this._bugs(now, simDt, place, inn < 1.6 || out > 0);
    if (this.water) {
      const k = sim.tideAt(), y = sim.waterY(k) + Math.sin(now * 2.1) * 0.05, g = this.water, a = sim.sea.dry, H = y + cube.half[a % 3] + 0.5, W = cube.half[(a + 1) % 3] * 2 + 0.95; g.visible = k > 0.004 && out <= 0;
      if (g.visible) { g.quaternion.setFromUnitVectors(Y, X3.set(...AX[a])); g.body.scale.set(W, H, W); g.body.position.y = y - H / 2; g.foam.position.y = y; }
    }
    if (this.lavaM) {
      this.lavas.forEach((c, i) => {
        const st = sim.lavaState(c), ph = sim.lavaPhase(c);
        const k = st === 2 ? 1 : st === 1 ? 0.35 + ph * 0.6 : 0.0001;
        COL.set(st === 2 ? 0xfff0a0 : 0xff5a1c); if (st === 1) COL.lerp(COL2.set(0xffc04a), (Math.sin(now * (9 + ph * 16)) * 0.5 + 0.5) * 0.8); else if (st === 2) COL.lerp(COL2.set(0xff7a1c), Math.sin(now * 17 + i) * 0.35 + 0.35);
        place(this.lavaM, i, c, 0.01 + (st === 2 ? 0.1 : 0), k); this.lavaM.setColorAt(i, COL);
        if (st === 2 && (!this.lavaHot[i] || Math.random() < dt * 3)) this.burst(this.cellPos(c), this.normal(c), [0xff7a1c, 0xffd04a, 0xff4a1c], this.lavaHot[i] ? 1 : 4, 4.2, 0.13, 0.7);
        this.lavaHot[i] = st === 2 ? 1 : 0;
      });
      this.lavaM.instanceMatrix.needsUpdate = true; if (this.lavaM.instanceColor) this.lavaM.instanceColor.needsUpdate = true;
    }
    if (!this.decT || now - this.decT > 0.03 || moving) {
      this.decT = now;
      this.decor.forEach((d, i) => { const a = (now - this.paintAt[d.c] - 0.12) / 0.45; const k = a > 0 ? pop(a) * d.s * (out > 0 ? Math.max(0.0001, 1 - out * 3) : 1) : 0.0001; if (k === d.k && k !== 0.0001) return; if (d.k === 0.0001 && k === 0.0001) return; d.k = k; Q.copy(d.q).multiply(QS.setFromAxisAngle(Z, d.r)); this.dec.setMatrixAt(i, M.compose(d.p, Q, S.setScalar(k))); });
      this.dec.instanceMatrix.needsUpdate = true;
    }

    // 道具
    const cz = T3.set(0, 0, 1).applyQuaternion(this.qCam).clone();
    for (const v of this.views.values()) {
      const a = (now - v.t0) / 0.5, k = a < 0 ? 0.0001 : pop(a), left = v.it.ttl;
      const sp = v.it.kind === 'spore';
      if (tw && v.p0 && tw.to.has(v.it.cell)) { v.g.position.copy(v.p0).applyQuaternion(back); v.g.quaternion.copy(v.q0).premultiply(back); }
      v.spin.position.z = sp ? 0 : 0.46 + Math.sin(now * 2.6 + v.o) * 0.07; v.spin.rotation.z = v.it.kind === 'rune' ? 0 : sp ? v.o : now * 1.1 + v.o;
      v.m.rotation.x = sp ? Math.sin(now * 2.2 + v.o) * 0.07 : v.it.kind === 'rune' ? Math.sin(now * 2 + v.o) * 0.35 : 0.22; if (v.it.kind === 'rune') v.m.rotation.y = Math.cos(now * 1.7 + v.o) * 0.35;
      v.spin.scale.setScalar(Math.max(0.0001, left !== undefined && left < 3 ? k * (0.8 + 0.2 * Math.sin(now * 16)) : k));
      const facing = v.n.dot(cz); v.beam.material.opacity = clamp(k) * (0.16 + 0.62 * clamp(1 - facing * 1.25)) * (v.it.kind === 'rune' ? 0.6 : 1) * (0.88 + Math.sin(now * 3 + v.o) * 0.12);
    }
    // 落雷预警和闪电
    for (const m of this.marks) { const k = clamp(m.b.t / BOLT.warn); m.r.scale.setScalar(0.35 + k * 2.2); m.red.opacity = 0.3 + (Math.sin(now * (8 + (1 - k) * 18)) * 0.5 + 0.5) * 0.45; }
    for (const q of this.strikes) { const k = (now - q.t) / 0.3; q.m.material.opacity = 1 - k; q.m.scale.set(1 - k * 0.6, 1 - k * 0.6, 1); if (k >= 1) { this.fxG.remove(q.m); q.m.geometry.dispose(); q.m.material.dispose(); } }
    this.strikes = this.strikes.filter((q) => now - q.t < 0.3);
    // 传送口：尾巴全部钻过去之后合上
    for (const p of this.portals) { const used = sim.body.cells.some((e, i) => i <= sim.body.len && e.cell === p.cell && (e.warpIn || e.warpOut)); if (!used && !p.gone) p.gone = now; const k = p.gone ? 1 - (now - p.gone) / 0.25 : pop((now - p.t) / 0.25); p.g.scale.setScalar(Math.max(0.001, k)); p.g.children[1].rotation.z = now * 3; if (p.gone && k <= 0) this.fxG.remove(p.g); }
    this.portals = this.portals.filter((p) => !p.gone || now - p.gone < 0.25);
    for (const r of this.rings) { const k = (now - r.t) / r.life; r.m.scale.setScalar(0.4 + (1 - (1 - k) ** 3) * r.size); r.m.material.opacity = Math.max(0, 0.85 * (1 - k)); if (k >= 1) { this.fxG.remove(r.m); r.m.material.dispose(); } }
    this.rings = this.rings.filter((r) => now - r.t < r.life);
    for (let i = 0; i < this.np; i++) { const d = this.pd[i]; if (d.life <= 0) continue; d.life -= dt; if (d.life <= 0) { this.parts.setMatrixAt(i, M.makeScale(0, 0, 0)); continue; } d.v.addScaledVector(d.up, -9 * dt); d.p.addScaledVector(d.v, dt); Q.setFromAxisAngle(d.a, d.life * d.w); this.parts.setMatrixAt(i, M.compose(d.p, Q, S.setScalar(d.s * Math.min(1, d.life * 3.5)))); }
    this.parts.instanceMatrix.needsUpdate = true;
    // 飘到镜头和立方体之间的小方块缩没，绝不挡视线
    this.moteD.forEach((d, i) => { Q.setFromAxisAngle(d.a, now * d.w + d.o); T3.copy(d.p); T3.y += Math.sin(now * 0.4 + d.o) * 0.6; const k = clamp((N * 0.55 - T3.dot(cz)) / 2.5); this.motes.setMatrixAt(i, M.compose(T3, Q, S.setScalar(Math.max(0.0001, d.s * k)))); }); this.motes.instanceMatrix.needsUpdate = true;
    this._camera(dt); this._light(dt, sim, now, cz);
    const u = this.skyMat.uniforms, k = 1 - Math.exp(-dt * 2.2); this.skyA.lerp(this.toA, k); this.skyB.lerp(this.toB, k); u.a.value.copy(this.skyA); u.b.value.copy(this.skyB); u.star.value += (this.star - u.star.value) * k; u.t.value = now;
  }

  _dirQuat(c, d, out) { const n = this.cube.normal(c), y = this.cube.vec(c, d); return out.setFromRotationMatrix(M.makeBasis(V([y[1] * n[2] - y[2] * n[1], y[2] * n[0] - y[0] * n[2], y[0] * n[1] - y[1] * n[0]]), V(y), V(n))); }
  /** 甲虫：格与格之间先走到边、再翻过去，身体跟着摇 */
  _bugs(now, dt, place, moving) {
    const { sim, cube, bugV } = this; let i = 0;
    for (const g of sim.bugs) {
      const k = smooth(g.t / 0.62), v = bugV.get(g.id) || { q: this._dirQuat(g.from, opp(g.was), new THREE.Quaternion()), t: now };
      bugV.set(g.id, v);
      const go = g.from !== g.cell, near = k < 0.5;
      v.q.slerp(this._dirQuat(near || !go ? g.from : g.cell, opp(near || !go ? g.was : g.dir), QB), 1 - Math.exp(-dt * 16));
      if (moving || !go) place(this.bugM, i, g.cell, 0, clamp((now - v.t) / 0.3), 1, v.q);
      else {
        this.cellPos(near ? g.from : g.cell, 0, T3); const e = EP.set(...cube.mid(g.from, g.was));
        T3.lerp(e, near ? k * 2 : 2 - k * 2); Q.copy(v.q).multiply(QS.setFromAxisAngle(Z, Math.sin(now * 22 + g.id) * 0.1)); this.bugM.setMatrixAt(i, M.compose(T3, Q, S.setScalar(pop((now - v.t) / 0.4))));
      }
      if (++i >= 16) break;
    }
    this.bugM.count = i; this.bugM.instanceMatrix.needsUpdate = true;
  }
  /** 天光。雷雨天时亮时暗，黑的时候只剩蛇头的灯、果实的光柱和闪电 */
  _light(dt, sim, now, cz) {
    const want = this.view === 'play' ? sim.light : Math.max(0.75, sim.light), u = this.skyMat.uniforms; this.lum += (want - this.lum) * (1 - Math.exp(-dt * 7)); this.flash *= Math.exp(-dt * 7);
    const l = this.lum, f = this.flash; this.sun.intensity = this.sunI * (0.03 + 0.97 * l) + f * 2.2; this.hemi.intensity = this.hemiI * (0.1 + 0.9 * l) + f * 1.2; this.scene.environmentIntensity = 0.35 * (0.12 + 0.88 * l);
    u.lum.value = 0.22 + 0.78 * l; u.flash.value = f * 0.55; this.lamp.intensity = (1 - l) * 26; if (l < 0.995) this.lamp.position.copy(this.snake.pos).addScaledVector(this.snake.nrm, 1.7);
    if (!this.rain.visible) return;
    const H = this.fit * 0.75, W = H * Math.max(1, this.camera.aspect), R = T3.set(1, 0, 0).applyQuaternion(this.qCam).clone(), U = T3.set(0, 1, 0).applyQuaternion(this.qCam).clone();
    Q.copy(this.qCam).multiply(QS.setFromAxisAngle(Z, -0.1));
    this.drops.forEach((d, i) => { d.y -= dt * d.v * 1.5; if (d.y < 0) { d.y += 1; d.x = Math.random() - 0.5; } T3.set(0, 0, 0).addScaledVector(R, d.x * W - (d.y - 0.5) * -0.1 * H).addScaledVector(U, (d.y - 0.5) * H).addScaledVector(cz, d.z * this.cube.N * 1.6 + this.cube.N * 0.2); this.rain.setMatrixAt(i, M.compose(T3, Q, S.set(1, d.l, 1))); });
    this.rain.instanceMatrix.needsUpdate = true; this.rain.material.opacity = 0.16 + 0.2 * l + f * 0.3;
  }

  /** 多面体的镜头：朝向按蛇头所在格和下一格连续过渡，"上"永远是屏幕上的上 */
  _aim(out) {
    const { sim, cube } = this, h = sim.body.head, c = h.cell, m = cube.next(c, h.dout), t = clamp(sim.body.t), up = carry(sim.up, 2, h.dout, 2, cube.turn(c, h.dout));
    const Z3 = V(cube.view(c)).lerp(EP.set(...cube.view(m)), t).normalize(), U = V(cube.vec(c, sim.up)).lerp(EP.set(...cube.vec(m, up)), t); U.addScaledVector(Z3, -U.dot(Z3));
    if (U.lengthSq() < 0.02) U.copy(Y).applyQuaternion(this.qCam).addScaledVector(Z3, -EP.copy(Y).applyQuaternion(this.qCam).dot(Z3));       // 正好顺着视线爬：沿用镜头现在的上
    U.normalize(); return out.setFromRotationMatrix(M.makeBasis(X3.crossVectors(U, Z3), U, Z3)).multiply(QS.setFromAxisAngle(X, cube.blocky ? 0.16 : 0.34));
  }
  _camera(dt) {
    const { sim, cube, camera: cam } = this, N = cube.N, tgt = this._qt ||= new THREE.Quaternion();
    this.punch *= Math.exp(-dt * 6); this.shake *= Math.exp(-dt * 5);
    if (this.view === 'play' && this.frames) {
      this._aim(tgt);
      if (this.dive) { this.dive.t += dt / (this.calm ? 0.25 : 0.6); const e = smooth(this.dive.t); this.qCam.slerpQuaternions(this.dive.from, tgt, e); this.zoom = 1 - 0.3 * Math.sin(e * Math.PI) * (this.calm ? 0 : 1); if (this.dive.t >= 1) this.dive = null; }
      else { this.zoom += (1 - this.zoom) * (1 - Math.exp(-dt * 6)); this.qCam.slerp(tgt, 1 - Math.exp(-dt * 6)); }
      T3.copy(this.snake.pos).multiplyScalar(0.13);
    } else if (this.view === 'play') {
      // 越靠近棱边，镜头越提前往那一侧探头；翻过去的瞬间两面各占一半，全程连续
      const p = this.snake.pos, f = sim.face, R = V(AX[cross(sim.up, f)]), U = V(AX[sim.up]);
      const lean = (x) => Math.sign(x) * smooth((Math.abs(x) - 0.26) / 0.74) * Math.PI / 4;
      const a = lean(p.dot(R) / (N / 2)), b = lean(p.dot(U) / (N / 2));
      if (this.dive) {
        this.dive.t += dt / (this.calm ? 0.25 : 0.55); const e = smooth(this.dive.t);
        // 绕屏幕上与前进方向垂直的轴翻 180°
        const h = [0, 1, 2, 3].find((s) => sim.world4(s) === sim.body.head.dout), ax = h % 2 ? Y : X, sg = h === 0 || h === 3 ? -1 : 1;
        this._ax ||= { ax, sg }; tgt.copy(this.dive.from).multiply(QS.setFromAxisAngle(this._ax.ax, this._ax.sg * Math.PI * e));
        tgt.multiply(QS.setFromAxisAngle(X, TILT * (0.4 + 0.6 * Math.abs(1 - 2 * e))));
        // 起跳时镜头可能正斜在棱边上：记下和标准路径的偏差，边翻边消掉，画面不会跳一下
        const rel = this.dive.rel ||= tgt.clone().invert().multiply(this.qCam);
        this.qCam.copy(tgt).multiply(QS.copy(rel).slerp(ID, smooth(Math.min(1, this.dive.t * 1.6)))); this.zoom = 1 - 0.32 * Math.sin(e * Math.PI) * (this.calm ? 0 : 1);
        if (this.dive.t >= 1) { this.dive = null; this._ax = null; }
      } else {
        this.zoom += (1 - this.zoom) * (1 - Math.exp(-dt * 6));
        tgt.copy(this.qFace).multiply(QS.setFromAxisAngle(Y, a)).multiply(QS.setFromAxisAngle(X, TILT * (1 - Math.abs(b) * 1.15) - b));
        this.qCam.slerp(tgt, 1 - Math.exp(-dt * 7.5));
      }
      T3.copy(this.snake.pos).multiplyScalar(0.13);
    } else {                                 // 标题、过场：缓慢环绕
      const p = this.snake.pos, spin = this.view === 'spin';
      if (spin) this.orbit += dt * 1.5;
      else {                               // 标题：镜头懒洋洋地跟着主角转，主角永远在画面里
        const want = Math.atan2(p.x, p.z) + 0.42 * Math.sin(this.time * 0.3), cap = Math.hypot(p.x, p.z) < N * 0.28 ? 0.25 : 1;
        this.orbit += Math.atan2(Math.sin(want - this.orbit), Math.cos(want - this.orbit)) * (1 - Math.exp(-dt * 1.3 * cap)); this.lift = (this.lift ?? 0.45) + (clamp(p.y / N * 1.7, -0.5, 0.75) + 0.24 - (this.lift ?? 0.45)) * (1 - Math.exp(-dt * 1.3));
      }
      tgt.setFromAxisAngle(Y, this.orbit).multiply(QS.setFromAxisAngle(X, spin ? -0.52 : -this.lift)); this.qCam.slerp(tgt, 1 - Math.exp(-dt * (spin ? 2.5 : 4)));
      T3.set(0, 0, 0); this.zoom += (1.0 - this.zoom) * (1 - Math.exp(-dt * 3));
    }
    (this.focus ||= new THREE.Vector3()).lerp(T3, 1 - Math.exp(-dt * 5));
    const title = this.view === 'title', want = this.fit * (title ? (this.portrait ? 1.22 : 1.12) : this.view === 'spin' ? 1.12 : this.view === 'result' ? (this.portrait ? 1.5 : 1.2) : 1);
    this.dist += (want - this.dist) * (1 - Math.exp(-dt * 4));
    const d = this.dist * this.zoom, back = T3.set(0, 0, 1).applyQuaternion(this.qCam);
    cam.position.copy(this.focus).addScaledVector(back, d); cam.quaternion.copy(this.qCam);
    if (this.shake > 0.01 && !this.calm) { const s = this.shake * 0.28; cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s; cam.position.z += (Math.random() - 0.5) * s; }
    cam.fov = FOV - (this.calm ? 0 : this.punch * 0.9);
    const sx = title && !this.portrait ? -0.2 : this.view === 'result' && !this.portrait ? 0.17 : 0, sy = title && this.portrait ? 0.03 : this.view === 'result' && this.portrait ? 0.27 : this.view === 'play' ? (this.portrait ? 0.005 : -0.012) : 0, e = 1 - Math.exp(-dt * 4);
    this.shift.x += (sx - this.shift.x) * e; this.shift.y += (sy - this.shift.y) * e;
    cam.setViewOffset(innerWidth, innerHeight, this.shift.x * innerWidth, this.shift.y * innerHeight, innerWidth, innerHeight); cam.updateProjectionMatrix();
    this.sun.position.set(-0.55, 0.85, 1.15).applyQuaternion(this.qCam).multiplyScalar(N * 1.8); this.sun.target.position.set(0, 0, 0);
    this.hemi.position.set(0, 1, 0.6).applyQuaternion(this.qCam);
  }
  /** 单独渲染一张指定尺寸的图（分享海报用），之后恢复原状 */
  snapshot(w, h) {
    const cam = this.camera, r = this.renderer, c = document.createElement('canvas'); c.width = w; c.height = h;
    r.setPixelRatio(1); r.setSize(w, h, false); cam.aspect = w / h; cam.clearViewOffset(); cam.fov = FOV; this.skyMat.uniforms.asp.value = w / h;
    const N = this.cube.N, th = Math.tan(FOV * Math.PI / 360) * cam.aspect, keep = cam.position.clone();
    cam.position.set(0, 0, 1).applyQuaternion(cam.quaternion).multiplyScalar(N * 0.5 + (0.63 * N) / th); cam.setViewOffset(w, h, 0, h * 0.035, w, h); cam.updateProjectionMatrix();
    this.render(); c.getContext('2d').drawImage(r.domElement, 0, 0); cam.position.copy(keep); this.resize(); this._camera(0); this.render();
    return c;
  }
  /** 掉帧就自动降画质：先降分辨率，再关阴影 */
  lower() { this.q = Math.min(2, (this.q || 0) + 1); if (this.q === 2) { this.sun.castShadow = false; } this.resize(); return this.q; }
  project(p) { const v = p.clone().project(this.camera); return [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight]; }
  render() { this.renderer.render(this.scene, this.camera); }
}
const X3 = new THREE.Vector3(), Y3 = new THREE.Vector3();
const QS = new THREE.Quaternion(), ID = new THREE.Quaternion(), QT = new THREE.Quaternion(), QB = new THREE.Quaternion(), EP = new THREE.Vector3();
