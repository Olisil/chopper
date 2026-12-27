// Chopper: the kitchen planner. Plain DOM and SVG; React only draws the Nassau header around it.
import { CATALOG, CAT, STYLE_OPTIONS, DEFAULT_STYLE } from './catalog.js';
import { R, setRoom, compileRoom, pointInPoly, TEMPLATES, HOLE_TYPES, holeId, edgesOf, cleanFloor, moveEdge, splitEdge, remapHoles, remapThicks, editableFromRaw, areaOf, isSimple, newProject, emptyVariant } from './room.js';
import { defOf, W, D, Z0, H, kindOf, isFloorItem, isRun, axes, toWorld, toLocal, footprint, rayDist, obstacleSegs, snapItem, hostOf, runChecks, stats, radiiOf, canRound, canResizeW, canResizeD, snapGuides, snapPoints } from './core.js';
import { MARKUP } from './markup.js';
import { FRONTS, FRONT, MAKERS, MATERIALS, STYLES, styleGroup, resolveFront, shoppingList, kr } from './fronts.js';
import polygonClipping from 'polygon-clipping';
import * as store from '../lib/storage.ts';
import { peopleDialog } from './people.js';
import { orgsDialog } from './orgs.js';
import { connectDialog } from './connect.js';
import { printDialog as openPrint } from './print.js';
import { chopperLogo } from './shell.js';
import { frontSizes, lightSpots } from './fronts.js';

// ---------- Tillstånd ----------
export const $ = id => document.getElementById(id);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone = o => JSON.parse(JSON.stringify(o));
let seq = 1;
const withIds = items => items.map(i => ({...i, id: 'i' + (seq++)}));
const stripIds = items => items.map(({id, ...r}) => r);
export let V = null;       // aktuell variant
let P = null;              // aktuellt kök: {id, where, name, room, variants, dirty, org, readOnly}
// Företag (från Probe): vilka man är med i, och var man tittar just nu (null: mina egna kök).
let SERV = null, ORGS = [];
let SPACE = null;
const orgOf = id => ORGS.find(o => o.id === id) || null;
const orgName = id => orgOf(id)?.name || 'företaget';
const canEditIn = id => !id || ['owner', 'pro'].includes(orgOf(id)?.role);
const spaceName = id => id ? orgName(id) : 'Mina kök';
function setSpace(id) { SPACE = id && orgOf(id) ? id : null; try { localStorage.setItem('chopper.space', SPACE || ''); } catch (e) {} }
let sel = null;            // markerat objekt-id (det senast klickade)
const multi = new Set();   // flera markerade objekt (Skift-klick eller dra en ruta med Skift)
/** Every selected item id: the multi-selection, or just the one. */
const selIds = () => multi.size ? [...multi].filter(id => getItem(id)) : (sel && getItem(sel) ? [sel] : []);
function setSel(id, add = false) {
  if (!add) { multi.clear(); sel = id; return; }
  if (!multi.size && sel) multi.add(sel);
  if (id) { if (multi.has(id)) { multi.delete(id); sel = [...multi].pop() || null; } else { multi.add(id); sel = id; } }
  if (multi.size === 1) { sel = [...multi][0]; multi.clear(); }
}
let rsel = null;           // markerat i rumsläget: {type:'edge', i} | {type:'hole', id}
let undoStack = [], redoStack = [];
let checks = {list: [], marks: [], tri: null, runs: []};
let view = {x: 0, y: 0, w: 100, h: 100};
let mode = '2d';
const ui = {showUpper: true, showLights: true, showTri: true, measure: false, sun: {on: false, month: new Date().getMonth() + 1, minutes: 14 * 60}};
let svg = null;

function useRoom() { setRoom(compileRoom(P.room)); if (ui.sun.on && $('sunbar')) renderSunPanel(); }
function loadVariant(src) {
  V = clone(src);
  V.items = withIds(V.items || []);
  V.style = {...DEFAULT_STYLE, ...(V.style || {})};
  V.sills = V.sills || {};
  V.measures = V.measures || [];
  sel = null; multi.clear();
  if (R.room) renderRoom();
  refresh(true);
}
/** Writes the working variant back into the project. */
function stash() {
  if (!P || !V) return;
  const i = P.variants.findIndex(v => v.id === V.id);
  const out = {id: V.id, name: V.name, author: V.author || '', note: V.note || '', style: V.style, sills: V.sills, items: stripIds(V.items), ...(V.measures?.length ? {measures: V.measures} : {})};
  if (i >= 0) P.variants[i] = out; else P.variants.push(out);
}
function openProject(p, variantId) {
  P = {dirty: false, ...p};
  if (!P.variants?.length) P.variants = [emptyVariant()];
  useRoom(); renderRoom();
  undoStack = []; redoStack = []; rsel = null;
  loadVariant(P.variants.find(v => v.id === variantId) || P.variants[0]);
  fitKitchen();
}
function snapshot() { return JSON.stringify({items: V.items, style: V.style, sills: V.sills, measures: V.measures, room: P.room}); }
let scrub = null; // Ctrl-dra i ett sifferfält: ändringarna blir ett enda ångra-steg när musen släpps
let roWarned = 0;
function commit(before) {
  if (P?.readOnly && before !== undefined && before !== snapshot()) {
    // Basic i ett företag: köket går att titta på men inte ändra
    const o = JSON.parse(before); V.items = o.items; V.style = o.style; V.sills = o.sills; V.measures = o.measures || []; P.room = o.room;
    if (Date.now() - roWarned > 4000) { roWarned = Date.now(); toast(`Du har Basic i ${orgName(P.org)} och kan bara titta. Spara en egen kopia om du vill ändra.`); }
    refresh(true); return;
  }
  if (scrub) { refresh(); return; }
  if (before !== undefined && before !== snapshot()) { undoStack.push(before); if (undoStack.length > 150) undoStack.shift(); redoStack = []; markDirty(); }
  refresh();
}
function undo() { if (!undoStack.length) return; redoStack.push(snapshot()); restore(undoStack.pop()); }
function redo() { if (!redoStack.length) return; undoStack.push(snapshot()); restore(redoStack.pop()); }
function restore(s) {
  const o = JSON.parse(s); V.items = o.items; V.style = o.style; V.sills = o.sills; V.measures = o.measures || [];
  const roomChanged = JSON.stringify(o.room) !== JSON.stringify(P.room);
  P.room = o.room;
  if (roomChanged) { useRoom(); renderRoom(); validateRsel(); } else renderRoom(); // golvets mönster följer stilen
  if (!V.items.find(i => i.id === sel)) sel = null;
  for (const id of [...multi]) if (!getItem(id)) multi.delete(id);
  markDirty(); refresh(true);
}
let draftT = 0;
function markDirty() {
  P.dirty = true;
  clearTimeout(draftT);
  draftT = setTimeout(saveDraft, 400);
  renderTop();
}
function saveDraft() {
  if (!P) return;
  stash();
  try { localStorage.setItem('chopper.draft', JSON.stringify({P, variant: V.id, mode: mode === '3d' ? '2d' : mode, sun: ui.sun})); } catch (e) {}
}
const getItem = id => V.items.find(i => i.id === id);
export function selectItem(id, add = false) { setSel(id, add); renderItems(); renderMarks(); renderProps(); }
export const selId = () => sel;
export const selList = () => selIds();
/** Starts moving the selection with the pointer at px, py; the item under the pointer leads and snaps, the rest follow it. */
function moveStart(id, px, py) {
  const it = getItem(id), ids = selIds().includes(id) ? selIds() : [id];
  const lead = new Set(ids), kids = [];
  for (const o of V.items) if (['hob','sink','tap'].includes(kindOf(o)) && !lead.has(o.id)) { const h = hostOf(o, V.items); if (h && lead.has(h.id)) kids.push(o); }
  const group = [...ids.filter(x => x !== id).map(getItem), ...kids].map(o => ({o, x: o.x, y: o.y}));
  return {type: 'item', id, dx: it.x - px, dy: it.y - py, x0: it.x, y0: it.y, group, before: snapshot(), moved: false};
}
function moveTo(d, px, py, free) {
  const it = getItem(d.id); if (!it) return [];
  it.x = px + d.dx; it.y = py + d.dy; d.moved = true;
  snapItem(it, V.items.filter(o => !d.group.some(g => g.o === o)), free);
  const ddx = it.x - d.x0, ddy = it.y - d.y0;
  for (const g of d.group) { g.o.x = g.x + ddx; g.o.y = g.y + ddy; }
  checks = runChecks(V); renderItems(); renderMarks();
  return [it.id, ...d.group.map(g => g.o.id)];
}
// Redigering från 3D-vyn: samma flytt, fästning och storleksändring som i planen.
export const edit3D = {
  sides: it => sidesOf(it),
  moveStart, move: moveTo,
  resizeStart(id, side) { return startResize(getItem(id), side); },
  resize(d, px, py, free) { doResize(d, px, py, free); },
  end(d) { if (d.moved) { commit(d.before); renderProps(); } },
  // lampans ljusstyrka och riktning, från panelen som visas när pekaren är över lampan i 3D
  lightStart(id) { return {id, before: snapshot(), moved: false}; },
  lightSet(d, patch) { const it = getItem(d.id); if (!it) return; Object.assign(it, patch); d.moved = true; renderItems(); if (sel === d.id) renderProps(); },
  lightEnd(d) { if (d.moved) commit(d.before); },
  item: id => getItem(id),
  // VR: lamporna som prövats i headsetet blir ett steg att ångra och sparas direkt (bara egna och Pro-kök med id)
  vrSave(before) { commit(before); if (P?.id && !P.readOnly) save(); },
  // bilden av varianten (för VR-menyn): sparas när den har ändrats, för sparade kök
  saveThumb(url) {
    if (!P?.id || P.where !== 'cloud' || !V?.id) return;
    const key = P.id + '/' + V.id, h = url.length + ':' + url.slice(-64);
    if (thumbSent[key] === h) return;
    thumbSent[key] = h;
    store.putThumb(P.id, V.id, url).catch(() => { delete thumbSent[key]; });
  },
  vrInfo: () => ({name: P?.name || 'Kök', variant: V?.name || '', canSave: !!(P?.id && !P.readOnly)}),
  /** Where "Tillbaka till VR-menyn" goes: the Nassau VR menu when the kitchen was opened from it. */
  vrBack: () => (VR_FROM ? new URL('vr/', location.href.split('?')[0]).href : null),
};
// Öppnat från VR-menyn (?vr=1): köket visas i 3D och går in i VR direkt om headsetet tillåter det.
const VR_FROM = new URLSearchParams(location.search).get('vr') === '1';
const thumbSent = {};

function refresh(full) {
  checks = runChecks(V);
  renderItems(); renderMarks(); renderProps(); renderChecks(); renderTop(); renderEdit(); renderSun(); renderCompass(); renderCost();
  if (full) renderStylePanel();
  if (mode === 'room') renderRoomPanels();
  if (window.K3D) window.K3D.sceneDirty();
}

// ---------- 2D-plan ----------
function setView(b) { view = b; svg.setAttribute('viewBox', `${b.x} ${b.y} ${b.w} ${b.h}`); renderHandles(); renderMeasures(); }
// ---------- Ctrl-dra i sifferfälten under Markerat ----------
// Håll Ctrl (eller Cmd) över ett sifferfält: pekaren blir en upp/ned-pil, och att dra upp eller ned
// ändrar värdet direkt. Skift ger tio gånger större steg.
function wireScrub() {
  const box = $('props');
  const ready = on => document.body.classList.toggle('scrub-ready', on);
  addEventListener('keydown', e => { if (e.key === 'Control' || e.key === 'Meta') ready(true); });
  addEventListener('keyup', e => { if (e.key === 'Control' || e.key === 'Meta') ready(false); });
  addEventListener('blur', () => ready(false));
  for (const b of [box, $('buylist')]) b.addEventListener('pointerdown', e => {
    const el = e.target.closest('input[type=number]');
    if (!el || !(e.ctrlKey || e.metaKey) || e.button !== 0 || !el.id) return;
    e.preventDefault();
    if (el.closest('#buylist')) e.stopPropagation();
    scrub = {id: el.id, y: e.clientY, v0: +el.value || 0, step: +el.step || 1, min: el.min === '' ? -Infinity : +el.min, max: el.max === '' ? Infinity : +el.max, before: snapshot(), last: null};
    document.body.classList.add('scrubbing');
  });
  addEventListener('pointermove', e => {
    if (!scrub) return;
    const steps = Math.round((scrub.y - e.clientY) / 4) * (e.shiftKey ? 10 : 1);
    let v = Math.min(scrub.max, Math.max(scrub.min, scrub.v0 + steps * scrub.step));
    v = Math.round(v / scrub.step) * scrub.step; v = +v.toFixed(3);
    if (v === scrub.last) return;
    scrub.last = v;
    const el = $(scrub.id); if (!el) return;
    el.value = v; el.dispatchEvent(new Event('change', {bubbles: true}));
  });
  addEventListener('pointerup', () => {
    if (!scrub) return;
    const before = scrub.before; scrub = null; document.body.classList.remove('scrubbing');
    commit(before);
  });
}

