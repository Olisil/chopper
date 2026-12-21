// Fronts from IKEA and the makers who build fronts for IKEA METOD frames, with colours, materials and
// prices, and the price list for a whole plan (frames, drawers, fronts, hinges, worktop, handles).
//
// Prices are in SEK incl. VAT. A price with `approx: true` is an estimate (from another size, another
// country or a price example), not the maker's price for that front; everything is shown as "ca".
// Each maker has a source page to check against. A front's price is given for a 60 × 80 cm door and
// scaled by area for other sizes.
import { STYLE_OPTIONS } from './catalog.js';

export const MAKERS = {
  ikea: {name: 'IKEA', url: 'https://www.ikea.com/se/sv/cat/metod-luckor-ladfronter-23613/'},
  superfront: {name: 'Superfront', url: 'https://superfront.com/sv_se/shop/kok/ikea-metod/luckor-ladfronter', fee: {label: 'Egen kulör', sek: 0}},
  picky: {name: 'Picky Living', url: 'https://pickyliving.se/koksluckor', fee: {label: 'Egen kulör (per beställning)', sek: 1990}},
  bucks: {name: 'Bucks and Spurs', url: 'https://bucksandspurs.se/en/collections/kitchen-doors-ikea-frames', fee: {label: 'Valfri NCS-kulör (för alla fronter)', sek: 850}},
  fri: {name: 'Fri stil', url: ''},
};

