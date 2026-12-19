// "Personer": who may use Chopper, for admins. The list and the invitations live in Probe, the hub for
// Nassau's services, so the same people admin covers Chopper wherever it is opened.
import { listPeople, invitePerson, setRole, removePerson, withdrawInvite } from '../lib/services.ts';

const fmt = t => t ? new Date(t).toLocaleDateString('sv-SE', {day: 'numeric', month: 'short', year: 'numeric'}) : '';

export async function peopleDialog({openModal, toast, esc}) {
  openModal('Personer med tillgång till Chopper', '<p class="hint">Hämtar…</p>', [['Stäng', null]]);
  const m = document.getElementById('modal');
  m.classList.add('wide');
  m.addEventListener('close', () => m.classList.remove('wide'), {once: true});
  const body = () => m.querySelector('.mbody');
  const draw = data => {
    const role = (r, id, locked) => locked ? `<span class="z-chip">${r === 'admin' ? 'Administratör' : 'Medlem'}</span>`
      : `<select data-role="${esc(id)}" aria-label="Roll"><option value="member"${r === 'member' ? ' selected' : ''}>Medlem</option><option value="admin"${r === 'admin' ? ' selected' : ''}>Administratör</option></select>`;
    body().innerHTML = `
      <div class="ch-invite" id="p-invite">
        <input class="z-input" type="email" id="p-email" placeholder="namn@exempel.se" required aria-label="E-postadress">
        <select id="p-role" aria-label="Roll"><option value="member">Medlem</option><option value="admin">Administratör</option></select>
        <button class="z-btn z-btn-primary z-btn-sm" type="button" data-invite>Bjud in</button>
      </div>
      <p class="hint">Den inbjudna loggar in med samma e-postadress, med Google eller en kod via e-post, och får då tillgång. Administratörer kan bjuda in och ta bort andra.</p>
      <h3>Har tillgång</h3>
      <ul class="plist people">${data.members.map(p => `<li>
        ${p.image_url ? `<img src="${esc(p.image_url)}" alt="" width="28" height="28">` : `<span class="ch-initial">${esc((p.name || p.email || '?').slice(0, 1).toUpperCase())}</span>`}
        <span class="grow"><b>${esc(p.name || p.email || p.user_id)}</b><small class="muted">${esc(p.email || '')}${p.owner ? ' · tjänsteägare' : ''}</small></span>
        ${role(p.role, p.user_id, p.owner)}
        ${p.owner ? '' : `<button class="z-tool" data-remove="${esc(p.user_id)}" aria-label="Ta bort ${esc(p.name || p.email || '')}">Ta bort</button>`}
      </li>`).join('')}</ul>
      ${data.invites.length ? `<h3>Inbjudna, har inte loggat in än</h3><ul class="plist people">${data.invites.map(i => `<li>
        <span class="ch-initial">@</span><span class="grow"><b>${esc(i.email)}</b><small class="muted">${i.role === 'admin' ? 'Administratör' : 'Medlem'} · inbjuden ${fmt(i.created)}</small></span>
        <button class="z-tool" data-withdraw="${esc(i.id)}">Dra tillbaka</button></li>`).join('')}</ul>` : ''}`;
  };
  const run = async (f, ok) => {
    try { const d = await f(); draw(d); if (ok) toast(typeof ok === 'function' ? ok(d) : ok); }
    catch (e) { toast(e.message); }
  };
  await run(listPeople);
  const invite = () => {
    const el = body().querySelector('#p-email'), email = el.value.trim(), r = body().querySelector('#p-role').value;
    if (!el.checkValidity() || !email) return toast('Skriv en e-postadress');
    run(() => invitePerson(email, r), d => d.granted ? `${email} har fått tillgång` : `${email} är inbjuden`);
  };
  body().addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'p-email') { e.preventDefault(); invite(); } });
  body().addEventListener('change', e => { const s = e.target.closest('[data-role]'); if (s) run(() => setRole(s.dataset.role, s.value), 'Rollen är ändrad'); });
  body().addEventListener('click', e => {
    if (e.target.closest('[data-invite]')) return invite();
    const r = e.target.closest('[data-remove]'), w = e.target.closest('[data-withdraw]');
    if (r) run(() => removePerson(r.dataset.remove), 'Borttagen');
    if (w) run(() => withdrawInvite(w.dataset.withdraw), 'Inbjudan är tillbakadragen');
  });
}