// ---------- Pekare som visar riktningen ----------
// En dubbelpil i exakt den vinkel som kanten flyttas, och en vridpil vid hörnen. Byggs som SVG-pekare.
const cursorCache = new Map();
const svgCursor = (svgBody, hot = 12, fallback = 'pointer') => `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'>${svgBody}</svg>`).replace(/'/g, '%27')}") ${hot} ${hot}, ${fallback}`;
function arrowCursor(deg) {
  const d = ((Math.round(deg / 5) * 5) % 180 + 180) % 180;
  if (!cursorCache.has('a' + d)) {
    const arrow = `<path d='M2 12 L7 7 L7 10 L17 10 L17 7 L22 12 L17 17 L17 14 L7 14 L7 17 Z'/>`;
    cursorCache.set('a' + d, svgCursor(`<g transform='rotate(${d} 12 12)'><g fill='white' stroke='white' stroke-width='2.4' stroke-linejoin='round'>${arrow}</g><g fill='black'>${arrow}</g></g>`, 12, d < 23 || d > 157 ? 'ew-resize' : d < 68 ? 'nwse-resize' : d < 113 ? 'ns-resize' : 'nesw-resize'));
  }
  return cursorCache.get('a' + d);
}
const rotateCursor = () => cursorCache.get('rot') || (cursorCache.set('rot', svgCursor(`<path d='M6 15 A7 7 0 1 1 15 18.5' fill='none' stroke='white' stroke-width='4.5' stroke-linecap='round'/><path d='M6 15 A7 7 0 1 1 15 18.5' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'/><path d='M2.5 11.5 L6 17 L10.5 12.5 Z' fill='black' stroke='white' stroke-width='1'/>`, 12, 'grab')), cursorCache.get('rot'));
export { arrowCursor };

// ---------- Handtag: dra i kanterna och hörnen på det markerade objektet ----------
const pxCm = () => view.w / Math.max(1, svg.clientWidth); // cm per skärmpixel
const SIDES = {l: [-1, 0], r: [1, 0], b: [0, -1], f: [0, 1]};
function sidesOf(it) {
  const out = [];
  if (canResizeW(it)) out.push('l', 'r');
  if (canResizeD(it)) { out.push('f'); if (defOf(it).snap !== 'wall') out.push('b'); }
  return out;
}
function renderHandles() {
  const g = $('g-handles'); if (!g) return;
  if (!V || !svg) { g.innerHTML = ''; return; }
  const it = mode === '2d' && selIds().length === 1 ? getItem(sel) : null;
  if (!it || (drag && drag.type === 'item' && drag.moved)) { g.innerHTML = ''; return; }
  const k = pxCm(), w = W(it), d = D(it), rot = it.rot || 0;
  let s = `<g transform="translate(${it.x} ${it.y}) rotate(${rot})">`;
  for (const side of sidesOf(it)) {
    const [sx, sy] = SIDES[side], along = sx ? d : w, len = Math.min(along * 0.5, 26 * k), th = 6 * k;
    const cx = sx * w / 2, cy = sy * d / 2, horiz = !sx;
    s += `<rect class="hdl side" data-side="${side}" x="${cx - (horiz ? len / 2 : th / 2)}" y="${cy - (horiz ? th / 2 : len / 2)}" width="${horiz ? len : th}" height="${horiz ? th : len}" rx="${th / 2}" style='cursor:${arrowCursor(rot + (horiz ? 90 : 0))}'><title>Dra för att ändra ${side === 'l' || side === 'r' ? 'längden' : 'djupet'}</title></rect>`;
  }
  // vridzoner strax utanför hörnen
  if (!['hob', 'sink', 'tap'].includes(kindOf(it)) && !(kindOf(it) === 'light' && !['track', 'linear', 'under'].includes(defOf(it).mount))) for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    s += `<circle class="hdl-rot" data-rot="1" cx="${sx * (w / 2 + 9 * k)}" cy="${sy * (d / 2 + 9 * k)}" r="${11 * k}" style='cursor:${rotateCursor()}'><title>Dra för att vrida</title></circle>`;
  }
  if (canRound(it)) {
    const R4 = radiiOf(it), m = Math.min(w, d) / 2;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy], i) => {
      const r = R4[i], inset = Math.min(m, Math.max(r, 12 * k)); // som i Figma: pricken sitter radien in från hörnet
      s += `<circle class="hdl corner" data-corner="${i}" cx="${sx * (w / 2 - inset)}" cy="${sy * (d / 2 - inset)}" r="${4 * k}"><title>Dra mot mitten för att runda hörnen. Håll Alt för att runda bara det här hörnet.</title></circle>`;
    });
  }
  g.innerHTML = s + '</g>';
}
function fitKitchen() {
  const [x, y, w, h] = R.room.kitchenView, r = svg.clientWidth / Math.max(1, svg.clientHeight) || 1.4;
  let vw = w, vh = h; if (vw / vh < r) vw = vh * r; else vh = vw / r;
  setView({x: x + w / 2 - vw / 2, y: y + h / 2 - vh / 2, w: vw, h: vh});
}
// Golvets riktning i hela grader, 0–359 (oftast 0 eller 90): vrider brädornas, fiskbenets eller plattornas mönster.
const normRot = v => ((Math.round(+v || 0) % 360) + 360) % 360;
const floorRot = () => normRot(V?.style?.floorRot);
// mönstret i planen: brädor som linjer, plattor som rutnät; terrazzo har inget mönster
function floorPattern() {
  const f = V?.style?.floor || DEFAULT_STYLE.floor, rot = floorRot();
  // brädorna löper i nord–sydlig riktning vid 0° (som i 3D), 20 cm breda; fiskbenets stavar 8 cm
  const wood = {ek: 20, fiskben: 8, fiskbenljus: 8}[f], tile = {klinker: 60, schack: 30}[f];
  if (!wood && !tile) return '';
  const d = wood || tile, line = `stroke="var(--line2)" stroke-width="0.5" opacity=".55"`;
  // fiskben: brädorna ligger i 45° mot mönstrets riktning
  const inner = f.startsWith('fiskben')
    ? `<path d="M0 0 L${d} ${d} M${d} 0 L${2 * d} ${d}" ${line} fill="none"/>`
    // två brädor per ruta med förskjutna skarvar, så att skarvarna inte bildar tvärgående linjer
    : wood ? `<path d="M0 0 V${d * 6} M${d} 0 V${d * 6} M0 ${d * 1.5} H${d} M${d} ${d * 4.5} H${2 * d}" ${line} fill="none"/>` : `<path d="M0 0 H${d} M0 0 V${d}" ${line} fill="none"/>`;
  const pw = wood ? 2 * d : d, ph = wood && !f.startsWith('fiskben') ? d * 6 : d;
  return `<pattern id="floorpat" width="${pw}" height="${ph}" patternUnits="userSpaceOnUse" patternTransform="rotate(${rot})">${inner}</pattern>`;
}
function renderRoom() {
  const g = $('g-room'), r = R.room;
  const Pt = pts => pts.map(p => p.join(',')).join(' ');
  let s = `<rect x="-20000" y="-20000" width="50000" height="50000" fill="var(--outside)"/>`;
  for (const a of r.areas) if (a.kind === 'floor') s += `<polygon points="${Pt(a.poly)}" fill="var(--floor)"/>`;
  s += `<polygon points="${Pt(r.kitchen)}" fill="var(--kfloor)"/>`;
  const fp = floorPattern(); if (fp) s += `<defs>${fp}</defs><polygon points="${Pt(r.kitchen)}" fill="url(#floorpat)" pointer-events="none"/>`;
  for (const a of r.areas) {
    if (a.kind === 'tile') s += `<polygon points="${Pt(a.poly)}" fill="var(--wcfloor)"/>`;
    if (a.kind === 'stair') s += `<polygon points="${Pt(a.poly)}" fill="url(#stairs)" stroke="var(--line2)" stroke-dasharray="4 3"/>`;
  }
  // a hairline of the same colour hides the seams where wall pieces meet
  for (const w of r.walls) s += `<polygon points="${Pt(w)}" fill="var(--wall)" stroke="var(--wall)" stroke-width="0.4" stroke-linejoin="round"/>`;
  for (const b of r.blocks) {
    const [x, y, w, h] = b.rect;
    s += b.kind === 'toilet' ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="#fff" stroke="var(--wall)"/>` : `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="var(--inst)"/>`;
  }
  for (const w of r.windows) {
    s += `<rect class="win" data-win="${w.id}" x="${w.x}" y="${w.y}" width="${w.w}" height="${w.h}" fill="var(--glass)" stroke="var(--wall)"/>`;
    s += w.w < w.h ? `<line x1="${w.x + w.w / 2}" x2="${w.x + w.w / 2}" y1="${w.y}" y2="${w.y + w.h}" stroke="var(--wall)"/>` : `<line y1="${w.y + w.h / 2}" y2="${w.y + w.h / 2}" x1="${w.x}" x2="${w.x + w.w}" stroke="var(--wall)"/>`;
  }
  for (const o of r.openings) {
    s += `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="none" stroke="var(--line2)" stroke-dasharray="3 2"/>`;
    if (o.swing) {
      const q = o.swing, f = q.flip, h0 = f ? [q.hinge[0] + q.dir[0] * q.w, q.hinge[1] + q.dir[1] * q.w] : q.hinge;
      const tip = [h0[0] + q.into[0] * q.w, h0[1] + q.into[1] * q.w], end = f ? q.hinge : [q.hinge[0] + q.dir[0] * q.w, q.hinge[1] + q.dir[1] * q.w];
      const cw = (q.dir[0] * q.into[1] - q.dir[1] * q.into[0]) > 0 ? (f ? 0 : 1) : (f ? 1 : 0);
      // stängd dörr: bladet ligger i öppningen; öppen: bladet står ut i rummet med sin svängbåge
      s += o.closed ? `<line class="door shut" x1="${h0[0]}" y1="${h0[1]}" x2="${end[0]}" y2="${end[1]}"/>`
        : `<line class="door" x1="${h0[0]}" y1="${h0[1]}" x2="${tip[0]}" y2="${tip[1]}"/><path class="arc" d="M${tip[0]} ${tip[1]} A${q.w} ${q.w} 0 0 ${cw} ${end[0]} ${end[1]}"/>`;
      s += `<rect class="rdoor" data-rdoor="${esc(o.id)}" x="${o.x - 6}" y="${o.y - 6}" width="${o.w + 12}" height="${o.h + 12}"><title>${o.closed ? 'Klicka för att öppna dörren' : 'Klicka för att stänga dörren'}</title></rect>`;
    }
  }
  for (const [t, x, y, fs] of r.labels) s += `<text x="${x}" y="${y}" font-size="${fs}" class="rl" text-anchor="middle">${esc(t)}</text>`;
  g.innerHTML = s;
}
// Delningslinjer för en rad: luckor om ungefär 60 cm.
function runLines(w, d, x0, y0, cls = 'hatch') {
  const n = Math.max(1, Math.round(w / 60)); let s = '';
  for (let i = 1; i < n; i++) { const x = x0 + w * i / n; s += `<line class="${cls}" x1="${x}" x2="${x}" y1="${y0}" y2="${-y0}"/>`; }
  return s;
}
// spröjsindelning i varje fönsterblad: kolumner × rader
const BARS = [['none', 'Inga'], ['1x2', '2 rutor, en tvärspröjs'], ['2x1', '2 rutor, en lodrät'], ['1x3', '3 rutor över varandra'], ['2x2', '4 rutor'], ['2x3', '6 rutor'], ['3x3', '9 rutor'], ['2x4', '8 rutor']];
/** Units with side-hung doors, whose hinge side can be chosen. */
function hasDoors(it) {
  const d = defOf(it), f = it.front || d.front;
  if (d.kind === 'base') return !['drawers', 'dm', 'oven', 'blind', 'filler'].includes(f);
  if (d.kind === 'tall') return f !== 'freefridge';
  if (d.kind === 'wall') return f !== 'tambour';
  return false;
}
/** A rectangle with its own radius in each corner: [back-left, back-right, front-right, front-left]. */
function roundRectPath(x, y, w, h, [a, b, c, d]) {
  const f = v => Math.round(v * 100) / 100;
  return `M${f(x + a)} ${f(y)}H${f(x + w - b)}${b ? `A${f(b)} ${f(b)} 0 0 1 ${f(x + w)} ${f(y + b)}` : ''}V${f(y + h - c)}${c ? `A${f(c)} ${f(c)} 0 0 1 ${f(x + w - c)} ${f(y + h)}` : ''}H${f(x + d)}${d ? `A${f(d)} ${f(d)} 0 0 1 ${f(x)} ${f(y + h - d)}` : ''}V${f(y + a)}${a ? `A${f(a)} ${f(a)} 0 0 1 ${f(x + a)} ${f(y)}` : ''}Z`;
}
// Lampor i planen: armaturen sedd underifrån och en svag fläck där ljuset når bänkhöjd (90 cm).
// Riktbara lampor visar åt vilket håll de lutar.
function lightSVG(it, def, w, d, x0, y0) {
  const m = def.mount, dim = (it.dim ?? 100) / 100, tilt = Math.min(def.adj || 0, it.tilt ?? 0), aim = it.aim ?? 0;
  let s = '';
  const spots = m === 'track' ? lightSpots(it, def) : (def.spots || 1);
  const pts = spots > 1 ? Array.from({length: spots}, (_, i) => [x0 + w * (i + 0.5) / spots, 0]) : [[0, 0]];
  // ljusfläcken: radien där ljuset når 90 cm höjd, förskjuten åt lutningen
  if (R.room && m !== 'wall' && m !== 'under' && dim > 0) {
    const drop = Math.max(20, Z0(it) - 90), half = (def.beam || 36) / 2 * Math.PI / 180, rr = Math.min(160, drop * Math.tan(half));
    const off = drop * Math.tan(tilt * Math.PI / 180), ax = Math.sin(aim * Math.PI / 180) * off, ay = Math.cos(aim * Math.PI / 180) * off;
    for (const [px, py] of (m === 'linear' ? [] : pts)) s += `<circle class="lpool" cx="${px + ax}" cy="${py + ay}" r="${rr}" style="opacity:${(0.12 + 0.2 * dim).toFixed(2)}"/>`;
    if (m === 'linear') s += `<rect class="lpool" x="${x0}" y="${-rr}" width="${w}" height="${2 * rr}" rx="${rr}" style="opacity:${(0.12 + 0.2 * dim).toFixed(2)}"/>`;
  }
  if (m === 'track' || m === 'linear' || m === 'under') s += `<rect class="lbar${m === 'under' ? ' under' : ''}" x="${x0}" y="${y0}" width="${w}" height="${d}" rx="${Math.min(d / 2, 1.5)}"/>`;
  const r = m === 'track' ? 3.2 : Math.max(2.5, Math.min(w, d) / 2);
  if (m !== 'linear' && m !== 'under') for (const [px, py] of pts) {
    if (def.square && m !== 'track') s += `<rect class="lfix" x="${px - (spots > 1 ? w / spots : w) / 2}" y="${-d / 2}" width="${spots > 1 ? w / spots - 1 : w}" height="${d}" rx="1"/>`;
    else s += `<circle class="lfix${m === 'pendant' ? ' pend' : m === 'surface' ? ' surf' : ''}" cx="${px}" cy="${py}" r="${r}"/>`;
    s += `<path class="lx" d="M${px - r * 0.6} ${py}H${px + r * 0.6}M${px} ${py - r * 0.6}V${py + r * 0.6}"/>`;
    if (tilt > 0) { const L2 = r + 6, ex = px + Math.sin(aim * Math.PI / 180) * L2, ey = py + Math.cos(aim * Math.PI / 180) * L2; s += `<line class="laim" x1="${px}" y1="${py}" x2="${ex}" y2="${ey}"/><circle class="laim" cx="${ex}" cy="${ey}" r="1"/>`; }
  }
  return s;
}
function itemSVG(it) {
  const def = defOf(it), k = def.kind, w = W(it), d = D(it), x0 = -w / 2, y0 = -d / 2, rot = it.rot || 0;
  let s = '', label = def.label || '';
  const R = (cls, extra = '') => `<rect class="${cls}" x="${x0}" y="${y0}" width="${w}" height="${d}" ${extra}/>`;
  const rr4 = canRound(it) ? radiiOf(it) : [0, 0, 0, 0];
  const frontLine = `<line class="fl" x1="${x0 + 1}" x2="${-x0 - 1}" y1="${-y0 - 1}" y2="${-y0 - 1}"/>`;
  if (k === 'base') {
    const f = it.front || def.front;
    const cls = f === 'dm' ? 'c-dm' : f === 'filler' || f === 'blind' ? 'c-fill' : f === 'oven' ? 'c-tall' : 'c-base';
    s += R(cls) + (f !== 'filler' && f !== 'blind' ? frontLine : '');
    if (f === 'blind') s += `<path class="hatch" d="M${x0} ${y0}L${-x0} ${-y0}M${-x0} ${y0}L${x0} ${-y0}"/>`;
    if (f === 'run') s += runLines(w, d, x0, y0);
    if (f === 'wineglass' || f === 'winedoor') s += `<path class="hatch" d="M${x0 + 3} ${-y0 - 3}L${-x0 - 3} ${-y0 - 3}"/>`;
    label = {dm:'DM', oven:'Ugn', sink:'Disk', drawers:'Lådor', door:'', blind:'Hörn', filler:'', run:'', wineglass:'Vin', winedoor:'Vin'}[f] ?? '';
  } else if (k === 'tall') {
    s += R(it.key === 'fridge_free' || def.front === 'winefree' ? 'c-steel' : 'c-tall') + frontLine + `<path class="hatch" d="M${x0} ${y0}L${-x0} ${-y0}M${-x0} ${y0}L${x0} ${-y0}"/>`;
    label = def.label || {fridgefreezer:'Kyl/frys', oven2:'Ugn+mikro', appliance:'Apparat', freefridge:'Kyl/frys', tall:'Hög'}[def.front] || '';
  } else if (k === 'wall') { s += R('c-upper') + (def.front === 'run' ? runLines(w, d, x0, y0, 'zone') : ''); label = def.label || ''; }
  else if (k === 'plant') {
    const pr = (def.pot || 14) / 2;
    s += `<circle class="c-leaf" cx="0" cy="0" r="${Math.max(w, d) / 2}"/><circle class="c-pot" cx="0" cy="0" r="${pr}"/>`;
    label = def.name.split(' (')[0];
  }
  else if (k === 'appliance') {
    s += `<rect class="c-appl" x="${x0}" y="${y0}" width="${w}" height="${d}" rx="2"/>`;
    if (def.model === 'moccamaster') s += `<circle class="c-applin" cx="0" cy="${d / 2 - 8.5}" r="6"/>`;
    else s += `<circle class="c-applin" cx="0" cy="${d / 2 - 6}" r="3.6"/>`;
    label = def.short || def.name;
  }
  else if (k === 'top') { s += rr4.some(v => v) ? `<path class="c-wood" d="${roundRectPath(x0, y0, w, d, rr4)}"/>` : R('c-wood'); label = ''; }
  else if (k === 'hood') { s += R('c-upper') + `<rect class="c-upper" x="-13" y="${y0}" width="26" height="25"/>`; label = 'Fläkt'; }
  else if (k === 'shelfwall') { s += R('c-upper'); label = 'Hylla'; }
  else if (k === 'hob') {
    s += `<rect class="c-hob" x="${x0}" y="${y0}" width="${w}" height="${d}" rx="2"/>`;
    const zs = def.model === 'bosch' ? [[-24.1, -11.1, 10.5], [-24.1, 11.4, 9.5], [24.1, -11.1, 10.5], [24.1, 11.4, 9.5]] : [[-14, -12, 9], [-14, 12, 8], [14, -12, 8], [14, 12, 9]];
    for (const [cx, cy, r] of zs) s += `<circle class="zone" cx="${cx}" cy="${cy}" r="${r}"/>`;
    if (def.model === 'bosch') { s += `<rect class="vent" x="-7.5" y="${y0 + 5}" width="15" height="${d - 10}" rx="2"/>`; for (let i = 0; i < 5; i++) s += `<line class="zone" x1="${-5 + i * 2.5}" x2="${-5 + i * 2.5}" y1="${y0 + 8}" y2="${-y0 - 8}"/>`; }
  } else if (k === 'sink' && def.model === 'ikea') {
    // IKEA-hoar i sina egna mått: 1, 1½ eller 2 hoar, med eller utan avrinningsyta
    const cls = def.mat === 'ceramic' ? 'c-sinkw' : def.mat?.startsWith('quartz') ? 'c-sinkq' : 'c-sink';
    if (def.round) s += `<circle class="${cls}" r="${w / 2}"/><circle class="bowl" r="${w / 2 - 3}"/>`;
    else {
      s += `<rect class="${cls}" x="${x0}" y="${y0}" width="${w}" height="${d}" rx="3"/>`;
      const bw = def.drain ? w * 0.55 : w - 6, bx = def.drain ? x0 + 3 : x0 + 3, bh = d - 8;
      if (def.bowls === 2) { const b = (bw - 3) / 2; s += `<rect class="bowl" x="${bx}" y="${y0 + 5}" width="${b}" height="${bh}" rx="4"/><rect class="bowl" x="${bx + b + 3}" y="${y0 + 5}" width="${b}" height="${bh}" rx="4"/>`; }
      else if (def.bowls === 1.5) { const b = (bw - 3) * 0.64; s += `<rect class="bowl" x="${bx}" y="${y0 + 5}" width="${b}" height="${bh}" rx="4"/><rect class="bowl" x="${bx + b + 3}" y="${y0 + 5 + bh * 0.3}" width="${bw - b - 3}" height="${bh * 0.7}" rx="4"/>`; }
      else s += `<rect class="bowl" x="${bx}" y="${y0 + 5}" width="${bw}" height="${bh}" rx="4"/>`;
      if (def.drain) for (let i = 0; i < 5; i++) { const xx = bx + bw + 5 + i * (w - bw - 12) / 4; s += `<line class="zone" x1="${xx}" x2="${xx}" y1="${y0 + 8}" y2="${-y0 - 8}"/>`; }
    }
    label = '';
  } else if (k === 'tap') {
    s += `<circle class="mixer" cx="0" cy="${y0 + 3}" r="2.6"/><line class="mixer" x1="0" x2="0" y1="${y0 + 3}" y2="${-y0 - 2}"/>`;
    if (def.model === 'two') s += `<circle class="mixer" cx="-5" cy="${y0 + 3}" r="1.6"/><circle class="mixer" cx="5" cy="${y0 + 3}" r="1.6"/>`;
    label = '';
  } else if (k === 'light') {
    s += lightSVG(it, def, w, d, x0, y0);
    label = '';
  } else if (k === 'sink') {
    const ow = def.model === 'double' ? 77 : 54;
    s += `<rect class="c-sink" x="${-ow / 2}" y="${y0 + 10}" width="${ow}" height="44" rx="3"/>`;
    if (def.model === 'double') s += `<rect class="bowl" x="-36.5" y="${y0 + 12}" width="34" height="40" rx="5"/><rect class="bowl" x="2.5" y="${y0 + 12}" width="34" height="40" rx="5"/>`;
    else s += `<rect class="bowl" x="-25" y="${y0 + 12}" width="50" height="40" rx="5"/><circle class="zone" cx="0" cy="${y0 + 32}" r="3"/>`;
    s += `<circle class="mixer" cx="0" cy="${y0 + 4}" r="3"/><line class="mixer" x1="0" x2="0" y1="${y0 + 4}" y2="${y0 + 17}"/>`;
  } else if (k === 'island') { s += (rr4.some(v => v) ? `<path class="c-base" d="${roundRectPath(x0, y0, w, d, rr4)}"/>` : R('c-base')) + frontLine; label = 'Ö'; }
  else if (k === 'tabletop') { s += R('c-wood'); label = 'Bordsdel'; }
  else if (k === 'table') { s += `<path class="c-wood" d="${roundRectPath(x0, y0, w, d, radiiOf(it))}"/>`; label = 'Bord'; }
  else if (k === 'roundtable') { s += `<circle class="c-wood" r="${w / 2}"/>`; label = 'Bord'; }
  else if (k === 'chair') s += `<rect class="c-chair" x="${x0 + 2}" y="${y0 + 2}" width="${w - 4}" height="${d - 4}" rx="8"/><line class="fl" x1="${x0 + 6}" x2="${-x0 - 6}" y1="${y0 + 4}" y2="${y0 + 4}"/>`;
  else if (k === 'stool') s += `<circle class="c-chair" r="${w / 2 - 3}"/>`;
  else if (k === 'bench') { s += R('c-bench') + `<rect class="c-cush" x="${x0 + 2}" y="${y0 + 2}" width="${w - 4}" height="10"/>`; label = def.label || 'Soffa'; }
  else if (k === 'partition') s += R('c-wallp');
  else if (k === 'door') s += it.open === false ? `<rect class="c-wallp" x="${x0}" y="-2" width="${w}" height="4"/><line class="door shut" x1="${x0}" y1="0" x2="${-x0}" y2="0"/>`
    : `<line class="door" x1="${x0}" y1="0" x2="${x0}" y2="${w}"/><path class="arc" d="M${-x0} 0 A${w} ${w} 0 0 1 ${x0} ${w}"/>`;
  else if (k === 'shelf') { s += R('c-shelf'); for (let i = 1; i < 3; i++) s += `<line class="zone" x1="${x0}" x2="${-x0}" y1="${y0 + i * d / 3}" y2="${y0 + i * d / 3}"/>`; label = 'Hyllor'; }
  else if (k === 'radiator') s += `<rect class="c-upper" x="${x0}" y="${y0}" width="${w}" height="5"/><rect class="c-rad" x="${x0}" y="${y0 + 5}" width="${w}" height="${d - 5}" rx="1.5"/><line class="zone" x1="${x0 + 3}" x2="${-x0 - 3}" y1="${y0 + 8.5}" y2="${y0 + 8.5}"/><line class="zone" x1="${x0 + 3}" x2="${-x0 - 3}" y1="${y0 + 11.5}" y2="${y0 + 11.5}"/>`;
  const fs = Math.min(8, Math.max(4.5, Math.min(w, d) / 4.5));
  const txt = label && !(k === 'wall' && !ui.showUpper) ? `<text class="il" font-size="${fs}" transform="rotate(${-rot})" text-anchor="middle" dominant-baseline="central">${esc(label)}</text>` : '';
  const layer = k === 'light' ? 'lt' : ['wall','hood','shelfwall'].includes(k) ? 'up' : ['hob','sink','tap'].includes(k) ? 'in' : 'fl';
  const hidden = layer === 'up' && !ui.showUpper ? ' style="opacity:.25"' : '';
  const doorHit = k === 'door' && it.open !== false ? `<rect class="hit" x="${x0}" y="0" width="${w}" height="${w}"><title>Klicka för att stänga dörren</title></rect>` : k === 'door' ? '<title>Klicka för att öppna dörren</title>' : '';
  return {layer, html: `<g class="item${it.id === sel || multi.has(it.id) ? ' sel' : ''}" data-id="${it.id}" data-kind="${k}" transform="translate(${it.x} ${it.y}) rotate(${rot})"${hidden}>${s}${txt}<rect class="hit" x="${x0}" y="${y0}" width="${w}" height="${d}"/>${doorHit}</g>`};
}
function renderItems() {
  const parts = {fl: '', in: '', up: '', lt: ''};
  const order = [...V.items].sort((a, b) => Z0(a) - Z0(b));
  for (const it of order) { const r = itemSVG(it); parts[r.layer] += r.html; }
  $('g-items').innerHTML = parts.fl + parts.in + parts.up + (ui.showLights === false ? '' : `<g class="lights">${parts.lt}</g>`);
}
function dimSVG(p, q, label, cls) {
  const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L * 3, ny = dx / L * 3;
  const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
  return `<g class="dim ${cls}"><line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}"/><line x1="${p[0] - nx}" y1="${p[1] - ny}" x2="${p[0] + nx}" y2="${p[1] + ny}"/><line x1="${q[0] - nx}" y1="${q[1] - ny}" x2="${q[0] + nx}" y2="${q[1] + ny}"/><rect x="${mx - 9}" y="${my - 5}" width="18" height="10" rx="2"/><text x="${mx}" y="${my}" text-anchor="middle" dominant-baseline="central">${esc(label)}</text></g>`;
}
let focusCheck = null; // kontrollen som klickades senast: det den gäller lyses upp i planen
/** Points that show where a check is: its items' corners, its measure line or its window. */
function checkPoints(c) {
  const pts = [];
  for (const id of c.ids) { const it = getItem(id); if (it) pts.push(...footprint(it)); }
  const m = c.mark;
  if (m?.type === 'dim') pts.push(m.p, m.q);
  if (m?.type === 'win') { const w = R.room.windows.find(x => x.id === m.win); if (w) pts.push([w.x, w.y], [w.x + w.w, w.y + w.h]); }
  return pts;
}
/** Pans the plan so that what the check is about is in view (zooms out if it doesn't fit). */
function revealCheck(c) {
  const pts = checkPoints(c); if (!pts.length) return;
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), pad = 60;
  const inView = x0 >= view.x && x1 <= view.x + view.w && y0 >= view.y && y1 <= view.y + view.h;
  if (inView) return;
  const w = Math.max(view.w, (x1 - x0 + pad * 2)), h = Math.max(view.h, (y1 - y0 + pad * 2)), sc = Math.max(w / view.w, h / view.h);
  const nw = view.w * sc, nh = view.h * sc;
  setView({x: (x0 + x1) / 2 - nw / 2, y: (y0 + y1) / 2 - nh / 2, w: nw, h: nh});
}
function renderMarks() {
  let s = '';
  // den valda kontrollen: tjock, pulserande kontur runt det den gäller, och dess mått eller fönster
  if (focusCheck) {
    const cur = checks.list.find(c => c.title === focusCheck.title && c.text === focusCheck.text && c.ids.join() === focusCheck.ids.join());
    if (!cur) focusCheck = null;
    else {
      for (const id of cur.ids) { const it = getItem(id); if (it) s += `<polygon class="focusmark ${cur.sev}" points="${footprint(it).map(p => p.join(',')).join(' ')}"/>`; }
      const m = cur.mark;
      if (m?.type === 'dim') s += `<line class="focusline ${cur.sev}" x1="${m.p[0]}" y1="${m.p[1]}" x2="${m.q[0]}" y2="${m.q[1]}"/>`;
      if (m?.type === 'win') { const w = R.room.windows.find(x => x.id === m.win); if (w) s += `<rect class="focusmark ${cur.sev}" x="${w.x - 4}" y="${w.y - 4}" width="${w.w + 8}" height="${w.h + 8}"/>`; }
      const pts = checkPoints(cur);
      if (pts.length) {
        const k = pxCm(), x = Math.min(...pts.map(p => p[0])), y = Math.min(...pts.map(p => p[1])), label = cur.title;
        s += `<g class="focustag ${cur.sev}"><rect x="${x}" y="${y - 22 * k}" width="${(label.length * 6.6 + 14) * k}" height="${17 * k}" rx="${4 * k}"/><text x="${x + 7 * k}" y="${y - 10 * k}" font-size="${11 * k}">${esc(label)}</text></g>`;
      }
    }
  }
  const failing = new Set();
  for (const m of checks.marks) {
    if (m.type === 'dim') s += dimSVG(m.p, m.q, m.label, m.sev);
    if (m.type === 'hit') m.ids.forEach(id => failing.add(id));
    if (m.type === 'win') { const w = R.room.windows.find(x => x.id === m.win); s += `<rect class="winmark ${m.sev}" x="${w.x - 2}" y="${w.y - 2}" width="${w.w + 4}" height="${w.h + 4}"/>`; }
  }
  for (const id of failing) { const it = getItem(id); if (it) s += `<polygon class="hitmark" points="${footprint(it).map(p => p.join(',')).join(' ')}"/>`; }
  if (ui.showTri && checks.tri) s += `<polygon class="tri" points="${checks.tri.P.map(p => p.join(',')).join(' ')}"/>` + checks.tri.P.map(p => `<circle class="trip" cx="${p[0]}" cy="${p[1]}" r="4"/>`).join('');
  // mått för markerat objekt
  const it = getItem(sel);
  if (it && !['hob','sink','tap','light'].includes(kindOf(it))) {
    const obs = obstacleSegs(V.items, it, o => isFloorItem(o) && kindOf(o) !== 'door' && !(Z0(it) >= 100 && Z0(o) < 100 && kindOf(o) !== 'tall'));
    const {ux, uy} = axes(it);
    const rays = [[toWorld(it, 0, D(it) / 2), uy], [toWorld(it, W(it) / 2, 0), ux], [toWorld(it, -W(it) / 2, 0), [-ux[0], -ux[1]]]];
    if (defOf(it).snap !== 'wall') rays.push([toWorld(it, 0, -D(it) / 2), [-uy[0], -uy[1]]]);
    for (const [p, v] of rays) {
      const dd = rayDist(p, v, obs);
      if (dd > 0.6 && dd < 400) s += dimSVG(p, [p[0] + v[0] * dd, p[1] + v[1] * dd], Math.round(dd), 'live');
    }
    s += `<polygon class="selmark" points="${footprint(it).map(p => p.join(',')).join(' ')}"/>`;
  }
  if (drag?.type === 'rotate' && drag.at) { const k = pxCm(); s += `<g class="rotlabel"><rect x="${drag.at[0] + 12 * k}" y="${drag.at[1] - 26 * k}" width="${42 * k}" height="${18 * k}" rx="${4 * k}"/><text x="${drag.at[0] + 33 * k}" y="${drag.at[1] - 13 * k}" font-size="${11 * k}" text-anchor="middle">${drag.deg ?? 0}°</text></g>`; }
  if (drag?.type === 'box') { const [a, b] = [drag.a, drag.b]; s += `<rect class="marquee" x="${Math.min(a[0], b[0])}" y="${Math.min(a[1], b[1])}" width="${Math.abs(b[0] - a[0])}" height="${Math.abs(b[1] - a[1])}"/>`; }
  if (drag && ['item', 'resize'].includes(drag.type)) for (const [p, q] of snapGuides) s += `<line class="guide" x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}"/>`;
  $('g-marks').innerHTML = s;
  renderHandles(); renderMeasures();
}
function toPlan(e) {
  const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
  const p = pt.matrixTransform(svg.getScreenCTM().inverse()); return [p.x, p.y];
}

