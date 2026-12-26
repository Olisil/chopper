import { CAT } from './catalog.js';
import { R, pointInPoly } from './room.js';
export { pointInPoly };

// ---------- Geometri ----------
export const rad = d => d * Math.PI / 180;
export const defOf = item => CAT[item.key];
export const W = item => item.w ?? defOf(item).w;
export const D = item => item.d ?? defOf(item).d;
// Lampor i taket sitter alltid mot innertaket, hur högt taket än är; pendlar hänger där de hänger, men aldrig genom taket.
export const onCeiling = item => { const d = defOf(item); return d.kind === 'light' && d.snap === 'ceiling' && d.mount !== 'pendant'; };
export const Z0 = item => {
  const d = defOf(item);
  if (d.kind === 'light' && d.snap === 'ceiling' && R.room) {
    const top = R.room.height - (item.h ?? d.h);
    return d.mount === 'pendant' ? Math.min(item.z0 ?? d.z0, top) : top;
  }
  return item.z0 ?? d.z0;
};
export const H = item => item.h ?? (defOf(item).kind === 'partition' && R.room ? R.room.height : defOf(item).h);
export const kindOf = item => defOf(item).kind;
export const tagsOf = item => defOf(item).tags || [];
// Det som står på golvet och tar plats framför skåp och i passager. Apparater och krukväxter på
// bänken eller fönsterbänken räknas inte; en stor kruka på golvet gör det.
export const isFloorItem = item => Z0(item) < 100 && !['hob','sink','tap','appliance','light'].includes(kindOf(item)) && !(kindOf(item) === 'plant' && Z0(item) > 0);
export const isRun = item => ['base','island'].includes(kindOf(item));
/** Corner radii of a table in local corners [back-left, back-right, front-right, front-left], each at most half the shortest side. */
export function radiiOf(item) {
  const r = item.r ?? defOf(item).r ?? 0, m = Math.min(W(item), D(item)) / 2;
  return (Array.isArray(r) ? r : [r, r, r, r]).map(v => Math.max(0, Math.min(m, +v || 0)));
}
/** Items whose corners can be rounded: tables, islands and free worktops. */
export const canRound = item => ['table','island','top'].includes(kindOf(item));
/** Width and depth can be changed by dragging an edge in the plan. */
export const canResizeW = item => { const d = defOf(item); return !d.fixed && !!(d.custom || d.free); };
export const canResizeD = item => { const d = defOf(item); return !d.fixed && !!d.depths && !!(d.custom || d.free); };

