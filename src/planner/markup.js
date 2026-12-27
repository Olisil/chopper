// The planner: a Probe-style header (service switcher, kitchen menu, modes, save, people, account),
// a toolbar for variants and undo, and the catalogue, drawing and properties below.
import { waffle, chopperLogo, chopperMark, themeButton, ICONS } from './shell.js';

export const MARKUP = (services) => `
<div id="ch" class="ch" data-mode="2d">
  <header class="z-app-header ch-header">
    ${waffle(services)}
    <a class="z-logo ch-logo" href="./" aria-label="Chopper">${chopperLogo(30)}<span class="ch-logo-mark">${chopperMark(true)}</span><span class="ch-tag">by Nassau</span></a>
    <div class="z-divider" aria-hidden="true"></div>
    <details class="z-scope project" id="proj-scope">
      <summary><span class="ch-proj-ico" aria-hidden="true">${ICONS.plan}</span><span id="proj-org" class="ch-org" hidden></span><span id="proj-name"></span></summary>
      <div class="z-scope-menu" role="menu" id="proj-menu"></div>
    </details>
    <nav class="z-tabs" aria-label="Läge">
      <button class="z-tab" data-view="room" aria-pressed="false" title="Rum">${ICONS.room}<span class="z-tab-label">Rum</span></button>
      <button class="z-tab" data-view="2d" aria-pressed="true" title="Plan">${ICONS.plan}<span class="z-tab-label">Plan</span></button>
      <button class="z-tab" data-view="3d" aria-pressed="false" title="3D och rendering">${ICONS['3d']}<span class="z-tab-label">3D och rendering</span></button>
    </nav>
    <div class="z-spacer"></div>
    <span id="save-state" class="save-state"></span>
    <button class="z-btn z-btn-secondary z-btn-sm" id="print" title="Skriv ut eller spara som PDF (Ctrl+P)">Skriv ut</button>
    <button class="z-btn z-btn-secondary z-btn-sm" id="share">Dela</button>
    <button class="z-btn z-btn-primary z-btn-sm" id="save" title="Spara (Ctrl+S)">Spara</button>
    <a class="z-chip" href="vr/" title="Nassau VR: dina kök och Viztus-visningar i ett VR-headset"><span class="z-chip-label">VR</span></a>
    ${services.services.chopper === 'admin' ? `<button class="z-chip z-admin-link" id="people" title="Vem som har tillgång till Chopper">${ICONS.people}<span class="z-chip-label">Personer</span></button>` : ''}
    ${themeButton()}
    <div id="user-btn" class="ch-user"></div>
  </header>
  <div class="ch-toolbar">
    <label class="ch-var"><span>Variant</span><select id="var-sel" aria-label="Variant"></select></label>
    <button class="z-tool" id="var-edit" title="Namn, kommentar, ta bort">Ändra</button>
    <button class="z-tool" id="var-add" title="Ny variant">+ Ny variant</button>
    <span class="ch-sep" aria-hidden="true"></span>
    <button class="z-tool icon" id="undo" title="Ångra (Ctrl+Z)" aria-label="Ångra">${ICONS.undo}</button>
    <button class="z-tool icon" id="redo" title="Gör om (Ctrl+Shift+Z)" aria-label="Gör om">${ICONS.redo}</button>
    <span class="ch-sep" aria-hidden="true"></span>
    <span id="var-note" class="ch-note"></span>
    <button class="z-chip ch-cost" id="cost" title="Kostnad och inköpslista" aria-expanded="false"></button>
  </div>
  <div id="buylist" class="buylist" hidden role="dialog" aria-label="Inköpslista"></div>
  <main class="ch-main">
    <aside id="cat" class="ch-panel" aria-label="Katalog">
      <div class="only-plan">
        <input id="cat-q" class="z-input" type="search" placeholder="Sök i katalogen" aria-label="Sök i katalogen">
        <div id="cat-f" class="cat-f"></div>
        <div id="cat-list"></div>
      </div>
      <div class="only-room" id="roomtools"></div>
    </aside>
    <section id="stage">
      <svg id="plan" role="img" aria-label="Planritning av köket">
        <defs><pattern id="stairs" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="var(--stair)"/><line x1="0" x2="10" y1="0" y2="0" stroke="var(--line2)" stroke-width=".5"/></pattern></defs>
        <g id="g-room"></g><g id="g-items"></g><g id="g-sun"></g><g id="g-marks"></g><g id="g-edit"></g><g id="g-handles"></g><g id="g-meas"></g>
      </svg>
      <div class="tools">
        <button class="z-tool" id="fit">Visa köket</button>
        <button class="z-tool only-plan" id="t-measure" title="Mät avstånd i planen (M)">Mät</button>
        <button class="z-tool only-plan" id="t-mclear" hidden title="Ta bort alla mått i varianten">Rensa mått</button>
        <label class="only-plan"><input type="checkbox" id="t-upper" checked> Väggskåp</label><label class="only-plan"><input type="checkbox" id="t-lights" checked> Belysning</label>
        <label class="only-plan"><input type="checkbox" id="t-tri" checked> Arbetstriangel</label>
        <label><input type="checkbox" id="t-sun"> Ljusstudie</label>
      </div>
      <div class="sunbar" id="sunbar" hidden></div>
      <div class="compass" id="compass" title="Norr. Dra i nålen för att vrida, Skift för steg om 15°." role="slider" aria-label="Riktning mot norr" tabindex="0">
        <svg viewBox="-50 -50 100 100" aria-hidden="true">
          <circle r="46" class="c-ring"/>
          ${[0, 90, 180, 270].map(a => `<line class="c-tick" x1="0" y1="-46" x2="0" y2="-38" transform="rotate(${a})"/>`).join('')}
          <g id="compass-needle"><path class="c-n" d="M0 -40 L8 0 L-8 0Z"/><path class="c-s" d="M0 40 L8 0 L-8 0Z"/><circle r="3.5" class="c-hub"/><text y="-44" class="c-label" text-anchor="middle">N</text></g>
        </svg>
        <output id="compass-o"></output>
      </div>
      <div class="scale">Mått i cm · scrolla för att zooma · dra i ytan för att flytta vyn</div>
      <div id="view3d">
        <div class="v3bar">
          <div id="cams"></div>
          <div>
            <label class="inl" title="Solen vid vald månad och klocktid, för köket ort och norrpil"><input type="checkbox" id="pt-sun"> Ljusstudie</label>
            <button type="button" class="z-tool" id="pt-vr" hidden title="Gå in i köket med ett VR-headset (till exempel Meta Quest)">VR</button>
            <select id="pt-light" aria-label="Ljus"><option value="dag">Dagsljus</option><option value="mulet">Mulet</option><option value="kvall">Kväll, taklampor</option></select>
            <select id="pt-q" aria-label="Kvalitet"><option value="fast">Snabb</option><option value="normal" selected>Normal</option><option value="hog">Hög</option></select>
            <label title="Exponering" class="inl">Ljushet <input id="pt-exp" type="range" min="0.5" max="2" step="0.05" value="1"></label>
            <label class="inl"><input type="checkbox" id="pt-dn" checked> Brusreducering</label>
            <button class="z-btn z-btn-primary z-btn-sm" id="pt-go">Rendera</button>
            <button class="z-btn z-btn-secondary z-btn-sm" id="pt-save">Spara bild</button>
            <span class="gpu" id="v3-gpu"></span>
          </div>
        </div>
        <div id="v3-status"></div>
        <div class="v3hint"><span>Klicka på en lucka eller låda för att öppna den. Ett markerat objekt dras för att flytta, de blå kulorna ändrar storlek. <kbd>Skift</kbd>-klick markerar flera.</span><button class="z-tool" id="v3-fronts">Öppna alla luckor</button></div>
      </div>
    </section>
    <aside id="side" class="ch-panel" aria-label="Egenskaper och kontroller">
      <div class="only-plan">
        <h2>Markerat</h2>
        <div id="props"></div>
        <h2 class="chk-h"><button type="button" id="chk-toggle" class="chk-toggle" aria-expanded="true" aria-controls="chk-body"><svg class="chev" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>Kontroller</button><span id="chk-sum" class="chk-sum"></span></h2>
        <div id="chk-body"><ul id="chk-list"></ul><button type="button" class="z-tool chk-more" id="chk-more" hidden></button></div>
        <h2>Variant</h2>
        <div id="stats"></div>
        <h2>Stil</h2>
        <div id="style"></div>
      </div>
      <div class="only-room" id="roomprops"></div>
    </aside>
  </main>
  <dialog id="modal"></dialog>
  <div id="toast" role="status"></div>
</div>`;