// ---------- Rumsläget: forma rummet, fönster och dörrar ----------
const r1 = v => Math.round(v * 10) / 10;
function validateRsel() {
  if (!rsel) return;
  if (rsel.type === 'edge' && (!R.room.editable || rsel.i >= P.room.floor.length)) rsel = null;
  if (rsel.type === 'hole' && !(P.room.holes || []).some(h => h.id === rsel.id)) rsel = null;
}
function roomChanged(before) {
  useRoom(); renderRoom(); validateRsel(); commit(before);
}
function renderEdit() {
  const g = $('g-edit');
  if (mode !== 'room' || !R.room.editable) { g.innerHTML = ''; return; }
  const F = R.room.floor, E = edgesOf(P.room.floor);
  let s = '';
  for (const e of E) {
    if (e.L < 0.5) continue;
    const t = wallThick(e.i);
    const on = rsel?.type === 'edge' && rsel.i === e.i;
    const a = [e.a[0] + e.n[0] * t / 2, e.a[1] + e.n[1] * t / 2], b = [e.b[0] + e.n[0] * t / 2, e.b[1] + e.n[1] * t / 2];
    s += `<line class="edge${on ? ' on' : ''}" data-e="${e.i}" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`;
    // måtten står utanför väggen, som på en ritning
    const o = t + 24, p = [e.a[0] + e.n[0] * o, e.a[1] + e.n[1] * o], q = [e.b[0] + e.n[0] * o, e.b[1] + e.n[1] * o];
    s += dimSVG(p, q, String(Math.round(e.L)), 'room' + (on ? ' on' : '')).replace('<g class="dim', `<g data-len="${e.i}" class="dim`);
  }
  for (const h of P.room.holes || []) {
    const e = E[h.edge]; if (!e) continue;
    const t = wallThick(h.edge), tt = Math.max(0, Math.min(e.L - h.w, h.t));
    const pts = [[tt, -2], [tt + h.w, -2], [tt + h.w, t + 2], [tt, t + 2]].map(([u, v]) => [e.a[0] + e.d[0] * u + e.n[0] * v, e.a[1] + e.d[1] * u + e.n[1] * v]);
    const on = rsel?.type === 'hole' && rsel.id === h.id;
    s += `<polygon class="hole ${h.type}${on ? ' on' : ''}" data-h="${h.id}" points="${pts.map(p => p.join(',')).join(' ')}"/>`;
  }
  for (const p of F) s += `<circle class="vtx" cx="${p[0]}" cy="${p[1]}" r="2.5"/>`;
  g.innerHTML = s;
}
/** Thickness of wall i of the stored outline: its own, or the room's. */
const wallThick = i => P.room.thicks?.[i] ?? P.room.thick ?? 12;
function floorOk(F) {
  const E = edgesOf(F);
  return isSimple(F) && E.every(e => e.L < 0.5 || e.L >= 20);
}
function setEdgeLength(i, L) {
  const F0 = P.room.floor, E = edgesOf(F0), e = E[i], n = F0.length;
  if (!e || !(L >= 20)) return toast('Minst 20 cm');
  const j = (i + 1) % n, f = E[j];
  if (Math.abs(f.d[0] * e.d[0] + f.d[1] * e.d[1]) > 0.01) return toast('Väggen kan inte ändras här');
  const delta = L - e.L, F1 = moveEdge(F0, j, [e.d[0] * delta, e.d[1] * delta]);
  if (!floorOk(F1)) return toast('Rummet skulle gå i kors med sig självt');
  const before = snapshot();
  P.room = {...P.room, floor: F1};
  roomChanged(before);
}
function addHole(type) {
  if (!R.room.editable) return;
  const E = edgesOf(P.room.floor);
  const e = rsel?.type === 'edge' ? E[rsel.i] : rsel?.type === 'hole' ? E[(P.room.holes.find(h => h.id === rsel.id) || {}).edge] : null;
  if (!e) return toast('Klicka på en vägg först');
  const T = HOLE_TYPES[type], w = Math.min(T.w, e.L - 10);
  if (w < 40) return toast('Väggen är för kort');
  const n = (P.room.holes || []).filter(h => h.type === type).length + 1;
  const h = {id: holeId(), type, edge: e.i, t: r1((e.L - w) / 2), w, sill: T.sill, head: T.head, name: `${T.name} ${n}`};
  const before = snapshot();
  P.room = {...P.room, holes: [...(P.room.holes || []), h]};
  rsel = {type: 'hole', id: h.id};
  roomChanged(before);
}
function setHole(id, patch) {
  const before = snapshot();
  P.room = {...P.room, holes: P.room.holes.map(h => h.id === id ? {...h, ...patch} : h)};
  roomChanged(before);
}
function delHole(id) {
  const before = snapshot();
  P.room = {...P.room, holes: P.room.holes.filter(h => h.id !== id)};
  rsel = null; roomChanged(before);
}
function splitSel() {
  if (rsel?.type !== 'edge') return toast('Klicka på en vägg först');
  const F0 = P.room.floor, before = snapshot();
  const F1 = splitEdge(F0, rsel.i);
  // hålen på väggarna efter den delade flyttas två steg; de på den delade väggen hamnar på rätt halva
  const E0 = edgesOf(F0)[rsel.i];
  const holes = (P.room.holes || []).map(h => {
    if (h.edge > rsel.i) return {...h, edge: h.edge + 2};
    if (h.edge === rsel.i && h.t + h.w / 2 > E0.L / 2) return {...h, edge: h.edge + 2, t: Math.max(0, h.t - E0.L / 2)};
    return h;
  });
  const thicks = P.room.thicks ? [...P.room.thicks.slice(0, rsel.i + 1), P.room.thicks[rsel.i], P.room.thicks[rsel.i], ...P.room.thicks.slice(rsel.i + 1)] : undefined;
  P.room = {...P.room, floor: F1, holes, ...(thicks ? {thicks} : {})};
  rsel = {type: 'edge', i: rsel.i + 2};
  roomChanged(before);
  toast('Dra i den markerade halvan för att göra ett hack');
}
function setEdgeThick(i, v) {
  if (!(v >= 5 && v <= 60)) return toast('Mellan 5 och 60 cm');
  const before = snapshot(), n = P.room.floor.length;
  const thicks = Array.from({length: n}, (_, k) => P.room.thicks?.[k] ?? P.room.thick ?? 12);
  thicks[i] = Math.round(v * 10) / 10;
  P.room = {...P.room, thicks};
  roomChanged(before); renderRoomPanels();
}
function convertRaw() {
  const spec = editableFromRaw(P.room);
  if (!spec) return toast('Ritningen gick inte att göra redigerbar: köket måste ha raka, vinkelräta väggar');
  const before = snapshot();
  P.room = spec; rsel = null;
  roomChanged(before); renderRoomPanels(); renderEdit();
  toast('Nu går köksväggarna, fönstren och öppningarna att ändra');
}
function useTemplate(key) {
  const T = TEMPLATES.find(t => t.key === key); if (!T) return;
  const before = snapshot();
  const spec = T.make(); spec.name = P.room.name || spec.name;
  for (const k of ['north', 'place']) if (P.room[k] !== undefined) spec[k] = P.room[k];
  P.room = spec; rsel = null;
  roomChanged(before); fitKitchen();
}
function renderRoomPanels() {
  const r = R.room, left = $('roomtools'), right = $('roomprops');
  let h = `<h2>Rummet</h2><label>Namn<input class="z-input" id="r-name" value="${esc(P.room.name || '')}"></label>`;
  h += `<div class="two"><label>Takhöjd (cm)<input class="z-input" type="number" id="r-height" min="180" max="500" value="${r.height}"></label>`;
  if (r.editable) h += `<label>${P.room.thicks ? 'Alla väggar (cm)' : 'Väggtjocklek (cm)'}<input class="z-input" type="number" id="r-thick" min="5" max="60" value="${r.thick}"${P.room.thicks ? ' title="Ger alla väggar samma tjocklek. En vägg i taget ändras när den är markerad."' : ''}></label>`;
  h += `</div>`;
  h += `<div class="two"><label>Norr (grader)<input class="z-input" type="number" id="r-north" min="0" max="359" step="1" value="${Math.round(northDeg())}"></label><label>Ort<input class="z-input" readonly value="${esc([placeOf().city, placeOf().country].filter(Boolean).join(', ') || 'Egen plats')}" title="Väljs i ljusstudien i planläget"></label></div>`;
  if (r.editable) {
    h += `<p class="meta">Golvyta ${areaOf(r.floor).toFixed(1).replace('.', ',')} m² · ${r.floor.length} väggar</p>`;
    h += `<h2>Lägg till i markerad vägg</h2><div class="tool-row"><button class="z-tool" data-add="window">Fönster</button><button class="z-tool" data-add="door">Dörr</button><button class="z-tool" data-add="opening">Öppning</button></div>`;
    h += `<div class="tool-row"><button class="z-tool" id="r-split"${rsel?.type === 'edge' ? '' : ' disabled'}>Dela väggen</button></div>`;
    h += `<p class="hint">Dra i en vägg för att flytta den. Klicka på ett mått för att skriva in längden. Dra fönster och dörrar längs väggen. <b>Dela väggen</b> gör ett hack: dra sedan i ena halvan.</p>`;
  } else {
    h += `<p class="info">Rummet är en inläst ritning. Gör den redigerbar för att flytta väggar, fönster och dörrar i köket. Resten av ritningen, som hall och trappa, ligger kvar runt omkring.</p>`;
    h += `<div class="tool-row"><button class="z-btn z-btn-primary z-btn-sm" id="r-convert">Gör ritningen redigerbar</button></div>`;
  }
  h += `<h2>Börja från en mall</h2><div class="tpl">${TEMPLATES.map(t => `<button class="card tplc" data-tpl="${t.key}">${tplThumb(t)}<span>${esc(t.name)}</span><small>${esc(t.note)}</small></button>`).join('')}</div>`;
  left.innerHTML = h;
  // höger: markerad vägg eller öppning
  let q = '';
  if (r.editable && rsel?.type === 'edge') {
    const e = edgesOf(P.room.floor)[rsel.i];
    q += `<div class="ph"><strong>Vägg ${rsel.i + 1}</strong><span>Insidan av väggen</span></div><div class="two"><label>Längd (cm)<input class="z-input" type="number" id="e-len" min="20" step="1" value="${Math.round(e.L)}"></label><label>Tjocklek (cm)<input class="z-input" type="number" id="e-thick" min="5" max="60" step="0.5" value="${wallThick(rsel.i)}"></label></div><p class="hint">Längden ändras genom att väggen efter den flyttas.</p>`;
    const hs = (P.room.holes || []).filter(x => x.edge === rsel.i);
    if (hs.length) q += `<p class="meta">${hs.map(x => esc(x.name)).join(', ')}</p>`;
  } else if (rsel?.type === 'hole') {
    const hh = P.room.holes.find(x => x.id === rsel.id), e = edgesOf(P.room.floor)[hh.edge];
    q += `<div class="ph"><strong>${esc(hh.name)}</strong><span>På vägg ${hh.edge + 1}, ${Math.round(e.L)} cm lång</span></div>`;
    q += `<label>Namn<input class="z-input" id="h-name" value="${esc(hh.name)}"></label>`;
    q += `<label>Typ<select id="h-type">${Object.entries(HOLE_TYPES).map(([k, v]) => `<option value="${k}"${k === hh.type ? ' selected' : ''}>${v.name}</option>`).join('')}</select></label>`;
    q += `<div class="two"><label>Bredd (cm)<input class="z-input" type="number" id="h-w" min="30" max="${Math.round(e.L)}" value="${Math.round(hh.w)}"></label><label>Från hörnet (cm)<input class="z-input" type="number" id="h-t" min="0" max="${Math.round(e.L - hh.w)}" value="${Math.round(hh.t)}"></label></div>`;
    q += `<div class="two">${hh.type === 'window' ? `<label>Bröstning (cm)<input class="z-input" type="number" id="h-sill" min="0" max="200" value="${hh.sill ?? 90}"></label>` : ''}<label>Överkant (cm)<input class="z-input" type="number" id="h-head" min="100" max="${R.room.height}" value="${hh.head ?? 210}"></label></div>`;
    if (hh.type === 'window') q += `<div class="two"><label>Fönsterblad<select id="h-sashes">${[1, 2, 3, 4].map(n => `<option value="${n}"${(hh.sashes ?? 2) === n ? ' selected' : ''}>${n}</option>`).join('')}</select></label><label>Spröjs i varje blad<select id="h-bars">${BARS.map(([v, n]) => `<option value="${v}"${(hh.bars || 'none') === v ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>`;
    if (hh.type === 'door') q += `<label class="check"><input type="checkbox" id="h-flip"${hh.flip ? ' checked' : ''}> Gångjärn på andra sidan</label><label class="check"><input type="checkbox" id="h-closed"${hh.closed ? ' checked' : ''}> Stängd</label>`;
    q += `<div class="tool-row"><button class="z-btn z-btn-danger z-btn-sm" id="h-del">Ta bort</button></div>`;
  } else {
    q += `<p class="hint">${r.editable ? 'Klicka på en vägg, ett fönster eller en dörr för att ändra det.' : 'Den inlästa ritningen har dessa fönster och öppningar:'}</p>`;
    if (!r.editable) q += `<ul class="plain">${r.windows.map(w => `<li>${esc(w.name)}</li>`).join('')}${r.openings.map(o => `<li>${esc(o.name)}</li>`).join('')}</ul>`;
  }
  right.innerHTML = q;
}
function tplThumb(t) {
  const s = t.make(), F = s.floor, xs = F.map(p => p[0]), ys = F.map(p => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, m = Math.max(w, h) * 1.2;
  return `<svg viewBox="${x0 + w / 2 - m / 2} ${y0 + h / 2 - m / 2} ${m} ${m}" class="th"><polygon points="${F.map(p => p.join(',')).join(' ')}" fill="var(--kfloor)" stroke="var(--wall)" stroke-width="${m / 40}"/></svg>`;
}
function wireRoomPanels() {
  const left = $('roomtools'), right = $('roomprops');
  left.addEventListener('change', e => {
    const id = e.target.id, before = snapshot();
    if (id === 'r-name') { P.room = {...P.room, name: e.target.value.trim()}; commit(before); return; }
    if (id === 'r-height') { const v = Math.max(180, Math.min(500, +e.target.value || 250)); P.room = {...P.room, height: v}; roomChanged(before); }
    if (id === 'r-north') { P.room = {...P.room, north: ((Math.round(+e.target.value || 0) % 360) + 360) % 360}; commit(before); return; }
    if (id === 'r-thick') { const v = Math.max(5, Math.min(60, +e.target.value || 12)); const {thicks, ...rest} = P.room; P.room = {...rest, thick: v}; roomChanged(before); renderRoomPanels(); }
  });
  left.addEventListener('click', e => {
    const a = e.target.closest('[data-add]'); if (a) return addHole(a.dataset.add);
    if (e.target.closest('#r-split')) return splitSel();
    if (e.target.closest('#r-convert')) return convertRaw();
    const t = e.target.closest('[data-tpl]');
    if (t) openModal('Byta rum?', '<p>Rummet ersätts av mallen. Inredningen ligger kvar där den står. Det går att ångra.</p>', [['Avbryt', null], ['Byt rum', () => useTemplate(t.dataset.tpl)]]);
  });
  right.addEventListener('change', e => {
    const id = e.target.id, v = e.target.value;
    if (id === 'e-len') return setEdgeLength(rsel.i, +v);
    if (id === 'e-thick') return setEdgeThick(rsel.i, +v);
    if (rsel?.type !== 'hole') return;
    const hh = P.room.holes.find(x => x.id === rsel.id), e2 = edgesOf(P.room.floor)[hh.edge];
    if (id === 'h-name') setHole(hh.id, {name: v.trim() || hh.name});
    if (id === 'h-type') setHole(hh.id, {type: v, sill: HOLE_TYPES[v].sill, head: hh.head ?? HOLE_TYPES[v].head});
    if (id === 'h-w') { const w = Math.max(30, Math.min(e2.L, +v || hh.w)); setHole(hh.id, {w, t: Math.min(hh.t, e2.L - w)}); }
    if (id === 'h-t') setHole(hh.id, {t: Math.max(0, Math.min(e2.L - hh.w, +v || 0))});
    if (id === 'h-sill') setHole(hh.id, {sill: Math.max(0, Math.min(200, +v || 0))});
    if (id === 'h-head') setHole(hh.id, {head: Math.max(100, Math.min(R.room.height, +v || 210))});
    if (id === 'h-flip') setHole(hh.id, {flip: e.target.checked});
    if (id === 'h-closed') setHole(hh.id, {closed: e.target.checked});
    if (id === 'h-sashes') setHole(hh.id, {sashes: +v});
    if (id === 'h-bars') setHole(hh.id, {bars: v});
  });
  right.addEventListener('click', e => { if (e.target.closest('#h-del') && rsel?.type === 'hole') delHole(rsel.id); });
}


// ---------- Kompass och ljusstudie ----------
// Norr anges i grader medurs från planens "upp". Solens läge räknas ut för köket ort (land och stad, eller egna
// koordinater), den 15:e i vald månad och vald klocktid i ortens tid, med sommartid enligt EU-reglerna där den gäller.
// Ljuset kommer bara in genom fönstren, och genom de dörrar och öppningar mot andra rum man väljer att räkna som
// fönster: en ljusare gradient där solen når golvet genom öppningen. Ingen reflektion och ingen spridning.
const MONTHS = ['jan', 'feb', 'mars', 'april', 'maj', 'juni', 'juli', 'aug', 'sep', 'okt', 'nov', 'dec'];
const DOY = [15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349];
const deg = Math.PI / 180;
// [land, stad, latitud, longitud, normaltid (UTC+), sommartid enligt EU]
export const PLACES = [
  ['Sverige', 'Stockholm', 59.33, 18.07, 1, true], ['Sverige', 'Göteborg', 57.71, 11.97, 1, true], ['Sverige', 'Malmö', 55.60, 13.00, 1, true],
  ['Sverige', 'Uppsala', 59.86, 17.64, 1, true], ['Sverige', 'Västerås', 59.61, 16.55, 1, true], ['Sverige', 'Örebro', 59.27, 15.21, 1, true],
  ['Sverige', 'Linköping', 58.41, 15.62, 1, true], ['Sverige', 'Norrköping', 58.59, 16.18, 1, true], ['Sverige', 'Jönköping', 57.78, 14.16, 1, true],
  ['Sverige', 'Helsingborg', 56.05, 12.69, 1, true], ['Sverige', 'Karlstad', 59.38, 13.50, 1, true], ['Sverige', 'Gävle', 60.67, 17.14, 1, true],
  ['Sverige', 'Sundsvall', 62.39, 17.31, 1, true], ['Sverige', 'Östersund', 63.18, 14.64, 1, true], ['Sverige', 'Umeå', 63.83, 20.26, 1, true],
  ['Sverige', 'Luleå', 65.58, 22.15, 1, true], ['Sverige', 'Kiruna', 67.86, 20.23, 1, true], ['Sverige', 'Visby', 57.64, 18.30, 1, true],
  ['Norge', 'Oslo', 59.91, 10.75, 1, true], ['Norge', 'Bergen', 60.39, 5.32, 1, true], ['Norge', 'Trondheim', 63.43, 10.40, 1, true],
  ['Danmark', 'Köpenhamn', 55.68, 12.57, 1, true], ['Danmark', 'Aarhus', 56.16, 10.20, 1, true],
  ['Finland', 'Helsingfors', 60.17, 24.94, 2, true], ['Finland', 'Åbo', 60.45, 22.27, 2, true],
  ['Tyskland', 'Berlin', 52.52, 13.40, 1, true], ['Tyskland', 'Hamburg', 53.55, 9.99, 1, true], ['Tyskland', 'München', 48.14, 11.58, 1, true],
  ['Storbritannien', 'London', 51.51, -0.13, 0, true], ['Frankrike', 'Paris', 48.86, 2.35, 1, true], ['Spanien', 'Málaga', 36.72, -4.42, 1, true],
  ['Italien', 'Rom', 41.90, 12.50, 1, true],
];
const DEFAULT_PLACE = {country: 'Sverige', city: 'Stockholm', lat: 59.33, lon: 18.07, tz: 1, dst: true};
const placeOf = () => ({...DEFAULT_PLACE, ...(P?.room?.place || {})});

export function sunPosition(month, minutes, place = DEFAULT_PLACE) {
  const {lat, lon, tz, dst} = place;
  const N = DOY[month - 1], B = 2 * Math.PI * (N - 81) / 364;
  const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
  const utc = tz + (dst && month >= 4 && month <= 10 ? 1 : 0);
  const solar = minutes - utc * 60 + 4 * lon + eot;
  const H = (solar / 4 - 180) * deg, d = 23.45 * Math.sin(2 * Math.PI * (284 + N) / 365) * deg, f = lat * deg;
  const sinAlt = Math.sin(f) * Math.sin(d) + Math.cos(f) * Math.cos(d) * Math.cos(H);
  const alt = Math.asin(sinAlt);
  let az = Math.acos(Math.max(-1, Math.min(1, (Math.sin(d) - sinAlt * Math.sin(f)) / (Math.cos(alt) * Math.cos(f)))));
  if (Math.sin(H) > 0) az = 2 * Math.PI - az;
  return {alt, az};
}
const northDeg = () => +(P?.room?.north || 0);
/** The sun for the 3D view and the plan: on/off, height (radians) and the plan direction towards it. */
export function sunState() {
  const {alt, az} = sunPosition(ui.sun.month, ui.sun.minutes, placeOf());
  const n = northDeg() * deg, north = [Math.sin(n), -Math.cos(n)], east = [Math.cos(n), Math.sin(n)];
  const toSun = [east[0] * Math.sin(az) + north[0] * Math.cos(az), east[1] * Math.sin(az) + north[1] * Math.cos(az)];
  return {on: ui.sun.on, alt, az, toSun};
}
const compassWord = a => ['norr', 'nordost', 'öster', 'sydost', 'söder', 'sydväst', 'väster', 'nordväst'][Math.round(((a / deg) % 360) / 45) % 8];
const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Every opening light can come in through: windows, and doors and openings into other rooms (seen as windows out). */
function lightOpenings() {
  const r = R.room, K = r.kitchen, out = [];
  const side = {w: [-1, 0], e: [1, 0], n: [0, -1], s: [0, 1]};
  for (const w of r.windows) {
    const iv = side[w.inner]; if (!iv) continue;
    out.push({id: w.id, name: w.name, kind: 'window', rect: w, iv, sill: V?.sills?.[w.id] ?? w.sill, head: w.head, kitchen: !w.other});
  }
  for (const o of r.openings) {
    if (o.closed) continue; // en stängd dörr släpper inte in något ljus
    if (r.complete) continue; // hela våningen är ritad: ljuset kommer från de andra rummens fönster, genom öppningen
    // åt vilket håll ligger köket? Öppningar som inte gränsar till köket tas inte med.
    const c = [o.x + o.w / 2, o.y + o.h / 2], vert = o.w < o.h;
    let iv = null;
    for (const sgn of [1, -1]) { const n = vert ? [sgn, 0] : [0, sgn]; if (pointInPoly([c[0] + n[0] * 30, c[1] + n[1] * 30], K) && !pointInPoly([c[0] - n[0] * 30, c[1] - n[1] * 30], K)) iv = n; }
    if (!iv) continue;
    out.push({id: o.id, name: o.name, kind: 'opening', rect: o, iv, sill: 0, head: Math.min(o.head ?? 210, r.height), kitchen: true});
  }
  return out;
}
const lightOff = () => new Set(P?.room?.lightOff || []);

function renderCompass() {
  const n = northDeg();
  $('compass-needle')?.setAttribute('transform', `rotate(${n})`);
  const o = $('compass-o'); if (o) o.textContent = `${Math.round(n)}°`;
  $('compass')?.setAttribute('aria-valuenow', String(Math.round(n)));
}
function renderSunPanel() {
  const pl = placeOf(), box = $('sunbar');
  const key = PLACES.findIndex(x => x[0] === pl.country && x[1] === pl.city && Math.abs(x[2] - pl.lat) < 0.01);
  const countries = [...new Set(PLACES.map(x => x[0]))];
  const off = lightOff();
  box.innerHTML = `<div class="sun-head"><b>Ljusstudie</b><span id="sun-read" class="sun-read"></span></div>
    <label>Ort<select id="sun-place">${countries.map(c => `<optgroup label="${esc(c)}">${PLACES.map((x, i) => x[0] === c ? `<option value="${i}"${i === key ? ' selected' : ''}>${esc(x[1])}</option>` : '').join('')}</optgroup>`).join('')}<option value="custom"${key < 0 ? ' selected' : ''}>Annan plats…</option></select></label>
    ${key < 0 ? `<div class="sun-custom"><label>Latitud<input type="number" id="sun-lat" step="0.01" min="-66" max="70" value="${pl.lat}"></label><label>Longitud<input type="number" id="sun-lon" step="0.01" min="-180" max="180" value="${pl.lon}"></label><label>UTC+<input type="number" id="sun-tz" step="1" min="-12" max="14" value="${pl.tz}"></label><label class="check"><input type="checkbox" id="sun-dst"${pl.dst ? ' checked' : ''}> Sommartid</label></div>` : ''}
    <label>Månad <input type="range" id="sun-month" min="1" max="12" step="1" value="${ui.sun.month}"><output id="sun-month-o">${MONTHS[ui.sun.month - 1]}</output></label>
    <label>Klockan <input type="range" id="sun-time" min="180" max="1410" step="15" value="${ui.sun.minutes}"><output id="sun-time-o">${hhmm(ui.sun.minutes)}</output></label>
    <details class="sun-src"><summary>Ljus kommer in genom</summary>${lightOpenings().map(o => `<label class="check"><input type="checkbox" data-light="${esc(o.id)}"${off.has(o.id) ? '' : ' checked'}> ${esc(o.name)}${o.kind === 'opening' ? ' <small class="muted">(öppning, som fönster)</small>' : ''}</label>`).join('')}</details>`;
}
function renderSun() {
  // ljusstudien får aldrig stoppa resten av appen
  try { drawSun(); } catch (e) { console.error(e); const g = $('g-sun'); if (g) g.innerHTML = ''; }
}
function drawSun() {
  const g = $('g-sun'); if (!g) return;
  $('sunbar').hidden = !ui.sun.on || mode === 'room';
  if (!ui.sun.on || mode === 'room') { g.innerHTML = ''; return; }
  if (!$('sun-month')) renderSunPanel();
  $('sun-month-o').textContent = MONTHS[ui.sun.month - 1]; $('sun-time-o').textContent = hhmm(ui.sun.minutes);
  const S = sunState(), r = R.room, [bx, by, bw, bh] = r.bounds, pl = placeOf();
  const up = S.alt > 0.005;
  const L = [-S.toSun[0], -S.toSun[1]], ln = Math.hypot(L[0], L[1]) || 1; L[0] /= ln; L[1] /= ln;
  const off = lightOff(), beams = [];
  // Väggar skuggar: varje väggkant dras ut längs ljusets riktning. Stängda dörrar skuggar också.
  const FAR = 3000, close = P => [...P, P[0]], sweep = (a, b) => [a, b, [b[0] + L[0] * FAR, b[1] + L[1] * FAR], [a[0] + L[0] * FAR, a[1] + L[1] * FAR]];
  const casters = [...r.walls, ...r.openings.filter(o => o.closed).map(o => [[o.x, o.y], [o.x + o.w, o.y], [o.x + o.w, o.y + o.h], [o.x, o.y + o.h]])];
  const edges = casters.flatMap(W => W.map((a, i) => [a, W[(i + 1) % W.length]])).filter(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.05);
  // skuggan inne i rummet bakom en öppning: bara det som står innanför den räknas, så att en
  // öppning mot ett annat rum fungerar som ett fönster utåt
  const shadowFor = (a, b, iv) => {
    const side = p => (p[0] - a[0]) * iv[0] + (p[1] - a[1]) * iv[1], N = [-L[1], L[0]], lat = p => p[0] * N[0] + p[1] * N[1];
    const l0 = Math.min(lat(a), lat(b)) - 1, l1 = Math.max(lat(a), lat(b)) + 1, quads = [];
    for (let [p, q] of edges) {
      const sp = side(p), sq = side(q);
      // väggen som fönstret sitter i (och dess insida, som kan ligga någon centimeter fel) skuggar inte
      // fönstrets egen stråle; bara det som står inne i rummet gör det
      const T = 3;
      if (sp <= T && sq <= T) continue;
      if (Math.max(lat(p), lat(q)) < l0 || Math.min(lat(p), lat(q)) > l1) continue;
      if (sp < T || sq < T) { const k = (T - sp) / (sq - sp), c = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; if (sp < T) p = c; else q = c; }
      quads.push([close(sweep(p, q))]);
    }
    if (!quads.length) return null;
    try { return polygonClipping.union(...quads); } catch { return null; }
  };
  let floor = null;
  if (up) {
    // golvet i hela ritningen: ljuset stannar inne i huset
    try { floor = polygonClipping.union([close(r.kitchen)], ...r.areas.filter(a => a.kind === 'floor' || a.kind === 'tile').map(a => [close(a.poly)])); } catch { floor = [[close(r.kitchen)]]; }
  }
  for (const o of lightOpenings()) {
    if (!up || off.has(o.id)) continue;
    const {rect: w, iv} = o;
    if (L[0] * iv[0] + L[1] * iv[1] < 0.02) continue; // solen står på fel sida om öppningen
    const vert = iv[0] !== 0;
    // öppningens insida: linjen in mot rummet
    const fx = iv[0] < 0 ? w.x : w.x + w.w, fy = iv[1] < 0 ? w.y : w.y + w.h;
    const a = vert ? [fx, w.y] : [w.x, fy], b = vert ? [fx, w.y + w.h] : [w.x + w.w, fy];
    // Ljuskäglan börjar i fönsterplanet och går in i rummet så långt överkanten släpper in solen
    // (på golvet), och tonas ut till noll längst bort. Den visar var solen går genom rummet: över
    // bänken under fönstret lika väl som på golvet.
    const t = Math.tan(S.alt), ds = 0;
    const dh = Math.min(FAR, o.head / t, 600);
    if (dh - ds < 1) continue;
    const q = [[a[0] + L[0] * ds, a[1] + L[1] * ds], [b[0] + L[0] * ds, b[1] + L[1] * ds], [b[0] + L[0] * dh, b[1] + L[1] * dh], [a[0] + L[0] * dh, a[1] + L[1] * dh]];
    let lit = [[close(q)]];
    try {
      if (floor) lit = polygonClipping.intersection(lit, floor);
      const shadow = lit.length ? shadowFor(a, b, iv) : null;
      if (shadow) lit = polygonClipping.difference(lit, shadow);
    } catch { /* rita strålen utan skuggor */ }
    if (!lit.length) continue;
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const d = lit.map(poly => poly.map(ring => 'M' + ring.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z').join('')).join('');
    beams.push({o, d, g0: [m[0] + L[0] * ds, m[1] + L[1] * ds], g1: [m[0] + L[0] * dh, m[1] + L[1] * dh]});
  }
  const n = beams.filter(x => x.o.kind === 'window').length, no = beams.length - n;
  const l3 = mode === '3d' ? $('pt-light')?.value : 'dag';
  if (l3 && l3 !== 'dag') { $('sun-read').textContent = 'Solen visas i 3D bara i Dagsljus'; }
  else $('sun-read').textContent = !up ? `Solen är nere · ${pl.city || 'egen plats'}` : `Sol från ${compassWord(S.az)}, ${Math.round(S.alt / deg)}° · ${n ? `in genom ${n} fönster${no ? ` och ${no} öppning${no > 1 ? 'ar' : ''}` : ''}` : (no ? `in genom ${no} öppning${no > 1 ? 'ar' : ''}` : 'inte in genom något fönster just nu')}`;
  const poly = P => `<polygon points="${P.map(p => p.join(',')).join(' ')}"/>`;
  const floorClip = [r.kitchen, ...r.areas.filter(a => a.kind === 'floor' || a.kind === 'tile').map(a => a.poly)].map(poly).join('');
  // varje stråle: ljusast närmast öppningen, och borta längst bort
  const grad = (id, color, o0) => (x, i) => `<linearGradient id="${id}${i}" gradientUnits="userSpaceOnUse" x1="${x.g0[0].toFixed(1)}" y1="${x.g0[1].toFixed(1)}" x2="${x.g1[0].toFixed(1)}" y2="${x.g1[1].toFixed(1)}"><stop offset="0" stop-color="${color}" stop-opacity="${o0}"/><stop offset=".45" stop-color="${color}" stop-opacity="${o0 * 0.55}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient>`;
  const grads = beams.map(grad('sg', '#000', 1)).join('') + beams.map(grad('sw', '#ffd98a', 0.75)).join('');
  const shapes = (fill) => beams.map((x, i) => `<path d="${x.d}" fill-rule="evenodd" fill="url(#${fill}${i})"/>`).join('');
  const dark = up ? 0.5 : 0.62;
  g.innerHTML = `<defs>
      <clipPath id="sunf">${floorClip}</clipPath>
      <filter id="sunsoft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.5"/></filter>
      ${grads}
      <mask id="sunmask" maskUnits="userSpaceOnUse" x="${bx}" y="${by}" width="${bw}" height="${bh}">
        <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="#fff"/>
        <g filter="url(#sunsoft)">${shapes('sg')}</g>
      </mask>
    </defs>
    <g clip-path="url(#sunf)" pointer-events="none">
      <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="#141a2e" opacity="${dark}" mask="url(#sunmask)"/>
      <g filter="url(#sunsoft)" style="mix-blend-mode:multiply">${shapes('sw')}</g>
    </g>`;
}
// 3D-vyn flyttar bara solen när månad, klocka, ort eller norr ändras, utan att bygga om köket
const sunMoved = () => { const K = window.K3D; if (!K) return; if (K.sunChanged) K.sunChanged(); else K.sceneDirty(); };
function wireSunCompass() {
  const setStudy = on => {
    ui.sun.on = on; $('t-sun').checked = on; const t3 = $('pt-sun'); if (t3) t3.checked = on;
    renderSunPanel(); renderSun();
    // solen syns bara i dagsljuset: slår man på ljusstudien i kvälls- eller mulet läge byts ljuset till dagsljus
    if (on && $('pt-light') && $('pt-light').value !== 'dag') { $('pt-light').value = 'dag'; $('pt-light').dispatchEvent(new Event('change')); }
    else sunMoved();
  };
  $('t-sun').addEventListener('change', e => setStudy(e.target.checked));
  $('pt-sun')?.addEventListener('change', e => setStudy(e.target.checked));
  $('pt-light')?.addEventListener('change', () => renderSun());
  const box = $('sunbar');
  const setPlace = pl => { const before = snapshot(); P.room = {...P.room, place: pl}; commit(before); renderSunPanel(); renderSun(); sunMoved(); };
  box.addEventListener('input', e => {
    if (e.target.id === 'sun-month') ui.sun.month = +e.target.value;
    else if (e.target.id === 'sun-time') ui.sun.minutes = +e.target.value;
    else return;
    renderSun(); sunMoved();
  });
  box.addEventListener('change', e => {
    const id = e.target.id, pl = placeOf();
    if (id === 'sun-place') {
      if (e.target.value === 'custom') return setPlace({...pl, country: '', city: ''});
      const x = PLACES[+e.target.value]; return setPlace({country: x[0], city: x[1], lat: x[2], lon: x[3], tz: x[4], dst: x[5]});
    }
    if (id === 'sun-lat') return setPlace({...pl, country: '', city: '', lat: Math.max(-66, Math.min(70, +e.target.value || 0))});
    if (id === 'sun-lon') return setPlace({...pl, country: '', city: '', lon: Math.max(-180, Math.min(180, +e.target.value || 0))});
    if (id === 'sun-tz') return setPlace({...pl, country: '', city: '', tz: Math.round(+e.target.value || 0)});
    if (id === 'sun-dst') return setPlace({...pl, country: '', city: '', dst: e.target.checked});
    const L = e.target.dataset.light;
    if (L) {
      const before = snapshot(), off = lightOff();
      if (e.target.checked) off.delete(L); else off.add(L);
      P.room = {...P.room, lightOff: [...off]}; commit(before); renderSun();
    }
  });
  const el = $('compass');
  let drag = null;
  const angleAt = e => { const b = el.getBoundingClientRect(), x = e.clientX - (b.left + b.width / 2), y = e.clientY - (b.top + b.height / 2); return (Math.atan2(x, -y) / deg + 360) % 360; };
  const setNorth = (v, live) => { P.room = {...P.room, north: Math.round(((v % 360) + 360) % 360)}; renderCompass(); renderSun(); if (!live) window.K3D?.sceneDirty(); };
  el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); drag = {before: snapshot()}; });
  el.addEventListener('pointermove', e => { if (!drag) return; let a = angleAt(e); if (e.shiftKey) a = Math.round(a / 15) * 15; setNorth(a, true); });
  el.addEventListener('pointerup', () => { if (!drag) return; const d = drag; drag = null; commit(d.before); if (mode === 'room') renderRoomPanels(); });
  el.addEventListener('keydown', e => {
    const step = e.shiftKey ? 15 : 1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); const b = snapshot(); setNorth(northDeg() + step); commit(b); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); const b = snapshot(); setNorth(northDeg() - step); commit(b); }
  });
}

