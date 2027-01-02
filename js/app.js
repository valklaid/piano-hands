// The lesson screen: ties songs, hands, sound and saved progress together.
{
const L = Lesson, $ = id => document.getElementById(id), KEY = People.key; // everyone who learns here has their own progress (js/people.js)
let tall = 0; const roomy = () => { tall = 0; $('say').style.minHeight = ''; };
const songs = [...SONGS, ...Course.SONGS].map(s => L.compile(s));
const still = matchMedia('(prefers-reduced-motion: reduce)'), phone = matchMedia('(max-width:640px),(max-height:480px)'); // the same sizes as phone.css
const sideways = matchMedia('(max-height:480px) and (min-width:560px)'); // as in phone.css: buttons at the two sides, and Listen, Practice and Sound behind the three dots
const store = { get() { try { return localStorage.getItem(KEY); } catch { store.lost = true; return null; } }, set(v) { if (store.shut) return; try { localStorage.setItem(KEY, v); store.lost = false; } catch { store.lost = true; } } };
const saved = L.loadProgress(store.get()); Names.set(saved.names); globalThis.SightToday?.(saved);
const save = () => store.set(JSON.stringify(saved));
// The learner's own names for songs that come with the app. Without one, the song has its own name again.
const PRINTED = new Map(songs.map(s => [s.id, [Object.getOwnPropertyDescriptor(s, 'title'), s.named]]));
function retitle(id) { const s = songs.find(s => s.id === id), was = PRINTED.get(id); if (!s || !was) return; const name = saved.titles[id]; Object.defineProperty(s, 'title', name ? { value: name, enumerable: true, configurable: true, writable: true } : was[0]); s.named = name || was[1]; }
for (const id of Object.keys(saved.titles)) retitle(id);
// The app is open in another tab too, and that one has just saved: carry on from there, so neither wipes out the other. With a song open only the progress is taken, so nothing on the screen changes under the learner's hands; other note names wait for the next place (drawPlace).
addEventListener('storage', e => { if (e.key === People.LIST) { if (!People.list.some(p => p.id === People.id)) { store.shut = true; Hello.quiet(); return location.reload(); } if (!song && !course && ['home', 'settings'].includes(place) && !document.querySelector('dialog[open]')) drawPlace(); } if (e.key !== KEY || !e.newValue) return; const got = L.loadProgress(e.newValue);
  for (const k of song || course ? ['names', 'songs', 'at', 'last', 'stars', 'likes', 'titles', 'hidden', 'days', 'goals', 'goal', 'course', 'speeds', 'welcome', 'about', 'slips', 'recall', 'ready', 'ear', 'fit', 'rest', 'climb', 'fade', 'known'] : Object.keys(got)) saved[k] = got[k];
  for (const id of PRINTED.keys()) retitle(id); globalThis.SightToday?.(saved); if (song || course) return;
  dress(); handBtn(); stage3d?.setHand(saved.hand); Sound.mute(saved.mute); if (place !== 'welcome' && !document.querySelector('dialog[open]') && !/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)) drawPlace();
});
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const TICK = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 13l5 5 9-11"/></svg>';
const PLAY = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z" fill="currentColor"/></svg>', PAUSE = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M8 5v14M16 5v14" stroke-width="4"/></svg>';
const STAGE = { right: 'right hand', left: 'left hand', both: 'both hands' };

let song = null, at = null, list = [], i = -1, strike = 0; // step mode: i = -1 is "rest your hands"
let playing = false, pos = -4, sent = -1e9, passes = 0, finished = false;
// Step mode shows list[i] and Play runs on from there. Loop mode follows pos, in beats, counting in from -4.
let autoplay = false, stage3d = null;
try { stage3d = createStage($('view')); } catch (e) { console.error(e); $('problem').hidden = false; $('view').hidden = true; }

stage3d?.setHand(saved.hand);
let zero = null; // when beat 0 falls on the sound clock
let join = false; // backing music has to come in on notes that are already sounding
let early = -1e9; // while looping: how much of the next count-in is already queued
let range = null; // a run of bars chosen to loop: { from, to, part }
const part = () => range?.part || song.parts[at.part] || song.whole, speedNow = () => L.speedOf(saved, song);
let place = 'home', home = '#songs', course = ''; // the main place on screen, where Back goes from a song, and the open lesson of the course
let demoPedal = true; // the demo has its own pedal marks, so it starts with the pedal on
const pedalOn = () => song.demo ? demoPedal : saved.pedal;
let loaded = 1, missing = 0, waiting = false; // piano recordings for this song
// Seconds from beat 0 to a beat, at the chosen speed. Tempo changes are inside the part.
const COUNTS = { 3: 'three', 4: 'four', 5: 'five', 6: 'six' };
const secs = b => L.secondsAt(part(), b) / speedNow(), toBeat = s => L.beatAt(part(), s * speedNow());

// "Made for your hand": the same song with only its too wide chords changed (js/fit-hand.js). The written notes are never touched, so one press brings them back.
const fits = new WeakMap();
function fitted(s) {
  if (!s || !saved.fit[s.id]) return s; const had = fits.get(s); if (had?.hand === saved.hand) return had.song;
  const made = FitHand.make(s, saved.hand), song = L.compile({ ...s, title: s.named, notes: made.notes, bars: s.count }); song.level = s.level; song.fit = made.changes.length; fits.set(s, { hand: saved.hand, song }); return song;
}
function refit() { const k = i, s = songs.find(s => s.id === song?.id), now = fitted(s); if (!s || now === song) return; if (playing || waiting) toggle(false); const old = at, bars = range; song = now; if (bars) range = { ...bars, part: song.cut(bars.from, bars.to + 1) }; loadPiano(); open(old, true); if (at.mode === 'step' && k >= 0 && list.length) { i = Math.min(k, list.length - 1); pos = list[i].t; draw(); } }
/* ---------- moving about ---------- */
// The hands sit in a card on Home and in the welcome (.slot), and between the words and the buttons in a lesson.
const park = () => { if (stageBox.nextElementSibling !== $('place')) $('place').before(stageBox); }, stageBox = $('stage');
const hearNotes = () => { Sound.start(); Sound.load(Welcome.HEAR); }; // all together: loading one would throw the others away
let noted = 0; // the last note played in the welcome
const visit = id => { if (location.hash.slice(1) === id) show(id); else location.hash = id; };
function show(id) {
  if (song) settle(); for (const d of ['handbox', 'helpbox']) if ($(d).open) $(d).close(); $('whybox')?.close(); if (!/^(home)?$/.test(id || '')) Hello.close(); for (const d of document.querySelectorAll('dialog.ear,dialog.bus,#printbox')) d.close();
  played = 0; playedId = ''; LessonView.stop(); Welcome.stop(); Sound.stop(); playing = false; finished = false; before = null; panel(null); course = /^learn-/.test(id) ? id.slice(6) : '';
  Takes.stop(); takes.hush(); rest = ''; held = false; song = fitted(songs.find(s => s.id === id)) || null; if (!song) deaf(); waiting = false; range = null; demoPedal = true; outcome = '';
  if (!song) { climb = null; $('climb').hidden = $('slipend').hidden = true; place = course ? 'learn' : Welcome.isNew(saved) ? 'welcome' : { songs: 'songs', learn: 'learn', options: 'settings' }[id] || 'home'; home = place === 'learn' ? '#learn' : '#songs'; }
  song ? stageBox.setAttribute('role', 'main') : stageBox.removeAttribute('role'); park(); document.body.dataset.view = song ? 'lesson' : course && Course.byId(course) ? 'course' : place;
  document.title = song ? `${song.title} · Piano hands` : ['home', 'welcome'].includes(place) ? 'Piano hands' : `${StartMenu.TITLES[place]} · Piano hands`;
  $('title').textContent = song ? song.title : StartMenu.TITLES[place] || ''; $('where').textContent = ''; $('where').hidden = true;
  for (const a of $('places').children) a.dataset.place === place && !song ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  if (place !== 'welcome' || song) Welcome.begin();
  if (song) {
    $('back').href = home; $('back').lastChild.textContent = home === '#learn' ? 'Learn' : 'Songs';
    const { bars, ...to } = L.placeIn(saved, song); at = to; // before refit, which may swap the song and saves the place
    if (song.mine) { Uploads.refit(id); setTimeout(() => { if (song?.id === id) Uploads.seek(id); }, 800); }
    if (bars) range = { from: bars[0], to: bars[1], part: song.cut(bars[0], bars[1] + 1) };
    open(to, true); loadPiano();
    if (autoplay) toggle(true); else if (song.mine) setTimeout(() => { if (song?.id === id) Uploads.ask(id); }); autoplay = false; // the demo starts playing as soon as it is chosen
  } else { score(); drawPlace(); scrollTo(0, 0); demo(); }
  const had = document.activeElement; if (screen && (!had || had === document.body || !had.offsetParent)) ($('stephead') || $('title')).focus({ preventScroll: true }); // the pressed button is gone: carry on from the title
  stage3d?.snap(); glide();
}
// A new screen slides in a little. It can be used at once: nothing waits for the movement.
let screen = '';
function glide() {
  const now = song ? 'lesson' : course ? 'course' : place, was = screen; screen = now; if (!was || was === now || still.matches || now === 'course') return; const d = song || was !== 'lesson' && StartMenu.ORDER.indexOf(now) > StartMenu.ORDER.indexOf(was) ? 28 : -28;
  for (const e of song ? [$('sheetbox'), $('say'), document.querySelector('footer')] : [$('place'), $('name')]) e.animate([{ opacity: 0, transform: `translateX(${d}px)` }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.3,1)' });
}
// A heart that was just tapped beats once. Everything else about pressing is in js/press.js.
addEventListener('click', e => { const b = e.target.closest?.('.like'); if (!b || still.matches) return; const now = b.isConnected ? b : b.id && $(b.id); now?.animate?.([{ scale: 0.8 }, { scale: 1.22 }, { scale: 1 }], { duration: 260, easing: 'ease-out' }); });
function loadPiano() {
  loadBacking();
  loaded = 0; missing = 0; const id = song.id;
  Sound.load([...new Set(song.whole.notes.map(n => n.midi))], f => { if (song?.id === id) { loaded = Math.min(f, 0.99); if (waiting) draw(); } }).then(failed => {
    if (failed === null || song?.id !== id) return;
    loaded = 1; missing = failed; if (waiting) { waiting = false; toggle(true); } else draw();
  });
}
function open(to, keep) { sheet.rest(); settle(); verdicts.clear(); tell('', ''); outcome = ''; roomy();
  ended = false; if (!keep) range = null; const can = L.stagesIn(range?.part || song.parts[to.part] || song.whole); Sound.stop(); waiting = false; at = can.includes(to.stage) ? to : { ...to, stage: can.at(-1) }; list = L.steps(part(), at.stage); i = -1; pos = -L.countIn(part()); sent = -1e9; passes = 0; playing = false; finished = false; judged = ''; before = null; cue = 0;
  globalThis.SightToday?.(saved, song.id);
  saved.at[song.id] = range ? { ...at, bars: [range.from, range.to] } : at; saved.last = song.id; save(); strip(); draw(); frameKeys();
}
const partName = () => at.part >= song.parts.length ? 'Back to whole song' : `Back to part ${at.part + 1}`;
function advance() {
  if (range) return open({ ...at, mode: 'loop' });
  const to = L.next(at, song);
  if (to) return open(to);
  used = !!ears; settle(); finished = true; playing = false; Sound.stop(); deaf(); save(); draw();
}
// Voice chords as a pianist would: the tune (the right hand's top note) sings and the rest is softer.
const touch = (n, together) => { const r = together.filter(m => m.hand === 'right'), tune = Math.max(...(r.length ? r : together).map(m => m.midi)); return { soft: n.midi !== tune && !n.acc, gain: (n.acc ? 1.2 : 1) / together.length ** 0.2 }; }, short = n => n.stac ? 0.5 : 1; // marks in the sheet: accents louder, staccato half as long
function sound(step) {
  const p = part(), held = pedalOn() && L.pedalSpan(p, step.t);
  if (held && Math.abs(held[0] - step.t) < 1e-6) Sound.pedal(true);
  for (const n of step.notes) { const key = Math.max(n.stac ? 0.2 : 0.5, (L.secondsAt(p, n.t + n.d) - L.secondsAt(p, n.t)) * short(n)); Sound.play(n.midi, null, { key, ring: held ? 30 : key, ...touch(n, step.notes) }); }
}
// Does the app wait for the right note? Not in a loop that climbs: that one keeps time.
const waits = () => saved.wait && !(saved.climb && song && at?.mode === 'loop');
const hearing = () => ears && waits(); // Play is "Hear it" then: the app plays, the learner listens
const here = () => at.mode === 'step' ? i : pos < 0 ? -1 : L.stepAt(list, pos);
const learned = () => { if (range || playing && hearing()) return; const day = Today.dayOf(); if (saved.ready[song.id] && saved.ready[song.id].day !== day) Today.plan(saved, [song], day); L.mark(saved, song.id, at); Today.did(saved, song, at, Today.dayOf()); save(); };
// Go straight to a note. While playing, the music carries on from there; otherwise it sounds once and waits.
function goTo(n, swiped) { // swiped: the sheet was dragged there, so nothing counts as learned
  if (!swiped) sheet.rest(); if (!swiped && judge && paced() && n === here() + 1 && !judge.done) { fades(list[here()]?.notes.map(n => n.id) || [], 'missed'); return judge.skip(); } // Next is Skip while the app waits for a note
  ended = false; n = Math.max(-1, Math.min(list.length - 1, n)); Sound.start();
  const from = here(), span = n > 0 && L.pedalSpan(part(), list[n].t); // stepping on under the same pedal lets the notes ring together
  if (playing || !(pedalOn() && span && n === from + 1 && list[from].t >= span[0] - 1e-6)) Sound.stop();
  finished = false; strike = playing ? 0 : 0.26; i = n; if (playing) cue = Math.max(0, n); // judge from the note jumped to
  pos = n < 0 ? (at.mode === 'loop' ? -L.countIn(part()) : 0) : list[n].t; sent = pos - 1e-3; zero = null; early = -1e9; join = true;
  if (n >= 0 && !playing) { if (!ears) sound(list[n]); if (at.mode === 'step' && n === list.length - 1 && !ears && !swiped) learned(); }
  judged = ''; draw();
}
const hues = (text, [right, left]) => { const l = text.toLowerCase(), out = []; let at = 0; for (;;) { const [i, w, side] = [[right, 'r'], [left, 'l']].map(([w, s]) => [l.indexOf(w.toLowerCase(), at), w, s]).filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0])[0] || []; if (i === undefined) break; out.push(text.slice(at, i), el('b', { className: side, textContent: text.slice(i, i + w.length) })); at = i + w.length; } out.push(text.slice(at)); return out.filter(Boolean); };
const jump = t => goTo(Math.max(0, L.stepAt(list, t)));
function demo() { song = null; at = { part: 0, stage: 'both', mode: 'loop' }; pos = still.matches ? 0.1 : -1; frameKeys(); }
const current = () => song || songs.find(s => s.id === 'ode-to-joy');

