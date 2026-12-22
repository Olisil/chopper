// "Företag": companies are kept in Probe and shared across Nassau's services. Here you make one, see its
// people and, as owner or Pro, invite people as Pro (edit) or Basic (view). The owner changes roles.
// Logo, connected Probe projects and Viztus Studio are handled on the company's page in Probe.
import { listOrgs, createOrg, orgDetail, inviteToOrg, setOrgRole, removeFromOrg, withdrawOrgInvite } from '../lib/services.ts';

const ROLE = {owner: 'Ägare', pro: 'Pro', basic: 'Basic'};
const ROLE_HINT = {owner: 'ändrar allt och ändrar roller', pro: 'ändrar företagets kök och bjuder in', basic: 'tittar på företagets kök'};
const fmt = t => t ? new Date(t).toLocaleDateString('sv-SE', {day: 'numeric', month: 'short', year: 'numeric'}) : '';
const initial = s => (s || '?').slice(0, 1).toUpperCase();

/**
 * @param ctx {openModal, toast, esc, services, onChange(orgs), current}  onChange gets the fresh list after
 *   a change to which companies you are in; current is the company to open first (or null for the list).
 */
export async function orgsDialog(ctx) {
  const {openModal, toast, esc} = ctx;
  openModal('Företag', '<p class="hint">Hämtar…</p>', [['Stäng', null]]);
  const m = document.getElementById('modal');
  m.classList.add('wide');
  m.addEventListener('close', () => m.classList.remove('wide'), {once: true});
  const body = () => m.querySelector('.mbody');
  const title = t => { const h = m.querySelector('h2, .mtitle'); if (h) h.textContent = t; };
  const probeLink = id => ctx.services?.links?.companies ? `${ctx.services.links.companies}${id ? `?org=${encodeURIComponent(id)}` : ''}` : null;
  const changed = async () => { try { const o = await listOrgs(); ctx.onChange?.(o); return o; } catch { return null; } };

  const mark = o => `<span class="ch-org-mark" style="${o.color ? `background:${esc(o.color)}` : ''}">${o.logo ? `<img src="${esc(o.logo)}" alt="">` : esc(initial(o.name))}</span>`;

  async function showList() {
    title('Företag');
    let orgs;
    try { orgs = await listOrgs(); } catch (e) { body().innerHTML = `<p class="info">Företagen kunde inte hämtas (${esc(e.message)}).</p>`; return; }
    body().innerHTML = `
      <p class="hint">Ett företag delas mellan Nassaus tjänster. Alla i företaget ser dess kök i Chopper. Ägaren och Pro ändrar, Basic tittar. Samma företag finns i Probe och Viztus Studio.</p>
      ${orgs.length ? `<ul class="plist people">${orgs.map(o => `<li>${mark(o)}<span class="grow"><b>${esc(o.name)}</b><small class="muted">${ROLE[o.role]}${o.members ? ` · ${o.members} ${o.members === 1 ? 'person' : 'personer'}` : ''}${o.archived ? ' · borttaget' : ''}</small></span><button class="z-tool" data-org="${esc(o.id)}">Öppna</button></li>`).join('')}</ul>` : '<p class="hint">Du är inte med i något företag än.</p>'}
      <h3>Nytt företag</h3>
      <div class="ch-invite"><input class="z-input" id="o-name" placeholder="Företagets namn" aria-label="Företagets namn" maxlength="80"><input type="color" id="o-color" value="#2F3C33" aria-label="Profilfärg" class="ch-color"><button class="z-btn z-btn-primary z-btn-sm" type="button" data-create>Skapa</button></div>`;
  }

  async function showOrg(id) {
    let d;
    try { d = await orgDetail(id); } catch (e) { toast(e.message); return showList(); }
    draw(d);
  }
  function draw(d) {
    const o = d.org, me = ctx.services?.user?.id, canInvite = d.role === 'owner' || d.role === 'pro';
    title(o.name);
    const roleCell = p => d.role === 'owner' && p.role !== 'owner'
      ? `<select data-role="${esc(p.user_id)}" aria-label="Roll för ${esc(p.name || p.email || '')}"><option value="pro"${p.role === 'pro' ? ' selected' : ''}>Pro (ändra)</option><option value="basic"${p.role === 'basic' ? ' selected' : ''}>Basic (titta)</option><option value="owner">Gör till ägare…</option></select>`
      : `<span class="z-chip">${ROLE[p.role]}</span>`;
    const canRemove = p => p.user_id !== me && p.role !== 'owner' && (d.role === 'owner' || (d.role === 'pro' && p.role === 'basic'));
    const link = probeLink(o.id);
    body().innerHTML = `
      <p><button class="linkish" type="button" data-back>← Alla företag</button></p>
      <p class="hint">Du är <b>${ROLE[d.role]}</b> i ${esc(o.name)}: du ${ROLE_HINT[d.role]}.${o.archived ? ' Företaget är borttaget; bara du ser det. Ta tillbaka det i Probe.' : ''}</p>
      ${canInvite && !o.archived ? `<div class="ch-invite org">
        <input class="z-input" type="email" id="o-email" placeholder="namn@foretag.se" aria-label="E-postadress">
        <select id="o-role" aria-label="Roll"><option value="pro">Pro – ändrar</option><option value="basic">Basic – tittar</option></select>
        <label class="ch-check"><input type="checkbox" id="o-chopper" checked> Med Chopper</label>
        <button class="z-btn z-btn-primary z-btn-sm" type="button" data-invite>Bjud in</button></div>
        <p class="hint">Den inbjudna loggar in med samma e-postadress och kommer då med i företaget. Med Chopper får den också tillgång till Chopper, om den inte redan har det.</p>` : ''}
      <h3>I företaget</h3>
      <ul class="plist people">${d.members.map(p => `<li>
        ${p.image_url ? `<img src="${esc(p.image_url)}" alt="" width="28" height="28">` : `<span class="ch-initial">${esc(initial(p.name || p.email))}</span>`}
        <span class="grow"><b>${esc(p.name || p.email || p.user_id)}${p.user_id === me ? ' (du)' : ''}</b><small class="muted">${esc(p.email || '')}</small></span>
        ${roleCell(p)}
        ${canRemove(p) ? `<button class="z-tool" data-remove="${esc(p.user_id)}">Ta bort</button>` : ''}</li>`).join('')}</ul>
      ${d.invites.length ? `<h3>Inbjudna, har inte loggat in än</h3><ul class="plist people">${d.invites.map(i => `<li><span class="ch-initial">@</span><span class="grow"><b>${esc(i.email)}</b><small class="muted">${ROLE[i.role]} · inbjuden ${fmt(i.created)}${(i.services || '').includes('chopper') ? ' · med Chopper' : ''}</small></span>${canInvite ? `<button class="z-tool" data-withdraw="${esc(i.id)}">Dra tillbaka</button>` : ''}</li>`).join('')}</ul>` : ''}
      <div class="row ch-org-foot">${d.role !== 'owner' ? '<button class="z-btn z-btn-secondary z-btn-sm" type="button" data-leave>Lämna företaget</button>' : '<span class="hint">För att lämna gör du först någon annan till ägare.</span>'}
        ${link ? `<a class="z-btn z-btn-secondary z-btn-sm" href="${esc(link)}" target="_blank" rel="noopener">Logotyp, Probe-projekt och Viztus i Probe</a>` : ''}</div>`;
    body().dataset.org = o.id;
  }

  const run = async (f, ok, after) => {
    try { const d = await f(); if (d && d.members) draw(d); if (ok) toast(typeof ok === 'function' ? ok(d) : ok); if (after) await after(d); }
    catch (e) { toast(e.message); }
  };
  const orgId = () => body().dataset.org;

  body().addEventListener('click', e => {
    const t = e.target.closest('button, [data-org]'); if (!t) return;
    if (t.dataset.org) return showOrg(t.dataset.org);
    if (t.hasAttribute('data-back')) { delete body().dataset.org; return showList(); }
    if (t.hasAttribute('data-create')) {
      const name = body().querySelector('#o-name').value.trim();
      if (name.length < 2) return toast('Skriv företagets namn');
      return run(() => createOrg(name, body().querySelector('#o-color').value), `${name} är skapat`, async r => { await changed(); showOrg(r.id); });
    }
    if (t.hasAttribute('data-invite')) {
      const el = body().querySelector('#o-email'), email = el.value.trim();
      if (!email || !el.checkValidity()) return toast('Skriv en e-postadress');
      return run(() => inviteToOrg(orgId(), email, body().querySelector('#o-role').value, body().querySelector('#o-chopper').checked), d => d.granted ? `${email} är med i företaget` : `${email} är inbjuden`);
    }
    if (t.dataset.remove) return run(() => removeFromOrg(orgId(), t.dataset.remove), 'Borttagen');
    if (t.dataset.withdraw) return run(() => withdrawOrgInvite(orgId(), t.dataset.withdraw), 'Inbjudan är tillbakadragen');
    if (t.dataset.handover) return run(() => setOrgRole(orgId(), t.dataset.handover, 'owner'), 'Företaget är överlämnat', changed);
    if (t.hasAttribute('data-cancel')) return showOrg(orgId());
    if (t.hasAttribute('data-leave')) {
      const me = ctx.services?.user?.id;
      return run(() => removeFromOrg(orgId(), me), 'Du har lämnat företaget', async () => { await changed(); delete body().dataset.org; showList(); });
    }
  });
  body().addEventListener('change', e => {
    const s = e.target.closest('[data-role]'); if (!s) return;
    if (s.value === 'owner') { // att lämna över företaget bekräftas först
      body().querySelector('.ch-handover')?.remove();
      s.closest('li').insertAdjacentHTML('afterend', `<li class="ch-handover"><span class="grow">Lämna över företaget? Personen blir ägare och du blir Pro.</span><button class="z-btn z-btn-primary z-btn-sm" type="button" data-handover="${esc(s.dataset.role)}">Lämna över</button><button class="z-tool" type="button" data-cancel>Avbryt</button></li>`);
      return;
    }
    run(() => setOrgRole(orgId(), s.dataset.role, s.value), 'Rollen är ändrad');
  });
  body().addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    if (e.target.id === 'o-email') { e.preventDefault(); body().querySelector('[data-invite]')?.click(); }
    if (e.target.id === 'o-name') { e.preventDefault(); body().querySelector('[data-create]')?.click(); }
  });
  if (ctx.current) await showOrg(ctx.current); else await showList();
}
