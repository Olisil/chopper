// ---------- Rummet ----------
// A room is stored as a spec: the inner floor outline (cm, plan coordinates, y grows downwards)
// plus the holes in its walls. compileRoom() turns it into the geometry the planner draws, snaps
// to and checks against: wall polygons with gaps, windows, openings, floor areas.
// A room can also carry ready-made geometry in `raw` (an imported drawing); it is then shown
// as it is and can't be reshaped in the room editor until editableFromRaw() has turned the
// kitchen into an editable outline. What lies around the kitchen (hall, stairs, other rooms) is
// then kept as `context`: drawn and checked against, but not reshaped.
// Walls can have their own thickness each (`thicks`, one per edge of the outline); otherwise
// they all have `thick`.

import polygonClipping from 'polygon-clipping';

export const R = { room: null, segs: [] };

export function setRoom(compiled) {
  R.room = compiled;
  R.segs = compiled.walls.flatMap((P) => P.map((p, i) => [p, P[(i + 1) % P.length]]));
}

const r1 = (v) => Math.round(v * 10) / 10;
let hseq = 1;
export const holeId = () => 'h' + Date.now().toString(36) + (hseq++).toString(36);

export const HOLE_TYPES = {
  window: { name: 'Fönster', w: 120, sill: 90, head: 210 },
  door: { name: 'Dörr', w: 90, sill: 0, head: 210 },
  opening: { name: 'Öppning', w: 120, sill: 0, head: 210 },
};

export function pointInPoly(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Drops zero-length edges and merges straight runs, keeping the outline orthogonal. */
export function cleanFloor(F) {
  let P = F.map(([x, y]) => [r1(x), r1(y)]);
  let changed = true;
  while (changed && P.length > 3) {
    changed = false;
    for (let i = 0; i < P.length; i++) {
      const a = P[(i - 1 + P.length) % P.length], b = P[i], c = P[(i + 1) % P.length];
      const same = Math.hypot(b[0] - c[0], b[1] - c[1]) < 0.5;
      const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      if (same || Math.abs(cross) < 1e-6) { P.splice(i, 1); changed = true; break; }
    }
  }
  return P;
}

/** Edges of the floor outline with direction, length and outward normal. */
export function edgesOf(F) {
  const n = F.length;
  return F.map((a, i) => {
    const b = F[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    const d = [dx / L, dy / L];
    let nrm = [d[1], -d[0]];
    const m = [(a[0] + b[0]) / 2 + nrm[0], (a[1] + b[1]) / 2 + nrm[1]];
    if (pointInPoly(m, F)) nrm = [-nrm[0], -nrm[1]];
    return { i, a, b, L, d, n: nrm };
  });
}

// The side of a window that faces the room, as a compass letter in plan terms (y down = south).
const sideOf = (v) => (Math.abs(v[0]) > Math.abs(v[1]) ? (v[0] < 0 ? 'w' : 'e') : (v[1] < 0 ? 'n' : 's'));

function bbox(polys) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const P of polys) for (const [x, y] of P) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0, y0, x1 - x0, y1 - y0];
}