/* ---------- drawing the controls ---------- */
const named = () => { Names.page(); Tongue.set(Tongue.now); };
function drawPlace() {
  const dated = JSON.stringify([saved.ready, saved.recall]);
  if (Names.style !== saved.names) { Names.set(saved.names); named(); }
  const last = songs.find(s => s.id === saved.last);
  const info = { keyAt: stage3d?.keyAt, flat: !stage3d, dock: () => { const slot = $('place').querySelector('.slot'); slot ? slot.append(stageBox) : park(); stage3d?.snap(); },
    songs: [...songs].sort((a, b) => L.LEVELS.indexOf(a.level) - L.LEVELS.indexOf(b.level) || !!b.mine - !!a.mine || (a.mine ? (a.id < b.id) - (a.id > b.id) : 0)), last, now: new Date(), warmups: songs.filter(s => s.warmup), handName: HandTypes.typeOf(saved.hand).name, saved,
    resume: last ? L.resumeText(saved, last) : '', started: s => !!saved.at[s.id], people: People.list, plan: place === 'home' && Today.plan(saved, songs, Today.dayOf()), due: Recall.due(songs, saved, Today.dayOf())[0]?.id, doneIn: s => L.partsDone(saved, s), partDone: (s, p) => L.partDone(saved, s, p),
  }; if (JSON.stringify([saved.ready, saved.recall]) !== dated) save(); // today’s list and the first dates of old songs
  const redo = () => { save(); drawPlace(); }, go = {
    redraw: drawPlace, finish: id => { saved.welcome = true; save(); visit(id); }, names: v => { Welcome.put(saved, 'names', v); save(); named(); drawPlace(); }, language: async code => { if (await Languages.use(code) !== code) return false; saved.lang = code; save(); drawPlace(); document.getElementById('language')?.focus({ preventScroll: true }); return true; }, keep: k => { save(); if (k === 'names') named(); if (k === 'hand' || k === 'gender') { stage3d?.setHand(saved.hand); stage3d?.snap(); handBtn(); } }, ready: hearNotes,
    note: m => { const mine = ++noted, since = performance.now(); Sound.start(); Sound.load(Welcome.HEAR).then(() => { if (mine === noted && place === 'welcome' && !song && performance.now() - since < 700) Sound.play(m, null, { key: 0.6, ring: 0.6 }); }); }, // a recording that comes too late stays silent
    mute: () => { saved.mute = !saved.mute; Sound.mute(saved.mute); redo(); }, volume: (k, v) => { const e = document.querySelector(`#soundbox [data-vol=${k}]`); e.value = v; e.oninput(); },
    open: (id, to) => { Sound.start(); autoplay = !!songs.find(s => s.id === id)?.demo; if (to) saved.at[id] = { part: to.part, stage: to.stage, mode: to.mode }; location.hash = id; }, to: id => { location.hash = id; }, upload: () => Uploads.show(), hands: openHands, help: openHelp, 
    // From the menu on a song card. A song that comes with the app is only taken off the list, and can be brought back.
    remove: id => { if (songs.find(s => s.id === id)?.mine) return Uploads.remove(id); saved.hidden[id] = 1; if (saved.last === id) saved.last = ''; redo(); }, unhide: () => { saved.hidden = {}; redo(); },
    rename: (id, name) => { if (songs.find(s => s.id === id)?.mine) return Uploads.rename(id, name); if (name.trim()) saved.titles[id] = name.replace(/\s+/g, ' ').trim().slice(0, 80); else delete saved.titles[id]; retitle(id); redo(); },
    edit: id => { const s = songs.find(s => s.id === id); if (s) Uploads.edit(s, true); }, again: id => Uploads.again(id), fix: id => Uploads.fix(id),
    like: id => { if (saved.likes[id]) delete saved.likes[id]; else saved.likes[id] = 1; redo(); },
    look: v => { saved.look = v; save(); dress(); drawPlace(); }, safe: v => { Colours.setSafe(saved, v); save(); dress(); drawPlace(); },
    lesson: id => { location.hash = `learn-${id}`; }, learn: () => { location.hash = 'learn'; }, done: id => { saved.course[id] = 'done'; save(); }, skip: id => { saved.course[id] = 'skipped'; course ? save() : redo(); },
    goal: n => { Rewards.setGoal(saved, n); redo(); }, remind: r => { saved.remind = r; save(); }, download, people, backup,
    date: id => { const s = songs.find(s => s.id === id), now = new Date(), at = n => Today.dayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 12)); ReadyView.ask({ id, title: s.title, date: saved.ready[id]?.date || '', min: at(1), max: at(365) }, { ok: d => { Ready.set(saved, s, d, at(0)); redo(); }, drop: () => { Ready.drop(saved, id); redo(); } }); }, bus: id => { const s = songs.find(s => s.id === id), to = L.placeIn(saved, s); bus(s, s.parts[to.part] || s.whole, to.stage); }, print: id => { const s = songs.find(s => s.id === id); if (s) PrintView.open(s, download, saved.letters); }, ear: level => earTrain(level), rest: () => { saved.rest = !saved.rest; redo(); }, undate: id => { Ready.drop(saved, id); redo(); } };
  park(); course ? LessonView.show($('place'), course, info, go) : place === 'welcome' ? Welcome.draw($('place'), info, go) : StartMenu.draw(place, $('place'), info, go);
  if (!course) $('place').querySelector('.slot')?.append(stageBox);
  if (store.lost && !course && place !== 'welcome') $('place').prepend(el('p', { className: 'hint', textContent: 'This browser can’t keep your progress right now. It may be a private window, or its storage is full.' }));
}
// Hands the learner a file: through Claude where the page runs there, otherwise as an ordinary download. Resolves to false if it wasn't saved.
// Another person: the app opens again with their progress. Nothing of the one before is saved after that.
const swap = id => { save(); if (!People.use(id)) return false; store.shut = true; location.hash = 'home'; Hello.quiet(); location.reload(); };
const people = {
  use: swap, add: name => { const p = People.add(name, { lang: Tongue.now, look: saved.look }); if (p) swap(p.id); return !!p; }, rename: (id, name) => { const ok = People.rename(id, name); drawPlace(); return ok; },
  remove: async id => { const own = id === People.id; if (own) store.shut = true; const next = People.remove(id); if (next) await Promise.race([Takes.wipe(t => t.who === id).catch(() => {}), new Promise(r => setTimeout(r, 3000))]); // before the page opens again
    if (!next) { store.shut = false; return false; } if (own) { location.hash = 'home'; Hello.quiet(); location.reload(); } else drawPlace(); return true; },
};
const savedOf = id => id === People.id ? saved : L.loadProgress(People.progress(id));
const backup = {
  here: () => People.list.map(p => ({ ...p, saved: savedOf(p.id) })),
  save: async () => download(Backup.nameOf(), await Backup.make(backup.here(), await Library.all())),
  read: async file => Backup.read(await file.text(), rec => { const fresh = structuredClone({ raw: rec.raw }); Library.make(fresh, saved.hand); if (!rec.made) Object.assign(rec, fresh); L.compile({ ...rec.made, id: rec.id }); }),
  // Songs first: if the device is full, no one's progress points at a song that isn't there. A song that is here already stays as it is.
  bring: async (got, choices) => { const have = new Set([...songs, ...(await Library.all())].map(r => r.id)); let wrote = 0; for (const rec of got.songs) if (!have.has(rec.id)) { have.add(rec.id); try { await Library.put(rec); } catch (e) { console.error(e); return { error: true }; } }
    save(); for (const [p, to] of choices) { if (!to) continue; const ok = to === 'new' ? People.add(p.name, p.saved, p.id) : People.keep(to, Backup.merge(savedOf(to), p.saved)); if (ok) wrote++; else if (!wrote) return { error: true }; else break; } // someone is back already: open the app again with them, rather than writing over it
    store.shut = true; location.hash = 'home'; Hello.quiet(); location.reload(); },
};
async function download(filename, data) {
  try { const d = await globalThis.claude?.use?.('downloads'); if (d) { await d.save({ filename, data }); return true; } } catch (e) { console.warn(e); return false; }
  const a = el('a', { href: URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: 'text/calendar' })), download: filename }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); return true;
}
// Sheet music: under the title with the hands below it, or filling the screen.
const sheet = createSheet($('sheet')), VIEWS = [['with', 'Hands and sheet'], ['only', 'Sheet only']];
// On its own the sheet shows the whole song, so a beat on the paper is this much later than a beat of the part.
const offset = () => saved.sheet === 'only' ? song.whole.bars[part().from - 1] || 0 : 0;
sheet.onpick = t => { const b = t - offset(); if (b >= part().beats - 1e-6 || b < -1e-6) { open({ part: song.parts.length > 1 ? song.parts.length : 0, stage: at.stage, mode: at.mode }); jump(t); } else jump(b); }; new ResizeObserver(() => { if (song) sheet.size().catch(() => {}); }).observe($('sheet'));
// Dragging the sheet sideways takes the hands, the keys and the marker along. Pulled far past the end, it opens the part next to this one.
const beside = side => { const n = at.part + side; return !range && side && at.part < song.parts.length && n >= 0 && n < song.parts.length ? n : -1; };
let moving = false; // the sheet is being dragged: nothing is judged
sheet.onswipe = {
  start() { moving = true; if (playing || waiting) toggle(false); judge = null; judged = ''; finished = false; draw(); },
  move(t) { const n = L.stepAt(list, t); if (n < 0 || n === here()) return; Sound.stop(); i = n; pos = list[n].t; sent = pos - 1e-3; strike = 0; draw(); },
  end(t) { moving = false; goTo(Math.max(0, L.stepAt(list, t)), true); }, cancel() { moving = false; if (song) draw(); },
  edge(side, far) { const n = beside(side), e = $('beside'); e.hidden = n < 0; if (n < 0) return false; if (e.part !== n) { e.part = n; e.textContent = `Part ${n + 1}`; } e.className = `${side < 0 ? 'before' : 'after'}${far ? ' armed' : ''}`; return true; },
  turn(side) { moving = false; const part = beside(side); if (part < 0) return; open({ ...at, part }); if (side < 0) goTo(list.length - 1, true); },
};
function score() {
  const v = song ? saved.sheet : ''; document.body.dataset.sheet = v; $('sheetbox').hidden = !v; $('sheetbox').setAttribute('role', v === 'only' ? 'main' : 'region'); $('sheetbtn').textContent = v === 'only' ? 'Show hands' : 'Full screen';
  (v === 'only' ? $('sheetbox') : $('stage')).append($('count')); (v === 'only' ? $('sheetbox') : $('say')).append($('heard')); if (v === 'only') $('sheetbox').append($('sheetedit'), $('sheetbtn')); else { if (phone.matches) $('say').append($('sheetedit'), $('sheetbtn')); else $('tools').prepend($('sheetedit'), $('sheetbtn')); } if (!phone.matches) $(v === 'only' ? 'sheetbox' : 'say').append($('listen')); else if ($('listen').parentNode !== $('tools')) $('tools').prepend($('listen')); if (!v) return sheet.clear(); signs();
  const only = v === 'only', w = $('sheet').clientWidth || innerWidth; sheet.show(song, only ? song.whole : part(), at.stage, { line: !only, zoom: only ? (w < 560 ? 1 : w < 900 ? 1.2 : 1.4) : undefined }).then(painted).catch(e => console.error(e));
}
sideways.addEventListener('change', () => { speedy(false); more(false); if (song) draw(); });
phone.addEventListener('change', () => { speedy(false); roomy(); if (song) { score(); draw(); } });
function view(v) { saved.sheet = v; save(); score(); draw(); }
$('sheetbtn').onclick = () => view(saved.sheet === 'only' ? 'with' : 'only');
// Sheet music for the part on screen, with its signs and its pedal line.
function strip() {
  const p = part(); for (const h of L.HANDS) p[h + 'Steps'] ||= L.steps(p, h);
  document.body.dataset.stage = at.stage; document.body.dataset.letters = saved.letters ? 'on' : 'off'; score();
}
function signs() {
  sheet.weak(song.demo || song.warmup ? [] : Slips.weak(saved, song.id));
  const wide = new Set(saved.sheet === 'only' ? song.parts.flatMap(p => HandTypes.tooWide(p, 'both', saved.hand).map(n => n.id)) : HandTypes.tooWide(part(), 'both', saved.hand).map(n => n.id));
  sheet.flag(song.whole.notes.flatMap(n => wide.has(n.id) ? [{ id: n.id, sign: '!', title: 'Too wide for the chosen hand' }] : []));
  sheet.pedal(pedalOn() ? (saved.sheet === 'only' ? song.whole : part()).pedal : [], song.guessed ? 'Suggested pedal' : '');
}
// A row of choices. The buttons stay the same ones, so focus and movement carry on when the choice changes.
const picks = (id, opts, now, fn) => {
  const box = $(id); if ([...box.children].map(b => b.value).join() !== opts.map(o => o[0]).join()) box.replaceChildren(...opts.map(([value]) => el('button', { value })));
  opts.forEach(([value, text, full], i) => { const b = box.children[i]; if (b.textContent !== text) b.textContent = text; b.onclick = () => fn(value); b.setAttribute('aria-pressed', value === now); if (full) b.ariaLabel = full; });
};
function draw() {
  referee();
  const p = part(), n = here(), last = at.mode === 'step' && i === list.length - 1, step = list[n], to = range ? { ...at } : L.next(at, song);
  const names = song.parts.length;
  const box = $('parts'), count = names + (names > 1); // the buttons stay the same ones while the song does
  if (box.song !== song.id || box.children.length !== count) { box.song = song.id; box.replaceChildren(...Array.from({ length: count }, () => el('button'))); }
  [...box.children].forEach((b, n) => {
    const whole = n === names, ok = L.partDone(saved, song, n), face = (whole ? 'Whole song' : names === 1 ? 'Part 1' : String(n + 1)) + (ok ? TICK : '');
    if (b.face !== face) b.innerHTML = b.face = face;
    b.onclick = () => open(whole ? { part: n, stage: 'both', mode: 'loop' } : { part: n, stage: L.stagesIn(song.parts[n])[0], mode: 'step' });
    b.ariaLabel = `${whole ? 'Whole song' : `Part ${n + 1}`}${ok ? ', learned' : ''}`; b.setAttribute('aria-pressed', n === at.part && !range);
  });
  const spotName = range ? `Bars ${range.from} to ${range.to}` : names === 1 ? '' : at.part === names ? 'Whole song' : `Part ${at.part + 1} of ${names}`; if ($('where').textContent !== spotName) { $('where').textContent = spotName; $('where').ariaLabel = `${spotName}, choose a part`; } $('where').hidden = !spotName;
  const short = innerWidth <= 1340 || sideways.matches;
  picks('stages', [['right', short ? 'Right' : 'Right hand', 'Right hand'], ['left', short ? 'Left' : 'Left hand', 'Left hand'], ['both', short ? 'Both' : 'Both hands', 'Both hands']].filter(([v]) => L.stagesIn(p).includes(v)), at.stage, stage => open({ ...at, stage, mode: range ? at.mode : 'step' }, true));
  picks('modes', [['step', 'Step'], ['loop', 'Loop']], at.mode, mode => open({ ...at, mode }, true));
  picks('views', VIEWS, saved.sheet, view);
  $('modenote').textContent = at.mode === 'step' ? 'One note at a time. It waits for you.' : `Counts ${COUNTS[L.counts(p)] || L.counts(p)} beats, then plays the part again and again.`;
  $('barfrom').value = p.from; $('barto').value = p.from + p.bars.length - 1; $('barwhole').hidden = !range; $('barwhole').textContent = partName();
  $('click').setAttribute('aria-pressed', saved.click); $('backing').setAttribute('aria-pressed', saved.backing); $('mute').setAttribute('aria-pressed', !saved.mute);
  climbing(); showTempo();
  picks('speeds', [[0.25, '25%', '25%, quarter speed'], [0.5, '50%', '50%, half speed'], [0.75, '75%', '75%, three-quarter speed'], [1, '100%', '100%, the song\'s own speed']], speedNow(), v => { setSpeed(v); setTimeout(() => speedy(false), still.matches ? 0 : 240); }); // the highlight arrives before the box goes
  const own = Uploads.speedOf(song.id); $('ownspeed').hidden = !own; if (own && document.activeElement !== $('ownbpm')) $('ownbpm').value = own.bpm;
  $('letters').setAttribute('aria-pressed', saved.letters);
  $('climbon').setAttribute('aria-pressed', !!saved.climb); $('climbnote').textContent = !saved.climb || song.demo ? '' : at.mode !== 'loop' ? 'Choose Loop to use it.' : ears ? 'A clean round goes a step faster. Two rounds with slips go a step back.' : 'Each round goes a step faster. Turn on Listen, and only clean rounds do.';
  $('fadeon').setAttribute('aria-pressed', saved.fade); earWait(); $('fadenote').textContent = !saved.fade || song.demo ? '' : ears ? 'The hands fade where you play right, and come back where you slip.' : 'Turn on Listen, so the app knows which notes you play right.';
  $('handsback').hidden = !saved.fade || !Object.keys(saved.known[song.id] || {}).length;
  $('bpmnote').replaceChildren(...(own?.found ? [`${own.found.sure ? '' : 'About '}${own.bpm} BPM, found on `, el('a', { href: own.found.url, target: '_blank', rel: 'noopener', textContent: own.found.site }), '. Type another number if you like.'] : [own ? own.sheet ? own.set ? `${own.bpm} BPM is printed on your sheet${own.more ? ', and it changes speed later' : ''}. Type another number if you like.` : `${own.bpm} BPM looks like the speed printed on your sheet. Type another number if it isn’t.` : own.set ? 'You chose what 100% means.' : own.seeking ? 'Looking up how fast this song goes…' : `${own.none ? 'The web gave no clear answer' : 'The sheet doesn’t say how fast this song goes'}, so 100% is a guess: ${own.bpm} BPM. Type the real speed if you know it.` : p.tempo.length > 1 ? 'This song changes speed. All its speeds move together.' : `The song's own speed is ${L.bpmAt(p, 0, 1)} BPM.`]));
  const guess = own && !own.set && !own.seeking; $('bpmfind').hidden = !guess || own.off; $('bpmfind').textContent = own?.none ? 'Look again' : 'Look up the speed'; $('bpmweb').hidden = !guess || !(own.off || own.none) || !BpmLookup.worth(own.title); if (guess) $('bpmweb').href = BpmLookup.searchUrl(own.title);
  $('pedal').setAttribute('aria-pressed', pedalOn());

  weakCard(); let text, tip = '';
  if (finished) { text = `You reached the end of ${song.title}.`; if (!song.warmup && !song.demo) tip = saved.stars[song.id] ? `Your best so far: ${saved.stars[song.id]} of 3 stars.` : outcome || (used ? 'Play the whole song, first note to last, while the app listens to earn stars.' : Rewards.why(null)); }
  else if (at.mode === 'step') {
    text = i < 0 ? L.placeText(p, at.stage) : L.describe(step);
    if (i < 0 && at.part === 0) tip = { right: Names.say('Middle C is the C nearest the middle of your piano, just left of a pair of black keys. It has a black dot here.'), left: text.includes(`low ${L.letter(60)}`) ? Names.say('Low C is the next C to the left of middle C.') : '', both: 'Go slowly. The keys to press light up for both hands together.' }[at.stage];
    if (last && step && !playing) text += ' This is the last note.';
  } else if (!playing && step) text = L.describe(step);
  else {
    text = (range && !passes ? `Looping ${range.from === range.to ? 'bar ' + range.from : `bars ${range.from} to ${range.to}`}. ` : '') + (passes ? `Played ${passes === 1 ? 'once' : passes + ' times'}. Keep going until it feels easy, then move on.` : `${playing ? 'Count' : 'Press Play, count'} ${COUNTS[L.counts(p)] || L.counts(p)} beats, then play along with ${at.stage === 'both' ? '' : 'the '}${STAGE[at.stage]}.`);
  }
  if (pedalOn() && !finished && !playing) tip = i < 0 && at.mode === 'step' ? `${song.guessed ? 'Your file has no pedal marks, so the app suggests when to press.' : tip} Use the pedal on the right, with your right foot.`.trim() : step ? L.pedalText(p, step.t) : tip;
  else if (own && !own.set && i < 0 && at.mode === 'step' && !finished) tip = own.seeking ? 'Looking up how fast this song goes…' : `This sheet doesn’t say how fast to play, so ${own.bpm} BPM is a guess. You can change it under Practice.`;
  const shown = step && (at.mode === 'step' || !playing), due = finished ? null : shown ? step : i < 0 && at.mode === 'step' ? list[0] : null; words(due, !shown, text, rest ? 'Time to rest your hands' : finished ? '' : reachShort(p, shown ? step : null));
  if (song.fit && i < 0 && !playing && !finished) tip = 'Wide chords are changed to fit your hand. The tune is the same.';
  const reach = !finished && reachText(p, step && !playing ? step : null); if (reach) tip = `${reach} ${step ? tip : ''}`.trim();
  if (loaded < 1 && !waiting && i >= 0 && !saved.mute && !reach) tip = 'The piano sound is still loading.';
  if (missing && !saved.mute) tip = 'Some piano recordings didn\'t load. Check your connection, then reload the page.';
  if (rest) tip = rest === 'time' ? 'You have been playing for 20 minutes. Let your hands rest for a few minutes.' : 'Your hands have stretched a lot. Shake them loose and rest for a minute.';
  $('caption').parentElement.ariaLive = playing ? 'off' : 'polite'; // a screen reader must not talk over the music
  const spoken = Tongue.say(text), sides = Tongue.now !== 'en' && ['right hand', 'left hand'].map(w => Tongue.say(w)); // the words for a hand are in its colour
  if ($('caption').textContent !== spoken) $('caption').replaceChildren(...(sides ? hues(spoken, sides) : text.split(/((?:right|left)(?= fingers? | \w+ ?\w* \()|\b(?:right|left)(?= ?:)|\b(?:right|left) hand\b)/i).map((s, k) => k % 2 ? el('b', { className: s[0].toLowerCase(), textContent: s }) : s)));
  if ($('tip').textContent !== tip) $('tip').textContent = tip; $('tip').hidden = !tip;
  whyBtn(p, shown && at.mode === 'step' && !playing && !finished ? step : null);
  const say = $('say'); if (here() < 0) roomy(); else if (say.offsetHeight > tall) say.style.minHeight = (tall = say.offsetHeight) + 'px'; // the words keep the room they once needed, so the hands below don't jump from note to note

  checkBtn();
  const loop = at.mode === 'loop', busy = judge && paced() && !judge.done, next = $('next'), on = $('onward'), play = $('play');
  const name = range ? partName() : to && (to.part === song.parts.length ? 'Next: whole song' : to.mode === 'loop' ? 'Now loop it' : to.part !== at.part ? `Next: part ${to.part + 1}` : `Next: ${STAGE[to.stage]}`);
  const ready = finished || (loop ? passes > 0 && !(busy && n > 0) : last && !playing && !busy);
  const had = document.activeElement;
  $('prev').hidden = play.hidden = finished; $('again').hidden = !finished; const up = faster(); $('again').textContent = up ? `Again at ${L.percent(up)}` : 'Play it again'; $('prev').disabled = busy ? n < 1 : n < 0;
  const hear = hearing();
  const face = waiting ? `Loading ${Math.round(loaded * 100)}%` : (playing ? PAUSE : PLAY) + `<span>${playing ? 'Pause' : hear ? 'Hear it' : 'Play'}</span>`; if (play.face !== face) play.innerHTML = play.face = face; play.ariaLabel = playing ? 'Pause' : hear ? 'Hear it' : 'Play';
  next.hidden = finished || ready && !busy; if (ready && busy) $('prev').hidden = true; next.disabled = n >= list.length - (judge && paced() && !judge.done ? 0 : 1); next.firstChild.textContent = judge && paced() ? 'Skip' : 'Next';
  on.hidden = !ready; on.textContent = finished ? 'Choose another song' : name || 'Finish song';
  const run = loop || playing; on.className = ready ? 'lead' : ''; play.className = run && !ready ? 'lead' : ''; next.className = run ? '' : 'lead'; $('prev').className = '';
  if (had?.parentElement === $('go') && (had.disabled || had.hidden)) [on, next, play].find(b => !b.hidden && !b.disabled)?.focus({ preventScroll: true }); // a button that goes away hands the keyboard to the next one
}
// "Why this finger?": a quiet button under the words in Step mode. Pressing it puts the reason in its place, for this note only.
const handSteps = new WeakMap(); let whyAt = null;
function reasons(p, step) {
  let by = handSteps.get(p); if (!by) handSteps.set(p, by = Object.fromEntries(L.HANDS.map(h => [h, L.steps(p, h)])));
  return L.HANDS.map(hand => { const notes = step.notes.filter(n => n.hand === hand); if (!notes.length) return null; const k = by[hand].findIndex(s => Math.abs(s.t - step.t) < 1e-6); if (k < 0) return null; for (const n of notes) { const r = WhyFinger.of(by[hand], k, n, saved.hand); if (r) return { hand, say: r.say }; } return null; }).filter(Boolean);
}
function whyBtn(p, step) {
  const b = $('why'); if (!step) return fitBtn(b, p); const list = reasons(p, step), key = list.length ? `${at.part} ${step.t} ${at.stage}` : ''; b.hidden = !key; if (!key) return; const on = whyAt === key, face = `${on} ${list.map(r => r.say)}`; b.onclick = () => { whyAt = on ? null : key; draw(); };
  b.setAttribute('aria-expanded', on); b.ariaLive = on ? 'polite' : 'off'; if (b.face === face) return; b.face = face;
  b.replaceChildren(...(on ? list.flatMap(r => [...(list.length > 1 ? [el('b', { className: r.hand, textContent: r.hand === 'right' ? 'Right' : 'Left' }), ' '] : []), el('span', { textContent: r.say }), ' ']) : ['Why this finger?']));
}
// Before the first note the same button offers to change the chords this hand can't reach, or to put them back.
const stuck = new WeakMap(); // songs where nothing could be changed for this hand
function fitBtn(b, p) {
  const ask = here() < 0 && !playing && !waiting && !finished && !song.demo && !song.warmup && stuck.get(song) !== saved.hand, text = !ask ? '' : song.fit ? 'Put the written notes back' : !saved.fit[song.id] && HandTypes.tooWide(p, at.stage, saved.hand).length ? 'Change them to fit my hand' : '';
  b.hidden = !text; b.face = text; b.removeAttribute('aria-expanded'); b.ariaLive = 'off'; if (!text) return; if (b.textContent !== text) b.textContent = text;
  b.onclick = () => {
    if (song.fit) delete saved.fit[song.id]; else if (FitHand.make(song, saved.hand).changes.length) saved.fit[song.id] = 1; else { stuck.set(song, saved.hand); draw(); tell('', 'These chords can’t change without losing the tune. Roll them from the lowest note up.'); return $('play').focus({ preventScroll: true }); }
    delete saved.known[song.id]; save(); refit(); (b.hidden ? $('play') : b).focus({ preventScroll: true });
  };
}
// On a phone: one short line, such as "Right 1 2 3 5, hold 6 beats". The full sentence stays for screen readers. A warning about a stretch shows even when the words are hidden.
function words(step, first, text, warn) {
  const one = step?.notes.length === 1 && !step.held.length ? step.notes[0] : null; // one note: there is room for its letter
  const line = step ? L.brief(step).map(b => el('span', { className: b.hand }, el('b', { textContent: STAGE[b.hand].split(' ')[0].replace(/^./, c => c.toUpperCase()) }), ` ${b.fingers.join(' ')} `, one ? `on ${Names.note(L.letter(one.midi))} ` : '', el('i', { textContent: first ? '' : b.hold ? `hold ${b.hold}` : 'keep down' }))) : [];
  if (first && line.length) line.unshift(el('span', {}, el('i', { textContent: 'Get ready' })));
  $('brief').replaceChildren(...(warn ? [el('span', { className: 'warn', textContent: warn })] : []), ...line); $('say').classList.toggle('short', !!line.length); $('say').classList.toggle('empty', !saved.words && !warn && !finished); $('say').classList.toggle('over', finished);
  document.body.dataset.words = saved.words ? 'on' : 'off'; $('words').setAttribute('aria-pressed', saved.words);
}
// The bars that go wrong most: at the end of a song over the keys, and always under Practice.
function weakCard() {
  const rows = song && !song.demo && !song.warmup ? Slips.weak(saved, song.id) : [], key = JSON.stringify(rows), go = (bar, hand) => { range = { from: bar, to: bar, part: song.cut(bar, bar + 1) }; panel(null); open({ ...at, stage: hand, mode: 'loop' }, true); };
  for (const [id, on] of [['slipend', finished], ['slipbars', true]]) { const box = $(id), now = on ? key : '[]'; box.hidden = now === '[]'; if (box.now === now) continue; box.now = now; SlipsView.draw(box, on ? rows : [], { onpick: go, reduced: still.matches || id === 'slipbars' }); }
}
/* ---------- speed that climbs, and hands that fade ---------- */
let held = false; // the music waits before the next round until everything heard in this one has counted
let climb = null; // js/climb.js, while a loop is open and the switch is on
function climbing() {
  const on = saved.climb && at.mode === 'loop' && !song.demo, key = on && [song.id, range ? `${range.from}-${range.to}` : at.part, at.stage].join(), box = $('climb');
  if (!on) climb = null; else if (climb?.key !== key) { climb = Climb.start(key, saved.climb); saved.speeds[song.id] = climb.now; save(); }
  box.hidden = !climb || finished; if (climb) Climb.draw(box, climb);
}
// A round has ended. r: what was heard, or null when the app doesn't listen. A new speed counts the learner in again.
function climbs(r) {
  if (!climb) return; const was = climb.now, stop = held; held = false; climb = Climb.next(climb, r); saved.speeds[song.id] = climb.now; save(); if (playing && (stop || climb.now !== was)) { Sound.unqueue(); Sound.fadeMusic(); pos = -L.countIn(part()); sent = pos - 1e-3; zero = null; early = -1e9; join = true; before = null; } draw();
}
$('climbon').onclick = () => { saved.climb = saved.climb ? 0 : Math.min(speedNow(), 0.75); if (playing) toggle(false); save(); if (saved.climb && at.mode !== 'loop') open({ ...at, mode: 'loop' }, true); else draw(); };
$('fadeon').onclick = () => { saved.fade = !saved.fade; save(); draw(); };
$('handsback').onclick = () => { delete saved.known[song.id]; save(); draw(); $('fadeon').focus({ preventScroll: true }); };
function fades(ids, state) { // ids: the notes it is about. A note the learner skips counts as a slip.
  if (!saved.fade || song.demo) return; const known = saved.known[song.id] ||= {}, all = list.flatMap(s => s.notes); if (!['right', 'missed', 'wrong'].includes(state)) return;
  for (const id of ids) state === 'right' ? Fading.hit(known, id) : Fading.slip(known, all, id); save();
}
// How clearly each hand shows: as much as the least known of its notes now, or its next ones, needs.
function faint(ns, from, to) { const known = saved.fade && song && !song.demo && !finished && saved.known[song.id]; return known ? Object.fromEntries(L.HANDS.map(h => { const mine = ns.filter(n => n.hand === h), q = mine.filter(n => n.t + n.d > from && n.t < to); return [h, Fading.seen(known, q.length ? q : mine.filter(n => n.t >= to).slice(0, 1))]; })) : null; }
/* ---------- resting the hands ---------- */
// What the hands did is added up note by note (js/rest-hands.js). It is only said while nothing plays, and never while the learner is busy.
let tired = Rest.start(0), rest = '', restAt = -2, restT = 0, restOn = 0;
function resting(dt) {
  restT += dt; if (!song || song.demo) { if (restT > 3) { Rest.pause(tired, restT); restT = 0; } return; }
  const k = here(), plays = playing ? pos >= 0 && !hearing() : true; // "Hear it" is the app playing
  if (k >= 0 && k !== restAt && plays && !finished) { const gap = Math.max(0, restT - 3), took = Math.min(3, restT); if (gap) Rest.pause(tired, gap); const hands = L.HANDS.map(h => list[k].notes.filter(n => n.hand === h)).filter(l => l.length); if (hands.length && rest) { rest = ''; draw(); }
    hands.forEach((l, i) => { Rest.step(tired, l, saved.hand, took); if (i) { tired.now -= took; tired.play -= took; } }); restT = 0; }
  restAt = k; if (restT > 3 && restT - 3 > 1) { Rest.pause(tired, restT - 3); restT = 3; restOn += 1; } else if (restT < 1) restOn = 0;
  if (!rest && saved.rest && !playing && !waiting && (finished || restOn >= 2)) { const d = Rest.due(tired); if (d) { rest = d.why; Rest.rested(tired); draw(); } }
}
let gone = 0;
function wordy(on) { saved.words = on; save(); draw(); clearTimeout(gone); if (on || !$('hush').offsetParent && !sideways.matches) return; $('say').classList.add('bye'); gone = setTimeout(() => $('say').classList.remove('bye'), 2600); } // says for a moment where to find them again
$('hush').onclick = () => { wordy(false); $('more').focus({ preventScroll: true }); }; $('words').onclick = () => { wordy(!saved.words); $('say').classList.remove('bye'); };
/* ---------- hand type ---------- */
function reachShort(p, step) {
  if (!step) { const n = playing ? 0 : HandTypes.tooWide(p, at.stage, saved.hand).length; return n ? `${n} ${n === 1 ? 'chord' : 'chords'} too wide, marked !` : ''; }
  const fits = L.HANDS.map(h => HandTypes.fit([...step.held, ...step.notes].filter(n => n.hand === h), saved.hand)); return fits.includes('wide') ? 'Too wide: lowest note first' : fits.includes('stretch') ? 'Big stretch: stop if it hurts' : '';
}
// Warn about chords this hand can't reach: about the chord on screen, or before starting, about the whole part.
function reachText(p, step) {
  const { name } = HandTypes.typeOf(saved.hand), who = name.toLowerCase();
  if (!step) {
    const n = playing ? 0 : HandTypes.tooWide(p, at.stage, saved.hand).length;
    return n ? `${n === 1 ? 'One chord here is' : `${n} chords here are`} too wide for the ${who}. ${n === 1 ? 'It has' : 'They have'} a yellow ! above.` : '';
  }
  const fits = L.HANDS.map(h => [h, HandTypes.fit([...step.held, ...step.notes].filter(n => n.hand === h), saved.hand)]), bad = fits.filter(([, f]) => f === 'wide').map(([h]) => h), tight = fits.filter(([, f]) => f === 'stretch').map(([h]) => h);
  if (bad.length) return `Too wide for the ${who} (${bad.join(' and ')}). Don't force it: play the lowest note first, then the others quickly, with the pedal down.`;
  return tight.length ? `A big stretch for the ${who} (${tight.join(' and ')}). Stop if it hurts.` : '';
}
/* ---------- checking what the learner plays ---------- */
// ears: 'microphone' or 'cable' while one is on. judge: decides about the notes on screen (js/judge.js). verdicts: what it said, by note id.
let ears = '', judge = null, judged = '', verdicts = new Map(), before = null, cue = 0; // before: the round that just ended. cue: the first step to judge when playing along
// The learner sets the pace: the app stays on a note until it is right. With waiting switched off, Play and Loop keep time instead.
const paced = () => !playing && (at.mode === 'step' || waits());
const nameOf = midi => Names.note(song.whole.notes.find(n => n.midi === midi)?.name || L.letter(midi)); // the song's own name for a black key
const names = notes => [...new Set(notes.map(n => nameOf(n.midi)))].join(', ');
function tell(sign, text) { const e = $('heard'); e.hidden = !text; e.className = sign; e.replaceChildren(el('b', { ariaHidden: 'true', textContent: { right: '✓', wrong: '✕', unsure: '?' }[sign] || '' }), text); }
// Called from draw(): starts a new judge whenever the notes, the hand, the speed or the way of playing changed.
let ended = false; // a run in Step mode has just ended: its result stays, and nothing new is judged until the learner moves
function referee() {
  const on = ears && song && list.length && !finished && !waiting && !ended && !moving && (paced() || playing && !waits()), key = on ? [song.id, at.part, range?.from, range?.to, at.stage, at.mode, playing, ears, waits(), speedNow()].join() : '';
  if (ears === 'microphone') Sound.hush(!saved.phones && !(playing && waits())); // "Hear it" may sound: nothing is judged then
  if (key === judged) return; judged = key; judge = null; if (!on) return;
  const p = part(), other = at.stage === 'both' ? [] : L.steps(p, at.stage === 'right' ? 'left' : 'right'), wait = !playing;
  if (wait && here() < 0) { i = 0; pos = list[0].t; }
  let from = Math.max(0, here()); if (playing) { from = list.findIndex((s, k) => k >= cue && s.t >= pos - 1e-6); if (from < 0) from = list.length; }
  for (const s of list.slice(from)) for (const n of s.notes) verdicts.delete(n.id); painted();
  const j = judge = Judge.create({ steps: list, waitFor: wait, source: ears, others: other, time: secs, from }); j.whole = !from; j.t0 = performance.now() / 1000 - secs(pos);
  j.onchange = ({ note, state, step }) => {
    if (note.id !== undefined) { verdicts.set(note.id, state); painted(); fades([note.id], state); } else if (state === 'wrong' && list[step]) fades(list[step].notes.map(n => n.id), state);
    const left = wait && list[step] ? list[step].notes.filter(n => verdicts.get(n.id) !== 'right') : [], name = nameOf(note.midi);
    if (state === 'right') tell('right', left.length ? `${name} is right. Still to play: ${names(left)}.` : `${name} is right.`);
    else if (state === 'wrong') tell('wrong', left.length ? `That was ${name}. Play ${names(left)}.` : `That was ${name}.`);
    else if (state === 'missed') tell('wrong', `Missed ${name}.`);
    else if (state === 'unsure') tell('unsure', wait ? `Not sure about ${name}. Play it again, or press Skip.` : `Not sure about ${name}. It doesn't count against you.`);
  };
  if (wait) j.onstep = k => {
    if (k + 1 < list.length) { i = k + 1; pos = list[i].t; if (!list[k].notes.some(n => verdicts.get(n.id) === 'right')) ask(k + 1); return draw(); }
    if (at.mode === 'loop') { passes++; i = 0; pos = list[0].t; judged = ''; } learned(); draw(); result(j);
  };
  wait ? ask(from) : pos < 0 && passes === 0 && tell('', 'Play along after the count.');
}
function ask(k) { tell('', `Play ${names(list[k].notes)}.`); }
function result(j, round) {
  const r = j.result(); if (round && at.mode === 'loop') climbs(r); if (!r.checked && !r.unsure) return;
  if (!song.demo && !song.warmup) { const heard = j.slips(); if (heard.length) { Slips.add(saved, song.id, heard, Today.dayOf()); save(); sheet.weak(Slips.weak(saved, song.id)); weakCard(); } }
  tell(r.checked && r.share === 1 ? 'right' : '', [r.checked ? `${r.right} of ${r.checked} notes right` : 'No notes checked for sure', r.unsure && `${r.unsure} not sure`, r.skipped && `${r.skipped} skipped`].filter(Boolean).join(', ') + '.');
  if (range || part().beats < song.whole.beats - 1e-6 || song.demo || song.warmup) return; // stars are for a whole song, with every hand it has
  const all = at.stage === L.stagesIn(song.whole).at(-1), n = all ? Rewards.stars(r, j.whole) : null; if (n) { saved.stars[song.id] = Math.max(n, saved.stars[song.id] || 0); save(); }
  outcome = n ? '' : !all ? 'Play it with both hands to earn stars.' : n === 0 ? 'Half of the notes right earns the first star.' : Rewards.why(r, j.whole); $('heard').append(' ', n ? Rewards.badge(n) : outcome);
}
// A round of playing along has ended. The microphone answers late, so its last notes still count for this round.
let outcome = '', used = false; // why the last run earned no star; whether the app was listening when the song was finished
function settle() { const j = before; if (!j) return; before = null; j.at(1e6); result(j, true); }
function over(p) { const j = judge; judged = ''; judge = null; cue = 0; if (!j) return; ended = at.mode === 'step'; before = j; const last = list.at(-1), end = performance.now() / 1000; j.end = Math.min(end + 0.45, Math.max(end, last ? j.t0 + secs(last.t) + 0.45 : 0)); if (at.mode === 'loop') { held = !!climb && playing; j.onchange = ({ note, state }) => { if (note.id !== undefined) fades([note.id], state); }; } setTimeout(() => { if (before === j && ears) settle(); }, ears === 'microphone' ? 1360 : 460); } // the new round shows its own signs
const painted = () => { if (song) sheet.mark([...verdicts].map(([id, state]) => ({ id, state }))); }; // signs on the sheet music
// Practising without a piano (js/bus.js), from a song or from its menu.
function bus(s, p, stage) {
  if (playing || waiting) toggle(false); deaf(); panel(null); Sound.start(); Sound.load([...new Set(s.whole.notes.map(n => n.midi))]).catch(() => {});
  Bus.open({ song: s, part: p, stage, still: still.matches, sound: (n, seconds) => { Sound.start(); Sound.play(n.midi, null, { key: seconds, ring: seconds }); }, onsound: on => Sound.mute(on ? false : saved.mute), onclose: () => { Sound.stop(); Sound.mute(saved.mute); if (!song) return; if (loaded < 1 || s.id !== song.id) loadPiano(); draw(); } });
}
const beatOf = (j, t) => toBeat(t - j.t0);
const judgeAt = t => before && t < before.end ? before : judge;
let own = 0; // the microphone may still hear the app itself up to this moment
function heard(midi, t, sure = true) { if (t < own) return; touched = performance.now(); const j = judgeAt(t); if (!j) return; j === judge && paced() ? j.play(midi, undefined, sure) : j.play(midi, beatOf(j, t), sure); }
function listening(kind) { // kind: 'microphone', 'cable' or '' for off
  const was = ears; ears = kind; judged = ''; ended = false; if (!kind) { settle(); judge = null; verdicts.clear(); tell('', ''); if (song) painted(); }
  document.body.classList.toggle('hearing', !!kind); if (!Takes.on) $('listen').children[1].textContent = kind ? 'Listening' : 'Listen'; $('listen').classList.toggle('lead', !!kind); $('level').style.scale = '0 1';
  $('mic').textContent = kind === 'microphone' ? 'Stop listening' : 'Listen with the microphone'; $('cable').textContent = kind === 'cable' ? 'Stop using the cable keyboard' : 'Use a cable keyboard';
  if (song && was !== kind) { if (playing || waiting) toggle(false); if (kind && finished) return open({ ...at }); draw(); } // turned on at the end of a song: from the start, so there is something to hear
}
// "Play by ear" opens over the Learn page. A piano on a cable plays along when the browser already allows it.
function earTrain(level) {
  deaf(); Sound.start(); Sound.mute(false); const ready = Sound.load([53, 55, 57, 59, 60, 62, 63, 64, 65, 67, 69, 71, 72]).catch(() => {});
  const view = EarView.open({ level, saved, ready, still: still.matches, sound: (m, seconds) => { Sound.start(); Sound.play(m, null, { key: seconds, ring: seconds }); }, onchange: save, onclose: () => { over = true; Midi.close(); Sound.stop(); Sound.mute(saved.mute); save(); if (song || course) return; drawPlace(); document.getElementById(`ear-${level}`)?.focus({ preventScroll: true }); } }); let over = false;
  navigator.permissions?.query({ name: 'midi' }).then(p => { if (p.state === 'granted' && !over) Midi.connect({ onnote: m => view.key(m), onrelease() {}, onstate() {} }); }).catch(() => {});
}
function deaf() { Takes.stop(); takes.hush(); Listen.stop(); Midi.close(); if (ears) listening(''); }
const earWait = () => { $('waitnote').textContent = (song ? waits() : saved.wait) ? 'It stays on a note until you play it, or every note of a chord. Skip is always there.' : 'Loop and Play keep going at the speed you chose. Step still waits for you.'; };
function earSwitches() {
  $('waitfor').setAttribute('aria-pressed', saved.wait); earWait();
  $('phones').setAttribute('aria-pressed', saved.phones); $('quiet').textContent = saved.phones ? 'The app may sound while the microphone listens.' : Listen.QUIET; $('accuracy').textContent = Listen.ACCURACY;
}
// Recording: the Listen button shows the time and stops it, so the panel can be closed while playing.
const takes = TakesView($('recbox'), { song: () => song, who: People.id, before: () => { deaf(); if (playing || waiting) toggle(false); },
  changed: () => { clearInterval(takes.timer); document.body.classList.toggle('recording', Takes.on); const b = $('listen').children[1]; if (!Takes.on) { b.textContent = ears ? 'Listening' : 'Listen'; return; } panel(null); const show = () => { b.textContent = `Stop ${Takes.clock(Takes.secs)}`; }; show(); takes.timer = setInterval(show, 500); } });
const said = words => { $('earstate').textContent = words; };
$('mic').onclick = () => {
  if (ears === 'microphone') { deaf(); return said(Listen.WORDS.stopped); } deaf(); Sound.start();
  Listen.start({ headphones: saved.phones, onlevel: v => { $('level').style.scale = `${v} 1`; }, onnote: heard, expected: t => { const j = judgeAt(t); return !j ? [] : j === judge && paced() ? j.expected() : j.expected(beatOf(j, t)); },
    onstate: ({ state, words }) => { said(words); const on = ['loading', 'listening', 'simple'].includes(state); if (on && ears !== 'microphone') { listening('microphone'); panel(null); } else if (!on && state !== 'asking' && ears === 'microphone') listening(''); if (state === 'simple') tell('unsure', words); } });
};
$('cable').onclick = () => {
  if (ears === 'cable') { deaf(); return said(Midi.WORDS.closed); } deaf();
  Midi.connect({ onnote: (midi, v, t) => heard(midi, t), onrelease: midi => { before?.release(midi); judge?.release(midi); }, onstate: ({ state, name, words }) => { said(state === 'ready' && name ? `${name}: ${words}` : words); if (state === 'ready' && ears !== 'cable') { listening('cable'); panel(null); } else if (state !== 'ready' && ears === 'cable') listening(''); } });
};
$('waitfor').onclick = () => { saved.wait = !saved.wait; ended = false; save(); earSwitches(); if (song) { if (playing) toggle(false); draw(); } };
$('phones').onclick = () => { saved.phones = !saved.phones; save(); earSwitches(); if (song) draw(); };
earSwitches();
let preview = null, chosen = saved.hand, sex = '', beat = 0;
const handBtn = () => { $('hands').textContent = `Change hands: ${HandTypes.typeOf(saved.hand).name.toLowerCase()}`; };
function choose(id) {
  chosen = id; const t = HandTypes.typeOf(id); preview?.setHand(id);
  for (const b of $('types').children) { b.setAttribute('aria-checked', b.value === id); b.tabIndex = b.value === id ? 0 : -1; }
  const n = song ? HandTypes.tooWide(song.whole, 'both', id).length : 0;
  $('handnote').textContent = n ? `${n} ${n === 1 ? 'chord' : 'chords'} in ${song.title} would be too wide for this hand.` : song ? `Every chord in ${song.title} fits this hand.` : 'Every hand is drawn at the same scale.';
}
// The list for female, male or everyone. It is saved together with the hand.
function listHands(v) {
  sex = v; for (const b of $('sexes').children) b.setAttribute('aria-pressed', b.value === sex);
  $('types').ariaLabel = sex ? `Hand types, ${sex} and children` : 'Hand types, all';
  $('types').replaceChildren(...HandTypes.forSex(sex).map(t => { const b = el('button', { value: t.id, onclick: () => choose(t.id) }, el('strong', { textContent: sex ? t.short : t.name.replace(/(’s)? hand$/, '') }), el('span', { textContent: t.about }), el('small', { textContent: `${t.sex ? '' : 'About '}${Math.round(t.length)} cm long, ${t.keys} white keys` })); b.setAttribute('role', 'radio'); return b; }));
}
$('sexes').onclick = e => { const b = e.target.closest('button'); if (!b) return; listHands(b.value); choose(HandTypes.swap(chosen, sex)); $('handsaid').textContent = `${HandTypes.forSex(sex).length} hands. Chosen: ${HandTypes.typeOf(chosen).name.toLowerCase()}.`; $('types').querySelector('[aria-checked=true]').scrollIntoView({ block: 'nearest' }); };
function openHands() {
  if (playing || waiting) toggle(false); panel(null); $('handbox').showModal();
  if (!preview && stage3d) try { preview = createHandShow($('handview')); } catch (e) { console.error(e); }
  palms(false); hue(); $('handsaid').textContent = ''; listHands(HandTypes.sexOf(saved.about)); choose(HandTypes.swap(saved.hand, sex)); $('types').querySelector('[aria-checked=true]').focus();
}
let palm = false; // the palms are shown
function palms(on) { palm = on; $('palms').textContent = on ? 'Show backs' : 'Show palms'; $('handview').setAttribute('aria-label', `Your left and right hand, open, seen from the ${on ? 'palm' : 'back'}`); preview?.turn(on); }
function hue() { // the chosen hand colour, on the hands and by name
  const c = Colours.of(saved.paint); preview?.setSkin(c); stage3d?.setSkin(c); $('paintname').replaceChildren(el('i', { style: `background:linear-gradient(90deg,${c.skin || c.left} 50%,${c.skin || c.right} 50%)` }), c.name);
}
function recolour(d) { Colours.choose(saved, Colours.step(saved.paint, d, saved.safe)); save(); dress(); if (song) draw(); }

/* ---------- BPM and pedal ---------- */
const spot = () => at.mode === 'step' && !playing ? Math.max(0, list[i]?.t ?? 0) : Math.max(0, pos);
const faster = () => [0.25, 0.5, 0.75, 1].find(v => v > speedNow() + 0.01); // the next speed up, offered at the end of a song
let shownBpm = 0; const guessed = () => { const own = Uploads.speedOf(song.id); return own && !own.set; }; // nobody has said how fast this song goes
function showTempo() {
  const b = L.bpmAt(part(), spot(), speedNow()); shownBpm = b;
  if (document.activeElement !== $('bpmnum')) $('bpmnum').value = b; $('pct').textContent = `of ${L.bpmAt(part(), spot(), 1)}${guessed() ? '?' : ''}`; $('speedbtn').lastElementChild.textContent = `${b} BPM${guessed() ? '?' : ''}`; $('speedbtn').querySelector('i').textContent = L.percent(speedNow()); $('bpmslide').value = b;
}
// On a phone the speeds open above the Speed button.
function speedy(open) { const box = $('tempo'), was = box.classList.contains('open'); if (open === was) return; box.classList.toggle('open', open); $('speedbtn').setAttribute('aria-expanded', open); if (!open && box.contains(document.activeElement)) $('speedbtn').focus({ preventScroll: true }); }
function more(open) { const box = $('tools'), was = box.classList.contains('open'); if (open === was) return; box.classList.toggle('open', open); $('more').setAttribute('aria-expanded', open); if (!open && box.contains(document.activeElement)) $('more').focus({ preventScroll: true }); }
for (const [box, button, shut] of [['tempo', 'speedbtn', speedy], ['tools', 'more', more]]) $(box).addEventListener('focusout', e => { const to = e.relatedTarget; if (to && !$(box).contains(to) && to !== $(button) && !(box === 'tools' && $('name').contains(to))) shut(false); }); // tabbing past the last button closes it
function setSpeed(v) { if (climb && v !== climb.now) { climb = Climb.move(climb, v); saved.climb = climb.from; } saved.speeds[song.id] = v; save(); if (playing) { Sound.unqueue(); Sound.fadeMusic(); sent = pos; zero = null; early = -1e9; join = true; } draw(); }
const setBpm = b => setSpeed(L.speedFor(part(), spot(), Math.max(20, Math.min(300, b))));
// The two panels, Practice and Sound. Only one is open at a time.
const PANELS = { practice: ['practice', 'practicebox'], check: ['listen', 'earbox'], sound: ['soundbtn', 'soundbox'] };
for (const [, box] of Object.values(PANELS)) Pull.add($(box), $(box).querySelector('.ptop'), { on: () => phone.matches, sideways: () => innerWidth >= 560 && innerHeight <= 480, still: () => still.matches, close: () => panel(null) });
for (const [, box] of Object.values(PANELS)) $(box).addEventListener('keydown', e => { // Tab goes round inside an open panel, not to the buttons behind it
  if (e.key !== 'Tab') return; const all = [...$(box).querySelectorAll('button,input,a')].filter(b => !b.disabled && b.offsetParent), end = e.shiftKey ? all[0] : all.at(-1); if (document.activeElement === end) { e.preventDefault(); (e.shiftKey ? all.at(-1) : all[0]).focus(); }
});
function panel(name) {
  speedy(false); more(false); const was = Object.keys(PANELS).find(k => !$(PANELS[k][1]).hidden);
  for (const [k, [b, box]] of Object.entries(PANELS)) { if (k === name) Pull.reset($(box)); $(box).hidden = k !== name; $(b).setAttribute('aria-expanded', k === name); }
  document.body.classList.toggle('open', !!name); if (name === 'check') takes.draw(); else takes.hush(); if (name) { $(PANELS[name][1]).scrollTop = 0; $(PANELS[name][1]).querySelector('[data-close]').focus({ preventScroll: true }); } else if (was && song) (sideways.matches ? $('more') : $(PANELS[was][0])).focus({ preventScroll: true });
}

function toggle(v = !playing) {
  if (v) { sheet.rest(); takes.hush(); }
  held = false; if (waiting) { waiting = false; return draw(); }
  if (v && loaded < 1) { Sound.start(); waiting = true; return draw(); } // start as soon as the piano has loaded
  ended = false; Sound.start(); Sound.stop(); finished = false;
  if (v && at.mode === 'step') { if (i === list.length - 1) i = -1; pos = i < 0 ? (ears && !waits() ? -L.countIn(part()) : toBeat(-0.8)) : list[i].t; } // Play carries on from the note on screen; from the top it waits a moment for the sound to be ready
  if (v && at.mode === 'loop' && pos <= -L.countIn(part()) + 1e-6) pos = toBeat(secs(-L.countIn(part())) - 0.25); // a breath before the first click, so it isn't late
  if (v && ears && !waits()) { cue = Math.max(0, here()); pos = Math.max(-L.countIn(part()), (list[cue]?.t ?? 0) - L.countIn(part())); if (at.mode === 'step') i = L.stepAt(list, pos); } // playing along: a bar to get ready
  if (!v && playing && hearing() && ears === 'microphone') own = performance.now() / 1000 + 0.3;
  playing = v; sent = pos - 1e-3; zero = null; early = -1e9; join = true;
  draw();
}

/* ---------- what the hands show ---------- */
// Show the keys this part uses. When they are spread too far to see well, follow the music bar by bar instead.
const keyFrames = new WeakMap(); // worked out once for each part and hand
function frameKeys(t = -1) {
  if (!stage3d) return;
  const p = song ? part() : current().parts[0], stage = at.stage;
  let byStage = keyFrames.get(p); if (!byStage) keyFrames.set(p, byStage = {});
  let c = byStage[stage];
  if (!c) {
    const mid = L.keyPos(60), mine = stage === 'both' ? p.notes : p.notes.filter(n => n.hand === stage), used = mine.length ? mine : current().whole.notes;
    let lo = Infinity, hi = -Infinity, deep = false;
    for (const n of used) {
      const k = L.keyPos(n.midi), a = k - (n.finger - 3) * (n.hand === 'right' ? 1 : -1);
      if (k < lo) lo = k; if (a - 2 < lo) lo = a - 2;
      if (k > hi) hi = k; if (a + 2 > hi) hi = a + 2;
      if (!deep && L.isBlack(n.midi)) deep = true;
    }
    lo = Math.floor(lo); hi = Math.ceil(hi);
    const wide = hi - lo > 17;
    if (!wide) { if (stage === 'left') hi = Math.max(hi, mid); if (stage === 'right') lo = Math.min(lo, mid - 1); }
    let byBar = null;
    if (wide) {
      const bars = p.bars, nBars = bars.length, blo = new Float64Array(nBars).fill(Infinity), bhi = new Float64Array(nBars).fill(-Infinity);
      let b = 0;
      for (const n of used) {
        while (b + 1 < nBars && bars[b + 1] <= n.t + 1e-6) b++;
        const k = L.keyPos(n.midi), a = k - (n.finger - 3) * (n.hand === 'right' ? 1 : -1), nlo = Math.min(k, a - 2), nhi = Math.max(k, a + 2), end = n.t + n.d;
        for (let j = b; j < nBars && bars[j] < end - 1e-6; j++) {
          const b1 = j + 1 < nBars ? bars[j + 1] : p.beats;
          if (n.t < b1) { if (nlo < blo[j]) blo[j] = nlo; if (nhi > bhi[j]) bhi[j] = nhi; }
        }
      }
      byBar = Array.from({ length: nBars }, (_, j) => {
        let r0 = blo[j] < Infinity ? Math.floor(blo[j]) : lo, r1 = bhi[j] > -Infinity ? Math.ceil(bhi[j]) : hi;
        if (r1 - r0 < 13) { const midB = (r0 + r1) / 2; r0 = Math.floor(midB - 6.5); r1 = Math.ceil(midB + 6.5); }
        return [r0, r1];
      });
    }
    c = byStage[stage] = { range: [lo, hi], byBar, deep };
  }
  let range = c.range;
  if (c.byBar) {
    const beat = Math.max(0, t), bars = p.bars;
    let l = 0, r = bars.length - 1;
    while (l < r) { const m = (l + r + 1) >> 1; if (bars[m] <= beat + 1e-6) l = m; else r = m - 1; }
    range = c.byBar[l];
  }
  stage3d.want.range = range; stage3d.want.deep = c.deep; // black keys reach further back
  stage3d.want.stage = stage;
}
// The hand's places through a part, for the chosen hand type.
function placesOf(p, hand, steps) { const all = p.places ||= {}; return all[hand + saved.hand] ||= HandPath.plan(steps, saved.hand); }
// Where each hand sits, and how long it has to get there. When the next note needs the thumb to turn, the hand starts early, as pianists do.
// due: seconds from a beat until a later one. early: the lesson waits for the learner, so nothing is due.
function aim(t, p, early, due = () => Math.max(0, strike)) {
  const want = stage3d.want; want.ready = []; want.wait = []; want.free = early;
  for (const hand of L.HANDS) {
    const steps = p[hand + 'Steps'] ||= L.steps(p, hand), k = L.stepAt(steps, t), cur = steps[k], next = steps[k + 1] || (at.mode === 'loop' && steps[0]); if (!steps.length) { delete want.time[hand]; continue; }
    const path = placesOf(p, hand, steps), round = cur && next && next.t <= cur.t, wait = next ? due(next.t, round) : 9, gap = early || !next ? 0.4 : !cur ? 1 : wait - due(cur.t);
    // The hand leaves in time to glide there: while the last note still sounds if its fingers can stay down, or a little before the end of it for a jump.
    const to = path[steps.indexOf(next)], go = cur && next ? Math.abs(to - path[k]) : 0, stays = go < 0.1 || [...cur.held, ...cur.notes].every(n => { const [a, b] = HandPath.reach(n, saved.hand); return to > a - 0.8 && to < b + 0.8; });
    // As real players do: the hand rests where it was, then goes once, and is there a little before the note. The pedal keeps the sound, so before a far jump it may let go sooner.
    const rings = !stays && go > 3 && song && pedalOn() && L.pedalSpan(p, t), trip = !early && cur && next && !round && go >= 0.1 ? HandPath.timing(go, gap, stays || !!rings) : null, moved = !trip || wait <= trip.leave;
    const over = !cur || cur.t + cur.notes[0].d <= t || !early && next && !round && (cur.t + cur.notes[0].d - Math.min(0.35, cur.notes[0].d * 0.25) <= t || wait <= (trip ? trip.leave : Math.min(gap * 0.65, 0.42)));
    const s = over && moved && next || cur || next, i = steps.indexOf(s), rest = t < 0 && early, sit = rest ? L.anchor(s.notes) : path[i]; // before the start: five fingers on five keys, as the text says
    const turning = !(over && moved) && next && next.cross && (early || t > cur.t + cur.notes[0].d * 0.35);
    if (turning) want.ready.push(...next.notes);
    want.anchors[hand] = turning ? sit + Math.max(-0.5, Math.min(0.5, path[steps.indexOf(next)] - sit)) : sit;
    if (over && next && !rest || early && strike > 0 && cur) want.ready.push(...s.notes); // between notes, the next fingers are already over their keys
    if (!turning && !rest) want.wait.push(...HandPath.waiting(steps, path, i));
    want.time[hand] = { due: wait, gap, take: trip && moved ? Math.min(trip.take, Math.max(0.05, wait)) : undefined, t: early ? cur?.t > t - 1e-6 ? cur.t : -9 : next?.t, leave: over && moved && !stays, first: !cur }; // t: the step that is due. While the lesson waits, only the note on screen is. leave: the fingers on the last note go with the hand
  }
}
const marks = t => { if (song) sheet.at(t < 0 && !offset() ? t : Math.max(0, t) + offset()); }; // the notes to play now
// The pedal button says what the foot does now. Just before a change it lifts, as a player does.
function foot(t, p) {
  const on = pedalOn(), span = on && !finished && L.pedalSpan(p, t), down = !!span && !(playing && secs(span[1]) - secs(t) < 0.12), says = !on ? 'Off' : down ? 'Down' : 'Up';
  if ($('pednow').textContent !== says) { $('pednow').textContent = says; $('pedal').classList.toggle('down', down); }
}
// Practice time: while music plays, or soon after the learner last did something in a song or a lesson.
let touched = -1e9, spent = 0, played = 0, playedId = ''; // played: seconds with this song since it was opened
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { touched = performance.now(); }, true);
function practice(dt) {
  if (!song && !course || document.hidden || !playing && performance.now() - touched > 30000) return;
  spent += Math.min(dt, 1); if (spent >= 5) { Rewards.practise(saved, spent); if (song) { if (playedId !== song.id) { playedId = song.id; played = 0; } played += spent; Recall.played(saved, song, played, Today.dayOf()); } spent = 0; save(); }
}
const inside = (n, t) => n.t <= t + 1e-6 && n.t + n.d > t + 1e-6;
function tick(dt) {
  practice(dt); resting(dt); if (playing) dt = Math.min(dt, 0.3); // after a stall the music waits instead of playing every missed note at once
  if ($('handbox').open) { preview?.frame(Math.min(dt, 0.1)); return; }
  if (course && LessonView.busy()) return lessonTick(Math.min(dt, 0.1)); if (stage3d) Object.assign(stage3d.want, { names: null, eye: null, shine: [], hush: [], plain: false, bare: false, under: 0 });
  const p = song ? part() : current().parts[0], want = stage3d?.want || {}, loop = at.mode === 'loop'; let now = [], count = '';
  const slow = song ? 1 : 1.7, sec = b => song ? secs(b) : L.secondsAt(p, b) * slow, beat = sec(pos + 1e-3) * 1e3 - sec(pos) * 1e3, run = song ? playing : !still.matches, ns = p.notes.filter(n => L.inStage(n, at.stage));
  if (run) {
    if (!held) pos = song ? toBeat(secs(pos) + dt) : pos + dt / beat;
    if (pos >= p.beats) {
      if (!song) { pos -= p.beats + 1; }
      else if (loop) { const n = L.countIn(p); pos = toBeat(secs(pos) - secs(p.beats) + secs(-n)); if (zero !== null) zero += secs(p.beats) - secs(-n); sent = early; early = -1e9; if (!hearing()) passes++; learned(); const heard = judge; over(p); if (!heard && !ears) climbs(null); draw(); } // round again, with a fresh count of four
      else { i = list.length - 1; learned(); if (hearing() && ears === 'microphone') { Sound.stop(); own = performance.now() / 1000 + 0.3; } playing = false; over(p); draw(); } // the microphone must not judge the app's own last note
    }
    if (song && playing && !held) {
      if (judge) { judge.t0 = performance.now() / 1000 - secs(pos); judge.at(pos); }
      const ahead = toBeat(secs(pos) + 0.3), t0 = Sound.now(); // queue sound early, so a slow frame can't delay a note
      if (t0 === null) zero = null;
      else { const z = t0 - secs(pos); zero = zero === null || Math.abs(z - zero) > 0.15 ? z : zero + (z - zero) * 0.03; } // smooths out uneven frames
      const when = b => zero === null ? null : zero + secs(b), due = b => b > sent && b <= ahead, foot = pedalOn();
      for (const n of ns) if (due(n.t)) Sound.play(n.midi, when(n.t), { key: (secs(n.t + n.d) - secs(n.t)) * 0.92 * short(n), ring: secs(n.t + (foot ? n.ring : n.d * 0.92 * short(n))) - secs(n.t), ...touch(n, ns.filter(m => m.t === n.t)) });
      if (saved.click || loop && pos < 0) for (const c of p.clicks ||= L.clicks(p)) if (due(c.t) && (saved.click || c.t < 0)) Sound.click(c.strong, when(c.t));
      if (loop && !climb && ahead >= p.beats && zero !== null) for (const c of p.clicks ||= L.clicks(p)) { // the next count-in, so the beat never stumbles between rounds
        const wait = secs(p.beats) + secs(c.t) - secs(-L.countIn(p)); if (c.t < 0 && c.t > early && wait <= secs(pos) + 0.3) { Sound.click(c.strong, zero + wait); early = c.t; }
      }
      if (saved.backing && Backing.ready() && zero !== null) {
        if (join) for (const e of Backing.held(song, p, Math.max(0, sent))) Backing.play(e, when(e.t), secs(e.t + e.d) - secs(e.t));
        join = false; for (const e of Backing.plan(song, p)) if (due(e.t)) Backing.play(e, when(e.t), secs(e.t + e.d) - secs(e.t));
      }
      if (foot) for (const [a, b] of p.pedal) { if (due(a)) Sound.pedal(true, when(a)); if (due(b)) Sound.pedal(false, when(b)); }
      sent = Math.max(sent, ahead);
      if ((loop || judge) && pos < 0 && pos >= -L.countIn(p)) count = String(Math.floor(pos / p.pulses[0] + 1e-6) + 1 + L.counts(p));
      if (!loop) { const k = L.stepAt(list, pos); if (k !== i) { i = k; draw(); } }
    }
  }
  if (run && !finished) {
    const lead = pos + 0.04 / beat;
    want.down = ns.filter(n => n.t <= lead && n.t + n.d - Math.min(0.22, n.d * 0.3) > lead);
    want.soon = pos < 0 ? ns.filter(n => n.t === 0) : ns.filter(n => n.t > lead && n.t - lead < 0.6); want.faint = faint(ns, lead, lead + 0.9);
    if (stage3d) aim(lead, p, false, (b, round) => sec(b) - sec(pos) + (round ? sec(p.beats) - sec(song ? -L.countIn(p) : -1) : 0)); marks(pos);
  } else {
    strike -= dt; const s = finished || !song ? null : list[here()]; want.faint = s ? faint(ns, s.t, s.t + 1e-3) : null;
    want.down = []; want.soon = [];
    if (s) { now = [...s.held, ...s.notes]; want.down = strike > 0.15 ? s.held : now; }
    else if (!finished) for (const hand of L.HANDS) if (L.inStage({ hand }, at.stage) && p.notes.some(n => n.hand === hand)) { // rest five fingers on five keys, or show the first notes of a harder song
      const first = p[hand + 'Steps']?.[0].notes;
      if (first && (first.length > 1 || L.isBlack(first[0].midi))) { want.soon.push(...first); continue; }
      const a = Math.round(L.anchor([p.notes.find(n => n.hand === hand)])); for (let k = -2; k <= 2; k++) want.soon.push({ hand, midi: L.whiteAt(a + k) });
    }
    if (stage3d) aim(s ? s.t : -1, p, true); marks(s ? s.t : -1);
  }
  if (song) { // the pedal button goes down with the foot, and BPM follows tempo changes
    const t = run ? pos : here() < 0 ? -1 : list[here()].t; foot(t, p);
    if (L.bpmAt(p, spot(), speedNow()) !== shownBpm) showTempo();
  }
  if (song) frameKeys(run ? pos : here() < 0 || finished ? 0 : list[here()].t);
  if ($('count').textContent !== count) $('count').textContent = count;
  const keys = !song && place === 'welcome' && $('place').querySelector('.deep'); if (stage3d) { want.close = !!keys; if (keys) firstKeys(want); else if (!song && want.stage === 'none') { frameKeys(); stage3d.snap(); } }
  if (song ? saved.sheet !== 'only' : place === 'home' || place === 'welcome') stage3d?.frame(Math.min(dt, 0.1)); // nothing is drawn where the piano is out of sight
  if (keys) keys.querySelectorAll('[data-key]').forEach(b => { const at = stage3d.spot(+b.dataset.key).map(Math.round).join('px ') + 'px'; if (b.at !== at) { b.at = at; [b.style.left, b.style.top, b.style.width, b.style.height] = at.split(' '); } });
}
// A lesson of the course says what the piano shows.
function lessonTick(dt) { if (stage3d) stage3d.want.faint = null; at = { part: 0, stage: 'both', mode: 'step' }; LessonView.frame({ stage: stage3d, want: stage3d?.want, aim }); if (stage3d && $('place').querySelector('.scene:not([hidden])')) stage3d.frame(dt); LessonView.lay(stage3d); }
// The first note is played on the 3D piano: a key goes down when it is tapped, and keeps some colour after it is up.
function firstKeys(want) {
  const p = Welcome.played(), n = p && { midi: p.midi, hand: 'right', finger: 1 }, down = p && performance.now() - p.at < 450; if (want.stage !== 'none') stage3d.snap();
  want.stage = 'none'; want.range = [L.keyPos(60), L.keyPos(67)]; want.down = down ? [n] : []; want.soon = n && !down ? [n] : []; want.ready = []; want.wait = [];
}

