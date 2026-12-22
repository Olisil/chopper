// Utskrift: ett ritningsset som i de stora köksplanerarna. Försättsblad, planritning med måttkedjor,
// väggvyer (uppställningar) med fronter och höjder, valda 3D-vyer och en produktlista med priser.
// Sidorna byggs som HTML i papperets storlek, visas i en förhandsgranskning och skrivs ut med webbläsarens
// utskrift, där de också kan sparas som PDF.
import { edgesOf } from './room.js';

const PAPER = {A4: [297, 210], A3: [420, 297]};
const SCALES = [10, 20, 25, 50, 100];
const MARGIN = 10, TITLE = 16; // mm
const round = v => Math.round(v);
const cmTxt = v => String(Math.round(v * 10) / 10).replace('.', ',');

/**
 * Opens the print dialog. ctx gives what the pages need from the planner:
 *   {P, V, R, defOf, W, D, H, Z0, kindOf, toWorld, frontSizes, shoppingList, priceHelpers, stats, kr,
 *    itemsSVG(): string, roomSVG(): string, measuresSVG(): string, orgOf(id), ensure3D(): Promise<K3D|null>,
 *    openModal, toast, esc, logo: svg string}
 */
export async function printDialog(ctx) {
  const {openModal, esc, P, V} = ctx;
  const saved = (() => { try { return JSON.parse(localStorage.getItem('chopper.print') || '{}'); } catch { return {}; } })();
  const o = {paper: 'A4', orient: 'landscape', cover: true, plan: true, scale: 'fit', walls: true, views: [], current: false, list: true, prices: true, variants: 'current', ...saved};
  const camList = ctx.cameraNames();
  const chk = (id, on, label, hint = '') => `<label class="pp-opt"><input type="checkbox" id="${id}"${on ? ' checked' : ''}> <span>${label}${hint ? `<small>${hint}</small>` : ''}</span></label>`;
  openModal('Skriv ut', `
    <div class="pp-form">
      <div class="row2"><label>Papper<select id="pp-paper"><option${o.paper === 'A4' ? ' selected' : ''}>A4</option><option${o.paper === 'A3' ? ' selected' : ''}>A3</option></select></label>
      <label>Riktning<select id="pp-orient"><option value="landscape"${o.orient === 'landscape' ? ' selected' : ''}>Liggande</option><option value="portrait"${o.orient === 'portrait' ? ' selected' : ''}>Stående</option></select></label></div>
      ${P.variants.length > 1 ? `<label>Varianter<select id="pp-vars"><option value="current"${o.variants === 'current' ? ' selected' : ''}>Bara ${esc(V.name)}</option><option value="all"${o.variants === 'all' ? ' selected' : ''}>Alla ${P.variants.length} varianter</option></select></label>` : ''}
      <h4>Innehåll</h4>
      ${chk('pp-cover', o.cover, 'Försättsblad', 'Kök, variant, datum, nyckeltal och innehåll')}
      ${chk('pp-plan', o.plan, 'Planritning med mått', 'Måttkedjor längs väggarna och rummets mått')}
      <label class="pp-sub">Skala<select id="pp-scale"><option value="fit"${o.scale === 'fit' ? ' selected' : ''}>Anpassa till sidan</option>${SCALES.map(s => `<option value="${s}"${String(o.scale) === String(s) ? ' selected' : ''}>1:${s}</option>`).join('')}</select></label>
      ${chk('pp-walls', o.walls, 'Väggvyer', 'Varje vägg med skåp sedd rakt framifrån, med fronter och höjder')}
      <div class="pp-views"><span>3D-vyer</span>${camList.map(c => `<label class="pp-opt"><input type="checkbox" data-ppcam="${esc(c.key)}"${o.views.includes(c.key) ? ' checked' : ''}> ${esc(c.name)}</label>`).join('')}
        <label class="pp-opt"><input type="checkbox" id="pp-current"${o.current ? ' checked' : ''}> Som 3D-vyn visar nu</label></div>
      ${chk('pp-list', o.list, 'Produktlista', 'Alla delar med antal och mått')}
      <label class="pp-opt pp-sub"><input type="checkbox" id="pp-prices"${o.prices ? ' checked' : ''}> med priser</label>
    </div>`, [['Avbryt', null], ['Förhandsgranska', m => {
      const q = id => m.querySelector('#' + id);
      const opts = {
        paper: q('pp-paper').value, orient: q('pp-orient').value, variants: q('pp-vars')?.value || 'current',
        cover: q('pp-cover').checked, plan: q('pp-plan').checked, scale: q('pp-scale').value, walls: q('pp-walls').checked,
        views: [...m.querySelectorAll('[data-ppcam]:checked')].map(x => x.dataset.ppcam), current: q('pp-current').checked,
        list: q('pp-list').checked, prices: q('pp-prices').checked,
      };
      try { localStorage.setItem('chopper.print', JSON.stringify(opts)); } catch {}
      preview(ctx, opts);
    }]]);
  const m = document.getElementById('modal'); m.classList.add('wide');
  m.addEventListener('close', () => m.classList.remove('wide'), {once: true});
}