// ---------- Mus och tangentbord på planen ----------
let drag = null;
function wirePlan() {
  svg.addEventListener('pointerdown', e => {
    svg.setPointerCapture(e.pointerId);
    const [px, py] = toPlan(e);
    if (mode === 'room') {
      const lenEl = e.target.closest('[data-len]'), holeEl = e.target.closest('[data-h]'), edgeEl = e.target.closest('[data-e]');
      if (lenEl) { rsel = {type: 'edge', i: +lenEl.dataset.len}; renderEdit(); renderRoomPanels(); setTimeout(() => { const el = $('e-len'); if (el) { el.focus(); el.select(); } }, 0); drag = null; return; }
      if (holeEl) {
        const h = P.room.holes.find(x => x.id === holeEl.dataset.h), E = edgesOf(P.room.floor)[h.edge];
        const s = (px - E.a[0]) * E.d[0] + (py - E.a[1]) * E.d[1];
        rsel = {type: 'hole', id: h.id};
        drag = {type: 'hole', id: h.id, grab: s - h.t, e: E, before: snapshot(), moved: false};
        renderEdit(); renderRoomPanels(); return;
      }
      if (edgeEl) {
        const i = +edgeEl.dataset.e;
        rsel = {type: 'edge', i};
        drag = {type: 'edge', i, p0: [px, py], F0: P.room.floor.map(p => [...p]), n: edgesOf(P.room.floor)[i].n, before: snapshot(), moved: false};
        renderEdit(); renderRoomPanels(); return;
      }
      drag = {type: 'pan', sx: e.clientX, sy: e.clientY, v: {...view}, moved: false};
      return;
    }
    if (ui.measure) {
      const dm = e.target.closest('[data-meas]');
      if (dm) { const before = snapshot(); V.measures.splice(+dm.dataset.meas, 1); commit(before); drag = null; return; }
      const [px, py] = toPlan(e), a = measurePoint(px, py, null, e.altKey);
      drag = {type: 'measure', a, b: a, before: snapshot()};
      renderMeasures(); return;
    }
    if (e.target.closest('[data-rot]') && getItem(sel)) {
      const it = getItem(sel), [px, py] = toPlan(e);
      const kids = isRun(it) ? V.items.filter(o => ['hob','sink','tap'].includes(kindOf(o)) && hostOf(o, V.items) === it).map(o => ({o, x: o.x, y: o.y, rot: o.rot || 0})) : [];
      drag = {type: 'rotate', id: it.id, c: [it.x, it.y], a0: Math.atan2(py - it.y, px - it.x), r0: it.rot || 0, kids, before: snapshot(), moved: false};
      return;
    }
    const hs = e.target.closest('[data-side]'), hc = e.target.closest('[data-corner]');
    if ((hs || hc) && getItem(sel)) {
      const it = getItem(sel);
      drag = hs ? startResize(it, hs.dataset.side) : {type: 'radius', id: it.id, corner: +hc.dataset.corner, before: snapshot(), moved: false};
      return;
    }
    const rd = e.target.closest('[data-rdoor]');
    if (rd) { toggleRoomDoor(rd.dataset.rdoor); drag = null; return; }
    const g = e.target.closest('.item'), add = e.shiftKey || e.ctrlKey || e.metaKey;
    if (g) {
      const it = getItem(g.dataset.id);
      if (add) { setSel(it.id, true); renderItems(); renderMarks(); renderProps(); if (!selIds().includes(it.id)) { drag = null; return; } }
      else if (!selIds().includes(it.id)) setSel(it.id);
      else sel = it.id;
      drag = moveStart(it.id, px, py);
      renderItems(); renderMarks(); renderProps();
    } else if (add && mode === '2d') {
      drag = {type: 'box', a: [px, py], b: [px, py], base: selIds(), moved: false};
    } else {
      drag = {type: 'pan', sx: e.clientX, sy: e.clientY, v: {...view}, moved: false};
    }
  });
  svg.addEventListener('pointermove', e => {
    if (!drag) return;
    if (drag.type === 'rotate') {
      const it = getItem(drag.id); if (!it) return;
      const [px, py] = toPlan(e), a = Math.atan2(py - drag.c[1], px - drag.c[0]);
      let deg = drag.r0 + (a - drag.a0) * 180 / Math.PI;
      if (e.shiftKey) deg = Math.round(deg / 15) * 15;          // Skift: 15° i taget
      else if (!e.altKey) { const n = Math.round(deg / 45) * 45; if (Math.abs(deg - n) < 3) deg = n; } // fäst vid 0/45/90…
      deg = ((Math.round(deg) % 360) + 360) % 360;
      const dr = (deg - drag.r0) * Math.PI / 180, cs = Math.cos(dr), sn = Math.sin(dr);
      it.rot = deg; drag.moved = true; drag.deg = deg;
      for (const k of drag.kids) { const dx = k.x - drag.c[0], dy = k.y - drag.c[1]; k.o.x = drag.c[0] + dx * cs - dy * sn; k.o.y = drag.c[1] + dx * sn + dy * cs; k.o.rot = ((Math.round(k.rot + deg - drag.r0) % 360) + 360) % 360; }
      drag.at = [px, py];
      checks = runChecks(V); renderItems(); renderMarks(); renderProps(); return;
    }
    if (drag.type === 'measure') { const [px, py] = toPlan(e); drag.b = measurePoint(px, py, e.shiftKey ? drag.a : null, e.altKey); renderMeasures(); return; }
    if (drag.type === 'resize') { const [px, py] = toPlan(e); doResize(drag, px, py, e.altKey); return; }
    if (drag.type === 'radius') { const [px, py] = toPlan(e); doRadius(drag, px, py, e.altKey); return; }
    if (drag.type === 'item') {
      const [px, py] = toPlan(e); moveTo(drag, px, py, e.altKey);
    } else if (drag.type === 'box') {
      // markera allt som ruta täcker
      drag.b = toPlan(e); drag.moved = true;
      const x0 = Math.min(drag.a[0], drag.b[0]), x1 = Math.max(drag.a[0], drag.b[0]), y0 = Math.min(drag.a[1], drag.b[1]), y1 = Math.max(drag.a[1], drag.b[1]);
      const inside = V.items.filter(o => footprint(o).every(([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1)).map(o => o.id);
      multi.clear(); for (const id of [...drag.base, ...inside]) multi.add(id);
      sel = inside[inside.length - 1] || drag.base[drag.base.length - 1] || null;
      if (multi.size === 1) { sel = [...multi][0]; multi.clear(); }
      renderItems(); renderMarks(); renderProps();
    } else if (drag.type === 'edge') {
      const [px, py] = toPlan(e), off = Math.round((px - drag.p0[0]) * drag.n[0] + (py - drag.p0[1]) * drag.n[1]);
      const F1 = moveEdge(drag.F0, drag.i, [drag.n[0] * off, drag.n[1] * off]);
      if (!floorOk(F1)) return;
      P.room = {...P.room, floor: F1}; drag.moved = off !== 0;
      useRoom(); renderRoom(); renderEdit(); checks = runChecks(V); renderMarks(); renderSun();
    } else if (drag.type === 'hole') {
      const [px, py] = toPlan(e), E = drag.e, s = (px - E.a[0]) * E.d[0] + (py - E.a[1]) * E.d[1];
      const h = P.room.holes.find(x => x.id === drag.id);
      const t = Math.round(Math.max(0, Math.min(E.L - h.w, s - drag.grab)));
      if (t === h.t) return;
      P.room = {...P.room, holes: P.room.holes.map(x => x.id === drag.id ? {...x, t} : x)}; drag.moved = true;
      useRoom(); renderRoom(); renderEdit(); checks = runChecks(V); renderMarks();
    } else {
      const s = view.w / svg.clientWidth;
      setView({...drag.v, x: drag.v.x - (e.clientX - drag.sx) * s, y: drag.v.y - (e.clientY - drag.sy) * s});
      drag.moved = Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > 3;
    }
  });
  svg.addEventListener('pointerup', () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.type === 'rotate') { if (d.moved) commit(d.before); else renderMarks(); return; }
    if (d.type === 'measure') {
      if (Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]) >= 1) { V.measures.push({a: d.a, b: d.b}); commit(d.before); }
      else renderMeasures();
    }
    else if ((d.type === 'resize' || d.type === 'radius') && d.moved) { commit(d.before); renderProps(); }
    else if (d.type === 'resize' || d.type === 'radius') renderMarks();
    else if (d.type === 'item' && d.moved) commit(d.before);
    else if (d.type === 'box') renderMarks();
    else if (d.type === 'item' && kindOf(getItem(d.id)) === 'door') toggleDoorItem(d.id);
    else if (d.type === 'edge') {
      if (d.moved) {
        // städa bort hack som blev noll och raka hörn, och flytta hålen med
        const F1 = P.room.floor, F2 = cleanFloor(F1);
        if (F2.length !== F1.length) { P.room = {...P.room, floor: F2, holes: remapHoles(P.room.holes || [], F1, F2), ...(P.room.thicks ? {thicks: remapThicks(P.room.thicks, F1, F2)} : {})}; rsel = null; }
        roomChanged(d.before);
      }
    } else if (d.type === 'hole') { if (d.moved) roomChanged(d.before); }
    else if (d.type === 'pan' && !d.moved) {
      if (mode === 'room') { rsel = null; renderEdit(); renderRoomPanels(); }
      else { setSel(null); renderItems(); renderMarks(); renderProps(); }
    }
  });
  svg.addEventListener('wheel', e => {
    e.preventDefault();
    const [px, py] = toPlan(e), f = Math.exp(e.deltaY * 0.0012);
    const w = Math.min(5000, Math.max(60, view.w * f)), h = view.h * w / view.w;
    setView({x: px - (px - view.x) * w / view.w, y: py - (py - view.y) * h / view.h, w, h});
  }, {passive: false});
  new ResizeObserver(() => { if (svg.clientWidth) { const r = svg.clientWidth / svg.clientHeight; setView({...view, h: view.w / r}); } }).observe(svg);
  svg.addEventListener('dragover', e => e.preventDefault());
  svg.addEventListener('drop', e => { e.preventDefault(); const key = e.dataTransfer.getData('text/kp'); if (CAT[key]) addItem(key, toPlan(e)); });
}

