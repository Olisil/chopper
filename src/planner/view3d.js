// 3D view and photoreal path tracing (three.js + three-gpu-pathtracer). Loaded on demand.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib as RectLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { STYLE_OPTIONS } from './catalog.js';
import { resolveFront, handleOf, worktopOf, lightSpots } from './fronts.js';
import { HANDLE_LOOK } from './assortment.js';
import polygonClipping from 'polygon-clipping';
import { R, pointInPoly } from './room.js';
import { rad, defOf, W, D, H, Z0, kindOf, axes, toWorld, rayDist, radiiOf, footprint } from './core.js';
import { kitchenVR } from '../vr/kitchen.js';
import { vrSupported } from '../vr/kit.js';
import { V, $, toast, selectItem, sunState, selId, selList, edit3D, arrowCursor } from './app.js';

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
    const base = {walnut: [96, 66, 46], ash: [214, 192, 156], ashwhite: [228, 218, 198], oakdark: [118, 86, 58], oakwhite: [220, 204, 176], oakraw: [206, 188, 158], oakblack: [52, 45, 40]}[kind] || [196, 160, 118];
    return canvasTex('wood' + kind, 512, (g, s) => {
      rnd = kind === 'walnut' ? 7 : kind.length + 3;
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
  // fiskben: plankor n gånger så långa som breda, i trappsteg; mönstret upprepas var 2n:e plankbredd
  function herringTex(light) {
    const n = 6, P = 2 * n;
    return canvasTex('herring' + (light ? 'L' : ''), 1536, (g, s) => {
      rnd = light ? 53 : 47; const u = s / P;
      g.fillStyle = '#5a4430'; g.fillRect(0, 0, s, s);
      const plank = (x, y, w, h) => {
        const tone = (light ? 205 : 172) + rand() * 34;
        g.fillStyle = light ? `rgb(${tone},${tone * 0.86},${tone * 0.68})` : `rgb(${tone},${tone * 0.79},${tone * 0.56})`;
        g.fillRect(x + 1, y + 1, w - 2, h - 2);
        const horiz = w > h;
        for (let i = 0; i < 14; i++) {
          g.strokeStyle = `rgba(80,50,20,${0.03 + rand() * 0.07})`; g.lineWidth = 0.8 + rand() * 1.6; g.beginPath();
          if (horiz) { const yy = y + 2 + rand() * (h - 4); g.moveTo(x + 2, yy); g.lineTo(x + w - 2, yy + (rand() - 0.5) * 3); }
          else { const xx = x + 2 + rand() * (w - 4); g.moveTo(xx, y + 2); g.lineTo(xx + (rand() - 0.5) * 3, y + h - 2); }
          g.stroke();
        }
      };
      // H(k) = [k, k+n) × [k, k+1), V(k) = [k-n-1, k-n) × [k-n, k), och kopior var P:e steg i x
      for (let m = -2; m <= 2; m++) for (let k = -P; k < 2 * P; k++) {
        const hx = (k - P * m) * u, hy = k * u, vx = (k - n - 1 - P * m) * u, vy = (k - n) * u;
        for (const [ox, oy] of [[0, 0], [0, s], [0, -s], [s, 0], [-s, 0]]) {
          if (hx + ox < s && hx + ox + n * u > 0 && hy + oy < s && hy + oy + u > 0) plank(hx + ox, hy + oy, n * u, u);
          if (vx + ox < s && vx + ox + u > 0 && vy + oy < s && vy + oy + n * u > 0) plank(vx + ox, vy + oy, u, n * u);
        }
      }
    }, 0.84);
  }
  // kortklippt gräs utanför huset (förenklat): grön botten med små strån i olika toner
  const grassTex = () => canvasTex('grass', 512, (g, s) => {
    rnd = 61; g.fillStyle = '#5f8a3c'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 9000; i++) {
      const x = rand() * s, y = rand() * s, l = 2 + rand() * 5, tone = rand();
      g.strokeStyle = tone < 0.4 ? 'rgba(58,94,34,.55)' : tone < 0.8 ? 'rgba(120,160,72,.45)' : 'rgba(160,190,100,.35)';
      g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rand() - 0.5) * 2, y - l); g.stroke();
    }
  }, 0.8);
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
      if (spec === 'floor:herring' || spec === 'floor:herring-light') {
        const t = herringTex(spec.endsWith('light')).clone(); t.needsUpdate = true; t.center.set(0.5, 0.5); t.rotation = Math.PI / 4;
        t.userData.meters = 0.84; return std('#ffffff', 0.5, 0, {map: t});
      }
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
    chrome: () => mat('chrome', () => std('#E6E8EA', 0.08, 1)),
    oak: () => mat('oakh', () => std('#B8915F', 0.55)),
    leather: () => mat('leather', () => std('#8A5A33', 0.7)),
    ceramic: () => mat('ceramic', () => std('#FAFAF7', 0.12)),
    quartz: () => mat('quartz', () => std('#2A2A29', 0.35)),
    quartzgrey: () => mat('quartzg', () => std('#5A5957', 0.35)),
    glass: () => mat('glass', () => new THREE.MeshPhysicalMaterial({color: '#ffffff', roughness: 0.02, metalness: 0, transmission: 1, thickness: 0.006, ior: 1.5, transparent: true, opacity: 0.25})),
    fabric: () => mat('fabric', () => std('#7A7F76', 0.95)),
    seat: () => mat('seat', () => std('#B9A88E', 0.8)),
  };
  // luckornas färg: en ur listan, en egen färg (för hela köket eller ett skåp), med matt, halvmatt eller blank yta
  const FINISH = {matt: 0.78, halvmatt: 0.42, blank: 0.12};
  // tillverkarens lucka, färg och yta för just det här objektet (eller köket som helhet)
  const frontSpec = it => resolveFront(it, V.style).spec;
  function frontMat(it) {
    const r = resolveFront(it, V.style), spec = r.spec, fin = r.finish;
    if (spec === 'steel') return M_.steel();
    if (!spec.startsWith('#')) return surface(spec, 0.45);
    if (fin === 'blank') return mat('fb' + spec, () => new THREE.MeshPhysicalMaterial({color: spec, roughness: 0.14, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04}));
    return surface(spec, FINISH[fin] ?? 0.78);
  }
  // en lucka eller lådfront i vald stil: slät, shaker (ram med nedsänkt spegel), smal shaker, spegeldörr eller spårad
  function frontPanel(par, it, w, h, t, x, y, zc) {
    const m = frontMat(it), st = resolveFront(it, V.style).style || 'slat';
    if (st === 'slat' || w < 0.12 || h < 0.09) return box(par, w, h, t, m, x, y, zc);
    // fräsningar i en slät front: plankor, en linje runt om, rutmönster eller gyllene snittet
    if (['plank', 'linje', 'rutor', 'golden'].includes(st)) {
      box(par, w, h, t, m, x, y, zc);
      const base = frontSpec(it), gm = base.startsWith('#') ? mat('groove' + base, () => std(new THREE.Color(base).multiplyScalar(0.7), 0.85)) : mat('grooveDark', () => std('#00000055', 0.8, 0, {transparent: true, opacity: 0.25}));
      const z = zc + t / 2 + 0.0006, gv = (xx, hh, yy = y) => box(par, 0.004, hh, 0.002, gm, xx, yy, z), gh = (yy, ww, xx = x) => box(par, ww, 0.004, 0.002, gm, xx, yy, z);
      if (st === 'plank') { const n = Math.max(2, Math.round(w / 0.1)); for (let i = 1; i < n; i++) gv(x - w / 2 + w * i / n, h - 0.002); }
      else if (st === 'linje') { const i = Math.min(0.05, w * 0.12, h * 0.15), iw = w - 2 * i, ih = h - 2 * i; gh(y + ih / 2, iw); gh(y - ih / 2, iw); gv(x - iw / 2, ih); gv(x + iw / 2, ih); }
      else if (st === 'rutor') { const nx = Math.max(1, Math.round(w / 0.2)), ny = Math.max(1, Math.round(h / 0.2)); for (let i = 1; i < nx; i++) gv(x - w / 2 + w * i / nx, h - 0.002); for (let j = 1; j < ny; j++) gh(y - h / 2 + h * j / ny, w - 0.002); }
      else { const gx = x - w / 2 + w * 0.382, gy = y - h / 2 + h * 0.618; gv(gx, h - 0.002); gh(gy, w * 0.618 - 0.002, gx + w * 0.309); }
      return;
    }
    if (st === 'spar') {
      box(par, w, h, t, m, x, y, zc);
      const base = frontSpec(it), gm = base.startsWith('#') ? mat('groove' + base, () => std(new THREE.Color(base).multiplyScalar(0.72), 0.8)) : mat('grooveDark', () => std('#00000055', 0.8, 0, {transparent: true, opacity: 0.25}));
      const n = Math.max(2, Math.round(w / 0.035));
      for (let i = 1; i < n; i++) box(par, 0.004, h - 0.002, 0.002, gm, x - w / 2 + w * i / n, y, zc + t / 2 + 0.0006);
      return;
    }
    const r = st === 'shakersmal' ? Math.min(0.035, w * 0.12, h * 0.2) : Math.min(0.07, w * 0.16, h * 0.22);
    box(par, w, h, t * 0.5, m, x, y, zc - t * 0.25);
    box(par, w, r, t, m, x, y + h / 2 - r / 2, zc); box(par, w, r, t, m, x, y - h / 2 + r / 2, zc);
    box(par, r, h - 2 * r, t, m, x - w / 2 + r / 2, y, zc); box(par, r, h - 2 * r, t, m, x + w / 2 - r / 2, y, zc);
    // skuggfog längs ramens insida, så att spegeln syns även utan skarpa skuggor
    const base = frontSpec(it), sm = base.startsWith('#') ? mat('shade' + base, () => std(new THREE.Color(base).multiplyScalar(0.62), 0.85)) : mat('shadeDark', () => std('#000000', 0.9, 0, {transparent: true, opacity: 0.18}));
    const iw = w - 2 * r, ih = h - 2 * r, zf = zc + 0.0006;
    box(par, iw, 0.004, 0.001, sm, x, y + ih / 2 - 0.002, zf); box(par, 0.004, ih, 0.001, sm, x - iw / 2 + 0.002, y, zf);
    box(par, iw, 0.002, 0.001, sm, x, y - ih / 2 + 0.001, zf); box(par, 0.002, ih, 0.001, sm, x + iw / 2 - 0.001, y, zf);
    if (st === 'spegel' && w - 2 * r > 0.08 && h - 2 * r > 0.08) {
      box(par, w - 2 * r - 0.02, h - 2 * r - 0.02, t * 0.85, m, x, y, zc - t * 0.075);
      box(par, w - 2 * r - 0.06, h - 2 * r - 0.06, t, m, x, y, zc);
    }
  }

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
  let knobGeo = null;
  const finMat = f => ({steel: M_.steel, black: M_.blackmetal, brass: M_.brass, chrome: M_.chrome, oak: M_.oak, white: M_.white, leather: M_.leather}[f] || M_.steel)();
  function handle(g, x, y, z, vertical, len = 0.16) {
    const hs = handleOf(curItem, V.style), look = HANDLE_LOOK[hs] || {shape: 'bar', fin: 'steel'};
    if (look.shape === 'none') return;
    // grepplisten håller sig inom fronten: lika lång som handtaget hade varit
    if (look.shape === 'edge') { box(g, vertical ? 0.012 : Math.max(0.1, Math.min(len * 2, 0.6)), vertical ? Math.min(0.25, len) : 0.012, 0.004, M_.blackmetal(), x, y, z + 0.002); return; }
    const km = finMat(look.fin);
    if (look.shape === 'knob') { // rund knopp på en kort hals
      const r = Math.max(0.009, Math.min(0.02, (look.len || 2.9) / 200));
      cyl(g, 0.0055, 0.02, km, x, y, z + 0.01, Math.PI / 2, 0, 12);
      const b = new THREE.Mesh(knobGeo ||= new THREE.SphereGeometry(0.0145, 20, 14), km); b.scale.set(r / 0.0145, r / 0.0145, 0.85 * r / 0.0145); b.position.set(x, y, z + 0.016 + r); b.castShadow = true; g.add(b);
      return;
    }
    if (look.shape === 'cup') { const w = (look.len || 9) / 100; box(g, vertical ? 0.02 : w, vertical ? w : 0.02, 0.018, km, x, y, z + 0.009); return; }
    if (look.shape === 'leather') { box(g, vertical ? 0.004 : 0.022, vertical ? 0.065 : 0.004, 0.03, km, x, y, z + 0.015); return; }
    const m = km;
    const L = look.len ? Math.min(look.len / 100, vertical ? 0.36 : 0.4) : vertical ? Math.min(len, 0.3) : Math.min(len, 0.4);
    cyl(g, look.fin === 'oak' ? 0.009 : 0.006, L, m, x, y, z + 0.032, vertical ? 0 : 0, vertical ? 0 : Math.PI / 2, 12);
    for (const s of [-1, 1]) cyl(g, 0.004, 0.032, m, vertical ? x : x + s * L * 0.42, vertical ? y + s * L * 0.42 : y, z + 0.016, Math.PI / 2, 0, 8);
  }

  // ----- diskhoar, blandare och lampor ur det större sortimentet -----
  function ikeaSink(g, def, w, d) {
    const y = 0.9 + 0.002, m = M_[def.mat] ? M_[def.mat]() : M_.steel(), bowlM = def.mat === 'steel' ? mat('bowl', () => std('#7F8285', 0.45, 1)) : m;
    if (def.round) { cyl(g, w / 2, 0.004, m, 0, y, 0, 0, 0, 40); cyl(g, w / 2 - 0.03, 0.003, bowlM, 0, y + 0.002, 0, 0, 0, 40); return; }
    box(g, w, 0.004, d, m, 0, y, 0);
    const bw = def.drain ? w * 0.55 : w - 0.06, bx = -w / 2 + 0.03 + bw / 2, bd = d - 0.08;
    const bowls = def.bowls === 2 ? [[bx - bw / 4 - 0.0075, bw / 2 - 0.015, bd], [bx + bw / 4 + 0.0075, bw / 2 - 0.015, bd]]
      : def.bowls === 1.5 ? [[bx - bw * 0.18, bw * 0.62, bd], [bx + bw * 0.33, bw * 0.32, bd * 0.7]] : [[bx, bw, bd]];
    for (const [x, ww, dd] of bowls) box(g, ww, 0.003, dd, bowlM, x, y + 0.002, 0);
    if (def.front) box(g, w, 0.2, 0.02, m, 0, y - 0.1, d / 2 - 0.01); // synlig front
  }
  function tapModel(g, def, d) {
    const m = finMat(def.fin === 'chrome' ? 'chrome' : def.fin), z = -d / 2 + 0.03, top = def.model === 'pull' ? 0.36 : 0.28;
    cyl(g, 0.024, 0.05, m, 0, 0.925, z, 0, 0, 20);
    if (def.model === 'tap') { cyl(g, 0.012, 0.12, m, 0, 0.98, z + 0.06, Math.PI / 2, 0, 16); return; }
    cyl(g, 0.013, top, m, 0, 0.9 + top / 2, z, 0, 0, 16);
    const reach = Math.min(0.24, d - 0.05);
    cyl(g, 0.012, reach, m, 0, 0.9 + top, z + reach / 2, Math.PI / 2, 0, 16);
    cyl(g, 0.013, 0.06, m, 0, 0.9 + top - 0.03, z + reach, 0, 0, 16);
    if (def.model === 'lever') box(g, 0.012, 0.012, 0.07, m, 0.03, 0.97, z, 0, 0);
    if (def.model === 'two') for (const sx of [-1, 1]) cyl(g, 0.014, 0.04, m, sx * 0.05, 0.94, z, 0, 0, 12);
  }
  // Lamporna lyser på riktigt: spotar som SpotLight med armaturens spridning, pendlar som punktljus,
  // ljuslister som ytljus. Ljusstyrkan följer lumen och dimmern; lutning och riktning följer lampans inställning.
  const LUX = 0.0025;          // lumen → scenens ljusenheter (solen är 4,2)
  const MAX_SOURCES = 28;      // fler ljuskällor än så ritas bara som armaturer
  let sources = 0, shadowed = 0, vrMode = false; // i VR: färre ljuskällor och skuggor, så att headsetet hinner med
  // ljusets färg efter färgtemperaturen (dämpad så att vitbalansen i bilden blir rimlig)
  const kelvin = k => k <= 2200 ? '#ffc58a' : k <= 2700 ? '#ffd2a0' : k <= 3000 ? '#ffdcb2' : k <= 3500 ? '#ffe6c8' : '#fff0dc';
  function lightFixture(g, it, def, w, d, h) {
    const m = def.mount, ceil = R.room.height * M, dim = Math.max(0, Math.min(100, it.dim ?? 100)) / 100;
    g.userData.builtDim = dim;
    const body = mat('lf' + def.color, () => std(def.color, 0.45, /#1|#2/.test(def.color) ? 0.3 : 0.6));
    const glow = mat('lg' + def.cct + ':' + Math.round(dim * 20), () => new THREE.MeshBasicMaterial({color: new THREE.Color(kelvin(def.cct)).multiplyScalar(0.25 + 0.75 * dim)}));
    const tilt = rad(Math.min(def.adj || 0, it.tilt ?? 0)), aim = rad(it.aim ?? 0);
    const dir = new THREE.Vector3(Math.sin(aim) * Math.sin(tilt), -Math.cos(tilt), Math.cos(aim) * Math.sin(tilt));
    const lm = (def.lm || 400) * dim, half = rad((def.beam || 36) / 2);
    const tag = o => { o.userData.lightId = it.id; o.castShadow = false; return o; };
    const spot = (x, y, z, lumens, dv = dir) => {
      if (lumens <= 0 || sources >= (vrMode ? 14 : MAX_SOURCES)) return;
      sources++;
      // Spridningsvinkeln i databladen är vinkeln där ljuset fallit till hälften (FWHM). three.js tonar ut
      // mellan angle·(1-penumbra) och angle, så hälften nås vid angle·(1-penumbra/2): med penumbra 0,5
      // blir angle = halva spridningen / 0,75. Ljusstyrkan i mitten räknas så att flödet stämmer.
      const P = 0.5, cone = Math.min(1.5, half / (1 - P / 2));
      const cd = lumens / (2 * Math.PI * (1 - Math.cos(Math.min(1.45, half * 1.12)))) * LUX;
      const L = new THREE.SpotLight(kelvin(def.cct), cd, 0, cone, P, 2);
      L.position.set(x, y, z); L.target.position.set(x + dv.x, y + dv.y, z + dv.z);
      if (shadowed < (vrMode ? 2 : 6)) { shadowed++; L.castShadow = true; L.shadow.mapSize.set(512, 512); L.shadow.bias = -0.0006; L.shadow.camera.near = 0.05; }
      g.add(L, L.target);
    };
    const n = m === 'track' ? lightSpots(it, def) : (def.spots || 1);
    const xs = n > 1 ? Array.from({length: n}, (_, i) => -w / 2 + w * (i + 0.5) / n) : [0];
    if (m === 'recessed') {
      // Ramen ligger i taket. Riktbara spotar har ett huvud som vrids i ramen: halvinfällda (semi)
      // kommer ut ur taket när de lutas, de andra vrids inne i infällningen. Ljuset kommer ur huvudets öppning.
      const down = new THREE.Vector3(0, -1, 0);
      for (const x of xs) {
        const cell = Math.min(w / n, d), r = cell / 2;
        if (def.square) tag(box(g, cell, 0.004, cell, body, x, ceil - 0.002, 0));
        else tag(cyl(g, r, 0.004, body, x, ceil - 0.002, 0, 0, 0, 28));
        if (!def.adj) { tag(cyl(g, r * 0.55, 0.002, glow, x, ceil - 0.006, 0, 0, 0, 20)); spot(x, ceil - 0.01, 0, lm / n); continue; }
        const semi = !!def.semi, hr = r * (semi ? 0.92 : 0.62), len = semi ? Math.max(0.06, r * 2.4) : r * 0.9;
        // vridpunkten: i takplanet för halvinfällda, en bit upp i infällningen för de andra
        const pivot = new THREE.Vector3(x, semi ? ceil - 0.012 : ceil + len - 0.004, 0);
        const head = new THREE.Group(); head.position.copy(pivot); head.quaternion.setFromUnitVectors(down, dir); g.add(head);
        tag(cyl(head, hr, len, mat('lfh' + def.color, () => std(def.color, 0.4, 0.6)), 0, -len / 2, 0, 0, 0, 24));
        tag(cyl(head, hr * 0.7, 0.002, glow, 0, -len - 0.0015, 0, 0, 0, 20));
        const tip = pivot.clone().add(dir.clone().multiplyScalar(len + 0.004));
        spot(tip.x, Math.min(tip.y, ceil - 0.006), tip.z, lm / n);
      }
    } else if (m === 'surface') {
      const r = w / 2, top = ceil;
      tag(cyl(g, r, h, body, 0, top - h / 2, 0, 0, 0, 28));
      const head = new THREE.Group(); head.position.set(0, top - h, 0);
      head.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
      tag(cyl(head, r * 0.7, 0.003, glow, 0, -0.002, 0, 0, 0, 20)); g.add(head);
      spot(0, top - h - 0.005, 0, lm);
    } else if (m === 'pendant') {
      const y0 = Z0(it) * M, r = w / 2;
      tag(cyl(g, 0.0025, Math.max(0.01, ceil - y0 - h), mat('cord', () => std('#1a1a1a', 0.6)), 0, (ceil + y0 + h) / 2, 0, 0, 0, 6));
      tag(cyl(g, 0.04, 0.01, body, 0, ceil - 0.005, 0, 0, 0, 16));
      tag(cyl(g, r, h, body, 0, y0 + h / 2, 0, 0, 0, 28));
      tag(cyl(g, r * 0.8, 0.003, glow, 0, y0 - 0.001, 0, 0, 0, 24));
      spot(0, y0 - 0.005, 0, lm * 0.8);
      if (sources < MAX_SOURCES && lm > 0) { sources++; const P = new THREE.PointLight(kelvin(def.cct), lm * 0.2 / (4 * Math.PI) * LUX, 0, 2); P.position.set(0, y0 + h * 0.3, 0); g.add(P); }
    } else if (m === 'track') {
      tag(box(g, w, 0.03, Math.max(0.03, d), body, 0, ceil - 0.015, 0));
      for (const x of xs) {
        const head = new THREE.Group(); head.position.set(x, ceil - 0.05, 0);
        head.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
        tag(cyl(head, 0.025, 0.09, body, 0, -0.045, 0, 0, 0, 18)); tag(cyl(head, 0.019, 0.003, glow, 0, -0.092, 0, 0, 0, 16));
        g.add(head); tag(cyl(g, 0.008, 0.03, body, x, ceil - 0.03, 0, 0, 0, 8));
        spot(x, ceil - 0.15, 0, lm);
      }
    } else if (m === 'linear' || m === 'under') {
      const y = m === 'linear' ? ceil - 0.003 : Z0(it) * M, dd = Math.max(0.02, d);
      tag(box(g, w, 0.006, dd, body, 0, y + 0.003, m === 'under' ? 0 : 0));
      tag(box(g, w - 0.01, 0.002, dd * 0.6, glow, 0, y - 0.001, 0));
      const lum = m === 'linear' ? lm * w : lm;
      if (lum > 0 && sources < MAX_SOURCES) {
        sources++;
        const A = new THREE.RectAreaLight(kelvin(def.cct), lum / (Math.PI * w * dd * 0.6) * LUX, w, dd * 0.6);
        A.position.set(0, y - 0.004, 0); A.rotation.set(-Math.PI / 2, 0, 0); g.add(A);
      }
    } else if (m === 'wall') {
      const y0 = Z0(it) * M, zc = -d / 2 + d / 2;
      tag(box(g, w, h, d, body, 0, y0 + h / 2, zc));
      tag(box(g, w * 0.7, 0.003, d * 0.7, glow, 0, y0 - 0.001, zc)); tag(box(g, w * 0.7, 0.003, d * 0.7, glow, 0, y0 + h + 0.001, zc));
      spot(0, y0 - 0.005, zc, lm / 2, new THREE.Vector3(0, -1, 0)); spot(0, y0 + h + 0.005, zc, lm / 2, new THREE.Vector3(0, 1, 0));
    }
  }
  // ----- luckor och lådor som går att öppna -----
  // Varje lucka sitter i en egen grupp med gångjärnet i origo; öppet/stängt sparas per objekt och
  // lucknummer under sessionen, och animeras i ritloopen.
  const openFronts = new Set(), fronts = [];
  let curId = null, curItem = null, fi = 0;
  const hingeOf = (it, dflt) => (it.hinge === 'l' || it.hinge === 'r') ? it.hinge : dflt;
  function frontPivot(g, type, hinge, pos, reach = 0.4) {
    const p = new THREE.Group(); p.position.set(...pos);
    const key = `${curId}:${fi++}`;
    p.userData.front = {key, type, hinge, reach, base: pos.slice()};
    p.userData.t = openFronts.has(key) ? 1 : 0;
    g.add(p); fronts.push(p); poseFront(p);
    return p;
  }
  function poseFront(p) {
    const f = p.userData.front, t = p.userData.t, e = t * t * (3 - 2 * t);
    if (f.type === 'door') p.rotation.y = (f.hinge === 'l' ? -1 : 1) * e * 1.75;
    else if (f.type === 'flap') p.rotation.x = e * 1.45;
    else if (f.type === 'lift') p.rotation.x = -e * 1.4;
    else p.position.z = f.base[2] + e * f.reach;
  }
  function door(g, it, x, y, w, h, z, hinge = 'l', handleAt = 'side') {
    hinge = hingeOf(it, hinge);
    const t = 0.019, gap = 0.003, h0 = hinge === 'l' ? x - w / 2 : x + w / 2;
    const p = frontPivot(g, 'door', hinge, [h0, 0, z]);
    frontPanel(p, it, w - gap, h - gap, t, x - h0, y, t / 2);
    const hx = (hinge === 'l' ? x + w / 2 - 0.05 : x - w / 2 + 0.05) - h0;
    if (handleAt === 'top') handle(p, x - h0, y + h / 2 - 0.05, t, false, Math.min(0.3, w * 0.5));
    else if (handleAt === 'bottom') handle(p, hx, y - h / 2 + 0.07, t, true, 0.12);
    else if (handleAt === 'upper') handle(p, hx, y - h / 2 + 0.2, t, true, 0.2);
    else handle(p, hx, y + h / 2 - 0.12, t, true, 0.16);
  }
  function drawer(g, it, x, y, w, h, z, depth = 0.46) {
    const t = 0.019, p = frontPivot(g, 'drawer', null, [0, 0, z], Math.min(0.42, depth * 0.85));
    frontPanel(p, it, w - 0.003, h - 0.003, t, x, y, t / 2);
    handle(p, x, y + h / 2 - Math.min(0.06, h / 3), t, false, Math.min(0.32, w * 0.45));
    // lådan bakom fronten syns när den dras ut
    const bh = Math.max(0.06, h - 0.07), bw = w - 0.05, bd = depth, inner = M_.carcass();
    const by = y - h / 2 + 0.03 + bh / 2;
    box(p, bw, 0.012, bd, inner, x, by - bh / 2, -bd / 2);
    for (const sx of [-1, 1]) box(p, 0.012, bh, bd, inner, x + sx * (bw / 2 - 0.006), by, -bd / 2);
    box(p, bw, bh, 0.012, inner, x, by, -bd + 0.006);
  }
  // ----- vinkyl: mörk insida med hyllor och liggande flaskor, glasdörr i svart ram -----
  const bottleGeo = {body: null, neck: null};
  function wineInside(g, w, h, d, y0, zc) {
    const inM = mat('wineIn', () => std('#141416', 0.6)), shelfM = mat('wineShelf', () => std('#8a6a48', 0.6));
    // mörk insida: bakstycke, sidor, tak och botten (öppen framåt så att flaskorna syns)
    box(g, w - 0.01, h - 0.01, 0.01, inM, 0, y0 + h / 2, zc - d / 2 + 0.005);
    for (const sx of [-1, 1]) box(g, 0.01, h - 0.01, d - 0.02, inM, sx * (w / 2 - 0.01), y0 + h / 2, zc);
    box(g, w - 0.01, 0.01, d - 0.02, inM, 0, y0 + 0.005, zc); box(g, w - 0.01, 0.01, d - 0.02, inM, 0, y0 + h - 0.005, zc);
    const lamp = mat('wineLed', () => std('#f4e6c8', 0.5, 0, {emissive: '#6b5a3a'}));
    box(g, w - 0.04, 0.008, 0.01, lamp, 0, y0 + h - 0.02, zc + d / 2 - 0.03);
    bottleGeo.body ||= new THREE.CylinderGeometry(0.036, 0.036, 0.22, 14); bottleGeo.neck ||= new THREE.CylinderGeometry(0.013, 0.02, 0.09, 10);
    const cols = ['#1c2a1a', '#2a1418', '#121212', '#3a2a12'], rows = Math.max(1, Math.floor((h - 0.06) / 0.1)), per = Math.max(1, Math.floor((w - 0.03) / 0.078));
    for (let r = 0; r < rows; r++) {
      const y = y0 + 0.05 + r * 0.1;
      box(g, w - 0.03, 0.012, d - 0.06, shelfM, 0, y - 0.042, zc);
      for (let i = 0; i < per; i++) {
        const x = -((per - 1) * 0.078) / 2 + i * 0.078, m = mat('bottle' + cols[(r + i) % 4], () => std(cols[(r + i) % 4], 0.15, 0.1));
        const b = new THREE.Mesh(bottleGeo.body, m); b.rotation.x = Math.PI / 2; b.position.set(x, y, zc - 0.02); g.add(b);
        const n = new THREE.Mesh(bottleGeo.neck, m); n.rotation.x = Math.PI / 2; n.position.set(x, y, zc + 0.135); g.add(n);
      }
    }
  }
  function glassDoor(g, it, x, y, w, h, z, hinge = 'l') {
    hinge = hingeOf(it, hinge);
    const t = 0.022, h0 = hinge === 'l' ? x - w / 2 : x + w / 2, p = frontPivot(g, 'door', hinge, [h0, 0, z]), X = x - h0, fr = 0.035;
    const frame = mat('wineFrame', () => std('#17181a', 0.35, 0.4));
    box(p, w - 0.004, fr, t, frame, X, y - h / 2 + fr / 2, t / 2); box(p, w - 0.004, fr, t, frame, X, y + h / 2 - fr / 2, t / 2);
    box(p, fr, h - 0.004, t, frame, X - w / 2 + fr / 2, y, t / 2); box(p, fr, h - 0.004, t, frame, X + w / 2 - fr / 2, y, t / 2);
    const gl = new THREE.Mesh(new THREE.BoxGeometry(w - 2 * fr, h - 2 * fr, 0.006), mat('wineGlass', () => new THREE.MeshPhysicalMaterial({color: '#9aa3a8', roughness: 0.05, transmission: 0.85, thickness: 0.006, transparent: true, opacity: 0.35})));
    gl.position.set(X, y, t / 2); p.add(gl);
    const hx = X + (hinge === 'l' ? w / 2 - 0.045 : -w / 2 + 0.045);
    cyl(p, 0.008, Math.min(0.5, h * 0.55), M_.steel(), hx, y, t + 0.03, 0, 0, 12);
    for (const s of [-1, 1]) cyl(p, 0.005, 0.03, M_.steel(), hx, y + s * Math.min(0.2, h * 0.22), t + 0.015, Math.PI / 2, 0, 8);
  }
  // stomme med öppen framsida, så att det syns in när en lucka öppnas
  function carcass(g, w, h, d, yc, zc, shelves = 1) {
    const m = M_.carcass(), t = 0.018, y0 = yc - h / 2;
    for (const sx of [-1, 1]) box(g, t, h, d, m, sx * (w / 2 - t / 2), yc, zc);
    box(g, w, t, d, m, 0, y0 + t / 2, zc); box(g, w, t, d, m, 0, y0 + h - t / 2, zc);
    box(g, w, h, 0.008, mat('carcassIn', () => std('#E6E4DE', 0.8)), 0, yc, zc - d / 2 + 0.004);
    for (let i = 1; i <= shelves; i++) box(g, w - 2 * t, 0.016, d - 0.04, m, 0, y0 + h * i / (shelves + 1), zc - 0.01);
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
    const spec = optVal('worktop', worktopOf(curItem, V.style)), mt = surface(spec, spec.startsWith('#') ? 0.22 : 0.5);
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

  // ----- krukväxter: enkel kruka med jord, och växten byggd av enkla former -----
  const POTS = {terrakotta: ['#B8643F', 0.85], vit: ['#EFEDE8', 0.55], svart: ['#222324', 0.6], gron: ['#5E7F63', 0.25], gra: ['#9A9893', 0.9]};
  const leafGeo = {};
  const lg = (k, make) => leafGeo[k] ||= make();
  function plant(g, it, def, w, d, h, y0) {
    const [pc, pr] = POTS[it.pot || def.pot_c] || POTS.terrakotta, potM = mat('pot' + pc, () => std(pc, pr));
    const P = (def.pot || 14) * M, ph = Math.min(P * 0.95, h * 0.4);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(P / 2, P * 0.38, ph, 28), potM); pot.position.set(0, y0 + ph / 2, 0); pot.castShadow = pot.receiveShadow = true; g.add(pot);
    cyl(g, P / 2 + 0.004, 0.012, potM, 0, y0 + ph - 0.006, 0, 0, 0, 28);
    cyl(g, P / 2 - 0.006, 0.004, mat('soil', () => std('#3b2a1f', 0.95)), 0, y0 + ph - 0.012, 0, 0, 0, 24);
    const top = y0 + ph, green = c => mat('leaf' + c, () => std(c, 0.65, 0, {side: THREE.DoubleSide}));
    rnd = (it.x * 7 + it.y * 13) | 0 || 7;
    const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz); o.castShadow = true; g.add(o); return o; };
    const sph = lg('sph', () => new THREE.SphereGeometry(1, 12, 9)), stem = lg('stem', () => new THREE.CylinderGeometry(0.003, 0.004, 1, 6));
    const leaf = lg('leaf', () => { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.5, 0.45, 0, 1); s.quadraticCurveTo(-0.5, 0.45, 0, 0); return new THREE.ShapeGeometry(s, 8); });
    const H2 = h - ph, R2 = Math.max(w, d) / 2;
    switch (def.model) {
      case 'pelargon': {
        for (let i = 0; i < 14; i++) { const a = rand() * 6.28, r = rand() * R2 * 0.6; add(sph, green('#4f7a3a'), Math.cos(a) * r, top + 0.04 + rand() * H2 * 0.55, Math.sin(a) * r, 0, 0, 0, 0.045, 0.03, 0.045); }
        for (let i = 0; i < 6; i++) { const a = rand() * 6.28, r = rand() * R2 * 0.5; add(sph, mat('pel', () => std('#d8323f', 0.6)), Math.cos(a) * r, top + H2 * (0.7 + rand() * 0.3), Math.sin(a) * r, 0, 0, 0, 0.03, 0.025, 0.03); }
        break;
      }
      case 'basilika': for (let i = 0; i < 26; i++) { const a = rand() * 6.28, r = rand() * R2 * 0.7; add(sph, green('#5d9b3b'), Math.cos(a) * r, top + 0.02 + rand() * H2 * 0.85, Math.sin(a) * r, 0, 0, 0, 0.025, 0.018, 0.025); } break;
      case 'kaktus': {
        const cm = green('#4e7d4f');
        add(lg('cact', () => new THREE.CylinderGeometry(1, 1, 1, 12)), cm, 0, top + H2 / 2, 0, 0, 0, 0, P * 0.3, H2, P * 0.3);
        add(sph, cm, 0, top + H2, 0, 0, 0, 0, P * 0.3, P * 0.3, P * 0.3);
        add(lg('cact', () => new THREE.CylinderGeometry(1, 1, 1, 12)), cm, P * 0.32, top + H2 * 0.55, 0, 0, 0, 0, P * 0.15, H2 * 0.35, P * 0.15);
        break;
      }
      case 'svarmor': for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28 + rand() * 0.4, r = P * 0.18, hh = H2 * (0.65 + rand() * 0.35); add(leaf, green('#3f6b40'), Math.cos(a) * r, top, Math.sin(a) * r, Math.cos(a) * 0.12, -a + Math.PI / 2, Math.sin(a) * 0.12, 0.05 / 0.5 * 0.9, hh, 1); } break;
      case 'aloe': for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28, tilt = 0.5 + rand() * 0.5; add(leaf, green('#7a9c7a'), 0, top, 0, -tilt, -a, 0, 0.05, H2 * 0.9, 1).rotation.order = 'YXZ'; } break;
      case 'orkide': {
        for (let i = 0; i < 4; i++) add(leaf, green('#3d6a3a'), 0, top + 0.01, 0, -1.2, i * 1.6, 0, 0.06, 0.14, 1).rotation.order = 'YXZ';
        add(stem, mat('orkStem', () => std('#4a5a30', 0.7)), 0.02, top + H2 * 0.5, 0, 0, 0, -0.08, 1, H2, 1);
        for (let i = 0; i < 6; i++) add(sph, mat('ork', () => std('#f4eef2', 0.5)), 0.03 + i * 0.022, top + H2 * (0.75 + i * 0.03), 0.01 * (i % 2), 0, 0, 0, 0.022, 0.02, 0.008);
        break;
      }
      case 'pilea': for (let i = 0; i < 18; i++) { const a = rand() * 6.28, r = rand() * R2 * 0.75, yy = top + 0.04 + rand() * H2 * 0.85; add(stem, green('#5d8a3d'), Math.cos(a) * r / 2, (top + yy) / 2, Math.sin(a) * r / 2, Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5, 1, yy - top, 1); add(lg('disc', () => new THREE.CircleGeometry(1, 16)), green('#5f9a45'), Math.cos(a) * r, yy, Math.sin(a) * r, -Math.PI / 2 + (rand() - 0.5) * 0.6, 0, 0, 0.035, 0.035, 1); } break;
      case 'gullranka': {
        for (let i = 0; i < 8; i++) {
          const a = rand() * 6.28; let x = Math.cos(a) * P * 0.4, z = Math.sin(a) * P * 0.4, y = top + 0.04;
          for (let j = 0; j < 7; j++) { add(leaf, green(j % 2 ? '#6a9a3a' : '#8bb34a'), x, y, z, 0.6, a, 0, 0.05, 0.06, 1); x += Math.cos(a) * 0.03; z += Math.sin(a) * 0.03; y -= j < 2 ? 0 : 0.045; }
        }
        break;
      }
      case 'monstera': for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28 + rand() * 0.3, len = H2 * (0.55 + rand() * 0.4), lx = Math.cos(a) * R2 * 0.55, lz = Math.sin(a) * R2 * 0.55; add(stem, green('#4c7a3c'), lx / 2, top + len / 2, lz / 2, Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5, 2, len, 2); add(leaf, green('#2f5f34'), lx, top + len, lz, -0.9, -a + Math.PI / 2, 0, 0.36, 0.34, 1).rotation.order = 'YXZ'; } break;
      case 'fikus': case 'oliv': {
        const trunk = def.model === 'oliv' ? H2 * 0.5 : H2 * 0.35;
        add(lg('trunk', () => new THREE.CylinderGeometry(0.012, 0.018, 1, 8)), mat('bark', () => std('#6b5843', 0.9)), 0, top + trunk / 2, 0, 0, 0, 0, 1, trunk, 1);
        const n = def.model === 'oliv' ? 110 : 22, col = def.model === 'oliv' ? '#8a9a76' : '#36632f';
        for (let i = 0; i < n; i++) {
          const a = rand() * 6.28, r = rand() * R2 * 0.8, yy = top + trunk + rand() * (H2 - trunk);
          if (def.model === 'oliv') add(sph, green(col), Math.cos(a) * r, yy, Math.sin(a) * r, rand(), rand() * 3, 0, 0.034, 0.012, 0.016);
          else add(leaf, green(col), Math.cos(a) * r * 0.7, yy, Math.sin(a) * r * 0.7, -0.4 - rand() * 0.6, -a, 0, 0.2, 0.26, 1).rotation.order = 'YXZ';
        }
        break;
      }
    }
  }

  // ----- apparater på bänken: kaffebryggare och espressomaskiner -----
  const APPL_COLORS = {steel: ['#C9CBCE', 0.28, 1], black: ['#1E1F21', 0.45, 0.3], white: ['#EDEBE6', 0.4, 0], red: ['#B3261E', 0.35, 0.2], creme: ['#E8DCC4', 0.4, 0], mint: ['#A9CFC0', 0.4, 0]};
  function appliance(g, it, def, w, d, h, y0) {
    const [c, r, m] = APPL_COLORS[it.acolor || def.acolor || 'steel'] || APPL_COLORS.steel;
    const body = mat('appl' + c, () => std(c, r, m)), steel = M_.steel(), dark = M_.blackmetal();
    const glassM = mat('carafe', () => new THREE.MeshPhysicalMaterial({color: '#3a2a1e', roughness: 0.05, transmission: 0.6, thickness: 0.01, transparent: true, opacity: 0.85}));
    const cone = (r1, r2, hh, mt, x, y, z) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, hh, 28), mt); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
    if (def.model === 'moccamaster') {
      // fot, vattentank bak, arm över filtret, kanna på värmeplattan
      box(g, w, 0.03, d, body, 0, y0 + 0.015, 0);
      box(g, w * 0.92, h - 0.03, 0.11, body, 0, y0 + 0.03 + (h - 0.03) / 2, -d / 2 + 0.055);
      box(g, w * 0.94, 0.04, d * 0.62, body, 0, y0 + h - 0.02, -d / 2 + d * 0.31);
      cone(0.06, 0.035, 0.09, mat('mmFilter', () => std('#151515', 0.5)), 0, y0 + h - 0.09, d / 2 - 0.085);
      cyl(g, 0.065, 0.004, dark, 0, y0 + 0.032, d / 2 - 0.085, 0, 0, 28);
      cone(0.055, 0.07, 0.15, glassM, 0, y0 + 0.034 + 0.075, d / 2 - 0.085);
      cyl(g, 0.05, 0.02, dark, 0, y0 + 0.17, d / 2 - 0.085, 0, 0, 24);
      cyl(g, 0.008, 0.02, mat('mmLamp', () => std('#d83b2b', 0.3, 0, {emissive: '#5a0c06'})), w * 0.25, y0 + 0.02, d / 2 - 0.01, Math.PI / 2, 0, 10);
      return;
    }
    if (def.model === 'dedica' || def.model === 'sage') {
      const sage = def.model === 'sage';
      box(g, w, h * (sage ? 0.78 : 0.95), d * 0.92, body, 0, y0 + h * (sage ? 0.39 : 0.475), -d * 0.04);
      if (sage) { // bönbehållare och manometer
        cone(0.065, 0.05, h * 0.22, mat('hopper', () => new THREE.MeshPhysicalMaterial({color: '#2b2622', roughness: 0.1, transmission: 0.4, transparent: true, opacity: 0.8})), -w * 0.25, y0 + h * 0.89, -d * 0.12);
        cyl(g, 0.03, 0.01, dark, w * 0.12, y0 + h * 0.62, d * 0.42 + 0.005, Math.PI / 2, 0, 24);
      }
      const gy = y0 + h * (sage ? 0.5 : 0.55);
      cyl(g, 0.035, 0.05, steel, sage ? -w * 0.05 : 0, gy, d * 0.42, 0, 0, 24);
      cyl(g, 0.034, 0.025, dark, sage ? -w * 0.05 : 0, gy - 0.035, d * 0.42, 0, 0, 24);
      cyl(g, 0.012, 0.12, dark, sage ? -w * 0.05 : 0, gy - 0.035, d * 0.42 + 0.08, Math.PI / 2, 0, 12);
      box(g, w * 0.9, 0.03, 0.14, steel, 0, y0 + 0.015, d / 2 - 0.07);
      cyl(g, 0.004, 0.12, steel, w * 0.38, gy - 0.04, d * 0.4, 0.25, 0, 8);
      return;
    }
    // E61-maskiner (Rocket, Lelit): låda med koppgaller, grupphuvud, portafilter och manometrar
    const bh = h * 0.86, bd = d * 0.78;
    for (const sx of [-1, 1]) box(g, 0.012, bh, bd, body, sx * (w / 2 - 0.006), y0 + 0.02 + bh / 2, -d / 2 + bd / 2);
    box(g, w - 0.024, bh, bd - 0.02, mat('e61in', () => std('#2a2b2d', 0.4, 0.5)), 0, y0 + 0.02 + bh / 2, -d / 2 + bd / 2 - 0.01);
    box(g, w, 0.006, bd, steel, 0, y0 + 0.02 + bh, -d / 2 + bd / 2);
    box(g, w - 0.012, bh * 0.55, 0.006, steel, 0, y0 + 0.02 + bh * 0.68, -d / 2 + bd + 0.003);
    for (const sx of [-1, 1]) box(g, 0.006, 0.04, bd - 0.02, steel, sx * (w / 2 - 0.01), y0 + 0.04 + bh + 0.02, -d / 2 + bd / 2); // koppgaller
    box(g, w * 0.92, 0.04, d - bd + 0.03, steel, 0, y0 + 0.02, d / 2 - (d - bd + 0.03) / 2);
    for (const sx of [-1, 1]) cyl(g, 0.009, 0.03, dark, sx * (w / 2 - 0.03), y0 + 0.01, sx > 0 ? d / 2 - 0.05 : -d / 2 + 0.05, 0, 0, 10);
    const gy = y0 + 0.02 + bh * 0.58, gz = -d / 2 + bd;
    cyl(g, 0.045, 0.1, steel, 0, gy + 0.02, gz + 0.04, Math.PI / 2, 0, 24); // E61-grupp
    cyl(g, 0.022, 0.08, steel, 0, gy + 0.07, gz + 0.07, 0, 0, 16);
    cyl(g, 0.012, 0.035, dark, 0, gy + 0.115, gz + 0.07, 0, 0, 12); // spak
    cyl(g, 0.036, 0.025, steel, 0, gy - 0.045, gz + 0.06, 0, 0, 24); // portafilter
    cyl(g, 0.013, 0.13, mat('pfHandle', () => std(def.model === 'lelit' ? '#6b4428' : '#141414', 0.5)), 0, gy - 0.045, gz + 0.06 + 0.1, Math.PI / 2 - 0.12, 0, 12);
    for (const sx of [-1, 1]) {
      cyl(g, 0.025, 0.008, M_.white(), sx * w * 0.28, gy + 0.08, gz + 0.006, Math.PI / 2, 0, 24); // manometrar
      cyl(g, 0.005, 0.11, steel, sx * (w / 2 - 0.035), gy - 0.02, gz + 0.05, 0.4 * sx, 0, 8); // ång- och vattenrör
    }
  }

  // ----- objektbyggare (lokalt: x längs bredd, z framåt, y upp) -----
  function buildItem(it) {
    const def = defOf(it), w = W(it) * M, d = D(it) * M, h = H(it) * M, k = def.kind;
    const g = new THREE.Group(); g.userData.id = it.id;
    curId = it.id; curItem = it; fi = 0;
    const zf = d / 2 - 0.02; // fronternas bakkant
    if (k === 'base') {
      const f = it.front || def.front;
      box(g, w, 0.1, d - 0.07, M_.plinth(), 0, 0.05, -0.035);
      carcass(g, w - 0.002, 0.77, d - 0.02, 0.485, -0.01, ['drawers', 'oven', 'dm', 'wineglass', 'winedoor', 'pullout'].includes(f) ? 0 : 1);
      const y0 = 0.1, fh = 0.77;
      if (f === 'drawers') {
        const cm = {2: [40, 40], 3: [20, 20, 40], 4: [20, 20, 20, 20], 5: [10, 10, 20, 20, 20]}[def.drawers] || [20, 27, 30];
        const tot = cm.reduce((a, b) => a + b, 0); let y = y0 + fh;
        for (const c of cm) { const hh = fh * c / tot; drawer(g, it, 0, y - hh / 2, w, hh, zf, d - 0.08); y -= hh; }
      }
      else if (f === 'wiredoor') { const hh = fh / 4; drawer(g, it, 0, y0 + fh - hh / 2, w, hh, zf, d - 0.08); door(g, it, 0, y0 + (fh - hh) / 2, w, fh - hh, zf, 'l', 'top'); }
      else if (f === 'pullout') drawer(g, it, 0, y0 + fh / 2, w, fh, zf, d - 0.08);
      else if (f === 'sink') { box(g, w - 0.003, 0.147, 0.019, frontMat(it), 0, y0 + fh - 0.075, zf + 0.0095); doors(g, it, w, y0 + (fh - 0.15) / 2, fh - 0.15, zf); }
      else if (f === 'dm') {
        // diskmaskinen: luckan fälls ned
        const p = frontPivot(g, 'flap', null, [0, y0, zf]);
        frontPanel(p, it, w - 0.003, fh - 0.003, 0.019, 0, fh / 2, 0.0095); handle(p, 0, fh - 0.06, 0.019, false, Math.min(0.32, w * 0.45));
        box(g, w - 0.05, fh - 0.06, d - 0.1, mat('dmIn', () => std('#B7BABD', 0.35, 0.8)), 0, y0 + fh / 2, -0.04);
      }
      else if (f === 'oven') { drawer(g, it, 0, y0 + 0.085, w, 0.17, zf, d - 0.1); box(g, w - 0.006, 0.59, 0.02, M_.black(), 0, y0 + 0.17 + 0.3, zf + 0.01); cyl(g, 0.008, w * 0.8, M_.steel(), 0, y0 + 0.17 + 0.53, zf + 0.045, 0, Math.PI / 2, 12); }
      else if (f === 'blind' || f === 'filler') box(g, w - 0.003, fh - 0.003, 0.019, frontMat(it), 0, y0 + fh / 2, zf + 0.0095);
      else if (f === 'run') runDoors(g, it, w, y0 + fh / 2, fh, zf);
      else if (f === 'wineglass') { wineInside(g, w - 0.03, fh - 0.03, d - 0.06, y0 + 0.015, -0.02); glassDoor(g, it, 0, y0 + fh / 2, w, fh, zf); }
      else if (f === 'winedoor') { wineInside(g, w - 0.03, fh - 0.03, d - 0.06, y0 + 0.015, -0.02); door(g, it, 0, y0 + fh / 2, w, fh, zf); }
      else doors(g, it, w, y0 + fh / 2, fh, zf);
      worktop(g, w, d);
    } else if (k === 'tall') {
      const f = def.front;
      if (f === 'winefree') {
        const body = mat('wineBody', () => std('#1d1e20', 0.4, 0.5));
        box(g, w - 0.01, h - 0.02, d - 0.04, body, 0, (h - 0.02) / 2 + 0.02, -0.02);
        wineInside(g, w - 0.06, h - 0.14, d - 0.1, 0.08, -0.02);
        glassDoor(g, it, 0, 0.02 + (h - 0.02) / 2, w - 0.01, h - 0.03, d / 2 - 0.04, 'r');
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, 0.015, 0.02, M_.blackmetal(), sx * (w / 2 - 0.05), 0.01, sz * (d / 2 - 0.06), 0, 0, 10);
      } else if (f === 'freefridge') {
        // fristående kyl och frys: skåpet, en ljus insida med hyllor, och två dörrar som går att öppna
        const dd = 0.05, zf = d / 2 - dd, inM = mat('fridgeIn', () => std('#f1f1ee', 0.35));
        box(g, w - 0.01, h, d - dd, M_.steel(), 0, h / 2, -dd / 2);
        box(g, w - 0.05, h - 0.08, 0.006, inM, 0, h / 2, zf + 0.004);
        for (const y of [0.34, 0.95, 1.25, 1.55]) if (y < h - 0.1) box(g, w - 0.06, 0.008, 0.05, mat('fridgeShelf', () => std('#dfe6e8', 0.15)), 0, y, zf - 0.02);
        // smal: frys nertill och kyl upptill, en dörr var; bred (dubbeldörr): två höga dörrar sida vid sida
        const doorsF = w > 0.8
          ? [{x0: -w / 2, ww: w / 2, hinge: 'l', y0: 0.02, hh: h - 0.03, hl: 0.8}, {x0: 0, ww: w / 2, hinge: 'r', y0: 0.02, hh: h - 0.03, hl: 0.8}]
          : [{x0: -w / 2, ww: w, hinge: hingeOf(it, 'l'), y0: 0.02, hh: 0.69, hl: 0.35}, {x0: -w / 2, ww: w, hinge: hingeOf(it, 'l'), y0: 0.73, hh: h - 0.74, hl: 0.5}];
        for (const q of doorsF) {
          const h0 = q.hinge === 'l' ? q.x0 + 0.005 : q.x0 + q.ww - 0.005, cx = q.x0 + q.ww / 2 - h0;
          const hx = (q.hinge === 'l' ? q.x0 + q.ww - 0.05 : q.x0 + 0.05) - h0;
          const p = frontPivot(g, 'door', q.hinge, [h0, 0, zf]);
          box(p, q.ww - 0.014, q.hh, dd - 0.004, M_.steel(), cx, q.y0 + q.hh / 2, (dd - 0.004) / 2);
          const hy = q.hh > 1.2 ? q.y0 + q.hh / 2 + 0.1 : q.y0 < 0.1 ? q.y0 + q.hh - q.hl / 2 - 0.08 : q.y0 + q.hl / 2 + 0.08;
          cyl(p, 0.008, q.hl, M_.darksteel(), hx, hy, dd + 0.025, 0, 0, 12);
        }
      } else {
        box(g, w, 0.1, d - 0.07, M_.plinth(), 0, 0.05, -0.035);
        carcass(g, w - 0.002, h - 0.1, d - 0.02, 0.1 + (h - 0.1) / 2, -0.01, ['wineglass', 'winedoor'].includes(f) ? 0 : 4);
        const y0 = 0.1, T = h - 0.1;
        if (f === 'oven2') {
          doors(g, it, w, y0 + 0.3, 0.6, zf, 'upper');
          box(g, w - 0.01, 0.595, 0.02, M_.black(), 0, y0 + 0.6 + 0.3, zf + 0.01); cyl(g, 0.008, w * 0.8, M_.steel(), 0, y0 + 0.6 + 0.53, zf + 0.045, 0, Math.PI / 2, 12);
          box(g, w - 0.01, 0.38, 0.02, M_.black(), 0, y0 + 1.2 + 0.19, zf + 0.01); box(g, w - 0.01, 0.05, 0.021, M_.darksteel(), 0, y0 + 1.2 + 0.355, zf + 0.011);
          doors(g, it, w, y0 + 1.58 + (T - 1.58) / 2, T - 1.58, zf, 'bottom');
        } else if (f === 'wineglass' || f === 'winedoor') {
          const nh = Math.min(1.78, T - 0.3);
          wineInside(g, w - 0.03, nh - 0.03, d - 0.06, y0 + 0.015, -0.02);
          if (f === 'wineglass') glassDoor(g, it, 0, y0 + nh / 2, w, nh, zf); else door(g, it, 0, y0 + nh / 2, w, nh, zf, 'l', 'upper');
          doors(g, it, w, y0 + nh + (T - nh) / 2, T - nh, zf, 'bottom');
        } else if (f === 'pullout') { drawer(g, it, 0, y0 + T / 2, w, T, zf, d - 0.08);
        } else if (f === 'fridgefreezer') { doors(g, it, w, y0 + 0.4, 0.8, zf, 'upper'); doors(g, it, w, y0 + 0.8 + (T - 0.8) / 2, T - 0.8, zf, 'bottom'); }
        else if (f === 'appliance') {
          doors(g, it, w, y0 + 0.4, 0.8, zf, 'upper');
          for (let i = 0; i < 11; i++) box(g, w - 0.01, 0.045, 0.02, frontMat(it), 0, y0 + 0.83 + i * 0.05, zf + 0.01);
          doors(g, it, w, y0 + 1.38 + (T - 1.38) / 2, T - 1.38, zf, 'bottom');
        } else { doors(g, it, w, y0 + 0.7, 1.4, zf, 'upper'); doors(g, it, w, y0 + 1.4 + (T - 1.4) / 2, T - 1.4, zf, 'bottom'); }
      }
    } else if (k === 'wall') {
      const y0 = Z0(it) * M;
      // ett väggskåp med dörrar blir vitrinskåp när luckan som valts är en vitrinlucka
      const glassy = def.front === 'glass' || (def.front === 'door' && resolveFront(it, V.style).prod.glass);
      if (glassy) box(g, w - 0.002, h, d - 0.02, M_.carcass(), 0, y0 + h / 2, -0.01);
      else carcass(g, w - 0.002, h, d - 0.02, y0 + h / 2, -0.01, 1);
      if (glassy) {
        const parts = w <= 0.61 ? [[0, w, hingeOf(it, 'l')]] : [[-w / 4, w / 2, hingeOf(it, 'l')], [w / 4, w / 2, hingeOf(it, 'r')]];
        for (const [x, ww, hg] of parts) {
          const fm = frontMat(it), h0 = hg === 'l' ? x - ww / 2 : x + ww / 2, q = frontPivot(g, 'door', hg, [h0, 0, zf]), X = x - h0;
          box(q, ww - 0.003, 0.05, 0.019, fm, X, y0 + 0.025, 0.0095); box(q, ww - 0.003, 0.05, 0.019, fm, X, y0 + h - 0.025, 0.0095);
          box(q, 0.05, h, 0.019, fm, X - ww / 2 + 0.026, y0 + h / 2, 0.0095); box(q, 0.05, h, 0.019, fm, X + ww / 2 - 0.026, y0 + h / 2, 0.0095);
          box(q, ww - 0.1, h - 0.1, 0.004, M_.glass(), X, y0 + h / 2, 0.008);
          handle(q, X + (hg === 'l' ? ww / 2 - 0.05 : -ww / 2 + 0.05), y0 + 0.1, 0.019, true, 0.12);
        }
        for (const yy of [0.24, 0.47]) box(g, w - 0.03, 0.016, d - 0.05, M_.glass(), 0, y0 + yy, -0.02);
      } else if (def.front === 'run') runDoors(g, it, w, y0 + h / 2, h, zf, 'bottom');
      else if (def.front === 'flap') {
        // luckan fälls uppåt runt överkanten
        const p = frontPivot(g, 'lift', null, [0, y0 + h, zf]);
        frontPanel(p, it, w - 0.003, h - 0.003, 0.019, 0, -h / 2, 0.0095); handle(p, 0, -h + 0.05, 0.019, false, Math.min(0.3, w * 0.5));
      }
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
    } else if (k === 'sink' && def.model === 'ikea') {
      ikeaSink(g, def, w, d);
    } else if (k === 'tap') {
      tapModel(g, def, d);
    } else if (k === 'light') {
      lightFixture(g, it, def, w, d, h);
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
        for (let i = 0; i < n; i++) { const x = x0 + cw * (i + 0.5); let y = 0.87; for (const hh of [0.2, 0.27, 0.3]) { drawer(g, it, x, y - hh / 2, cw, hh, d / 2 - 0.014, Math.min(0.5, d - 0.1)); y -= hh; } }
      }
      worktop(g, w + 0.02, d, 0.885, 0.02, rr.map(v => v + 0.01));
    } else if (k === 'island') {
      box(g, w - 0.08, 0.1, d - 0.08, M_.plinth(), 0, 0.05, 0);
      box(g, w - 0.002, 0.77, d - 0.02, M_.carcass(), 0, 0.485, 0);
      const n = Math.max(1, Math.round(w / 0.6)), cw = w / n;
      for (let i = 0; i < n; i++) { const x = -w / 2 + cw * (i + 0.5); let y = 0.87; for (const hh of [0.2, 0.27, 0.3]) { drawer(g, it, x, y - hh / 2, cw, hh, d / 2 - 0.019, Math.min(0.5, d - 0.1)); y -= hh; } }
      // baksida och gavlar: samma som luckorna, eller ett eget material (till exempel ekfaner)
      const sideM = it.sides ? surface(it.sides, 0.5) : frontMat(it);
      box(g, w, 0.77, 0.019, sideM, 0, 0.485, -d / 2 + 0.0095);
      for (const s of [-1, 1]) box(g, 0.019, 0.87, d, sideM, s * (w / 2 - 0.0095), 0.435, 0);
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
    } else if (k === 'plant') {
      plant(g, it, def, w, d, h, Z0(it) * M);
    } else if (k === 'appliance') {
      appliance(g, it, def, w, d, h, Z0(it) * M);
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
    // formen ritas med -z som y och vänds upp, så att ytan vetter uppåt; P är en ring eller [ytterring, ...hål]
    const rings = Array.isArray(P[0][0]) ? P : [P];
    const v2 = R => R.map(([x, z]) => new THREE.Vector2(x * M, -z * M));
    const sh = new THREE.Shape(v2(rings[0]));
    for (const h of rings.slice(1)) sh.holes.push(new THREE.Path(v2(h)));
    const geo = new THREE.ShapeGeometry(sh, 4);
    const m = material.map?.userData.meters || 1, uv = geo.attributes.uv, pos = geo.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / m, pos.getY(i) / m);
    const mesh = new THREE.Mesh(geo, material); mesh.rotation.x = -Math.PI / 2; mesh.position.y = y; mesh.receiveShadow = true;
    return mesh;
  }
  /** Utanför varje fönster: allt bortom väggens utsida, utom själva huset. Ger polygoner med ev. hål. */
  function grassAreas(ROOM, [x0, y0, x1, y1]) {
    const close = P => [...P, P[0]], rect = (a, b, c, d) => [close([[a, b], [c, b], [c, d], [a, d]])];
    const halves = [];
    for (const w of ROOM.windows) {
      if (w.inner === 'w') halves.push(rect(w.x + w.w, y0, x1, y1));
      else if (w.inner === 'e') halves.push(rect(x0, y0, w.x, y1));
      else if (w.inner === 'n') halves.push(rect(x0, w.y + w.h, x1, y1));
      else if (w.inner === 's') halves.push(rect(x0, y0, x1, w.y));
    }
    if (!halves.length) return [];
    try {
      const house = houseOutline(ROOM).map(P => [close(P)]);
      const outside = polygonClipping.union(...halves);
      return house.length ? polygonClipping.difference(outside, ...house) : outside;
    } catch { return []; }
  }
  /** Husets yta: köket, golvytorna och väggarna tillsammans, med ytterkanten som gräns (hål i mitten fylls). */
  function houseOutline(ROOM) {
    const close = P => [...P, P[0]];
    const parts = [ROOM.kitchen, ...(ROOM.areas || []).filter(a => a.kind === 'floor' || a.kind === 'tile' || a.kind === 'stair').map(a => a.poly), ...ROOM.walls].filter(P => P && P.length >= 3);
    try {
      return polygonClipping.union(...parts.map(P => [close(P)])).map(poly => poly[0].slice(0, -1));
    } catch { return [ROOM.kitchen]; }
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
    // golvet går ut åt alla håll (resten av våningen finns inte med i ritningen), utom utanför
    // väggar med fönster: där är det kortklippt gräs
    const fw = (bw + pad * 2) * M, fh = (bh + pad * 2) * M;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), fm);
    // golvets riktning (Stil → Golvets riktning): mönstret vrids runt rummets mitt. Planens y går söderut
    // men golvplanets v norrut, så vinkeln byter tecken för att vridningen ska bli samma som i planen.
    const rot = -(((Math.round(+V.style.floorRot || 0) % 360) + 360) % 360) * Math.PI / 180, cr = Math.cos(rot), sr = Math.sin(rot), mt = fm.map?.userData.meters || 1;
    const uv = floor.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) { const u = (uv.getX(i) - 0.5) * fw / mt, v = (uv.getY(i) - 0.5) * fh / mt; uv.setXY(i, u * cr - v * sr, u * sr + v * cr); }
    floor.rotation.x = -Math.PI / 2; floor.position.set((bx + bw / 2) * M, 0, (by + bh / 2) * M); floor.receiveShadow = true; roomG.add(floor);
    const gm = mat('grassM', () => std('#ffffff', 0.95, 0, {map: grassTex()}));
    for (const poly of grassAreas(ROOM, [bx - pad, by - pad, bx + bw + pad, by + bh + pad])) { const f = planeFromPoly(poly, gm, 0.001); f.receiveShadow = true; roomG.add(f); }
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
    // Taket skuggar alltid, även när det är dolt för kameran (översikten): en osynlig platta ovanpå
    // väggarna som bara finns i skuggberäkningen, så att solen bara kommer in genom fönster och öppningar.
    const roof = new THREE.Mesh(new THREE.BoxGeometry(bw * M + 0.4, 0.12, bh * M + 0.4), mat('roofShadow', () => new THREE.MeshBasicMaterial({colorWrite: false, depthWrite: false})));
    roof.position.set((bx + bw / 2) * M, Hm + 0.07, (by + bh / 2) * M); roof.castShadow = true; roof.receiveShadow = false; roof.userData.shadowOnly = true; roomG.add(roof);
    ceiling.castShadow = true;
    // fönster
    for (const w of ROOM.windows) {
      const sill = (V.sills[w.id] ?? w.sill) * M, head = Math.min(w.head * M, Hm - 0.02), cx = (w.x + w.w / 2) * M, cz = (w.y + w.h / 2) * M, ww = w.w * M, wd = w.h * M;
      if (sill > 0.001) box(roomG, ww, sill, wd, wallMat(), cx, sill / 2, cz);
      box(roomG, ww, Hm - head, wd, wallMat(), cx, (Hm + head) / 2, cz);
      const vert = w.w < w.h, len = vert ? wd : ww, a0 = vert ? w.y * M : w.x * M, H2 = head - sill, ym = (sill + head) / 2;
      // en ram längs väggen: storlek längs väggen (sa), höjd (sy) och djup, placerad a meter in från fönstrets början
      const put = (sa, sy, a, y, dep = 0.06) => vert ? box(roomG, dep, sy, sa, M_.white(), cx, y, a0 + a) : box(roomG, sa, sy, dep, M_.white(), a0 + a, y, cz);
      put(0.06, H2, 0.03, ym); put(0.06, H2, len - 0.03, ym); put(len, 0.06, len / 2, sill + 0.03); put(len, 0.06, len / 2, head - 0.03);
      // fönsterblad med mittposter, och spröjs i varje blad
      const S = Math.max(1, Math.min(4, w.sashes || 2)), [cols, rows] = String(w.bars || 'none').split('x').map(Number);
      for (let i = 1; i < S; i++) put(0.05, H2, len * i / S, ym);
      if (cols >= 1 && rows >= 1 && (cols > 1 || rows > 1)) for (let i = 0; i < S; i++) {
        const s0 = (i ? len * i / S + 0.025 : 0.06), s1 = (i < S - 1 ? len * (i + 1) / S - 0.025 : len - 0.06), sw = s1 - s0, y0 = sill + 0.06, gh = H2 - 0.12;
        for (let j = 1; j < cols; j++) put(0.022, gh, s0 + sw * j / cols, ym, 0.035);
        for (let k = 1; k < rows; k++) put(sw, 0.022, s0 + sw / 2, y0 + gh * k / rows, 0.035);
      }
      if (vert) {
        const gl = new THREE.Mesh(new THREE.BoxGeometry(0.008, H2 - 0.1, len - 0.1), M_.glass()); gl.position.set(cx, ym, cz); gl.userData.pane = true; roomG.add(gl);
        if (sill > 0.05) box(roomG, 0.24, 0.025, len + 0.06, surface('#F2F1EE', 0.3), (w.inner === 'e' ? (w.x + w.w) * M + 0.02 : w.x * M - 0.02), sill + 0.0125, cz);
      } else {
        const gl = new THREE.Mesh(new THREE.BoxGeometry(len - 0.1, H2 - 0.1, 0.008), M_.glass()); gl.position.set(cx, ym, cz); gl.userData.pane = true; roomG.add(gl);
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
    itemsG.clear(); fronts.length = 0; sources = 0; shadowed = 0;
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
    dag: {sky: ['#9ec4ec', '#d8d4cc'], env: 1.0, sun: 4.2, lamps: 0, exp: 1.0},
    mulet: {sky: ['#d8dde2', '#bdbab3'], env: 1.6, sun: 0, lamps: 0, exp: 1.15},
    kvall: {sky: ['#1b2840', '#3a352f'], env: 0.25, sun: 0, lamps: 9, exp: 1.1},
    natt: {sky: ['#04060b', '#0a0908'], env: 0.012, sun: 0, lamps: 9, exp: 1.1},
  };
  let lightMode = 'dag';
  // Med ljusstudien på följer dagsljuset solens höjd: full dag när solen står över 6°, skymning
  // ner till -8° (borgerlig skymning) och natt därunder, då himlen är svart och inget dagsljus
  // kommer in. Kvällsläget är alltid kväll.
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function preset() {
    const L = LIGHTS[lightMode], S = sunState();
    if (!S.on || lightMode === 'kvall') return {...L, day: 1};
    const a = S.alt / (Math.PI / 180), day = smooth(-8, 6, a), N = LIGHTS.natt;
    const mix = (c0, c1) => '#' + new THREE.Color(c1).lerp(new THREE.Color(c0), day).getHexString();
    return {sky: [mix(L.sky[0], N.sky[0]), mix(L.sky[1], N.sky[1])], env: N.env + (L.env - N.env) * day, sun: L.sun * smooth(-1, 8, a),
      lamps: N.lamps * (1 - smooth(-6, 2, a)), exp: N.exp + (L.exp - N.exp) * day, day};
  }
  function buildLights() {
    lightG.clear(); lamps = [];
    const L = preset();
    // Himmelsljuset och omgivningen skuggas inte av taket, så de hålls lägre än solen: annars ser
    // köket lika ljust ut inne som ute och taket verkar inte skugga.
    hemi = new THREE.HemisphereLight(L.sky[0], L.sky[1], L.env * 0.42); lightG.add(hemi);
    sun = new THREE.DirectionalLight('#fff3df', L.sun);
    // skuggkameran täcker hela ritningen (hela våningen när den finns), annars slutar väggarna skugga
    // utanför köket och solen lyser igenom dem
    const [kx, ky, kw, kh] = R.room.bounds || kitchenBox(), CX = (kx + kw / 2) * M, CZ = (ky + kh / 2) * M, ext = Math.max(kw, kh) * M / 2 + 1.5;
    sun.position.set(CX - 3, 6, CZ + 8); sun.target.position.set(CX, 0, CZ); sun.castShadow = true;
    const ms = vrMode ? 2048 : ext > 7 ? 4096 : 2048;
    sun.shadow.mapSize.set(ms, ms); Object.assign(sun.shadow.camera, {left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 40}); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
    // Med "Sol och skugga" på står solen där den står vid vald månad och klocktid.
    const S = sunState();
    if (S.on && lightMode === 'dag') {
      const dist = Math.max(14, ext * 2), c = Math.cos(S.alt);
      sun.position.set(CX + S.toSun[0] * dist * c, Math.max(0.2, dist * Math.sin(S.alt)), CZ + S.toSun[1] * dist * c);
      if (S.alt <= -0.02) sun.intensity = 0;
    }
    lightG.add(sun, sun.target); sun.visible = L.sun > 0 && sun.intensity > 0;
    // de egna lamporna lyser när köket har några; annars några takljus i ett rutnät i kvällsljuset
    for (const [x, z] of V.items.some(i => kindOf(i) === 'light') ? [] : lampSpots()) {
      const l = new THREE.RectAreaLight('#ffe2bd', L.lamps, 0.35, 0.35); l.position.set(x, R.room.height * M - 0.02, z); l.lookAt(x, 0, z); l.visible = L.lamps > 0; lightG.add(l); lamps.push(l);
    }
    if (!sky) { sky = null; }
    renderer.toneMappingExposure = L.exp * expo;
    scene.background = new THREE.Color(L.sky[0]);
    scene.environment = roomEnv; scene.environmentIntensity = L.env * 0.36;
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
    if (vr?.active()) { curView = k; return; }
    curView = k; const v = VIEWS[k];
    camera.position.set(...v.pos); controls.target.set(...v.tgt); controls.update();
    ceiling.visible = v.ceil; markPT();
    for (const b of document.querySelectorAll('[data-cam]')) b.setAttribute('aria-pressed', b.dataset.cam === k);
  }
  if (import.meta.env?.DEV) window.__chopperCam = (pos, tgt) => { camera.position.set(...pos); controls.target.set(...tgt); controls.update(); };
  $('v3-fronts').addEventListener('click', () => {
    if (ptOn) stopPT();
    const any = fronts.some(p => openFronts.has(p.userData.front.key));
    if (any) openFronts.clear(); else for (const p of fronts) openFronts.add(p.userData.front.key);
    $('v3-fronts').textContent = any ? 'Öppna alla luckor' : 'Stäng alla luckor';
  });
  $('cams').addEventListener('click', e => { const b = e.target.closest('[data-cam]'); if (b) goView(b.dataset.cam); });

  // ----- loop -----
  let visible = false, dirty = true, raf = 0, ptOn = false, pt = null, ptDirty = true, vr = null, shadowsDirty = false;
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
  // ----- vilket grafikkort som ritar -----
  // WebGL berättar vilken GPU webbläsaren använder. Visas vid Rendera-knappen, med en varning om det
  // är ett inbyggt grafikkort eller ingen GPU alls (programvarurendering).
  function gpuInfo() {
    let raw = '';
    try {
      const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
      raw = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
    } catch { /* okänt */ }
    // Chrome och Edge: "ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x00002786) Direct3D11 vs_5_0 ps_5_0, D3D11)"
    let name = raw;
    const inner = /^ANGLE \((.*)\)$/.exec(raw);
    if (inner) {
      const parts = inner[1].split(/,\s*/);
      name = (parts[1] || parts[0]).replace(/^ANGLE \w+ Renderer:\s*/i, '').replace(/\s*\(0x[0-9a-f]+\).*$/i, '').replace(/\s+(Direct3D|OpenGL|Vulkan).*$/i, '').replace(/\/PCIe.*$/i, '');
    }
    name = name.replace(/\s+/g, ' ').trim();
    const software = /swiftshader|llvmpipe|software|basic render|softpipe/i.test(raw);
    const integrated = !software && /intel/i.test(raw) && !/\barc\b/i.test(raw) || /radeon\(tm\) graphics|radeon graphics|vega \d+ graphics/i.test(raw);
    return {raw, name: name || 'okänt grafikkort', software, integrated};
  }
  {
    const g = gpuInfo(), el = $('v3-gpu');
    if (el) {
      el.textContent = g.software ? 'Ingen GPU (programvara)' : g.name;
      el.className = 'gpu' + (g.software ? ' bad' : g.integrated ? ' warn' : '');
      el.title = g.software
        ? `Webbläsaren ritar utan grafikkort (${g.raw}). Slå på "Använd grafikacceleration när det är tillgängligt" i webbläsarens inställningar och starta om den.`
        : g.integrated
          ? `Renderar med ${g.name}, ett inbyggt grafikkort. Om datorn har ett kraftigare: i Windows, Inställningar → System → Skärm → Grafik, sätt webbläsaren till Hög prestanda och starta om den.`
          : `Renderar med ${g.name}.`;
    }
  }

  let lastT = 0;
  function loop(t = performance.now()) {
    const dt = Math.min(0.1, Math.max(0, (t - (lastT || t)) / 1000)); lastT = t;
    const inVR = vr.active();
    if (!visible && !inVR) return;
    if (dirty) { rebuild(); if (ptOn) stopPT(); if (inVR) renderer.shadowMap.needsUpdate = true; else queueThumb(); }
    if (inVR) {
      vr.frame(dt);
      if (animateFronts() || shadowsDirty) { renderer.shadowMap.needsUpdate = true; shadowsDirty = false; }
      renderer.render(scene, camera);
      return;
    }
    controls.update();
    animateFronts(); updateSelection();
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
    const L = preset();
    const grad = new PT.GradientEquirectTexture(); grad.topColor.set(L.sky[0]); grad.bottomColor.set(L.sky[1]); grad.exponent = 2; grad.update();
    scene.environment = grad; scene.background = grad; scene.environmentIntensity = L.env; scene.backgroundIntensity = 1;
    hemi.visible = false;
    roomG.traverse(o => { if (o.userData.pane || o.userData.shadowOnly) o.visible = false; }); // fönsterglaset släpper in ljuset direkt; skuggtaket finns bara för den vanliga vyn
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
    roomG.traverse(o => { if (o.userData.pane || o.userData.shadowOnly) o.visible = true; });
    buildLights(); $('v3-status').textContent = '';
  }
  $('pt-go').addEventListener('click', () => ptOn ? stopPT() : startPT());
  $('pt-light').addEventListener('change', e => { lightMode = e.target.value; const was = ptOn; if (was) stopPT(); buildLights(); if (was) startPT(); });
  $('pt-exp').addEventListener('input', e => { expo = +e.target.value; renderer.toneMappingExposure = preset().exp * expo; if (pt && ptOn) pt.reset?.(); });
  $('pt-save').addEventListener('click', async () => {
    const blob = await new Promise(r => renderer.domElement.toBlob(r, 'image/png'));
    if (!blob) return toast('Ingen bild att spara');
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = `chopper-${(V.name || 'variant').replace(/[^\wåäöÅÄÖ -]/g, '').trim() || 'kok'}.png`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  });
  // ----- välja, öppna luckor, flytta och ändra storlek i 3D -----
  // Klick på en lucka eller låda öppnar eller stänger den (och markerar objektet). Ett markerat objekt
  // går att dra längs golvet, och i de blå kulorna ändras längd och djup, som i planen.
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const selG = new THREE.Group(); scene.add(selG);
  let shownSel = null, shownKey = '', act = null;
  const hdlMat = new THREE.MeshBasicMaterial({color: '#1f5fa8', depthTest: false, transparent: true, opacity: 0.95});
  const hdlGeo = new THREE.SphereGeometry(0.028, 20, 14);
  function animateFronts() {
    let moving = false;
    for (const p of fronts) {
      const want = openFronts.has(p.userData.front.key) ? 1 : 0, t = p.userData.t;
      if (Math.abs(want - t) < 0.001) continue;
      moving = true;
      p.userData.t = t + Math.sign(want - t) * Math.min(Math.abs(want - t), 0.08);
      poseFront(p);
    }
    return moving;
  }
  function itemGroup(id) { return itemsG.children.find(o => o.userData.id === id && o.isGroup); }
  function updateSelection() {
    const ids = selList(), id = ids.length === 1 ? ids[0] : null, it = id && V.items.find(i => i.id === id);
    const key = JSON.stringify([ids, ids.map(x => { const o = V.items.find(i => i.id === x); return o && [o.x, o.y, o.rot, o.w, o.d]; }), itemsG.children.length]);
    if (key === shownKey) return;
    shownSel = id; shownKey = key; selG.clear();
    for (const x of ids) { const g = itemGroup(x); if (!g) continue; const bh = new THREE.BoxHelper(g, '#1f5fa8'); bh.material.depthTest = false; bh.renderOrder = 10; selG.add(bh); }
    if (!it) return;
    const top = (Z0(it) + H(it)) * M + 0.03;
    for (const side of edit3D.sides(it)) {
      const [sx, sy] = {l: [-1, 0], r: [1, 0], b: [0, -1], f: [0, 1]}[side];
      const [px, py] = toWorld(it, sx * W(it) / 2, sy * D(it) / 2);
      const m = new THREE.Mesh(hdlGeo, hdlMat); m.position.set(px * M, top, py * M); m.renderOrder = 11; m.userData.side = side;
      const [ax, ay] = toWorld(it, sx * W(it) / 2 + sx * 10, sy * D(it) / 2 + sy * 10); m.userData.axis = new THREE.Vector3((ax - px) * M, 0, (ay - py) * M).normalize();
      selG.add(m);
    }
  }
  function recountSources() { sources = 0; shadowed = 0; itemsG.traverse(o => { if (o.isLight) { sources++; if (o.castShadow) shadowed++; } }); }
  function rebuildItem(id) {
    const old = itemGroup(id); if (old) itemsG.remove(old);
    recountSources();
    for (let i = fronts.length - 1; i >= 0; i--) if (fronts[i].userData.front.key.startsWith(id + ':')) fronts.splice(i, 1);
    const it = V.items.find(i => i.id === id); if (it) itemsG.add(buildItem(it));
  }
  function pick(e) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(ndc, camera);
  }
  function onPlane(e, h) { pick(e); const p = new THREE.Vector3(); return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -h), p) ? [p.x / M, p.z / M] : null; }
  renderer.domElement.addEventListener('pointerdown', e => {
    act = {x: e.clientX, y: e.clientY, moved: false};
    if (e.button !== 0 || ptOn) return;
    pick(e);
    const hh = ray.intersectObjects(selG.children.filter(o => o.userData.side), false)[0];
    const id = selId(), it = id && V.items.find(i => i.id === id), add = e.shiftKey || e.ctrlKey || e.metaKey;
    if (hh && it) { // dra i en kula: ändra storlek
      act.resize = edit3D.resizeStart(id, hh.object.userData.side); act.h = hh.object.position.y; act.id = id;
      controls.enabled = false; return;
    }
    const hit = ray.intersectObjects(itemsG.children, true).find(h => h.object.userData.id);
    const hid = hit?.object.userData.id, hitIt = hid && V.items.find(i => i.id === hid);
    if (hitIt && !add && selList().includes(hid)) { // dra i ett markerat objekt: flytta markeringen
      const p = onPlane(e, Z0(hitIt) * M);
      if (p) { act.move = edit3D.moveStart(hid, p[0], p[1]); act.h = Z0(hitIt) * M; act.id = hid; controls.enabled = false; }
    }
  }, {capture: true});
  // en dubbelpil i 3D längs den riktning kulan ändrar storleken, och en pekare i samma vinkel på skärmen
  const arrow3 = (() => {
    const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({color: '#1f5fa8', depthTest: false, transparent: true});
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.22, 10), m); shaft.rotation.z = Math.PI / 2; g.add(shaft);
    for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.06, 16), m); c.rotation.z = -s * Math.PI / 2; c.position.x = s * 0.13; g.add(c); }
    g.traverse(o => { o.renderOrder = 12; }); g.visible = false; scene.add(g); return g;
  })();
  function showArrow(h) {
    if (!h) { arrow3.visible = false; renderer.domElement.style.cursor = ''; return; }
    const ax = h.userData.axis; arrow3.position.copy(h.position); arrow3.position.y += 0.06;
    arrow3.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), ax); arrow3.visible = true;
    const a = h.position.clone().project(camera), b = h.position.clone().add(ax.clone().multiplyScalar(0.3)).project(camera);
    renderer.domElement.style.cursor = arrowCursor(Math.atan2(-(b.y - a.y), b.x - a.x) * 180 / Math.PI);
  }
  // ----- lampor: ljusstyrka och riktning direkt i 3D -----
  // Håll pekaren över en lampa: en liten panel visar dimmer, lutning och riktning. Lampan ändras medan
  // man drar, och blir ett steg att ångra när man släpper.
  const hud = document.createElement('div'); hud.className = 'lhud'; hud.hidden = true;
  renderer.domElement.parentNode.appendChild(hud);
  let hudId = null, hudHide = 0, hudEdit = null;
  function lightHud(id, cx, cy) {
    clearTimeout(hudHide);
    const it = edit3D.item(id); if (!it) return;
    const def = defOf(it), host = renderer.domElement.parentNode.getBoundingClientRect();
    if (hudId !== id) {
      hudId = id;
      const dim = it.dim ?? 100, tilt = Math.min(def.adj || 0, it.tilt ?? 0), aim = it.aim ?? 0;
      hud.innerHTML = `<div class="lh-head"><b>${def.name}</b><button type="button" class="lh-pow${dim > 0 ? ' on' : ''}" data-pow aria-label="Tänd eller släck">${dim > 0 ? 'På' : 'Av'}</button></div>
        <label>Ljusstyrka<input type="range" data-k="dim" min="0" max="100" step="5" value="${dim}"><output>${dim} %</output></label>
        ${def.adj ? `<label>Lutning<input type="range" data-k="tilt" min="0" max="${def.adj}" step="1" value="${tilt}"><output>${tilt}°</output></label>
        <label>Riktning<input type="range" data-k="aim" min="0" max="355" step="5" value="${aim}"><output>${aim}°</output></label>` : '<small>Fast armatur: bara ljusstyrkan går att ändra.</small>'}`;
    }
    hud.hidden = false;
    const x = Math.min(host.width - 230, Math.max(8, cx - host.left + 16)), y = Math.min(host.height - 150, Math.max(8, cy - host.top + 16));
    hud.style.left = x + 'px'; hud.style.top = y + 'px';
  }
  function hideHud(now) {
    clearTimeout(hudHide);
    const go = () => { if (hudEdit) return; hud.hidden = true; hudId = null; };
    if (now) go(); else hudHide = setTimeout(go, 600);
  }
  hud.addEventListener('pointerenter', () => clearTimeout(hudHide));
  hud.addEventListener('pointerleave', () => hideHud());
  const hudSet = (k, v) => {
    if (!hudId) return;
    hudEdit ||= edit3D.lightStart(hudId);
    edit3D.lightSet(hudEdit, {[k]: v});
    rebuildItem(hudId); shownKey = ''; if (ptOn) stopPT();
  };
  hud.addEventListener('input', e => {
    const k = e.target.dataset.k; if (!k) return;
    e.target.nextElementSibling.textContent = e.target.value + (k === 'dim' ? ' %' : '°');
    hudSet(k, +e.target.value);
    if (k === 'dim') { const b = hud.querySelector('[data-pow]'); b.textContent = +e.target.value > 0 ? 'På' : 'Av'; b.classList.toggle('on', +e.target.value > 0); }
  });
  hud.addEventListener('change', () => { if (hudEdit) { edit3D.lightEnd(hudEdit); hudEdit = null; } });
  hud.addEventListener('click', e => {
    if (!e.target.closest('[data-pow]')) return;
    const it = edit3D.item(hudId); if (!it) return;
    const on = (it.dim ?? 100) > 0, v = on ? 0 : (it.dimWas || 100);
    hudEdit = edit3D.lightStart(hudId); edit3D.lightSet(hudEdit, on ? {dim: 0, dimWas: it.dim ?? 100} : {dim: v});
    edit3D.lightEnd(hudEdit); hudEdit = null; rebuildItem(hudId); shownKey = '';
    const id = hudId; hudId = null; lightHud(id, e.clientX - 16, e.clientY - 16);
  });
  renderer.domElement.addEventListener('pointerleave', () => hideHud());
  renderer.domElement.addEventListener('pointermove', e => {
    if (!act && !ptOn) { pick(e); const hh = ray.intersectObjects(selG.children.filter(o => o.userData.side), false)[0]; showArrow(hh?.object); }
    if (!act) {
      const hit = ray.intersectObjects(itemsG.children, true).find(h => h.object.userData.id);
      if (hit?.object.userData.lightId) lightHud(hit.object.userData.lightId, e.clientX, e.clientY); else if (hudId) hideHud();
    }
    if (!act || (!act.move && !act.resize)) return;
    if (!act.moved && Math.hypot(e.clientX - act.x, e.clientY - act.y) < 4) return;
    act.moved = true;
    const p = onPlane(e, act.h); if (!p) return;
    const ids = act.move ? edit3D.move(act.move, p[0], p[1], e.altKey) : (edit3D.resize(act.resize, p[0], p[1], e.altKey), [act.id]);
    for (const id of ids) rebuildItem(id);
    shownKey = '';
  });
  renderer.domElement.addEventListener('pointerup', e => {
    const a = act; act = null; controls.enabled = true;
    if (!a) return;
    if (a.moved && (a.move || a.resize)) { edit3D.end(a.move || a.resize); return; }
    if (Math.hypot(e.clientX - a.x, e.clientY - a.y) > 4) return;
    pick(e);
    const hit = ray.intersectObjects(itemsG.children, true).find(h => h.object.userData.id);
    const add = e.shiftKey || e.ctrlKey || e.metaKey;
    if (!hit) { if (!add) selectItem(null); return; }
    if (add) { selectItem(hit.object.userData.id, true); return; }
    // en lucka eller låda: öppna eller stäng
    let o = hit.object; while (o && !o.userData.front && o.parent !== itemsG) o = o.parent;
    if (o && o.userData.front) {
      if (ptOn) stopPT();
      const k = o.userData.front.key;
      if (openFronts.has(k)) openFronts.delete(k); else openFronts.add(k);
    }
    selectItem(hit.object.userData.id);
  });

  // ----- VR -----
  // Var man kan gå (meter): inne i köket, eller på hela våningen när den är inritad; inte genom väggar
  // och inte in i skåp och öar som står på golvet (överskåp, lampor och sånt på bänken går man under).
  let walkCache = null;
  function blockers() {
    if (walkCache?.items === V.items && walkCache.room === R.room) return walkCache.list;
    const list = V.items.filter(it => { const k = kindOf(it); return Z0(it) < 100 && H(it) > 20 && !['light', 'tap', 'sink', 'hob'].includes(k); }).map(it => footprint(it, -12));
    walkCache = {items: V.items, room: R.room, list};
    return list;
  }
  function walkable(x, z) {
    const px = x / M, pz = z / M, r = 14;
    const b = R.room.bounds;
    if (b) { if (px < b[0] + 10 || pz < b[1] + 10 || px > b[0] + b[2] - 10 || pz > b[1] + b[3] - 10) return false; }
    else if (!pointInPoly([px, pz], R.room.kitchen)) return false;
    for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) for (const w of R.room.walls) if (pointInPoly([px + dx, pz + dz], w)) return false;
    for (const f of blockers()) if (pointInPoly([px, pz], f)) return false;
    return true;
  }
  // Var man står när VR börjar: som om man just kommit in genom köksdörren (eller mitt i köket om det
  // saknas en öppning), på en plats med fritt runt omkring, vänd mot köksmitten.
  function startPose() {
    const [x, y, w, h] = kitchenBox(), cx = (x + w / 2) * M, cz = (y + h / 2) * M;
    const face = (px, pz) => ({x: px, z: pz, yaw: Math.atan2(-(cx - px), -(cz - pz))});
    const ref = VIEWS.o0 ? [VIEWS.o0.pos[0], VIEWS.o0.pos[2]] : [cx, cz];
    const roomy = (px, pz) => [0, 1, 2, 3, 4, 5, 6, 7].every(i => walkable(px + Math.cos(i * Math.PI / 4) * 0.45, pz + Math.sin(i * Math.PI / 4) * 0.45));
    let best = null;
    for (let gx = x + 20; gx < x + w - 20; gx += 10) for (let gz = y + 20; gz < y + h - 20; gz += 10) {
      const px = gx * M, pz = gz * M;
      if (!walkable(px, pz)) continue;
      const sc = Math.hypot(px - ref[0], pz - ref[1]) + (roomy(px, pz) ? 0 : 5);
      if (!best || sc < best.s) best = {s: sc, x: px, z: pz};
    }
    return best ? face(best.x, best.z) : face(cx, cz);
  }
  const shown = o => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
  // vad en hand pekar på: en lucka eller låda, en lampa, eller bara en yta (väggar och golv, för att rikta lampor)
  function vrPick(ray, skipLamp) {
    const hits = ray.intersectObjects([itemsG, roomG], true);
    for (const h of hits) {
      if (!shown(h.object) || h.object.userData.shadowOnly) continue;
      let o = h.object, lamp = null, front = null;
      for (let q = o; q && q !== itemsG && q !== roomG; q = q.parent) { if (q.userData.lightId) lamp = q.userData.lightId; if (!front && q.userData.front) front = q; }
      if (skipLamp && lamp === skipLamp) continue;
      return {point: h.point, front, lamp};
    }
    return null;
  }
  // Lampor i VR: tänds, släcks och dimras direkt på ljuskällorna (utan att bygga om, vilket hackar i
  // headsetet), riktas genom att lampan byggs om några gånger i sekunden. Ändringarna prövas bara; de
  // sparas först när man väljer det i menyn, annars återställs de när man lämnar VR.
  const lampState = new Map();
  let lampBefore = null;
  const lampOf = id => { let st = lampState.get(id); if (!st) { const it = edit3D.item(id); if (!it) return null; st = {h: edit3D.lightStart(id), orig: {dim: it.dim, tilt: it.tilt, aim: it.aim}, lastOn: 100}; lampBefore ??= st.h.before; lampState.set(id, st); } return st; };
  function liveDim(id) {
    const g = itemGroup(id), it = edit3D.item(id); if (!g || !it) return;
    const want = Math.max(0, Math.min(100, it.dim ?? 100)) / 100, built = g.userData.builtDim ?? 1;
    if (want > 0 && !built) { rebuildItem(id); shadowsDirty = true; return; }
    g.traverse(o => {
      if (o.isLight) { o.userData.base ??= o.intensity / Math.max(built, 1e-3); o.intensity = o.userData.base * want; }
      else if (o.isMesh && o.userData.lightId && o.material?.isMeshBasicMaterial) o.visible = want > 0;
    });
    shadowsDirty = true;
  }
  const vrLamps = {
    toggle(id) {
      const st = lampOf(id); if (!st) return;
      const cur = edit3D.item(id).dim ?? 100;
      if (cur > 0) st.lastOn = cur;
      edit3D.lightSet(st.h, {dim: cur > 0 ? 0 : (st.lastOn || 100)}); liveDim(id);
    },
    dim(id, delta) {
      const st = lampOf(id); if (!st) return;
      const it = edit3D.item(id), cur = it.dim ?? 100, nd = Math.round(Math.max(5, Math.min(100, cur + delta)));
      if (nd !== cur) { edit3D.lightSet(st.h, {dim: nd}); liveDim(id); }
    },
    aimAt(id, point) {
      const it = edit3D.item(id), def = it && defOf(it), g = itemGroup(id); if (!def?.adj || !g) return false;
      const st = lampOf(id);
      const local = g.worldToLocal(point.clone()), o = new THREE.Vector3(0, (Z0(it) + (def.mount === 'pendant' ? 0 : 0)) * M, 0), dv = local.sub(o);
      if (dv.lengthSq() < 1e-4) return false; dv.normalize();
      const tilt = Math.round(Math.min(def.adj, Math.acos(Math.max(-1, Math.min(1, -dv.y))) * 180 / Math.PI));
      const aim = tilt < 1 ? (it.aim ?? 0) : Math.round(((Math.atan2(dv.x, dv.z) * 180 / Math.PI) % 360 + 360) % 360);
      if (tilt === (it.tilt ?? 0) && aim === (it.aim ?? 0)) return true;
      edit3D.lightSet(st.h, {tilt, aim}); rebuildItem(id); shadowsDirty = true;
      return true;
    },
    release(id) { rebuildItem(id); shadowsDirty = true; },
    revert() {
      for (const [id, st] of lampState) { edit3D.lightSet(st.h, st.orig); rebuildItem(id); }
      lampState.clear(); lampBefore = null; shadowsDirty = true;
    },
    save() { if (lampBefore) edit3D.vrSave(lampBefore); lampState.clear(); lampBefore = null; },
  };
  const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const fire = (el, type) => el && el.dispatchEvent(new Event(type, {bubbles: true}));
  vr = kitchenVR({
    renderer, scene, camera,
    back: edit3D.vrBack?.() || null,
    info: () => edit3D.vrInfo(),
    walkable, startPose, pick: vrPick,
    toggleFront(p) { const k = p.userData.front.key; if (openFronts.has(k)) openFronts.delete(k); else openFronts.add(k); },
    openAll(on) { if (on) for (const p of fronts) openFronts.add(p.userData.front.key); else openFronts.clear(); },
    lamps: vrLamps,
    lightMode: () => lightMode,
    setLightMode(m) { const el = $('pt-light'); if (el) { el.value = m; fire(el, 'change'); } shadowsDirty = true; vr.redrawMenu(); },
    study() { const S = sunState(); const t = +($('sun-time')?.value || 840); return {on: !!S.on, label: hhmm(t)}; },
    setStudy(on) { const el = $('pt-sun'); if (el) { el.checked = on; fire(el, 'change'); } shadowsDirty = true; },
    stepTime(d) { const el = $('sun-time'); if (!el) return; el.value = Math.max(+el.min, Math.min(+el.max, +el.value + d)); fire(el, 'input'); shadowsDirty = true; },
    onStart() {
      if (ptOn) stopPT();
      vrMode = true; dirty = true; visible = true;
      renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
      ceiling.visible = true; selG.visible = false; arrow3.visible = false; hideHud(true);
      document.body.classList.add('in-vr');
    },
    onEnd() {
      vrMode = false; dirty = true; renderer.shadowMap.autoUpdate = true; selG.visible = true;
      document.body.classList.remove('in-vr');
      resize(); goView(curView);
    },
  });

  // En liten bild av varianten (översikten) till VR-menyn, en stund efter att köket ritats om
  let thumbTimer = 0;
  function queueThumb() {
    clearTimeout(thumbTimer);
    thumbTimer = setTimeout(() => {
      if (!visible || ptOn || vr.active() || dirty || !edit3D.saveThumb || !VIEWS.over) return;
      const keep = {pos: camera.position.clone(), tgt: controls.target.clone(), ceil: ceiling.visible, size: renderer.getSize(new THREE.Vector2()), pr: renderer.getPixelRatio(), sel: selG.visible, arrow: arrow3.visible, aspect: camera.aspect};
      const v = VIEWS.over; camera.position.set(...v.pos); camera.lookAt(...v.tgt); ceiling.visible = false; selG.visible = false; arrow3.visible = false;
      renderer.setPixelRatio(1); renderer.setSize(480, 300, false); camera.aspect = 480 / 300; camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      const url = renderer.domElement.toDataURL('image/jpeg', 0.8);
      camera.position.copy(keep.pos); controls.target.copy(keep.tgt); controls.update(); ceiling.visible = keep.ceil; selG.visible = keep.sel; arrow3.visible = keep.arrow;
      renderer.setPixelRatio(keep.pr); renderer.setSize(keep.size.x, keep.size.y, false); camera.aspect = keep.aspect; camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      edit3D.saveThumb(url);
    }, 2500);
  }
  if (import.meta.env?.DEV) window.__vr = {walkable, startPose, pick: vrPick, lamps: vrLamps, kit: vr, ray: () => ray, openFronts, fronts, render: () => renderer.render(scene, camera), itemGroup};
  vrSupported().then(ok => { const b = $('pt-vr'); if (b) b.hidden = !ok; });
  $('pt-vr')?.addEventListener('click', () => vr.enter().catch(e => toast('VR kunde inte starta: ' + e.message)));

  window.K3D = {
    /** VR: start (needs a tap unless granted), or start by itself when arriving from the VR menu. */
    enterVR: () => vr.enter(),
    autoVR: () => vr.auto(),
    dispose() { renderer.setAnimationLoop(null); renderer.dispose(); renderer.domElement.remove(); window.K3D = null; },
    sceneDirty() { dirty = true; },
    /** Only the sun moved (light study month, time, place or north): move it without rebuilding the kitchen. */
    sunChanged() { if (!visible) { dirty = true; return; } if (ptOn) { stopPT(); startPT(); } else buildLights(); },
    /** A light's dimmer or direction changed elsewhere (the properties panel): redraw just that light. */
    lightChanged(id) { if (!visible) return; rebuildItem(id); shownKey = ''; },
    /** Where an item's light fittings are on the screen (client px), or null when it has none in view. */
    screenOf(id) {
      const g = itemGroup(id); if (!g) return null;
      let m = null; g.traverse(o => { if (!m && o.isMesh && o.userData.lightId) m = o; }); if (!m) return null;
      const v = m.getWorldPosition(new THREE.Vector3()).project(camera), r = renderer.domElement.getBoundingClientRect();
      return Math.abs(v.x) > 1 || Math.abs(v.y) > 1 ? null : [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height];
    },
    closeAll() { openFronts.clear(); },
    show() { visible = true; document.body.classList.remove('pt'); resize(); dirty = true; },
    hide() { visible = false; if (ptOn) stopPT(); },
    /** The camera views the room offers (for printing). */
    views() { if (dirty) rebuild(); return Object.entries(VIEWS).map(([key, v]) => ({key, name: v.name})); },
    /** A picture of one view ('current': as the 3D view shows it now) at w × h pixels, as a JPEG data URL. */
    capture(key, w, h) {
      if (dirty) rebuild();
      if (ptOn) stopPT();
      const keep = {pos: camera.position.clone(), tgt: controls.target.clone(), ceil: ceiling.visible, size: renderer.getSize(new THREE.Vector2()), pr: renderer.getPixelRatio(), sel: selG.visible, arrow: arrow3.visible};
      if (key !== 'current') { const v = VIEWS[key]; if (!v) return null; camera.position.set(...v.pos); controls.target.set(...v.tgt); controls.update(); ceiling.visible = v.ceil; }
      selG.visible = false; arrow3.visible = false;
      renderer.setPixelRatio(1); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      const url = renderer.domElement.toDataURL('image/jpeg', 0.9);
      camera.position.copy(keep.pos); controls.target.copy(keep.tgt); controls.update(); ceiling.visible = keep.ceil; selG.visible = keep.sel; arrow3.visible = keep.arrow;
      renderer.setPixelRatio(keep.pr); renderer.setSize(keep.size.x, keep.size.y, false); resize(); dirty = true;
      return url;
    },
  };
  rebuild();
  K3D.show(); renderer.setAnimationLoop(loop);
  $('v3-status').textContent = '';
}
