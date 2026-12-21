import { describe, it, expect } from 'vitest';
// @ts-ignore plain JS modules
import { shoppingList, frontSek, FRONT, resolveFront } from '../src/planner/fronts.js';
// @ts-ignore
import { CAT } from '../src/planner/catalog.js';

const defOf = (it: any) => CAT[it.key];
const W = (it: any) => it.w ?? defOf(it).w, D = (it: any) => it.d ?? defOf(it).d, H = (it: any) => it.h ?? defOf(it).h;
const helpers = {defOf, W, D, H, kindOf: (it: any) => defOf(it).kind};
const style = {fp: 'ikea-veddinge', front: 'vit', frontstyle: 'slat', finish: 'matt', handle: 'stal', worktop: 'ek', floor: 'ek', splash: 'kakel', wall: 'vit'};

describe('inköpslistan', () => {
  it('räknar stomme, lådor, fronter och handtag för ett lådskåp', () => {
    const L = shoppingList({items: [{key: 'm_b_d3', x: 0, y: 0, rot: 0}], style}, helpers);
    const by = (s: string) => L.lines.filter((l: any) => l.name.includes(s));
    expect(by('bänkskåpsstomme')[0]).toMatchObject({unit: 599, qty: 1, approx: false});
    expect(by('MAXIMERA').reduce((n: number, l: any) => n + l.qty, 0)).toBe(3);
    expect(by('Lådfront VEDDINGE').reduce((n: number, l: any) => n + l.qty, 0)).toBe(3);
    expect(by('Stång').reduce((n: number, l: any) => n + l.qty, 0)).toBe(3);
    expect(L.total).toBeGreaterThan(1500);
  });
  it('en 60 × 80 dörr kostar tillverkarens pris och egna priser ersätter uppskattningen', () => {
    expect(frontSek(FRONT['bs-flatoak'], 60, 80)).toBe(2620);
    const it0 = {key: 'm_b_door', x: 0, y: 0, rot: 0};
    const L = shoppingList({items: [it0], style}, helpers);
    const key = L.lines.find((l: any) => l.name.includes('bänkskåpsstomme')).key;
    const L2 = shoppingList({items: [it0], style: {...style, prices: {[key]: 100}}}, helpers);
    expect(L2.total).toBe(L.total - 599 + 100);
  });
  it('ett objekt kan ha egen tillverkare och färg', () => {
    const r = resolveFront({key: 'm_b_door', fp: 'pl-plain', color: '#2F3C33'}, style);
    expect(r.prod.id).toBe('pl-plain'); expect(r.name).toBe('Dark Forest'); expect(r.style).toBe('slat');
    const k = resolveFront({key: 'm_b_door'}, style);
    expect(k.prod.id).toBe('ikea-veddinge'); expect(k.spec).toBe('#F2F1ED');
  });
});