// material: lack (lackad/målad), folie, tra (faner/massivt trä), rostfritt
// style: slat, shaker, shakersmal, spegel, spar, plank, linje, rutor, golden
const W = s => 'wood:' + s;
export const FRONTS = [
  {id: 'fri', maker: 'fri', name: 'Egen stil', material: 'valfri', style: null, p: 450, approx: true, info: 'Välj luckstil och färg fritt. Priset räknas som en lackad IKEA-lucka.', colors: []},

  // IKEA (pris för 60 × 80 cm dörr på ikea.se)
  {id: 'ikea-vallstena', maker: 'ikea', name: 'VALLSTENA', material: 'folie', style: 'slat', p: 289, colors: [['Vit', '#F1F0EC']]},
  {id: 'ikea-veddinge', maker: 'ikea', name: 'VEDDINGE', material: 'lack', style: 'slat', p: 439, colors: [['Vit', '#F2F1ED']]},
  {id: 'ikea-voxtorp', maker: 'ikea', name: 'VOXTORP', material: 'folie', style: 'slat', p: 650, approx: true, colors: [['Matt vit', '#ECEBE6', 'matt'], ['Högblank vit', '#F4F4F1', 'blank'], ['Ekmönster', W('oak')], ['Mörkgrå', '#4B4B49', 'matt'], ['Högblank beige', '#D8CDBB', 'blank']]},
  {id: 'ikea-axstad', maker: 'ikea', name: 'AXSTAD', material: 'folie', style: 'shakersmal', p: 460, approx: true, colors: [['Matt vit', '#EEEDE8', 'matt'], ['Grågrön', '#8E9A8B', 'matt'], ['Matt blå', '#3E5068', 'matt']]},
  {id: 'ikea-enkoping', maker: 'ikea', name: 'ENKÖPING', material: 'folie', style: 'shaker', p: 469, colors: [['Vit träeffekt', '#EFECE5'], ['Brun valnötseffekt', W('walnut')]]},
  {id: 'ikea-stensund', maker: 'ikea', name: 'STENSUND', material: 'folie', style: 'shakersmal', p: 529, colors: [['Vit', '#F0EFEA'], ['Ljusgrön', '#B9C6B0'], ['Beige', '#D9CDB8']]},
  {id: 'ikea-havstorp', maker: 'ikea', name: 'HAVSTORP', material: 'lack', style: 'shakersmal', p: 590, approx: true, colors: [['Beige', '#D7CBB6'], ['Djupgrön', '#33473C'], ['Brunbeige', '#9C8770']]},
  {id: 'ikea-bodbyn', maker: 'ikea', name: 'BODBYN', material: 'lack', style: 'spegel', p: 709, colors: [['Benvit', '#EDE8DC'], ['Grå', '#8F9290'], ['Svart', '#232323']]},
  {id: 'ikea-nickebo', maker: 'ikea', name: 'NICKEBO', material: 'lack', style: 'slat', p: 550, approx: true, colors: [['Matt grågrön', '#7F8C7C', 'matt'], ['Matt antracit', '#3B3C3D', 'matt']]},
  {id: 'ikea-upplov', maker: 'ikea', name: 'UPPLÖV', material: 'lack', style: 'slat', p: 550, approx: true, colors: [['Matt mörkbeige', '#A79680', 'matt'], ['Matt antracit', '#3A3B3C', 'matt']]},
  {id: 'ikea-askersund', maker: 'ikea', name: 'ASKERSUND', material: 'folie', style: 'slat', p: 450, approx: true, colors: [['Ljus askmönster', W('ash')], ['Mörkbrun askmönster', W('oakdark')]]},
  {id: 'ikea-ringhult', maker: 'ikea', name: 'RINGHULT', material: 'lack', style: 'slat', p: 550, approx: true, colors: [['Högblank vit', '#F5F5F2', 'blank'], ['Högblank ljusgrå', '#C9CAC7', 'blank']]},
  {id: 'ikea-kallarp', maker: 'ikea', name: 'KALLARP', material: 'lack', style: 'slat', p: 560, approx: true, colors: [['Högblank mörk turkos', '#2F5654', 'blank'], ['Högblank ljusgrå-beige', '#CFC7BB', 'blank']]},
  {id: 'ikea-lerhyttan', maker: 'ikea', name: 'LERHYTTAN', material: 'tra', style: 'shaker', p: 900, approx: true, colors: [['Svartbetsad', W('oakblack')], ['Ljusgrå', '#BDBDB8']]},
  {id: 'ikea-sinarp', maker: 'ikea', name: 'SINARP', material: 'tra', style: 'spar', p: 1000, approx: true, colors: [['Brun ekfaner', W('oakdark')]]},
  {id: 'ikea-forsbacka', maker: 'ikea', name: 'FORSBACKA', material: 'tra', style: 'plank', p: 950, approx: true, colors: [['Ek', W('oak')]]},
  {id: 'ikea-aspudden', maker: 'ikea', name: 'ASPUDDEN', material: 'folie', style: 'slat', p: 500, approx: true, colors: [['Ljusgrå', '#C6C5BF'], ['Mörk grågrön', '#4B5A50']]},
  {id: 'ikea-varsta', maker: 'ikea', name: 'VÅRSTA', material: 'rostfritt', style: 'slat', p: 1200, approx: true, colors: [['Rostfritt', 'steel']]},

  // Superfront (lackat eller askfaner; över 2000 kulörer)
  {id: 'sf-plain', maker: 'superfront', name: 'Plain', material: 'lack', style: 'slat', p: 1400, approx: true, custom: true, colors: [['Concrete', '#A7A39B'], ['Silent Greige', '#B9B0A3'], ['Ashton Grey', '#8D8E89'], ['Grannie Pink', '#E3C3BC'], ['Vit', '#F0EEE8'], ['Svart', '#1F1F1F']]},
  {id: 'sf-plain-wood', maker: 'superfront', name: 'Plain, trä', material: 'tra', style: 'slat', p: 2400, approx: true, colors: [['Biscotti', W('ash')], ['Alabaster', W('ashwhite')], ['Mörk ask', W('oakdark')]]},
  {id: 'sf-vertical', maker: 'superfront', name: 'Vertical', material: 'lack', style: 'spar', p: 1500, approx: true, custom: true, colors: [['Concrete', '#A7A39B'], ['Silent Greige', '#B9B0A3'], ['Ashton Grey', '#8D8E89'], ['Vit', '#F0EEE8']]},
  {id: 'sf-vertical-wood', maker: 'superfront', name: 'Vertical, trä', material: 'tra', style: 'spar', p: 2600, approx: true, colors: [['Biscotti', W('ash')], ['Alabaster', W('ashwhite')]]},
  {id: 'sf-harlequin', maker: 'superfront', name: 'Harlequin', material: 'lack', style: 'rutor', p: 1700, approx: true, custom: true, colors: [['Silent Greige', '#B9B0A3'], ['Concrete', '#A7A39B'], ['Grannie Pink', '#E3C3BC']]},
  {id: 'sf-geometric', maker: 'superfront', name: 'Geometric', material: 'lack', style: 'rutor', p: 1700, approx: true, custom: true, colors: [['Concrete', '#A7A39B'], ['Ashton Grey', '#8D8E89']]},
  {id: 'sf-golden', maker: 'superfront', name: 'Golden', material: 'lack', style: 'golden', p: 1600, approx: true, custom: true, colors: [['Ashton Grey', '#8D8E89'], ['Silent Greige', '#B9B0A3']]},
  {id: 'sf-passepartout', maker: 'superfront', name: 'Passepartout', material: 'lack', style: 'linje', p: 1600, approx: true, custom: true, colors: [['Silent Greige', '#B9B0A3'], ['Vit', '#F0EEE8'], ['Concrete', '#A7A39B']]},
  {id: 'sf-illusion', maker: 'superfront', name: 'Illusion', material: 'lack', style: 'linje', p: 1600, approx: true, custom: true, colors: [['Grannie Pink', '#E3C3BC'], ['Concrete', '#A7A39B']]},
  {id: 'sf-shaker', maker: 'superfront', name: 'Shaker, trä', material: 'tra', style: 'shaker', p: 2900, approx: true, custom: true, colors: [['Vit', '#EEEBE3'], ['Silent Greige', '#B9B0A3'], ['Mörkgrön', '#3D4B40'], ['Ask natur', W('ash')]]},

  // Picky Living (från-pris för 60 × 80 cm på pickyliving.se; egen kulör kostar 1 990 kr per beställning)
  {id: 'pl-plain', maker: 'picky', name: 'PLAIN (slät)', material: 'lack', style: 'slat', p: 1476, custom: true, colors: [['Peace Dove', '#CFC8BC'], ['Green Tea', '#B7BC9F'], ['Off Grey', '#BDB9B1'], ['Peanut', '#C9A77E'], ['Khaki', '#A59A78'], ['Rhino', '#7E7B76'], ['Green Mud', '#6B6A52'], ['Red Barn', '#7E3B30'], ['Blue Clay', '#6F8090'], ['Dark Forest', '#2F3C33'], ['Superior Blue', '#2E3A4F']]},
  {id: 'pl-frame55', maker: 'picky', name: 'FRAME 55 (ramlucka)', material: 'lack', style: 'shakersmal', p: 1811, custom: true, colors: [['Peace Dove', '#CFC8BC'], ['Green Tea', '#B7BC9F'], ['Off Grey', '#BDB9B1'], ['Khaki', '#A59A78'], ['Green Mud', '#6B6A52'], ['Dark Forest', '#2F3C33'], ['Superior Blue', '#2E3A4F']]},
  {id: 'pl-frame70', maker: 'picky', name: 'FRAME 70 (ramlucka)', material: 'lack', style: 'shaker', p: 1811, custom: true, colors: [['Peace Dove', '#CFC8BC'], ['Off Grey', '#BDB9B1'], ['Peanut', '#C9A77E'], ['Rhino', '#7E7B76'], ['Red Barn', '#7E3B30'], ['Blue Clay', '#6F8090'], ['Dark Forest', '#2F3C33']]},
  {id: 'pl-profile62', maker: 'picky', name: 'PROFILE 62', material: 'lack', style: 'spegel', p: 1811, approx: true, custom: true, colors: [['Peace Dove', '#CFC8BC'], ['Green Tea', '#B7BC9F'], ['Khaki', '#A59A78'], ['Dark Forest', '#2F3C33']]},
  {id: 'pl-wood', maker: 'picky', name: 'Trälucka', material: 'tra', style: 'slat', p: 1760, colors: [['Ek natur', W('oak')], ['Oak Mocca', W('oakdark')], ['Ek vitpigmenterad', W('oakwhite')]]},

  // Bucks and Spurs (pris för 60 × 80 cm bänkskåpslucka på bucksandspurs.se)
  {id: 'bs-flatoak', maker: 'bucks', name: 'Flat Oak', material: 'tra', style: 'slat', p: 2621, colors: [['Ek', W('oak')]]},
  {id: 'bs-flatoakbrown', maker: 'bucks', name: 'Flat Oak Brown', material: 'tra', style: 'slat', p: 2882, colors: [['Mörk ek', W('oakdark')]]},
  {id: 'bs-flatwalnut', maker: 'bucks', name: 'Flat Walnut', material: 'tra', style: 'slat', p: 3318, colors: [['Valnöt', W('walnut')]]},
  {id: 'bs-rawoakwhite', maker: 'bucks', name: 'Raw Oak White', material: 'tra', style: 'slat', p: 3528, colors: [['Ljus sågad ek', W('oakraw')]]},
  {id: 'bs-rawoakdark', maker: 'bucks', name: 'Raw Oak Dark', material: 'tra', style: 'slat', p: 3881, colors: [['Mörk sågad ek', W('oakdark')]]},
  {id: 'bs-plank', maker: 'bucks', name: 'Plank', material: 'tra', style: 'plank', p: 2900, approx: true, custom: true, colors: [['Svart', '#2B2B2A'], ['Grön', '#3F4E3E']]},
  {id: 'bs-color', maker: 'bucks', name: 'Color+ (målad ask)', material: 'lack', style: 'slat', p: 2700, approx: true, custom: true, colors: [['Summer Snow', '#EDEBE3'], ['Chalk', '#E4DFD3'], ['Unbleached', '#E8E0CC'], ['Lightness', '#DCD8CC'], ['Pale lime tree', '#C9CDB0'], ['Palmetto', '#6E7458'], ['Shape', '#8C8A80'], ['Natural Black', '#2A2A28']]},
];
export const FRONT = Object.fromEntries(FRONTS.map(f => [f.id, f]));
export const MATERIALS = {lack: 'Lackad / målad', folie: 'Folie', tra: 'Trä / faner', rostfritt: 'Rostfritt', valfri: 'Valfritt'};
export const STYLES = {slat: 'Slät', shaker: 'Shaker / ram', shakersmal: 'Smal ram', spegel: 'Spegeldörr', spar: 'Spårad', plank: 'Plankor', linje: 'Fräst linje', rutor: 'Mönster', golden: 'Gyllene snittet'};
export const styleGroup = s => ({slat: 'slat', shaker: 'ram', shakersmal: 'ram', spegel: 'ram', spar: 'spar', plank: 'spar', linje: 'monster', rutor: 'monster', golden: 'monster'}[s] || 'slat');

