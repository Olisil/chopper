// ---------- Rummet ----------
// A room is stored as a spec: the inner floor outline (cm, plan coordinates, y grows downwards)
// plus the holes in its walls. compileRoom() turns it into the geometry the planner draws, snaps
// to and checks against: wall polygons with gaps, windows, openings, floor areas.
// A room can also carry ready-made geometry in `raw` (an imported drawing); it is then shown
// as it is and can't be reshaped in the room editor.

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
  // A corner is convex when stepping out along the previous edge's normal and back along the
  // next one's ends up outside the room: the wall ends are lengthened there to close the corner.
  const convex = F.map((a, i) => {
    const np = E[(i - 1 + n) % n].n, nn = E[i].n;
    return !pointInPoly([a[0] + (np[0] - nn[0]) * 0.5, a[1] + (np[1] - nn[1]) * 0.5], F);
  });
  const walls = [], windows = [], openings = [];
  for (const e of E) {
    const holes = (spec.holes || []).filter((h) => h.edge === e.i)
      .map((h) => ({ ...h, t: Math.max(0, Math.min(e.L - h.w, h.t)) }))
      .sort((p, q) => p.t - q.t);
    const pt = (s, o = 0) => [r1(e.a[0] + e.d[0] * s + e.n[0] * o), r1(e.a[1] + e.d[1] * s + e.n[1] * o)];
    let s = convex[e.i] ? -t : 0;
    const end = e.L + (convex[(e.i + 1) % n] ? t : 0);
    for (const h of holes) {
      if (h.t - s > 0.5) walls.push([pt(s), pt(h.t), pt(h.t, t), pt(s, t)]);
      s = Math.max(s, h.t + h.w);
      const p = [pt(h.t), pt(h.t + h.w), pt(h.t + h.w, t), pt(h.t, t)];
      const [x, y, w, hh] = bbox([p]);
      const inner = sideOf([-e.n[0], -e.n[1]]);
      const name = h.name || HOLE_TYPES[h.type]?.name || 'Öppning';
      if (h.type === 'window') windows.push({ id: h.id, name, x, y, w, h: hh, inner, sill: h.sill ?? 90, head: h.head ?? 210 });
      else openings.push({ id: h.id, name, x, y, w, h: hh, head: h.head ?? 210, door: h.type === 'door', swing: h.type === 'door' ? { hinge: pt(h.t), dir: e.d, into: [-e.n[0], -e.n[1]], w: h.w, flip: !!h.flip } : null, closed: h.type === 'door' && !!h.closed });
    }
    if (end - s > 0.5) walls.push([pt(s), pt(end), pt(end, t), pt(s, t)]);
  }
  const box = bbox(walls.length ? walls : [F]);
  const kv = bbox([F]);
  return {
    editable: true,
    name: spec.name,
    height: spec.height ?? 250,
    thick: t,
    floor: F,
    walls, windows, openings,
    kitchen: F,
    areas: [],
    blocks: [],
    labels: [],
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
