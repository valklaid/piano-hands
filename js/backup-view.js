// Saving everything to a file and bringing it back: the two buttons in Settings and the window that asks who is who.
// go: { save() -> Promise(false when it wasn't saved), here() -> [{ id, name, saved }], read(file) -> what Backup.read gives, bring(file, choices) -> Promise(number of songs that didn't fit) }
{
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
function settings(box, go) {
  const note = el('p', { className: 'hint', id: 'backupnote', role: 'status' }), file = el('input', { type: 'file', id: 'backupfile', accept: '.json,application/json', hidden: true });
  const out = el('button', { id: 'backupsave', textContent: 'Save to a file', onclick: async () => { out.disabled = true; note.textContent = 'Making the file…'; let ok; try { ok = await go.save(); } catch (e) { console.error(e); ok = false; } out.disabled = false; note.textContent = ok === false ? 'The file was not saved. Press the button to try again.' : 'Saved. Keep the file somewhere safe, not only on this device.'; } });
  const back = el('button', { id: 'backupback', textContent: 'Bring back from a file', onclick: () => file.click() });
  file.onchange = async () => { const f = file.files[0]; file.value = ''; if (!f) return; back.disabled = true; note.textContent = 'Reading the file…'; let got; try { got = await go.read(f); } catch (e) { console.error(e); got = { error: 'This file could not be read.' }; } back.disabled = false; note.textContent = got.error || ''; if (!got.error) ask(got, go, back); };
  box.append(el('div', { className: 'group backup' }, el('h3', {}, 'Your progress in a file', el('small', { textContent: 'Everyone’s progress and all added songs' })), el('div', { className: 'pair' }, out, back), file, note));
}
// One line for each person in the file. Nothing changes before the last button is pressed.
function ask(got, go, from) {
  const here = go.here(), free = People.MAX - here.length, picks = [], d = el('dialog', { id: 'backupbox', className: 'askbox' }); d.setAttribute('aria-labelledby', 'backuptitle');
  const say = el('p', { className: 'hint', role: 'status' }), yes = el('button', { id: 'backupyes', className: 'lead', textContent: 'Bring back' });
  for (const p of got.people) {
    const s = el('select', { ariaLabel: p.name || 'Player 1' }); s.append(new Option('Add as a new person', 'new'), ...here.map(h => new Option(`Join with ${h.name}`, h.id)), new Option('Leave out', ''));
    s.value = Backup.suggest(p, here, picks.map(([, s]) => s.value)); picks.push([p, s]); s.onchange = check;
  }
  function check() { const fresh = picks.filter(([, s]) => s.value === 'new').length, joined = picks.map(([, s]) => s.value).filter(v => v && v !== 'new'), twice = new Set(joined).size < joined.length; yes.disabled = fresh > free || twice;
    say.textContent = fresh > free ? `There is room for ${People.MAX} people. Join someone, or leave someone out.` : twice ? 'Join each person with someone else.' : joined.length ? 'Joining keeps the best of both. No stars or finished parts are lost.' : ''; }
  const when = new Date(got.made), date = Number.isNaN(+when) ? '' : when.toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  const close = () => d.close(); d.onclose = () => { d.remove(); from?.focus?.(); };
  yes.onclick = async () => { yes.disabled = true; say.textContent = 'Bringing everything back…'; let r; try { r = await go.bring(got, picks.map(([p, s]) => [p, s.value])); } catch (e) { console.error(e); r = { error: true }; } if (r?.error) { check(); say.textContent = 'This device has no room left, so some of it was not brought back. What you had is still here.'; } };
  d.append(...[el('div', { className: 'top' }, el('h2', { id: 'backuptitle', textContent: 'Who is in this file?' }), date && el('p', { textContent: `Saved on ${date}` })),
    el('div', { className: 'rows' }, ...picks.map(([p, s]) => { const b = el('b', { textContent: p.name || 'Player 1' }); b.setAttribute('translate', 'no'); return el('label', {}, b, s); })),
    got.songs.length && el('p', { textContent: got.songs.length === 1 ? '1 added song comes back too.' : `${got.songs.length} added songs come back too.` }), got.bad && el('p', { textContent: got.bad === 1 ? '1 song in the file is damaged and is left out.' : `${got.bad} songs in the file are damaged and are left out.` }),
    say, el('div', { className: 'act' }, el('button', { textContent: 'Cancel', onclick: close }), yes)].filter(Boolean));
  document.body.append(d); check(); d.showModal();
}
globalThis.BackupView = { settings };
}