const optSpec = (group, key) => (STYLE_OPTIONS[group].find(o => o[0] === key) || STYLE_OPTIONS[group][0])[2];

/** The look of an item's fronts: maker's front, colour (a hex, a wood or steel), finish and style. */
export function resolveFront(it, style) {
  const own = it && it.fp;
  const prod = FRONT[(own ? it.fp : style.fp) || 'fri'] || FRONT.fri;
  let spec = null, name = '', fin = null;
  const pick = v => {
    if (!v) return null;
    if (v === 'egen') return style.frontColor || '#D9CFA6';
    if (v.startsWith('#') || v.startsWith('wood:') || v === 'steel') return v;
    return optSpec('front', v);
  };
  if (it?.color) spec = pick(it.color);
  else if (own && it.fp !== style.fp) spec = prod.colors[0]?.[1] || null;
  else if (prod.id !== 'fri') spec = pick(style.fcol) || prod.colors[0]?.[1];
  if (!spec) spec = pick(style.front) || '#EEEDE8';
  const known = prod.colors.find(c => c[1].toLowerCase() === spec.toLowerCase());
  if (known) { name = known[0]; fin = known[2] || null; }
  else {
    const pal = (style.palette || []).find(c => c.c.toLowerCase() === spec.toLowerCase());
    const opt = STYLE_OPTIONS.front.find(o => o[2] === spec);
    name = pal ? pal.n : opt ? opt[1] : spec.startsWith('#') ? spec.toUpperCase() : spec;
  }
  const fstyle = prod.style || it?.fstyle || style.frontstyle || 'slat';
  const finish = it?.fin || fin || style.finish || 'matt';
  return {prod, spec, name, finish, style: fstyle, custom: !known && prod.id !== 'fri' && !(prod.colors.length === 0)};
}
export const handleOf = (it, style) => it?.hs || style.handle;
export const worktopOf = (it, style) => it?.wt || style.worktop;