export function axes(item) {
  const r = rad(item.rot || 0), c = Math.cos(r), s = Math.sin(r);
  return {ux: [c, s], uy: [-s, c]}; // ux = längs bredden, uy = framåt
}
export function toWorld(item, lx, ly) {
  const {ux, uy} = axes(item);
  return [item.x + ux[0] * lx + uy[0] * ly, item.y + ux[1] * lx + uy[1] * ly];
}
export function toLocal(item, x, y) {
  const {ux, uy} = axes(item), dx = x - item.x, dy = y - item.y;
  return [dx * ux[0] + dy * ux[1], dx * uy[0] + dy * uy[1]];
}
export function footprint(item, shrink = 0) {
  const w = W(item) / 2 - shrink, d = D(item) / 2 - shrink;
  return [toWorld(item, -w, -d), toWorld(item, w, -d), toWorld(item, w, d), toWorld(item, -w, d)];
}
export function polyOverlap(a, b) { // SAT, konvexa polygoner
  for (const P of [a, b]) for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length], nx = q[1] - p[1], ny = p[0] - q[0];
    let amin = Infinity, amax = -Infinity, bmin = Infinity, bmax = -Infinity;
    for (const v of a) { const t = v[0] * nx + v[1] * ny; amin = Math.min(amin, t); amax = Math.max(amax, t); }
    for (const v of b) { const t = v[0] * nx + v[1] * ny; bmin = Math.min(bmin, t); bmax = Math.max(bmax, t); }
    if (amax <= bmin || bmax <= amin) return false;
  }
  return true;
}
export function polyIntersectsPoly(a, b) { // allmänna polygoner: kantkorsning eller hörn inuti
  for (const p of a) if (pointInPoly(p, b)) return true;
  for (const p of b) if (pointInPoly(p, a)) return true;
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++)
    if (segHit(a[i], a[(i + 1) % a.length], b[j], b[(j + 1) % b.length])) return true;
  return false;
}
export function segHit(p1, p2, p3, p4) {
  const d = (p2[0] - p1[0]) * (p4[1] - p3[1]) - (p2[1] - p1[1]) * (p4[0] - p3[0]);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((p3[0] - p1[0]) * (p4[1] - p3[1]) - (p3[1] - p1[1]) * (p4[0] - p3[0])) / d;
  const u = ((p3[0] - p1[0]) * (p2[1] - p1[1]) - (p3[1] - p1[1]) * (p2[0] - p1[0])) / d;
  return t > 0 && t < 1 && u > 0 && u < 1;
}
// stråle från p i riktning v mot segment, returnerar avstånd
export function rayDist(p, v, segs) {
  let best = Infinity;
  for (const [a, b] of segs) {
    const ex = b[0] - a[0], ey = b[1] - a[1], den = v[0] * ey - v[1] * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((a[0] - p[0]) * ey - (a[1] - p[1]) * ex) / den;
    const u = ((a[0] - p[0]) * v[1] - (a[1] - p[1]) * v[0]) / den;
    if (t > 0.3 && u >= 0 && u <= 1 && t < best) best = t;
  }
  return best;
}
export const polySegs = P => P.map((p, i) => [p, P[(i + 1) % P.length]]);
export function obstacleSegs(items, except, filter) {
  const s = [...R.segs];
  for (const o of items) if (o !== except && filter(o)) s.push(...polySegs(footprint(o)));
  return s;
}
export const zOverlap = (a, b) => Z0(a) < Z0(b) + H(b) - 0.5 && Z0(b) < Z0(a) + H(a) - 0.5;

