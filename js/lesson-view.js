// One lesson on the whole screen: watch the hands, then try it on the same keys. app.js calls LessonView.show(box, id, info, go) and, on every picture, LessonView.frame(tools).
// info: { saved, songs, flat }: flat when there is no 3D, then drawn keys take its place. go: see js/course.js. The steps are in js/course.js, the drawings in js/lesson-pictures.js.
{
const L = Lesson, C = Course, el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`, X = icon('<path d="M6 6l12 12M18 6L6 18"/>'), BACK = icon('<path d="M15 5l-7 7 7 7"/>'), HEAR = icon('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 010 6M18 6.500a7.800 7.800 0 010 11"/>');
const still = matchMedia('(prefers-reduced-motion: reduce)'), LEAD = 0.04;
const at = {}; // the screen each lesson is on, while the page is open
let shown = null, view = null; // view: what the piano shows now, { keys, demo, zero, beat, ... }

/* ---------- sound ---------- */
let set = [], timers = [], halt = null; // halt: gives up a round of tapping
const quiet = () => { timers.forEach(clearTimeout); timers = []; if (view) view.zero = null; globalThis.Sound?.stop(); };
const later = (fn, ms) => timers.push(setTimeout(fn, ms));
// Resolves when the recordings are in and the sound clock runs. On a slow line the picture doesn't wait for ever.
const ready = () => { Sound.start(); return Promise.race([Sound.load(set), new Promise(ok => setTimeout(ok, 4000))]).then(() => new Promise(ok => { let n = 0; const wait = () => Sound.now() !== null || n++ > 10 ? ok() : setTimeout(wait, 40); wait(); })); };
const note = m => { const v = view; Sound.start(); if (set.includes(m)) Sound.load(set).then(() => { if (v === view) Sound.play(m, null, { key: 0.8, ring: 0.8 }); }); };
// Plays what the step shows, once. The picture follows the same clock.
function play(v) {
  quiet(); const d = v.demo, mine = timers, beat = v.beat; if (!d.beats) return;
  return ready().then(() => {
    if (mine !== timers || v !== view) return; const now = Sound.now(), start = 0.3; v.zero = performance.now() + start * 1000; v.t = -start / beat;
    const when = t => now === null ? null : now + start + t * beat, loud = t => (v.loud || []).findLast(([b]) => b <= t + 1e-6)?.[1] ?? 1;
    if (now !== null) {
      for (const n of d.notes) { const held = d.pedal.find(([a, b]) => n.t + n.d >= a && n.t + n.d < b), key = n.d * beat * (n.short ? 1 : 0.96), g = loud(n.t) * (n.loud ?? 1), mates = d.notes.filter(m => m.t === n.t).length; Sound.play(n.midi, when(n.t), { key, ring: held ? (held[1] - n.t) * beat : key, soft: g < 0.7, gain: g / mates ** 0.2 }); }
      for (const [a, b] of d.pedal) { Sound.pedal(true, when(a)); Sound.pedal(false, when(b)); }
      for (let i = 0; i < (v.clicks || 0); i++) Sound.click(i % 4 === 0, when(i));
    }
    later(() => { v.zero = null; v.done = true; }, (start + d.beats * beat) * 1000 + 250);
  });
}

/* ---------- the screens ---------- */
const tries = s => s.tap || s.fingers || s.pick || s.beat || s.quiz, alone = s => s.beat || s.quiz;
// Each step is one screen to watch, one to try, or both.
const screens = l => [...l.steps.flatMap(s => [s.line && !alone(s) && { s }, tries(s) && { s, trying: true }].filter(Boolean)), { last: true }];
function show(box, id, info, go) {
  const l = C.byId(id); if (!l) return go.learn(); const list = screens(l), n = list.length; at[id] = Math.min(at[id] ?? 0, n - 1);
  const leave = fn => { stop(); delete at[id]; shown = null; fn(); }, move = k => { quiet(); at[id] = k; paint(true); };
  function paint(moved) {
    const i = at[id], { s: step, trying, last } = list[i], song = info.songs.find(s => s.id === l.play.song), s = last ? ending(l, song, info) : step; let over = !trying;
    const btn = (id, text, fn, cls = '') => el('button', { id, className: cls, textContent: text, onclick: fn }), head = el('h2', { id: 'stephead', tabIndex: -1, textContent: trying && !alone(s) ? ask(s, 0) : s.line });
    const bar = el('div', { className: 'far', ariaHidden: 'true' }, el('i')); bar.style.setProperty('--far', (i + 1) / n);
    const x = el('button', { id: 'lessonall', ariaLabel: 'Close this lesson', innerHTML: X, onclick: () => { stop(); go.learn(); } }), back = el('button', { id: 'lessonback', ariaLabel: 'Back one screen', innerHTML: BACK, onclick: () => move(i - 1) }); back.hidden = !i;
    const say = el('p', { className: 'answer', role: 'status' }), count = el('p', { id: 'stepcount', className: 'unseen', textContent: `${l.title}. Screen ${i + 1} of ${n}` }), got = el('p', { className: 'got', ariaHidden: 'true' }), paper = el('div', { className: 'paper' }), scene = el('div', { className: 'scene' }), body = el('div', { className: 'stepdo' });
    const main = last ? btn('lessonplay', 'Play it', () => leave(() => { go.done(id); const { song, ...where } = l.play; go.open(song, where); }), 'lead') : btn('lessonnext', trying ? 'Skip' : list[i + 1].trying && list[i + 1].s === s ? 'My turn' : 'Next', () => move(i + 1), over ? 'lead' : 'pass');
    const hear = el('button', { id: 'lessonhear', ariaLabel: 'Play it again', innerHTML: HEAR, onclick: () => play(view) }), why = s.why && btn('lessonwhy', 'Why?', () => reason(s.why));
    const page = el('article', { className: `lesson ${trying ? 'trying' : 'watching'}` }, el('div', { className: 'lessontop' }, x, back, bar, count), head, s.sub && el('p', { className: 'sub', textContent: s.sub }), paper, scene, body, say, el('div', { className: 'stepnav' }, hear, why, got, main));
    const can = { head, say, got, body, paper, scene, info, finish() { over = true; main.textContent = 'Next'; main.className = 'lead'; got.textContent = ''; } };
    view = fill(can, s, trying); if (last) main.id = 'lessonplay'; hear.hidden = trying || !view.demo.beats; scene.hidden = !view.keys; paper.hidden = !paper.childNodes.length; page.classList.toggle('two', !scene.hidden && !paper.hidden); page.classList.toggle('only', scene.hidden);
    set = [...view.sounds]; if (set.length) globalThis.Sound?.load(set);
    box.replaceChildren(page); info.dock?.(); if (moved) head.focus({ preventScroll: true });
    if (moved && !still.matches) for (const e of [head, paper]) e.animate([{ opacity: 0, transform: 'translateX(26px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.3,1)' });
    if (!trying && view.demo.beats && !still.matches && navigator.userActivation?.hasBeenActive !== false) { const v = view; later(() => { if (v === view) play(v); }, 550); } // it plays by itself once; the speaker plays it again
  }
  if (shown?.id === id && shown.box === box && box.querySelector('.lesson')) return info.dock?.(); // something else on the page changed: the lesson stays as it is
  shown = { id, box }; quiet(); paint(box.contains(document.activeElement));
}
const stop = () => { quiet(); view = halt = null; };
const ask = (s, k) => s.tap ? s.tap[k].say : s.fingers ? `Tap finger ${s.fingers.ask[k]} of your ${s.fingers.hand} hand` : s.pick.ask;
// The last screen shows the start of the song or exercise that comes next.
function ending(l, song, info) {
  const loop = l.play.mode === 'loop', part = song.parts[l.play.part] || song.whole, most = part.bars.findLast(b => b <= 8) || part.beats, beats = part.bars.length > 1 && most ? most : part.beats, notes = part.notes.filter(n => L.inStage(n, l.play.stage) && n.t < beats).map(n => ({ midi: n.midi, name: n.name, hand: n.hand, finger: n.finger || 1, t: n.t, d: Math.min(n.d, beats - n.t) })), spots = notes.flatMap(n => [L.keyPos(n.midi), L.anchor([n]) - 2, L.anchor([n]) + 2]);
  return { line: `Now play ${song.title}`, sub: `${loop ? `It counts first, then plays at ${info.saved?.speeds ? L.percent(L.speedOf(info.saved, song)) : 'half'} speed. Join in.` : 'One note at a time, on your own piano.'}${l.play.pedal ? ' Switch on Pedal to see when to press it.' : ''}`, why: l.note && (l.note.includes('|') ? l.note : `What are the numbers?|${l.note}`), bpm: Math.min(96, song.bpm), made: { notes, beats, bars: [0], pulses: [1], tempo: [[0, 60 / Math.min(96, song.bpm)]], pedal: [] }, range: [Math.floor(Math.min(...spots)), Math.ceil(Math.max(...spots))] };
}
// The reason, on a sheet that comes up from below.
function reason(text) {
  const [head, words] = text.split('|'), box = el('dialog', { id: 'whybox', onclose: () => box.remove() }, el('h2', { textContent: head, id: 'whyhead' }), el('p', { textContent: words }), el('button', { id: 'whyok', className: 'lead', textContent: 'Got it', onclick: () => box.close() }));
  box.setAttribute('aria-labelledby', 'whyhead'); box.addEventListener('click', e => { if (e.target === box && e.detail && e.clientY < box.getBoundingClientRect().top) box.close(); }); document.querySelector('.lesson').append(box); box.showModal();
}

/* ---------- one screen ---------- */
const span = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i), white = p => L.whiteAt(Math.round(p));
function fill({ head, say, got, body, paper, scene, info, finish }, s, trying) {
  const tell = (ok, text) => { say.className = `answer ${ok ? 'yes' : 'no'}`; say.textContent = text; }, demo = s.made || C.demo(s), mids = demo.notes.map(n => n.midi), sounds = new Set(mids);
  const flatSide = s.side && info.flat, idle = trying && s.pick && !s.pick.sounds && !s.shows && (s.blocks || s.pedal), keys = flatSide || idle ? null : s.keys ? C.keysIn(s.keys) : s.range ? span(white(s.range[0]), white(s.range[1])) : null, v = { s, trying, demo, beat: 60 / (s.bpm || 88), loud: s.loud, clicks: s.clicks, zero: null, sounds, keys, ok: new Set(), next: null, tapped: null, names: trying && s.hide ? [] : s.names?.map(L.midi) ?? null };
  if (s.clicks) sounds.add(60);
  // on the paper: notes, blocks, hands or a drawing
  const page = trying && s.pick?.staff || s.staff; if (page) { const [clef, notes, time, sig] = page; paper.innerHTML = Reading.staff({ clef, notes, time, sig, names: !trying }); v.staff = [...paper.querySelectorAll('[data-n]')]; const same = s.staff && [...new Set(demo.notes.map(n => n.t))].sort((a, b) => a - b); v.lit = !trying && same.map((t, k) => [t, s.lit ? s.lit[k] : k]); }
  if (s.blocks) paper.append(v.blocks = blocks(trying && s.pick?.blocks || s.blocks));
  if (flatSide || idle && s.pedal) { paper.innerHTML = LessonPictures.of(flatSide ? s.side : 'foot', info.saved); paper.classList.add('drawn'); }
  if (s.pic) { paper.innerHTML = LessonPictures.of(s.pic, info.saved); paper.classList.add('drawn'); }
  if (s.pedal && !trying) paper.append(v.foot = el('div', { className: 'footpic', innerHTML: LessonPictures.of('foot', null, true) }));
  let onkey = () => {};
  if (s.hands) { paper.classList.add('drawn'); paper.append(el('div', { className: `handpics n${s.hands.length}` }, ...s.hands.map(h => handPic(h, info.saved, !trying || !s.fingers, trying && s.fingers && ((f, b) => onkey(f, b)))))); }
  if (keys) {
    keys.forEach(m => sounds.add(m)); const lit = (s.shows || []).map(L.midi), marks = trying ? Object.fromEntries(lit.map(m => [m, 'lit'])) : Object.fromEntries(demo.notes.filter(n => !n.bare).map(n => [n.midi, `${n.hand} hand finger ${n.finger}`]));
    const board = v.board = keyboard(keys, marks, v.names, info.flat, m => { if (v.zero === null) note(m); v.tapped = { m, at: performance.now() }; onkey(m); }); scene.append(board.bed);
    if (!info.flat) { const slot = el('div', { className: 'slot', ariaHidden: 'true' }); scene.prepend(slot); scene.addEventListener('click', e => { if (!e.detail || !e.clientX && !e.clientY) return; e.stopPropagation(); const m = info.keyAt(e.clientX, e.clientY); if (keys.includes(m)) board.press(m); }, true); } // a finger or mouse plays the key it is really on
    v.tags = trying ? [] : Object.entries(s.labels || {}).map(([k, text]) => { const e = el('div', { className: 'tag', ariaHidden: 'true' }, el('b', { textContent: text }), el('i')); e.midi = L.midi(k); scene.append(e); return e; });
    if (s.side && !info.flat) { v.side = SIDES[s.side]; board.bed.hidden = true; v.tags = v.side.points.map(([text, p]) => { const e = el('div', { className: 'tag', ariaHidden: 'true' }, el('b', { textContent: text }), el('i')); e.point = p; scene.append(e); return e; }); if (v.side.ball) scene.append(v.ball = el('i', { className: 'ball', ariaHidden: 'true' })); }
    v.cap = el('p', { className: 'cap', ariaHidden: 'true' }); v.cap.hidden = true; scene.append(v.cap); v.marks = new Map(); v.scene = scene;
    v.range = s.range || s.keys.map(k => L.keyPos(L.midi(k))); v.stage = trying || demo.notes.every(n => n.bare) ? 'none' : ['right', 'left'].filter(h => demo.notes.some(n => n.hand === h)).join('').replace('rightleft', 'both');
    // says: a step about groups of black keys, in words for screen readers. The keys the step is about shine, when no hand is there to show them. A key's own letter goes when a label beside it says the same.
    const named = trying ? [] : Object.entries(s.labels || {}).map(([k, text]) => [L.midi(k), text]); v.bare = v.stage === 'none'; v.shine = !v.bare ? [] : s.says ? keys.filter(m => L.isBlack(m)) : named.length < 3 ? named.map(([m]) => m) : []; v.hush = named.filter(([m, text]) => text === L.letter(m) || L.isBlack(m) && /sharp|flat/.test(text) || text === Names.say('Middle C') && m === 60).map(([m]) => m); if (v.bare) for (const n of demo.notes) n.shine = true;
    if (s.shows) for (const k of s.shows) v.ok.add(L.midi(k));
  }
  if (!trying) scene.append(el('p', { className: 'unseen', textContent: spoken(s, demo) }));
  if (s.pick && trying) for (const n of s.pick.sounds || []) sounds.add(L.midi(n));
  if (!trying) return v;

  if (s.tap) {
    let k = 0, found = new Set(), echo; const all = () => s.tap[k]?.all, tally = () => { got.textContent = all() ? `${found.size} of ${s.tap[k].keys.length} keys` : s.tap.length > 1 && s.tap[k] ? `${k + 1} of ${s.tap.length}` : ''; }; tally();
    onkey = m => {
      const q = s.tap[k]; if (!q) return; clearTimeout(echo); if (v.clear) { v.clear(); v.clear = null; } const want = q.keys.map(L.midi), left = want.filter(w => !found.has(w)), twin = left.find(w => w !== m && (w - m) % 12 === 0); // twin: the same letter somewhere else on this keyboard
      if (!want.includes(m)) { v.next = left[0]; return tell(false, twin ? `That is ${C.word(m)} too. This time use the ${twin < m ? 'lower' : 'higher'} one, further to the ${twin < m ? 'left' : 'right'}.` : q.all ? `That was ${C.word(m)}. The next key has a ring on it.` : C.hint(m, want[0])); }
      v.next = null; v.ok.add(m); if (q.all) { found.add(m); tally(); if (found.size < want.length) return tell(true, found.size === want.length - 1 ? 'Yes. One more.' : 'Yes.'); if (want.length > 2) echo = timers[later(() => want.forEach(note), 700) - 1]; }
      k++; found = new Set(); const more = s.tap[k]; if (!more) { finish(); return tell(true, 'Yes, that’s it.'); }
      v.clear = () => v.ok.clear(); head.textContent = more.say; tally(); tell(true, `Yes. ${more.say}.`);
      const old = v.clear; later(() => { if (v.clear === old) { old(); v.clear = null; } }, 900);
    };
  }
  if (s.fingers) {
    let k = 0; const { ask: list } = s.fingers; got.textContent = `1 of ${list.length}`;
    onkey = (f, b) => {
      const want = list[k]; if (!want) return; if (f !== want) return tell(false, `That is finger ${f}, the ${L.FINGERS[f]}. Count from the thumb: ${[1, 2, 3, 4, 5].slice(0, want).join(', ')}.`);
      b.textContent = f; b.classList.add('ok'); b.ariaLabel += `, finger ${f}`; k++; if (!list[k]) { finish(); return tell(true, `Yes, the ${L.FINGERS[f]} is ${f}. You know all five.`); }
      head.textContent = ask(s, k); got.textContent = `${k + 1} of ${list.length}`; tell(true, `Yes, the ${L.FINGERS[f]} is ${f}. Now tap finger ${list[k]}.`);
    };
  }
  if (s.pick) {
    const { options, answer, hint } = s.pick, bs = options.map(o => el('button', { className: 'choice', textContent: o, said: o, onclick: () => { const ok = o === answer; bs.forEach(b => b.setAttribute('aria-pressed', ok && b.said === o)); if (ok) finish(); tell(ok, ok ? `Yes: ${answer}.` : `Not quite. ${hint}`); } }));
    body.append(el('div', { className: `choices${options.some(o => o.length > 12) ? ' long' : ''}`, role: 'group', ariaLabel: s.pick.ask }, ...bs));
  }
  if (s.beat) beatStep(paper, body, tell, finish, s.beat, sounds);
  if (s.quiz) { for (const p of s.quiz.notes) sounds.add(L.midi(p.replace('_', ''))); const box = el('div'); paper.append(box); Reading.quiz(box, body, s.quiz, { play: p => note(L.midi(p)), done: finish }); say.remove(); const own = body.querySelector('.answer'); body.after(own); }
  return v;
}
// What the picture shows, in words, for screen readers.
function spoken(s, demo) {
  if (s.says) return s.says;
  const labels = s.side ? SIDES[s.side].points.map(([text]) => text).join(', ') : Object.entries(s.labels || {}).map(([k, t]) => `${t} on ${L.midi(k) === 60 ? Names.say('middle C') : C.word(L.midi(k))}`).join(', '), hands = L.HANDS.map(hand => { const steps = L.steps({ ...demo, notes: demo.notes.filter(n => !n.bare) }, hand).slice(0, 10); return steps.length ? `The ${hand} hand plays ${steps.map(x => x.notes.map(n => `${C.word(n.midi)} with finger ${n.finger}`).join(' and ')).join(', then ')}.` : ''; }).join(' ');
  const heard = demo.notes.some(n => n.bare) && !hands.trim() ? `You hear ${[...new Set(demo.notes.map(n => C.word(n.midi)))].join(', ')}.` : ''; return `${labels && `${labels}. `}${hands}${heard}`.trim();
}

/* ---------- keys, hands, blocks and beats ---------- */
// Buttons over the 3D piano, or drawn keys without it. The arrow keys move along them.
function keyboard(all, marks, names, flat, press) {
  const white = all.filter(m => !L.isBlack(m)), w = 100 / white.length, bed = el('div', { className: flat ? 'keybed' : 'keybed clear', role: 'group', ariaLabel: 'Piano keys. Use the arrow keys to move along them.' }), btn = new Map();
  for (const m of all) {
    const name = m === 60 ? Names.say('Middle C') : C.word(m), b = el('button', { className: L.isBlack(m) ? 'black' : 'white', value: m, tabIndex: m === all[0] ? 0 : -1, ariaLabel: `${names && !names.includes(m) ? `${L.isBlack(m) ? 'Black' : 'White'} key: ` : ''}${name}${marks[m] ? `, ${marks[m]}` : ''}`, onclick: () => press(m) }, flat && el('b'), flat && !L.isBlack(m) && el('span', { className: L.letter(m).length > 1 ? 'long' : '', textContent: names && !names.includes(m) || white.length > 16 && m % 12 ? '' : L.letter(m) })); // on a wide keyboard only the Cs have room for a letter
    if (flat) { b.style.left = `${L.isBlack(m) ? white.indexOf(m - 1) * w + w * 0.69 : white.indexOf(m) * w}%`; b.style.width = `${L.isBlack(m) ? w * 0.62 : w}%`; } btn.set(m, b);
  }
  bed.append(...btn.values()); bed.onkeydown = e => { const m = +document.activeElement.value, d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const b = btn.get(m + d); if (b) { btn.get(m).tabIndex = -1; b.tabIndex = 0; b.focus(); } };
  return { bed, btn, press };
}
function handPic(hand, saved, nums, press) {
  const { svg, tips } = LessonPictures.hand(hand, saved), box = el('figure', { className: `handpic ${hand}` }), pic = el('div', { innerHTML: svg });
  tips.forEach(([x, y], k) => { const b = press ? el('button', { ariaLabel: `${hand} ${L.FINGERS[k + 1]}`, value: k + 1, onclick: () => press(k + 1, b) }) : el('b', { textContent: nums ? k + 1 : '' }); b.style.left = `${x}%`; b.style.top = `${y}%`; b.style.setProperty('--n', k); if (press) { const [dx, dy] = [[-4, 0], [-20, -8], [-5, -24], [16, -20], [30, 2]][k]; b.style.margin = `${dy}px 0 0 ${hand === 'left' ? -dx : dx}px`; } pic.append(b); });
  if (!press) { box.role = 'img'; box.ariaLabel = `${hand === 'right' ? 'Right' : 'Left'} hand from above, with 1 on the thumb to 5 on the little finger`; }
  box.append(pic, el('figcaption', { textContent: `${hand === 'right' ? 'Right' : 'Left'} hand` })); return box;
}
const blocks = list => el('div', { className: 'blocks', style: `--wide:${Math.max(...list.map(([w, d]) => Math.max(...w.split(' ').map(x => x.length)) / d)) * list.reduce((n, [, d]) => n + d, 0)}`, role: 'img', ariaLabel: list.map(([w]) => w).join(', ') }, ...list.map(([w, d]) => { const i = el('i', { textContent: w }); i.style.flexGrow = d; return i; }));
// Clicks and lights count one bar, then two or more bars to tap along with. Works without sound too, from the lights.
function beatStep(paper, body, tell, finish, { bar, on, bpm }, sounds) {
  sounds.add(60); const halves = on.some(x => !Number.isInteger(x)), dots = Array.from({ length: bar }, (_, i) => el('i', { textContent: i + 1, className: on.includes(i + 1) ? 'tap' : '' }, ...halves ? [el('b', { textContent: 'and', className: on.includes(i + 1.5) ? 'tap' : '' })] : [])), count = el('p', { className: 'ask', role: 'status', textContent: 'Press Start, then tap the big button.' }); paper.append(el('div', { className: 'beats', ariaHidden: 'true' }, ...dots), count);
  const ms = 60000 / bpm, total = Math.max(8, bar * 4), want = Array.from({ length: total / bar }, (_, k) => on.map(x => k * bar + x - 1)).flat(); let zero = 0, taps = [], running = false, counting = false;
  const tap = e => { if (e.type === 'keydown') { if (e.repeat || e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); } else if (e.type === 'click' && e.detail) return; // the click that ends a press is not a second tap
    const now = performance.now(); pad.classList.add('hit'); setTimeout(() => pad.classList.remove('hit'), 90); const b = (now - zero) / ms; if (running && b > -0.5 && b < total) taps.push(b); };
  const pad = el('button', { id: 'beatpad', textContent: 'Tap here', onpointerdown: tap, onkeydown: tap, onclick: tap }), start = el('button', { id: 'beatstart', textContent: 'Start', onclick: async () => {
    quiet(); const mine = timers; running = false; taps = []; tell(true, ''); counting = true; count.textContent = 'Get ready…'; pad.focus({ preventScroll: true }); await ready(); if (mine !== timers) return;
    const a = Sound.now(), lead = 150; zero = performance.now() + lead + bar * ms; running = true; counting = false;
    for (let i = -bar; i < total; i++) { const k = (i + bar) % bar, t = lead + (i + bar) * ms; if (a !== null) Sound.click(!k, a + t / 1000); later(() => { dots.forEach((d, j) => d.classList.toggle('on', j === k)); if (i === -bar) count.textContent = 'Listen…'; if (i === 0) count.textContent = on.join() === dots.map((_, j) => j + 1).join() ? 'Now tap every beat.' : `Now tap on ${on.map(x => Number.isInteger(x) ? x : `the “and” after ${Math.floor(x)}`).join(', ').replace(/, ([^,]*)$/, ' and $1')}.`; }, t); }
    later(() => { running = false; dots.forEach(d => d.classList.remove('on')); const r = C.timing(taps, want); count.textContent = 'Finished.'; tell(r.good, r.text); if (r.good) finish(); start.textContent = 'Start again'; }, lead + (bar + total) * ms);
  } });
  halt = () => { if (!running && !counting) return; counting = false; running = false; dots.forEach(d => d.classList.remove('on')); count.textContent = 'Press Start, then tap the big button.'; };
  body.append(start, pad);
}

/* ---------- every picture ---------- */
// Two looks from the side: where the eye is, and what the words point at, all in cm from middle C.
const SIDES = {
  curve: { eye: { to: [6, 1, 6], from: [-136, 33, 24] }, points: [['Round fingers', [2, 5.5, 1]], ['Loose, level wrist', [6, 5, 11.5]]], ball: [5, 1.2, 2.6] },
  thumb: { eye: { to: [2, 1, 3], from: [-50, 72, 46] }, points: [['This corner touches', [0.5, 0.6, 0.6]]] },
};
// Where on its key a label points: a white key is narrow between the black ones.
const LEAN = { 0: 0.3, 2: 0.5, 4: 0.7, 5: 0.27, 7: 0.42, 9: 0.58, 11: 0.73 };
// stage: the 3D piano, or null. aim(t, part, waits, due): moves the hands, see js/app.js.
function frame({ stage, want, aim }) {
  const v = view; if (!v) return; const { demo, beat } = v, on = v.zero !== null; if (on) v.t = (performance.now() - v.zero) / 1000 / beat;
  const t = on ? v.t : -1, lead = t + LEAD / beat, chord = !on && demo.notes.length && !v.trying && Math.max(...demo.notes.map(n => n.t)), rest = chord !== false ? demo.notes.filter(n => n.t === chord || n.t < chord && n.t + n.d > chord) : [], holds = rest.length > 1 && !rest[0].bare; // between plays, a chord stays down so that it can be read
  const sounding = on ? demo.notes.filter(n => n.t <= lead && n.t + n.d - Math.min(0.2, n.d * 0.25) > lead) : [];
  for (const b of v.staff || []) b.classList.toggle('now', on && v.lit && v.lit.some(([s, n], k) => n === +b.dataset.n && s <= t + 1e-6 && t < (v.lit[k + 1]?.[0] ?? demo.beats)));
  if (v.blocks) { let from = 0; const kids = [...v.blocks.children], all = v.s.blocks.reduce((q, [, d]) => q + d, 0), u = on && t >= 0 && t < demo.beats ? t % all : -1; kids.forEach((e, k) => { const d = v.s.blocks[k][1]; e.classList.toggle('now', u >= from && u < from + d); from += d; }); }
  if (v.foot) { const down = on && demo.pedal.some(([a, b]) => t >= a && t < b); v.foot.classList.toggle('down', down); }
  if (!v.keys) return;
  if (v.cap && v.s.caps && !v.trying) { const c = on ? v.s.caps.findLast(([b]) => b <= t + 0.05)?.[1] : ''; v.cap.hidden = !c; if (c && v.cap.textContent !== c) v.cap.textContent = c; }
  const touched = v.tapped && performance.now() - v.tapped.at < 450 ? v.tapped.m : 0, said = m => { const k = v.s.tap?.flatMap(q => q.keys).find(k => L.midi(k) === m) || ''; return /[#b]/.test(k) ? k[0] + (k[1] === 'b' ? '♭' : '♯') : ''; }, tint = m => ({ midi: m, name: said(m), hand: m < 60 && !demo.notes.some(n => n.hand === 'right' && n.midi === m) && (demo.notes.some(n => n.hand === 'left') || v.s.keys?.[1] === 'C4') ? 'left' : 'right', finger: 1, bare: true, t: 0, d: 1 });
  const extra = v.trying ? [...new Set([...v.ok, touched].filter(Boolean))].map(m => v.held?.get(m) || (v.held ||= new Map()).set(m, tint(m)).get(m)) : touched && !on ? [v.touch?.midi === touched ? v.touch : v.touch = tint(touched)] : [];
  const down = [...(holds ? rest : sounding), ...extra], hand = v.stage !== 'none';
  if (stage) {
    want.range = v.range; want.stage = v.stage; want.deep = true; want.close = false; want.names = v.names; want.eye = v.side?.eye || null; want.shine = on ? v.shine.filter(() => !sounding.length) : v.shine; want.hush = v.hush; want.plain = !!v.s.plain; want.bare = v.bare; want.under = v.under || 0; want.down = down; want.soon = on ? demo.notes.filter(n => n.t > lead && n.t - lead < 0.7) : !v.trying && hand && !holds ? demo.notes.filter(n => n.t === demo.notes[0].t) : [];
    if (!hand) { want.ready = []; want.wait = []; } else aim(on ? lead : holds ? chord : -1, demo, !on, (b, round) => round ? 9 : (b - lead) * beat);
  } else for (const [m, b] of v.board.btn) { const n = down.find(n => n.midi === m); b.classList.toggle('on', !!n); const w = n && !n.bare ? n.finger : ''; if (b.firstChild.textContent !== String(w)) { b.firstChild.textContent = w; b.firstChild.className = n?.hand === 'left' ? 'l' : 'r'; } }
}
// After the piano has been drawn: put the buttons, labels, ticks and the ring over its keys.
function lay(stage) {
  const v = view; if (!v?.keys) return; const box = v.scene.getBoundingClientRect(), low = Math.min(...[...v.scene.parentNode.querySelectorAll('.stepnav,.stepdo .choices')].map(e => e.getBoundingClientRect()).filter(r => r.height && r.left < box.right && r.right > box.left).map(r => r.top), box.bottom); v.under = Math.max(0, Math.round(box.bottom - Math.max(low, box.top)));
  const bed = v.board.bed.getBoundingClientRect();
  const spot = m => { if (stage) return stage.spot(m); const r = v.board.btn.get(m).getBoundingClientRect(); return [r.left - box.left, r.top - box.top, r.width, r.height]; };
  if (stage) for (const [m, b] of v.board.btn) { const s = spot(m).map(Math.round).join('px ') + 'px'; if (b.at !== s) { b.at = s; [b.style.left, b.style.top, b.style.width, b.style.height] = s.split(' '); } }
  if (v.side && stage) { // words beside the hand, one under the other at the top, each with a line to its place
    v.tags.forEach((e, k) => { const [x, y] = stage.see(e.point), wide = e.wide ||= e.firstChild.offsetWidth, cx = Math.max(wide / 2 + 10, Math.min(box.width - wide / 2 - 10, x)), top = Math.max(4, Math.min(box.height * 0.16, y - 90)) + (v.tags.length - 1 - k) * -6, key = [x, y, cx, top].map(Math.round).join(); if (e.key === key) return; e.key = key; e.style.translate = `${cx - wide / 2}px ${top}px`; e.lastChild.style.cssText = `left:${x - cx + wide / 2 - 1.5}px;height:${Math.max(6, y - top - 32)}px`; });
    if (v.ball) { const [x, y] = stage.see(v.side.ball), [, y1] = stage.see([v.side.ball[0], v.side.ball[1] + 2.7, v.side.ball[2]]), r = Math.abs(y - y1), key = [x, y, r].map(Math.round).join(); if (v.ball.key !== key) { v.ball.key = key; v.ball.style.cssText = `left:${x - r}px;top:${y - r}px;width:${2 * r}px;height:${2 * r}px`; } }
    return;
  }
  const rows = [], set = []; for (const e of v.tags) {
    const [x, y, w, h] = spot(e.midi), wide = e.wide ||= e.firstChild.offsetWidth, on = v.bare && v.hush.includes(e.midi) && !L.isBlack(e.midi) && (wide - 22) * 1.6 + 16 < w; e.classList.toggle('on', on); if (on) { const at = `${Math.round(x + w / 2)}px ${Math.round(y + h * 0.78)}px`; if (e.key !== at) e.style.translate = e.key = at; continue; } // it fits on its own key, in place of the letter
    const mid = x + w * (LEAN[e.midi % 12] ?? 0.5), cx = Math.max(wide / 2 + 6, Math.min(box.width - wide / 2 - 6, mid)); let row = 0; while (rows[row] !== undefined && cx - wide / 2 < rows[row] + 6) row++; rows[row] = cx + wide / 2; set.push([e, y, h, wide, mid, cx, row]);
  }
  for (const [e, y, h, wide, mid, cx, row] of set) { // just above the keys, or as high as the picture goes
    const top = Math.max(2 + (rows.length - 1) * 40, y - 38) - row * 40, land = L.isBlack(e.midi) || v.s.says ? 0.3 : v.hush.includes(e.midi) && v.bare ? 0.72 : v.bare ? 0.52 : 0.34, key = [cx, mid, top, y, h].map(Math.round).join(); if (e.key === key) continue; e.key = key; e.style.translate = `${cx - wide / 2}px ${top}px`; e.lastChild.style.cssText = `left:${mid - cx + wide / 2 - 1.5}px;height:${Math.max(6, y + h * land - top - 32)}px`;
  }
  const want = new Map(); if (v.trying && !v.s.shows) for (const m of v.ok) want.set(m, 'tick'); if (v.next) want.set(v.next, 'ring');
  for (const [m, e] of v.marks) if (want.get(m) !== e.kind) { e.remove(); v.marks.delete(m); }
  for (const [m, kind] of want) { let e = v.marks.get(m); if (!e) { e = el('i', { className: `mark ${kind}`, ariaHidden: 'true' }); e.kind = kind; v.marks.set(m, e); v.scene.append(e); } const [x, y, w, h] = spot(m), s = `${Math.round(x + w / 2)}px ${Math.round(y + h * (L.isBlack(m) ? 0.78 : 0.84))}px`; if (e.at !== s) { e.at = s; e.style.translate = s; } }
}
globalThis.LessonView = { show, quiet: () => { if (view) { quiet(); halt?.(); } }, stop: () => { stop(); shown = null; }, frame, lay, busy: () => !!view, screens };
}
