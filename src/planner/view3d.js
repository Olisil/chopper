// 3D view and photoreal path tracing (three.js + three-gpu-pathtracer). Loaded on demand.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib as RectLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { STYLE_OPTIONS } from './catalog.js';
import { R, pointInPoly } from './room.js';
import { rad, defOf, W, D, H, Z0, kindOf, axes, toWorld, rayDist, radiiOf } from './core.js';
import { V, $, toast, selectItem, sunState } from './app.js';

export async function import3D() {
  let PT;
  const host = $('view3d');
  const renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  host.prepend(renderer.domElement);
  RectLib.init();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 80);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.12;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const M = 0.01; // cm → m

  // ----- material -----
  const texCache = {};
  function canvasTex(key, size, draw, meters, color = true) {
    if (texCache[key]) return texCache[key];
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d'); draw(g, size);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.userData.meters = meters; texCache[key] = t; return t;
  }
  let rnd = 1;
  const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
  function woodTex(kind) {
    const base = kind === 'walnut' ? [96, 66, 46] : [196, 160, 118];
    return canvasTex('wood' + kind, 512, (g, s) => {
      rnd = kind === 'walnut' ? 7 : 3;
      g.fillStyle = `rgb(${base})`; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 260; i++) {
        const x = rand() * s, a = 0.04 + rand() * 0.1, wv = 1 + rand() * 3, dk = rand() < 0.5;
        g.strokeStyle = dk ? `rgba(60,35,15,${a})` : `rgba(255,240,215,${a * 0.6})`; g.lineWidth = wv; g.beginPath();
        for (let y = 0; y <= s; y += 16) g.lineTo(x + Math.sin(y / 60 + i) * 3, y);
        g.stroke();
      }
    }, 0.6);
  }
  function floorOak() {
    return canvasTex('floorOak', 1024, (g, s) => {
      rnd = 11; const pw = s / 5;
      for (let r = 0; r < 5; r++) {
        let y = -rand() * s;
        while (y < s) {
          const L = s * (0.55 + rand() * 0.6), tone = 170 + rand() * 40;
          g.fillStyle = `rgb(${tone},${tone * 0.8},${tone * 0.58})`; g.fillRect(r * pw, y, pw, L);
          for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(80,50,20,${0.03 + rand() * 0.07})`; g.lineWidth = 1 + rand() * 2; const x = r * pw + rand() * pw; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rand() - 0.5) * 6, y + L); g.stroke(); }
          g.fillStyle = 'rgba(60,40,20,.35)'; g.fillRect(r * pw, y, pw, 2); y += L;
        }
        g.fillStyle = 'rgba(60,40,20,.35)'; g.fillRect(r * pw, 0, 2, s);
      }
    }, 1.0);
  }
  function tileTex(c1, c2, cm) {
    const n = Math.max(1, Math.round(60 / cm));
    return canvasTex('tile' + c1 + c2 + cm, 512, (g, s) => {
      rnd = 5; const t = s / n;
      g.fillStyle = c2; g.fillRect(0, 0, s, s);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const v = (rand() - 0.5) * 10; g.fillStyle = c1; g.globalAlpha = 1; g.fillRect(i * t + 1.5, j * t + 1.5, t - 3, t - 3);
        g.fillStyle = v > 0 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.04)'; g.fillRect(i * t + 1.5, j * t + 1.5, t - 3, t - 3);
      }
    }, 0.6);
  }
  const checkerTex = () => canvasTex('checker', 256, (g, s) => { g.fillStyle = '#ECEBE6'; g.fillRect(0, 0, s, s); g.fillStyle = '#2B2B2C'; g.fillRect(0, 0, s / 2, s / 2); g.fillRect(s / 2, s / 2, s / 2, s / 2); g.fillStyle = 'rgba(120,120,120,.6)'; g.fillRect(0, s / 2 - 1, s, 2); g.fillRect(s / 2 - 1, 0, 2, s); }, 0.6);
  const marbleTex = () => canvasTex('marble', 1024, (g, s) => {
    rnd = 17; g.fillStyle = '#F1EFEB'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 18; i++) {
      g.strokeStyle = `rgba(120,118,115,${0.08 + rand() * 0.25})`; g.lineWidth = 0.5 + rand() * 2.5; g.beginPath();
      let x = rand() * s, y = 0; g.moveTo(x, y);
      while (y < s) { x += (rand() - 0.45) * 60; y += 20 + rand() * 40; g.lineTo(x, y); }
      g.stroke();
    }
  }, 1.2);
  const concreteTex = () => canvasTex('concrete', 512, (g, s) => { rnd = 23; g.fillStyle = '#8F8E8A'; g.fillRect(0, 0, s, s); for (let i = 0; i < 9000; i++) { const v = rand(); g.fillStyle = `rgba(${v > 0.5 ? '255,255,255' : '0,0,0'},${rand() * 0.06})`; const r = rand() * 4; g.fillRect(rand() * s, rand() * s, r, r); } }, 0.8);
  const terrazzoTex = () => canvasTex('terrazzo', 512, (g, s) => { rnd = 29; g.fillStyle = '#E9E5DE'; g.fillRect(0, 0, s, s); const cs = ['#B9B3A8', '#8E9A8A', '#C9A68A', '#5E5E5C', '#D8D2C6']; for (let i = 0; i < 900; i++) { g.fillStyle = cs[i % cs.length]; g.beginPath(); const x = rand() * s, y = rand() * s, r = 1 + rand() * 6; g.ellipse(x, y, r, r * (0.5 + rand() * 0.5), rand() * 3, 0, 7); g.fill(); } }, 0.6);

  const matCache = {};
  function mat(key, make) { return matCache[key] || (matCache[key] = make()); }
  const std = (color, rough = 0.6, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({color, roughness: rough, metalness: metal, ...extra});
  function surface(spec, rough = 0.55) { // '#hex' | 'wood:oak' | 'marble' | ...
    return mat('s:' + spec + rough, () => {
      if (spec.startsWith('#')) return std(spec, rough);
      if (spec.startsWith('wood:')) return std('#ffffff', 0.55, 0, {map: woodTex(spec.slice(5))});
      if (spec === 'marble') return std('#ffffff', 0.18, 0, {map: marbleTex()});
      if (spec === 'concrete') return std('#ffffff', 0.85, 0, {map: concreteTex()});
      if (spec === 'steel') return std('#C8CACC', 0.32, 1);
      if (spec === 'floor:oak') return std('#ffffff', 0.5, 0, {map: floorOak()});
      if (spec === 'checker') return std('#ffffff', 0.35, 0, {map: checkerTex()});
      if (spec === 'terrazzo') return std('#ffffff', 0.4, 0, {map: terrazzoTex()});
      if (spec.startsWith('tile:')) { const [, c1, c2, cm] = spec.split(':'); return std('#ffffff', 0.25, 0, {map: tileTex(c1, c2, +cm)}); }
      return std('#cccccc', rough);
    });
  }
  const optVal = (group, key) => (STYLE_OPTIONS[group].find(o => o[0] === key) || STYLE_OPTIONS[group][0])[2];
  const M_ = {
    carcass: () => mat('carcass', () => std('#F4F3EF', 0.7)),
    plinth: () => mat('plinth', () => std('#2D2D2E', 0.6)),
    black: () => mat('blackglass', () => std('#0E0F10', 0.08, 0)),
    steel: () => mat('steel', () => std('#C9CBCE', 0.28, 1)),
    darksteel: () => mat('dsteel', () => std('#8B8D90', 0.35, 1)),
    brass: () => mat('brass', () => std('#C9A15A', 0.3, 1)),
    blackmetal: () => mat('bmetal', () => std('#1B1B1C', 0.4, 0.6)),
    white: () => mat('white', () => std('#F6F6F3', 0.5)),
    glass: () => mat('glass', () => new THREE.MeshPhysicalMaterial({color: '#ffffff', roughness: 0.02, metalness: 0, transmission: 1, thickness: 0.006, ior: 1.5, transparent: true, opacity: 0.25})),
    fabric: () => mat('fabric', () => std('#7A7F76', 0.95)),
    seat: () => mat('seat', () => std('#B9A88E', 0.8)),
  };
  const frontMat = it => surface(optVal('front', it.color || V.style.front), 0.45);

  function uvBox(w, h, d, meters) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (meters) {
      const uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / meters, uv.getY(i) * dims[f][1] / meters); }
    }
    return g;
  }
  function box(parent, w, h, d, material, x, y, z) {
    const m = new THREE.Mesh(uvBox(w, h, d, material.map?.userData.meters), material);
    m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  }
  function cyl(parent, r, h, material, x, y, z, rx = 0, rz = 0, seg = 24) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), material);
    m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.castShadow = true; parent.add(m); return m;
  }

  // ----- fronter och handtag -----
  function handle(g, x, y, z, vertical, len = 0.16) {
    const hs = V.style.handle;
    if (hs === 'inget') return;
    if (hs === 'greppl') { box(g, vertical ? 0.012 : Math.max(0.1, len * 2.2), vertical ? 0.25 : 0.012, 0.004, M_.blackmetal(), x, y, z + 0.002); return; }
    if (hs === 'massing') { cyl(g, 0.012, 0.025, M_.brass(), x, y, z + 0.0125, Math.PI / 2); return; }
    const m = hs === 'svart' ? M_.blackmetal() : M_.steel();
    const L = vertical ? Math.min(len, 0.3) : Math.min(len, 0.4);
    cyl(g, 0.006, L, m, x, y, z + 0.032, vertical ? 0 : 0, vertical ? 0 : Math.PI / 2, 12);
    for (const s of [-1, 1]) cyl(g, 0.004, 0.032, m, vertical ? x : x + s * L * 0.42, vertical ? y + s * L * 0.42 : y, z + 0.016, Math.PI / 2, 0, 8);
  }
  function door(g, it, x, y, w, h, z, hinge = 'l', handleAt = 'side') {
    const t = 0.019, gap = 0.003;
    box(g, w - gap, h - gap, t, frontMat(it), x, y, z + t / 2);
    const hx = hinge === 'l' ? x + w / 2 - 0.05 : x - w / 2 + 0.05;
    if (handleAt === 'top') handle(g, x, y + h / 2 - 0.05, z + t, false, Math.min(0.3, w * 0.5));
    else if (handleAt === 'bottom') handle(g, hx, y - h / 2 + 0.07, z + t, true, 0.12);
    else if (handleAt === 'upper') handle(g, hx, y - h / 2 + 0.2, z + t, true, 0.2);
    else handle(g, hx, y + h / 2 - 0.12, z + t, true, 0.16);
  }
  function drawer(g, it, x, y, w, h, z) {
    const t = 0.019; box(g, w - 0.003, h - 0.003, t, frontMat(it), x, y, z + t / 2);
    handle(g, x, y + h / 2 - Math.min(0.06, h / 3), z + t, false, Math.min(0.32, w * 0.45));
  }
  function doors(g, it, w, y, h, z, handleAt) {
    if (w <= 0.61) door(g, it, 0, y, w, h, z, 'l', handleAt);
    else { door(g, it, -w / 4, y, w / 2, h, z, 'l', handleAt); door(g, it, w / 4, y, w / 2, h, z, 'r', handleAt); }
  }
  // En rad luckor om ungefär 60 cm.
  function runDoors(g, it, w, y, h, z, handleAt) {
    const n = Math.max(1, Math.round(w / 0.6)), cw = w / n;
    for (let i = 0; i < n; i++) door(g, it, -w / 2 + cw * (i + 0.5), y, cw, h, z, i % 2 ? 'r' : 'l', handleAt);
  }
  function worktop(g, w, d, y = 0.885, depthOver = 0.01, rr = null) {
    const spec = optVal('worktop', V.style.worktop), mt = surface(spec, spec.startsWith('#') ? 0.22 : 0.5);
    if (rr && rr.some(v => v > 0.001)) slab(g, w, d + depthOver, rr, y - 0.015, 0.03, mt, depthOver / 2);
    else box(g, w, 0.03, d + depthOver, mt, 0, y, depthOver / 2);
  }
  // en rektangel med egen radie i varje hörn [bak vänster, bak höger, fram höger, fram vänster], i meter
  function roundShape(w, d, rr) {
    const m = Math.min(w, d) / 2, r = rr.map(v => Math.max(0, Math.min(m, v)));
    const sh = new THREE.Shape(), x0 = -w / 2, x1 = w / 2, z0 = -d / 2, z1 = d / 2;
    const P = (x, z) => [x, -z]; // formen ritas i xy och vänds upp: y i formen blir -z i rummet
    sh.moveTo(...P(x0 + r[0], z0));
    sh.lineTo(...P(x1 - r[1], z0)); if (r[1]) sh.absarc(...P(x1 - r[1], z0 + r[1]), r[1], Math.PI / 2, 0, true);
    sh.lineTo(...P(x1, z1 - r[2])); if (r[2]) sh.absarc(...P(x1 - r[2], z1 - r[2]), r[2], 0, -Math.PI / 2, true);
    sh.lineTo(...P(x0 + r[3], z1)); if (r[3]) sh.absarc(...P(x0 + r[3], z1 - r[3]), r[3], -Math.PI / 2, -Math.PI, true);
    sh.lineTo(...P(x0, z0 + r[0])); if (r[0]) sh.absarc(...P(x0 + r[0], z0 + r[0]), r[0], Math.PI, Math.PI / 2, true);
    return sh;
  }
  // en platta med rundade hörn: underkant y0, tjocklek th
  function slab(g, w, d, rr, y0, th, mt, z = 0) {
    const geo = new THREE.ExtrudeGeometry(roundShape(w, d, rr), {depth: th, bevelEnabled: false, curveSegments: 24});
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, mt); m.position.set(0, y0, z); m.castShadow = m.receiveShadow = true; g.add(m);
    return m;
  }

  // ----- objektbyggare (lokalt: x längs bredd, z framåt, y upp) -----
  function buildItem(it) {
    const def = defOf(it), w = W(it) * M, d = D(it) * M, h = H(it) * M, k = def.kind;
    const g = new THREE.Group(); g.userData.id = it.id;
    const zf = d / 2 - 0.02; // fronternas bakkant
    if (k === 'base') {
      const f = it.front || def.front;
      box(g, w, 0.1, d - 0.07, M_.plinth(), 0, 0.05, -0.035);
      box(g, w - 0.002, 0.77, d - 0.02, M_.carcass(), 0, 0.485, -0.01);
      const y0 = 0.1, fh = 0.77;
      if (f === 'drawers') { const hs = [0.2, 0.27, 0.3]; let y = y0 + fh; for (const hh of hs) { drawer(g, it, 0, y - hh / 2, w, hh, zf); y -= hh; } }
      else if (f === 'sink') { box(g, w - 0.003, 0.147, 0.019, frontMat(it), 0, y0 + fh - 0.075, zf + 0.0095); doors(g, it, w, y0 + (fh - 0.15) / 2, fh - 0.15, zf); }
      else if (f === 'dm') { box(g, w - 0.003, fh - 0.003, 0.019, frontMat(it), 0, y0 + fh / 2, zf + 0.0095); handle(g, 0, y0 + fh - 0.06, zf + 0.019, false, Math.min(0.32, w * 0.45)); }
      else if (f === 'oven') { drawer(g, it, 0, y0 + 0.085, w, 0.17, zf); box(g, w - 0.006, 0.59, 0.02, M_.black(), 0, y0 + 0.17 + 0.3, zf + 0.01); cyl(g, 0.008, w * 0.8, M_.steel(), 0, y0 + 0.17 + 0.53, zf + 0.045, 0, Math.PI / 2, 12); }
      else if (f === 'blind' || f === 'filler') box(g, w - 0.003, fh - 0.003, 0.019, frontMat(it), 0, y0 + fh / 2, zf + 0.0095);
      else if (f === 'run') runDoors(g, it, w, y0 + fh / 2, fh, zf);
      else doors(g, it, w, y0 + fh / 2, fh, zf);
      worktop(g, w, d);
    } else if (k === 'tall') {
      const f = def.front;
      if (f === 'freefridge') {
        box(g, w - 0.01, h, d, M_.steel(), 0, h / 2, 0);
        box(g, w - 0.012, 0.004, 0.004, M_.darksteel(), 0, 0.72, d / 2 + 0.001);
        cyl(g, 0.008, 0.5, M_.darksteel(), w / 2 - 0.06, 1.25, d / 2 + 0.03, 0, 0, 12); cyl(g, 0.008, 0.35, M_.darksteel(), w / 2 - 0.06, 0.45, d / 2 + 0.03, 0, 0, 12);
      } else {
        box(g, w, 0.1, d - 0.07, M_.plinth(), 0, 0.05, -0.035);
        box(g, w - 0.002, h - 0.1, d - 0.02, M_.carcass(), 0, 0.1 + (h - 0.1) / 2, -0.01);
        const y0 = 0.1, T = h - 0.1;
        if (f === 'oven2') {
          doors(g, it, w, y0 + 0.3, 0.6, zf, 'upper');
          box(g, w - 0.01, 0.595, 0.02, M_.black(), 0, y0 + 0.6 + 0.3, zf + 0.01); cyl(g, 0.008, w * 0.8, M_.steel(), 0, y0 + 0.6 + 0.53, zf + 0.045, 0, Math.PI / 2, 12);
          box(g, w - 0.01, 0.38, 0.02, M_.black(), 0, y0 + 1.2 + 0.19, zf + 0.01); box(g, w - 0.01, 0.05, 0.021, M_.darksteel(), 0, y0 + 1.2 + 0.355, zf + 0.011);
          doors(g, it, w, y0 + 1.58 + (T - 1.58) / 2, T - 1.58, zf, 'bottom');
        } else if (f === 'fridgefreezer') { doors(g, it, w, y0 + 0.4, 0.8, zf, 'upper'); doors(g, it, w, y0 + 0.8 + (T - 0.8) / 2, T - 0.8, zf, 'bottom'); }
        else if (f === 'appliance') {
          doors(g, it, w, y0 + 0.4, 0.8, zf, 'upper');
          for (let i = 0; i < 11; i++) box(g, w - 0.01, 0.045, 0.02, frontMat(it), 0, y0 + 0.83 + i * 0.05, zf + 0.01);
          doors(g, it, w, y0 + 1.38 + (T - 1.38) / 2, T - 1.38, zf, 'bottom');
        } else { doors(g, it, w, y0 + 0.7, 1.4, zf, 'upper'); doors(g, it, w, y0 + 1.4 + (T - 1.4) / 2, T - 1.4, zf, 'bottom'); }
      }
    } else if (k === 'wall') {
      const y0 = Z0(it) * M;
      box(g, w - 0.002, h, d - 0.02, M_.carcass(), 0, y0 + h / 2, -0.01);
      if (def.front === 'glass') {
        const parts = w <= 0.61 ? [[0, w]] : [[-w / 4, w / 2], [w / 4, w / 2]];
        for (const [x, ww] of parts) {
          const fm = frontMat(it);
          box(g, ww - 0.003, 0.05, 0.019, fm, x, y0 + 0.025, zf + 0.0095); box(g, ww - 0.003, 0.05, 0.019, fm, x, y0 + h - 0.025, zf + 0.0095);
          box(g, 0.05, h, 0.019, fm, x - ww / 2 + 0.026, y0 + h / 2, zf + 0.0095); box(g, 0.05, h, 0.019, fm, x + ww / 2 - 0.026, y0 + h / 2, zf + 0.0095);
          box(g, ww - 0.1, h - 0.1, 0.004, M_.glass(), x, y0 + h / 2, zf + 0.008);
          handle(g, x + (x <= 0 ? ww / 2 - 0.05 : -ww / 2 + 0.05), y0 + 0.1, zf + 0.019, true, 0.12);
        }
        for (const yy of [0.24, 0.47]) box(g, w - 0.03, 0.016, d - 0.05, M_.glass(), 0, y0 + yy, -0.02);
      } else if (def.front === 'run') runDoors(g, it, w, y0 + h / 2, h, zf, 'bottom');
      else if (def.front === 'tambour') {
        // jalusi: smala lameller över hela fronten
        const n = Math.max(4, Math.round(h / 0.045));
        for (let i = 0; i < n; i++) box(g, w - 0.01, h / n - 0.004, 0.018, frontMat(it), 0, y0 + (i + 0.5) * h / n, zf + 0.009);
      } else doors(g, it, w, y0 + h / 2, h, zf, 'bottom');
    } else if (k === 'top') {
      worktop(g, w, d, 0.885, 0, radiiOf(it).map(v => v / 100));
    } else if (k === 'hood') {
      const y0 = Z0(it) * M;
      box(g, w, 0.06, d, M_.steel(), 0, y0 + 0.03, 0);
      box(g, w * 0.55, 0.12, d * 0.6, M_.steel(), 0, y0 + 0.12, -d * 0.2);
      box(g, 0.26, R.room.height * M - y0 - 0.18, 0.25, M_.steel(), 0, (R.room.height * M + y0 + 0.18) / 2, -d / 2 + 0.125);
    } else if (k === 'shelfwall') {
      box(g, w, 0.03, d, surface('wood:oak'), 0, Z0(it) * M, 0);
    } else if (k === 'hob') {
      const y = 0.9 + 0.003;
      box(g, w, 0.006, d, M_.black(), 0, y, 0);
      const zs = def.model === 'bosch' ? [[-0.241, -0.111, 0.105], [-0.241, 0.114, 0.095], [0.241, -0.111, 0.105], [0.241, 0.114, 0.095]] : [[-0.14, -0.12, 0.09], [-0.14, 0.12, 0.08], [0.14, -0.12, 0.08], [0.14, 0.12, 0.09]];
      for (const [x, z, r] of zs) { const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.003, r, 48), mat('ring', () => std('#5c5c5c', 0.4))); ring.rotation.x = -Math.PI / 2; ring.position.set(x, y + 0.0031, z); g.add(ring); }
      if (def.model === 'bosch') { box(g, 0.15, 0.002, d - 0.1, M_.darksteel(), 0, y + 0.003, 0); for (let i = 0; i < 6; i++) box(g, 0.006, 0.003, d - 0.14, M_.black(), -0.0625 + i * 0.025, y + 0.004, 0); }
    } else if (k === 'sink') {
      const y = 0.9 + 0.002, ow = def.model === 'double' ? 0.77 : 0.54, zc = -d / 2 + 0.1 + 0.22;
      box(g, ow, 0.004, 0.44, M_.steel(), 0, y, zc);
      const bowls = def.model === 'double' ? [[-0.195, 0.34], [0.195, 0.34]] : [[0, 0.5]];
      for (const [x, bw] of bowls) { box(g, bw, 0.003, 0.4, mat('bowl', () => std('#7F8285', 0.45, 1)), x, y + 0.002, zc); }
      const mz = -d / 2 + 0.04;
      cyl(g, 0.022, 0.06, M_.steel(), 0, 0.93, mz, 0, 0, 20); cyl(g, 0.012, 0.28, M_.steel(), 0, 1.06, mz, 0, 0, 16);
      cyl(g, 0.011, 0.2, M_.steel(), 0, 1.2, mz + 0.1, Math.PI / 2, 0, 16); cyl(g, 0.012, 0.05, M_.steel(), 0, 1.175, mz + 0.2, 0, 0, 16);
    } else if (k === 'island' && radiiOf(it).some(v => v > 0.5)) {
      // rundad ö: stomme och sockel följer rundningen, lådfronter på den raka delen av framsidan
      const rr = radiiOf(it).map(v => v / 100);
      slab(g, w - 0.08, d - 0.08, rr.map(v => Math.max(0, v - 0.04)), 0, 0.1, M_.plinth());
      slab(g, w - 0.01, d - 0.01, rr.map(v => Math.max(0, v - 0.005)), 0.1, 0.77, frontMat(it));
      const x0 = -w / 2 + rr[3], x1 = w / 2 - rr[2], fw = x1 - x0;
      if (fw > 0.25) {
        const n = Math.max(1, Math.round(fw / 0.6)), cw = fw / n;
        for (let i = 0; i < n; i++) { const x = x0 + cw * (i + 0.5); let y = 0.87; for (const hh of [0.2, 0.27, 0.3]) { box(g, cw - 0.003, hh - 0.003, 0.019, frontMat(it), x, y - hh / 2, d / 2 - 0.0045); handle(g, x, y - Math.min(0.06, hh / 3), d / 2 + 0.005, false, Math.min(0.3, cw * 0.45)); y -= hh; } }
      }
      worktop(g, w + 0.02, d, 0.885, 0.02, rr.map(v => v + 0.01));
    } else if (k === 'island') {
      box(g, w - 0.08, 0.1, d - 0.08, M_.plinth(), 0, 0.05, 0);
      box(g, w - 0.002, 0.77, d - 0.02, M_.carcass(), 0, 0.485, 0);
      const n = Math.max(1, Math.round(w / 0.6)), cw = w / n;
      for (let i = 0; i < n; i++) { const x = -w / 2 + cw * (i + 0.5); let y = 0.87; for (const hh of [0.2, 0.27, 0.3]) { box(g, cw - 0.003, hh - 0.003, 0.019, frontMat(it), x, y - hh / 2, d / 2 - 0.0095); handle(g, x, y - Math.min(0.06, hh / 3), d / 2, false, Math.min(0.3, cw * 0.45)); y -= hh; } }
      box(g, w, 0.77, 0.019, frontMat(it), 0, 0.485, -d / 2 + 0.0095);
      for (const s of [-1, 1]) box(g, 0.019, 0.87, d, frontMat(it), s * (w / 2 - 0.0095), 0.435, 0);
      worktop(g, w + 0.02, d, 0.885, 0.02);
    } else if (k === 'tabletop') {
      box(g, w, 0.03, d, surface(optVal('worktop', V.style.worktop) === 'steel' ? 'wood:oak' : optVal('worktop', V.style.worktop), 0.45), 0, 0.735, 0);
      for (const s of [-1, 1]) box(g, 0.04, 0.72, 0.04, M_.blackmetal(), s * (w / 2 - 0.05), 0.36, d / 2 - 0.06);
    } else if (k === 'table') {
      // skiva med en egen radie i varje hörn: [bak vänster, bak höger, fram höger, fram vänster]
      const rr = radiiOf(it).map(v => v / 100), m = Math.min(w, d) / 2;
      slab(g, w, d, rr, 0.72, 0.03, surface('wood:oak', 0.45));
      if (rr.every(v => v > m * 0.8)) { // runt eller ovalt: en pelarfot
        cyl(g, 0.05, 0.7, surface('wood:oak'), 0, 0.37, 0); cyl(g, Math.min(0.25, m * 0.55), 0.02, surface('wood:oak'), 0, 0.01, 0, 0, 0, 40);
      } else {
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz], i) => {
          const ins = 0.06 + rr[i] * 0.35;
          box(g, 0.045, 0.72, 0.045, surface('wood:oak'), sx * (w / 2 - ins), 0.36, sz * (d / 2 - ins));
        });
      }
    } else if (k === 'roundtable') {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, 0.03, 64), surface('wood:oak', 0.45)); t.position.y = 0.735; t.castShadow = t.receiveShadow = true; g.add(t);
      cyl(g, 0.05, 0.7, surface('wood:oak'), 0, 0.37, 0); cyl(g, 0.25, 0.02, surface('wood:oak'), 0, 0.01, 0, 0, 0, 40);
    } else if (k === 'chair') {
      box(g, 0.42, 0.03, 0.42, surface('wood:oak'), 0, 0.45, 0.01);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.03, 0.45, 0.03, surface('wood:oak'), sx * 0.18, 0.225, sz * 0.18);
      box(g, 0.4, 0.2, 0.025, surface('wood:oak'), 0, 0.75, -0.19); for (const sx of [-1, 1]) box(g, 0.03, 0.4, 0.03, surface('wood:oak'), sx * 0.18, 0.65, -0.19);
    } else if (k === 'stool') {
      cyl(g, 0.18, 0.04, M_.seat(), 0, 0.73, 0, 0, 0, 32);
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.785; cyl(g, 0.012, 0.72, M_.blackmetal(), Math.cos(a) * 0.14, 0.36, Math.sin(a) * 0.14, 0, 0, 8); }
    } else if (k === 'bench') {
      box(g, w, 0.38, d, frontMat(it), 0, 0.19, 0);
      box(g, w - 0.02, 0.08, d - 0.04, M_.fabric(), 0, 0.42, 0.01);
      box(g, w - 0.04, 0.4, 0.1, M_.fabric(), 0, 0.66, -d / 2 + 0.07);
    } else if (k === 'partition') {
      box(g, w, R.room.height * M, d, wallMat(), 0, R.room.height * M / 2, 0);
    } else if (k === 'door') {
      const leaf = new THREE.Group(); leaf.position.set(-w / 2, 0, 0); leaf.rotation.y = it.open === false ? 0 : -Math.PI * 0.42; g.add(leaf);
      box(leaf, w - 0.01, 2.08, 0.04, M_.white(), w / 2, 1.04, 0); handle(leaf, w - 0.08, 1.05, 0.02, false, 0.12);
    } else if (k === 'shelf') {
      const sm = surface('wood:oak');
      for (const s of [-1, 1]) box(g, 0.018, h, d, M_.white(), s * (w / 2 - 0.009), h / 2, 0);
      for (let i = 0; i < 6; i++) box(g, w - 0.036, 0.02, d - 0.01, sm, 0, 0.12 + i * 0.38, 0);
      // lite förråd
      rnd = 41;
      for (let i = 1; i < 5; i++) for (let x = -w / 2 + 0.06; x < w / 2 - 0.08; x += 0.09 + rand() * 0.06) {
        const hh = 0.1 + rand() * 0.14, c = ['#C9B08A', '#E8E2D4', '#9AA58E', '#B5654A', '#E7D7B0'][Math.floor(rand() * 5)];
        cyl(g, 0.035, hh, mat('jar' + c, () => std(c, 0.5)), x, 0.13 + i * 0.38 + hh / 2, 0, 0, 0, 16);
      }
    } else if (k === 'radiator') {
      const y0 = Z0(it) * M;
      for (let i = 0; i < Math.floor(w / 0.05); i++) box(g, 0.035, h, 0.09, M_.white(), -w / 2 + 0.025 + i * 0.05, y0 + h / 2, 0.0);
      box(g, w, 0.02, 0.1, M_.white(), 0, y0 + h, 0);
    }
    g.position.set(it.x * M, 0, it.y * M); g.rotation.y = -rad(it.rot || 0);
    g.traverse(o => { if (o.isMesh) o.userData.id = it.id; });
    return g;
  }
  const wallMat = () => surface(optVal('wall', V.style.wall), 0.85);

  // ----- rummet -----
  const roomG = new THREE.Group(), itemsG = new THREE.Group(), lightG = new THREE.Group();
  scene.add(roomG, itemsG, lightG);
  let ceiling = null;
  function planeFromPoly(P, material, y) {
    const sh = new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x * M, z * M)));
    const geo = new THREE.ShapeGeometry(sh);
    const m = material.map?.userData.meters || 1, uv = geo.attributes.uv, pos = geo.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / m, pos.getY(i) / m);
    const mesh = new THREE.Mesh(geo, material); mesh.rotation.x = Math.PI / 2; mesh.position.y = y; mesh.receiveShadow = true;
    return mesh;
  }
  function buildRoom() {
    roomG.clear();
    const ROOM = R.room, Hm = ROOM.height * M;
    for (const P of ROOM.walls) {
      const s = new THREE.Shape(P.map(([x, y]) => new THREE.Vector2(x * M, y * M)));
      const geo = new THREE.ExtrudeGeometry(s, {depth: Hm, bevelEnabled: false});
      const m = new THREE.Mesh(geo, wallMat()); m.rotation.x = Math.PI / 2; m.position.y = Hm; m.castShadow = m.receiveShadow = true; roomG.add(m);
    }
    const [bx, by, bw, bh] = ROOM.box, pad = 300;
    const fspec = optVal('floor', V.style.floor);
    const fm = surface(fspec, 0.5);
    const fw = (bw + pad * 2) * M, fh = (bh + pad * 2) * M;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), fm);
    const uv = floor.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * fw / (fm.map?.userData.meters || 1), uv.getY(i) * fh / (fm.map?.userData.meters || 1));
    floor.rotation.x = -Math.PI / 2; floor.position.set((bx + bw / 2) * M, 0, (by + bh / 2) * M); floor.receiveShadow = true; roomG.add(floor);
    for (const a of ROOM.areas || []) {
      if (a.kind === 'tile') roomG.add(planeFromPoly(a.poly, surface(a.surface || 'tile:#E9E8E4:#BDBBB5:20', 0.3), 0.002));
      if (a.kind === 'stair') roomG.add(planeFromPoly(a.poly, mat('stair', () => std('#6b5a48', 0.7, 0, {side: THREE.DoubleSide})), 0.003));
    }
    for (const b of ROOM.blocks || []) {
      const [x, y, w, h] = b.rect;
      if (b.kind === 'toilet') box(roomG, w * M, 0.36, h * M, M_.white(), (x + w / 2) * M, 0.4, (y + h / 2) * M);
      else box(roomG, w * M, (b.h || 120) * M, h * M, wallMat(), (x + w / 2) * M, (b.h || 120) * M / 2, (y + h / 2) * M);
    }
    ceiling = new THREE.Mesh(new THREE.PlaneGeometry(bw * M, bh * M), M_.white()); ceiling.rotation.x = Math.PI / 2; ceiling.position.set((bx + bw / 2) * M, Hm, (by + bh / 2) * M); roomG.add(ceiling);
    // fönster
    for (const w of ROOM.windows) {
      const sill = (V.sills[w.id] ?? w.sill) * M, head = Math.min(w.head * M, Hm - 0.02), cx = (w.x + w.w / 2) * M, cz = (w.y + w.h / 2) * M, ww = w.w * M, wd = w.h * M;
      if (sill > 0.001) box(roomG, ww, sill, wd, wallMat(), cx, sill / 2, cz);
      box(roomG, ww, Hm - head, wd, wallMat(), cx, (Hm + head) / 2, cz);
      const vert = w.w < w.h, len = vert ? wd : ww;
      const fr = (a, b, c, x, y, z) => box(roomG, a, b, c, M_.white(), x, y, z);
      if (vert) { fr(0.06, head - sill, 0.06, cx, (sill + head) / 2, w.y * M + 0.03); fr(0.06, head - sill, 0.06, cx, (sill + head) / 2, (w.y + w.h) * M - 0.03); fr(0.06, head - sill, 0.05, cx, (sill + head) / 2, cz); fr(0.06, 0.06, len, cx, sill + 0.03, cz); fr(0.06, 0.06, len, cx, head - 0.03, cz);
        const gl = new THREE.Mesh(new THREE.BoxGeometry(0.008, head - sill - 0.1, len - 0.1), M_.glass()); gl.position.set(cx, (sill + head) / 2, cz); gl.userData.pane = true; roomG.add(gl);
        if (sill > 0.05) box(roomG, 0.24, 0.025, len + 0.06, surface('#F2F1EE', 0.3), (w.inner === 'e' ? (w.x + w.w) * M + 0.02 : w.x * M - 0.02), sill + 0.0125, cz);
      } else { fr(0.06, head - sill, 0.06, w.x * M + 0.03, (sill + head) / 2, cz); fr(0.06, head - sill, 0.06, (w.x + w.w) * M - 0.03, (sill + head) / 2, cz); fr(0.05, head - sill, 0.06, cx, (sill + head) / 2, cz); fr(len, 0.06, 0.06, cx, sill + 0.03, cz); fr(len, 0.06, 0.06, cx, head - 0.03, cz);
        const gl = new THREE.Mesh(new THREE.BoxGeometry(len - 0.1, head - sill - 0.1, 0.008), M_.glass()); gl.position.set(cx, (sill + head) / 2, cz); gl.userData.pane = true; roomG.add(gl);
        if (sill > 0.05) box(roomG, len + 0.06, 0.025, 0.24, surface('#F2F1EE', 0.3), cx, sill + 0.0125, (w.inner === 's' ? (w.y + w.h) * M + 0.02 : w.y * M - 0.02));
      }
    }
    for (const o of ROOM.openings) {
      const head = Math.min(o.head * M, Hm);
      if (Hm - head > 0.005) box(roomG, o.w * M, Hm - head, o.h * M, wallMat(), (o.x + o.w / 2) * M, (Hm + head) / 2, (o.y + o.h / 2) * M);
      if (o.exterior) box(roomG, (o.w < o.h ? 0.05 : o.w * M - 0.02), head, (o.w < o.h ? o.h * M - 0.02 : 0.05), mat('outdoor', () => std('#3D4A44', 0.5)), (o.x + o.w / 2) * M, head / 2, (o.y + o.h / 2) * M);
      if (o.swing && o.closed) {
        // stängd: bladet fyller öppningen
        box(roomG, (o.w < o.h ? 0.04 : o.w * M - 0.01), head - 0.01, (o.w < o.h ? o.h * M - 0.01 : 0.04), M_.white(), (o.x + o.w / 2) * M, head / 2, (o.y + o.h / 2) * M);
      } else if (o.swing) {
        // dörrbladet står öppet, vinkelrätt mot väggen, in i rummet
        const s = o.swing, hx = s.flip ? s.hinge[0] + s.dir[0] * s.w : s.hinge[0], hz = s.flip ? s.hinge[1] + s.dir[1] * s.w : s.hinge[1];
        const lw = s.w - 4, cx = hx + s.into[0] * (lw / 2 + 2), cz = hz + s.into[1] * (lw / 2 + 2);
        const along = Math.abs(s.into[0]) > 0.5;
        box(roomG, (along ? lw : 4) * M, head - 0.01, (along ? 4 : lw) * M, M_.white(), cx * M, head / 2, cz * M);
      }
    }
  }
  function wallBacked(it) {
    const p = toWorld(it, 0, -D(it) / 2 + 0.5), {uy} = axes(it);
    return rayDist(p, [-uy[0], -uy[1]], R.segs) < 2.5;
  }
  function buildItems() {
    itemsG.clear();
    for (const it of V.items) itemsG.add(buildItem(it));
    // stänkskydd bakom bänkar mot vägg
    const sp = optVal('splash', V.style.splash);
    if (sp !== 'wall') {
      const smat = sp === 'worktop' ? surface(optVal('worktop', V.style.worktop), 0.3) : surface(sp, 0.25);
      for (const it of V.items) {
        if (kindOf(it) !== 'base' || !wallBacked(it)) continue;
        const g = new THREE.Group(); g.position.set(it.x * M, 0, it.y * M); g.rotation.y = -rad(it.rot || 0);
        box(g, W(it) * M, 0.6, 0.008, smat, 0, 1.2, -D(it) * M / 2 + 0.004); itemsG.add(g);
      }
    }
  }
  // ----- rummets mått -----
  function kitchenBox() {
    const K = R.room.kitchen; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of K) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return [x0, y0, x1 - x0, y1 - y0];
  }
  // taklampor i ett rutnät, ungefär var 120:e cm, bara där rummet finns
  function lampSpots() {
    const [x, y, w, h] = kitchenBox(), nx = Math.max(1, Math.round(w / 140)), ny = Math.max(1, Math.round(h / 140)), out = [];
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const p = [x + w * (i + 0.5) / nx, y + h * (j + 0.5) / ny];
      if (pointInPoly(p, R.room.kitchen)) out.push([p[0] * M, p[1] * M]);
    }
    return out.slice(0, 12);
  }
  // ----- ljus -----
  let sun, hemi, sky, lamps = [];
  const LIGHTS = {
    dag: {sky: ['#9ec4ec', '#d8d4cc'], env: 1.0, sun: 3.2, lamps: 0, exp: 1.0},
    mulet: {sky: ['#d8dde2', '#bdbab3'], env: 1.6, sun: 0, lamps: 0, exp: 1.15},
    kvall: {sky: ['#1b2840', '#3a352f'], env: 0.25, sun: 0, lamps: 9, exp: 1.1},
  };
  let lightMode = 'dag';
  function buildLights() {
    lightG.clear(); lamps = [];
    const L = LIGHTS[lightMode];
    hemi = new THREE.HemisphereLight(L.sky[0], L.sky[1], L.env * 0.6); lightG.add(hemi);
    sun = new THREE.DirectionalLight('#fff3df', L.sun);
    const [kx, ky, kw, kh] = kitchenBox(), CX = (kx + kw / 2) * M, CZ = (ky + kh / 2) * M, ext = Math.max(kw, kh) * M / 2 + 2;
    sun.position.set(CX - 3, 6, CZ + 8); sun.target.position.set(CX, 0, CZ); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, {left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 30}); sun.shadow.bias = -0.0005;
    // Med "Sol och skugga" på står solen där den står vid vald månad och klocktid.
    const S = sunState();
    if (S.on && lightMode === 'dag') {
      const dist = 14, c = Math.cos(S.alt);
      sun.position.set(CX + S.toSun[0] * dist * c, Math.max(0.2, dist * Math.sin(S.alt)), CZ + S.toSun[1] * dist * c);
      if (S.alt <= 0) sun.intensity = 0;
    }
    lightG.add(sun, sun.target); sun.visible = L.sun > 0 && sun.intensity > 0;
    for (const [x, z] of lampSpots()) {
      const l = new THREE.RectAreaLight('#ffe2bd', L.lamps, 0.35, 0.35); l.position.set(x, R.room.height * M - 0.02, z); l.lookAt(x, 0, z); l.visible = L.lamps > 0; lightG.add(l); lamps.push(l);
    }
    if (!sky) { sky = null; }
    renderer.toneMappingExposure = L.exp * expo;
    scene.background = new THREE.Color(L.sky[0]);
    scene.environment = roomEnv; scene.environmentIntensity = L.env * 0.5;
  }
  let expo = 1;

  // ----- kameror -----
  // Kameror räknas fram ur rummet: översikt, in genom varje öppning, från fönstret och från hörnet.
  let VIEWS = {};
  function makeViews() {
    const [x, y, w, h] = kitchenBox(), cx = (x + w / 2) * M, cz = (y + h / 2) * M, d = Math.max(w, h) * M;
    const V2 = {over: {name: 'Översikt', pos: [cx + 0.6 * d, 1.2 * d + 1, cz + 0.95 * d], tgt: [cx, 0.6, cz], ceil: false}};
    const K = R.room.kitchen;
    const inward = (o) => {
      const c = [o.x + o.w / 2, o.y + o.h / 2], vert = o.w < o.h;
      for (const s of [1, -1]) {
        const n = vert ? [s, 0] : [0, s];
        if (pointInPoly([c[0] + n[0] * 40, c[1] + n[1] * 40], K) && !pointInPoly([c[0] - n[0] * 40, c[1] - n[1] * 40], K)) return {c, n};
      }
      return null;
    };
    let k = 0;
    for (const o of R.room.openings) {
      const q = inward(o); if (!q || k >= 3) continue;
      V2['o' + k++] = {name: 'Från ' + o.name.toLowerCase(), pos: [(q.c[0] - q.n[0] * 70) * M, 1.6, (q.c[1] - q.n[1] * 70) * M], tgt: [cx, 1.1, cz], ceil: true};
    }
    const win = [...R.room.windows].map(o => ({o, q: inward(o)})).filter(v => v.q).sort((a, b) => Math.max(b.o.w, b.o.h) - Math.max(a.o.w, a.o.h))[0];
    if (win) { const {q} = win; V2.fonster = {name: 'Från fönstret', pos: [(q.c[0] + q.n[0] * 45) * M, 1.6, (q.c[1] + q.n[1] * 45) * M], tgt: [(q.c[0] + q.n[0] * 400) * M, 1.0, (q.c[1] + q.n[1] * 400) * M], ceil: true}; }
    // hörnet längst bort från första öppningen (eller nordväst)
    const ref = V2.o0 ? [V2.o0.pos[0] / M, V2.o0.pos[2] / M] : [x, y];
    const corners = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].filter(p => pointInPoly([p[0] + Math.sign(cx / M - p[0]) * 40, p[1] + Math.sign(cz / M - p[1]) * 40], K));
    const far = corners.sort((a, b) => Math.hypot(b[0] - ref[0], b[1] - ref[1]) - Math.hypot(a[0] - ref[0], a[1] - ref[1]))[0];
    if (far) V2.horn = {name: 'Från hörnet', pos: [(far[0] + Math.sign(cx / M - far[0]) * 35) * M, 1.6, (far[1] + Math.sign(cz / M - far[1]) * 35) * M], tgt: [cx, 1.0, cz], ceil: true};
    VIEWS = V2;
    $('cams').innerHTML = Object.entries(VIEWS).map(([k, v]) => `<button class="z-tool" data-cam="${k}">${v.name}</button>`).join('');
  }
  let curView = 'over';
  function goView(k) {
    if (!VIEWS[k]) k = 'over';
    curView = k; const v = VIEWS[k];
    camera.position.set(...v.pos); controls.target.set(...v.tgt); controls.update();
    ceiling.visible = v.ceil; markPT();
    for (const b of document.querySelectorAll('[data-cam]')) b.setAttribute('aria-pressed', b.dataset.cam === k);
  }
  $('cams').addEventListener('click', e => { const b = e.target.closest('[data-cam]'); if (b) goView(b.dataset.cam); });

  // ----- loop -----
  let visible = false, dirty = true, raf = 0, ptOn = false, pt = null, ptDirty = true;
  function resize() {
    const r = host.getBoundingClientRect(); if (!r.width) return;
    renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
    if (pt) pt.updateCamera();
  }
  new ResizeObserver(resize).observe(host);
  let roomKey = '';
  function rebuild() {
    buildRoom(); buildItems(); buildLights(); dirty = false; ptDirty = true;
    const key = JSON.stringify(R.room.kitchen) + R.room.openings.length + R.room.windows.length;
    if (key !== roomKey) { roomKey = key; makeViews(); goView(curView); }
  }
  function loop() {
    raf = requestAnimationFrame(loop);
    if (!visible) return;
    if (dirty) { rebuild(); if (ptOn) stopPT(); }
    controls.update();
    if (ptOn && pt) {
      pt.renderSample();
      const n = Math.floor(pt.samples);
      $('v3-status').textContent = pt.isCompiling ? 'Kompilerar shaders…' : `Renderar · ${n} / ${target} sampel`;
      if (n >= target) { $('v3-status').textContent = `Klar · ${n} sampel`; pt.pausePathTracing = true; }
    } else renderer.render(scene, camera);
  }
  controls.addEventListener('change', () => { if (pt && ptOn) { pt.updateCamera(); pt.pausePathTracing = false; } });
  function markPT() { if (pt && ptOn) { pt.updateCamera(); pt.pausePathTracing = false; } }

  // ----- path tracing -----
  let target = 500;
  async function startPT() {
    $('v3-status').textContent = 'Laddar path tracer…';
    if (!PT) { try { PT = await import('three-gpu-pathtracer'); } catch (e) { $('v3-status').textContent = 'Path tracern kunde inte laddas: ' + e.message; return; } }
    if (dirty) rebuild();
    if (!pt) {
      pt = new PT.WebGLPathTracer(renderer);
      pt.tiles.set(2, 2); pt.minSamples = 1; pt.renderDelay = 0; pt.fadeDuration = 300; pt.dynamicLowRes = true;
      try {
        const {FullScreenQuad} = await import('three/addons/postprocessing/Pass.js');
        const dm = new PT.DenoiseMaterial({transparent: false});
        dm.uniforms.sigma.value = 2.5; dm.uniforms.kSigma.value = 1.0; dm.uniforms.threshold.value = 0.08;
        const dq = new FullScreenQuad(dm);
        pt.renderToCanvasCallback = (target, r, quad) => {
          const ac = r.autoClear; r.autoClear = false;
          if ($('pt-dn').checked) { dm.uniforms.map.value = quad.material.map; dm.uniforms.opacity.value = quad.material.opacity ?? 1; dq.render(r); }
          else quad.render(r);
          r.autoClear = ac;
        };
      } catch (e) { /* utan brusreducering */ }
    }
    const q = $('pt-q').value; target = {fast: 150, normal: 500, hog: 1500}[q];
    pt.renderScale = {fast: 0.5, normal: 0.75, hog: 1}[q];
    pt.bounces = q === 'fast' ? 4 : 7; pt.transmissiveBounces = 6; pt.filterGlossyFactor = 0.5; pt.multipleImportanceSampling = true;
    const L = LIGHTS[lightMode];
    const grad = new PT.GradientEquirectTexture(); grad.topColor.set(L.sky[0]); grad.bottomColor.set(L.sky[1]); grad.exponent = 2; grad.update();
    scene.environment = grad; scene.background = grad; scene.environmentIntensity = L.env; scene.backgroundIntensity = 1;
    hemi.visible = false;
    roomG.traverse(o => { if (o.userData.pane) o.visible = false; }); // fönsterglaset släpper in ljuset direkt
    for (const l of lamps) l.intensity = L.lamps * 1.6;
    $('v3-status').textContent = 'Bygger scenen…';
    await new Promise(r => setTimeout(r, 50));
    try { pt.setScene(scene, camera); } catch (e) { $('v3-status').textContent = 'Kunde inte bygga scenen: ' + e.message; stopPT(); return; }
    pt.pausePathTracing = false; ptOn = true; ptDirty = false;
    document.body.classList.add('pt');
  }
  function stopPT() {
    ptOn = false; document.body.classList.remove('pt');
    if (pt) pt.pausePathTracing = true;
    roomG.traverse(o => { if (o.userData.pane) o.visible = true; });
    buildLights(); $('v3-status').textContent = '';
  }
  $('pt-go').addEventListener('click', () => ptOn ? stopPT() : startPT());
  $('pt-light').addEventListener('change', e => { lightMode = e.target.value; const was = ptOn; if (was) stopPT(); buildLights(); if (was) startPT(); });
  $('pt-exp').addEventListener('input', e => { expo = +e.target.value; renderer.toneMappingExposure = LIGHTS[lightMode].exp * expo; if (pt && ptOn) pt.reset?.(); });
  $('pt-save').addEventListener('click', async () => {
    const blob = await new Promise(r => renderer.domElement.toBlob(r, 'image/png'));
    if (!blob) return toast('Ingen bild att spara');
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = `chopper-${(V.name || 'variant').replace(/[^\wåäöÅÄÖ -]/g, '').trim() || 'kok'}.png`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  });
  // klicka i 3D för att välja
  const ray = new THREE.Raycaster(); let downAt = null;
  renderer.domElement.addEventListener('pointerdown', e => downAt = [e.clientX, e.clientY]);
  renderer.domElement.addEventListener('pointerup', e => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4) return;
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), camera);
    const hit = ray.intersectObjects(itemsG.children, true).find(h => h.object.userData.id);
    selectItem(hit ? hit.object.userData.id : null);
  });

  window.K3D = {
    dispose() { cancelAnimationFrame(raf); renderer.dispose(); renderer.domElement.remove(); window.K3D = null; },
    sceneDirty() { dirty = true; },
    show() { visible = true; document.body.classList.remove('pt'); resize(); dirty = true; },
    hide() { visible = false; if (ptOn) stopPT(); },
  };
  rebuild();
  K3D.show(); loop();
  $('v3-status').textContent = '';
}
