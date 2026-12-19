// Pieces of the header shared with Probe's design: Chopper's mark, the service switcher ("waffle"),
// the light/dark toggle and the mode tabs' icons.
const CLEAVER = 'M4.5 4H15a1 1 0 0 1 1 1v10.5a1.5 1.5 0 0 1-1.5 1.5H5a3 3 0 0 1-3-3V6.5A2.5 2.5 0 0 1 4.5 4Zm8 2.1a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8ZM16 8.2h5a1.5 1.5 0 0 1 1.5 1.5v1.6a1.5 1.5 0 0 1-1.5 1.5h-5Z';
// Probe's and Viztus' symbols, from Probe's lib/logo.ts.
const PROBE_SYMBOL = ["M113.726 79.163V78.7141C113.726 78.2182 113.32 77.8162 112.819 77.8162H62.0367C58.5309 77.8162 55.6888 80.6301 55.6888 84.1012C55.6888 87.5723 58.5309 90.3861 62.0367 90.3861H102.391C108.651 90.3861 113.726 85.3614 113.726 79.163ZM136.397 21.7007C136.397 15.5023 131.322 10.4775 125.062 10.4775H44.3534C38.0931 10.4775 33.018 15.5023 33.018 21.7007V22.1496C33.018 22.6455 33.424 23.0474 33.9249 23.0474H102.391C114.16 23.0474 123.701 32.494 123.701 44.1469V67.0421C123.701 67.5379 124.107 67.9399 124.608 67.9399H125.062C131.322 67.9399 136.397 62.9151 136.397 56.7168V21.7007ZM10.3472 131.44C10.3472 134.911 13.1892 137.725 16.6951 137.725C20.2009 137.725 23.0429 134.911 23.0429 131.44V33.8216C23.0429 33.3258 22.6369 32.9238 22.136 32.9238H21.6826C15.4223 32.9238 10.3472 37.9485 10.3472 44.1469V131.44ZM146.372 56.7168C146.372 68.3697 136.831 77.8162 125.062 77.8162H124.608C124.107 77.8162 123.701 78.2182 123.701 78.7141V79.163C123.701 90.8159 114.16 100.262 102.391 100.262H62.0367C53.0217 100.262 45.7137 93.0268 45.7137 84.1012C45.7137 75.1756 53.0217 67.9399 62.0367 67.9399H112.819C113.32 67.9399 113.726 67.5379 113.726 67.0421V44.1469C113.726 37.9485 108.651 32.9238 102.391 32.9238H33.9249C33.424 32.9238 33.018 33.3258 33.018 33.8216V131.44C33.018 140.366 25.71 147.601 16.6951 147.601C7.68012 147.601 0.37207 140.366 0.37207 131.44L0.37207 44.1469C0.372082 32.494 9.91314 23.0474 21.6826 23.0474H22.136C22.6369 23.0474 23.0429 22.6455 23.0429 22.1496V21.7007C23.0429 10.0478 32.5839 0.601198 44.3534 0.601196H125.062C136.831 0.601194 146.372 10.0477 146.372 21.7007V56.7168Z"];
const VIZTUS_SYMBOL = "M123.7 0q19 0 37.2 5 18 5 34.6 13.5 16.5 8.7 31.3 20.7 7.6 6.3 14.7 13c7.4 7 7.4 18.6 0 25.7q-7 6.7-14.6 12.9-14.6 11.8-31.3 20.5c-14.1 7.5-31 3.2-42.3-8L138 88.2q-2.4-2.5-5.5-4c-5.6-2.7-12.3-2.7-18 0L100 91.5c-1.7.9-3.6-1-2.7-2.7l7.2-14.6c2.8-5.6 2.8-12.2 0-17.9q-1.5-3-4-5.4L89.3 39.4c-4.5-4.5-12.2-4-15 1.7Q68.9 52 68.8 64.8c0 30.2 24.6 54.7 54.8 54.7q5 0 9.6-.8c8.4-1.5 17.6-.2 23.6 5.8.6.6.3 1.5-.5 1.7q-16 3.8-32.6 3.8-19 0-37.2-5-18-5-34.6-13.5-16.5-8.7-31.4-20.6-8-6.3-15-13.2c-7.3-7-7.2-18.4 0-25.3q7.2-6.9 15-13.2 14.7-12 31.3-20.5c14.1-7.4 31.1-3.2 42.4 8l16.1 16.1q2.3 2.3 5 3.6c5.3 2.6 11.4 2.6 16.6 0l15.4-7.5c1.7-.9 3.5 1 2.7 2.7l-7.5 15.3c-2.6 5.2-2.6 11.3 0 16.5q1.3 2.9 3.6 5l11.9 12c4.6 4.5 12.2 4 15-1.7q5.4-10.9 5.5-23.9c0-30.2-24.6-54.7-54.9-54.7q-5 0-10 1c-8.2 1.4-17.1.2-23-5.7-.6-.5-.3-1.4.4-1.6q16-4 32.7-3.8";
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const svg = (d, cls = '') => `<svg viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd" aria-hidden="true"${cls ? ` class="${cls}"` : ''}><path d="${d}"/></svg>`;
/** The cleaver on its orange tile (or just the cleaver). */
export const chopperMark = (bare = false) => bare ? svg(CLEAVER) : `<span class="z-waffle-mark chopper" aria-hidden="true">${svg(CLEAVER)}</span>`;