// ---------- Fäst mot vägg och grannar ----------
// Hjälplinjer från den senaste fästningen, för att rita ut vad objektet fäste mot.
export const snapGuides = [];
/** Points that sizes and positions can snap to: wall corners, window and door ends, corners of other items. */
export function snapPoints(items, except) {
  const pts = [];
  for (const [a] of R.segs) pts.push(a);
  for (const w of [...(R.room?.windows || []), ...(R.room?.openings || [])]) pts.push([w.x, w.y], [w.x + w.w, w.y], [w.x + w.w, w.y + w.h], [w.x, w.y + w.h]);
  for (const o of items) if (o !== except && !['hob','sink','tap'].includes(kindOf(o)) && (kindOf(o) !== 'light' || (except && kindOf(except) === 'light'))) pts.push(...footprint(o));
  // lampor i taket fäster mot varandras mitt, så att de hamnar på rad
  if (except && kindOf(except) === 'light') for (const o of items) if (o !== except && kindOf(o) === 'light') pts.push([o.x, o.y]);
  return pts;
}
// Fritt placerade objekt (bord, öar): kanterna och mitten fäster mot väggar, fönster och andra objekt.
function snapFree(item, items) {
  const rot = ((Math.round(item.rot || 0) % 360) + 360) % 360;
  if (rot % 90) { item.x = Math.round(item.x); item.y = Math.round(item.y); return; }
  const [hx, hy] = rot % 180 ? [D(item) / 2, W(item) / 2] : [W(item) / 2, D(item) / 2];
  const pts = snapPoints(items, item), TH = 6;
  for (const ax of [0, 1]) {
    const h = ax ? hy : hx, c = ax ? item.y : item.x, oc = ax ? item.x : item.y, oh = ax ? hx : hy;
    let best = null;
    for (const q of pts) {
      if (Math.abs(q[1 - ax] - oc) > oh + 120) continue; // bara det som ligger nära
      for (const off of [-h, 0, h]) {
        const dd = Math.abs(q[ax] - (c + off));
        if (dd < TH && (!best || dd < best.dd)) best = {dd, v: q[ax] - off, q, off};
      }
    }
    const v = best ? best.v : Math.round(c);
    if (ax) item.y = Math.round(v * 10) / 10; else item.x = Math.round(v * 10) / 10;
    if (best) {
      const e = best.q[ax];
      snapGuides.push(ax ? [[best.q[0], e], [Math.min(Math.max(best.q[0], item.x - hx), item.x + hx), e]] : [[e, best.q[1]], [e, Math.min(Math.max(best.q[1], item.y - hy), item.y + hy)]]);
    }
  }
}
export function snapItem(item, items, free) {
  const def = defOf(item);
  snapGuides.length = 0;
  if (free) return;
  if (def.snap === 'inset') return snapInset(item, items);
  if (def.snap !== 'wall') return snapFree(item, items);
  const d = D(item), w = W(item);
  let best = null;
  for (const [a, b] of R.segs) {
    const ex = b[0] - a[0], ey = b[1] - a[1], L = Math.hypot(ex, ey);
    if (L < 15) continue;
    const tx = ex / L, ty = ey / L;
    const t = (item.x - a[0]) * tx + (item.y - a[1]) * ty;
    if (t < -w / 2 + 5 || t > L + w / 2 - 5) continue;
    let nx = -ty, ny = tx, dist = (item.x - a[0]) * nx + (item.y - a[1]) * ny;
    if (dist < 0) { nx = -nx; ny = -ny; dist = -dist; }
    const gap = Math.abs(dist - d / 2);
    if (gap < 30 && (!best || gap < best.gap)) best = {gap, a, tx, ty, nx, ny, t, L};
  }
  if (!best) { item.x = Math.round(item.x); item.y = Math.round(item.y); return; }
  // vrid så att baksidan ligger mot väggen
  item.rot = ((Math.round(Math.atan2(-best.nx, best.ny) * 180 / Math.PI) % 360) + 360) % 360;
  let t = best.t;
  // fäst sidan mot grannar och väggändar längs väggen
  const cands = [];
  for (const o of items) {
    if (o === item || defOf(o).snap !== 'wall') continue;
    if (Math.abs(((o.rot - item.rot) % 360 + 540) % 360 - 180) < 179) continue; // samma riktning
    const ot = (o.x - best.a[0]) * best.tx + (o.y - best.a[1]) * best.ty;
    const od = (o.x - best.a[0]) * best.nx + (o.y - best.a[1]) * best.ny - D(o) / 2;
    if (Math.abs(od) > 4) continue;
    if (!zOverlap(o, item) && kindOf(o) !== kindOf(item)) continue;
    cands.push(ot - W(o) / 2 - w / 2, ot + W(o) / 2 + w / 2);
  }
  cands.push(w / 2, best.L - w / 2);
  // fönster och dörrar i väggen: kant mot kant, eller mitt för fönstret
  const marks = [];
  for (const win of [...R.room.windows, ...R.room.openings]) {
    const cs = [[win.x, win.y], [win.x + win.w, win.y], [win.x + win.w, win.y + win.h], [win.x, win.y + win.h]];
    const ns = cs.map(q => (q[0] - best.a[0]) * best.nx + (q[1] - best.a[1]) * best.ny);
    if (Math.max(...ns) > 3 || Math.min(...ns) < -70) continue; // sitter inte i den här väggen
    const ts = cs.map(q => (q[0] - best.a[0]) * best.tx + (q[1] - best.a[1]) * best.ty), lo = Math.min(...ts), hi = Math.max(...ts);
    if (hi - lo < 5) continue;
    const isWin = R.room.windows.includes(win);
    for (const [c, at] of [[lo + w / 2, lo], [hi - w / 2, hi], [lo - w / 2, lo], [hi + w / 2, hi], ...(isWin ? [[(lo + hi) / 2, (lo + hi) / 2]] : [])]) { cands.push(c); marks.push([c, at]); }
  }
  // vinkelräta väggar nära ändarna
  for (const [a, b] of R.segs) {
    const ex = b[0] - a[0], ey = b[1] - a[1], L = Math.hypot(ex, ey);
    if (L < 1 || Math.abs((ex * best.tx + ey * best.ty) / L) > 0.05) continue;
    const da = (a[0] - best.a[0]) * best.nx + (a[1] - best.a[1]) * best.ny, db = (b[0] - best.a[0]) * best.nx + (b[1] - best.a[1]) * best.ny;
    if (Math.max(da, db) < 5 || Math.min(da, db) > d) continue;
    const wt = (a[0] - best.a[0]) * best.tx + (a[1] - best.a[1]) * best.ty;
    cands.push(wt - w / 2, wt + w / 2);
  }
  let snapT = null, sd = 12;
  for (const c of cands) if (Math.abs(c - t) < sd) { sd = Math.abs(c - t); snapT = c; }
  if (snapT !== null) t = snapT; else t = Math.round(t);
  const m = snapT !== null && marks.find(([c]) => c === snapT);
  if (m) { const at = m[1], p = (o) => [best.a[0] + best.tx * at + best.nx * o, best.a[1] + best.ty * at + best.ny * o]; snapGuides.push([p(-15), p(d + 10)]); }
  item.x = best.a[0] + best.tx * t + best.nx * d / 2;
  item.y = best.a[1] + best.ty * t + best.ny * d / 2;
  item.x = Math.round(item.x * 10) / 10; item.y = Math.round(item.y * 10) / 10;
}
export function hostOf(inset, items) {
  let host = null;
  for (const o of items) if (isRun(o) && pointInPoly([inset.x, inset.y], footprint(o))) host = o;
  return host;
}
export function snapInset(item, items) {
  const host = hostOf(item, items);
  if (!host) return;
  item.rot = host.rot;
  const [lx] = toLocal(host, item.x, item.y);
  const back = -D(host) / 2 + 2 + D(item) / 2;
  const half = W(host) / 2 - W(item) / 2;
  const clx = Math.abs(lx) < 6 ? 0 : Math.max(-half - 200, Math.min(half + 200, lx));
  [item.x, item.y] = toWorld(host, Math.round(clx), back);
}