export function compileRoom(spec) {
  if (spec.raw) {
    const raw = spec.raw;
    const box = bbox(raw.walls);
    return {
      editable: false,
      areas: [], blocks: [], labels: [],
      ...raw,
      name: spec.name,
      height: spec.height ?? raw.height ?? 250,
      box,
      bounds: raw.bounds ?? [box[0] - 40, box[1] - 40, box[2] + 80, box[3] + 80],
      kitchenView: raw.kitchenView ?? bbox([raw.kitchen]),
    };
  }
  const F = cleanFloor(spec.floor), t = spec.thick ?? 12, E = edgesOf(F), n = F.length;
  // the stored outline may hold a zero-length step (just after "Dela väggen"): holes and wall
  // thicknesses are then moved over to the cleaned outline
  const same = F.length === spec.floor.length;
  const specHoles = same ? (spec.holes || []) : remapHoles(spec.holes || [], spec.floor, F);
  const th = spec.thicks ? (same ? spec.thicks : remapThicks(spec.thicks, spec.floor, F)) : null;
  const T = (i) => th?.[i] ?? t;
  // A corner is convex when stepping out along the previous edge's normal and back along the
  // next one's ends up outside the room: the wall ends are lengthened there to close the corner.
  const convex = F.map((a, i) => {
    const np = E[(i - 1 + n) % n].n, nn = E[i].n;
    return !pointInPoly([a[0] + (np[0] - nn[0]) * 0.5, a[1] + (np[1] - nn[1]) * 0.5], F);
  });
  const walls = [], windows = [], openings = [];
  for (const e of E) {
    const holes = specHoles.filter((h) => h.edge === e.i)
      .map((h) => ({ ...h, t: Math.max(0, Math.min(e.L - h.w, h.t)) }))
      .sort((p, q) => p.t - q.t);
    const pt = (s, o = 0) => [r1(e.a[0] + e.d[0] * s + e.n[0] * o), r1(e.a[1] + e.d[1] * s + e.n[1] * o)];
    const t = T(e.i);
    let s = convex[e.i] ? -T((e.i - 1 + n) % n) : 0;
    const end = e.L + (convex[(e.i + 1) % n] ? T((e.i + 1) % n) : 0);
    for (const h of holes) {
      if (h.t - s > 0.5) walls.push([pt(s), pt(h.t), pt(h.t, t), pt(s, t)]);
      s = Math.max(s, h.t + h.w);
      const p = [pt(h.t), pt(h.t + h.w), pt(h.t + h.w, t), pt(h.t, t)];
      const [x, y, w, hh] = bbox([p]);
      const inner = sideOf([-e.n[0], -e.n[1]]);
      const name = h.name || HOLE_TYPES[h.type]?.name || 'Öppning';
      if (h.type === 'window') windows.push({ id: h.id, name, x, y, w, h: hh, inner, sill: h.sill ?? 90, head: h.head ?? 210, sashes: h.sashes ?? 2, bars: h.bars || 'none' });
      else openings.push({ id: h.id, name, x, y, w, h: hh, head: h.head ?? 210, door: h.type === 'door', swing: h.type === 'door' ? { hinge: pt(h.t), dir: e.d, into: [-e.n[0], -e.n[1]], w: h.w, flip: !!h.flip } : null, closed: h.type === 'door' && !!h.closed });
    }
    if (end - s > 0.5) walls.push([pt(s), pt(end), pt(end, t), pt(s, t)]);
  }
  const C = spec.context || {};
  const all = [...walls, ...(C.walls || [])];
  const box = bbox(all.length ? all : [F]);
  const kv = bbox([F]);
  return {
    editable: true,
    name: spec.name,
    height: spec.height ?? 250,
    thick: t,
    thicks: E.map((e) => T(e.i)),
    floor: F,
    walls: all,
    windows: [...windows, ...(C.windows || [])],
    openings: [...openings, ...(C.openings || [])],
    kitchen: F,
    areas: C.areas || [],
    blocks: C.blocks || [],
    labels: C.labels || [],
    // the whole floor is drawn: openings between rooms are passages, and every room's windows light it
    complete: !!C.complete,
    box,
    bounds: [box[0] - 60, box[1] - 60, box[2] + 120, box[3] + 120],
    kitchenView: [kv[0] - 70, kv[1] - 70, kv[2] + 140, kv[3] + 140],
  };
}

// ---------- Mallar ----------
const rect = (w, d) => [[0, 0], [w, 0], [w, d], [0, d]];
const hole = (type, edge, t, w, extra = {}) => ({ id: holeId(), type, edge, t, w, sill: HOLE_TYPES[type].sill, head: HOLE_TYPES[type].head, ...extra });

export const TEMPLATES = [
  {
    key: 'rect', name: 'Rektangulärt kök', note: '400 × 320 cm, fönster och dörr',
    make: () => ({ v: 1, name: 'Mitt kök', height: 250, thick: 12, floor: rect(400, 320), holes: [hole('window', 2, 140, 120), hole('door', 3, 30, 90)] }),
  },
  {
    key: 'l', name: 'L-format kök', note: 'Kök med en indragen vägg',
    make: () => ({ v: 1, name: 'Mitt kök', height: 250, thick: 12, floor: [[0, 0], [460, 0], [460, 240], [300, 240], [300, 380], [0, 380]], holes: [hole('window', 0, 170, 140), hole('opening', 4, 60, 160)] }),
  },
  {
    key: 'galley', name: 'Smalt kök', note: '240 × 460 cm, dörr i ena änden, fönster i andra',
    make: () => ({ v: 1, name: 'Mitt kök', height: 250, thick: 12, floor: rect(240, 460), holes: [hole('door', 0, 75, 90), hole('window', 2, 60, 120)] }),
  },
  {
    key: 'open', name: 'Öppet mot matsal', note: 'Stor öppning mot vardagsrum eller matsal',
    make: () => ({ v: 1, name: 'Mitt kök', height: 250, thick: 12, floor: rect(420, 380), holes: [hole('window', 0, 150, 120), hole('opening', 3, 40, 300)] }),
  },
];

export const emptyVariant = () => ({ id: 'v' + Date.now().toString(36), name: 'Variant 1', author: '', note: '', style: null, sills: {}, items: [] });

