// A Chopper kitchen in VR (WebXR on Meta Quest and other headsets). The same controls as in Viztus:
// left stick walks, right stick turns in steps (sideways) or teleports (forward, let go to go), Y/B opens
// the menu and holding X/A leaves VR. The trigger opens and closes doors and drawers (the fridge and freezer
// too) and turns lamps on and off; holding the grip on a lamp aims it where the hand points, and the stick
// then dims it. Lamp changes are only tried out unless "Spara lamporna" is chosen in the menu.
import * as THREE from 'three';
import { panel, hands, headPose, turnRig, teleportArc, requestVR, rr, fit, FONT, INK, DIM, HELP_KITCHEN } from './kit.js';

export function kitchenVR(K) {
  const { renderer, scene, camera } = K;
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');
  const rig = new THREE.Group(); rig.name = 'vr-rig'; scene.add(rig);
  const H = hands(renderer, rig);
  const arc = teleportArc(scene, (x, z) => K.walkable(x, z));
  let session = null, keep = null, menuOpen = false, mode = 'menu', helpUntil = 0, axHold = 0, snapLatch = false, tel = false;
  let grab = null; // {hand, id}
  const lampChanged = new Set();

  // ----- the menu (Y / B) and the controls card -----
  const MW = 1024, MH = 1180;
  const M = panel({ width: 0.95, px: MW, ph: MH, draw: (c, ui) => drawMenu(c, ui) });
  M.mesh.visible = false; scene.add(M.mesh);
  function drawMenu(c, ui) {
    c.fillStyle = 'rgba(22,22,26,0.94)'; rr(c, 0, 0, MW, MH, 56); c.fill();
    const eyebrow = (t) => { c.fillStyle = 'rgba(246,246,246,0.55)'; c.font = `500 24px ${FONT}`; c.letterSpacing = '5px'; c.fillText(t.toUpperCase(), 64, 82); c.letterSpacing = '0px'; };
    if (mode === 'help') {
      eyebrow('Chopper VR');
      c.fillStyle = INK; c.font = `500 58px ${FONT}`; c.fillText('Kontroller', 64, 150);
      HELP_KITCHEN.forEach(([k, v], i) => {
        const y = 200 + i * 118;
        c.fillStyle = 'rgba(246,246,246,0.08)'; rr(c, 64, y, MW - 128, 100, 30); c.fill();
        c.fillStyle = INK; c.font = `600 30px ${FONT}`; c.fillText(k, 96, y + 42);
        c.fillStyle = DIM; c.font = `400 27px ${FONT}`; c.fillText(fit(c, v, MW - 192), 96, y + 80);
      });
      ui.button(64, MH - 130, MW - 128, 90, 'Uppfattat', () => setMenu(false), 'primary');
      return;
    }
    const info = K.info();
    eyebrow('Chopper VR');
    c.fillStyle = INK; c.font = `500 52px ${FONT}`; c.fillText(fit(c, info.name, MW - 128), 64, 148);
    c.fillStyle = DIM; c.font = `400 30px ${FONT}`; c.fillText(fit(c, info.variant, MW - 128), 64, 192);
    // ljuset
    c.fillStyle = DIM; c.font = `400 28px ${FONT}`; c.fillText('Ljus', 64, 262);
    const lm = K.lightMode(), lw = (MW - 128 - 2 * 16) / 3;
    [['dag', 'Dagsljus'], ['mulet', 'Mulet'], ['kvall', 'Kväll']].forEach(([k, t], i) => ui.button(64 + i * (lw + 16), 282, lw, 84, t, () => K.setLightMode(k), '', { active: lm === k }));
    // ljusstudien: solen efter klockan
    const st = K.study();
    c.fillStyle = DIM; c.font = `400 28px ${FONT}`; c.fillText('Ljusstudie', 64, 418);
    ui.button(64, 438, 250, 84, st.on ? 'På' : 'Av', () => K.setStudy(!st.on), '', { active: st.on });
    c.fillStyle = st.on ? INK : 'rgba(246,246,246,0.35)'; c.font = `500 44px ${FONT}`; c.textAlign = 'center';
    c.fillText(st.label, 64 + 250 + (MW - 128 - 250 - 2 * 110 - 32) / 2 + 16, 494); c.textAlign = 'left';
    ui.button(MW - 64 - 220 - 12, 438, 110, 84, '−', () => K.stepTime(-60), '', { disabled: !st.on, size: 44 });
    ui.button(MW - 64 - 110, 438, 110, 84, '+', () => K.stepTime(60), '', { disabled: !st.on, size: 44 });
    // luckor och lampor
    const hw = (MW - 128 - 16) / 2;
    ui.button(64, 560, hw, 84, 'Öppna alla luckor', () => K.openAll(true));
    ui.button(64 + hw + 16, 560, hw, 84, 'Stäng alla luckor', () => K.openAll(false));
    if (lampChanged.size) {
      if (info.canSave) ui.button(64, 664, hw, 84, 'Spara lamporna', () => { K.lamps.save(); lampChanged.clear(); }, 'primary');
      ui.button(info.canSave ? 64 + hw + 16 : 64, 664, info.canSave ? hw : MW - 128, 84, 'Återställ lamporna', () => { K.lamps.revert(); lampChanged.clear(); });
    } else {
      c.fillStyle = DIM; c.font = `400 26px ${FONT}`; c.fillText('Lampor du tänder, släcker eller riktar prövas bara, tills du sparar dem.', 64, 714);
    }
    ui.button(64, 780, hw, 84, 'Kontroller', () => { mode = 'help'; M.dirty = true; });
    ui.button(64 + hw + 16, 780, hw, 84, 'Stäng menyn', () => setMenu(false), 'primary');
    if (K.back) ui.button(64, 920, MW - 128, 90, 'Tillbaka till VR-menyn', () => { setMenu(false); leaveTo(K.back); });
    ui.button(64, K.back ? 1030 : 920, MW - 128, 90, 'Lämna VR', () => { setMenu(false); session?.end(); }, 'ghost');
  }
  function setMenu(on, m = 'menu') {
    menuOpen = on; mode = m; M.mesh.visible = on; helpUntil = on && m === 'help' ? performance.now() + 25000 : 0;
    if (on) { M.placeBefore(headPose(camera), 1.05, -0.12); M.dirty = true; }
  }
  function leaveTo(url) {
    // Still in the headset: the next page may continue in VR without a tap (Meta Quest's browser allows it)
    location.href = url;
  }

  // ----- starting and ending -----
  async function enter() {
    if (session) return;
    const s = await requestVR();
    await begin(s);
  }
  async function begin(s) {
    session = s;
    keep = { pos: camera.position.clone(), quat: camera.quaternion.clone(), parent: camera.parent };
    K.onStart();
    const at = K.startPose();
    rig.position.set(at.x, 0, at.z); rig.rotation.set(0, at.yaw, 0);
    rig.add(camera); camera.position.set(0, 0, 0); camera.quaternion.identity();
    renderer.xr.setFoveation?.(1);
    await renderer.xr.setSession(s);
    s.addEventListener('end', end);
    setTimeout(() => { if (session) setMenu(true, 'help'); }, 900);
  }
  function end() {
    session = null; setMenu(false); arc.hide(); tel = false; grab = null;
    for (const h of H.list) h.dot.visible = false;
    if (lampChanged.size) { K.lamps.revert(); lampChanged.clear(); }
    if (keep) { if (keep.parent) keep.parent.add(camera); else camera.removeFromParent(); camera.position.copy(keep.pos); camera.quaternion.copy(keep.quat); keep = null; }
    rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0);
    K.onEnd();
  }

  // ----- every frame in VR -----
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let aimNext = 0;
  function frame(dt) {
    if (!session) return;
    H.update();
    const head = headPose(camera);
    const L = H.left, Rh = H.right;
    const bl = H.buttons(L), br = H.buttons(Rh);

    // meny: Y eller B; håll X eller A för att lämna
    if (bl.down.by || br.down.by) setMenu(!menuOpen);
    axHold = (bl.held.ax || br.held.ax) ? axHold + dt : 0;
    if (axHold > 1.0) { axHold = -1e9; session.end(); return; }
    if (menuOpen && helpUntil && performance.now() > helpUntil) setMenu(false);

    // vänster spak: gå åt det håll huvudet tittar
    const [lx, ly] = H.stick(L);
    if ((lx || ly) && !(grab && grab.hand === L)) {
      fwd.set(0, 0, -1).applyQuaternion(head.q); fwd.y = 0; fwd.normalize();
      right.crossVectors(fwd, up).normalize();
      const sp = 1.5 * dt, dx = (fwd.x * -ly + right.x * lx) * sp, dz = (fwd.z * -ly + right.z * lx) * sp;
      // glid längs väggar och skåp: prova hela steget, annars bara i x eller z
      if (K.walkable(head.p.x + dx, head.p.z + dz)) { rig.position.x += dx; rig.position.z += dz; }
      else if (K.walkable(head.p.x + dx, head.p.z)) rig.position.x += dx;
      else if (K.walkable(head.p.x, head.p.z + dz)) rig.position.z += dz;
    }
    // höger spak: snurra i steg (sidled) eller teleportera (framåt, släpp för att gå)
    const [rx, ry] = H.stick(Rh);
    if (!(grab && grab.hand === Rh)) {
      if (Math.abs(rx) > 0.7 && !snapLatch && !tel) { snapLatch = true; turnRig(rig, head.p, rx > 0 ? -Math.PI / 6 : Math.PI / 6); }
      if (Math.abs(rx) < 0.3) snapLatch = false;
      if (!tel && ry < -0.6 && !menuOpen) tel = true;
      if (tel) {
        const land = arc.update(Rh);
        if (ry > -0.25) { tel = false; arc.hide(); if (land) { rig.position.x += land.x - head.p.x; rig.position.z += land.z - head.p.z; } }
      }
    }

    // pekarna: menyn först, annars köket
    let menuHover = -1;
    for (const h of [Rh, L]) {
      if (!h?.src) continue;
      const b = h === L ? bl : br;
      const mh = menuOpen ? M.hit(h.ray) : null;
      if (mh) {
        H.aim(h, mh.point); if (mh.i >= 0 && menuHover < 0) menuHover = mh.i;
        if (b.down.trigger && mh.i >= 0) M.press(mh.i);
        continue;
      }
      if (tel && h === Rh) { H.aim(h, null); continue; }
      if (grab && grab.hand === h) {
        // håll greppet mot en lampa: den riktas dit handen pekar; spaken ändrar ljusstyrkan
        const hit = K.pick(h.ray, grab.id);
        H.aim(h, hit?.point || null);
        const now = performance.now();
        if (hit && now > aimNext) { aimNext = now + 110; if (K.lamps.aimAt(grab.id, hit.point)) lampChanged.add(grab.id); }
        const [, sy] = H.stick(h);
        if (sy) { K.lamps.dim(grab.id, -sy * dt * 70); lampChanged.add(grab.id); }
        if (b.up.grip || !b.held.grip) { K.lamps.release(grab.id); grab = null; }
        continue;
      }
      const hit = K.pick(h.ray);
      H.aim(h, hit?.point || null);
      if (!hit) continue;
      if (b.down.trigger) {
        if (hit.front) K.toggleFront(hit.front);
        else if (hit.lamp) { K.lamps.toggle(hit.lamp); lampChanged.add(hit.lamp); }
        if (menuOpen) M.dirty = true;
      }
      if (b.down.grip && hit.lamp) grab = { hand: h, id: hit.lamp };
    }
    if (menuOpen) { M.setHover(menuHover); if (M.dirty) M.redraw(); }
  }

  return {
    enter,
    /** Starts VR without a tap when the browser has granted it (arriving from another VR page). */
    async auto() { if (window.__xrGranted && !session) { try { await enter(); return true; } catch { return false; } } return false; },
    active: () => !!session,
    frame,
    redrawMenu() { if (menuOpen) M.dirty = true; },
    /** While developing: the menu or the controls card in front of the ordinary 3D camera. */
    preview(m = 'menu') { if (m === null) { setMenu(false); return; } setMenu(true, m); M.redraw(); return M.canvas.toDataURL(); },
  };
}