// ---------- Mått på fronterna ----------
const DRAWERS = {3: [20, 20, 40], 4: [20, 20, 20, 20], 5: [10, 10, 20, 20, 20], 2: [40, 40], wb: [20, 60]};
/** Fronts of one item as [{w, h, kind}] in cm: door, drawer, glass, panel (cover panel). */
export function frontSizes(it, def, Wf, Df, Hf) {
  const w = Wf(it), d = Df(it), h = Hf(it), k = def.kind, f = it.front || def.front, out = [];
  const doorsOf = (ww, hh, kind = 'door') => { if (ww <= 61) out.push({w: ww, h: hh, kind}); else out.push({w: ww / 2, h: hh, kind}, {w: ww / 2, h: hh, kind}); };
  const run = (ww, hh) => { const n = Math.max(1, Math.round(ww / 60)); for (let i = 0; i < n; i++) out.push({w: ww / n, h: hh, kind: 'door'}); };
  if (k === 'base') {
    if (f === 'drawers') for (const hh of DRAWERS[def.drawers || 3] || DRAWERS[3]) out.push({w, h: hh, kind: 'drawer'});
    else if (f === 'wiredoor') { out.push({w, h: 20, kind: 'drawer'}); out.push({w, h: 60, kind: 'door'}); }
    else if (f === 'pullout') out.push({w, h: 80, kind: 'drawer'});
    else if (f === 'run') run(w, 80);
    else if (f === 'dm' || f === 'winedoor' || f === 'blind') out.push({w, h: 80, kind: 'door'});
    else if (f === 'oven') out.push({w, h: 20, kind: 'drawer'});
    else if (['door', 'sink'].includes(f)) doorsOf(w, 80);
  } else if (k === 'wall') {
    const hh = Math.round(h);
    if (f === 'run') run(w, hh);
    else if (f === 'glass') doorsOf(w, hh, 'glass');
    else if (f === 'flap') out.push({w, h: hh, kind: 'door'});
    else if (f === 'door') doorsOf(w, hh);
  } else if (k === 'tall') {
    const T = Math.round(h - 10);
    if (f === 'oven2') { doorsOf(w, 60); doorsOf(w, Math.max(20, T - 158)); }
    else if (f === 'fridgefreezer') { doorsOf(w, 80); doorsOf(w, T - 80); }
    else if (f === 'appliance') { doorsOf(w, 80); doorsOf(w, Math.max(20, T - 138)); }
    else if (f === 'winedoor') { out.push({w, h: Math.min(178, T - 30), kind: 'door'}); doorsOf(w, T - Math.min(178, T - 30)); }
    else if (f === 'wineglass') doorsOf(w, T - Math.min(178, T - 30));
    else if (f === 'pullout') out.push({w, h: T, kind: 'drawer'});
    else if (f === 'tall') { doorsOf(w, Math.min(140, T - 20)); doorsOf(w, T - Math.min(140, T - 20)); }
  } else if (k === 'island') {
    const n = Math.max(1, Math.round(w / 60));
    for (let i = 0; i < n; i++) for (const hh of DRAWERS[3]) out.push({w: w / n, h: hh, kind: 'drawer'});
    out.push({w, h: 77, kind: 'panel'}, {w: d, h: 87, kind: 'panel'}, {w: d, h: 87, kind: 'panel'});
  }
  return out;
}