export function newProject(templateKey = 'rect') {
  const T = TEMPLATES.find((x) => x.key === templateKey) || TEMPLATES[0];
  return { id: null, name: T.make().name, room: T.make(), variants: [emptyVariant()] };
}

// ---------- Redigering (rätvinkliga rum) ----------
/** Moves edge i of the outline along its normal by `off` cm. Both neighbours stretch. */
export function moveEdge(F, i, vec) {
  const n = F.length, P = F.map((p) => [...p]);
  for (const k of [i, (i + 1) % n]) { P[k][0] += vec[0]; P[k][1] += vec[1]; }
  return P;
}
/** Splits edge i in the middle with a zero-length step, so either half can be moved on its own. */
export function splitEdge(F, i) {
  const n = F.length, a = F[i], b = F[(i + 1) % n], m = [r1((a[0] + b[0]) / 2), r1((a[1] + b[1]) / 2)];
  const P = F.map((p) => [...p]);
  P.splice(i + 1, 0, [...m], [...m]);
  return P;
}
/** Holes keep their place in the room when the outline changes: each goes to the parallel edge nearest its old centre. */
export function remapHoles(holes, oldF, newF) {
  const O = edgesOf(oldF), N = edgesOf(newF);
  return holes.map((h) => {
    const e = O[h.edge]; if (!e) return h;
    const c = [e.a[0] + e.d[0] * (h.t + h.w / 2), e.a[1] + e.d[1] * (h.t + h.w / 2)];
    let best = null;
    for (const f of N) {
      if (Math.abs(f.d[0] * e.d[0] + f.d[1] * e.d[1]) < 0.99 || f.L < 1) continue;
      const s = (c[0] - f.a[0]) * f.d[0] + (c[1] - f.a[1]) * f.d[1];
      const off = Math.abs((c[0] - f.a[0]) * f.n[0] + (c[1] - f.a[1]) * f.n[1]);
      const out = Math.max(0, -s, s - f.L);
      const score = off + out * 2;
      if (!best || score < best.score) best = { score, f, s };
    }
    if (!best) return h;
    const w = Math.min(h.w, Math.max(30, best.f.L - 2));
    return { ...h, edge: best.f.i, w, t: r1(Math.max(0, Math.min(best.f.L - w, best.s - w / 2))) };
  });
}
/** Area in m² of the outline. */
export function areaOf(F) {
  let a = 0;
  for (let i = 0; i < F.length; i++) { const p = F[i], q = F[(i + 1) % F.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return Math.abs(a) / 2 / 10000;
}
/** True when no two non-adjacent edges cross. */
export function isSimple(F) {
  const n = F.length;
  const hit = (p1, p2, p3, p4) => {
    const d = (p2[0] - p1[0]) * (p4[1] - p3[1]) - (p2[1] - p1[1]) * (p4[0] - p3[0]);
    if (Math.abs(d) < 1e-9) return false;
    const t = ((p3[0] - p1[0]) * (p4[1] - p3[1]) - (p3[1] - p1[1]) * (p4[0] - p3[0])) / d;
    const u = ((p3[0] - p1[0]) * (p2[1] - p1[1]) - (p3[1] - p1[1]) * (p2[0] - p1[0])) / d;
    return t > 0.001 && t < 0.999 && u > 0.001 && u < 0.999;
  };
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    if (hit(F[i], F[(i + 1) % n], F[j], F[(j + 1) % n])) return false;
  }
  return areaOf(F) > 0.5;
}

/** Wall thicknesses follow the outline when it changes: each edge takes the thickness of the parallel old edge nearest to it. */
export function remapThicks(thicks, oldF, newF) {
  const O = edgesOf(oldF), N = edgesOf(newF);
  return N.map((f) => {
    const c = [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2];
    let best = null;
    for (const e of O) {
      if (e.L < 0.5 || Math.abs(f.d[0] * e.d[0] + f.d[1] * e.d[1]) < 0.99) continue;
      const s = (c[0] - e.a[0]) * e.d[0] + (c[1] - e.a[1]) * e.d[1];
      const off = Math.abs((c[0] - e.a[0]) * e.n[0] + (c[1] - e.a[1]) * e.n[1]);
      const score = off + Math.max(0, -s, s - e.L) * 2;
      if (!best || score < best.score) best = { score, t: thicks[e.i] };
    }
    return best?.t;
  });
}

// ---------- Inläst ritning till redigerbart rum ----------
const ringArea = (P) => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; };

/**
 * Turns an imported drawing (`raw`) into an editable room: the kitchen outline becomes the floor,
 * the thickness of each kitchen wall is measured from the drawing, the windows and openings in
 * the kitchen walls become holes, and the rest of the drawing is kept as context around it.
 * Returns null when the kitchen isn't a right-angled outline.
 */