/* ---------- wiring ---------- */
$('play').onclick = () => toggle();
$('next').onclick = () => goTo(here() + 1);
$('prev').onclick = () => goTo(here() - 1);
$('onward').onclick = () => { Sound.start(); finished ? (location.hash = home) : advance(); };
$('again').onclick = () => { const up = faster(); if (up) setSpeed(up); open({ ...at }); toggle(true); }; $('where').onclick = () => { if (sideways.matches) more(false); panel('practice'); };
$('bpmfind').onclick = () => Uploads.seek(song.id, true);
$('letters').onclick = () => { saved.letters = !saved.letters; save(); document.body.dataset.letters = saved.letters ? 'on' : 'off'; draw(); };
$('ownbpm').onchange = e => { const v = parseInt(e.target.value, 10); if (v) Uploads.setSpeed(song.id, Math.max(20, Math.min(300, v))); else draw(); };
$('mute').onclick = () => { saved.mute = !saved.mute; save(); Sound.mute(saved.mute); draw(); };
for (const [name, [b]] of Object.entries(PANELS)) $(b).onclick = () => name === 'check' && Takes.on ? (Takes.stop(), panel(name)) : panel($(b).getAttribute('aria-expanded') === 'true' ? null : name);
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => panel(null);
for (const e of document.querySelectorAll('[data-vol]')) {
  const k = e.dataset.vol, say = () => { e.previousElementSibling.textContent = `${e.value}%`; }; e.value = Math.round(saved.vol[k] * 100); Sound.volume(k, saved.vol[k]); say();
  e.oninput = () => { saved.vol[k] = e.value / 100; Sound.volume(k, saved.vol[k]); say(); save(); };
}
$('types').onkeydown = e => {
  const ids = HandTypes.forSex(sex).map(t => t.id), d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d) return;
  e.preventDefault(); choose(ids[(ids.indexOf(chosen) + d + ids.length) % ids.length]); $('types').querySelector('[aria-checked=true]').focus();
};
$('paintprev').onclick = () => recolour(-1); $('paintnext').onclick = () => recolour(1); $('palms').onclick = () => palms(!palm);
$('hands').onclick = openHands; $('handno').onclick = () => $('handbox').close();
$('handyes').onclick = () => {
  if (saved.hand !== chosen) for (const id in saved.fit) delete saved.known[id]; // other notes may change for another hand
  saved.hand = chosen; if (sex) saved.about.gender = sex; else delete saved.about.gender; save(); stage3d?.setHand(chosen); stage3d?.snap(); handBtn(); $('handbox').close(); if (song?.mine) Uploads.refit(song.id); if (!song) drawPlace();
  if (song) { refit(); strip(); draw(); }
};
$('pedal').onclick = () => {
  if (song.demo) demoPedal = !demoPedal; else { saved.pedal = !saved.pedal; save(); }
  if (playing) { Sound.stop(); sent = pos; zero = null; early = -1e9; join = true; } signs(); draw();
};
// Change what sounds along with the music, without a gap in the notes that are already sounding.
const again = () => { save(); if (playing) { Sound.unqueue(); sent = pos; zero = null; early = -1e9; } draw(); };
$('click').onclick = () => { saved.click = !saved.click; again(); };
const loadBacking = () => saved.backing && Backing.load().then(n => { $('backnote').textContent = n ? 'Some of the backing music didn\'t load. Switch it off and on to try again.' : BACK; }), BACK = $('backnote').textContent;
$('backing').onclick = () => { saved.backing = !saved.backing; Sound.fadeMusic(); join = saved.backing; again(); loadBacking(); };
/* ---------- looping any bars ---------- */
function setBars(a, b) { settle();
  const max = song.count, from = Math.max(1, Math.min(max, a)), to = Math.max(from, Math.min(max, b)), same = song.parts.findIndex(p => p.from === from && p.from + p.bars.length - 1 === to), whole = same < 0 && from === 1 && to === max ? song.parts.length : same, run = playing;
  if (whole >= 0) open({ ...at, part: whole, mode: 'loop' }); else { range = { from, to, part: song.cut(from, to + 1) }; open({ ...at, mode: 'loop' }, true); }
  if (run) toggle(true);
}
const barNow = () => [part().from, part().from + part().bars.length - 1];
for (const [id, d, end] of [['barfromless', -1, 0], ['barfrommore', 1, 0], ['bartoless', -1, 1], ['bartomore', 1, 1]]) $(id).onclick = () => { let [a, b] = barNow(); if (end) { b += d; if (b < a) a = b; } else { a += d; if (a > b) b = a; } if (a >= 1 && b <= song.count) setBars(a, b); };
$('barfrom').onchange = e => { const v = parseInt(e.target.value, 10), [, b] = barNow(); if (v) setBars(v, Math.max(v, b)); draw(); }; $('barto').onchange = e => { const v = parseInt(e.target.value, 10), [a] = barNow(); if (v) setBars(Math.min(a, v), v); draw(); };
$('bus').onclick = () => bus(song, part(), at.stage);
$('barwhole').onclick = () => { open({ ...at, mode: 'loop' }); };
/* ---------- help ---------- */
function openHelp() { if (playing || waiting) toggle(false); panel(null); $('helpbox').showModal(); $('helpbox').scrollTop = 0; }
$('help').onclick = openHelp; $('helpclose').onclick = $('helpdone').onclick = () => $('helpbox').close();
$('helpbox').addEventListener('click', e => { const r = $('helpbox').getBoundingClientRect(); if (e.target === $('helpbox') && e.detail && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) $('helpbox').close(); }); // a tap beside the help page closes it
$('slower').onclick = () => setBpm(shownBpm - 1); $('faster').onclick = () => setBpm(shownBpm + 1);
$('bpmslide').oninput = e => setBpm(+e.target.value);
$('bpmnum').onchange = e => { const b = parseInt(e.target.value, 10); if (b) setBpm(b); e.target.value = shownBpm; };
$('bpmnum').onkeydown = e => { if (e.key === 'Enter') { e.target.blur(); speedy(false); } };
addEventListener('focusin', e => { if (e.target.type === 'number') requestAnimationFrame(() => { if (document.activeElement === e.target) e.target.select(); }); }); // typing replaces the old number
$('speedbtn').onclick = () => { const open = !$('tempo').classList.contains('open'); panel(null); speedy(open); };
addEventListener('pointerdown', e => { if (!e.target.closest?.('#tempo,#speedbtn')) speedy(false); if (!e.target.closest?.('#tools,#more,#name')) more(false); });
$('more').onclick = () => { const open = !$('tools').classList.contains('open'); panel(null); more(open); if (open) $('listen').focus({ preventScroll: true }); };
for (const k of ['stage', 'sheetbox']) $(k).addEventListener('pointerdown', () => panel(null));
addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]')) return;
  if (e.key === 'Escape') { speedy(false); more(false); }
  if (e.key === 'Escape' && document.body.classList.contains('open')) panel(null);
  if (e.target.tagName === 'INPUT') return;
  if (!song || e.ctrlKey || e.metaKey || e.altKey) return;
  if (finished) return;
  if (e.target === $('sheet') && e.key.startsWith('Arrow')) return; // the arrows scroll the sheet music
  if (e.key === 'ArrowRight' && !$('next').disabled && !$('next').hidden) goTo(here() + 1);
  else if (e.key === 'ArrowLeft' && !$('prev').disabled && !$('prev').hidden) goTo(here() - 1);
  else if (e.key === ' ' && !['BUTTON', 'A'].includes(e.target.tagName)) { e.preventDefault(); toggle(); }
  else if (e.key === 'm') $('mute').click();
  else if (e.key === 'p') $('pedal').click();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) return; if (playing || waiting) toggle(false); LessonView.quiet(); Takes.stop(); takes.hush(); if (Listen.on()) { deaf(); said('The microphone was turned off because you left the page.'); } });
