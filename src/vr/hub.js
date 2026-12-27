// Nassau VR (www.nassau.se/chopper/vr/): sign in, then step into VR and choose a Viztus tour or a Chopper
// kitchen and variant, each with a picture. Choosing one goes to it; in the headset the next page goes on
// in VR by itself (Meta Quest's browser lets a page continue a VR session when it was opened from one).
import '../app.css';
import './hub.css';
import * as THREE from 'three';
import { clerkInstance, currentUser, DEV_MODE, loadAuth, onAuth, sessionToken } from '../lib/auth';
import { fetchServices, PROBE } from '../lib/services';
import { listProjects, loadProject, getThumbs, thumbBlob } from '../lib/storage';
import { chopperLogo, themeButton } from '../planner/shell.js';
import { compileRoom, setRoom, R } from '../planner/room.js';
import { footprint, defOf, kindOf, Z0 } from '../planner/core.js';
import { DEFAULT_STYLE } from '../planner/catalog.js';
import { resolveFront } from '../planner/fronts.js';
import { panel, hands, headPose, requestVR, vrSupported, rr, fit, FONT, INK, DIM, ACCENT } from './kit.js';

const root = document.getElementById('root');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const BASE = import.meta.env.BASE_URL.replace(/\/?$/, '/');
const HERE = location.href.split(/[?#]/)[0];

// ---------------------------------------------------------------- what can be shown
/** Viztus tours (from Probe) and Chopper kitchens with their variants. */
const DATA = { name: '', tours: [], kitchens: [], chopper: false };

async function loadTours() {
  if (DEV_MODE) return [{ id: 'demo', title: 'Hemma', subtitle: 'Stora Mossens Backe 3', link: 'https://viztus.com/?t=demo', thumb: null }];
  const t = await sessionToken();
  const r = await fetch(`${PROBE}/api/services/vr/tours`, { headers: { authorization: `Bearer ${t}`, accept: 'application/json' } });
  if (!r.ok) throw new Error(`Probe ${r.status}`);
  return (await r.json()).tours || [];
}
async function loadKitchens(orgs) {
  const scopes = [null, ...orgs.filter((o) => !o.archived).map((o) => o.id)];
  const lists = await Promise.all(scopes.map((s) => listProjects(s).catch(() => [])));
  const metas = lists.flat();
  const out = await Promise.all(metas.map(async (m) => {
    try {
      const [p, th] = await Promise.all([loadProject(m.id), getThumbs(m.id).catch(() => ({}))]);
      const org = m.org ? orgs.find((o) => o.id === m.org)?.name : null;
      return { id: m.id, name: p.name, org, updated: p.updated, room: p.doc.room, variants: (p.doc.variants || []).map((v) => ({ id: v.id, name: v.name || 'Variant', v, thumb: !!th[v.id] })) };
    } catch { return null; }
  }));
  return out.filter(Boolean).sort((a, b) => b.updated - a.updated);
}

const kitchenUrl = (k, v) => `${new URL(BASE, location.href).href}?k=${encodeURIComponent(k.id)}&v=${encodeURIComponent(v.id)}&vr=1`;
const tourUrl = (t) => `${t.link}${t.link.includes('?') ? '&' : '?'}vr=1&back=${encodeURIComponent(HERE)}`;

// ---------------------------------------------------------------- pictures
// Tours: one of their 360 photos, cut to the middle. Kitchens: the variant's picture from Chopper's 3D view,
// or (until one exists) a small plan drawn from the variant itself.
const pics = new Map(); // key → canvas 480×300
const PW = 480, PH = 300;
function picCanvas() { const c = document.createElement('canvas'); c.width = PW; c.height = PH; return c; }
async function blobImage(b) { return createImageBitmap(b); }
async function tourPic(t) {
  if (pics.has('t:' + t.id)) return pics.get('t:' + t.id);
  const c = picCanvas(), g = c.getContext('2d');
  g.fillStyle = '#2b2346'; g.fillRect(0, 0, PW, PH);
  try {
    if (!t.thumb) throw 0;
    const r = await fetch(t.thumb, { headers: { authorization: `Bearer ${await sessionToken()}` } });
    if (!r.ok) throw 0;
    const img = await blobImage(await r.blob());
    // a 360 photo is twice as wide as high; the middle part looks like an ordinary photo
    const sw = img.width * 0.3, sh = sw / (PW / PH);
    g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, PW, PH);
  } catch { placeholder(g, 'Viztus', '#7b5cff'); }
  pics.set('t:' + t.id, c); return c;
}
async function variantPic(k, v) {
  const key = `k:${k.id}:${v.id}`;
  if (pics.has(key)) return pics.get(key);
  const c = picCanvas(), g = c.getContext('2d');
  let done = false;
  if (v.thumb) { try { const b = await thumbBlob(k.id, v.id); if (b) { g.drawImage(await blobImage(b), 0, 0, PW, PH); done = true; } } catch { /* plan below */ } }
  if (!done) { try { planPic(g, k.room, v.v); } catch { placeholder(g, 'Chopper', ACCENT); } }
  pics.set(key, c); return c;
}
function placeholder(g, t, col) {
  g.fillStyle = '#24242a'; g.fillRect(0, 0, PW, PH);
  g.fillStyle = col; g.globalAlpha = 0.9; g.font = `600 44px ${FONT}`; g.textAlign = 'center'; g.fillText(t, PW / 2, PH / 2 + 14); g.globalAlpha = 1; g.textAlign = 'left';
}
/** A small plan of a variant: floor, walls, and the cabinets in their front colour, seen from above. */
function planPic(g, roomSpec, v) {
  const room = compileRoom(roomSpec); setRoom(room);
  const style = { ...DEFAULT_STYLE, ...(v.style || {}) };
  const pts = room.kitchen;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs) - 30, y0 = Math.min(...ys) - 30, w = Math.max(...xs) - x0 + 30, h = Math.max(...ys) - y0 + 30;
  const s = Math.min(PW / w, PH / h), ox = (PW - w * s) / 2 - x0 * s, oy = (PH - h * s) / 2 - y0 * s;
  const P = (poly) => { g.beginPath(); poly.forEach(([x, y], i) => (i ? g.lineTo(ox + x * s, oy + y * s) : g.moveTo(ox + x * s, oy + y * s))); g.closePath(); };
  g.fillStyle = '#ece8df'; g.fillRect(0, 0, PW, PH);
  const floor = { ek: '#d9c3a0', fiskben: '#d4b98f', fiskbenljus: '#e2d2b4', klinker: '#bdbdb8', schack: '#cfcfcf', terrazzo: '#e0ddd6' }[style.floor] || '#d9c3a0';
  g.fillStyle = floor; P(pts); g.fill();
  g.fillStyle = '#2a2a2e'; for (const wpoly of room.walls) { P(wpoly); g.fill(); }
  const items = (v.items || []).filter((it) => defOf(it) && kindOf(it) !== 'light').sort((a, b) => Z0(a) - Z0(b));
  for (const it of items) {
    const f = resolveFront(it, style).spec || '#eeede8';
    const col = f.startsWith('#') ? f : f.startsWith('wood:') ? '#b48a5e' : f === 'steel' ? '#a8aaad' : '#eeede8';
    g.globalAlpha = Z0(it) >= 100 ? 0.55 : 1;
    g.fillStyle = col; P(footprint(it)); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1; g.stroke();
  }
  g.globalAlpha = 1;
}