export function editableFromRaw(spec) {
  const raw = spec.raw;
  if (!raw?.kitchen) return null;
  const F = cleanFloor(raw.kitchen);
  if (F.length < 4 || !isSimple(F)) return null;
  const E = edgesOf(F);
  if (!E.every((e) => Math.abs(e.d[0]) < 1e-6 || Math.abs(e.d[1]) < 1e-6)) return null;
  const inWall = (p) => raw.walls.some((W) => pointInPoly(p, W));

  // väggtjocklek: gå ut från insidan av väggen tills väggen tar slut, på många ställen längs den
  const thicks = E.map((e) => {
    const depths = [];
    for (let f = 0.05; f < 0.96; f += 0.05) {
      const s = e.L * f, p = (o) => [e.a[0] + e.d[0] * s + e.n[0] * o, e.a[1] + e.d[1] * s + e.n[1] * o];
      if (!inWall(p(0.4))) continue; // ett fönster eller en öppning
      let o = 0.4; while (o < 80 && inWall(p(o + 0.1))) o += 0.1;
      depths.push(o + 0.05);
    }
    if (!depths.length) return 12;
    depths.sort((a, b) => a - b);
    const est = depths[Math.floor(depths.length / 2)];
    // the outside of the wall lies on a corner of the drawing: snap to it
    const horiz = Math.abs(e.d[0]) > 0.5, k = horiz ? 1 : 0, sgn = horiz ? e.n[1] : e.n[0];
    let best = null;
    for (const W of raw.walls) for (const q of W) {
      const o = (q[k] - e.a[k]) * sgn;
      if (Math.abs(o - est) < 0.4 && (best === null || Math.abs(o - est) < Math.abs(best - est))) best = o;
    }
    return r1(best ?? est);
  });

  // fönster och öppningar som sitter i en köksvägg blir hål i den
  const holes = [], ctxWindows = [], ctxOpenings = [];
  const place = (r) => {
    for (const e of E) {
      const horiz = Math.abs(e.d[0]) > 0.5;
      if (horiz !== (r.w >= r.h)) continue;
      const c = [r.x + r.w / 2, r.y + r.h / 2];
      const off = (c[0] - e.a[0]) * e.n[0] + (c[1] - e.a[1]) * e.n[1];
      if (off < -1 || off > thicks[e.i] + 1) continue;
      const s0 = horiz ? (r.x - e.a[0]) * e.d[0] : (r.y - e.a[1]) * e.d[1];
      const s1 = horiz ? (r.x + r.w - e.a[0]) * e.d[0] : (r.y + r.h - e.a[1]) * e.d[1];
      const lo = Math.max(0, Math.min(s0, s1)), hi = Math.min(e.L, Math.max(s0, s1));
      if (hi - lo < 10) continue;
      return { edge: e.i, t: r1(lo), w: r1(hi - lo) };
    }
    return null;
  };
  for (const w of raw.windows || []) {
    const at = place(w);
    if (at && !w.other) holes.push({ id: w.id, type: 'window', name: w.name, ...at, sill: w.sill ?? 90, head: w.head ?? 210 });
    else ctxWindows.push(w);
  }
  for (const o of raw.openings || []) {
    const at = o.exterior ? null : place(o);
    if (at) holes.push({ id: o.id, type: o.door ? 'door' : 'opening', name: o.name, ...at, sill: 0, head: o.head ?? 210 });
    else ctxOpenings.push(o);
  }

  // resten av ritningens väggar: allt utom köksväggarna, som nu ritas av rummet själv
  const kitchenWalls = compileRoom({ floor: F, thicks: thicks.map((t) => t + 0.02), holes: [] }).walls;
  const closeRing = (P) => [...P, P[0]];
  let rest = [];
  try {
    rest = polygonClipping.difference(
      polygonClipping.union(...raw.walls.map((P) => [closeRing(P)])),
      ...[F, ...kitchenWalls].map((P) => [closeRing(P)]),
    );
  } catch { return null; }
  const ctxWalls = rest.map((poly) => poly[0].slice(0, -1).map(([x, y]) => [r1(x), r1(y)]))
    .filter((P) => P.length >= 3 && ringArea(P) > 2);

  const { raw: _raw, ...keep } = spec;
  return {
    ...keep,
    height: spec.height ?? raw.height ?? 250,
    thick: Math.round([...thicks].sort((a, b) => a - b)[thicks.length >> 1]),
    thicks,
    floor: F,
    holes,
    context: {
      walls: ctxWalls,
      windows: ctxWindows,
      openings: ctxOpenings,
      areas: raw.areas || [],
      blocks: raw.blocks || [],
      labels: raw.labels || [],
    },
  };
}