const route = () => show(location.hash.slice(1));
// Dark or light, and the pair of colours for the two hands. With nothing chosen, the page follows the device.
function dress() {
  const root = document.documentElement, pair = Colours.pairFor(saved); if (saved.look === 'device') delete root.dataset.look; else root.dataset.look = saved.look;
  root.dataset.pair = pair; paint();
}
addEventListener('hashchange', route);
addEventListener('resize', () => { roomy(); if (song) draw(); });
function paint() { // take the hand colours from the page theme
  const probe = el('i'); document.body.append(probe); const get = v => { probe.style.color = `var(--${v})`; return getComputedStyle(probe).color; };
  const c = { right: get('right'), left: get('left'), rightLine: get('rightLine'), leftLine: get('leftLine'), rightChip: get('rightChip'), leftChip: get('leftChip') }; stage3d?.setColors(c); probe.remove(); hue();
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paint);
new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-look'] });

/* ---------- the learner's own songs (see js/upload.js) ---------- */
const sameNotes = (a, b) => a.beats === b.beats && JSON.stringify([a.notes, a.tempo, a.bars]) === JSON.stringify([b.notes, b.tempo, b.bars]);
function put(raw) { // add a song, or swap in a newer version of it, without disturbing a part being practised
  const s = L.compile(raw), f = fitted(s), k = songs.findIndex(o => o.id === s.id), old = songs[k]; if (k < 0) songs.push(s); else songs[k] = s;
  if (song?.id !== s.id) { if (!song && !course && place !== 'welcome') drawPlace(); return; }
  settle(); const was = part(); if (range?.to > s.count) range = null; const whole = at.part >= old.parts.length, cut = !!range, n = s.parts.length === 1 ? 0 : whole ? s.parts.length : Math.min(at.part, s.parts.length), now = cut ? f.cut(range.from, range.to + 1) : f.parts[n] || f.whole, same = sameNotes(was, now), pace = !same && sameNotes({ ...was, tempo: 0 }, { ...now, tempo: 0 }); if (pace && cut) range = { ...range, part: now }; else if (!same) range = null; // only the speed changed: the chosen bars stay
  if (same) { if (cut) {} else if (whole) f.whole = was; else f.parts[n] = was; }
  song = f; at = { ...at, part: n }; saved.at[s.id] = range ? { ...at, bars: [range.from, range.to] } : at; save(); $('title').textContent = s.title; loadPiano(); judged = ''; if (same) { score(); draw(); } else { const keep = i; open(at, pace); if (at.mode === 'step') i = Math.min(keep, list.length - 1); draw(); }
}
function drop(id) { const k = songs.findIndex(s => s.id === id); if (k >= 0) songs.splice(k, 1); delete saved.songs[id]; delete saved.at[id]; delete saved.speeds[id]; delete saved.likes[id]; delete saved.stars[id]; for (const k of ['slips', 'recall', 'ready', 'fit', 'known']) delete saved[k][id]; Takes.wipe(t => t.song === id).catch(() => {}); if (saved.last === id) saved.last = Object.keys(saved.at).pop() || ''; save(); if (!song) drawPlace(); }
function checkBtn() {
  const b = $('check'), job = Uploads.status(song?.id); b.hidden = !editable(); $('sheetedit').hidden = b.hidden; $('todo').hidden = b.hidden || !job; const count = $('tocheck'), n = !b.hidden && !job && song.unsure || 0; count.hidden = !n; if (n) { count.replaceChildren(String(n), el('span', { textContent: n === 1 ? ' note' : ' notes' }), ' to check'); count.setAttribute('aria-label', `${n} ${n === 1 ? 'note' : 'notes'} to check. Opens the sheet editor.`); } if (b.hidden) return; $('todo').textContent = '…'; b.classList.toggle('calls', !!(job || song.unsure));
  b.textContent = job ? job.words : song.unsure ? `Check ${song.unsure} ${song.unsure === 1 ? 'note' : 'notes'}` : 'Edit the sheet'; const top = b.classList.contains('calls'); if (top !== (b.previousElementSibling?.className === 'ptop')) top ? $('practicebox').querySelector('.ptop').after(b) : $('hands').before(b); // first only when it needs the learner
}
// The sheet can be edited in every song, not in warm-ups, the demo or the short pieces of the lessons.
const editable = () => !!song && (song.mine || SONGS.some(s => s.id === song.id) && !song.warmup && !song.demo);
$('check').onclick = $('sheetedit').onclick = $('tocheck').onclick = () => { if (playing || waiting) toggle(false); panel(null); if (Uploads.status(song.id)) return Uploads.show(); deaf(); Uploads.edit(songs.find(s => s.id === song.id) || song); };
// Where the learner is: bar from 0, beat in the bar, and a hand that plays there.
function spotNow() { const p = part(), s = list[Math.max(0, here())], t = s?.t ?? 0, k = Math.max(0, p.bars.findLastIndex(b => b <= t + 1e-6)); return { bar: p.from - 1 + k, t: t - p.bars[k], hand: s?.notes[0]?.hand || 'right', began: here() >= 0 }; }
// Back from the editor: the same part, hand and moment as before, now with the changed notes. An own copy of a built-in song takes over its place and speed.
function backTo(id, spot, r) {
  if (!song) return; if (id !== song.id) { saved.at[id] = range ? { ...at, bars: [range.from, range.to] } : { ...at }; if (saved.speeds[song.id]) saved.speeds[id] = saved.speeds[song.id]; save(); history.replaceState(null, '', `#${id}`); show(id); }
  if (!r.changed) return loadPiano(); delete saved.known[id]; save(); if (saved.fit[id]) { delete saved.fit[id]; save(); refit(); } // what the learner wrote is shown as written
  const p = part(), k = spot.bar + 1 - p.from; if (spot.began && at.mode === 'step' && k >= 0 && k < p.bars.length && list.length) { i = Math.max(0, L.stepAt(list, p.bars[k] + spot.t)); pos = list[i].t; } draw();
}
// The welcome screen over Home. Someone new goes on to the questions.
function hello() {
  const isNew = Welcome.isNew(saved);
  Hello.open({ isNew, names: saved.names, now: new Date(), language: async code => { if (await Languages.use(code) !== code) return false; saved.lang = code; save(); return true; }, go: () => { Sound.start(); isNew ? ask() : $('title').focus({ preventScroll: true }); } });
  const ask = () => { if (!routed) return void (routed = ask); if (song || place !== 'welcome') return; hearNotes(); Welcome.ask(); drawPlace(); document.getElementById('asktitle')?.focus({ preventScroll: true }); };
}
let routed = null; // true when the first page is there. Before that: what to do then
async function start() {
  Names.page(); Tongue.watch(document.documentElement); await Promise.race([Languages.use(saved.lang || (saved.welcome || saved.last ? 'en' : Languages.device())), new Promise(r => setTimeout(r, 4000))]);
  if (Hello.fits(location.hash)) hello();
  Sound.mute(saved.mute); handBtn(); dress(); await Promise.race([Uploads.start(), new Promise(r => setTimeout(r, 1500))]); route(); { const then = routed; routed = true; then?.(); } // don't wait for ever if the browser won't open its store
  setTimeout(() => Sheet.load().catch(() => {}), 1200); // fetched early, so a song opens at once
  let before = performance.now(), skip = false; const loop = t => {
    requestAnimationFrame(loop); const rests = song && !playing && strike < -1.5 && !$('handbox').open; if (stage3d) stage3d.want.rests = !!rests;
    if (skip = rests && !skip) return; // while the lesson waits only the hands' slow breathing moves: half the pictures look the same and leave more of the device for listening
    const dt = Math.max(0, (t - before) / 1000); before = t; tick(dt);
  }; requestAnimationFrame(loop);
}
globalThis.App = { start, put, drop, spot: spotNow, back: backTo, playing: () => playing || waiting, busy: () => playing || waiting || !!ears || !!course || Hello.on || place === 'welcome' || !!Uploads.status() || !!document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName), go: id => { Sound.start(); if (location.hash.slice(1) === id) show(id); else location.hash = id; }, hand: () => saved.hand, redraw: () => { if (!song) return; const e = document.activeElement, typed = /^bar(from|to)$/.test(e?.id) && e.value; draw(); if (typed) e.value = typed; }, play: m => { Sound.start(); Sound.load([...new Set([...(song?.whole.notes || []).map(n => n.midi), m])]).then(() => { Sound.stop(); Sound.play(m, null, { key: 1, ring: 1 }); }); } };
}
