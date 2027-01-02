// The sheet screen: shows the whole sheet as the app understood it, to say yes to (confirm) or to change (edit).
// Made for iPhone and iPad first: the original (js/original.js) always stands beside what the app read, at the same bar. The doubtful bars one by one are in js/checking.js.
// The rules for changing notes are in js/score-edit.js and the drawing in js/score-view.js. js/upload.js opens it and stores what it gives back.
{
const S = () => ScoreEdit, L = Lesson, el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k || k === 0)); return e; };
const icon = d => { const s = el('span', { className: 'ico', ariaHidden: 'true' }); s.innerHTML = `<svg viewBox="0 0 24 24">${d}</svg>`; return s; }, plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const PLAY = '<path d="M8 5l11 7-11 7z" fill="currentColor"/>', PAUSE = '<path d="M8 5v14M16 5v14" stroke-width="4"/>', ICONS = { undo: '<path d="M8 5L4 9l4 4M4 9h10a6 6 0 010 12h-3"/>', redo: '<path d="M16 5l4 4-4 4M20 9H10a6 6 0 000 12h3"/>', prev: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', bin: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>' };
// A written note as a small picture: head, stem and flags.
const noteIcon = base => { const open = base >= 2, flags = { 0.5: 1, 0.25: 2, 0.125: 3 }[base] || 0; return `<ellipse cx="10" cy="18" rx="4.600" ry="3.300" transform="rotate(-18 10 18)" ${open ? '' : 'fill="currentColor"'}/>${base < 4 ? '<path d="M14.300 17V3"/>' : ''}${Array.from({ length: flags }, (_, i) => `<path d="M14.300 ${3 + i * 4}c1 2.500 4.500 2.500 4.500 6"/>`).join('')}`; };
const LENGTHS = [[4, 'Whole', '4'], [2, 'Half', '2'], [1, 'Quarter', '1'], [0.5, 'Eighth', '½'], [0.25, '16th', '¼'], [0.125, '32nd', '⅛']], TIMES = [['2/4', 2, 1], ['3/4', 3, 1], ['4/4', 4, 1], ['5/4', 5, 1], ['6/4', 6, 1], ['2/2', 4, 2], ['3/8', 1.5, 0.5], ['6/8', 3, 1.5], ['9/8', 4.5, 1.5], ['12/8', 6, 1.5]];
const MAJOR = ['C♭', 'G♭', 'D♭', 'A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯'], MINOR = ['A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯', 'G♯', 'D♯', 'A♯'], keyText = f => `${f ? plural(Math.abs(f), f > 0 ? 'sharp' : 'flat') : 'No sharps or flats'} (${Names.note(MAJOR[f + 7])} major or ${Names.note(MINOR[f + 7])} minor)`;
const FRACTIONS = { 0.125: '⅛', 0.25: '¼', 0.375: '⅜', 0.5: '½', 0.625: '⅝', 0.75: '¾', 0.875: '⅞', 0.333: '⅓', 0.667: '⅔', 0.167: '⅙', 0.833: '⅚' }, number = v => { const w = Math.floor(v + 1e-6), f = Math.abs(v - w); return f < 1e-3 ? String(w) : (w || '') + (FRACTIONS[Math.round(f * 1000) / 1000] || f.toFixed(2).slice(1)); }, beats = v => `${number(v)} ${v > 1 + 1e-6 ? 'beats' : 'beat'}`;
const SIGN = { '-2': '♭♭', '-1': '♭', 0: '', 1: '♯', 2: '♯♯' }, nameOf = n => Names.note(n.typed.step) + (SIGN[n.typed.alter] ?? '') + n.typed.octave;
const longName = d => { const l = S().lengthOf(d); if (!l) return 'tied notes'; const n = LENGTHS.find(x => x[0] === l.base)[1].toLowerCase(); return `${l.dots ? (l.dots > 1 ? 'double-dotted ' : 'dotted ') : ''}${n}${l.triplet ? ' triplet' : ''}`; };