// ---------- Priser ----------
// IKEA METOD (stommar, lådor, gångjärn, ben). 60 × 60 × 80 och 60 × 37 × 80 är priserna på ikea.se;
// övriga är uppskattade utifrån dem.
const nearest = (tab, w) => { const ks = Object.keys(tab).map(Number); const k = ks.reduce((a, b) => Math.abs(b - w) < Math.abs(a - w) ? b : a, ks[0]); return tab[k]; };
const BASE60 = {20: 449, 30: 499, 40: 549, 60: 599, 80: 699};
const WALL40 = {20: 249, 30: 279, 40: 299, 60: 349, 80: 399};
const TALL200 = {20: 899, 30: 949, 40: 1049, 60: 1199};
export const IKEA_URL = 'https://www.ikea.com/se/sv/cat/metod-system-ka003/';
export const WORKTOP_PER_M = {kvarts: 4500, marmor: 7000, betong: 3800, ek: 1600, granit: 4200, stal: 5500};
export const HANDLE_EACH = {stal: 79, svart: 79, knopp_stal: 49, massing: 89, knopp_svart: 49, greppl: 120, inget: 99};
const HANDLE_NAME = Object.fromEntries(STYLE_OPTIONS.handle);
const WORKTOP_NAME = Object.fromEntries(STYLE_OPTIONS.worktop.map(o => [o[0], o[1]]));