// ---------- Förhandsgranskning och utskrift ----------
async function preview(ctx, opts) {
  const {toast} = ctx;
  const [pw, ph] = opts.orient === 'portrait' ? [...PAPER[opts.paper]].reverse() : PAPER[opts.paper];
  const root = document.createElement('div');
  root.id = 'print-root';
  root.innerHTML = `<div class="pp-bar"><b>Förhandsgranskning</b><span class="muted" id="pp-info">Bygger sidorna…</span><span class="z-spacer"></span>
    <button class="z-btn z-btn-secondary z-btn-sm" type="button" id="pp-back">Tillbaka</button><button class="z-btn z-btn-primary z-btn-sm" type="button" id="pp-go">Skriv ut eller spara som PDF</button></div><div class="pp-pages"></div>`;
  document.getElementById('ch').appendChild(root);
  const close = () => { root.remove(); document.getElementById('pp-size')?.remove(); document.body.classList.remove('printing'); };
  root.querySelector('#pp-back').onclick = close;
  root.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  root.querySelector('#pp-go').onclick = () => {
    document.body.classList.add('printing');
    let st = document.getElementById('pp-size');
    if (!st) { st = document.createElement('style'); st.id = 'pp-size'; document.head.appendChild(st); }
    st.textContent = `@page { size: ${opts.paper} ${opts.orient}; margin: 0; }`;
    const done = () => { document.body.classList.remove('printing'); removeEventListener('afterprint', done); };
    addEventListener('afterprint', done);
    window.print();
  };
  try {
    const pages = await buildPages(ctx, opts, pw, ph);
    const box = root.querySelector('.pp-pages');
    box.innerHTML = pages.map((p, i) => page(ctx, opts, pw, ph, p, i + 1, pages.length)).join('');
    const fit = () => { const z = Math.min(1, (box.clientWidth - 48) / (pw * 3.7795)); box.style.setProperty('--pp-zoom', String(z)); };
    fit(); addEventListener('resize', fit);
    root.querySelector('#pp-info').textContent = `${pages.length} ${pages.length === 1 ? 'sida' : 'sidor'} · ${opts.paper} ${opts.orient === 'portrait' ? 'stående' : 'liggande'}`;
    root.querySelector('#pp-go').focus();
  } catch (e) {
    console.error(e); toast('Kunde inte bygga utskriften: ' + e.message); close();
  }
}

/** One sheet: the content and a title block like on a drawing. */
function page(ctx, opts, pw, ph, p, n, total) {
  const {esc, P, kr} = ctx;
  const org = P.org ? ctx.orgOf(P.org) : null;
  const date = new Date().toLocaleDateString('sv-SE', {year: 'numeric', month: 'long', day: 'numeric'});
  return `<section class="pp-page" style="width:${pw}mm;height:${ph}mm">
    <div class="pp-body" style="left:${MARGIN}mm;top:${MARGIN}mm;width:${pw - 2 * MARGIN}mm;height:${ph - 2 * MARGIN - TITLE}mm">${p.html}</div>
    <footer class="pp-title" style="left:${MARGIN}mm;right:${MARGIN}mm;bottom:${MARGIN}mm;height:${TITLE - 3}mm">
      <div class="pp-tb-logo">${org?.logo ? `<img src="${esc(org.logo)}" alt="">` : ctx.logo}</div>
      <div><small>Kök</small><b>${esc(P.name || 'Kök')}</b></div>
      <div><small>Variant</small><b>${esc(p.variant || '')}</b></div>
      <div class="grow"><small>Innehåll</small><b>${esc(p.title)}</b></div>
      ${p.scale ? `<div><small>Skala</small><b>${esc(p.scale)}</b></div>` : ''}
      <div><small>${org ? 'Företag' : 'Datum'}</small><b>${esc(org ? org.name : date)}</b></div>
      ${org ? `<div><small>Datum</small><b>${esc(date)}</b></div>` : ''}
      <div><small>Sida</small><b>${n} / ${total}</b></div>
    </footer></section>`;
}