/* ---------- the screen ---------- */
const held = new Set(); // fingers on the original
let box = null, view = null, original = null, checking = null, touched = 0, ui = {}, now = null; // now: { job, mode, h: history, sel, bars: [from, to], clip, barClip, tab }; mode: 'confirm', 'edit' or 'check'
const doc = () => now.h.now, still = matchMedia('(prefers-reduced-motion: reduce)');
const titled = t => now.job.ours && t === now.job.first.title ? Names.say(t) : t; // our name for a copy follows the note names; a name the learner typed stays as it is
function build() {
  box = el('dialog', { id: 'scorebox', tabIndex: -1 }); box.setAttribute('aria-labelledby', 'scoretitle');
  ui.close = el('button', { className: 'x', ariaLabel: 'Close', textContent: '✕', onclick: () => box.close() }); ui.title = el('h2', { id: 'scoretitle' }); ui.sum = el('p', { id: 'scoresum' });
  ui.all = el('button', { id: 'scoreall', className: 'lead', onclick: fixAll }); ui.top = el('div', { className: 'scoretop' }, el('div', { className: 'scorewords' }, ui.title, ui.sum), ui.all, ui.close);
  ui.pages = el('div', { id: 'scorepages' }); ui.score = el('div', { id: 'scoreview', tabIndex: 0, ariaLabel: 'The sheet as the app read it, scrolls. When editing: left and right arrows choose a note, O the other hand, K the next note of a chord' }); ui.score.setAttribute('role', 'region'); ui.check = el('div', { id: 'scorecheck' });
  ui.main = el('div', { className: 'scoremain' }, el('div', { className: 'pane origpane' }, el('h3', { textContent: 'Your sheet' }), ui.pages), el('div', { className: 'pane readpane' }, el('h3', { textContent: 'What the app read' }), ui.score), ui.check);
  // confirming
  ui.ask = el('p', { id: 'scoreask' }); ui.more = el('ul', { id: 'scorenotes' }); ui.playbig = el('button', { id: 'scoreplay', onclick: () => play() });
  ui.look = el('button', { id: 'scorelook', textContent: 'Ask Claude to look again', onclick: look }); ui.lookword = el('span', { role: 'status' }); ui.second = el('p', { id: 'scoresecond', hidden: true }, ui.lookword, ' ', ui.look);
  ui.fix = el('button', { id: 'scorefix', textContent: 'Something’s off, fix it', onclick: () => { firstFault(); unsure().length ? fixAll() : setMode('edit'); } }); ui.yes = el('button', { id: 'scoreyes', className: 'lead', textContent: 'Looks right, start learning', onclick: () => { now.done = true; box.close(); } });
  ui.confirm = el('div', { className: 'scoreconfirm' }, el('div', { className: 'scoresaid' }, ui.ask, ui.second, ui.more), el('div', { className: 'act' }, ui.playbig, ui.fix, ui.yes));
  // editing
  ui.said = el('p', { id: 'scoresaid', role: 'status' }); ui.warn = el('p', { id: 'scorewarn', role: 'status' }); ui.help = el('button', { id: 'scorehelp', hidden: true }); ui.again = el('button', { id: 'scoreagain', onclick: fixIt });
  const tool = (name, label, d, fn, key) => { const b = el('button', { ariaLabel: label, title: key ? `${label} (${key})` : label, onclick: fn }, icon(d)); b.dataset.do = name; ui[name] = b; return b; };
  ui.bar = el('div', { className: 'scoreutil', role: 'group', ariaLabel: 'Undo, play and move' }, tool('undo', 'Undo', ICONS.undo, () => back('undo'), 'Ctrl+Z'), tool('redo', 'Redo', ICONS.redo, () => back('redo'), 'Ctrl+Y'), tool('prev', 'Previous note', ICONS.prev, () => go(-1), '←'), tool('hear', 'Play from here', PLAY, () => play(), 'Space'), tool('next', 'Next note', ICONS.next, () => go(1), '→'), tool('bin', 'Delete', ICONS.bin, () => now.tab === 'bars' ? delBars() : edit('remove'), 'Delete'));
  ui.tabs = el('div', { className: 'pick scoretabs', role: 'tablist', ariaLabel: 'Tools' }); ui.tools = el('div', { className: 'scoretools' }); TABS();
  ui.finish = el('button', { id: 'scoredone', className: 'lead', onclick: () => { now.done = now.first; box.close(); } });
  ui.edit = el('div', { className: 'scoreedit' }, el('div', { className: 'scorestate' }, el('div', {}, ui.said, ui.warn), ui.help, ui.again), ui.bar, ui.tabs, ui.tools);
  ui.top.insertBefore(ui.finish, ui.close); box.append(ui.top, ui.main, ui.confirm, ui.edit); document.body.append(box);
  original = Original.create(ui.pages); original.onmove = follow; original.onzoom = k => zoomed(k, 'original');
  // While a finger is down, iOS Safari doesn't show a scroll that the page makes in a box that can scroll by itself (WebKit bug 310358), so the other sheet is not one that scrolls by itself until the finger is up.
  ui.pages.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { held.add(e.pointerId); ui.score.style.overflow = 'hidden'; } }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (held.delete(e.pointerId) && !held.size) ui.score.style.overflow = ''; }, true);
  checking = Checking.create({ box: ui.check, doc, did: r => did(r), undo: () => back('undo'), look: (d, want, signal, told) => { const mine = now; if (!mine.job.looker) return Promise.resolve([]); return (mine.looker ||= mine.job.looker()).look(d, want, signal, told); }, focus: w => { now.sel = spotIn(w); now.bars = [w.bar, w.bar]; now.picked = true; place(); }, hear: (d, bar, over) => play({ d, bar, over }), hush: halt, hand: w => { now.sel = spotIn(w); now.from = doc(); setMode('edit'); }, leave: () => { checking.close(); setMode('edit'); } });
  ui.score.addEventListener('scroll', () => { if (performance.now() < touched) lead(); }, { passive: true }); for (const e of ['pointerdown', 'wheel', 'touchmove']) ui.score.addEventListener(e, () => { touched = performance.now() + 1500; }, { passive: true }); pinch(ui.score);
  view = createScoreView(ui.score, { fit: true }); view.onpick = s => pick(s); view.onbar = i => { if (now.mode !== 'edit') return; const [a, b] = now.bars; now.bars = now.tab === 'bars' && a === b && i > a ? [a, i] : [i, i]; const e = first(i); now.sel = e; tab('bars'); };
  box.addEventListener('close', () => { if (again) again = false; else closed(); }); box.addEventListener('keydown', keys);
}
// Tools by tab. Every button is made once and only changes state, so it keeps the focus and its movement.
let states = [], typing = null; // typing: a box with words that are not used yet
const typed = () => typing?.onchange();
function TABS() {
  states = []; const at = () => S().at(doc(), now.sel), event = () => at().event, notes = () => event()?.notes || [], chosen = () => at().note || notes().at(-1);
  const b = (id, text, art, fn, { off = () => false, on = null, label = '', key = '', small = '' } = {}) => { const e = el('button', { id: `se-${id}`, title: `${label || text}${key ? ` (${key})` : ''}`, onclick: fn }, art ? icon(art) : '', el('span', { textContent: text }), small ? el('small', { textContent: small }) : ''); if (label) e.ariaLabel = label; states.push(() => { const no = !!off(); if (no && document.activeElement === e) ui.score.focus({ preventScroll: true }); e.disabled = no; if (on) e.setAttribute('aria-pressed', !!on()); }); return e; };
  const none = () => !notes().length, group = (name, ...kids) => { const g = el('div', { className: 'toolrow', ariaLabel: name }, ...kids); g.setAttribute('role', 'group'); return g; };
  const alter = v => () => chosen()?.typed.alter === v, len = () => event() && S().lengthOf(event().d), has = k => () => !!event()?.[k];
  const setLen = x => { const l = len() || { base: 1, dots: 0, triplet: false }; edit('length', { ...l, ...x }); };
  const field = (id, text, input, fn, get) => { input.id = `se-${id}`; input.oninput = () => { typing = input; }; input.onchange = () => { typing = null; if (now) fn(input); }; states.push(() => { if (document.activeElement !== input) get(input); }); return el('label', { className: 'scorefield' }, el('span', { textContent: text }), input); };
  const num = (min, max) => el('input', { type: 'number', inputMode: 'numeric', min, max }), opts = list => el('select', {}, ...list.map(([v, t]) => el('option', { value: v, textContent: t })));
  const timeAt = i => { const q = doc().bars[i]; return TIMES.find(t => Math.abs(t[1] - q.size) < 1e-6 && t[2] === q.pulse)?.[0] || ''; }, times = () => opts([['', 'Other'], ...TIMES.map(t => [t[0], t[0]])]);
  const setTime = i => e => { const t = TIMES.find(t => t[0] === e.value); if (t) did(S().setTime(doc(), i(), t[1], t[2])); }, setSpeed = i => e => { const v = parseInt(e.value, 10); did(S().setTempo(doc(), i(), v ? Math.max(20, Math.min(300, v)) : null)); };
  const inTab = {
    pitch: ['Pitch', group('Higher or lower', b('up', 'Higher', ICONS.up, () => edit('move', 1), { off: none, label: 'Up one line or space', key: '↑' }), b('down', 'Lower', ICONS.down, () => edit('move', -1), { off: none, label: 'Down one line or space', key: '↓' }), b('octup', 'Octave', ICONS.up, () => edit('move', 7), { off: none, label: 'Up one octave', key: 'Shift+↑' }), b('octdown', 'Octave', ICONS.down, () => edit('move', -7), { off: none, label: 'Down one octave', key: 'Shift+↓' })), group('Sign', b('flat', '♭', '', () => edit('sign', -1), { off: none, on: alter(-1), label: 'Flat', key: 'B' }), b('natural', '♮', '', () => edit('sign', 0), { off: none, on: alter(0), label: 'Natural', key: 'N' }), b('sharp', '♯', '', () => edit('sign', 1), { off: none, on: alter(1), label: 'Sharp', key: 'S' }))],
    length: ['Length', group('Length', ...LENGTHS.map(([base, name, short]) => b(`len${base}`.replace('.', ''), short, noteIcon(base), () => setLen({ base }), { off: () => now.sel.event < 0, on: () => len()?.base === base, label: `${name}, ${beats(base)}` }))), group('Dots and ties', b('dot', 'Dotted', '', () => setLen({ dots: len()?.dots ? 0 : 1, triplet: false }), { off: () => now.sel.event < 0, on: () => !!len()?.dots, label: 'Dot, half as long again', key: '.' }), b('triplet', 'Triplet', '', () => setLen({ triplet: !len()?.triplet, dots: 0 }), { off: () => now.sel.event < 0, on: () => !!len()?.triplet, label: 'Triplet, three in the time of two' }), b('tie', 'Tie', '', () => edit('tie'), { off: none, on: () => !!chosen()?.tie, label: 'Tie to the next note with the same key', key: 'T' }))],
    marks: ['Fingers', group('Finger', el('span', { className: 'toolname', textContent: 'Finger' }), b('f0', 'Auto', '', () => edit('finger', 0), { off: none, on: () => chosen() && !chosen().marked, label: 'The app chooses the finger', key: '0' }), ...[1, 2, 3, 4, 5].map(n => b(`f${n}`, String(n), '', () => edit('finger', n), { off: none, on: () => !!chosen()?.marked && chosen().finger === n, label: `Finger ${n}`, key: String(n) }))), group('How it sounds', b('stac', 'Short', '<circle cx="12" cy="17" r="4" fill="currentColor"/><path d="M12 6h.01" stroke-width="4"/>', () => edit('mark', 'stac'), { off: none, on: has('stac'), label: 'Short (staccato)' }), b('acc', 'Accent', '<path d="M5 6l14 6-14 6"/>', () => edit('mark', 'acc'), { off: none, on: has('acc'), label: 'Accent, a little louder' }), b('other', 'Swap hand', '', () => edit('otherHand'), { off: none, label: 'Move to the other hand', key: 'H' }))],
    add: ['Add', group('Add', b('note', 'Note', '<path d="M12 5v14M5 12h14"/>', () => edit('insert', { d: event()?.d || 1 }), { label: 'Add a note after this one', key: 'Enter' }), b('rest', 'Rest', '<path d="M12 5v14M5 12h14"/>', () => edit('insert', { d: event()?.d || 1, rest: true }), { label: 'Add a rest after this one', key: 'R' }), b('chord', 'To chord', '<path d="M12 5v14M5 12h14"/>', () => edit('addToChord'), { off: () => none() || notes().length > 4, label: 'Add a note to this chord', key: 'A' })), group('Copy and move', b('copy', 'Copy', '', () => { now.clip = S().copy(doc(), now.sel); say('Copied. Select where it goes, then press Paste.'); draw(false); }, { off: () => now.sel.event < 0, key: 'Ctrl+C' }), b('paste', 'Paste', '', () => edit('paste', now.clip), { off: () => !now.clip, label: 'Paste after this note', key: 'Ctrl+V' }), b('left', 'Earlier', '', () => edit('shift', -1), { off: () => now.sel.event < 1, label: 'Swap with the note before' }), b('right', 'Later', '', () => edit('shift', 1), { off: () => now.sel.event < 0 || now.sel.event >= at().voice.length - 1, label: 'Swap with the note after' }))],
    bars: ['Bars', group('Which bars', el('span', { className: 'toolname', id: 'se-which' }), b('fromless', '−', '', () => setBars(now.bars[0] - 1, now.bars[1]), { off: () => !now.bars[0], label: 'First bar earlier' }), b('frommore', '+', '', () => setBars(now.bars[0] + 1, Math.max(now.bars[0] + 1, now.bars[1])), { off: () => now.bars[0] >= doc().bars.length - 1, label: 'First bar later' }), el('span', { className: 'toolname', id: 'se-to' }), b('toless', '−', '', () => setBars(Math.min(now.bars[0], now.bars[1] - 1), now.bars[1] - 1), { off: () => !now.bars[1], label: 'Last bar earlier' }), b('tomore', '+', '', () => setBars(now.bars[0], now.bars[1] + 1), { off: () => now.bars[1] >= doc().bars.length - 1, label: 'Last bar later' })),
      group('Change bars', b('addbar', 'Add empty', '', () => did(S().addBar(doc(), now.bars[1])), { label: 'Add an empty bar after' }), b('copybars', 'Copy', '', () => { now.barClip = S().copyBars(doc(), ...now.bars); say(`${plural(now.barClip.length, 'bar')} copied. Choose a bar, then press Paste.`); draw(false); }, { label: 'Copy these bars' }), b('pastebars', 'Paste', '', () => did(S().pasteBars(doc(), now.bars[1], now.barClip)), { off: () => !now.barClip, label: 'Paste the copied bars after' }), b('repeat', 'Repeat', '', () => did(S().repeatBars(doc(), ...now.bars)), { label: 'Play these bars twice: puts a copy right after them' }), b('delbars', 'Delete', '', delBars, { off: () => doc().bars.length < 2, label: 'Delete these bars' })),
      group('From this bar', field('time', 'Beats from here', times(), setTime(() => now.bars[0]), e => { e.value = timeAt(now.bars[0]); }), field('speed', 'Speed from here', num(20, 300), setSpeed(() => now.bars[0]), e => { e.value = doc().bars.slice(0, now.bars[0] + 1).findLast(q => q.tempo)?.tempo || 100; }))],
    song: ['Song', group('Song', field('name', 'Song name', el('input', { maxLength: 80, autocomplete: 'off' }), e => { const t = e.value.trim(); if (t && t !== titled(doc().title)) did(S().setText(doc(), { title: t })); }, e => { e.value = titled(doc().title); }), field('by', 'Composer', el('input', { maxLength: 60, autocomplete: 'off' }), e => did(S().setText(doc(), { by: e.value.trim() })), e => { e.value = doc().by || ''; })),
      group('Whole song', field('key', 'Key signature', opts(Array.from({ length: 15 }, (_, i) => [i - 7, keyText(i - 7)])), e => did(S().setKey(doc(), +e.value, now.follow)), e => { for (const o of e.options) o.textContent = keyText(+o.value); e.value = doc().key; }), field('alltime', 'Time signature', times(), setTime(() => 0), e => { e.value = timeAt(doc().pickup && doc().bars.length > 1 ? 1 : 0); }), field('allspeed', 'Speed (BPM)', num(20, 300), e => { if (parseInt(e.value, 10)) setSpeed(() => 0)(e); draw(false); }, e => { e.value = doc().bars[0].tempo || 100; })),
      group('More', b('follow', 'Notes follow the key', '', () => { now.follow = !now.follow; draw(false); }, { on: () => now.follow, label: 'When the key changes, notes without a sign of their own change with it' }), b('original', 'Go back to original', '', () => { const d = S().open(now.job.first); did({ doc: d, sel: first(0, d) }); say('This is the sheet as it was first read. Undo brings your changes back.'); }, { off: () => !now.changed && !now.job.edited }))],
  };
  ui.tabs.replaceChildren(...Object.entries(inTab).map(([id, [name]]) => { const t = el('button', { id: `st-${id}`, value: id, textContent: name, onclick: () => tab(id) }); t.setAttribute('role', 'tab'); t.setAttribute('aria-controls', `sp-${id}`); return t; }));
  ui.tools.replaceChildren(...Object.entries(inTab).map(([id, [, ...rows]]) => { const p = el('div', { id: `sp-${id}`, className: 'toolset', hidden: true }, ...rows); p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', `st-${id}`); return p; }));
}
function tab(id) { now.tab = id; for (const t of ui.tabs.children) { t.setAttribute('aria-selected', t.value === id); t.setAttribute('aria-pressed', t.value === id); } for (const p of ui.tools.children) p.hidden = p.id !== `sp-${id}`; if (id === 'bars' && !(now.sel.bar >= now.bars[0] && now.sel.bar <= now.bars[1])) now.bars = [now.sel.bar, now.sel.bar]; draw(false); }

/* ---------- moving about ---------- */
const first = (bar, d = doc()) => { for (const hand of L.HANDS) { const e = d.bars[bar]?.[hand][0]?.findIndex(e => !e.skip && e.notes.length); if (e >= 0) return { bar, hand, voice: 0, event: e, note: 0 }; } const v = d.bars[bar]?.right[0]; return { bar, hand: 'right', voice: 0, event: v ? 0 : -1, note: -1 }; };
function pick(sel, sound = true) { halt(); led = -1; now.sel = sel; now.picked = true; now.bars = [sel.bar, sel.bar]; now.words = ''; draw(false); place(); if (sound) ring(); }
// By keyboard: the next line of notes that sounds at this moment (other hand, or a second voice), and the next note of a chord.
function line() {
  const { bar, hand, voice } = now.sel, t = S().at(doc(), now.sel).t || 0, all = L.HANDS.flatMap(h => (doc().bars[bar][h].length ? doc().bars[bar][h] : [null]).map((v, i) => ({ hand: h, voice: i, v }))), next = all[(all.findIndex(x => x.hand === hand && x.voice === voice) + 1) % all.length]; let at = 0, k = -1;
  next.v?.forEach((e, i) => { if (!e.skip && (k < 0 || at <= t + 1e-3)) k = i; at += e.d; }); pick({ bar, hand: next.hand, voice: next.voice, event: k, note: k >= 0 && next.v[k].notes.length ? 0 : -1 });
}
function inChord() { const e = S().at(doc(), now.sel).event; if (e?.notes.length > 1) pick({ ...now.sel, note: (now.sel.note + 1) % e.notes.length }); }
const go = d => { const s = S().walk(doc(), now.sel, d), e = S().at(doc(), s).event; pick({ ...s, note: e?.notes.length ? Math.min(Math.max(0, s.note), e.notes.length - 1) : -1 }); };
function setBars(a, b) { const n = doc().bars.length - 1; a = Math.max(0, Math.min(n, a)); b = Math.max(a, Math.min(n, b)); now.bars = [a, b]; if (now.sel.bar < a || now.sel.bar > b) now.sel = first(a); draw(false); view.reveal(a); }
const unsure = () => doc().bars.flatMap((q, bar) => L.HANDS.flatMap(hand => q[hand].flatMap((v, voice) => v.flatMap((e, event) => e.notes.flatMap((n, note) => n.unsure ? [{ bar, hand, voice, event, note }] : [])))));
const order = s => s.bar * 1e4 + (s.hand === 'left' ? 5e3 : 0) + s.voice * 500 + s.event * 6 + s.note;
function nextUnsure() { const all = unsure(); if (!all.length) return; pick(all.find(s => order(s) > order(now.sel)) || all[0]); }
function firstFault() { if (now.picked) return; const [s] = unsure(), [q] = S().check(doc()); if (s) now.sel = s; else if (q) now.sel = { bar: q.bar, hand: q.hand, voice: q.voice, event: 0, note: S().at(doc(), { ...q, event: 0, note: 0 }).event?.notes.length ? 0 : -1 }; now.bars = [now.sel.bar, now.sel.bar]; }

/* ---------- changing ---------- */
function edit(name, ...more) { did(S()[name](doc(), now.sel, ...more), !['tie', 'finger'].includes(name)); }
function did(r, sound = false) {
  halt(); now.words = r.say || ''; const was = doc(); if (r.doc !== was) { now.h.did(r); now.changed = true; later(); } if (r.sel) now.sel = r.sel; const n = doc().bars.length - 1; now.sel = { ...now.sel, bar: Math.min(now.sel.bar, n) };
  if (now.sel.bar < now.bars[0] || now.sel.bar > now.bars[1] || now.tab !== 'bars') now.bars = [now.sel.bar, now.sel.bar]; now.bars = now.bars.map(b => Math.min(b, n)); draw(true); place(); if (sound && r.doc !== was) ring();
}
function delBars() { const [a, b] = now.bars, r = S().removeBars(doc(), a, b); did(r); if (!r.say) { now.bars = [now.sel.bar, now.sel.bar]; draw(false); say(`${a === b ? `Bar ${a + 1} is` : `Bars ${a + 1} to ${b + 1} are`} gone. Undo brings ${a === b ? 'it' : 'them'} back.`); } }
function back(which) { if (!now.h[which === 'undo' ? 'canUndo' : 'canRedo']) return; halt(); now.h[which](); now.sel = now.h.sel || first(0); now.bars = [now.sel.bar, now.sel.bar]; now.words = ''; now.changed = true; later(); draw(true); place(); }
// "Fix it": the other readings of the bar of the chosen note, whether it is marked or not. "Fix all" reads every doubtful bar again first.
const spotIn = ({ bar, hand }) => { for (const [voice, v] of (doc().bars[bar]?.[hand] || []).entries()) { const event = v.findIndex(e => !e.skip && e.notes.some(n => n.unsure)); if (event >= 0) return { bar, hand, voice, event, note: v[event].notes.findIndex(n => n.unsure) }; } const event = doc().bars[bar]?.[hand][0]?.findIndex(e => !e.skip) ?? -1; return { bar, hand, voice: 0, event, note: doc().bars[bar]?.[hand][0]?.[event]?.notes.length ? 0 : -1 }; };
const doubtful = () => Reread.unsure(doc(), S().open(now.job.first));
function checkAll(readings) { checking.close(); setMode('check'); checking.start(Reread.unsure(doc()), readings); }
function fixIt() { halt(); typed(); if (now.from) { const { from } = now; now.from = null; setMode('check'); return checking.resume(from); } const { bar, hand } = now.sel; checking.close(); setMode('check'); checking.start([{ bar, hand }]); }
function fixAll() {
  halt(); typed(); const mine = now; now.from = null; const want = doubtful(); if (!mine.job.fix || !want.length && Reread.unsure(doc()).length) return checkAll(); checking.close(); mine.looker?.close(); let result = null, next = null;
  mine.job.fix(doc(), want, d => { result = d; }, readings => { next = readings; }, () => { if (now !== mine) return; if (result && result !== doc()) did({ doc: result, sel: mine.sel }); if (next) return checkAll(next); draw(false); });
}
// Claude's second look at the doubtful bars. Nothing is sent before this button is pressed.
const lookSays = n => `Claude can check the ${n === 1 ? 'doubtful bar' : `${n} doubtful bars`}. This sends ${n === 1 ? 'its picture' : 'their pictures'} to Claude and uses your own Claude limit.`;
async function look() {
  const mine = now, job = mine.job, stop = mine.stop = new AbortController(); halt(); ui.look.disabled = true; ui.lookword.textContent = 'Claude is looking…';
  try { await job.second.run((done, all) => { if (now === mine) ui.lookword.textContent = `Claude has looked at ${done} of ${plural(all, 'bar')}…`; }, stop.signal); }
  catch (e) { if (now !== mine) return; console.error(e); mine.stop = null; ui.look.disabled = false; ui.lookword.textContent = e?.code === 'not_granted' ? 'Claude wasn’t allowed to look, so nothing was sent.' : e?.code === 'rate_limited' ? 'Your Claude limit is used up for now. Try again later.' : 'Claude couldn’t check the bars. Try again.'; }
}
let timer = 0; // saved a moment after the last change, and when the screen closes
const later = () => { clearTimeout(timer); timer = setTimeout(store, 500); };
function store() { clearTimeout(timer); timer = 0; if (now?.changed) { const mine = now; now.job.save(doc(), ok => { if (mine.lost === !ok) return; mine.lost = !ok; if (now === mine) draw(false); }); } }
const say = text => { now.words = text; ui.said.textContent = text; };

/* ---------- what is on the screen ---------- */
function frame() { // which panes show
  const has = now.job.pages.length > 0; box.dataset.mode = now.mode; box.dataset.orig = has ? 'on' : 'off'; ui.confirm.hidden = now.mode !== 'confirm'; ui.edit.hidden = now.mode !== 'edit'; ui.finish.hidden = now.mode === 'confirm'; ui.check.hidden = now.mode !== 'check'; ui.score.parentElement.hidden = now.mode === 'check'; ui.finish.textContent = now.first ? 'Start learning' : 'Done';
}
function setMode(mode) { halt(); now.mode = mode; if (mode !== 'check') checking.pause(); frame(); if (mode === 'edit') tab(now.tab); draw(false); place(); requestAnimationFrame(() => { if (!now || now.mode === 'check') return; view.reveal(now.sel.bar, now.sel); if (mode === 'edit') ui.score.focus({ preventScroll: true }); }); }
function draw(changed) {
  const d = doc(), bad = S().check(d), doubts = unsure(); view.flag(bad); view.select(now.mode === 'edit' || now.picked ? now.sel : null, { bars: now.mode === 'edit' && now.tab === 'bars' ? now.bars : null, scroll: false }); view.show(d); if (changed) view.reveal(now.sel.bar, now.sel);
  const many = Reread.unsure(d).length; ui.all.hidden = now.mode === 'confirm' || !many || now.mode === 'check'; ui.all.textContent = now.job.fix ? 'Fix all' : 'Check all'; ui.finish.classList.toggle('lead', ui.all.hidden && now.mode !== 'check');
  ui.title.textContent = now.mode === 'confirm' ? 'Is this your sheet?' : titled(d.title); const signs = d.key ? plural(Math.abs(d.key), d.key > 0 ? 'sharp' : 'flat') : 'no sharps or flats', t = TIMES.find(t => { const q = d.bars[d.pickup && d.bars.length > 1 ? 1 : 0]; return Math.abs(t[1] - q.size) < 1e-6 && t[2] === q.pulse; });
  box.dataset.lost = now.lost ? 'yes' : 'no'; ui.sum.textContent = now.mode === 'confirm' ? `${titled(d.title)}: ${plural(d.bars.length, 'bar')}, ${t ? t[0] + ', ' : ''}${signs}, ${d.bars[0].tempo || 100} BPM` : now.lost ? 'Not saved: this browser won’t store it, or is out of space' : now.changed ? 'Changes are saved as you go' : now.job.builtIn ? 'Your changes make your own copy' : 'Tap a note to change it';
  if (now.mode === 'confirm') {
    const wrong = [...new Set(bad.map(q => q.bar + 1))], some = wrong.slice(0, 4).join(', '); ui.ask.textContent = [now.job.pages.length ? 'Compare it with your original.' : 'Look it over, or press Play to hear it.', doubts.length ? `${plural(doubts.length, 'note')} marked ? may be wrong.` : '', wrong.length ? `The beats don’t add up in ${wrong.length === 1 ? `bar ${some}` : `bars ${some}${wrong.length > 4 ? ` and ${wrong.length - 4} more` : ''}`}.` : ''].filter(Boolean).join(' ');
    ui.second.hidden = !now.job.second || now.changed; if (now.job.second && !now.stop) { ui.look.disabled = false; ui.lookword.textContent = lookSays(now.job.second.bars); }
    ui.fix.textContent = many ? 'Fix the doubtful bars' : 'Something’s off, fix it'; ui.more.replaceChildren(...now.job.notes.map(textContent => el('li', { textContent }))); return;
  }
  if (now.mode === 'check') return; const { event, note } = S().at(d, now.sel), hand = `${now.sel.hand} hand`, mine = bad.filter(q => q.bar === now.sel.bar), q = mine.find(q => q.hand === now.sel.hand && q.voice === now.sel.voice) || mine.find(q => q.hand === now.sel.hand) || mine[0];
  const what = !event ? 'empty bar' : !event.notes.length ? S().lengthOf(event.d) ? `${longName(event.d)} rest` : `rest, ${beats(event.d)}` : `${note ? nameOf(note) : event.notes.map(nameOf).join(' ')}, ${S().lengthOf(event.d) ? longName(event.d) : beats(event.d)}`; ui.said.textContent = now.words || `Bar ${now.sel.bar + 1}, ${hand}: ${what}`;
  ui.warn.hidden = !q; ui.warn.textContent = q ? `The ${q.hand} hand has ${beats(q.has)} here, but the bar needs ${number(q.needs)}.` : ''; const fill = q && q.has < q.needs && !q.voice, sure = note?.unsure;
  ui.help.hidden = !fill && !sure; ui.help.textContent = sure ? 'Keep it' : 'Add a rest'; ui.help.onclick = sure ? () => { did(S().accept(doc(), now.sel)); if (unsure().length) nextUnsure(); else say('Every note is checked.'); } : () => did(S().fill(doc(), { ...now.sel, hand: q.hand, voice: 0 }));
  ui.again.hidden = !now.job.pages.length && !now.from; ui.again.textContent = now.from ? 'Back to checking' : 'Fix it'; ui.again.title = now.from ? '' : 'See other readings of this bar';
  const held = document.activeElement; ui.undo.disabled = !now.h.canUndo; ui.redo.disabled = !now.h.canRedo; ui.bin.disabled = now.tab === 'bars' ? d.bars.length < 2 : now.sel.event < 0; if (held !== document.body && box.contains(held) && (held.disabled || held.hidden)) ui.score.focus({ preventScroll: true }); for (const f of states) f();
  const [a, b] = now.bars; document.getElementById('se-which').textContent = `From bar ${a + 1}`; document.getElementById('se-to').textContent = `to bar ${b + 1}`;
}
// The original: always at the bar that is looked at, with a ring where the chosen note was read.
let urls = [], sizes = [];
function pages() { for (const u of urls) URL.revokeObjectURL(u); urls = now.job.pages.map(b => URL.createObjectURL(b)); sizes = []; const mine = urls; urls.forEach((src, i) => { const im = new Image(); im.onload = () => { if (urls !== mine) return; sizes[i] = im.naturalWidth; if (now) place(); }; im.src = src; }); original.pages(urls, i => `Page ${i + 1} of your original`); original.zoom(1, { instant: true }); }
function spot() { // where on the page the chosen note was read, or the nearest note that knows
  const { bars } = doc(), here = []; for (const b of [now.sel.bar, now.sel.bar - 1, now.sel.bar + 1]) for (const hand of [now.sel.hand, now.sel.hand === 'right' ? 'left' : 'right']) { (bars[b]?.[hand] || []).forEach((v, voice) => v.forEach((e, event) => e.notes.forEach((n, note) => { if (n.at) here.push({ at: n.at, hand, far: Math.abs(b - now.sel.bar) * 1000 + (hand === now.sel.hand ? 0 : 100) + (voice === now.sel.voice ? 0 : 20) + Math.abs(event - now.sel.event) * 2 + (note === now.sel.note ? 0 : 1) }); }))); } return here.sort((a, b) => a.far - b.far)[0];
}
const ats = (b, hand) => (doc().bars[b]?.[hand] || []).flatMap(v => v.flatMap(e => e.notes.filter(n => n.at).map(n => n.at))), mid = l => l.slice().sort((a, b) => a - b)[l.length >> 1];
// The part of the page where a bar stands: from its first note to the next bar, and both staffs high. A bar with no place of its own (empty, or added) uses the one before.
function region(bar) {
  let b = bar; const any = b => [...ats(b, 'right'), ...ats(b, 'left')]; while (b > 0 && !any(b).length) b--; const mine = any(b); if (!mine.length) return null; const page = mine[0][2], w = sizes[page]; if (!w) return null; const pad = w * 0.025, here = mine.filter(p => p[2] === page), ys = [], near = (b, y) => any(b).filter(p => p[2] === page && Math.abs(p[1] - y) < w * 0.13), y = mid(here.map(p => p[1]));
  for (let k = b - 3; k <= b + 3; k++) { const l = near(k, y); if (l.length) ys.push(...l.map(p => p[1])); } const xs = here.map(p => p[0]), next = near(b + 1, y).map(p => p[0]).filter(x => x > Math.max(...xs));
  return { page, x0: Math.max(0, Math.min(...xs) - pad * 1.8), x1: Math.min(w, next.length ? Math.min(...next) - pad * 0.2 : Math.max(...xs) + pad * 2.4), y0: Math.max(0, Math.min(...ys) - pad * 1.6), y1: Math.max(...ys) + pad * 1.6 };
}
function place() {
  if (!now?.job.pages.length) return; const shown = now.mode !== 'confirm' || now.picked || lit, bar = lit ? lit.bar : now.sel.bar, r = region(bar); if (!r) return; const s = shown && !lit ? spot() : null, mark = s && s.at[2] === r.page ? { x: s.at[0], y: s.at[1], hand: s.hand } : null;
  original.focus(now.mode === 'confirm' && !mark ? { ...r, x0: 0, x1: sizes[r.page], mark: null } : { ...r, mark }, { instant: still.matches });
}
// Moving one of the two moves the other: the original follows the rows of the app's sheet, and the sheet follows the original.
let led = -1;
function lead() { const m = view.middle(); if (!m || !now.job.pages.length || now.sel.bar >= m[0] && now.sel.bar <= m[1] && led < 0 || led === m[0]) return; led = m[0]; const r = region(m[0]); if (!r) return; const end = region(m[1]); original.focus({ ...r, x1: end && end.page === r.page && end.x1 > r.x0 && Math.abs(end.y0 - r.y0) < sizes[r.page] * 0.1 ? end.x1 : r.x1, mark: null }, { instant: still.matches }); }
function follow({ page, x, y }) { if (now.mode === 'check') return; let best = null; doc().bars.forEach((_, b) => { for (const p of [...ats(b, 'right'), ...ats(b, 'left')]) if (p[2] === page) { const far = Math.abs(p[1] - y) * 2 + Math.abs(p[0] - x); if (!best || far < best.far) best = { b, far }; } }); if (best && best.b !== led) { led = best.b; touched = 0; view.reveal(best.b); } }
// Zooming one zooms the other. The app's sheet is drawn anew, so it waits until the fingers rest.
let resting = 0;
function zoomed(k, from) { if (from !== 'original') original.zoom(k); clearTimeout(resting); resting = setTimeout(() => { if (now) view.zoom(Math.max(0.7, Math.min(2, k))); }, 180); }
function pinch(box) { // two fingers on the app's sheet
  const on = new Map(); let start = 0, base = 1, k = 1; const gap = () => { const [a, b] = [...on.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; }, off = e => { on.delete(e.pointerId); if (start && on.size < 2) { start = 0; zoomed(k, 'sheet'); } };
  box.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; on.set(e.pointerId, [e.clientX, e.clientY]); if (on.size === 2) { start = gap(); base = k = view.near; } }); box.addEventListener('pointermove', e => { if (!on.has(e.pointerId)) return; on.set(e.pointerId, [e.clientX, e.clientY]); if (start && on.size === 2) { k = Math.max(1, Math.min(2, base * gap() / start)); original.zoom(k, { instant: true }); } }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, off, true); // also when the finger left the sheet
}

/* ---------- sound ---------- */
const pitches = (d = doc()) => [...new Set(d.bars.flatMap(b => [...b.right, ...b.left].flat().flatMap(e => e.notes.map(n => n.midi))))];
let rung = 0, run = null, lit = null; // run: { song, from, start, sent, i }
async function ring() { const e = S().at(doc(), now.sel).event; if (!e?.notes.length) return; const mine = ++rung; Sound.start(); await Sound.load(pitches()); if (mine !== rung || run || !now) return; Sound.stop(); const n = e.notes[now.sel.note]; for (const m of n ? [n] : e.notes) Sound.play(m.midi, null, { key: 0.8, ring: 0.8 }); }
// one: a single bar of a sheet, for the cards: { d, bar, over }. Without it, from the chosen note on.
async function play(one = null) {
  if (run) { halt(); if (!one) return; } const mine = ++rung, r = run = { over: one?.over }; Sound.start(); face(); await Sound.load(pitches(one?.d)); if (run !== r || mine !== rung) return; Sound.stop();
  const raw = S().close(one ? { ...one.d, pickup: undefined, bars: [{ ...one.d.bars[one.bar], tempo: one.d.bars.slice(0, one.bar + 1).findLast(q => q.tempo)?.tempo || 100 }] } : doc(), now.job.raw); if (!raw.notes.length) return halt(); for (const n of raw.notes) n.finger ||= 1; const song = L.compile({ ...raw, id: 'playing' }), p = song.whole, s = !one && (now.mode === 'edit' || now.picked) ? now.sel : null, from = s ? p.bars[s.bar] + (S().at(doc(), s).t || 0) : 0, secs = b => L.secondsAt(p, b) - L.secondsAt(p, from);
  const list = p.notes.filter(n => n.t >= from - 1e-6).sort((a, b) => a.t - b.t); let k = 0, t0 = null;
  const tick = () => {
    if (run !== r) return; const t = Sound.now(); if (t === null) { r.timer = setTimeout(tick, 60); return; } t0 ??= t + 0.12;
    while (k < list.length && t0 + secs(list[k].t) < t + 0.5) { const n = list[k++], key = secs(n.t + n.d) - secs(n.t); Sound.play(n.midi, t0 + secs(n.t), { key: key * (n.stac ? 0.45 : 0.92), ring: key * (n.stac ? 0.45 : 0.92), gain: n.acc ? 1.2 : 0.85 }); }
    const beat = L.beatAt(p, Math.max(0, t - t0) + L.secondsAt(p, from)); if (beat >= p.beats) return halt(); const bar = Math.max(0, p.bars.findLastIndex(b => b <= beat + 1e-6)); if (!one) { view.light(bar, beat - p.bars[bar]); if (lit?.bar !== bar) { lit = { bar }; place(); } } r.timer = setTimeout(tick, 40);
  }; tick();
}
function halt() { rung++; if (!run) return; const { over } = run; clearTimeout(run.timer); run = null; lit = null; Sound.stop(); view.light(null); face(); over?.(); }
function face() { ui.hear.ariaLabel = run ? 'Stop' : 'Play from here'; ui.hear.replaceChildren(icon(run ? PAUSE : PLAY)); ui.playbig.replaceChildren(icon(run ? PAUSE : PLAY), run ? 'Stop' : 'Play'); }

/* ---------- keyboard ---------- */
function keys(e) {
  if (ui.pages.contains(e.target) && /^(Arrow|(Enter|[+= -])$)/.test(e.key)) return; // moves the original
  if (e.target.matches('input,select')) return; const k = e.key, ctrl = e.ctrlKey || e.metaKey, on = document.activeElement?.tagName === 'BUTTON'; if (now.mode === 'check') return; if (k === ' ' && !on) { e.preventDefault(); return play(); } if (now.mode !== 'edit') return;
  const tap = id => { const b = document.getElementById(id); if (b && !b.disabled) b.click(); }, act = ctrl ? { z: () => back(e.shiftKey ? 'redo' : 'undo'), y: () => back('redo'), c: () => tap(now.tab === 'bars' ? 'se-copybars' : 'se-copy'), v: () => tap(now.tab === 'bars' ? 'se-pastebars' : 'se-paste') }[k.toLowerCase()]
    : { o: line, k: inChord, ArrowLeft: () => go(-1), ArrowRight: () => go(1), ArrowUp: () => tap(e.shiftKey ? 'se-octup' : 'se-up'), ArrowDown: () => tap(e.shiftKey ? 'se-octdown' : 'se-down'), Delete: () => ui.bin.click(), Backspace: () => ui.bin.click(), b: () => tap('se-flat'), n: () => tap('se-natural'), s: () => tap('se-sharp'), '#': () => tap('se-sharp'), '.': () => tap('se-dot'), t: () => tap('se-tie'), h: () => tap('se-other'), r: () => tap('se-rest'), a: () => tap('se-chord'), Enter: on ? null : () => tap('se-note'), '[': () => size(-1), ']': () => size(1), ...Object.fromEntries([0, 1, 2, 3, 4, 5].map(n => [n, () => tap(`se-f${n}`)])) }[k.length === 1 ? k.toLowerCase() : k];
  if (act && !(e.altKey && !ctrl)) { e.preventDefault(); act(); }
}
const size = d => { const e = S().at(doc(), now.sel).event, l = e && S().lengthOf(e.d); if (!l) return; const i = LENGTHS.findIndex(x => x[0] === l.base) - d; if (LENGTHS[i]) edit('length', { ...l, base: LENGTHS[i][0] }); };

/* ---------- opening and closing ---------- */
// job: { raw, sheet, first, pages, notes, edited, builtIn, ours (a copy of a built-in song), save(doc), closed({ changed, done, doc }) }. spot: { bar, hand, t } counted from 0, where the editor opens.
function open(job, mode = 'confirm', at = null) {
  if (!box) build(); if (box.open) { again = true; box.close(); closed(); } const d = job.sheet || S().open(job.raw); now = { job, mode, h: S().history(d), sel: first(0, d), bars: [0, 0], tab: 'pitch', follow: true, first: mode === 'confirm', changed: false, words: '', lost: false }; typing = null;
  if (at) { const v = d.bars[at.bar]?.[at.hand]?.[0]; let t = 0, k = -1; v?.forEach((e, i) => { if (t <= at.t + 1e-3) k = i; t += e.d; }); now.sel = k < 0 ? first(Math.min(at.bar, d.bars.length - 1), d) : { bar: at.bar, hand: at.hand, voice: 0, event: k, note: v[k].notes.length ? 0 : -1 }; now.bars = [now.sel.bar, now.sel.bar]; }
  led = -1; view.clear(); view.zoom(1); box.showModal(); pages(); face(); setMode(mode); box.focus();
}
let again = false; // the screen was closed only to show another sheet
function closed() { const n = now; if (!n) return; n.stop?.abort(); typed(); halt(); checking.close(); n.looker?.close(); store(); now = null; view.clear(); original.clear(); for (const u of urls) URL.revokeObjectURL(u); urls = []; n.job.closed({ changed: n.changed, done: !!n.done, doc: n.h.now, sel: n.sel }); }
addEventListener('pagehide', () => { if (now) typed(); if (now && timer) store(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && now) { halt(); if (timer) store(); } });
globalThis.Editor = { open, isOpen: () => !!now };
}