/** Frame for a cabinet: {name, size, sek} or null. */
function carcassOf(it, def, w, d, h) {
  const k = def.kind;
  if (def.ikea === 'cornerbase') return {name: 'METOD bänkhörnskåp', size: '128×68×80', sek: 999, approx: true};
  if (def.ikea === 'cornerwall') return {name: 'METOD vägghörnskåp', size: '68×68×80', sek: 699, approx: true};
  if (k === 'base') {
    const dd = d < 50 ? 37 : 60, sek = d < 50 ? Math.round(nearest(BASE60, w) * 0.83) : nearest(BASE60, w);
    return {name: 'METOD bänkskåpsstomme', size: `${w}×${dd}×80`, sek, approx: !((w === 60 && (dd === 60 || dd === 37)))};
  }
  if (k === 'wall') {
    const hh = Math.round(h), f = hh <= 40 ? 1 : hh <= 60 ? 1.2 : hh <= 80 ? 1.4 : 1.6;
    return {name: 'METOD väggskåpsstomme', size: `${w}×${d < 45 ? 37 : 60}×${hh}`, sek: Math.round(nearest(WALL40, w) * f / 10) * 10 - 1, approx: true};
  }
  if (k === 'tall' && !['winefree', 'freefridge'].includes(def.front)) {
    const hh = Math.round(h - 10), f = hh >= 220 ? 1.1 : hh >= 200 ? 1 : hh >= 180 ? 0.92 : 0.78;
    return {name: 'METOD högskåpsstomme', size: `${w}×${d < 45 ? 37 : 60}×${hh}`, sek: Math.round(nearest(TALL200, w) * f / 10) * 10 - 1, approx: true};
  }
  return null;
}
const drawerSek = (w, hh) => Math.round((hh <= 10 ? 149 : hh <= 20 ? 199 : 279) * (w <= 40 ? 0.85 : w >= 80 ? 1.15 : 1));
/** Price of one front (SEK) for a w × h cm front of a given maker's front. */
export function frontSek(prod, w, h, kind = 'door') {
  const a = (w * h) / 4800, base = prod.p * (kind === 'panel' ? a * 0.85 : 0.25 + 0.75 * a);
  return Math.round(base * (kind === 'glass' ? 1.4 : 1) / 10) * 10;
}
/** Number of runs of cabinets (one carcass per ~60 cm) and their widths. */
const METOD_W = [80, 60, 40, 30, 20];
function splitRun(w) {
  const n = Math.max(1, Math.round(w / 60)), cw = w / n, std = METOD_W.reduce((a, b) => Math.abs(b - cw) < Math.abs(a - cw) ? b : a);
  return Array(n).fill(std);
}