// ---------- Mätverktyget ----------
// Dra i planen för att mäta. Ändarna fäster mot hörn, fönster- och dörrkanter, objekt och väggar;
// Skift håller linjen rak, Alt mäter fritt. Måtten sparas i varianten och tas bort med ett klick.
function setMeasure(on) {
  ui.measure = on;
  $('t-measure')?.classList.toggle('on', on);
  svg.classList.toggle('measuring', on);
  if (on) { setSel(null); refresh(); toast('Dra för att mäta. Klicka på ett mått för att ta bort det. Esc avslutar.'); }
  renderMeasures();
}
function measurePoint(px, py, from, free) {
  let p = [px, py];
  if (from) { // rakt: vågrätt eller lodrätt från startpunkten
    if (Math.abs(px - from[0]) > Math.abs(py - from[1])) p = [px, from[1]]; else p = [from[0], py];
  }
  if (!free) {
    const TH = 10 * pxCm();
    const horiz = from && p[1] === from[1];
    let best = null;
    for (const q of [...snapPoints(V.items, null), ...V.items.map(o => [o.x, o.y])]) {
      // rak linje: fäst längs linjen mot det som ligger nära den
      const dd = !from ? Math.hypot(q[0] - p[0], q[1] - p[1]) : horiz ? (Math.abs(q[1] - p[1]) < 60 ? Math.abs(q[0] - p[0]) : Infinity) : (Math.abs(q[0] - p[0]) < 60 ? Math.abs(q[1] - p[1]) : Infinity);
      if (dd < TH && (!best || dd < best.dd)) best = {dd, q};
    }
    if (best) return !from ? [...best.q] : horiz ? [best.q[0], from[1]] : [from[0], best.q[1]];
    // annars mot närmaste vägglinje
    let bw = null;
    for (const [a, b] of R.segs) {
      const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy; if (!L2) continue;
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)), c = [a[0] + dx * t, a[1] + dy * t];
      const dd = Math.hypot(c[0] - p[0], c[1] - p[1]);
      if (dd < TH && (!bw || dd < bw.dd)) bw = {dd, c};
    }
    if (bw && !from) return bw.c.map(v => Math.round(v * 10) / 10);
    if (bw && from) { const c = bw.c; return p[1] === from[1] ? [Math.round(c[0] * 10) / 10, from[1]] : [from[0], Math.round(c[1] * 10) / 10]; }
  }
  return p.map(v => Math.round(v * 2) / 2);
}
function renderMeasures() {
  const g = $('g-meas'); if (!g) return;
  if (!V || mode !== '2d') { g.innerHTML = ''; return; }
  const k = pxCm(), list = [...(V.measures || [])];
  if (drag?.type === 'measure') list.push({a: drag.a, b: drag.b, live: true});
  const fmt = v => (Math.abs(v - Math.round(v)) < 0.05 ? Math.round(v) : v.toFixed(1).replace('.', ',')) + ' cm';
  g.innerHTML = list.map((m, i) => {
    const [a, b] = [m.a, m.b], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = L ? [-(b[1] - a[1]) / L, (b[0] - a[0]) / L] : [0, 1], t = 5 * k;
    const tick = p => `<line x1="${p[0] - n[0] * t}" y1="${p[1] - n[1] * t}" x2="${p[0] + n[0] * t}" y2="${p[1] + n[1] * t}"/>`;
    const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], label = fmt(L), fw = (label.length * 6.4 + 10) * k, fh = 16 * k;
    return `<g class="meas${m.live ? ' live' : ''}"${m.live ? '' : ` data-meas="${i}"`}><line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>${tick(a)}${tick(b)}
      <rect x="${c[0] - fw / 2}" y="${c[1] - fh / 2}" width="${fw}" height="${fh}" rx="${4 * k}"/><text x="${c[0]}" y="${c[1] + 4 * k}" font-size="${11 * k}" text-anchor="middle">${label}</text>${m.live || !ui.measure ? '' : `<title>Klicka för att ta bort måttet</title>`}</g>`;
  }).join('');
  const clr = $('t-mclear'); if (clr) clr.hidden = !(V.measures || []).length;
}

// ---------- Storlek och hörn genom att dra i planen ----------
function startResize(it, side) {
  const [sx, sy] = SIDES[side], horiz = !!sx, {ux, uy} = axes(it);
  const axis = horiz ? [ux[0] * sx, ux[1] * sx] : [uy[0] * sy, uy[1] * sy], perp = horiz ? uy : ux;
  // den motsatta kanten ligger still
  const anchor = horiz ? toWorld(it, -sx * W(it) / 2, 0) : toWorld(it, 0, -sy * D(it) / 2);
  return {type: 'resize', id: it.id, side, horiz, axis, perp, anchor, half: (horiz ? D(it) : W(it)) / 2, before: snapshot(), moved: false,
    kids: isRun(it) ? V.items.filter(o => ['hob','sink','tap'].includes(kindOf(o)) && hostOf(o, V.items) === it) : []};
}
function doResize(dr, px, py, free) {
  const it = getItem(dr.id); if (!it) return;
  const {axis, perp, anchor} = dr, dot = (p, v) => (p[0] - anchor[0]) * v[0] + (p[1] - anchor[1]) * v[1];
  let size = dot([px, py], axis);
  snapGuides.length = 0;
  if (!free) {
    // fäst kanten mot fönsterkanter, väggar och andra objekt som ligger i närheten
    let best = null;
    const TH = Math.max(3, 9 * pxCm());
    for (const q of snapPoints(V.items, it)) {
      if (dr.kids.some(o => footprint(o).some(c => c[0] === q[0] && c[1] === q[1]))) continue;
      const along = dot(q, axis), across = dot(q, perp);
      if (Math.abs(across) > dr.half + 90 || along < 10) continue;
      const dd = Math.abs(along - size);
      if (dd < TH && (!best || dd < best.dd)) best = {dd, along, across, q};
    }
    if (best) {
      size = best.along;
      const c = Math.max(-dr.half, Math.min(dr.half, best.across));
      snapGuides.push([best.q, [anchor[0] + axis[0] * size + perp[0] * c, anchor[1] + axis[1] * size + perp[1] * c]]);
    } else size = Math.round(size);
  }
  size = Math.max(10, Math.min(600, Math.round(size * 10) / 10));
  const key = dr.horiz ? 'w' : 'd';
  if (size === (dr.horiz ? W(it) : D(it)) && dr.moved) return;
  it[key] = size;
  [it.x, it.y] = [anchor[0] + axis[0] * size / 2, anchor[1] + axis[1] * size / 2];
  dr.moved = true;
  checks = runChecks(V); renderItems(); renderMarks(); renderProps();
}
function doRadius(dr, px, py, one) {
  const it = getItem(dr.id); if (!it) return;
  const [lx, ly] = toLocal(it, px, py), sx = dr.corner === 1 || dr.corner === 2 ? 1 : -1, sy = dr.corner >= 2 ? 1 : -1;
  const m = Math.min(W(it), D(it)) / 2;
  // hur långt in från hörnet pekaren är, längs diagonalen
  let r = ((W(it) / 2 - sx * lx) + (D(it) / 2 - sy * ly)) / 2;
  r = Math.max(0, Math.min(m, r));
  if (r < 10 * pxCm()) r = 0; else if (m - r < 5 * pxCm()) r = 999; else r = Math.round(r);
  const cur = radiiOf(it);
  if (one || dr.one) { dr.one = true; const a = Array.isArray(it.r) ? [...it.r] : cur.slice(); a[dr.corner] = r; it.r = a.every(v => v === a[0]) ? a[0] : a; }
  else it.r = r;
  dr.moved = true;
  renderItems(); renderMarks(); renderProps();
}

// ---------- Dörrar: klicka för att öppna och stänga ----------
function toggleDoorItem(id) {
  const it = getItem(id); if (!it) return;
  const before = snapshot(); it.open = it.open === false; commit(before);
  toast(it.open === false ? 'Dörren är stängd' : 'Dörren är öppen');
}
function toggleRoomDoor(holeId) {
  const h = (P.room.holes || []).find(x => x.id === holeId); if (!h) return;
  const before = snapshot();
  P.room = {...P.room, holes: P.room.holes.map(x => x.id === holeId ? {...x, closed: !x.closed} : x)};
  roomChanged(before);
  toast(h.closed ? 'Dörren är öppen' : 'Dörren är stängd');
}

// ---------- Lägga till, redigera ----------
function addItem(key, at) {
  if (mode === 'room') setMode('2d');
  const before = snapshot();
  const it = {key, x: at ? at[0] : view.x + view.w / 2, y: at ? at[1] : view.y + view.h / 2, rot: 0, id: 'i' + (seq++)};
  V.items.push(it); snapItem(it, V.items, false); setSel(it.id);
  // En diskbänk kommer med sin diskho, mitt på bänken; den går att flytta längs bänken.
  const combo = CAT[key].combo;
  if (combo && CAT[combo]) { const s = {key: combo, x: it.x, y: it.y, rot: it.rot, id: 'i' + (seq++)}; V.items.push(s); snapItem(s, V.items, false); }
  commit(before);
}
function setProp(id, patch) {
  const it = getItem(id); if (!it) return;
  const before = snapshot(); Object.assign(it, patch);
  if ((patch.w !== undefined || patch.d !== undefined) && defOf(it).snap === 'wall') snapItem(it, V.items, false);
  commit(before);
}
function rotateSel(delta) {
  const ids = selIds();
  if (ids.length > 1) { // vrid gruppen runt sin mitt
    const before = snapshot(), its = ids.map(getItem);
    const c = [its.reduce((a, o) => a + o.x, 0) / its.length, its.reduce((a, o) => a + o.y, 0) / its.length];
    const r = delta * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r);
    for (const o of its) { const dx = o.x - c[0], dy = o.y - c[1]; o.x = Math.round((c[0] + dx * cs - dy * sn) * 10) / 10; o.y = Math.round((c[1] + dx * sn + dy * cs) * 10) / 10; o.rot = ((o.rot || 0) + delta + 360) % 360; }
    return commit(before);
  }
  const it = getItem(sel); if (!it) return;
  const before = snapshot();
  it.rot = ((it.rot || 0) + delta + 360) % 360;
  if (defOf(it).snap === 'wall') { const {uy} = axes(it); it.x += uy[0] * 2; it.y += uy[1] * 2; snapItem(it, V.items, false); }
  commit(before);
}
function delSel() { const ids = new Set(selIds()); if (!ids.size) return; const before = snapshot(); V.items = V.items.filter(i => !ids.has(i.id)); setSel(null); commit(before); }
function dupSel() {
  const ids = selIds();
  if (ids.length > 1) { // kopiera gruppen och lägg kopian bredvid, 30 cm åt höger och nedåt
    const before = snapshot(), out = [];
    for (const id of ids) { const n = {...clone(getItem(id)), id: 'i' + (seq++)}; n.x += 30; n.y += 30; V.items.push(n); out.push(n.id); }
    multi.clear(); for (const id of out) multi.add(id); sel = out[out.length - 1];
    return commit(before);
  }
  const it = getItem(sel); if (!it) return;
  const before = snapshot(), n = {...clone(it), id: 'i' + (seq++)}, {ux} = axes(it);
  n.x += ux[0] * W(it); n.y += ux[1] * W(it);
  V.items.push(n); snapItem(n, V.items, false); setSel(n.id); commit(before);
}
function onKey(e) {
  if (!document.body.contains(svg)) return;
  if (e.target.closest('input,textarea,select') || $('modal').open) return;
  if (document.getElementById('print-root')) { if (e.key === 'Escape') document.getElementById('pp-back')?.click(); return; }
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if (mod && k === 'y') { e.preventDefault(); redo(); }
  else if (mod && k === 's') { e.preventDefault(); save(); }
  else if (mod && k === 'p' && !document.getElementById('print-root')) { e.preventDefault(); printDialog(); }
  else if (mode === 'room') {
    if ((k === 'delete' || k === 'backspace') && rsel?.type === 'hole') { e.preventDefault(); delHole(rsel.id); }
    else if (k === 'escape') { rsel = null; renderEdit(); renderRoomPanels(); }
  }
  else if (mod && k === 'd') { e.preventDefault(); dupSel(); }
  else if (k === 'm' && mode === '2d' && !mod) setMeasure(!ui.measure);
  else if (k === 'escape' && ui.measure) setMeasure(false);
  else if (k === 'r') rotateSel(e.shiftKey ? -90 : 90);
  else if (k === 'delete' || k === 'backspace') { if (sel) { e.preventDefault(); delSel(); } }
  else if (k === 'escape') { setSel(null); focusCheck = null; refresh(); }
  else if (mod && k === 'a' && mode === '2d') { e.preventDefault(); multi.clear(); for (const o of V.items) multi.add(o.id); sel = V.items[V.items.length - 1]?.id || null; if (multi.size < 2) multi.clear(); refresh(); }
  else if (k.startsWith('arrow') && selIds().length) {
    e.preventDefault(); const st = e.shiftKey ? 10 : 1, before = snapshot();
    for (const it of selIds().map(getItem)) { if (k === 'arrowleft') it.x -= st; if (k === 'arrowright') it.x += st; if (k === 'arrowup') it.y -= st; if (k === 'arrowdown') it.y += st; }
    commit(before);
  }
}