// ---------- Bänkskivor: sammanhängande löp ----------
export function runsOf(items) {
  const bases = items.filter(i => isRun(i));
  const seen = new Set(), runs = [];
  for (const b of bases) {
    if (seen.has(b)) continue;
    const run = [b]; seen.add(b);
    for (let k = 0; k < run.length; k++) {
      const a = run[k];
      for (const o of bases) {
        if (seen.has(o) || o.rot !== a.rot || kindOf(o) === 'island' || kindOf(a) === 'island') continue;
        const [lx, ly] = toLocal(a, o.x, o.y);
        const backA = -D(a) / 2, backO = ly - D(o) / 2;
        if (Math.abs(backA - backO) > 3) continue;
        if (Math.abs(Math.abs(lx) - (W(a) + W(o)) / 2) > 3) continue;
        run.push(o); seen.add(o);
      }
    }
    const ref = run[0];
    const xs = run.flatMap(o => { const [lx] = toLocal(ref, o.x, o.y); return [lx - W(o) / 2, lx + W(o) / 2]; });
    runs.push({items: run, ref, min: Math.min(...xs), max: Math.max(...xs)});
  }
  return runs;
}
// fri bänk på vänster/höger sida om ett inbyggt objekt (häll/disk)
export function landing(inset, items, runs) {
  const host = hostOf(inset, items);
  if (!host) return null;
  const run = runs.find(r => r.items.includes(host));
  const ref = run.ref;
  const [cx] = toLocal(ref, inset.x, inset.y);
  const a = cx - W(inset) / 2, b = cx + W(inset) / 2;
  let left = a - run.min, right = run.max - b;
  // andra insatser i samma löp skär av
  for (const o of items) {
    if (o === inset || !['hob','sink','tap'].includes(kindOf(o))) continue;
    const h = hostOf(o, items); if (!h || !run.items.includes(h)) continue;
    const [ox] = toLocal(ref, o.x, o.y), oa = ox - W(o) / 2, ob = ox + W(o) / 2;
    if (ob <= a) left = Math.min(left, a - ob);
    if (oa >= b) right = Math.min(right, oa - b);
  }
  // hörn: löpet fortsätter i ett annat löp vinkelrätt
  const ends = [toWorld(ref, run.min - 3, 0), toWorld(ref, run.max + 3, 0)];
  const corner = ends.map(p => items.some(o => isRun(o) && !run.items.includes(o) && pointInPoly(p, footprint(o, -2))));
  return {left, right, corner, host, run, a, b};
}

