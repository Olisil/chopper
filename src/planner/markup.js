// The planner's own markup, inserted under the Nassau header.
export const MARKUP = `
<div id="ch" class="ch" data-mode="2d">
  <div class="ch-bar">
    <div class="ch-proj">
      <button class="btn btn-small" id="proj-btn" title="Öppna, skapa eller ta bort kök">Mina kök</button>
      <button class="proj-name" id="proj-name" title="Byt namn på köket"></button>
      <select id="var-sel" aria-label="Variant"></select>
      <button class="btn btn-small btn-quiet" id="var-edit" title="Namn, kommentar, ta bort">Ändra</button>
      <button class="btn btn-small btn-quiet" id="var-add" title="Ny variant">+ Variant</button>
      <span id="save-state" class="save-state"></span>
    </div>
    <div class="ch-actions">
      <button class="btn btn-small btn-quiet" id="undo" title="Ångra (Ctrl+Z)">Ångra</button>
      <button class="btn btn-small btn-quiet" id="redo" title="Gör om (Ctrl+Shift+Z)">Gör om</button>
      <button class="btn btn-small btn-secondary" id="save" title="Spara (Ctrl+S)">Spara</button>
      <button class="btn btn-small" id="share">Dela</button>
      <button class="btn btn-small btn-quiet" id="export" title="Spara köket som en fil">Exportera</button>
      <button class="btn btn-small btn-quiet" id="import" title="Läs in ett kök eller en variant från fil">Importera</button>
      <span class="segmented modes" role="group" aria-label="Läge">
        <button class="seg" data-view="room" aria-pressed="false">Rum</button><button class="seg" data-view="2d" aria-pressed="true">Plan</button><button class="seg" data-view="3d" aria-pressed="false" title="3D och fotorealistisk rendering">3D</button>
      </span>
    </div>
  </div>
  <main class="ch-main">
    <aside id="cat" class="ch-panel" aria-label="Katalog">
      <div class="only-plan">
        <input id="cat-q" class="input" type="search" placeholder="Sök i katalogen" aria-label="Sök i katalogen">
        <div id="cat-list"></div>
      </div>
      <div class="only-room" id="roomtools"></div>
    </aside>
    <section id="stage">
      <svg id="plan" role="img" aria-label="Planritning av köket">
        <defs><pattern id="stairs" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="var(--stair)"/><line x1="0" x2="10" y1="0" y2="0" stroke="var(--line2)" stroke-width=".5"/></pattern></defs>
        <g id="g-room"></g><g id="g-items"></g><g id="g-marks"></g><g id="g-edit"></g>
      </svg>
      <div class="tools">
        <button class="btn btn-small" id="fit">Visa köket</button>
        <label class="only-plan"><input type="checkbox" id="t-upper" checked> Väggskåp</label>
        <label class="only-plan"><input type="checkbox" id="t-tri" checked> Arbetstriangel</label>
      </div>
      <div class="scale">Mått i cm · scrolla för att zooma · dra i ytan för att flytta vyn</div>
      <div id="view3d">
        <div class="v3bar">
          <div id="cams"></div>
          <div>
            <select id="pt-light" aria-label="Ljus"><option value="dag">Dagsljus</option><option value="mulet">Mulet</option><option value="kvall">Kväll, taklampor</option></select>
            <select id="pt-q" aria-label="Kvalitet"><option value="fast">Snabb</option><option value="normal" selected>Normal</option><option value="hog">Hög</option></select>
            <label title="Exponering" class="inl">Ljushet <input id="pt-exp" type="range" min="0.5" max="2" step="0.05" value="1"></label>
            <label class="inl"><input type="checkbox" id="pt-dn" checked> Brusreducering</label>
            <button class="btn btn-small btn-primary" id="pt-go">Rendera</button>
            <button class="btn btn-small" id="pt-save">Spara bild</button>
          </div>
        </div>
        <div id="v3-status"></div>
      </div>
    </section>
    <aside id="side" class="ch-panel" aria-label="Egenskaper och kontroller">
      <div class="only-plan">
        <h2>Markerat</h2>
        <div id="props"></div>
        <h2>Kontroller <span id="chk-sum" class="pill"></span></h2>
        <ul id="chk-list"></ul>
        <h2>Variant</h2>
        <p id="var-note"></p>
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