// ---------- Sidorna ----------
async function buildPages(ctx, opts, pw, ph) {
  const {P, V} = ctx;
  const aw = pw - 2 * MARGIN, ah = ph - 2 * MARGIN - TITLE; // ritytan i mm
  const variants = opts.variants === 'all' ? P.variants.map(v => v.id === V.id ? V : v) : [V];
  const out = [];
  const wanted3d = [...opts.views, ...(opts.current ? ['current'] : [])];
  let shots = {};
  // 3D-bilderna tas för den variant som visas; vid alla varianter byts variant medan bilderna tas
  const shoot = async (v) => {
    if (!wanted3d.length) return {};
    const k3 = await ctx.ensure3D(v);
    if (!k3) return {};
    const per = opts.orient === 'landscape' ? 2 : 2, iw = opts.orient === 'landscape' ? aw / 2 - 3 : aw, ih = opts.orient === 'landscape' ? ah - 12 : ah / per - 12;
    const px = 6, w = Math.round(iw * px), h = Math.round(ih * px);
    const r = {};
    for (const key of wanted3d) { const url = k3.capture(key, w, h); if (url) r[key] = url; }
    return r;
  };
  const names = Object.fromEntries(ctx.cameraNames().map(c => [c.key, c.name]));
  names.current = 'Vald vy';
  const contents = [];
  for (const v of variants) {
    shots = await shoot(v);
    const L = ctx.shoppingList(v);
    const walls = opts.walls ? wallViews(ctx, v) : [];
    const pages = [];
    if (opts.cover && (v === variants[0])) pages.push(coverPage(ctx, v, opts, L, shots, names, aw, ah, variants));
    if (opts.plan) pages.push(planPage(ctx, v, opts, aw, ah, walls));
    if (walls.length) pages.push(...wallPages(ctx, v, walls, aw, ah));
    const keys = Object.keys(shots);
    for (let i = 0; i < keys.length; i += 2) {
      const pair = keys.slice(i, i + 2);
      pages.push({title: pair.map(k => names[k] || k).join(' och '), variant: v.name,
        html: `<div class="pp-shots ${opts.orient}">${pair.map(k => `<figure><img src="${shots[k]}" alt=""><figcaption>${ctx.esc(names[k] || k)}</figcaption></figure>`).join('')}</div>`});
    }
    if (opts.list) pages.push(...listPages(ctx, v, L, opts, aw, ah));
    contents.push(...pages);
  }
  await ctx.restore3D?.();
  // försättsbladets innehållsförteckning får sidnumren
  const cover = contents.find(p => p.toc);
  if (cover) cover.html = cover.html.replace('<!--toc-->', contents.map((p, i) => p.toc ? '' : `<li><span>${ctx.esc(p.title)}${variants.length > 1 ? ` · ${ctx.esc(p.variant)}` : ''}</span><b>${i + 1}</b></li>`).join(''));
  out.push(...contents);
  return out;
}