// ---------------------------------------------------------------- the page (outside VR)
function frame(main) {
  root.innerHTML = `<div class="ch-page vr-page">
    <header class="z-app-header">
      <a class="z-logo ch-logo" href="${BASE}" aria-label="Chopper">${chopperLogo(30)}<span class="ch-tag">by Nassau</span></a>
      <span class="vr-crumb">VR</span>
      <div class="z-spacer"></div>${themeButton()}
    </header>
    <main class="vr-main">${main}</main>
  </div>`;
}
let signInEl = null;
function showSignIn() {
  frame(`<div class="vr-hero"><h1 class="z-h1">Nassau VR</h1><p class="muted">Logga in med ditt Nassau-konto, samma som i Probe, Viztus och Chopper. Sedan går du in i VR och väljer en visning eller ett kök.</p><div id="ch-signin"></div></div>`);
  signInEl = document.getElementById('ch-signin');
  const c = clerkInstance();
  if (c && signInEl) c.mountSignIn(signInEl, { routing: 'hash', forceRedirectUrl: HERE });
}
function card(href, pic, title, sub) {
  return `<a class="vr-card" href="${esc(href)}"><span class="vr-pic" data-pic="${esc(pic)}"></span><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</a>`;
}
async function showHome(supported) {
  const n = DATA.tours.length + DATA.kitchens.reduce((a, k) => a + k.variants.length, 0);
  frame(`<section class="vr-hero">
      <h1 class="z-h1">Nassau VR</h1>
      <p class="muted">Viztus-visningar och Chopper-kök i VR-headsetet${DATA.name ? `, för ${esc(DATA.name)}` : ''}.</p>
      <button class="z-btn z-btn-primary vr-go" id="go" ${supported ? '' : 'disabled'}>Gå in i VR</button>
      <p class="vr-note">${supported
        ? 'I headsetet: tryck på knappen, eller lägg till sidan bland bokmärkena för att komma hit direkt.'
        : 'Öppna den här sidan i webbläsaren i ett VR-headset, till exempel Meta Quest, och lägg till den bland bokmärkena. Här nedanför kan du öppna allt på skärmen.'}</p>
    </section>
    ${DATA.tours.length ? `<h2 class="z-h2 vr-h">Viztus-visningar</h2><div class="vr-grid">${DATA.tours.map((t) => card(t.link, 't:' + t.id, t.title, t.subtitle || t.company)).join('')}</div>` : ''}
    ${DATA.kitchens.length ? `<h2 class="z-h2 vr-h">Chopper-kök</h2><div class="vr-grid">${DATA.kitchens.flatMap((k) => k.variants.map((v) => card(`${BASE}?k=${encodeURIComponent(k.id)}&v=${encodeURIComponent(v.id)}`, `k:${k.id}:${v.id}`, k.name, v.name + (k.org ? ` · ${k.org}` : '')))).join('')}</div>` : ''}
    ${n ? '' : '<p class="muted">Du har inga visningar eller kök ännu.</p>'}`);
  document.getElementById('go')?.addEventListener('click', () => startVR());
  // the pictures, as they come
  for (const el of document.querySelectorAll('[data-pic]')) {
    const key = el.dataset.pic;
    const p = key.startsWith('t:') ? tourPic(DATA.tours.find((t) => 't:' + t.id === key)) : (() => { const [, kid, vid] = key.split(':'); const k = DATA.kitchens.find((x) => x.id === kid); return variantPic(k, k.variants.find((v) => v.id === vid)); })();
    p.then((c) => { el.appendChild(c); }).catch(() => {});
  }
}

