// The Songs place: one search box, filters, hearts and the song cards. app.js calls SongList.draw(box, info, go).
// info: { songs, saved, started(s), doneIn(s), partDone(s, n) }. go: { open(id), upload(), remove(id), rename(id, name), like(id) }.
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
  return songs.filter(s => !s.warmup && (!level || s.level === level) && (!type || typeOf(s) === type) && (show === 'all' || (show === 'liked' ? hearted(saved, s) : stateOf(s, saved) === show))
    && (!words.length || (hay => words.every(w => hay.includes(w)))(plain(`${s.title} ${s.named || ''} ${s.by || ''} ${typeOf(s)}`))));
}

/* ---------- drawing ---------- */
const query = { text: '', level: '', type: '', show: 'all' }; let open = false, editing = '', draft = null; // kept while the page is open. open: the filters are showing. editing: the upload whose name is being changed. draft: what was typed so far
const DOTS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4L16.500 4.500l3 3L8 19z"/></svg>';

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
  const guess = s.mine && globalThis.Uploads?.speedOf(s.id); return { level: s.level, long: Lesson.lengthText(s), bpm: `${Lesson.bpmAt(s.whole, 0, 1)} BPM${guess && !guess.set ? '?' : ''}`, far: s.partial ? `${s.partial[0]} of ${s.partial[1]} lines read` : s.unsure ? `${s.unsure} to check` : n === count ? 'Learned' : n ? `${n} of ${count} parts` : info.started(s) ? 'Started' : '' };
}
function card(s, info, go, redo) {
  if (editing === s.id) return edit(s, go, redo);
  const f = facts(s, info), n = s.parts.length, part = n ? s.parts.filter((_, p) => info.partDone(s, p)).length / n : 0;
  const paper = el('span', { className: 'cover', ariaHidden: 'true' }), bar = el('i', { className: 'far' }); paper.innerHTML = cover(s); bar.style.setProperty('--far', part); paper.append(bar);
  const b = el('button', { className: 'song', value: s.id, onclick: () => go.open(s.id) }, paper, el('strong', { textContent: s.title }), el('span', { className: 'facts' }, el('span', { textContent: `${f.level}, ${f.long}, ${f.bpm}` }), f.far && el('span', { className: 'got', textContent: f.far })), info.saved.stars[s.id] && Rewards.badge(info.saved.stars[s.id]));
  const on = hearted(info.saved, s), like = el('button', { id: `like-${s.id}`, className: 'like', ariaLabel: `Favourite: ${s.title}`, title: 'Favourite', onclick: () => go.like(s.id) }); like.innerHTML = HEART; like.setAttribute('aria-pressed', on);
  const pen = s.mine && el('button', { id: `edit-${s.id}`, className: 'pen', ariaLabel: `Rename or remove ${s.title}`, title: 'Rename or remove', onclick: () => { editing = s.id; draft = null; redo(); const box = document.getElementById('newname'); box?.focus(); box?.select(); } }); if (pen) pen.innerHTML = DOTS;
  return el('div', { className: s.mine ? 'item mine' : 'item' }, b, el('div', { className: 'corner' }, pen, like));
}
function edit(s, go, redo) {
  const name = el('input', { id: 'newname', value: draft ?? s.title, maxLength: 80, autocomplete: 'off', ariaLabel: 'Song name', oninput: () => { draft = name.value; } }), close = () => { editing = ''; redo(); document.getElementById(`edit-${s.id}`)?.focus({ preventScroll: true }); };
  const bin = el('button', { type: 'button', className: 'gone', textContent: 'Remove', onblur: () => { bin.classList.remove('sure'); bin.textContent = 'Remove'; }, onclick: () => { if (bin.classList.contains('sure')) { editing = ''; return go.remove(s.id); } bin.classList.add('sure'); bin.textContent = 'Really remove?'; } }); // asks once more on the same button
  const form = el('form', { className: 'item editing', onsubmit: e => { e.preventDefault(); const v = name.value.trim(); editing = ''; v && v !== s.title ? go.rename(s.id, v) : close(); }, onkeydown: e => { if (e.key === 'Escape') close(); } }, name, el('button', { className: 'lead', textContent: 'Save name' }), bin, el('button', { type: 'button', textContent: 'Cancel', onclick: close }));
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
  const fill = () => { const [says, ...rest] = results(info, go, clear, fill); count.textContent = says; count.className = query.text.trim() || query.level || query.type || query.show !== 'all' ? '' : 'unseen'; out.replaceChildren(...rest); for (const [b, on] of picks) b.setAttribute('aria-pressed', on()); const n = !!query.level + !!query.type + (query.show !== 'all'); more.textContent = `Filter${n ? ` (${n})` : ''}`; };
  const picks = [], more = el('button', { id: 'findmore', onclick: () => { open = !open; more.setAttribute('aria-expanded', open); } }); more.setAttribute('aria-expanded', open);
  const set = (name, v) => { query[name] = v; fill(); }, clear = () => { Object.assign(query, { text: '', level: '', type: '', show: 'all' }); field.value = ''; fill(); field.focus(); };
  const pick = (name, label, opts) => el('div', { className: 'pick', role: 'group', ariaLabel: label }, ...opts.map(([v, text]) => { const b = el('button', { id: `${name}-${v || 'any'}`.replace(/ /g, '-').toLowerCase(), textContent: text, onclick: () => set(name, v) }); picks.push([b, () => query[name] === v]); return b; }));
  field.oninput = () => { set('text', field.value); if (box.getBoundingClientRect().top < 0) box.scrollIntoView({ block: 'start' }); };
  const have = TYPES.filter(t => info.songs.some(s => !s.warmup && typeOf(s) === t)); if (query.type && !have.includes(query.type)) query.type = '';
  box.replaceChildren(el('div', { className: 'finder', role: 'search' }, field, more, el('button', { id: 'goupload', textContent: 'Add sheet music', onclick: go.upload })),
    el('div', { id: 'filters' }, pick('show', 'Which songs', SHOW), pick('level', 'Level', [['', 'Any level'], ...Lesson.LEVELS.map(l => [l, l])]), pick('type', 'Type', [['', 'Any type'], ...have.map(t => [t, t])])), count, out);
  fill(); const back = id && document.getElementById(id); if (back) { back.focus({ preventScroll: true }); if (caret) { back.value = caret[2]; back.setSelectionRange(caret[0], caret[1]); } }
  else if (/^like-/.test(id || '')) field.focus({ preventScroll: true }); // the heart was taken off while only favourites show
}
globalThis.SongList = { draw, card, cover, facts, find, sections, TYPES };
}