function coverPage(ctx, v, opts, L, shots, names, aw, ah, variants) {
  const {esc, P, kr} = ctx;
  const org = P.org ? ctx.orgOf(P.org) : null;
  const st = ctx.stats(v);
  const hero = shots.over || shots.current || Object.values(shots)[0];
  const facts = [...st, ['Golvyta, kök', cmTxt(ctx.kitchenArea()) + ' m²'], ['Takhöjd', round(ctx.R.room.height) + ' cm']];
  if (opts.prices && L.total) facts.push(['Kostnad, ca', kr(L.total)]);
  return {toc: true, title: 'Försättsblad', variant: variants.length > 1 ? 'Alla' : v.name, html: `
    <div class="pp-cover">
      <div class="pp-cover-text">
        ${org ? `<div class="pp-eyebrow">${esc(org.name)}</div>` : '<div class="pp-eyebrow">Köksritning</div>'}
        <h1>${esc(P.name || 'Kök')}</h1>
        <p class="pp-lead">${variants.length > 1 ? `${variants.length} varianter: ${variants.map(x => esc(x.name)).join(', ')}` : `Variant: ${esc(v.name)}`}${v.author ? ` · Ritad av ${esc(v.author)}` : ''}</p>
        ${v.note ? `<p class="pp-note">${esc(v.note)}</p>` : ''}
        <dl class="pp-facts">${facts.map(([k, x]) => `<div><dt>${esc(k)}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl>
        <h3>Innehåll</h3><ol class="pp-toc"><!--toc--></ol>
      </div>
      ${hero ? `<figure class="pp-hero"><img src="${hero}" alt=""></figure>` : `<div class="pp-hero plan">${miniPlan(ctx)}</div>`}
    </div>`};
}

// ---------- Planritning ----------
function planPage(ctx, v, opts, aw, ah, walls) {
  const {R} = ctx;
  const K = R.room.kitchen;
  const xs = K.map(p => p[0]), ys = K.map(p => p[1]);
  const bx = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const pad = 75; // plats för måttkedjor (cm)
  const cw = bx[2] - bx[0] + 2 * pad, chh = bx[3] - bx[1] + 2 * pad;
  // skala: den största standardskalan som får plats, eller den valda
  const fitN = Math.max(cw * 10 / aw, chh * 10 / (ah - 8));
  const N = opts.scale === 'fit' ? (SCALES.find(s => s >= fitN) || Math.ceil(fitN / 10) * 10) : +opts.scale;
  const vw = aw * N / 10, vh = (ah - 8) * N / 10;
  const cx = (bx[0] + bx[2]) / 2, cy = (bx[1] + bx[3]) / 2;
  const vb = [cx - vw / 2, cy - vh / 2, vw, vh];
  const dims = planDims(ctx, v, bx, walls);
  const note = N < fitN ? `<p class="pp-warn">Ritningen är större än sidan i 1:${N} och är beskuren. Välj en mindre skala eller större papper.</p>` : '';
  return {title: 'Planritning', variant: v.name, scale: `1:${N}`, html: `
    <svg class="pp-plan" viewBox="${vb.join(' ')}" width="${aw}mm" height="${ah - 8}mm" preserveAspectRatio="xMidYMid meet">
      <defs><pattern id="pp-stairs" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="#f0eeea"/><line x1="0" x2="10" y1="0" y2="0" stroke="#9a9a9a" stroke-width=".5"/></pattern></defs>
      <g>${ctx.roomSVG().replace(/url\(#stairs\)/g, 'url(#pp-stairs)')}</g><g>${ctx.itemsSVG(v)}</g><g>${ctx.measuresSVG(v)}</g>${dims}
      ${northArrow(ctx, vb)}
    </svg>${note}
    <div class="pp-legend"><span><i class="lg base"></i>Bänk- och högskåp</span><span><i class="lg upper"></i>Väggskåp (streckade)</span><span>Mått i cm, från väggens insida</span></div>`};
}
function miniPlan(ctx) {
  const K = ctx.R.room.kitchen, xs = K.map(p => p[0]), ys = K.map(p => p[1]);
  const x0 = Math.min(...xs) - 30, y0 = Math.min(...ys) - 30, w = Math.max(...xs) - x0 + 30, h = Math.max(...ys) - y0 + 30;
  return `<svg class="pp-plan" viewBox="${x0} ${y0} ${w} ${h}" preserveAspectRatio="xMidYMid meet"><g>${ctx.roomSVG().replace(/url\(#stairs\)/g, 'none')}</g><g>${ctx.itemsSVG(ctx.V)}</g></svg>`;
}
function northArrow(ctx, vb) {
  const deg = ctx.north ?? 0, s = vb[2] / 40, x = vb[0] + vb[2] - s * 1.6, y = vb[1] + s * 1.6;
  return `<g class="pp-north" transform="translate(${x} ${y}) rotate(${deg})"><circle r="${s * 0.9}"/><path d="M0 ${-s * 0.75} L${s * 0.32} ${s * 0.45} L0 ${s * 0.2} L${-s * 0.32} ${s * 0.45}Z"/><text y="${-s * 1.05}" font-size="${s * 0.55}" text-anchor="middle" transform="rotate(${-deg} 0 ${-s * 1.25})">N</text></g>`;
}

/** Dimension lines in the plan: the room's overall size, and along each wall the chain of what stands there. */
function planDims(ctx, v, bx, walls) {
  const out = [], tick = 4;
  const dim = (p, q, label, off, cls = '') => {
    const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy); if (L < 3) return;
    const nx = -dy / L, ny = dx / L, a = [p[0] + nx * off, p[1] + ny * off], b = [q[0] + nx * off, q[1] + ny * off];
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, ang = Math.atan2(dy, dx) * 180 / Math.PI, up = ang > 90 || ang < -90 ? ang + 180 : ang;
    out.push(`<g class="pp-dim ${cls}"><line class="ext" x1="${p[0]}" y1="${p[1]}" x2="${a[0] + nx * 3 * Math.sign(off)}" y2="${a[1] + ny * 3 * Math.sign(off)}"/><line class="ext" x1="${q[0]}" y1="${q[1]}" x2="${b[0] + nx * 3 * Math.sign(off)}" y2="${b[1] + ny * 3 * Math.sign(off)}"/>
      <line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/><line class="tk" x1="${a[0] - (dx / L - nx) * tick}" y1="${a[1] - (dy / L - ny) * tick}" x2="${a[0] + (dx / L - nx) * tick}" y2="${a[1] + (dy / L - ny) * tick}"/><line class="tk" x1="${b[0] - (dx / L - nx) * tick}" y1="${b[1] - (dy / L - ny) * tick}" x2="${b[0] + (dx / L - nx) * tick}" y2="${b[1] + (dy / L - ny) * tick}"/>
      <text x="${mx}" y="${my}" transform="rotate(${up} ${mx} ${my}) translate(0 -2.5)" text-anchor="middle">${label}</text></g>`);
  };
  // rummets yttermått
  dim([bx[0], bx[1]], [bx[2], bx[1]], cmTxt(bx[2] - bx[0]), -62, 'total');
  dim([bx[0], bx[3]], [bx[0], bx[1]], cmTxt(bx[3] - bx[1]), -62, 'total');
  // måttkedjor längs väggarna: avstånd till hörn, skåp, och mellanrum
  for (const w of walls) {
    const e = w.edge, pts = [0, ...w.items.flatMap(it => [it.x0, it.x1]), e.L].map(x => Math.max(0, Math.min(e.L, x)));
    const xs = [...new Set(pts.map(x => Math.round(x * 10) / 10))].sort((a, b) => a - b);
    const P0 = t => w.toPlan(t);
    for (let i = 0; i < xs.length - 1; i++) if (xs[i + 1] - xs[i] >= 1) dimAlong(P0(xs[i]), P0(xs[i + 1]), cmTxt(xs[i + 1] - xs[i]), w, 30);
    // väggens bokstav
    const mid = P0(e.L / 2), o = 50;
    out.push(`<g class="pp-wallid"><circle cx="${mid[0] + w.out[0] * o}" cy="${mid[1] + w.out[1] * o}" r="9"/><text x="${mid[0] + w.out[0] * o}" y="${mid[1] + w.out[1] * o}" text-anchor="middle" dominant-baseline="central">${w.letter}</text></g>`);
  }
  function dimAlong(p, q, label, w, off) {
    // offset utåt från väggen (mot w.out)
    const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
    const sgn = nx * w.out[0] + ny * w.out[1] > 0 ? 1 : -1;
    dim(p, q, label, off * sgn, 'chain');
  }
  return `<g class="pp-dims">${out.join('')}</g>`;
}

// ---------- Väggvyer ----------
/** The walls of the kitchen that have cabinets or windows, with what stands against each, in wall coordinates. */
function wallViews(ctx, v) {
  const {R, defOf, W, D, H, Z0, toWorld} = ctx;
  const K = R.room.kitchen, edges = edgesOf(K);
  const res = [];
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (const e of edges) {
    if (e.L < 60) continue;
    const out = e.n, right = [-out[1], out[0]]; // betraktaren står i rummet och tittar mot väggen (utåt)
    // väggkoordinat: x från vänster sett från rummet; vänster ände är den punkt som har minst x
    const ta = (e.a[0] * right[0] + e.a[1] * right[1]), tb = (e.b[0] * right[0] + e.b[1] * right[1]);
    const origin = ta < tb ? e.a : e.b;
    const along = p => (p[0] - origin[0]) * right[0] + (p[1] - origin[1]) * right[1];
    const dist = p => (p[0] - origin[0]) * out[0] + (p[1] - origin[1]) * out[1]; // >0 bortom väggen
    const items = [];
    for (const it of v.items) {
      const def = defOf(it), k = def.kind;
      if (!['base', 'wall', 'tall', 'hood', 'shelfwall', 'radiator', 'appliance'].includes(k)) continue;
      const back = toWorld(it, 0, -D(it) / 2), front = toWorld(it, 0, D(it) / 2), c = [it.x, it.y];
      const fd = [front[0] - back[0], front[1] - back[1]], fl = Math.hypot(...fd) || 1;
      if ((fd[0] * -out[0] + fd[1] * -out[1]) / fl < 0.9) continue; // fronten vänd mot rummet från den här väggen
      if (Math.abs(dist(back)) > 12) continue; // står mot väggen
      const t = along(c), w = W(it);
      if (t + w / 2 < 0 || t - w / 2 > e.L) continue;
      items.push({it, def, k, x0: t - w / 2, x1: t + w / 2, z0: Z0(it), h: H(it)});
    }
    const holes = [];
    for (const wdw of [...R.room.windows, ...R.room.openings]) {
      const cs = [[wdw.x, wdw.y], [wdw.x + wdw.w, wdw.y], [wdw.x, wdw.y + wdw.h], [wdw.x + wdw.w, wdw.y + wdw.h]];
      const ds = cs.map(dist);
      if (Math.min(...ds) > 2 || Math.max(...ds) < -2) continue; // ligger i väggen
      const xs = cs.map(along), x0 = Math.min(...xs), x1 = Math.max(...xs);
      if (x1 < 0 || x0 > e.L) continue;
      holes.push({x0: Math.max(0, x0), x1: Math.min(e.L, x1), sill: wdw.sill ?? 0, head: wdw.head ?? 210, name: wdw.name, win: 'sill' in wdw && wdw.sill > 0, door: !!wdw.door});
    }
    if (!items.some(i => ['base', 'wall', 'tall'].includes(i.k))) continue;
    items.sort((a, b) => a.x0 - b.x0);
    res.push({edge: e, out, items, holes, letter: '', toPlan: t => [origin[0] + right[0] * t, origin[1] + right[1] * t]});
  }
  res.forEach((w, i) => { w.letter = letters[i] || String(i + 1); });
  return res;
}
function wallPages(ctx, v, walls, aw, ah) {
  // två väggar per sida när de får plats, annars en
  const pages = [];
  const H = ctx.R.room.height;
  const scaleFor = (L, boxW, boxH) => { const n = Math.max((L + 90) * 10 / boxW, (H + 80) * 10 / (boxH - 6)); return SCALES.find(s => s >= n) || Math.ceil(n / 10) * 10; };
  let i = 0;
  while (i < walls.length) {
    const a = walls[i], b = walls[i + 1];
    const two = b && scaleFor(Math.max(a.edge.L, b.edge.L), aw, ah / 2 - 6) <= 50;
    if (two) {
      const N = scaleFor(Math.max(a.edge.L, b.edge.L), aw, ah / 2 - 6);
      pages.push({title: `Vägg ${a.letter} och ${b.letter}`, variant: v.name, scale: `1:${N}`, html: `<div class="pp-walls">${elevation(ctx, a, N, aw, ah / 2 - 4)}${elevation(ctx, b, N, aw, ah / 2 - 4)}</div>`});
      i += 2;
    } else {
      const N = scaleFor(a.edge.L, aw, ah - 6);
      pages.push({title: `Vägg ${a.letter}`, variant: v.name, scale: `1:${N}`, html: `<div class="pp-walls">${elevation(ctx, a, N, aw, ah - 4)}</div>`});
      i += 1;
    }
  }
  return pages;
}
/** One wall seen from the room: the wall, windows, cabinets with their fronts, and dimension chains. */
function elevation(ctx, w, N, boxW, boxH) {
  const {esc} = ctx, H = ctx.R.room.height, L = w.edge.L;
  const vw = boxW * N / 10, vh = (boxH - 6) * N / 10;
  const ox = (vw - L) / 2; // centrera väggen
  const yTop = H + 40; // y uppåt i ritningen: y = yTop - z
  const Y = z => yTop - z;
  let s = `<rect class="ev-wall" x="0" y="${Y(H)}" width="${L}" height="${H}"/><line class="ev-floor" x1="-20" x2="${L + 20}" y1="${Y(0)}" y2="${Y(0)}"/>`;
  for (const h of w.holes) s += `<rect class="${h.win ? 'ev-win' : 'ev-open'}" x="${h.x0}" y="${Y(h.head)}" width="${h.x1 - h.x0}" height="${h.head - h.sill}"/>${h.win ? `<line class="ev-sash" x1="${(h.x0 + h.x1) / 2}" x2="${(h.x0 + h.x1) / 2}" y1="${Y(h.head)}" y2="${Y(h.sill)}"/>` : ''}`;
  const fronts = it => ctx.frontSizes(it.it, it.def);
  for (const it of w.items) {
    const x = Math.max(it.x0, -20), wd = it.x1 - it.x0;
    if (it.k === 'base') {
      s += `<rect class="ev-plinth" x="${it.x0}" y="${Y(10)}" width="${wd}" height="10"/><rect class="ev-top" x="${it.x0 - 1}" y="${Y(it.h)}" width="${wd + 2}" height="3.5"/>`;
      s += frontGrid(fronts(it), it.x0, wd, Y(86.5), 76.5, 'ev-front');
    } else if (it.k === 'wall') {
      s += `<rect class="ev-box" x="${it.x0}" y="${Y(it.z0 + it.h)}" width="${wd}" height="${it.h}"/>` + frontGrid(fronts(it), it.x0, wd, Y(it.z0 + it.h), it.h, it.def.front === 'glass' ? 'ev-front glass' : 'ev-front');
    } else if (it.k === 'tall') {
      s += `<rect class="ev-plinth" x="${it.x0}" y="${Y(10)}" width="${wd}" height="10"/>` + (fronts(it).length ? frontGrid(fronts(it), it.x0, wd, Y(it.h), it.h - 10, 'ev-front') : `<rect class="ev-appl" x="${it.x0}" y="${Y(it.h)}" width="${wd}" height="${it.h}"/>`);
    } else if (it.k === 'hood') {
      s += `<path class="ev-box" d="M${it.x0} ${Y(it.z0)} h${wd} l-${wd * 0.3} -${Math.min(it.h, 30)} h-${wd * 0.4} Z"/><rect class="ev-box" x="${it.x0 + wd * 0.35}" y="${Y(it.z0 + it.h)}" width="${wd * 0.3}" height="${it.h - Math.min(it.h, 30)}"/>`;
    } else {
      s += `<rect class="ev-appl" x="${it.x0}" y="${Y(it.z0 + it.h)}" width="${wd}" height="${it.h}"/>`;
    }
  }
  // måttkedjor: bredder under, höjder till vänster
  const dims = [];
  const hdim = (a, b, y, label) => { if (b - a < 1) return; dims.push(`<g class="pp-dim chain"><line x1="${a}" x2="${b}" y1="${y}" y2="${y}"/><line class="tk" x1="${a - 3}" x2="${a + 3}" y1="${y + 3}" y2="${y - 3}"/><line class="tk" x1="${b - 3}" x2="${b + 3}" y1="${y + 3}" y2="${y - 3}"/><line class="ext" x1="${a}" x2="${a}" y1="${y - 4}" y2="${y + 4}"/><line class="ext" x1="${b}" x2="${b}" y1="${y - 4}" y2="${y + 4}"/><text x="${(a + b) / 2}" y="${y - 2.5}" text-anchor="middle">${label}</text></g>`); };
  const vdim = (z0, z1, x, label) => { if (z1 - z0 < 1) return; const a = Y(z1), b = Y(z0); dims.push(`<g class="pp-dim chain"><line x1="${x}" x2="${x}" y1="${a}" y2="${b}"/><line class="tk" x1="${x - 3}" x2="${x + 3}" y1="${a + 3}" y2="${a - 3}"/><line class="tk" x1="${x - 3}" x2="${x + 3}" y1="${b + 3}" y2="${b - 3}"/><text x="${x - 2.5}" y="${(a + b) / 2}" text-anchor="middle" transform="rotate(-90 ${x - 2.5} ${(a + b) / 2})">${label}</text></g>`); };
  const xs = [...new Set([0, L, ...w.items.filter(i => ['base', 'tall', 'wall'].includes(i.k)).flatMap(i => [i.x0, i.x1])].map(x => Math.round(Math.max(0, Math.min(L, x)) * 10) / 10))].sort((a, b) => a - b);
  for (let i = 0; i < xs.length - 1; i++) hdim(xs[i], xs[i + 1], Y(0) + 14, cmTxt(xs[i + 1] - xs[i]));
  hdim(0, L, Y(0) + 28, cmTxt(L));
  const zs = new Set([0, H]);
  for (const i of w.items) { if (i.k === 'base') { zs.add(10); zs.add(round(i.h)); } if (i.k === 'wall') { zs.add(round(i.z0)); zs.add(round(i.z0 + i.h)); } if (i.k === 'tall') zs.add(round(i.h)); }
  for (const h of w.holes) { if (h.sill) zs.add(round(h.sill)); zs.add(round(h.head)); }
  const zl = [...zs].sort((a, b) => a - b);
  for (let i = 0; i < zl.length - 1; i++) vdim(zl[i], zl[i + 1], -16, cmTxt(zl[i + 1] - zl[i]));
  vdim(0, H, -32, cmTxt(H));
  const vb = [-ox, Y(H) - 10 - (vh - (H + 80)) / 2, vw, vh];
  return `<figure class="pp-elev"><figcaption><b>Vägg ${esc(w.letter)}</b> · ${cmTxt(L)} cm · sedd från rummet</figcaption>
    <svg viewBox="${vb.join(' ')}" width="${boxW}mm" height="${boxH - 6}mm" preserveAspectRatio="xMidYMid meet">${s}${dims.join('')}</svg></figure>`;
}
/** Fronts as rows (top to bottom); fronts in a row share its height and split its width. */
function frontGrid(list, x0, w, yTop, hTot, cls) {
  const rows = [];
  for (const f of list.filter(f => f.kind !== 'panel')) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(last.h - f.h) < 0.5 && last.wsum + f.w <= w + 1) { last.items.push(f); last.wsum += f.w; }
    else rows.push({h: f.h, items: [f], wsum: f.w});
  }
  const tot = rows.reduce((a, r) => a + r.h, 0) || 1, gap = 0.4;
  let y = yTop, s = '';
  for (const r of rows) {
    const rh = hTot * r.h / tot;
    let x = x0;
    for (const f of r.items) {
      const fw = w * f.w / r.wsum;
      s += `<rect class="${cls}${f.kind === 'glass' ? ' glass' : ''}" x="${x + gap}" y="${y + gap}" width="${fw - 2 * gap}" height="${rh - 2 * gap}"/>`;
      // handtag: lådor mitt upptill, dörrar nära öppningskanten (mitten för en ensam dörr)
      if (f.kind === 'drawer') s += `<line class="ev-handle" x1="${x + fw / 2 - Math.min(10, fw / 4)}" x2="${x + fw / 2 + Math.min(10, fw / 4)}" y1="${y + Math.min(5, rh / 4)}" y2="${y + Math.min(5, rh / 4)}"/>`;
      else { const hx = r.items.length === 2 ? (f === r.items[0] ? x + fw - 4 : x + 4) : x + fw - 4; s += `<line class="ev-handle" x1="${hx}" x2="${hx}" y1="${y + rh / 2 - Math.min(8, rh / 5)}" y2="${y + rh / 2 + Math.min(8, rh / 5)}"/>`; }
      x += fw;
    }
    y += rh;
  }
  return s;
}

// ---------- Produktlista ----------
function listPages(ctx, v, L, opts, aw, ah) {
  const {esc, kr} = ctx;
  const rowsPer = Math.max(10, Math.floor((ah - 26) / 6.2));
  const rows = [];
  let sec = null;
  for (const l of L.lines) {
    if (l.sec !== sec) { sec = l.sec; rows.push({head: sec}); }
    rows.push(l);
  }
  const pages = [];
  for (let i = 0; i < rows.length; i += rowsPer) {
    const part = rows.slice(i, i + rowsPer), last = i + rowsPer >= rows.length;
    pages.push({title: 'Produktlista', variant: v.name, html: `
      <table class="pp-list"><thead><tr><th class="q">Antal</th><th>Vad</th><th>Mått och färg</th>${opts.prices ? '<th class="n">Á-pris</th><th class="n">Summa</th>' : ''}</tr></thead><tbody>
      ${part.map(r => r.head ? `<tr class="sec"><td colspan="${opts.prices ? 5 : 3}">${esc(r.head)}</td></tr>`
        : `<tr><td class="q">${String(Math.round(r.qty * 100) / 100).replace('.', ',')}${r.unitLabel ? ' ' + r.unitLabel : ''}</td><td>${esc(r.name)}</td><td class="muted">${esc(r.detail || '')}</td>${opts.prices ? `<td class="n">${r.unit == null ? '–' : (r.approx && !r.mine ? 'ca ' : '') + kr(r.unit)}</td><td class="n">${r.sum == null ? '–' : kr(r.sum)}</td>` : ''}</tr>`).join('')}
      </tbody>${last && opts.prices ? `<tfoot><tr><td colspan="4">Totalt${L.missing ? ` (${L.missing} rader utan pris)` : ''}</td><td class="n">ca ${kr(L.total)}</td></tr></tfoot>` : ''}</table>
      ${last && opts.prices ? '<p class="pp-small">Priserna är ungefärliga, inklusive moms, och hämtades i december 2026. Med "ca" är priset uppskattat. Kontrollera hos tillverkaren innan du beställer.</p>' : ''}`});
  }
  return pages;
}
