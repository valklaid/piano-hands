// The Songs place: one search box, filters, hearts and the song cards. app.js calls SongList.draw(box, info, go).
// info: { songs, saved, started(s), doneIn(s), partDone(s, n) }. go: { open(id), upload(), remove(id), rename(id, name), edit(id), again(id), unhide(), like(id) }.
{
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const TYPES = ['Nursery rhyme', 'Folk and hymns', 'Classical', 'Carol', 'Your music'], typeOf = s => s.type || 'Your music';
const SHOW = [['all', 'All'], ['new', 'New'], ['going', 'Started'], ['done', 'Learned'], ['liked', 'Favourites']];
const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20S4 15 4 9.300A4.300 4.300 0 0112 7a4.300 4.300 0 018 2.300C20 15 12 20 12 20z"/></svg>';

/* ---------- finding ---------- */
const plain = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[đ]/g, 'd').replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const hearted = (saved, s) => !!saved?.likes?.[s.id];
function stateOf(s, saved) { const n = Lesson.partsDone(saved, s); return n === s.parts.length && Object.keys(saved.songs[s.id] || {}).length ? 'done' : saved.at[s.id] || Object.keys(saved.songs[s.id] || {}).length ? 'going' : 'new'; }
// query: { text, level, type, show }. Every word must be found in the title, composer or type. Empty choices mean "any".
function find(songs, { text = '', level = '', type = '', show = 'all' } = {}, saved = { songs: {}, at: {}, likes: {} }) {
  const words = plain(text).split(' ').filter(Boolean);
  return songs.filter(s => !s.warmup && !saved.hidden?.[s.id] && (!level || s.level === level) && (!type || typeOf(s) === type) && (show === 'all' || (show === 'liked' ? hearted(saved, s) : stateOf(s, saved) === show))
    && (!words.length || (hay => words.every(w => hay.includes(w)))(plain(`${s.title} ${s.named || ''} ${s.by || ''} ${typeOf(s)}`))));
}

/* ---------- drawing ---------- */
const query = { text: '', level: '', type: '', show: 'all' }; let open = false, editing = '', draft = null; // kept while the page is open. open: the filters are showing. editing: the upload whose name is being changed. draft: what was typed so far
const DOTS = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></g></svg>';