// ---------- Katalog ----------
// Tillverkarens egen bild när den finns; annars (eller om bilden inte går att hämta) vår ritning uppifrån.
const imgThumb = (src, fallback) => `<span class="pic"><img src="${esc(src)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('broken')">${fallback}</span>`;
function thumb(def) {
  if (def.img) return imgThumb(def.img, planThumb(def));
  return planThumb(def);
}
function planThumb(def) {
  const it = {key: def.key, x: 0, y: 0, rot: 0, id: '_'};
  const w = def.w, d = def.d, m = Math.max(w, d) * 1.15;
  return `<svg viewBox="${-m / 2} ${-m / 2} ${m} ${m}" class="th">${itemSVG(it).html.replace(' class="item', ' class="itm')}</svg>`;
}
// Katalogen: filtrera på IKEA METOD, fritt mått eller luckor, och på typ; luckorna på tillverkare, material och stil.
const catF = {brand: 'alla', type: '', maker: '', material: '', style: '', sort: ''};
const TYPES = [['', 'Alla typer'], ['bänk', 'Bänkskåp och bänkar'], ['vägg', 'Väggskåp'], ['hög', 'Högskåp'], ['vitvaror', 'Vitvaror'], ['disk', 'Diskhoar och blandare'], ['ljus', 'Belysning'], ['öar', 'Öar, bord och stolar'], ['apparat', 'Apparater på bänken'], ['växt', 'Växter'], ['rum', 'Rum']];
const typeOf = c => c.kind === 'light' ? 'ljus' : ['sink', 'tap'].includes(c.kind) ? 'disk' : /vitvaror/i.test(c.cat) ? 'vitvaror' : /bänk/i.test(c.cat) ? 'bänk' : /vägg/i.test(c.cat) ? 'vägg' : /hög/i.test(c.cat) ? 'hög' : /öar/i.test(c.cat) ? 'öar' : /apparat/i.test(c.cat) ? 'apparat' : /växt/i.test(c.cat) ? 'växt' : 'rum';
const priceHelpers = () => ({defOf, W, D, H, kindOf});
const cardPrice = c => {
  if (c.sek && !['base', 'wall', 'tall'].includes(c.kind)) return (c.approx ? 'ca ' : '') + kr(c.sek);
  if (!['base', 'wall', 'tall', 'island'].includes(c.kind) || ['winefree', 'freefridge'].includes(c.front)) return '';
  try { const it = {key: c.key, x: 0, y: 0, rot: 0}; const L = shoppingList({items: [it], style: {...V.style, prices: {}}}, priceHelpers()); return L.total ? 'ca ' + kr(L.total - L.lines.filter(l => l.sec === 'Bänkskiva').reduce((s, l) => s + (l.sum || 0), 0)) : ''; } catch { return ''; }
};
function renderCatalog(q = $('cat-q')?.value || '') {
  const chip = (k, v, n) => `<button class="z-tool${catF[k] === v ? ' on' : ''}" data-cf="${k}" data-v="${v}">${n}</button>`;
  const fronts = catF.brand === 'luckor';
  $('cat-f').innerHTML = `<div class="seg">${chip('brand', 'alla', 'Alla')}${chip('brand', 'ikea', 'IKEA METOD')}${chip('brand', 'fri', 'Fritt mått')}${chip('brand', 'luckor', 'Luckor')}${chip('brand', 'ljus', 'Belysning')}</div>`
    + (fronts
      ? `<div class="row"><select data-cs="maker" aria-label="Tillverkare"><option value="">Alla tillverkare</option>${Object.entries(MAKERS).filter(([k]) => k !== 'fri').map(([k, m]) => `<option value="${k}"${catF.maker === k ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select>
         <select data-cs="material" aria-label="Material"><option value="">Alla material</option>${['lack', 'folie', 'tra', 'rostfritt'].map(k => `<option value="${k}"${catF.material === k ? ' selected' : ''}>${MATERIALS[k]}</option>`).join('')}</select></div>
         <div class="row"><select data-cs="style" aria-label="Stil"><option value="">Alla stilar</option>${[['slat', 'Släta'], ['ram', 'Ram / shaker'], ['spar', 'Spår och plankor'], ['monster', 'Mönster och linjer']].map(([k, n]) => `<option value="${k}"${catF.style === k ? ' selected' : ''}>${n}</option>`).join('')}</select>
         <select data-cs="sort" aria-label="Sortera"><option value="">Tillverkare</option><option value="pris"${catF.sort === 'pris' ? ' selected' : ''}>Lägst pris först</option><option value="prisned"${catF.sort === 'prisned' ? ' selected' : ''}>Högst pris först</option></select></div>`
      : `<select data-cs="type" aria-label="Typ">${TYPES.map(([k, n]) => `<option value="${k}"${catF.type === k ? ' selected' : ''}>${n}</option>`).join('')}</select>`);
  const ql = q.toLowerCase();
  if (fronts) {
    let list = FRONTS.filter(f => f.id !== 'fri' && (!catF.maker || f.maker === catF.maker) && (!catF.material || f.material === catF.material) && (!catF.style || styleGroup(f.style) === catF.style)
      && (!ql || (f.name + ' ' + MAKERS[f.maker].name + ' ' + f.colors.map(c => c[0]).join(' ')).toLowerCase().includes(ql)));
    if (catF.sort) list = [...list].sort((a, b) => catF.sort === 'pris' ? a.p - b.p : b.p - a.p);
    const target = selIds().length ? `${selIds().length === 1 ? 'det markerade' : selIds().length + ' markerade'}` : 'hela köket';
    $('cat-list').innerHTML = `<p class="hint">Klicka på en lucka för att använda den på ${target}. Priset gäller en dörr 60 × 80 cm${list.some(f => f.approx) ? '; ca-priser är uppskattade' : ''}.</p>`
      + `<div class="fcards">${list.map(f => `<button class="fcard${(V.style.fp || 'fri') === f.id ? ' on' : ''}" data-fp="${f.id}" title="${esc(MAKERS[f.maker].name + ' ' + f.name)}">
          ${f.img ? imgThumb(f.img, `<span class="fprev" style="${swatchCss(f.colors[0]?.[1] || '#eee')}">${frontPreviewSVG(f.style)}</span>`) : `<span class="fprev" style="${swatchCss(f.colors[0]?.[1] || '#eee')}">${frontPreviewSVG(f.style)}</span>`}
          <span class="fname"><b>${esc(f.name)}</b><small>${esc(MAKERS[f.maker].name)} · ${esc(MATERIALS[f.material] || '')} · ${esc(STYLES[f.style] || '')}</small>
          <span class="fsw">${f.colors.slice(0, 8).map(c => `<i style="${swatchCss(c[1])}" title="${esc(c[0])}"></i>`).join('')}${f.colors.length > 8 ? `<em>+${f.colors.length - 8}</em>` : ''}${f.custom ? '<em>valfri kulör</em>' : ''}</span></span>
          <span class="fprice">${f.approx ? 'ca ' : ''}${kr(f.p)}${f.glass ? '<small>vitrin</small>' : ''}</span></button>`).join('')}</div>`
      + `<p class="hint">Källor: ${Object.entries(MAKERS).filter(([k]) => k !== 'fri').map(([k, m]) => `<a href="${m.url}" target="_blank" rel="noopener">${esc(m.name)}</a>`).join(' · ')}</p>`;
    return;
  }
  const groups = {};
  for (const c of CATALOG) {
    if (catF.brand === 'ikea' && c.brand !== 'IKEA') continue;
    if (catF.brand === 'fri' && (c.brand === 'IKEA' || c.kind === 'light')) continue;
    if (catF.brand === 'ljus' && c.kind !== 'light') continue;
    if (catF.type && typeOf(c) !== catF.type) continue;
    if (ql && !(c.name + ' ' + c.cat).toLowerCase().includes(ql)) continue;
    (groups[c.cat] ||= []).push(c);
  }
  $('cat-list').innerHTML = Object.entries(groups).map(([g, list]) => `<h3>${esc(g)}</h3><div class="cards">${list.map(c => { const pr = cardPrice(c); return `<button class="card" draggable="true" data-key="${c.key}" title="${esc(c.info || c.name)}">${thumb(c)}<span>${esc(c.name)}</span><small>${c.fixed ? `${c.w} × ${c.d}` : (c.widths ? c.widths.join(', ') : c.w)}${c.heights ? ` · h ${c.heights.join('/')}` : ''}</small>${pr ? `<small class="price">${pr}</small>` : ''}</button>`; }).join('')}</div>`).join('') || '<p class="hint">Inget matchar filtret.</p>';
}
const WOOD_CSS = {oak: '#C4A076', walnut: '#60422E', ash: '#D6C09C', ashwhite: '#E4DAC6', oakdark: '#76563A', oakwhite: '#DCCCB0', oakraw: '#CEBC9E', oakblack: '#342D28'};
function swatchCss(spec) {
  if (!spec) return '';
  if (spec.startsWith('#')) return `background:${spec}`;
  if (spec === 'steel') return 'background:linear-gradient(135deg,#e1e3e6,#9a9da1)';
  const c = WOOD_CSS[spec.slice(5)] || '#C4A076';
  return `background:repeating-linear-gradient(90deg,${c} 0 3px,color-mix(in srgb,${c} 86%,#000) 3px 4px,${c} 4px 7px)`;
}
function frontPreviewSVG(st) {
  const g = 'stroke="rgba(0,0,0,.28)" stroke-width="1.2" fill="none"';
  const body = {
    shaker: `<rect x="5" y="5" width="30" height="40" ${g}/>`, shakersmal: `<rect x="3.5" y="3.5" width="33" height="43" ${g}/>`,
    spegel: `<rect x="5" y="5" width="30" height="40" ${g}/><rect x="8" y="8" width="24" height="34" ${g}/>`,
    spar: [8, 13, 18, 23, 28, 33].map(x => `<line x1="${x}" y1="1" x2="${x}" y2="49" ${g}/>`).join(''),
    plank: [10, 20, 30].map(x => `<line x1="${x}" y1="1" x2="${x}" y2="49" ${g}/>`).join(''),
    linje: `<rect x="4" y="4" width="32" height="42" rx="1" ${g}/>`,
    rutor: `<line x1="20" y1="1" x2="20" y2="49" ${g}/><line x1="1" y1="17" x2="39" y2="17" ${g}/><line x1="1" y1="33" x2="39" y2="33" ${g}/>`,
    golden: `<line x1="15" y1="1" x2="15" y2="49" ${g}/><line x1="15" y1="31" x2="39" y2="31" ${g}/>`,
  }[st] || '';
  return `<svg viewBox="0 0 40 50" aria-hidden="true">${body}</svg>`;
}

// ---------- Egenskaper ----------
const opt = (list, cur, fmt = v => v) => list.map(v => `<option value="${v}"${String(v) === String(cur) ? ' selected' : ''}>${esc(fmt(v))}</option>`).join('');
function renderProps() {
  const it = getItem(sel), box = $('props');
  if (selIds().length > 1) {
    const ids = selIds();
    box.innerHTML = `<div class="ph"><strong>${ids.length} objekt markerade</strong><span>${esc([...new Set(ids.map(id => defOf(getItem(id)).name))].slice(0, 4).join(', '))}${new Set(ids.map(id => defOf(getItem(id)).name)).size > 4 ? '…' : ''}</span></div>
      <p class="hint">Dra i något av dem för att flytta alla. <kbd>Skift</kbd>-klicka för att lägga till eller ta bort ett objekt, eller håll <kbd>Skift</kbd> och dra en ruta. Piltangenterna flyttar alla, <kbd>R</kbd> vrider gruppen.</p>
      <div class="tool-row"><button class="z-btn z-btn-sm" id="p-mrot">Vrid 90°</button><button class="z-btn z-btn-sm" id="p-mdup">Duplicera</button><button class="z-btn z-btn-sm danger" id="p-mdel">Ta bort</button></div>`
      + frontControls(ids.map(getItem).filter(Boolean));
    $('p-mrot').onclick = () => rotateSel(90); $('p-mdup').onclick = dupSel; $('p-mdel').onclick = delSel;
    wireFrontControls(ids);
    return;
  }
  if (!it) { box.innerHTML = `<p class="hint">Klicka på ett objekt för att ändra det. Dra från katalogen eller klicka på en byggkloss för att lägga till.</p><p class="keys"><kbd>R</kbd> vrid · <kbd>Del</kbd> ta bort · <kbd>Ctrl</kbd>+<kbd>D</kbd> duplicera · <kbd>Alt</kbd> dra utan att fästa · piltangenter flyttar 1 cm · <kbd>Skift</kbd>-klick eller <kbd>Skift</kbd>+dra en ruta markerar flera</p>`; return; }
  const def = defOf(it);
  const widths = def.widths || [def.w];
  let h = `<div class="ph"><strong>${esc(def.name)}</strong><span>${esc(def.cat)}</span></div>`;
  if (def.info) h += `<p class="info">${esc(def.info)}</p>`;
  if (!def.fixed) {
    h += `<label>${def.free ? 'Längd' : 'Bredd'} (cm)<span class="row"><select id="p-wsel">${opt([...new Set([...widths, W(it)])].sort((a, b) => a - b), W(it))}</select>${def.custom || !widths.includes(W(it)) ? `<input id="p-w" type="number" min="5" max="600" step="${def.free ? 1 : 0.5}" value="${W(it)}" aria-label="Längd i cm">` : ''}</span></label>`;
    if (def.depths) h += `<label>Djup (cm)<span class="row"><select id="p-d">${opt([...new Set([...def.depths, D(it)])].sort((a, b) => a - b), D(it))}</select>${def.custom || def.free ? `<input id="p-dn" type="number" min="10" max="600" step="0.5" value="${D(it)}" aria-label="Djup i cm">` : ''}</span></label>`;
  }
  if (def.heights && !def.fixed) {
    const hc = Math.round(H(it) - (def.hplus || 0));
    h += `<label>Höjd, stomme (cm)<select id="p-h">${opt([...new Set([...def.heights, hc])].sort((a, b) => a - b), hc)}</select></label>`;
  }
  if (canRound(it)) {
    const r4 = radiiOf(it), m = Math.min(W(it), D(it)) / 2, all = r4.every(v => Math.abs(v - r4[0]) < 0.05);
    const shape = all && r4[0] === 0 ? 'sq' : all && r4[0] >= m - 0.05 ? 'round' : !all && r4[0] === 0 && r4[1] === 0 && r4[2] >= m - 0.05 && r4[3] >= m - 0.05 ? 'half' : all ? 'soft' : '';
    h += `<label>Form</label><div class="seg shapes">${[['sq', 'Fyrkantigt'], ['soft', 'Rundade hörn'], ['half', 'Halvrunt'], ['round', W(it) === D(it) ? 'Runt' : 'Ovalt']].map(([k, n]) => `<button class="z-tool${shape === k ? ' on' : ''}" data-shape="${k}">${n}</button>`).join('')}</div>`;
    h += `<label>Hörnradie (cm)<span class="row"><input id="p-r" type="number" min="0" max="${Math.floor(m)}" step="1" value="${all ? Math.round(r4[0]) : ''}" placeholder="olika"><label class="check inline"><input type="checkbox" id="p-rsep"${all && !ui.rsep ? '' : ' checked'}> Olika hörn</label></span></label>`;
    if (!all || ui.rsep) h += `<div class="radii">${['Bak vänster', 'Bak höger', 'Fram vänster', 'Fram höger'].map((n, j) => { const i = [0, 1, 3, 2][j]; return `<label>${n}<input type="number" min="0" max="${Math.floor(m)}" step="1" data-ri="${i}" value="${Math.round(r4[i])}"></label>`; }).join('')}</div>`;
    h += `<p class="hint">Dra i prickarna i hörnen för att runda dem${canResizeW(it) ? ' och i kanterna för storleken' : ''}. Håll <kbd>Alt</kbd> för ett hörn i taget.</p>`;
  }
  if (['base'].includes(def.kind) && !['dm','oven','wineglass','winedoor'].includes(def.front)) h += `<label>Front<select id="p-front">${opt(['run','door','drawers','sink','blind','filler'], it.front || def.front, v => ({run:'Luckor om ca 60 cm', door:'Dörr', drawers:'Lådor', sink:'Diskskåp', blind:'Blindhörn', filler:'Passbit'}[v]))}</select></label>`;
  if (hasDoors(it)) h += `<label>Luckornas gångjärn<select id="p-hinge">${[['', W(it) > 61 && !['run'].includes(it.front || def.front) ? 'Standard (dubbla utåt)' : 'Standard'], ['l', 'Vänster'], ['r', 'Höger']].map(([v, n]) => `<option value="${v}"${(it.hinge || '') === v ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`;
  if (def.kind === 'appliance') h += `<label>Färg<select id="p-acolor">${[['steel', 'Rostfritt'], ['black', 'Svart'], ['white', 'Vit'], ['creme', 'Crème'], ['red', 'Röd'], ['mint', 'Mint']].map(([v, n]) => `<option value="${v}"${(it.acolor || def.acolor || 'steel') === v ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`;
  h += frontControls([it]);
  if (def.kind === 'plant') {
    h += `<label>Kruka<select id="p-pot">${[['terrakotta', 'Terrakotta'], ['vit', 'Vit'], ['svart', 'Svart'], ['gron', 'Grön glaserad'], ['gra', 'Grå betong']].map(([v, n]) => `<option value="${v}"${(it.pot || def.pot_c) === v ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`;
    h += `<label>Står på höjd (cm)<span class="row"><input type="number" id="p-z0" min="0" max="250" step="1" value="${Z0(it)}"></span></label><div class="tool-row"><button class="z-btn z-btn-sm" data-z0="0">Golvet</button><button class="z-btn z-btn-sm" data-z0="90">Bänken</button><button class="z-btn z-btn-sm" data-z0="sill">Fönsterbänken</button></div>`;
  }
  if (def.kind === 'light') {
    const dim = it.dim ?? 100;
    // lm är per armatur, per spot för skenor och per meter för ljusprofiler
    h += `<p class="meta">${def.lm ? `${def.lm * (def.mount === 'track' ? lightSpots(it, def) : def.mount === 'linear' ? W(it) / 100 : 1) | 0} lm · ` : ''}${def.beam}° spridning · ${def.cct} K${def.cri ? ` · Ra ${def.cri}` : ''}${def.adj ? ` · riktbar ${def.adj}°` : ''}</p>`
      + (def.spec ? `<p class="hint">Ljuskälla enligt datablad: ${esc(def.spec)}.</p>` : '');
    h += `<label>Ljusstyrka<span class="row"><input type="range" id="p-dim" min="0" max="100" step="5" value="${dim}"><output id="p-dim-o">${dim} %</output></span></label>`;
    if (def.adj) {
      h += `<label>Lutning<span class="row"><input type="range" id="p-tilt" min="0" max="${def.adj}" step="1" value="${Math.min(def.adj, it.tilt ?? 0)}"><output id="p-tilt-o">${Math.min(def.adj, it.tilt ?? 0)}°</output></span></label>`;
      h += `<label>Riktning<span class="row"><input type="range" id="p-aim" min="0" max="355" step="5" value="${it.aim ?? 0}"><output id="p-aim-o">${it.aim ?? 0}°</output></span></label>`;
    }
    if (def.mount === 'pendant') h += `<label>Underkant över golvet (cm)<input type="number" id="p-z0" min="100" max="${R.room.height - H(it)}" step="1" value="${Z0(it)}"></label>`;
    else if (def.snap === 'ceiling') h += `<p class="hint">Sitter i innertaket (${R.room.height} cm). Ljusstyrka och riktning går också att ändra direkt i 3D: håll pekaren över lampan.</p>`;
    if (def.src) h += `<p class="hint"><a href="${esc(def.src)}" target="_blank" rel="noopener">Hos ${esc(def.brand || 'tillverkaren')}</a>${def.sek ? ` · ${def.approx ? 'ca ' : ''}${kr(def.perMeter ? def.perMeter * W(it) / 100 : def.perSpot ? def.sek - def.perSpot * def.spots + def.perSpot * lightSpots(it, def) : def.sek)}` : ''}</p>`;
  } else if (def.sek && def.src) h += `<p class="hint"><a href="${esc(def.src)}" target="_blank" rel="noopener">Hos ${esc(def.brand || 'tillverkaren')}</a> · ${def.approx ? 'ca ' : ''}${kr(def.sek)}</p>`;
  if (def.kind === 'door') h += `<label class="check"><input type="checkbox" id="p-open"${it.open === false ? '' : ' checked'}> Öppen <small class="muted">(eller klicka på dörren)</small></label>`;
  h += `<label>Vridning (°)<input id="p-rot" type="number" step="1" min="0" max="359" value="${Math.round(it.rot || 0)}" title="Vrid i planen genom att dra strax utanför ett hörn. R vrider 90°."></label>`;
  h += `<p class="meta">${Math.round(W(it))} × ${Math.round(D(it))} cm · höjd ${Z0(it)}–${Z0(it) + H(it)} cm</p>`;
  h += `<div class="row"><button id="p-dup" class="z-tool">Duplicera</button><button id="p-del" class="z-btn z-btn-danger z-btn-sm">Ta bort</button></div>`;
  box.innerHTML = h;
  const on = (id, ev, f) => { const el = $(id); if (el) el.addEventListener(ev, f); };
  on('p-wsel', 'change', e => setProp(it.id, {w: +e.target.value}));
  on('p-w', 'change', e => setProp(it.id, {w: Math.max(5, +e.target.value || W(it))}));
  for (const [id, key, unit] of [['p-dim', 'dim', ' %'], ['p-tilt', 'tilt', '°'], ['p-aim', 'aim', '°']]) {
    let before = null; // reglaget ändrar lampan direkt; ett steg att ångra när det släpps
    on(id, 'input', e => { const o = $(id + '-o'); if (o) o.textContent = e.target.value + unit; before ||= snapshot(); it[key] = +e.target.value; renderItems(); window.K3D?.lightChanged?.(it.id); });
    on(id, 'change', e => { it[key] = +e.target.value; if (before) commit(before); before = null; });
  }
  on('p-d', 'change', e => setProp(it.id, {d: +e.target.value}));
  on('p-hinge', 'change', e => setProp(it.id, {hinge: e.target.value || undefined}));
  on('p-acolor', 'change', e => setProp(it.id, {acolor: e.target.value}));
  on('p-dn', 'change', e => setProp(it.id, {d: Math.max(10, +e.target.value || D(it))}));
  on('p-r', 'change', e => { ui.rsep = false; setProp(it.id, {r: Math.max(0, +e.target.value || 0)}); });
  on('p-rsep', 'change', e => { ui.rsep = e.target.checked; if (!ui.rsep) setProp(it.id, {r: Math.round(radiiOf(it)[0])}); else renderProps(); });
  box.querySelectorAll('[data-ri]').forEach(el => el.addEventListener('change', () => { const a = radiiOf(it).map(Math.round); a[+el.dataset.ri] = Math.max(0, +el.value || 0); setProp(it.id, {r: a}); }));
  box.querySelectorAll('[data-shape]').forEach(el => el.addEventListener('click', () => {
    ui.rsep = false;
    setProp(it.id, {r: {sq: 0, soft: 8, half: [0, 0, 999, 999], round: 999}[el.dataset.shape]});
  }));
  on('p-front', 'change', e => setProp(it.id, {front: e.target.value}));
  on('p-open', 'change', e => setProp(it.id, {open: e.target.checked}));
  on('p-h', 'change', e => {
    const hc = +e.target.value, patch = {h: hc + (def.hplus || 0)};
    if (def.kind === 'wall') patch.z0 = Math.max(120, 220 - hc); // överkanten i linje med högskåpen
    setProp(it.id, patch);
  });
  wireFrontControls([it.id]);
  on('p-pot', 'change', e => setProp(it.id, {pot: e.target.value}));
  on('p-z0', 'change', e => setProp(it.id, {z0: Math.max(0, Math.min(250, +e.target.value || 0))}));
  box.querySelectorAll('[data-z0]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.z0 !== 'sill') return setProp(it.id, {z0: +b.dataset.z0});
    // närmaste fönster: ställ krukan i fönstersmygen på dess bröstning
    let best = null;
    for (const w of R.room.windows) {
      const cx = Math.max(w.x, Math.min(w.x + w.w, it.x)), cy = Math.max(w.y, Math.min(w.y + w.h, it.y)), dd = Math.hypot(cx - it.x, cy - it.y);
      if (!best || dd < best.dd) best = {dd, w, c: [cx, cy]};
    }
    if (!best || best.dd > 150) return toast('Inget fönster i närheten. Flytta krukan närmare ett fönster först.');
    const w = best.w, vert = w.w < w.h, sill = V.sills?.[w.id] ?? w.sill;
    const x = vert ? w.x + w.w / 2 : Math.max(w.x + W(it) / 2, Math.min(w.x + w.w - W(it) / 2, it.x));
    const y = vert ? Math.max(w.y + D(it) / 2, Math.min(w.y + w.h - D(it) / 2, it.y)) : w.y + w.h / 2;
    setProp(it.id, {z0: sill, x: Math.round(x), y: Math.round(y)});
  }));
  on('p-rot', 'change', e => setProp(it.id, {rot: ((Math.round(+e.target.value || 0) % 360) + 360) % 360}));
  on('p-dup', 'click', dupSel); on('p-del', 'click', delSel);
}
// ---------- Luckor, färger och material per objekt ----------
const SIDE_MATS = [['', 'Som luckorna'], ['wood:oak', 'Ekfaner'], ['wood:oakwhite', 'Ljus ek'], ['wood:oakdark', 'Mörk ek'], ['wood:walnut', 'Valnöt'], ['wood:ash', 'Ask'], ['#F1F0EC', 'Vit'], ['#232323', 'Svart']];
function frontOptions(cur, inherit) {
  const groups = {};
  for (const f of FRONTS) (groups[f.maker] ||= []).push(f);
  const kf = FRONT[V.style.fp || 'fri'] || FRONT.fri, kname = kf.id === 'fri' ? 'egen stil' : MAKERS[kf.maker].name + ' ' + kf.name;
  return (inherit ? `<option value="">Som köket (${esc(kname)})</option>` : '')
    + Object.entries(groups).map(([m, list]) => `<optgroup label="${esc(MAKERS[m].name)}">${list.map(f => `<option value="${f.id}"${cur === f.id ? ' selected' : ''}>${esc(f.name)}${f.id === 'fri' ? '' : ` · ${f.approx ? 'ca ' : ''}${kr(f.p)}`}</option>`).join('')}</optgroup>`).join('');
}
/** Colour chips: the front's own colours, then the project's own colours ("Egna färger"). */
function colorChips(prod, cur, attr) {
  const chip = (spec, name) => `<button type="button" class="sw${cur && spec.toLowerCase() === cur.toLowerCase() ? ' on' : ''}" ${attr}="${esc(spec)}" title="${esc(name)}" aria-label="${esc(name)}" style="${swatchCss(spec)}"></button>`;
  const own = prod.colors.length ? prod.colors.map(([n, s]) => chip(s, n)) : STYLE_OPTIONS.front.filter(o => o[0] !== 'egen').map(([, n, s]) => chip(s, n));
  const pal = V.style.palette || [];
  return `<div class="sws">${own.join('')}</div>` + (pal.length ? `<div class="sws pal"><small>Egna färger</small>${pal.map(c => chip(c.c, c.n)).join('')}</div>` : '');
}
function frontControls(its) {
  const withFronts = its.filter(o => ['base', 'tall', 'wall', 'island', 'bench'].includes(defOf(o).kind) && !['winefree', 'freefridge'].includes(defOf(o).front));
  const withTop = its.filter(o => ['base', 'island', 'top'].includes(defOf(o).kind));
  if (!withFronts.length && !withTop.length) return '';
  let h = '';
  if (withFronts.length) {
    const it = withFronts[0], r = resolveFront(it, V.style), same = k => withFronts.every(o => (o[k] || '') === (it[k] || ''));
    h += `<h4 class="sub">Luckor${withFronts.length > 1 ? ` <small>(${withFronts.length} st)</small>` : ''}</h4>`;
    h += `<label>Lucka<select id="p-fp">${same('fp') ? '' : '<option value="~" selected>Olika</option>'}${frontOptions(same('fp') ? it.fp || '' : '~', true)}</select></label>`;
    h += `<label>Färg <small class="muted">${esc(r.name)}${it.color ? '' : ' · som köket'}</small></label>${colorChips(r.prod, it.color ? r.spec : null, 'data-col')}`;
    const hex = r.spec.startsWith('#') ? r.spec : '#D9CFA6';
    h += `<div class="row colrow"><input type="color" id="p-hex" value="${esc(hex)}" aria-label="Egen färg" title="Välj en egen färg"><input class="z-input" id="p-colname" placeholder="Namn på färgen" aria-label="Namn på egen färg"><button type="button" class="z-tool" id="p-savecol" title="Spara färgen bland Egna färger så att den går att använda på andra luckor">Spara</button>${it.color ? '<button type="button" class="z-tool" id="p-colreset" title="Använd kökets färg">Som köket</button>' : ''}</div>`;
    if (!['tra', 'rostfritt'].includes(r.prod.material)) h += `<label>Yta<select id="p-fin">${[['', 'Som luckan'], ['matt', 'Matt'], ['halvmatt', 'Halvmatt'], ['blank', 'Blank']].map(([v, n]) => `<option value="${v}"${(it.fin || '') === v ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`;
    if (r.prod.id === 'fri') h += `<label>Luckstil<select id="p-fstyle"><option value="">Som köket</option>${STYLE_OPTIONS.frontstyle.map(([v, n]) => `<option value="${v}"${it.fstyle === v ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
    h += `<label>Handtag<select id="p-hs"><option value="">Som köket</option>${STYLE_OPTIONS.handle.map(([v, n]) => `<option value="${v}"${it.hs === v ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
    if (withFronts.some(o => defOf(o).kind === 'island')) h += `<label>Gavlar och baksida<select id="p-sides">${SIDE_MATS.map(([v, n]) => `<option value="${v}"${(withFronts.find(o => defOf(o).kind === 'island').sides || '') === v ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`;
    if (r.prod.id !== 'fri') h += `<p class="hint">${esc(MAKERS[r.prod.maker].name)} ${esc(r.prod.name)}: ${esc(MATERIALS[r.prod.material] || '')}, ${r.prod.approx ? 'ca ' : ''}${kr(r.prod.p)} för 60 × 80 cm. <a href="${MAKERS[r.prod.maker].url}" target="_blank" rel="noopener">Tillverkarens sida</a></p>`;
  }
  if (withTop.length) h += `<label>Bänkskiva<select id="p-wt"><option value="">Som köket</option>${STYLE_OPTIONS.worktop.map(([v, n]) => `<option value="${v}"${withTop[0].wt === v ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  return h;
}
/** Sets the same properties on several items as one undo step. */
function setMany(ids, patch) {
  const before = snapshot();
  for (const id of ids) { const it = getItem(id); if (!it) continue; for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === '') delete it[k]; else it[k] = v; } }
  commit(before);
}
function wireFrontControls(ids) {
  const box = $('props'), on = (id, ev, f) => { const el = $(id); if (el) el.addEventListener(ev, f); };
  on('p-fp', 'change', e => { if (e.target.value !== '~') setMany(ids, {fp: e.target.value, color: undefined}); });
  box.querySelectorAll('[data-col]').forEach(b => b.addEventListener('click', () => setMany(ids, {color: b.dataset.col})));
  on('p-hex', 'change', e => setMany(ids, {color: e.target.value}));
  on('p-colreset', 'click', () => setMany(ids, {color: undefined}));
  on('p-savecol', 'click', () => {
    const c = $('p-hex').value, n = ($('p-colname').value || '').trim() || c.toUpperCase();
    addOwnColor(n, c); setMany(ids, {color: c}); renderStylePanel(); toast(`${n} finns nu under Egna färger`);
  });
  on('p-fin', 'change', e => setMany(ids, {fin: e.target.value}));
  on('p-fstyle', 'change', e => setMany(ids, {fstyle: e.target.value}));
  on('p-hs', 'change', e => setMany(ids, {hs: e.target.value}));
  on('p-wt', 'change', e => setMany(ids, {wt: e.target.value}));
  on('p-sides', 'change', e => setMany(ids.filter(id => defOf(getItem(id)).kind === 'island'), {sides: e.target.value}));
}
/** Own colours live in the style of every variant, so they can be reused across the whole kitchen. */
function addOwnColor(n, c) {
  const add = st => { st.palette = (st.palette || []).filter(x => x.c.toLowerCase() !== c.toLowerCase()); st.palette.push({n, c}); };
  add(V.style); for (const v of P.variants) if (v.style && v.id !== V.id) add(v.style);
}

// ---------- Kostnad och inköpslista ----------
const buy = {open: false, pos: null};
function renderCost() {
  if (!V) return;
  let L;
  try { L = shoppingList(V, priceHelpers()); } catch (e) { console.warn(e); return; }
  const b = $('cost'); if (!b) return;
  b.innerHTML = `<span class="z-chip-label">Kostnad</span> <b>ca ${kr(L.total)}</b>${L.missing ? `<small title="${L.missing} rader saknar pris"> +${L.missing}</small>` : ''}`;
  b.setAttribute('aria-expanded', String(buy.open));
  if (buy.open) renderBuyList(L);
}
function renderBuyList(L = shoppingList(V, priceHelpers())) {
  const el = $('buylist'); el.hidden = false;
  if (el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && !scrub) return; // skriver i ett fält
  const secs = {};
  for (const l of L.lines) (secs[l.sec] ||= []).push(l);
  let i = 0;
  const rows = Object.entries(secs).map(([sec, ls]) => `<tr class="sec"><th colspan="4">${esc(sec)}<span>${kr(ls.reduce((s, l) => s + (l.sum || 0), 0))}</span></th></tr>` + ls.map(l => `<tr${l.unit == null ? ' class="nop"' : ''}>
      <td class="q">${String(Math.round(l.qty * 100) / 100).replace('.', ',')}${l.unitLabel ? ' ' + l.unitLabel : ''}</td>
      <td class="n">${esc(l.name)}${l.detail ? `<small>${esc(l.detail)}</small>` : ''}</td>
      <td class="u"><input type="number" min="0" step="10" id="bl-${i++}" data-pk="${esc(l.key)}" value="${l.unit ?? ''}" placeholder="pris" aria-label="Styckpris för ${esc(l.name)}" title="${l.mine ? 'Ditt eget pris' : l.approx ? 'Uppskattat pris. Skriv in ditt eget.' : 'Pris från tillverkaren. Skriv in ditt eget.'}"${l.mine ? ' class="mine"' : ''}>${l.mine ? `<button type="button" class="rs" data-reset="${esc(l.key)}" title="Tillbaka till uppskattat pris">↺</button>` : l.approx ? '<i>ca</i>' : ''}</td>
      <td class="s">${kr(l.sum)}</td></tr>`).join('')).join('');
  const used = [...new Set(L.lines.map(l => l.src).filter(Boolean))];
  el.innerHTML = `<header class="bl-h" title="Dra för att flytta"><b>Inköpslista</b><span class="muted">${esc(V.name || '')}</span><span class="z-spacer"></span>
      <button type="button" class="z-tool" id="bl-copy">Kopiera</button><button type="button" class="z-tool" id="bl-csv">CSV</button><button type="button" class="z-tool icon" id="bl-close" aria-label="Stäng">✕</button></header>
    <div class="bl-b"><table><thead><tr><th>Antal</th><th>Vad</th><th>Á-pris</th><th>Summa</th></tr></thead><tbody>${rows}</tbody></table></div>
    <footer class="bl-f"><div class="tot"><span>Totalt</span><b>ca ${kr(L.total)}</b></div>
      ${L.missing ? `<p class="warn">${L.missing} rader saknar pris (vitvaror, apparater och möbler). Skriv in priset så räknas det med.</p>` : ''}
      <p class="hint">Priserna är ungefärliga och hämtades i december 2026. Med "ca" är priset uppskattat från en annan storlek, ett prisexempel eller ett annat land. Kontrollera hos tillverkaren innan du beställer. Håll <kbd>Ctrl</kbd> och dra i ett pris för att ändra det.</p>
      <p class="hint">${used.map(u => { const m = Object.values(MAKERS).find(x => x.url === u); return `<a href="${u}" target="_blank" rel="noopener">${esc(m ? m.name : 'IKEA METOD')}</a>`; }).join(' · ')}</p></footer>`;
  if (buy.pos) Object.assign(el.style, {left: buy.pos[0] + 'px', top: buy.pos[1] + 'px', right: 'auto'});
}
function setBuyPrice(key, v) {
  const before = snapshot();
  V.style.prices = {...(V.style.prices || {})};
  if (v === null) delete V.style.prices[key]; else V.style.prices[key] = v;
  commit(before);
}
function buyText(sep = '\t') {
  const L = shoppingList(V, priceHelpers()), q = s => sep === ';' ? `"${String(s).replace(/"/g, '""')}"` : s;
  return [['Avsnitt', 'Antal', 'Vad', 'Detalj', 'Á-pris (kr)', 'Summa (kr)', 'Uppskattat'].map(q).join(sep),
    ...L.lines.map(l => [l.sec, String(l.qty).replace('.', ','), l.name, l.detail, l.unit ?? '', l.sum ?? '', l.approx && !l.mine ? 'ca' : ''].map(q).join(sep)),
    ['', '', 'Totalt', '', '', L.total, ''].map(q).join(sep)].join('\n');
}
function wireBuyList() {
  const el = $('buylist');
  $('cost').addEventListener('click', () => { buy.open = !buy.open; if (!buy.open) el.hidden = true; renderCost(); });
  el.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.id === 'bl-close') { buy.open = false; el.hidden = true; renderCost(); }
    else if (t.id === 'bl-copy') navigator.clipboard?.writeText(buyText()).then(() => toast('Inköpslistan är kopierad. Klistra in i ett kalkylark.'), () => toast('Det gick inte att kopiera'));
    else if (t.id === 'bl-csv') {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + buyText(';')], {type: 'text/csv'}));
      a.download = `Inköpslista ${(P.name || 'kök').replace(/[^\p{L}\p{N} _-]/gu, '')}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } else if (t.dataset.reset) setBuyPrice(t.dataset.reset, null);
  });
  el.addEventListener('change', e => {
    const inp = e.target.closest('input[data-pk]'); if (!inp) return;
    if (!scrub) inp.blur();
    setBuyPrice(inp.dataset.pk, inp.value === '' ? null : Math.max(0, +inp.value));
  });
  // flytta panelen genom att dra i rubriken
  let drag = null;
  el.addEventListener('pointerdown', e => {
    if (!e.target.closest('.bl-h') || e.target.closest('button')) return;
    const r = el.getBoundingClientRect(); drag = [e.clientX - r.left, e.clientY - r.top]; el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', e => {
    if (!drag) return;
    const x = Math.max(0, Math.min(innerWidth - 120, e.clientX - drag[0])), y = Math.max(0, Math.min(innerHeight - 60, e.clientY - drag[1]));
    buy.pos = [x, y]; Object.assign(el.style, {left: x + 'px', top: y + 'px', right: 'auto'});
  });
  el.addEventListener('pointerup', () => { drag = null; });
}

// The checks panel folds away (only the counts show) and, open, lists the first few by severity until "Visa alla".
const chkUI = (() => { try { return JSON.parse(localStorage.getItem('chopper.checks') || '{}'); } catch (e) { return {}; } })();
const saveChkUI = () => { try { localStorage.setItem('chopper.checks', JSON.stringify(chkUI)); } catch (e) {} };
const CHK_FEW = 4;
const SEV_ORDER = {err: 0, warn: 1, info: 2, ok: 3};
const SEV_ICON = {err: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor"/><path d="M5.5 5.5l5 5M10.5 5.5l-5 5" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></svg>',
  warn: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 1.5l7 12.5H1z" fill="currentColor" stroke="currentColor" stroke-width="1" stroke-linejoin="round"/><path d="M8 6v3.6" stroke="#3a2a00" stroke-width="1.7" stroke-linecap="round"/><circle cx="8" cy="11.9" r="1" fill="#3a2a00"/></svg>',
  ok: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor"/><path d="M4.8 8.2l2.2 2.2 4.2-4.6" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  info: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor"/><path d="M8 7.2v4" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><circle cx="8" cy="4.8" r="1" fill="#fff"/></svg>'};
function renderChecks() {
  const L = checks.list, n = {err: 0, warn: 0};
  L.forEach(c => n[c.sev] !== undefined && n[c.sev]++);
  const open = !chkUI.closed, all = !!chkUI.all;
  $('chk-sum').innerHTML = n.err || n.warn
    ? `${n.err ? `<span class="pill err" title="Fel">${SEV_ICON.err}${n.err} fel</span>` : ''}${n.warn ? `<span class="pill warn" title="Varningar">${SEV_ICON.warn}${n.warn} ${n.warn === 1 ? 'varning' : 'varningar'}</span>` : ''}`
    : `<span class="pill ok">${SEV_ICON.ok}Inga fel</span>`;
  $('chk-toggle').setAttribute('aria-expanded', open);
  $('chk-body').hidden = !open;
  const order = L.map((c, i) => [c, i]).sort((a, b) => (SEV_ORDER[a[0].sev] ?? 2) - (SEV_ORDER[b[0].sev] ?? 2) || a[1] - b[1]);
  const shown = all ? order : order.slice(0, CHK_FEW);
  $('chk-list').innerHTML = shown.map(([c, i]) => `<li class="${c.sev}${focusCheck && focusCheck.title === c.title && focusCheck.text === c.text ? ' on' : ''}" data-i="${i}"><i class="sev">${SEV_ICON[c.sev] || SEV_ICON.info}</i><b>${esc(c.title)}</b><span>${esc(c.text)}</span></li>`).join('') || `<li class="ok"><i class="sev">${SEV_ICON.ok}</i><b>Allt ser bra ut</b></li>`;
  const more = $('chk-more');
  more.hidden = order.length <= CHK_FEW;
  more.textContent = all ? 'Visa färre' : `Visa alla ${order.length} (${order.length - CHK_FEW} till)`;
  $('stats').innerHTML = stats(V).map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
}
function renderStylePanel() {
  const prod = FRONT[V.style.fp || 'fri'] || FRONT.fri, r = resolveFront(null, V.style);
  const names = prod.id === 'fri' ? {front:'Luckornas färg', frontstyle:'Luckstil', finish:'Yta på luckor', handle:'Handtag', worktop:'Bänkskiva', floor:'Golv', splash:'Stänkskydd', wall:'Väggar'}
    : {finish:'Yta på luckor', handle:'Handtag', worktop:'Bänkskiva', floor:'Golv', splash:'Stänkskydd', wall:'Väggar'};
  const pal = V.style.palette || [];
  const head = `<label>Luckor<select data-s="fp">${frontOptions(prod.id, false)}</select></label>`
    + (prod.id === 'fri' ? '' : `<label>Färg <small class="muted">${esc(r.name)}</small></label>${colorChips(prod, r.spec, 'data-scol')}`)
    + `<div class="palette"><small>Egna färger</small><div class="sws">${pal.map((c, i) => `<span class="swp"><button type="button" class="sw" data-scol="${esc(c.c)}" style="${swatchCss(c.c)}" title="${esc(c.n)}: använd på hela köket" aria-label="${esc(c.n)}"></button><button type="button" class="x" data-paldel="${i}" title="Ta bort ${esc(c.n)}" aria-label="Ta bort ${esc(c.n)}">×</button></span>`).join('') || '<span class="muted">Inga än</span>'}</div>
      <div class="row colrow"><input type="color" id="pal-hex" value="#9DAA94" aria-label="Ny egen färg"><input class="z-input" id="pal-name" placeholder="Namn, t.ex. NCS S 3010-G30Y" aria-label="Namn på färgen"><button type="button" class="z-tool" id="pal-add">Lägg till</button></div></div>`;
  $('style').innerHTML = head + Object.entries(names).map(([k, n]) => `<label>${n}<select data-s="${k}">${STYLE_OPTIONS[k].map(([v, t]) => `<option value="${v}"${(V.style[k] ?? DEFAULT_STYLE[k]) === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`
      + (k === 'floor' ? `<label>Golvets riktning, °<span class="row rotrow"><input class="z-input" type="number" data-s="floorRot" min="-359" max="359" step="1" value="${floorRot()}" aria-label="Golvets riktning i grader"><button type="button" class="z-tool" data-rot90 title="Vrid golvet 90°" aria-label="Vrid golvet 90°">+90°</button></span></label>` : '')
      + (k === 'front' && V.style.front === 'egen' ? `<label>Egen färg<span class="row"><input type="color" data-s="frontColor" value="${esc(V.style.frontColor || DEFAULT_STYLE.frontColor)}" aria-label="Luckornas färg"><input class="z-input hex" data-s="frontColor" value="${esc(V.style.frontColor || DEFAULT_STYLE.frontColor)}" maxlength="7" aria-label="Färgkod"></span></label>` : '')).join('')
    + (R.room.editable ? '' : R.room.windows.filter(w => !w.other).map(w => `<label>Bröstning ${esc(w.name.replace('Fönster ', '').replace(' (kök)', ''))} (cm)<input class="z-input" type="number" data-sill="${w.id}" min="0" max="150" value="${V.sills[w.id] ?? w.sill}"></label>`).join(''));
}

// ---------- Kök och varianter ----------
const fmtDate = t => t ? new Date(t).toLocaleDateString('sv-SE', {day: 'numeric', month: 'short', year: 'numeric'}) : '';
function renderTop() {
  if (!P || !V) return;
  $('proj-name').textContent = P.name || 'Namnlöst kök';
  const po = $('proj-org'); po.hidden = !P.org; if (P.org) { po.textContent = orgName(P.org); po.title = `Köket tillhör ${orgName(P.org)}`; }
  $('save').textContent = P.readOnly ? 'Spara kopia' : 'Spara';
  $('save').title = P.readOnly ? `Du har Basic i ${orgName(P.org)}: spara en egen kopia` : 'Spara (Ctrl+S)';
  $('var-sel').innerHTML = P.variants.map(v => `<option value="${esc(v.id)}">${esc(v.id === V.id ? V.name : v.name)}</option>`).join('');
  $('var-sel').value = V.id;
  $('save-state').textContent = P.readOnly ? 'Bara visning' : P.dirty ? (P.id ? 'Osparade ändringar' : 'Inte sparat') : (P.id ? 'Sparat' : '');
  $('save-state').className = 'save-state' + (P.dirty ? ' dirty' : '');
  $('undo').disabled = !undoStack.length; $('redo').disabled = !redoStack.length;
  $('var-note').textContent = V.note || '';
}
function switchVariant(id) {
  stash();
  const v = P.variants.find(x => x.id === id); if (!v) return;
  loadVariant(v); saveDraft();
}
function variantDialog(isNew) {
  openModal(isNew ? 'Ny variant' : 'Variant', `<label>Namn<input class="z-input" id="m-name" value="${esc(isNew ? `Variant ${P.variants.length + 1}` : V.name)}" required></label>`
    + (isNew ? `<label>Börja med<select id="m-from"><option value="copy">En kopia av ${esc(V.name)}</option><option value="empty">Bara rummet</option></select></label>` : `<label>Ritad av<input class="z-input" id="m-author" value="${esc(V.author || '')}" placeholder="Namn"></label><label>Kommentar<textarea id="m-note" rows="3">${esc(V.note || '')}</textarea></label>`),
    isNew ? [['Avbryt', null], ['Skapa', m => {
      stash();
      const name = m.querySelector('#m-name').value.trim() || 'Ny variant';
      const from = m.querySelector('#m-from').value;
      const v = {...(from === 'copy' ? clone(P.variants.find(x => x.id === V.id)) : emptyVariant()), id: 'v' + Date.now().toString(36), name, author: '', note: ''};
      if (from === 'empty') v.style = clone(V.style);
      P.variants.push(v); loadVariant(v); markDirty();
    }]]
    : [...(P.variants.length > 1 ? [['Ta bort varianten', () => openModal('Ta bort varianten?', `<p>${esc(V.name)} tas bort ur köket.</p>`, [['Avbryt', null], ['Ta bort', () => { P.variants = P.variants.filter(x => x.id !== V.id); loadVariant(P.variants[0]); markDirty(); }]])]] : []), ['Avbryt', null], ['Spara', m => {
      const before = snapshot();
      V.name = m.querySelector('#m-name').value.trim() || V.name;
      V.author = m.querySelector('#m-author').value.trim(); V.note = m.querySelector('#m-note').value.trim();
      stash(); commit(before); markDirty();
    }]]);
}
function docOf() { stash(); return {v: 1, room: P.room, variants: P.variants}; }
async function save() {
  if (!P) return;
  if (P.readOnly) {
    return openModal('Spara en egen kopia?', `<p>Du har Basic i ${esc(orgName(P.org))} och kan titta på företagets kök men inte ändra dem. En kopia hamnar bland dina egna kök, där du kan ändra fritt.</p>`, [['Avbryt', null], ['Spara kopia', () => {
      Object.assign(P, {id: null, org: null, readOnly: false, share: null, name: `${P.name} (kopia)`}); P.dirty = true; save();
    }]]);
  }
  const btn = $('save'); btn.disabled = true;
  try {
    const r = await store.saveProject({id: P.id, name: P.name, doc: docOf(), org: P.org || null});
    P.id = r.id; P.where = 'cloud'; P.dirty = false; P.updated = P.remoteSeen = r.updated; renderTop(); saveDraft();
    toast(P.org ? `Sparat i ${orgName(P.org)}` : 'Sparat bland dina kök');
  } catch (e) {
    toast('Kunde inte spara: ' + e.message);
  } finally { btn.disabled = false; }
}
function renameProject() {
  openModal('Köket', `<label>Namn på köket<input class="z-input" id="m-name" value="${esc(P.name || '')}" required></label>`, [['Avbryt', null], ['Spara', m => { P.name = m.querySelector('#m-name').value.trim() || P.name; markDirty(); }]]);
}
function confirmLeave(then) {
  if (!P?.dirty) return then();
  openModal('Osparade ändringar', '<p>Köket du har öppet har ändringar som inte är sparade.</p>', [['Avbryt', null], ['Släng ändringarna', then], ['Spara först', async () => { await save(); then(); }]]);
}
const spacePicker = () => ORGS.length ? `<label class="ch-space">Visa<select id="m-space"><option value="">Mina kök</option>${ORGS.filter(o => !o.archived || o.role === 'owner').map(o => `<option value="${esc(o.id)}"${SPACE === o.id ? ' selected' : ''}>${esc(o.name)} · ${({owner: 'ägare', pro: 'Pro', basic: 'Basic'})[o.role]}</option>`).join('')}</select></label>` : '';
async function projectsDialog() {
  openModal(spaceName(SPACE), '<p class="hint">Hämtar…</p>', [['Stäng', null]]);
  let list;
  try { list = await store.listProjects(SPACE); } catch (e) { list = null; var err = e.message; }
  const m = $('modal'); if (!m.open) return;
  const edit = canEditIn(SPACE);
  const row = p => `<li><button class="linkish" data-open="${esc(p.id)}"><b>${esc(p.name)}</b><small>${fmtDate(p.updated)}${p.shared ? ' · delat med länk' : ''}${P.id === p.id ? ' · öppet nu' : ''}</small></button>${edit ? `<button class="z-tool" data-del="${esc(p.id)}" aria-label="Ta bort ${esc(p.name)}">Ta bort</button>` : ''}</li>`;
  m.querySelector('.mbody').innerHTML = spacePicker() + (SPACE && !edit ? `<p class="hint">Du har Basic i ${esc(orgName(SPACE))}: du kan öppna och titta på köken, och spara en egen kopia.</p>` : '') + (list === null ? `<p class="info">Köken kunde inte hämtas (${esc(err)}).</p>`
    : list.length ? `<ul class="plist">${list.map(row).join('')}</ul>` : `<p class="hint">${SPACE ? `${esc(orgName(SPACE))} har inga kök än.${edit ? ' Skapa ett nytt eller flytta hit ett av dina.' : ''}` : 'Inga sparade kök än. Det du sparar hamnar här.'}</p>`);
  m.querySelector('#m-space')?.addEventListener('change', e => { setSpace(e.target.value || null); projectsDialog(); });
  const btns = m.querySelector('.row.end');
  btns.insertAdjacentHTML('afterbegin', `<button type="button" class="z-btn z-btn-secondary" id="m-import">Läs in fil…</button>${edit ? '<button type="button" class="z-btn z-btn-secondary" id="m-new">Nytt kök</button>' : ''}`);
  if (m.querySelector('#m-new')) m.querySelector('#m-new').onclick = () => { m.close(); confirmLeave(newDialog); };
  m.querySelector('#m-import').onclick = () => { m.close(); importDialog(); };
  m.querySelector('.mbody').addEventListener('click', async e => {
    const o = e.target.closest('[data-open]'), d = e.target.closest('[data-del]');
    if (o) { m.close(); confirmLeave(() => openSaved(o.dataset.open)); }
    if (d) { m.close(); openModal('Ta bort köket?', '<p>Köket och alla dess varianter tas bort. Det går att hämta tillbaka under <b>Borttagna kök</b> i kökmenyn.</p>', [['Avbryt', null], ['Ta bort', async () => { try { await store.deleteProject(d.dataset.del); if (P.id === d.dataset.del) { P.id = null; P.dirty = true; renderTop(); } toast('Borttaget'); } catch (err) { toast('Kunde inte ta bort: ' + err.message); } projectsDialog(); }]]); }
  });
}
// ---------- Säkerhetskopior ----------
// Servern sparar automatiskt hur köket såg ut före varje sparning som ändrar det, före en återställning
// och när det tas bort. Här går de att öppna som kopia, återställa, eller hämta tillbaka.
const fmtTime = t => new Date(t).toLocaleString('sv-SE', {day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'});
async function versionsDialog() {
  if (!P.id) return toast('Spara köket först. Sedan sparas tidigare versioner automatiskt.');
  const id = P.id;
  openModal('Tidigare versioner', '<p class="hint">Hämtar…</p>', [['Stäng', null]]);
  let list;
  try { list = await store.listVersions(id); } catch (e) { list = null; var err = e.message; }
  const m = $('modal'); if (!m.open) return;
  const why = {save: 'före en sparning', restore: 'före en återställning', delete: 'när köket togs bort'};
  const row = v => `<li><div class="grow"><b>${esc(fmtTime(v.saved))}</b><small>${esc(v.name)} · ${why[v.reason] || ''} · ${Math.max(1, Math.round(v.size / 1024))} kB</small></div><button type="button" class="z-tool" data-copy="${esc(v.id)}">Öppna som kopia</button><button type="button" class="z-tool" data-restore="${esc(v.id)}">Återställ</button></li>`;
  m.querySelector('.mbody').innerHTML = `<p class="hint">Varje gång du sparar en ändring sparas hur köket såg ut innan, automatiskt. De ${60} senaste versionerna finns kvar.</p>` + (list === null ? `<p class="info">Versionerna kunde inte hämtas (${esc(err)}).</p>`
    : list.length ? `<ul class="plist">${list.map(row).join('')}</ul>` : '<p class="hint">Inga tidigare versioner än. De kommer när du sparar ändringar i köket.</p>');
  m.querySelector('.mbody').addEventListener('click', async e => {
    const c = e.target.closest('[data-copy]'), r = e.target.closest('[data-restore]');
    if (c) {
      m.close();
      confirmLeave(async () => {
        try {
          const v = await store.loadVersion(id, c.dataset.copy);
          openProject({id: null, where: null, name: `${v.name} (version ${fmtTime(v.saved)})`, ...fromDoc(v.doc)}); P.dirty = true; renderTop(); setMode('2d'); saveDraft();
          toast('Versionen är öppnad som ett nytt kök. Spara den om du vill behålla den.');
        } catch (err) { toast('Kunde inte öppna versionen: ' + err.message); }
      });
    }
    if (r) {
      m.close();
      openModal('Återställ versionen?', `<p>Köket går tillbaka till hur det såg ut då. Det du har sparat nu blir en egen version i listan, så det går att ångra.${P.dirty && P.id === id ? ' Ändringar du inte har sparat försvinner.' : ''}</p>`, [['Avbryt', null], ['Återställ', async () => {
        try { await store.restoreVersion(id, r.dataset.restore); await openSaved(id); toast('Köket är återställt'); } catch (err) { toast('Kunde inte återställa: ' + err.message); }
      }]]);
    }
  });
}
async function trashDialog() {
  openModal(SPACE ? `Borttagna kök · ${orgName(SPACE)}` : 'Borttagna kök', '<p class="hint">Hämtar…</p>', [['Stäng', null]]);
  let list;
  try { list = await store.listTrash(SPACE); } catch (e) { list = null; var err = e.message; }
  const m = $('modal'); if (!m.open) return;
  const edit = canEditIn(SPACE);
  m.querySelector('.mbody').innerHTML = spacePicker() + `<p class="hint">${SPACE ? `Kök som tagits bort i ${esc(orgName(SPACE))}` : 'Kök du har tagit bort'} finns kvar här och går att hämta tillbaka.</p>` + (list === null ? `<p class="info">Listan kunde inte hämtas (${esc(err)}).</p>`
    : list.length ? `<ul class="plist">${list.map(v => `<li><div class="grow"><b>${esc(v.name)}</b><small>Borttaget ${esc(fmtTime(v.saved))}</small></div>${edit ? `<button type="button" class="z-tool" data-back="${esc(v.id)}">Hämta tillbaka</button>` : ''}</li>`).join('')}</ul>` : '<p class="hint">Inga borttagna kök.</p>');
  m.querySelector('#m-space')?.addEventListener('change', e => { setSpace(e.target.value || null); trashDialog(); });
  m.querySelector('.mbody').addEventListener('click', async e => {
    const b = e.target.closest('[data-back]'); if (!b) return;
    try { const r = await store.restoreTrash(b.dataset.back); m.close(); toast('Köket är tillbaka'); confirmLeave(() => openSaved(r.id)); }
    catch (err) { toast('Kunde inte hämta tillbaka: ' + err.message); }
  });
}
async function openSaved(id, {variant = null, keepMode = false, quiet = false} = {}) {
  try {
    const p = await store.loadProject(id);
    const keep = keepMode ? {...view} : null;
    openProject({id: p.id, where: 'cloud', name: p.name, ...fromDoc(p.doc), share: p.share, org: p.org || null, readOnly: p.canEdit === false, updated: p.updated, remoteSeen: p.updated}, variant);
    if (keepMode) { if (keep) setView(keep); refresh(true); window.K3D?.sceneDirty?.(); } else setMode('2d');
    saveDraft();
    if (p.org) setSpace(p.org);
    if (p.canEdit === false && !quiet) toast(`Du tittar på ${orgName(p.org)}s kök (Basic). Spara en kopia om du vill ändra.`);
    return true;
  } catch (err) { toast('Kunde inte öppna: ' + err.message); return false; }
}
// Köket kan ändras någon annanstans: av Claude via MCP, i ett annat fönster eller av någon i företaget.
// När fönstret får fokus (och var åttonde sekund när det syns) hämtas köket på nytt om det är nyare på
// servern och inget är ändrat här.
let watching = false;
async function checkRemote() {
  if (watching || !P?.id || P.where !== 'cloud' || document.hidden || document.getElementById('print-root') || $('modal').open || drag || scrub) return;
  watching = true;
  try {
    const list = await store.listProjects(P.org || null);
    const here = list.find(x => x.id === P.id);
    // a draft from before the time was kept: fetch once to know what is on the server
    const seen = P.remoteSeen || P.updated || 0;
    if (here && here.updated > seen) {
      if (!P.dirty) {
        const ok = await openSaved(P.id, {variant: V?.id, keepMode: true, quiet: true});
        if (ok && seen) toast('Köket uppdaterades med ändringar som gjorts någon annanstans');
      } else {
        // osparade ändringar här: ta in det som bara kan ändras utifrån (resten av våningen runt köket),
        // så att en sparning härifrån inte skriver över det, och säg till om något annat också ändrats
        const p = await store.loadProject(P.id);
        P.remoteSeen = p.updated;
        const theirs = JSON.stringify(p.doc.room?.context ?? null), mine = JSON.stringify(P.room?.context ?? null);
        if (theirs !== mine && P.room && !P.room.raw && p.doc.room && !p.doc.room.raw) {
          if (p.doc.room.context) P.room = {...P.room, context: p.doc.room.context}; else { const {context, ...rest} = P.room; P.room = rest; }
          useRoom(); renderRoom(); refresh(true); window.K3D?.sceneDirty?.(); saveDraft();
          toast('Resten av våningen runt köket uppdaterades. Dina osparade ändringar finns kvar.');
        } else if (seen) toast('Köket har ändrats någon annanstans. Sparar du skrivs de ändringarna över.');
      }
    }
  } catch (e) { /* nästa gång */ }
  watching = false;
}
// ---------- Utskrift ----------
// En variant som den ser ut i köket (med id:n och full stil), också för varianter som inte är öppna.
const viewOf = v => v.id === V.id ? V : {...v, items: withIds(v.items || []), style: {...DEFAULT_STYLE, ...(v.style || {})}, measures: v.measures || []};
async function load3D() {
  if (!window.K3D) { const mod = await import('./view3d.js'); await mod.import3D(); if (mode !== '3d') window.K3D?.hide(); }
  return window.K3D;
}
async function printDialog() {
  if (!P || !V) return;
  stash();
  let cams = [];
  try { $('save-state').textContent = 'Förbereder utskrift…'; const k3 = await load3D(); cams = k3 ? k3.views() : []; } catch (e) { console.warn('3D för utskrift', e); }
  renderTop();
  const startId = V.id;
  openPrint({
    P, V, R, defOf, W, D, H, Z0, kindOf, toWorld, esc, kr, openModal, toast, stats,
    north: northDeg(),
    logo: chopperLogo(18),
    orgOf,
    cameraNames: () => cams,
    kitchenArea: () => areaOf(R.room.kitchen),
    frontSizes: (it, def) => frontSizes(it, def, W, D, H),
    shoppingList: v => shoppingList(viewOf(v), priceHelpers()),
    roomSVG: () => $('g-room').innerHTML,
    measuresSVG: v => v.id === V.id ? $('g-meas').innerHTML.replace(/<title>.*?<\/title>/g, '') : '',
    itemsSVG: v => {
      const keep = ui.showUpper; ui.showUpper = true;
      const parts = {fl: '', in: '', up: ''};
      for (const it of [...viewOf(v).items].sort((a, b) => Z0(a) - Z0(b))) { const r = itemSVG(it); parts[r.layer] += r.html; }
      ui.showUpper = keep;
      return (parts.fl + parts.in + parts.up).replace(/ class="item sel"/g, ' class="item"').replace(/<rect class="hit"[^>]*\/>|<rect class="hit"[^>]*>.*?<\/rect>|<title>.*?<\/title>/g, '');
    },
    ensure3D: async v => {
      if (v.id !== V.id) { stash(); loadVariant(P.variants.find(x => x.id === v.id)); }
      const k3 = await load3D(); k3?.sceneDirty(); return k3;
    },
    restore3D: async () => {
      if (V.id !== startId) { stash(); loadVariant(P.variants.find(x => x.id === startId)); }
      if (mode !== '3d') window.K3D?.hide(); else window.K3D?.show();
      renderTop();
    },
    get variants() { return P.variants; },
  });
}

// Flytta ett sparat kök mellan dina egna och ett företags (där du är ägare eller Pro).
function moveDialog() {
  if (!P.id) return toast('Spara köket först');
  const opts = [{id: '', name: 'Mina kök'}, ...ORGS.filter(o => ['owner', 'pro'].includes(o.role) && !o.archived)].filter(o => (o.id || null) !== (P.org || null));
  if (!opts.length) return toast('Det finns inget annat ställe att flytta köket till');
  openModal('Flytta köket', `<p class="hint">${esc(P.name)} ligger nu i <b>${esc(spaceName(P.org))}</b>. Flyttar du det till ett företag ser alla där köket; ägaren och Pro kan ändra det. Tidigare versioner följer med.</p><label>Flytta till<select id="m-to">${opts.map(o => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select></label>`,
    [['Avbryt', null], ['Flytta', async m => {
      const to = m.querySelector('#m-to').value || null;
      try {
        if (P.dirty) await save();
        await store.moveProject(P.id, to); P.org = to; setSpace(to); renderTop(); saveDraft();
        toast(`${P.name} ligger nu i ${spaceName(to)}`);
      } catch (e) { toast('Kunde inte flytta: ' + e.message); }
    }]]);
}
function openOrgs(current = null) {
  orgsDialog({openModal, toast, esc, services: SERV, current, onChange: orgs => {
    ORGS = orgs; SERV.orgs = orgs; store.refreshAccess();
    if (SPACE && !orgOf(SPACE)) setSpace(null);
    if (P?.org && !orgOf(P.org)) { P.readOnly = false; }
    renderTop();
  }});
}

// Kökmenyn i sidhuvudet: senaste köken och det man gör med ett kök.
async function renderProjMenu() {
  const menu = $('proj-menu');
  const spaces = ORGS.length ? `<div class="z-menu-label">Var</div><a href="#" data-space=""${!SPACE ? ' aria-current="true"' : ''}>Mina kök</a>${ORGS.filter(o => !o.archived).map(o => `<a href="#" data-space="${esc(o.id)}"${SPACE === o.id ? ' aria-current="true"' : ''}><span class="ch-org-dot" style="${o.color ? `background:${esc(o.color)}` : ''}"></span>${esc(o.name)}<small class="muted">${({owner: 'ägare', pro: 'Pro', basic: 'Basic'})[o.role]}</small></a>`).join('')}<div class="z-menu-sep"></div>` : '';
  const movable = P.id && !P.readOnly && (P.org || ORGS.some(o => ['owner', 'pro'].includes(o.role) && !o.archived));
  const head = `${spaces}<div class="z-menu-label">${esc(spaceName(SPACE))}</div><div id="pm-list"><a class="muted">Hämtar…</a></div><div class="z-menu-sep"></div>
    <a href="#" data-act="all">Alla kök…</a>${canEditIn(SPACE) ? '<a href="#" data-act="new">+ Nytt kök</a>' : ''}<div class="z-menu-sep"></div>
    <a href="#" data-act="share" class="only-narrow">Dela…</a>${P.readOnly ? '' : '<a href="#" data-act="rename">Byt namn på köket…</a>'}${movable ? '<a href="#" data-act="move">Flytta köket…</a>' : ''}${P.id ? '<a href="#" data-act="versions">Tidigare versioner…</a>' : ''}<a href="#" data-act="trash">Borttagna kök…</a><a href="#" data-act="print">Skriv ut…</a><div class="z-menu-sep"></div><a href="#" data-act="import">Läs in fil…</a><a href="#" data-act="export">Exportera till fil</a><div class="z-menu-sep"></div><a href="#" data-act="orgs">Företag…</a><a href="#" data-act="claude">Koppla till Claude…</a>`;
  menu.innerHTML = head;
  try {
    const list = (await store.listProjects(SPACE)).slice(0, 8);
    $('pm-list').innerHTML = list.length ? list.map(p => `<a href="#" data-open="${esc(p.id)}"${P.id === p.id ? ' aria-current="true"' : ''}>${esc(p.name)}<small class="muted">${fmtDate(p.updated)}</small></a>`).join('') : `<a class="muted">${SPACE ? 'Inga kök här än' : 'Inga sparade kök än'}</a>`;
  } catch (e) { $('pm-list').innerHTML = `<a class="muted">Kunde inte hämta köken</a>`; }
}
function fromDoc(doc) {
  const room = doc.room || TEMPLATES[0].make();
  const variants = (doc.variants || []).map(v => ({...v, id: v.id || 'v' + Math.random().toString(36).slice(2, 8), items: (v.items || []).filter(i => CAT[i.key])}));
  return {room, variants};
}
function newDialog() {
  const places = ORGS.filter(o => ['owner', 'pro'].includes(o.role) && !o.archived);
  const where = places.length ? `<label>Spara i<select id="m-where"><option value="">Mina kök</option>${places.map(o => `<option value="${esc(o.id)}"${SPACE === o.id ? ' selected' : ''}>${esc(o.name)}</option>`).join('')}</select></label>` : '';
  openModal('Nytt kök', `<p class="hint">Välj en form att börja från. Mått, fönster och dörrar ändrar du sedan i läget <b>Rum</b>.</p><label>Namn på köket<input class="z-input" id="m-name" value="Mitt kök"></label>${where}<div class="tpl" id="m-tpl">${TEMPLATES.map((t, i) => `<button type="button" class="card tplc${i === 0 ? ' on' : ''}" data-tpl="${t.key}">${tplThumb(t)}<span>${esc(t.name)}</span><small>${esc(t.note)}</small></button>`).join('')}</div>`,
    [['Avbryt', null], ['Skapa', m => {
      const key = m.querySelector('.tplc.on')?.dataset.tpl || 'rect';
      const p = newProject(key); p.name = m.querySelector('#m-name').value.trim() || 'Mitt kök'; p.room.name = p.name;
      const org = m.querySelector('#m-where')?.value || null;
      openProject({...p, where: null, org, readOnly: false}); P.dirty = true; renderTop(); setMode('room'); saveDraft();
    }]]);
  $('m-tpl').addEventListener('click', e => { const b = e.target.closest('.tplc'); if (!b) return; $('m-tpl').querySelectorAll('.tplc').forEach(x => x.classList.toggle('on', x === b)); });
}
function exportFile() {
  const json = JSON.stringify({chopper: 1, name: P.name, ...docOf()}, null, 1);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([json], {type: 'application/json'}));
  a.download = `${(P.name || 'kok').replace(/[^\wåäöÅÄÖ -]/g, '').trim() || 'kok'}.chopper.json`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function importDialog() {
  openModal('Läs in fil', `<p class="hint">Välj en .chopper.json-fil (ett helt kök), eller en exporterad variant från Köksplaneraren.</p><input type="file" id="m-file" accept=".json,application/json"><textarea id="m-json" rows="6" placeholder="…eller klistra in texten här"></textarea>`,
    [['Avbryt', null], ['Läs in', m => {
      let o; try { o = JSON.parse(m.querySelector('#m-json').value); } catch (e) { return toast('Kunde inte läsa filen'); }
      if (o && o.chopper && o.room) {
        confirmLeave(() => { openProject({id: null, where: null, name: o.name || 'Inläst kök', ...fromDoc(o)}); P.dirty = true; renderTop(); setMode('2d'); saveDraft(); toast('Köket är inläst. Spara det för att behålla det.'); });
      } else if (o && Array.isArray(o.items)) {
        stash();
        const v = {id: 'v' + Date.now().toString(36), name: o.name || 'Inläst variant', author: o.author || '', note: o.note || '', style: o.style, sills: o.sills || {}, items: o.items.filter(i => CAT[i.key])};
        P.variants.push(v); loadVariant(v); markDirty(); toast('Varianten är inläst i det här köket');
      } else toast('Filen är inte ett kök');
    }]]);
  $('m-file').addEventListener('change', async e => { const f = e.target.files[0]; if (f) $('m-json').value = await f.text(); });
}
async function shareDialog() {
  if (!P.id || P.dirty) { await save(); if (!P.id || P.dirty) return; }
  try {
    const token = await store.shareProject(P.id), url = store.shareUrl(token);
    P.share = token;
    openModal('Dela köket', `<p class="hint">Den som har tillgång till Chopper och får länken kan se köket som det är sparat och spara en egen kopia. Ditt kök ändras inte. Bjud in personer under <b>Personer</b> (administratörer).</p><input class="z-input" id="m-url" readonly value="${esc(url)}">`,
      [['Sluta dela', async () => { try { await store.unshareProject(P.id); P.share = null; toast('Länken fungerar inte längre'); } catch (e) { toast('Kunde inte: ' + e.message); } }], ['Stäng', null], ['Kopiera länken', async () => { try { await navigator.clipboard.writeText(url); toast('Länken är kopierad'); } catch (e) { toast('Markera länken och kopiera'); } }]]);
    setTimeout(() => $('m-url')?.select(), 50);
  } catch (e) { toast('Kunde inte dela: ' + e.message); }
}

// ---------- Dialog och meddelanden ----------
export function openModal(title, html, buttons) {
  const m = $('modal');
  if (m.open) m.close();
  m.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2><div class="mbody">${html}</div><div class="row end">${buttons.map(([t, f], i) => `<button class="z-btn ${i === buttons.length - 1 ? 'z-btn-primary' : 'z-btn-secondary'}" value="${i}"${f ? '' : ' formnovalidate'}>${esc(t)}</button>`).join('')}</div></form>`;
  m.querySelector('form').addEventListener('submit', e => { e.preventDefault(); const i = +(e.submitter?.value ?? buttons.length - 1); m.close(); const f = buttons[i]?.[1]; if (f) f(m); });
  m.showModal();
}
let toastT;
export function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2600); }

// ---------- Vyer ----------
// Från VR-menyn: fortsätt i VR utan tryck om webbläsaren tillåter det, annars en stor knapp.
async function vrArrive() {
  if (await window.K3D?.autoVR?.()) return;
  const o = document.createElement('div'); o.className = 'vr-arrive';
  o.innerHTML = `<div class="z-card"><h2 class="z-h2">${esc(P?.name || 'Köket')}</h2><p class="muted">${esc(V?.name || '')}</p><button class="z-btn z-btn-primary" type="button">Gå in i VR</button><button class="z-btn z-btn-secondary" type="button" data-x>Visa på skärmen</button></div>`;
  $('view3d').appendChild(o);
  o.querySelector('.z-btn-primary').addEventListener('click', async () => { try { await window.K3D.enterVR(); o.remove(); } catch (e) { toast('VR kunde inte starta: ' + e.message); } });
  o.querySelector('[data-x]').addEventListener('click', () => o.remove());
  window.addEventListener('xrgranted', () => { window.K3D?.autoVR?.().then(ok => ok && o.remove()); }, {once: true});
}
async function setMode(m) {
  mode = m;
  if (m !== '2d' && ui.measure) setMeasure(false);
  $('ch').dataset.mode = m;
  for (const b of document.querySelectorAll('[data-view]')) { b.setAttribute('aria-pressed', b.dataset.view === m); if (b.dataset.view === m) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  renderItems(); renderEdit(); renderSun(); renderMeasures();
  if (m === 'room') renderRoomPanels();
  if (m === '3d') {
    if (!window.K3D) {
      $('v3-status').textContent = 'Laddar 3D…';
      try { const mod = await import('./view3d.js'); await mod.import3D(); }
      catch (e) { $('v3-status').textContent = '3D kunde inte laddas: ' + e.message; }
    } else window.K3D.show();
  } else if (window.K3D) window.K3D.hide();
}

// ---------- Start ----------
export async function start(root, ctx) {
  SERV = ctx.services; ORGS = SERV.orgs || [];
  try { setSpace(localStorage.getItem('chopper.space') || null); } catch (e) {}
  root.innerHTML = MARKUP(ctx.services);
  try { ctx.mountUserButton($('user-btn')); } catch (e) {}
  svg = $('plan');
  wirePlan(); wireRoomPanels(); wireSunCompass();
  document.addEventListener('keydown', onKey);
  $('cat-q').addEventListener('input', e => renderCatalog(e.target.value));
  $('cat-f').addEventListener('click', e => { const b = e.target.closest('[data-cf]'); if (b) { catF[b.dataset.cf] = b.dataset.v; renderCatalog(); } });
  $('cat-f').addEventListener('change', e => { const s = e.target.closest('[data-cs]'); if (s) { catF[s.dataset.cs] = s.value; renderCatalog(); } });
  $('cat-list').addEventListener('click', e => {
    const f = e.target.closest('[data-fp]'); if (!f) return;
    const prod = FRONT[f.dataset.fp], ids = selIds();
    if (ids.length) { setMany(ids, {fp: prod.id, color: undefined}); toast(`${MAKERS[prod.maker].name} ${prod.name} på ${ids.length === 1 ? 'det markerade' : ids.length + ' markerade'}`); }
    else { const before = snapshot(); V.style.fp = prod.id; delete V.style.fcol; commit(before); renderStylePanel(); toast(`${MAKERS[prod.maker].name} ${prod.name} på hela köket`); }
    renderCatalog();
  });
  wireBuyList();
  $('cat-list').addEventListener('click', e => { const b = e.target.closest('.card'); if (b) addItem(b.dataset.key); });
  $('cat-list').addEventListener('dragstart', e => { const b = e.target.closest('.card'); if (b) e.dataTransfer.setData('text/kp', b.dataset.key); });
  $('chk-toggle').addEventListener('click', () => { chkUI.closed = !chkUI.closed; saveChkUI(); renderChecks(); });
  $('chk-more').addEventListener('click', () => { chkUI.all = !chkUI.all; saveChkUI(); renderChecks(); });
  $('chk-list').addEventListener('click', e => {
    const li = e.target.closest('li'); if (!li) return;
    const c = checks.list[+li.dataset.i]; if (!c) return;
    // markera allt som kontrollen gäller, lys upp det och se till att det syns i planen
    focusCheck = c;
    if (mode !== '2d') setMode('2d');
    if (c.ids.length > 1) { multi.clear(); c.ids.forEach(id => multi.add(id)); sel = c.ids[0]; } else if (c.ids[0]) setSel(c.ids[0]);
    revealCheck(c);
    refresh();
  });
  $('style').addEventListener('click', e => {
    const c = e.target.closest('[data-scol]'), del = e.target.closest('[data-paldel]');
    if (c) { // en färg för hela köket
      const before = snapshot();
      if ((V.style.fp || 'fri') === 'fri') { V.style.front = 'egen'; V.style.frontColor = c.dataset.scol.startsWith('#') ? c.dataset.scol : V.style.frontColor; if (!c.dataset.scol.startsWith('#')) V.style.front = (STYLE_OPTIONS.front.find(o => o[2] === c.dataset.scol) || ['vit'])[0]; }
      else V.style.fcol = c.dataset.scol;
      commit(before); renderStylePanel();
    } else if (del) {
      const before = snapshot(), i = +del.dataset.paldel; V.style.palette = (V.style.palette || []).filter((_, j) => j !== i); commit(before); renderStylePanel();
    } else if (e.target.closest('[data-rot90]')) {
      const before = snapshot(); V.style.floorRot = normRot(floorRot() + 90); commit(before); renderStylePanel(); renderRoom();
    } else if (e.target.id === 'pal-add') {
      const before = snapshot(), cc = $('pal-hex').value, n = ($('pal-name').value || '').trim() || cc.toUpperCase();
      addOwnColor(n, cc); commit(before); renderStylePanel(); renderProps();
    }
  });
  $('style').addEventListener('change', e => {
    if (e.target.id === 'pal-hex' || e.target.id === 'pal-name') return;
    const s = e.target.dataset.s, w = e.target.dataset.sill, before = snapshot();
    if (s === 'fp') { V.style.fp = e.target.value; delete V.style.fcol; commit(before); renderStylePanel(); renderCatalog(); return; }
    if (s === 'frontColor' && !/^#[0-9a-f]{6}$/i.test(e.target.value)) return toast('Skriv färgen som #rrggbb');
    if (s === 'floorRot') { V.style.floorRot = normRot(e.target.value); e.target.value = V.style.floorRot; }
    else if (s) V.style[s] = e.target.value;
    if (w) V.sills[w] = +e.target.value;
    commit(before);
    if (s === 'floor' || s === 'floorRot') renderRoom();
  });
  $('var-sel').addEventListener('change', e => switchVariant(e.target.value));
  $('var-add').addEventListener('click', () => variantDialog(true));
  $('var-edit').addEventListener('click', () => variantDialog(false));
  $('proj-scope').addEventListener('toggle', e => { if (e.target.open) renderProjMenu(); });
  $('proj-menu').addEventListener('click', e => {
    const a = e.target.closest('a'); if (!a) return;
    e.preventDefault();
    if (a.dataset.space !== undefined) { setSpace(a.dataset.space || null); renderProjMenu(); return; }
    $('proj-scope').open = false;
    if (a.dataset.open) { if (a.dataset.open !== P.id) confirmLeave(() => openSaved(a.dataset.open)); return; }
    ({all: projectsDialog, new: () => confirmLeave(newDialog), rename: renameProject, import: importDialog, export: exportFile, versions: versionsDialog, trash: trashDialog, share: shareDialog, move: moveDialog, orgs: () => openOrgs(), print: printDialog, claude: () => connectDialog({openModal, toast, esc})})[a.dataset.act]?.();
  });
  $('people')?.addEventListener('click', () => peopleDialog({openModal, toast, esc, orgs: ORGS}));
  $('save').addEventListener('click', () => save());
  $('print').addEventListener('click', () => printDialog());
  $('share').addEventListener('click', shareDialog);
  $('undo').addEventListener('click', undo); $('redo').addEventListener('click', redo);
  for (const b of document.querySelectorAll('[data-view]')) b.addEventListener('click', () => setMode(b.dataset.view));
  $('fit').addEventListener('click', fitKitchen);
  $('t-measure').addEventListener('click', () => setMeasure(!ui.measure));
  wireScrub();
  $('t-mclear').addEventListener('click', () => { const before = snapshot(); V.measures = []; commit(before); });
  $('t-upper').addEventListener('change', e => { ui.showUpper = e.target.checked; renderItems(); });
  $('t-lights')?.addEventListener('change', e => { ui.showLights = e.target.checked; renderItems(); });
  $('t-tri').addEventListener('change', e => { ui.showTri = e.target.checked; renderMarks(); });
  window.addEventListener('beforeunload', () => saveDraft());
  renderCatalog();

  // Delad länk, utkast eller ett nytt kök
  const token = new URLSearchParams(location.search).get('s');
  let startMode = '2d';
  // ?k=<kök>&v=<variant>: en länk till ett sparat kök (till exempel från Claude)
  const qs = new URLSearchParams(location.search), linkK = qs.get('k'), linkV = qs.get('v');
  if (linkK && !token) {
    let draftDirty = null;
    try { const d = JSON.parse(localStorage.getItem('chopper.draft') || 'null'); if (d?.P?.dirty && d.P.id !== linkK) draftDirty = d.P.name || 'ett kök'; } catch (e) {}
    if (draftDirty) setTimeout(() => toast(`Du har osparade ändringar i ${draftDirty}. Spara eller släng dem, och öppna länken igen.`), 400);
    else if (await openSaved(linkK, {variant: linkV})) startMode = VR_FROM ? '3d' : '2d';
    history.replaceState(null, '', location.pathname);
  }
  if (token) {
    try {
      const s = await store.loadShared(token);
      openProject({id: null, where: null, name: (s.name || 'Delat kök') + ' (kopia)', ...fromDoc(s.doc)});
      P.dirty = true; renderTop();
      history.replaceState(null, '', location.pathname);
      setTimeout(() => toast('Ett delat kök. Spara för att behålla en egen kopia.'), 300);
    } catch (e) { toast('Länken fungerar inte längre'); }
  }
  if (!P) {
    try {
      const d = JSON.parse(localStorage.getItem('chopper.draft') || 'null');
      if (d && d.P && d.P.room && d.P.id && d.P.where === 'cloud' && !d.P.dirty && await openSaved(d.P.id, {variant: d.variant, quiet: true})) { if (d.sun) { Object.assign(ui.sun, d.sun); $('t-sun').checked = ui.sun.on; if ($('pt-sun')) $('pt-sun').checked = ui.sun.on; } startMode = d.mode || '2d'; }
      else if (d && d.P && d.P.room) { if (d.sun) { Object.assign(ui.sun, d.sun); $('t-sun').checked = ui.sun.on; if ($('pt-sun')) $('pt-sun').checked = ui.sun.on; } openProject(d.P, d.variant); P.dirty = !!d.P.dirty; if (P.org) P.readOnly = !!orgOf(P.org) && !canEditIn(P.org); startMode = d.mode || '2d'; renderTop(); }
    } catch (e) { console.error('Utkastet gick inte att öppna', e); P = null; V = null; }
  }
  if (!P) { const p = newProject('rect'); openProject({...p, where: null}); P.dirty = true; renderTop(); startMode = 'room'; }
  await setMode(startMode);
  if (VR_FROM && startMode === '3d') vrArrive();
  addEventListener('focus', checkRemote);
  document.addEventListener('visibilitychange', checkRemote);
  setInterval(checkRemote, 8000);
  requestAnimationFrame(fitKitchen);
}