/**
 * The shopping list for a plan: lines grouped by section, each {key, sec, name, detail, qty, unit, approx, src}.
 * `prices` are the user's own unit prices by line key, which replace the estimates.
 */
export function shoppingList(V, {defOf, W: Wf, D: Df, H: Hf, kindOf}) {
  const style = V.style, lines = new Map(), add = (sec, key, name, detail, unit, qty = 1, extra = {}) => {
    const k = sec + '|' + key, l = lines.get(k);
    if (l) l.qty += qty; else lines.set(k, {key: k, sec, name, detail, qty, unit, ...extra});
  };
  const fees = new Set();
  for (const it of V.items) {
    const def = defOf(it), k = def.kind;
    const w = Math.round(Wf(it)), d = Math.round(Df(it)), h = Hf(it);
    // stommar
    if (['base', 'wall', 'tall'].includes(k)) {
      const f = it.front || def.front;
      const widths = f === 'run' ? splitRun(w) : [w];
      for (const cw of widths) {
        const c = carcassOf(it, def, cw, d, h);
        if (c) add('IKEA METOD', 'stomme:' + c.name + c.size, c.name, c.size + ' cm', c.sek, 1, {approx: c.approx, src: IKEA_URL});
      }
      if (k !== 'wall' && !['winefree', 'freefridge'].includes(f)) add('IKEA METOD', 'ben', 'METOD ben och sockel', 'per skåp', 69, widths.length, {approx: true, src: IKEA_URL});
      if (k === 'wall') add('IKEA METOD', 'upphang', 'METOD upphängningsskena', 'per skåp', 49, 1, {approx: true, src: IKEA_URL});
    }
    if (k === 'island') {
      for (const cw of splitRun(w)) add('IKEA METOD', 'stomme:ö' + cw, 'METOD bänkskåpsstomme (ö)', `${cw}×60×80 cm`, nearest(BASE60, cw), 1, {approx: cw !== 60, src: IKEA_URL});
      add('IKEA METOD', 'ben', 'METOD ben och sockel', 'per skåp', 69, splitRun(w).length, {approx: true, src: IKEA_URL});
    }
    // fronter, lådor och gångjärn
    const fr = resolveFront(it, style), list = frontSizes(it, def, Wf, Df, Hf);
    if (list.length) {
      const prod = fr.prod, mk = MAKERS[prod.maker];
      for (const f of list) {
        const fw = Math.round(f.w), fh = Math.round(f.h), kindName = {door: 'Dörr', drawer: 'Lådfront', glass: 'Glasdörr', panel: 'Täcksida'}[f.kind];
        const label = prod.id === 'fri' ? `${kindName}, egen stil` : `${kindName} ${prod.name}`;
        add('Fronter · ' + (prod.id === 'fri' ? 'Fri stil' : mk.name), `front:${prod.id}:${f.kind}:${fw}x${fh}:${fr.spec}`, label, `${fw}×${fh} cm · ${fr.name}${fr.custom ? ' (egen kulör)' : ''}`, frontSek(prod, fw, fh, f.kind), 1, {approx: !!prod.approx || fw !== 60 || fh !== 80, src: mk.url});
        if (f.kind === 'drawer') add('IKEA METOD', `lada:${fw}:${fh}`, 'MAXIMERA låda', `${fw} cm bred, för ${fh} cm front`, drawerSek(fw, fh), 1, {approx: true, src: IKEA_URL});
        if (f.kind === 'door' || f.kind === 'glass') add('IKEA METOD', 'gangjarn', 'UTRUSTA gångjärn med dämpare', '2 per dörr', 120, fh > 140 ? 1.5 : 1, {approx: true, src: IKEA_URL});
        if (f.kind !== 'panel') {
          const hs = handleOf(it, style);
          add('Handtag', 'handtag:' + hs, HANDLE_NAME[hs] || hs, hs === 'inget' ? 'tryck-öppnare' : 'styck', HANDLE_EACH[hs] ?? 79, 1, {approx: true});
        }
      }
      if (fr.custom && MAKERS[prod.maker]?.fee?.sek) fees.add(prod.maker);
    }
    // bänkskiva
    if (['base', 'island', 'top'].includes(k)) {
      const wt = worktopOf(it, style), m = (k === 'island' ? w + 2 : w) / 100, deep = d > 70 ? ' (djup ' + d + ' cm)' : '';
      add('Bänkskiva', 'skiva:' + wt + (d > 70 ? ':' + d : ''), 'Bänkskiva, ' + (WORKTOP_NAME[wt] || wt).toLowerCase(), 'löpmeter' + deep, Math.round((WORKTOP_PER_M[wt] ?? 3000) * Math.max(1, d / 62)), Math.round(m * 100) / 100, {approx: true, unitLabel: 'm'});
    }
    // vitvaror, apparater och möbler: eget pris
    if (['hob', 'sink', 'hood', 'appliance', 'table', 'chair', 'stool', 'bench', 'plant', 'tabletop', 'shelf', 'shelfwall', 'radiator'].includes(k)
      || ['dm', 'oven', 'oven2', 'fridgefreezer', 'wineglass', 'winedoor', 'winefree', 'freefridge'].includes(def.front) || (def.tags || []).includes('fridge')) {
      const sec = ['table', 'chair', 'stool', 'bench', 'plant', 'tabletop', 'shelf', 'shelfwall'].includes(k) ? 'Möbler och växter' : 'Vitvaror och apparater';
      add(sec, 'item:' + def.key + (k === 'table' || k === 'bench' ? ':' + w + 'x' + d : ''), def.name, k === 'table' || k === 'bench' ? `${w}×${d} cm` : '', null, 1);
    }
  }
  for (const m of fees) add('Fronter · ' + MAKERS[m].name, 'fee:' + m, MAKERS[m].fee.label, 'engångskostnad', MAKERS[m].fee.sek, 1, {src: MAKERS[m].url});
  const own = style.prices || {};
  const out = [...lines.values()].map(l => {
    const mine = own[l.key];
    const unit = mine != null ? mine : l.unit;
    return {...l, unit, mine: mine != null, sum: unit == null ? null : Math.round(unit * l.qty)};
  });
  const order = s => s.startsWith('IKEA') ? 0 : s.startsWith('Fronter') ? 1 : s === 'Handtag' ? 2 : s === 'Bänkskiva' ? 3 : s.startsWith('Vitvaror') ? 4 : 5;
  out.sort((a, b) => order(a.sec) - order(b.sec) || a.sec.localeCompare(b.sec, 'sv') || a.name.localeCompare(b.name, 'sv') || a.detail.localeCompare(b.detail, 'sv', {numeric: true}));
  const total = out.reduce((s, l) => s + (l.sum || 0), 0), missing = out.filter(l => l.sum == null).length;
  return {lines: out, total, missing};
}
export const kr = n => n == null ? '–' : Math.round(n).toLocaleString('sv-SE') + ' kr';