// The first notes of the tune, drawn small on a staff: every song gets its own picture.
const covers = new WeakMap(); // by song, so typing in the search box doesn't draw them again
function cover(s) {
  if (covers.has(s)) return covers.get(s); const tune = Lesson.steps(s.whole, 'right').slice(0, 9).map(x => x.notes.reduce((a, b) => b.midi > a.midi ? b : a)), gap = 200 / Math.max(1, tune.length - 1);
  const row = m => Math.floor(m / 12) * 7 + [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6][m % 12], low = tune.map(n => row(n.midi)), mid = (Math.min(...low) + Math.max(...low)) / 2, base = 38 + 7 * Math.round((mid - 41) / 7); // 38 is the middle line plus or minus whole octaves, so high and low tunes both fit
  const lines = [0, 1, 2, 3, 4].map(k => `<path d="M0 ${26 + k * 9}H240" class="ln"/>`).join('');
  const notes = tune.map((n, i) => { const x = 18 + i * gap, y = Math.max(12, Math.min(76, 44 - (low[i] - base - 3) * 4.5)), up = y > 44, open = n.d >= 2; return `<ellipse cx="${x.toFixed(1)}" cy="${y}" rx="6" ry="4.500" transform="rotate(-18 ${x.toFixed(1)} ${y})" class="${open ? 'op' : 'fu'}"/>${n.d < 4 ? `<path d="M${(x + (up ? 5.4 : -5.4)).toFixed(1)} ${y}v${up ? -26 : 26}" class="st"/>` : ''}`; }).join('');
  const out = `<svg viewBox="0 0 240 88" preserveAspectRatio="xMinYMid slice" aria-hidden="true">${lines}${notes}</svg>`; covers.set(s, out); return out;
}
// What a song's card says: its level and length, then how far the learner got.
function facts(s, info) {
  const n = info.doneIn(s), count = s.parts.length;
  const guess = s.mine && globalThis.Uploads?.speedOf(s.id); return { level: s.level, long: Lesson.lengthText(s), bpm: `${Lesson.bpmAt(s.whole, 0, 1)} BPM${guess && !guess.set ? '?' : ''}`, far: s.partial ? `${s.partial[0]} of ${s.partial[1]} lines read` : s.unsure ? `${s.unsure} to check` : n === count ? info.due === s.id ? 'Time to play it again' : 'Learned' : n ? `${n} of ${count} parts` : info.started(s) ? 'Started' : '' };
}
function card(s, info, go, redo) {
  if (editing === s.id) return edit(s, go, redo);
  const f = facts(s, info), n = s.parts.length, part = n ? s.parts.filter((_, p) => info.partDone(s, p)).length / n : 0;
  const paper = el('span', { className: 'cover', ariaHidden: 'true' }), bar = el('i', { className: 'far' }); paper.innerHTML = cover(s); bar.style.setProperty('--far', part); paper.append(bar);
  const b = el('button', { className: 'song', value: s.id, onclick: () => { if (held()) return; go.open(s.id); } }, paper, el('strong', { textContent: s.title }), el('span', { className: 'facts' }, el('span', { textContent: `${f.level}, ${f.long}, ${f.bpm}` }), f.far && el('span', { className: 'got', textContent: f.far })), info.saved.stars[s.id] && Rewards.badge(info.saved.stars[s.id]));
  const on = hearted(info.saved, s), like = el('button', { id: `like-${s.id}`, className: 'like', ariaLabel: `Favourite: ${s.title}`, title: 'Favourite', onclick: () => go.like(s.id) }); like.innerHTML = HEART; like.setAttribute('aria-pressed', on);
  const more = (x, y) => menu(s, go, redo, b, x, y, info), pen = s.mine && el('button', { id: `edit-${s.id}`, className: 'pen', ariaLabel: `Edit or delete ${s.title}`, title: 'Edit or delete', onclick: () => { const r = pen.getBoundingClientRect(); more(r.right, r.bottom); } }); if (pen) { pen.innerHTML = DOTS; pen.setAttribute('aria-haspopup', 'menu'); }
  hold(b, more);
  return el('div', { className: s.mine ? 'item mine' : 'item' }, b, el('div', { className: 'corner' }, pen, like));
}
/* ---------- the menu on a song: hold it, press the right mouse button, or press the menu key ---------- */
let last = -Infinity; const held = () => performance.now() - last < 700; // letting go after holding must not open the song
function hold(b, open) {
  let timer = 0, from = null; const off = () => { clearTimeout(timer); timer = 0; b.classList.remove('held'); };
  b.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button) return; from = [e.clientX, e.clientY]; off(); b.classList.add('held'); timer = setTimeout(() => { timer = 0; off(); last = Infinity; const done = () => { last = performance.now(); removeEventListener('pointerup', done, true); removeEventListener('pointercancel', done, true); }; addEventListener('pointerup', done, true); addEventListener('pointercancel', done, true); navigator.vibrate?.(12); open(...from); }, 500); });
  b.addEventListener('pointermove', e => { if (timer && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 10) off(); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, off);
  b.addEventListener('contextmenu', e => { e.preventDefault(); if (last === Infinity || shown) return; off(); const r = b.getBoundingClientRect(), key = !e.clientX && !e.clientY; open(key ? r.left + 20 : e.clientX, key ? r.top + 40 : e.clientY); });
}
let shown = null; // the menu that is open
function menu(s, go, redo, from, x, y, info) {
  shown?.close(); const name = `songmenu`, item = (text, icon, run, cls = '') => { const b = el('button', { className: cls, textContent: text, onclick: e => run(e.currentTarget) }); b.setAttribute('role', 'menuitem'); b.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>`); return b; };
  const back = () => (document.querySelector(`.song[value="${s.id}"]`) || from).focus?.({ preventScroll: true }), then = run => () => { box.close(); run(); };
  const bin = item('Delete', '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/>', b => { if (b.classList.contains('sure')) { box.close(); go.remove(s.id); document.getElementById('find')?.focus({ preventScroll: true }); return; } b.classList.add('sure'); b.lastChild.textContent = s.mine ? 'Really delete? Press again' : 'Take it off the list? Press again'; place(); }, 'gone');
  const box = el('dialog', { id: name, ariaLabel: `${s.title}: what to do` }, el('p', { textContent: s.title }), el('div', { role: 'menu' },
    item('Edit name', '<path d="M4 20l1-4L16.500 4.500l3 3L8 19z"/>', then(() => { editing = s.id; draft = null; redo(); const f = document.getElementById('newname'); f?.focus(); f?.select(); })),
    item('Edit sheet', '<path d="M9 18V6l10-2v12"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="16.500" cy="16" r="2.500"/>', then(() => go.edit(s.id))),
    s.mine && globalThis.Uploads?.canAgain(s.id) && item('Fix unsure parts', '<path d="M20 11a8 8 0 10-2 6M20 5v6h-6"/>', then(() => go.fix(s.id))),
    !s.warmup && !s.demo && item(info.saved.ready?.[s.id] ? 'Change the date' : 'Be ready by a date', '<path d="M5 6h14v14H5zM5 10h14M9 3.500v4M15 3.500v4"/>', then(() => go.date(s.id))),
    !s.demo && item('Practise without a piano', '<path d="M8 3.500h8v17H8zM11 17.500h2"/>', then(() => go.bus(s.id))), !s.warmup && item('Print', '<path d="M7 8V3.500h10V8M7 16H4V8h16v8h-3M7 13.500h10v7H7z"/>', then(() => go.print(s.id))), bin));
  const place = () => { const w = box.offsetWidth, h = box.offsetHeight; box.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, x - (x > innerWidth / 2 ? w : 0)))}px`; box.style.top = `${Math.max(8, Math.min(innerHeight - h - 8, y + 6))}px`; };
  box.onclose = () => { box.remove(); shown = null; }; box.addEventListener('cancel', () => setTimeout(back)); box.addEventListener('pointerdown', e => { if (e.target === box) { const r = box.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) { box.close(); back(); } } });
  box.addEventListener('keydown', e => { const l = [...box.querySelectorAll('button')], i = l.indexOf(document.activeElement), to = { ArrowDown: i + 1, ArrowUp: i - 1 + l.length, Home: 0, End: l.length - 1 }[e.key]; if (to !== undefined) { e.preventDefault(); l[to % l.length].focus(); } });
  document.body.append(box); shown = box; box.showModal(); place(); box.querySelector('button').focus();
}
function edit(s, go, redo) {
  const name = el('input', { id: 'newname', value: draft ?? s.title, maxLength: 80, autocomplete: 'off', ariaLabel: 'Song name', placeholder: s.mine ? '' : 'Empty brings its own name back', oninput: () => { draft = name.value; } }), close = () => { editing = ''; redo(); (document.getElementById(`edit-${s.id}`) || document.querySelector(`.song[value="${s.id}"]`))?.focus({ preventScroll: true }); };
  const form = el('form', { className: 'item editing', onsubmit: e => { e.preventDefault(); const v = name.value.trim(); editing = ''; (v || !s.mine) && v !== s.title ? go.rename(s.id, v) : close(); }, onkeydown: e => { if (e.key === 'Escape') close(); } }, name, el('button', { className: 'lead', textContent: 'Save name' }), el('button', { type: 'button', textContent: 'Cancel', onclick: close }));
  return form;
}
function sections(list, info) {
  const mine = list.filter(s => s.mine), liked = list.filter(s => !s.mine && hearted(info.saved, s)), rest = list.filter(s => !s.mine && !hearted(info.saved, s));
  return [['My uploads', mine], ['Favourites', liked], ...Lesson.LEVELS.map(l => [l, rest.filter(s => s.level === l)])].filter(([, l]) => l.length);
}
function results(info, go, clear, redo) {
  const list = find(info.songs, query, info.saved), says = `${list.length} ${list.length === 1 ? 'song' : 'songs'}`;
  if (!list.length) return [says, el('div', { className: 'none' }, el('p', { textContent: query.text.trim() ? `No song matches "${query.text.trim()}".` : query.show === 'liked' && !query.level && !query.type ? 'No favourites yet. Tap a heart to add one.' : 'No song matches these choices.' }), el('button', { id: 'findall', textContent: 'Show every song', onclick: clear }))];
  const last = info.last && !info.last.warmup && !query.text.trim() && !query.level && !query.type && query.show === 'all' && info.last;
  return [says, last && el('button', { id: 'goon', className: 'lead', onclick: () => go.open(last.id) }, el('span', { className: 'cover', ariaHidden: 'true', innerHTML: cover(last) }), el('span', { className: 'words' }, el('strong', { textContent: `Continue ${last.title}` }), el('span', { textContent: info.resume }))),
    ...sections(list, info).map(([name, some]) => el('section', { className: 'group' }, el('h2', { textContent: name }), el('div', { className: 'cards' }, ...some.map(s => card(s, info, go, redo)))))].filter(Boolean);
}
function draw(box, info, go) {
  const was = box.contains(document.activeElement) ? document.activeElement : null, id = was?.id, caret = id === 'find' || id === 'newname' ? [was.selectionStart, was.selectionEnd, was.value] : null;
  const out = el('div', { id: 'found' }), count = el('p', { id: 'findcount', role: 'status' }), field = el('input', { id: 'find', type: 'search', value: query.text, placeholder: 'Song, composer or type', ariaLabel: 'Find a song', autocomplete: 'off', enterKeyHint: 'search' });
  const fill = () => { const [says, ...rest] = results(info, go, clear, fill); count.textContent = says; count.className = query.text.trim() || query.level || query.type || query.show !== 'all' ? '' : 'unseen'; out.replaceChildren(...rest); const gone = info.songs.filter(s => info.saved.hidden?.[s.id]).length, foot = document.getElementById('gonesongs') || box.querySelector('#gonesongs'); foot?.replaceChildren(...(gone ? [`You deleted ${gone} ${gone === 1 ? 'song' : 'songs'} that came with the app. `, el('button', { id: 'unhide', className: 'quiet', textContent: gone === 1 ? 'Bring it back' : 'Bring them back', onclick: go.unhide })] : [])); for (const [b, on] of picks) b.setAttribute('aria-pressed', on()); const n = !!query.level + !!query.type + (query.show !== 'all'); more.textContent = `Filter${n ? ` (${n})` : ''}`; };
  const picks = [], more = el('button', { id: 'findmore', onclick: () => { open = !open; more.setAttribute('aria-expanded', open); } }); more.setAttribute('aria-expanded', open);
  const set = (name, v) => { query[name] = v; fill(); }, clear = () => { Object.assign(query, { text: '', level: '', type: '', show: 'all' }); field.value = ''; fill(); field.focus(); };
  const pick = (name, label, opts) => el('div', { className: 'pick', role: 'group', ariaLabel: label }, ...opts.map(([v, text]) => { const b = el('button', { id: `${name}-${v || 'any'}`.replace(/ /g, '-').toLowerCase(), textContent: text, onclick: () => set(name, v) }); picks.push([b, () => query[name] === v]); return b; }));
  field.oninput = () => { set('text', field.value); if (box.getBoundingClientRect().top < 0) box.scrollIntoView({ block: 'start' }); };
  const have = TYPES.filter(t => info.songs.some(s => !s.warmup && typeOf(s) === t)); if (query.type && !have.includes(query.type)) query.type = '';
  box.replaceChildren(el('div', { className: 'finder', role: 'search' }, field, more, el('button', { id: 'goupload', textContent: 'Add sheet music', onclick: go.upload })),
    el('div', { id: 'filters' }, pick('show', 'Which songs', SHOW), pick('level', 'Level', [['', 'Any level'], ...Lesson.LEVELS.map(l => [l, l])]), pick('type', 'Type', [['', 'Any type'], ...have.map(t => [t, t])])), count, el('p', { id: 'holdtip', textContent: 'Hold a song to change its name, edit its sheet or delete it.' }), out, el('p', { id: 'gonesongs' }));
  fill(); const back = id && document.getElementById(id); if (back) { back.focus({ preventScroll: true }); if (caret) { back.value = caret[2]; back.setSelectionRange(caret[0], caret[1]); } }
  else if (/^like-/.test(id || '')) field.focus({ preventScroll: true }); // the heart was taken off while only favourites show
}
globalThis.SongList = { draw, card, cover, facts, find, sections, TYPES };
}