// ---------------------------------------------------------------- VR
let three = null;
async function startVR(auto = false) {
  if (three) return;
  try {
    const s = await requestVR();
    await vrScene(s);
  } catch (e) { if (!auto) alert('VR kunde inte starta: ' + e.message); }
}
async function vrScene(session, preview = false) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor');
  renderer.domElement.className = 'vr-canvas'; document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 200);
  // en lugn kvällshimmel och ett golv att stå på
  const sky = new THREE.Mesh(new THREE.SphereGeometry(80, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'varying vec3 p; void main(){ float h = p.y; vec3 top = vec3(0.07,0.08,0.13), mid = vec3(0.20,0.17,0.24), low = vec3(0.42,0.27,0.18); vec3 c = h > 0. ? mix(mid, top, pow(h, .6)) : mix(mid, low * .5, min(1., -h * 4.)); gl_FragColor = vec4(c, 1.); }' }));
  scene.add(sky);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(6, 64), new THREE.MeshStandardMaterial({ color: '#2a2630', roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.45, 64), new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.5 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.003; scene.add(ring);
  scene.add(new THREE.HemisphereLight('#c9c4ff', '#3a2a20', 1.6));
  const rig = new THREE.Group(); rig.add(camera); scene.add(rig);
  const H = hands(renderer, rig);

  // ----- menyn -----
  const PX = 2048, PY = 1300, COLS = 4, ROWS = 2, PER = COLS * ROWS;
  const ui = { tab: DATA.tours.length || !DATA.kitchens.length ? 'tours' : 'kitchens', page: 0, kitchen: null, going: null };
  const items = () => {
    if (ui.tab === 'tours') return DATA.tours.map((t) => ({ title: t.title, sub: t.subtitle || t.company || '', pic: () => tourPic(t), go: () => go(tourUrl(t), t.title) }));
    if (ui.kitchen) { const k = ui.kitchen; return k.variants.map((v) => ({ title: v.name, sub: k.name, pic: () => variantPic(k, v), go: () => go(kitchenUrl(k, v), `${k.name} · ${v.name}`) })); }
    return DATA.kitchens.map((k) => ({ title: k.name, sub: `${k.variants.length} ${k.variants.length === 1 ? 'variant' : 'varianter'}${k.org ? ` · ${k.org}` : ''}`, pic: () => variantPic(k, k.variants[0]), go: () => { if (k.variants.length === 1) { const v = k.variants[0]; go(kitchenUrl(k, v), `${k.name} · ${v.name}`); } else { ui.kitchen = k; ui.page = 0; P.dirty = true; } } }));
  };
  const ready = new Map(); // picture canvases once loaded
  const P = panel({ width: 2.3, px: PX, ph: PY, draw: (c, b) => {
    c.fillStyle = 'rgba(20,20,24,0.92)'; rr(c, 0, 0, PX, PY, 64); c.fill();
    c.fillStyle = 'rgba(246,246,246,0.55)'; c.font = `500 30px ${FONT}`; c.letterSpacing = '6px'; c.fillText('NASSAU VR', 80, 92); c.letterSpacing = '0px';
    c.fillStyle = DIM; c.font = `400 30px ${FONT}`; c.textAlign = 'right'; c.fillText(fit(c, DATA.name, 600), PX - 80 - 300, 92); c.textAlign = 'left';
    b.button(PX - 80 - 270, 46, 270, 76, 'Lämna VR', () => session.end(), 'ghost', { size: 30 });
    if (ui.going) {
      c.fillStyle = INK; c.font = `500 64px ${FONT}`; c.textAlign = 'center'; c.fillText('Öppnar', PX / 2, PY / 2 - 40);
      c.fillStyle = DIM; c.font = `400 44px ${FONT}`; c.fillText(fit(c, ui.going, PX - 200), PX / 2, PY / 2 + 40); c.textAlign = 'left';
      return;
    }
    const nt = DATA.tours.length, nk = DATA.kitchens.length;
    b.button(80, 150, 520, 96, `Viztus-visningar · ${nt}`, () => { ui.tab = 'tours'; ui.page = 0; ui.kitchen = null; }, '', { active: ui.tab === 'tours', size: 36, disabled: !nt });
    b.button(620, 150, 520, 96, `Chopper-kök · ${nk}`, () => { ui.tab = 'kitchens'; ui.page = 0; ui.kitchen = null; }, '', { active: ui.tab === 'kitchens', size: 36, disabled: !nk });
    if (ui.kitchen) b.button(1180, 150, 420, 96, '‹ Alla kök', () => { ui.kitchen = null; ui.page = 0; }, 'ghost', { size: 34 });
    const list = items(), pages = Math.max(1, Math.ceil(list.length / PER));
    ui.page = Math.min(ui.page, pages - 1);
    if (ui.kitchen) { c.fillStyle = INK; c.font = `500 40px ${FONT}`; c.fillText(fit(c, ui.kitchen.name, 380), 1630, 212); }
    const gx = 80, gy = 290, gap = 36, cw = (PX - 2 * gx - (COLS - 1) * gap) / COLS, ph = cw * PH / PW, ch = ph + 120;
    list.slice(ui.page * PER, ui.page * PER + PER).forEach((it, i) => {
      const x = gx + (i % COLS) * (cw + gap), y = gy + Math.floor(i / COLS) * (ch + gap);
      const idx = b.area(x, y, cw, ch, it.go), on = b.hovered(idx);
      c.fillStyle = on ? 'rgba(246,246,246,0.16)' : 'rgba(246,246,246,0.06)'; rr(c, x, y, cw, ch, 28); c.fill();
      if (on) { c.strokeStyle = ACCENT; c.lineWidth = 5; c.stroke(); }
      const key = (ui.tab === 'tours' ? 't' : ui.kitchen ? 'v' : 'k') + ':' + it.title + ':' + it.sub;
      const pic = ready.get(key);
      c.save(); rr(c, x + 14, y + 14, cw - 28, ph - 28, 18); c.clip();
      if (pic) c.drawImage(pic, x + 14, y + 14, cw - 28, ph - 28); else { c.fillStyle = '#2a2a30'; c.fillRect(x + 14, y + 14, cw - 28, ph - 28); }
      c.restore();
      if (!pic && !ready.has(key + '?')) { ready.set(key + '?', true); it.pic().then((cv) => { ready.set(key, cv); P.dirty = true; }).catch(() => {}); }
      c.fillStyle = INK; c.font = `500 36px ${FONT}`; c.fillText(fit(c, it.title, cw - 40), x + 22, y + ph + 34);
      c.fillStyle = DIM; c.font = `400 28px ${FONT}`; c.fillText(fit(c, it.sub, cw - 40), x + 22, y + ph + 80);
    });
    if (!list.length) { c.fillStyle = DIM; c.font = `400 40px ${FONT}`; c.fillText(ui.tab === 'tours' ? 'Inga visningar ännu.' : 'Inga kök ännu.', gx, gy + 60); }
    if (pages > 1) {
      b.button(gx, PY - 130, 160, 90, '‹', () => { ui.page = (ui.page + pages - 1) % pages; }, '', { size: 52 });
      b.button(PX - gx - 160, PY - 130, 160, 90, '›', () => { ui.page = (ui.page + 1) % pages; }, '', { size: 52 });
      c.fillStyle = DIM; c.font = `400 34px ${FONT}`; c.textAlign = 'center'; c.fillText(`${ui.page + 1} / ${pages}`, PX / 2, PY - 72); c.textAlign = 'left';
    } else { c.fillStyle = 'rgba(246,246,246,0.4)'; c.font = `400 28px ${FONT}`; c.textAlign = 'center'; c.fillText('Peka och tryck på avtryckaren för att välja · håll X eller A för att lämna VR', PX / 2, PY - 70); c.textAlign = 'left'; }
  } });
  P.mesh.position.set(0, 1.45, -2.25); scene.add(P.mesh);
  function go(url, label) {
    ui.going = label; P.dirty = true; P.redraw();
    // still in the headset: the next page is allowed to go on in VR
    setTimeout(() => { location.href = url; }, 60);
  }

  renderer.xr.setFoveation?.(1);
  if (preview) { camera.position.set(0, 1.45, 0.35); camera.lookAt(0, 1.45, -2.25); }
  else await renderer.xr.setSession(session);
  let placed = false, last = 0, axHold = 0, flipLatch = false;
  renderer.setAnimationLoop((t) => {
    const dt = Math.min(0.1, (t - (last || t)) / 1000); last = t;
    H.update();
    if (!placed) { const hp = headPose(camera); if (hp.p.y > 0.5) { placed = true; P.mesh.position.y = Math.max(1.1, Math.min(1.7, hp.p.y - 0.05)); } }
    let hover = -1;
    for (const h of [H.right, H.left]) {
      if (!h?.src) continue;
      const bt = H.buttons(h), hit = P.hit(h.ray);
      H.aim(h, hit?.point || null);
      if (hit && hit.i >= 0 && hover < 0) hover = hit.i;
      if (bt.down.trigger && hit && hit.i >= 0) P.press(hit.i);
      const [sx] = H.stick(h);
      if (Math.abs(sx) > 0.7 && !flipLatch) { flipLatch = true; const n = Math.max(1, Math.ceil(items().length / PER)); ui.page = (ui.page + (sx > 0 ? 1 : n - 1)) % n; P.dirty = true; }
      if (Math.abs(sx) < 0.3 && h === H.right) flipLatch = false;
    }
    const ax = [H.left, H.right].some((h) => h?.src?.gamepad?.buttons?.[4]?.pressed);
    axHold = ax ? axHold + dt : 0; if (axHold > 1) { axHold = -1e9; session.end(); }
    P.setHover(hover); if (P.dirty) P.redraw();
    renderer.render(scene, camera);
  });
  session.addEventListener('end', () => { renderer.setAnimationLoop(null); renderer.dispose(); renderer.domElement.remove(); three = null; });
  three = { renderer };
}

