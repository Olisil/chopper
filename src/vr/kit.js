// Shared pieces for Chopper's VR (the Nassau VR menu and a kitchen in VR): flat panels drawn on a canvas,
// the two hands with a pointing ray, and the controller buttons, read the same way as in Viztus:
// left stick walks, right stick turns (sideways) or teleports (forward), trigger chooses, Y/B opens the menu,
// holding X/A leaves VR.
import * as THREE from 'three';

export const FONT = 'Inter, "Hubot Sans", system-ui, sans-serif';
export const INK = '#f6f6f6', DIM = 'rgba(246,246,246,0.62)', ACCENT = '#e8772e';

/** Rounded rectangle path on a 2D context. */
export function rr(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

/** Text cut to a width, with an ellipsis. */
export function fit(c, t, w) {
  t = String(t ?? '');
  if (c.measureText(t).width <= w) return t;
  while (t.length > 1 && c.measureText(t + '…').width > w) t = t.slice(0, -1);
  return t + '…';
}

/**
 * A flat panel in the room, drawn on a canvas. draw(c, ui) paints it and adds buttons with ui.button(...);
 * pointing with a hand highlights a button, the trigger presses it.
 */
export function panel({ width = 1, px = 1024, ph = 768, draw }) {
  const canvas = document.createElement('canvas'); canvas.width = px; canvas.height = ph;
  const c = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const h = width * ph / px;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: true, toneMapped: false }));
  mesh.renderOrder = 20;
  const P = { mesh, canvas, c, tex, hits: [], hover: -1, width, height: h, dirty: true, px, ph };
  P.redraw = () => {
    P.hits = [];
    c.clearRect(0, 0, px, ph);
    const ui = {
      button: (x, y, w, bh, label, fn, kind = '', opts = {}) => {
        const i = P.hits.length, on = P.hover === i, dis = !!opts.disabled;
        P.hits.push({ x, y, w, h: bh, fn: dis ? null : fn });
        c.fillStyle = kind === 'primary' ? (on ? '#ff9450' : ACCENT) : kind === 'ghost' ? (on ? 'rgba(246,246,246,0.16)' : 'rgba(246,246,246,0)') : on ? 'rgba(246,246,246,0.26)' : 'rgba(246,246,246,0.12)';
        if (opts.active) c.fillStyle = on ? '#ff9450' : ACCENT;
        rr(c, x, y, w, bh, opts.radius ?? Math.min(bh / 2, 40)); c.fill();
        if (kind === 'ghost') { c.strokeStyle = 'rgba(246,246,246,0.35)'; c.lineWidth = 3; c.stroke(); }
        c.fillStyle = dis ? 'rgba(246,246,246,0.35)' : kind === 'primary' || opts.active ? '#1d1208' : INK;
        c.font = `${opts.weight || 500} ${opts.size || 34}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(fit(c, label, w - 24), x + w / 2, y + bh / 2 + 1); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
        return i;
      },
      /** An area that reacts like a button but is drawn by the caller (cards). */
      area: (x, y, w, bh, fn) => { P.hits.push({ x, y, w, h: bh, fn }); return P.hits.length - 1; },
      hovered: (i) => P.hover === i,
    };
    draw(c, ui);
    tex.needsUpdate = true; P.dirty = false;
  };
  const inv = new THREE.Matrix4(), loc = new THREE.Vector3();
  /** Where a ray meets the panel: {i: button index or -1, t: distance}, or null. */
  P.hit = (ray) => {
    if (!mesh.visible) return null;
    const hit = ray.intersectObject(mesh, false)[0];
    if (!hit) return null;
    inv.copy(mesh.matrixWorld).invert(); loc.copy(hit.point).applyMatrix4(inv);
    const u = (loc.x / width + 0.5) * px, v = (0.5 - loc.y / h) * ph;
    return { i: P.hits.findIndex((b) => u >= b.x && u <= b.x + b.w && v >= b.y && v <= b.y + b.h), t: hit.distance, point: hit.point };
  };
  P.setHover = (i) => { if (i !== P.hover) { P.hover = i; P.dirty = true; } };
  P.press = (i) => { const b = P.hits[i]; if (b?.fn) { b.fn(); P.dirty = true; return true; } return false; };
  /** Places the panel in front of the head, facing it. */
  P.placeBefore = (head, dist = 1.2, dy = -0.1) => {
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(head.q); f.y = 0; if (f.lengthSq() < 1e-4) f.set(0, 0, -1); f.normalize();
    mesh.position.copy(head.p).addScaledVector(f, dist); mesh.position.y = head.p.y + dy;
    mesh.lookAt(head.p.x, mesh.position.y, head.p.z);
  };
  return P;
}

/**
 * The two hands: a pointing ray with a dot where it lands, and a small controller shape. Lives in the rig,
 * so it follows when the walker moves or turns.
 */
export function hands(renderer, rig) {
  const H = { left: null, right: null, list: [] };
  const rayGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
  for (let i = 0; i < 2; i++) {
    const ctrl = renderer.xr.getController(i), grip = renderer.xr.getControllerGrip(i);
    const line = new THREE.Line(rayGeo, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthTest: false }));
    line.renderOrder = 30; line.scale.z = 3; ctrl.add(line);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false }));
    dot.renderOrder = 31; dot.visible = false; rig.add(dot);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.07, 4, 12), new THREE.MeshStandardMaterial({ color: '#2a2a2e', roughness: 0.5 }));
    body.rotation.x = Math.PI / 2 - 0.5; body.position.set(0, -0.01, 0.04); grip.add(body);
    rig.add(ctrl, grip);
    const h = { i, ctrl, grip, line, dot, src: null, side: null, prev: [], sel: false, ray: new THREE.Raycaster() };
    // hands without controllers pinch instead of pulling the trigger
    ctrl.addEventListener('selectstart', () => { h.sel = true; }); ctrl.addEventListener('selectend', () => { h.sel = false; });
    ctrl.addEventListener('connected', (e) => { h.src = e.data; h.side = e.data.handedness; if (h.side === 'left' || h.side === 'right') H[h.side] = h; });
    ctrl.addEventListener('disconnected', () => { if (h.side && H[h.side] === h) H[h.side] = null; h.src = null; h.side = null; });
    H.list.push(h);
  }
  const o = new THREE.Vector3(), q = new THREE.Quaternion(), d = new THREE.Vector3();
  /** Points each hand's raycaster along its ray. */
  H.update = () => {
    for (const h of H.list) {
      if (!h.src) continue;
      h.ctrl.updateMatrixWorld(true);
      h.ctrl.getWorldPosition(o); h.ctrl.getWorldQuaternion(q);
      d.set(0, 0, -1).applyQuaternion(q);
      h.ray.set(o, d); h.ray.far = 30;
    }
  };
  /** Shows the ray's end at a point (or a default length). */
  H.aim = (h, point) => {
    if (!h) return;
    if (point) { h.dot.visible = true; h.dot.position.copy(point); h.dot.parent.worldToLocal(h.dot.position); h.line.scale.z = Math.max(0.05, h.ray.ray.origin.distanceTo(point)); }
    else { h.dot.visible = false; h.line.scale.z = 1.2; }
  };
  /** Buttons that went down this frame on a hand: {trigger, grip, ax, by, stick}; and those held. */
  H.buttons = (h) => {
    if (!h) return { held: {}, down: {}, up: {} };
    const b = h?.src?.gamepad?.buttons || [], now = b.map((x) => !!x.pressed), was = h.prev;
    if (h?.sel) now[0] = true;
    h.prev = now;
    const down = (k) => now[k] && !was[k];
    return { held: { trigger: now[0], grip: now[1], ax: now[4], by: now[5] }, down: { trigger: down(0), grip: down(1), ax: down(4), by: down(5), stick: down(3) }, up: { trigger: was[0] && !now[0], grip: was[1] && !now[1] } };
  };
  /** The thumbstick of a hand, with a dead zone: [x, y], y negative is forward. */
  H.stick = (h) => {
    const a = h?.src?.gamepad?.axes || [];
    const x = a.length >= 4 ? a[2] : a[0] || 0, y = a.length >= 4 ? a[3] : a[1] || 0;
    const dz = (v) => (Math.abs(v) < 0.15 ? 0 : v);
    return [dz(x), dz(y)];
  };
  return H;
}

/** The head's pose in the world: {p, q}. */
export function headPose(camera) {
  const p = new THREE.Vector3(), q = new THREE.Quaternion();
  camera.getWorldPosition(p); camera.getWorldQuaternion(q);
  return { p, q };
}

/** Turns the rig around the head (snap turn), so the head stays where it is. */
export function turnRig(rig, head, angle) {
  const off = rig.position.clone().sub(head); off.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
  rig.position.copy(head).add(off); rig.rotation.y += angle;
}

/**
 * Teleport: an arc from the hand that lands on the floor. ok(x, z) says whether a spot can be walked to.
 * update(hand) draws it and returns the landing point (or null); hide() takes it away.
 */
export function teleportArc(scene, ok) {
  const N = 48, pos = new Float32Array(N * 3), geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.LineBasicMaterial({ color: '#7fc4ff', transparent: true, opacity: 0.9, depthTest: false });
  const line = new THREE.Line(geo, mat); line.frustumCulled = false; line.renderOrder = 30; line.visible = false; scene.add(line);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.2, 40), new THREE.MeshBasicMaterial({ color: '#7fc4ff', transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.renderOrder = 30; ring.visible = false; scene.add(ring);
  const p = new THREE.Vector3(), v = new THREE.Vector3();
  return {
    update(h) {
      if (!h?.src) { this.hide(); return null; }
      p.copy(h.ray.ray.origin); v.copy(h.ray.ray.direction).multiplyScalar(6.5);
      let land = null, n = 0;
      for (let i = 0; i < N; i++) {
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; n = i + 1;
        const dt = 0.035, ny = p.y + v.y * dt - 4.9 * dt * dt;
        if (ny <= 0.002) { const t = p.y / Math.max(1e-4, p.y - ny); land = new THREE.Vector3(p.x + v.x * dt * t, 0.002, p.z + v.z * dt * t); pos[n * 3] = land.x; pos[n * 3 + 1] = land.y; pos[n * 3 + 2] = land.z; n++; break; }
        p.x += v.x * dt; p.z += v.z * dt; p.y = ny; v.y -= 9.8 * dt;
      }
      geo.setDrawRange(0, n); geo.attributes.position.needsUpdate = true; geo.computeBoundingSphere();
      const good = !!land && ok(land.x, land.z);
      mat.color.set(good ? '#7fc4ff' : '#ff6b5b'); ring.material.color.set(good ? '#7fc4ff' : '#ff6b5b');
      line.visible = true; ring.visible = !!land; if (land) ring.position.copy(land);
      return good ? land : null;
    },
    hide() { line.visible = false; ring.visible = false; },
  };
}

/** Whether this browser can show VR (a headset browser such as Meta Quest's). */
export async function vrSupported() {
  try { return !!navigator.xr && (await navigator.xr.isSessionSupported('immersive-vr')); } catch { return false; }
}

/** Starts a VR session (needs a tap, unless the browser granted one on arrival). */
export function requestVR() {
  return navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking', 'layers'] });
}

/** The help card's lines: [what, does]. */
export const HELP_KITCHEN = [
  ['Vänster spak', 'gå'],
  ['Höger spak i sidled', 'snurra'],
  ['Höger spak framåt', 'teleportera (släpp för att gå)'],
  ['Trigger', 'öppna och stäng luckor, lådor, kyl och frys · tänd och släck'],
  ['Håll greppet mot en lampa', 'rikta den dit du pekar · spaken upp och ner ändrar ljusstyrkan'],
  ['Y eller B', 'meny'],
  ['Håll X eller A', 'lämna VR'],
];