export function waffle(s) {
  const items = [
    {key: 'probe', name: 'Probe', text: 'Statistik för webbplatser och visningar', href: s.links.probe, show: s.services.probe, mark: `<svg viewBox="0 0 147 148" fill="currentColor" aria-hidden="true">${PROBE_SYMBOL.map(d => `<path d="${d}"/>`).join('')}</svg>`},
    {key: 'intus', name: 'Viztus Studio', text: 'Skapa och hantera virtuella visningar', href: s.links.viztus, show: s.services.viztus, mark: `<svg viewBox="0 0 247 130" fill="currentColor" aria-hidden="true"><path d="${VIZTUS_SYMBOL}"/></svg>`},
    {key: 'chopper', name: 'Chopper', text: 'Planera kök: rum, skåp och 3D', href: './', show: true, mark: svg(CLEAVER)},
  ].filter(x => x.show);
  return `<details class="z-waffle" id="waffle">
    <summary aria-label="Byt tjänst" title="Byt tjänst"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" fill="currentColor">${[3, 9, 15].flatMap(y => [3, 9, 15].map(x => `<circle cx="${x}" cy="${y}" r="1.7"/>`)).join('')}</svg></summary>
    <div class="z-waffle-menu" role="menu">
      <div class="z-menu-label">Nassaus tjänster</div>
      ${items.map(x => `<a href="${esc(x.href)}" role="menuitem"${x.key === 'chopper' ? ' aria-current="true"' : ''}><span class="z-waffle-mark ${x.key}">${x.mark}</span><span><b>${x.name}</b><small class="muted">${x.text}</small></span></a>`).join('')}
    </div>
  </details>`;
}

export const themeButton = () => `<button class="z-toggle" type="button" data-theme-toggle aria-label="Byt mellan ljust och mörkt läge"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.25" stroke="currentColor" stroke-width="1.5"/><path d="M8 1.75a6.25 6.25 0 0 1 0 12.5z" fill="currentColor"/></svg></button>`;

export const ICONS = {
  room: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2 2.5h12v11H8.5v-3.5M2 2.5v11h4"/></svg>',
  plan: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="2" y="2" width="12" height="12" rx="1.5"/><path d="M2 6h12M6 6v8"/></svg>',
  '3d': '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.75 14 5v6l-6 3.25L2 11V5Z"/><path d="M2 5l6 3.25L14 5M8 8.25v6"/></svg>',
  undo: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M5.5 4 2.5 7l3 3"/><path d="M2.5 7H10a3.5 3.5 0 0 1 0 7H7"/></svg>',
  redo: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="m10.5 4 3 3-3 3"/><path d="M13.5 7H6a3.5 3.5 0 0 0 0 7h3"/></svg>',
  people: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="6" cy="5.5" r="2.5"/><path d="M1.5 13.5a4.5 4.5 0 0 1 9 0M11 3.2a2.5 2.5 0 0 1 0 4.6M12.5 9.5a4.5 4.5 0 0 1 2 4"/></svg>',
};

// Close menus on a click outside them or on Escape; the theme toggle works on any page.
document.addEventListener('click', e => {
  document.querySelectorAll('details.z-waffle[open], details.z-scope[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; });
  const t = e.target.closest && e.target.closest('[data-theme-toggle]');
  if (t) { e.preventDefault(); window.chopperTheme?.toggle(); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') document.querySelectorAll('details.z-waffle[open], details.z-scope[open]').forEach(d => { d.open = false; });
});