// ---------------------------------------------------------------- start
async function boot() {
  const c = await loadAuth();
  if (!DEV_MODE && !c) { frame('<div class="vr-hero"><h1 class="z-h1">Inloggningen går inte att nå</h1><p class="muted">Nassau VR använder Nassaus inloggning, som bara fungerar på nassau.se.</p></div>'); return; }
  if (!currentUser()) return showSignIn();
  frame('<div class="vr-hero"><h1 class="z-h1">Nassau VR</h1><p class="muted">Hämtar dina visningar och kök…</p></div>');
  let s = null;
  try { s = await fetchServices(); } catch { /* Probe unreachable: show what can be shown */ }
  DATA.name = s?.user.name || currentUser()?.name || '';
  DATA.chopper = !!s?.services.chopper;
  const [tours, kitchens] = await Promise.all([
    loadTours().catch(() => []),
    DATA.chopper ? loadKitchens(s?.orgs || []).catch(() => []) : Promise.resolve([]),
  ]);
  DATA.tours = tours; DATA.kitchens = kitchens.filter((k) => k.variants.length);
  const supported = await vrSupported();
  await showHome(supported);
  // In the headset: straight into VR when the browser allows it (arriving from a VR page, or started as an installed app)
  const pwa = typeof window.getDigitalGoodsService !== 'undefined' || matchMedia('(display-mode: standalone)').matches;
  // a look at the VR menu on an ordinary screen while developing: ?vrtest
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('vrtest')) { window.__hub = { data: DATA }; return vrScene({ end() {}, addEventListener() {} }, true); }
  if (supported && (window.__xrGranted || pwa)) startVR(true);
  else if (supported) window.addEventListener('xrgranted', () => startVR(true), { once: true });
}
let was = '';
onAuth(() => { const now = currentUser()?.id || ''; if (was && now !== was) location.reload(); if (!was && now && signInEl) boot(); was = now; });
boot();