// ---------- Kontroller ----------
export function runChecks(V) {
  const items = V.items, out = [], marks = [];
  const add = (sev, title, text, ids = [], mark) => { out.push({sev, title, text, ids, mark: mark ? {...mark, sev} : null}); if (mark) marks.push({...mark, sev}); };
  const runs = runsOf(items);
  // 1 Kollisioner
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const a = items[i], b = items[j], ka = kindOf(a), kb = kindOf(b);
    const pair = [ka, kb].sort().join('+');
    if (['hob','sink','tap','plant','light'].includes(ka) || ['hob','sink','tap','plant','light'].includes(kb)) continue; // växter och lampor får sitta där de sitter
    // stolar och barstolar får stå in under bord, öar och bänkskivor; en fri bänkskiva får ligga på en ö eller bänk
    const seat = k => ['chair','stool'].includes(k), surface = k => ['roundtable','table','tabletop','top','island','bench'].includes(k);
    if ((seat(ka) && (surface(kb) || seat(kb))) || (seat(kb) && surface(ka))) continue;
    if (/^(base|island|tabletop|top)\+(island|tabletop|top)$|^(door|partition)\+(door|partition)$/.test(pair)) continue;
    if (!zOverlap(a, b)) continue;
    if (polyOverlap(footprint(a, 0.6), footprint(b, 0.6)))
      add('err', 'Krock', `${defOf(a).name} och ${defOf(b).name} går in i varandra.`, [a.id, b.id], {type:'hit', ids:[a.id, b.id]});
  }
  for (const a of items) {
    if (!['partition','door','plant','light','tap'].includes(kindOf(a)) && R.room.walls.some(P => polyIntersectsPoly(footprint(a, 1.2), P)))
      add('err', 'Går in i vägg', `${defOf(a).name} sticker in i en vägg.`, [a.id], {type:'hit', ids:[a.id]});
  }
  // 2 Fri yta framför skåp och vitvaror
  for (const a of items) {
    const need = defOf(a).need; if (!need) continue;
    const obs = obstacleSegs(items, a, o => isFloorItem(o) && !tagsOf(o).includes('chair') && kindOf(o) !== 'door' && !(isRun(o) && isRun(a) && o.rot === a.rot && Math.abs(toLocal(a, o.x, o.y)[1]) < 3));
    const {uy} = axes(a);
    let min = Infinity, at = null;
    for (const f of [-0.35, 0, 0.35]) {
      const p = toWorld(a, f * W(a), D(a) / 2 + 0.5);
      const dd = rayDist(p, uy, obs);
      if (dd < min) { min = dd; at = p; }
    }
    if (min === Infinity) continue;
    const lim = Math.min(need, 90);
    if (min < need - 0.5) {
      const sev = min < lim - 0.5 ? 'err' : 'warn';
      add(sev, 'Fri yta', `${min.toFixed(0)} cm framför ${defOf(a).name.toLowerCase()} (riktmärke ${need}).${min < 40 && isRun(a) ? ' Står det i ett hörn? Byt till hörnskåp.' : ''}`, [a.id],
        {type:'dim', p:at, q:[at[0] + uy[0] * min, at[1] + uy[1] * min], label:`${min.toFixed(0)}`});
    }
  }
  // 3 Häll, disk, diskmaskin
  const hobs = items.filter(i => tagsOf(i).includes('hob')), sinks = items.filter(i => tagsOf(i).includes('sink'));
  for (const h of hobs) {
    const L = landing(h, items, runs);
    if (!L) { add('err', 'Hällen saknar skåp', 'Hällen måste ligga på ett bänkskåp eller en ö.', [h.id]); continue; }
    const lw = L.left + (L.corner[0] ? 60 : 0), rw = L.right + (L.corner[1] ? 60 : 0);
    const small = Math.min(lw, rw);
    if (small < 30) add(small < 15 ? 'err' : 'warn', 'Avställning vid hällen', `${Math.max(0, Math.round(lw))} / ${Math.max(0, Math.round(rw))} cm på sidorna (minst 30–40 på båda).`, [h.id]);
    const mh = defOf(h).minHost;
    if (mh && D(L.host) < mh) add('err', 'För grund bänk för hällen', `Bänken är ${D(L.host)} cm djup, hällen kräver minst ${mh} cm.`, [h.id, L.host.id]);
    else if (defOf(h).model === 'bosch' && D(L.host) < 70) add('info', 'Fläkthällen', `Bänken är ${D(L.host)} cm djup: kör med kolfilter. Utblås via kanal kräver 70 cm.`, [h.id]);
    for (const s of sinks) {
      const Ls = landing(s, items, runs);
      if (!Ls || Ls.run !== L.run) continue;
      const gap = Ls.a > L.b ? Ls.a - L.b : L.a - Ls.b;
      if (gap < 80) add(gap < 40 ? 'err' : 'warn', 'Mellan häll och disk', `${Math.round(gap)} cm arbetsyta mellan häll och disk (riktmärke 80–120).`, [h.id, s.id]);
    }
  }
  for (const s of sinks) {
    const L = landing(s, items, runs);
    if (!L) { add('err', 'Disken saknar skåp', 'Diskhon måste ligga på ett bänkskåp eller en ö.', [s.id]); continue; }
    const big = Math.max(L.left + (L.corner[0] ? 60 : 0), L.right + (L.corner[1] ? 60 : 0));
    if (big < 60) add('warn', 'Avställning vid disken', `Största avställningen bredvid disken är ${Math.round(big)} cm (riktmärke 60–80).`, [s.id]);
    const dm = items.filter(i => tagsOf(i).includes('dm'));
    if (dm.length && !dm.some(d => Math.hypot(d.x - s.x, d.y - s.y) < 85)) add('warn', 'Diskmaskinen', 'Diskmaskinen står inte direkt bredvid disken.', [s.id]);
    if (!dm.length) add('info', 'Diskmaskin saknas', 'Ingen diskmaskin i planen.', []);
  }
  // 4 Arbetstriangel
  const fridges = items.filter(i => tagsOf(i).includes('fridge'));
  let tri = null;
  if (fridges.length && sinks.length && hobs.length) {
    const fp = i => toWorld(i, 0, D(i) / 2);
    const P = [fp(fridges[0]), [sinks[0].x, sinks[0].y], [hobs[0].x, hobs[0].y]];
    const legs = [0, 1, 2].map(k => Math.hypot(P[k][0] - P[(k + 1) % 3][0], P[k][1] - P[(k + 1) % 3][1]));
    const sum = legs.reduce((a, b) => a + b, 0);
    tri = {P, legs, sum};
    const ok = sum >= 400 && sum <= 790;
    add(ok ? 'ok' : 'warn', 'Arbetstriangeln', `Kyl → disk → häll: ${legs.map(l => (l / 100).toFixed(1).replace('.', ',')).join(' + ')} = ${(sum / 100).toFixed(1).replace('.', ',')} m (riktmärke 4–8 m).`, []);
  } else add('info', 'Arbetstriangeln', 'Lägg in kyl, disk och häll för att räkna ut arbetstriangeln.', []);
  // 5 Fönster
  for (const w of R.room.windows) {
    const sill = (V.sills && V.sills[w.id]) ?? w.sill;
    const X1 = w.x + w.w, Y1 = w.y + w.h;
    const zone = w.inner === 'w' ? [[w.x - 70, w.y], [w.x, w.y], [w.x, Y1], [w.x - 70, Y1]]
               : w.inner === 'e' ? [[X1, w.y], [X1 + 70, w.y], [X1 + 70, Y1], [X1, Y1]]
               : w.inner === 'n' ? [[w.x, w.y - 70], [X1, w.y - 70], [X1, w.y], [w.x, w.y]]
               : w.inner === 's' ? [[w.x, Y1], [X1, Y1], [X1, Y1 + 70], [w.x, Y1 + 70]] : null;
    if (!zone) continue;
    const over = [];
    for (const a of items) {
      if (['hob','sink','tap','light','chair','stool','table','roundtable','door'].includes(kindOf(a))) continue;
      if (!polyIntersectsPoly(footprint(a, 1), zone)) continue;
      const top = Z0(a) + H(a);
      if (['tall','wall','hood','shelf','partition','shelfwall'].includes(kindOf(a)) && top > sill && Z0(a) < w.head)
        add('err', 'Skymmer fönster', `${defOf(a).name} står framför ${w.name.toLowerCase()}.`, [a.id], {type:'win', win:w.id});
      else if (isRun(a) && top > sill + 0.5) over.push(a);
    }
    if (over.length) add('warn', 'Bänk över bröstningen', `Bänken (${Z0(over[0]) + H(over[0])} cm) är högre än bröstningen vid ${w.name.toLowerCase()} (${sill} cm). Kontrollmät bröstningen, eller ändra fönstret eller bänkhöjden.`, over.map(o => o.id), {type:'win', win:w.id});
  }
  // 6 Element
  for (const r of items.filter(i => kindOf(i) === 'radiator')) for (const a of items) {
    if (a === r || !isFloorItem(a) || ['chair','stool'].includes(kindOf(a))) continue;
    if (polyOverlap(footprint(a, 0.5), footprint(r, -5)) && Z0(a) < Z0(r) + H(r))
      add('warn', 'Elementet', `${defOf(a).name} står framför eller över elementet.`, [a.id, r.id]);
  }
  // 7 Passager vid öppningar
  for (const o of R.room.openings) {
    const vert = o.w < o.h;
    const zones = vert ? [[o.x - 80, o.y, 80, o.h], [o.x + o.w, o.y, 80, o.h]] : [[o.x, o.y - 80, o.w, 80], [o.x, o.y + o.h, o.w, 80]];
    for (const a of items) {
      if (!isFloorItem(a) || ['chair','stool','door','partition'].includes(kindOf(a))) continue;
      const fp = footprint(a, 1);
      if (zones.some(([x, y, w, h]) => polyOverlap(fp, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]])))
        add('warn', 'Passage', `${defOf(a).name} står inom 80 cm från ${o.name.toLowerCase()}.`, [a.id]);
    }
  }
  // 8 Runt bord
  for (const t of items.filter(i => tagsOf(i).includes('table') || kindOf(i) === 'tabletop')) {
    const obs = obstacleSegs(items, t, o => isFloorItem(o) && !['chair','stool','tabletop','island','bench'].includes(kindOf(o)) && kindOf(o) !== 'door');
    const sides = [[0, 1], [0, -1], [1, 0], [-1, 0]];
    const lim = [];
    for (const [sx, sy] of sides) {
      if (kindOf(t) === 'tabletop' && sy === -1) continue;
      const p = toWorld(t, sx * W(t) / 2, sy * D(t) / 2), {ux, uy} = axes(t);
      const v = [ux[0] * sx + uy[0] * sy, ux[1] * sx + uy[1] * sy];
      const dd = rayDist([p[0] + v[0] * 0.6, p[1] + v[1] * 0.6], v, obs);
      if (dd > 15 && dd < 75) lim.push(Math.round(dd));
    }
    if (lim.length) add(Math.min(...lim) < 55 ? 'warn' : 'info', 'Runt bordet', `${Math.min(...lim)} cm till närmaste hinder där stolar står (riktmärke 75–90 för att sitta och gå bakom).`, [t.id]);
  }
  const order = {err:0, warn:1, info:2, ok:3};
  out.sort((a, b) => order[a.sev] - order[b.sev]);
  return {list: out, marks, tri, runs};
}

// ---------- Statistik ----------
export function stats(V) {
  const it = V.items;
  const sumW = f => it.filter(f).reduce((s, i) => s + W(i), 0);
  const bench = sumW(i => isRun(i)) + sumW(i => ['tabletop','top'].includes(kindOf(i)));
  const seats = it.filter(i => tagsOf(i).includes('chair')).length + Math.floor(it.filter(i => kindOf(i) === 'bench').reduce((s, i) => s + W(i) / 50, 0));
  return [
    ['Bänkskiva', (bench / 100).toFixed(1).replace('.', ',') + ' m'],
    ['Väggskåp', (sumW(i => kindOf(i) === 'wall') / 100).toFixed(1).replace('.', ',') + ' m'],
    ['Högskåp', String(it.filter(i => kindOf(i) === 'tall').length) + ' st'],
    ['Sittplatser', String(seats)],
  ];
}
