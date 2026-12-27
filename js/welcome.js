// The welcome for new learners: an opening, seven questions answered on picture cards (six for someone who has never played), a plan with the days a week, and a first note.
// Answers are kept in saved.about (hand size, letters and weekly goal go where the app already keeps them). app.js calls Welcome.draw(box, info, go).
{
// opts may depend on the earlier answers. many: more than one answer. two: long answers, so every card keeps room for two lines. when: who gets the question (everyone, if left out).
// Every question has 2, 3, 4, 6 or 8 answers, which fill whole rows of equal cards on every screen.
const ASK = [
  { k: 'age', q: 'How old are you?', note: 'This helps suggest a hand size.', opts: () => [['7', 'Under 8'], ['12', '8 to 12'], ['17', '13 to 17'], ['59', '18 or over']] },
  { k: 'level', q: 'How much have you played?', note: 'This sets the first lesson.', opts: () => [['none', 'Never'], ['little', 'A little'], ['some', 'A few songs'], ['sure', 'I play well']] },
  { k: 'reads', when: a => a.level !== 'none', q: 'Can you read sheet music?', note: 'If you choose Yes, the letters inside the notes are turned off.', opts: () => [['no', 'Not yet'], ['little', 'A little'], ['yes', 'Yes']] },
  { k: 'why', many: true, two: true, q: 'What do you want to do?', note: 'Choose as many as you like.', opts: () => [['songs', 'Play songs I love'], ['zero', 'Start from zero'], ['back', 'Get back into it'], ['lessons', 'Get ready for lessons']] },
  { k: 'music', many: true, two: true, q: 'What music do you like?', note: 'Choose as many as you like.', opts: () => [['Classical', 'Classical'], ['Folk and hymns', 'Folk and hymns'], ['Nursery rhyme', 'Nursery rhymes'], ['Carol', 'Christmas carols'], ['pop', 'Pop and film'], ['all', 'A bit of everything']] },
  { k: 'gender', q: 'Are you female or male?', note: 'This chooses which hand sizes you see.', opts: () => [['female', 'Female'], ['male', 'Male']] },
  { k: 'hand', q: 'Which hand size is closest to yours?', note: a => `Length from wrist to middle fingertip${HandTypes.sexOf(a) || child(a) ? ', and the white keys it reaches' : ''}.${!a.age && !HandTypes.sexOf(a) ? ' Children’s sizes are in Settings.' : ''}${suggested(a) ? ` ${HandTypes.typeOf(suggested(a)).short} is a good first guess.` : ''}`,
    opts: a => sizes(a).map(t => [t.id, t.short, t.sex && sizes(a).some(o => o.sex && o.sex !== t.sex) ? `${t.sex === 'female' ? 'Female' : 'Male'} ${Math.round(t.length)}\u00a0cm` : `${Math.round(t.length)}\u00a0cm, ${t.keys}\u00a0keys`]) },
];
const asked = a => ASK.filter(q => !q.when || q.when(a));
// Without an answer about gender: the adult hands of both, or for a child both child sizes and the two smaller adult sizes of each.
const child = a => ['7', '12'].includes(a.age);
const sizes = a => { const sex = HandTypes.sexOf(a); return sex ? HandTypes.forSex(sex) : HandTypes.TYPES.filter(t => child(a) ? !t.sex || ['small', 'average'].includes(t.size) : t.sex); };
const suggested = a => { const sex = HandTypes.sexOf(a); return a.age === '7' ? 'young' : a.age === '12' ? 'older' : !sex || !a.age ? '' : sex === 'female' ? 'small' : a.age === '17' ? 'male-small' : 'large'; };

/* ---------- what the answers change ---------- */
const empty = o => !Object.keys(o || {}).length;
// New: the welcome was never finished or skipped on this device, even if there is saved progress. used: the saved hand is a real choice.
const used = saved => saved.welcome || !!saved.last || ['songs', 'at', 'days', 'course', 'likes', 'stars'].some(k => !empty(saved[k])), isNew = saved => !saved.welcome;
const answer = (saved, k) => k === 'hand' ? (used(saved) || saved.about.hand ? saved.hand : '') : k === 'age' && saved.about.age === '60' ? '59' : saved.about[k] || ''; // 60 or over was its own answer once
const has = (saved, k, v) => [answer(saved, k)].flat().includes(v);
function put(saved, k, v, now) {
  const a = saved.about; if (ASK.find(q => q.k === k)?.many) { const l = [a[k] || []].flat(), next = l.includes(v) ? l.filter(x => x !== v) : [...l, v]; if (next.length) a[k] = next; else delete a[k]; return; }
  a[k] = v;
  if (k === 'hand') saved.hand = v; if (k === 'gender' && (a.hand || !used(saved))) { saved.hand = HandTypes.swap(saved.hand, v); if (a.hand) a.hand = saved.hand; } if (k === 'goal') Rewards.setGoal(saved, +v, now); if (k === 'reads') saved.letters = v !== 'yes'; if (k === 'level' && v === 'none') { delete a.reads; saved.letters = true; } // someone new isn't asked, and needs the letters
}
// From the easiest song to the hardest.
const ORDER = ['hot-cross-buns', 'mary-lamb', 'ode-to-joy', 'twinkle', 'au-clair', 'frere-jacques', 'london-bridge', 'jingle-bells', 'saints', 'amazing-grace', 'silent-night', 'minuet-in-g', 'fur-elise'];
const START = { none: 'keys', little: 'fingers', some: 'scale-right', sure: 'pedal' };
// How many lessons of the course come before the learner's level. They are extra: offered last, and never counted as unfinished.
const ahead = saved => Math.max(0, Course.LESSONS.filter(l => l.list === 'course').findIndex(l => l.id === START[saved.about?.level]));
// The lesson to do next: from the learner's level on, then the other lists, then the extra ones, then whatever was skipped.
function lesson(saved) {
  const { LESSONS, next } = Course, done = saved.course || {}, a = saved.about, reads = a.reads === 'no' && ['some', 'sure'].includes(a.level), read = state => reads && LESSONS.find(l => l.list === 'reading' && done[l.id] === state), then = next(done, ahead(saved));
  return read(undefined) || then && done[then.id] === 'skipped' && read('skipped') || then;
}
// Songs that fit, best first: only easy ones for a beginner, then the music they like, then the easiest (or for a player, the hardest). Songs already learned or open now are left out.
function picks(songs, saved, n = 3) {
  const a = saved.about, hard = ['some', 'sure'].includes(a.level), likes = [a.music || []].flat(), row = hard ? [...ORDER].reverse() : ORDER;
  return songs.filter(s => row.includes(s.id) && s.id !== saved.last && (hard || s.level === 'Easy') && Lesson.partsDone(saved, s) < s.parts.length).map(s => [s, (likes.includes(s.type) ? 0 : 100) + row.indexOf(s.id)]).sort((x, y) => x[1] - y[1]).slice(0, n).map(x => x[0]);
}
const songFirst = a => ['some', 'sure'].includes(a.level) && [a.why || []].flat().includes('songs');
const tips = a => [[a.music || []].flat().includes('pop') && 'For pop and film songs, add your own sheet music in Songs.'].filter(Boolean);

/* ---------- drawing ---------- */
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>', TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>';
const NOTES = [60, 62, 64, 65, 67, 69, 71, 72], HEAR = Array.from({ length: 24 }, (_, i) => 53 + i), STAY = 420; // each answer plays a white key from middle C up; ms an answer is seen before the next question
let step = 0, timer = 0, seen = null;
// step: 0 opening, then the questions asked, then the plan and the first note
const begin = () => { clearTimeout(timer); step = 0; seen = null; };
const lead = (id, text, onclick) => el('button', { id, className: 'lead', textContent: text, onclick }), quiet = (id, text, onclick) => el('button', { id, className: 'quiet', textContent: text, onclick });
const head = text => el('h1', { id: 'asktitle', tabIndex: -1, textContent: text });

// Answers as cards with a picture. The words under it are the answer.
const cards = (label, list, two) => el('div', { className: `answercards n${list.length}${two ? ' two' : ''}`, role: 'group', ariaLabel: label }, ...list.map(([id, text, small, on, press, pic]) => {
  const b = el('button', { id, className: 'answercard', onclick: press }, el('span', { className: 'pic', innerHTML: pic.svg }), el('span', { className: 'words' }, el('strong', { textContent: text }), small && el('small', { textContent: small })), el('i', { innerHTML: TICK })); b.firstChild.style.background = pic.tint; b.setAttribute('aria-pressed', on); return b; }));
// Piano keys as buttons, for the first note. black: where a black key stands between two white ones.
const keys = (label, list) => el('div', { className: 'answers', role: 'group', ariaLabel: label }, ...list.map(([id, text, small, on, press], i) => {
  const b = el('button', { id, onclick: press }, el('span', { className: 'words' }, el('strong', { textContent: text }), small && el('small', { textContent: small })), el('i')); b.lastChild.innerHTML = TICK; b.setAttribute('aria-pressed', on); if (i && i !== 3) b.classList.add('black'); return b; }));

let deep = null; // the key last played on the first note screen
const SCREENS = {
  open: (info, go, to) => [el('div', { className: 'slot' }), el('div', { className: 'words' }, head('Learn songs one finger at a time'), el('p', { textContent: 'Answer a few quick questions to get a first lesson and songs that fit. It takes about a minute.' })),
    el('div', { className: 'foot' }, lead('getstarted', 'Get started', () => { go.ready(); to(1); }), quiet('skipall', 'Skip', () => go.finish('home')))],
  ask(info, go, to) {
    const s = info.saved, a = s.about, list = asked(a), q = list[step - 1], next = () => to(step + 1), on = v => String(has(s, q.k, v));
    const bar = el('div', { className: 'far', role: 'progressbar', ariaLabel: `Question ${step} of ${list.length}`, ariaValueMin: 0, ariaValueMax: list.length, ariaValueNow: step }, el('i')); bar.style.setProperty('--far', step / list.length);
    const back = el('button', { id: 'askback', ariaLabel: 'Back', onclick: () => to(step - 1) }); back.innerHTML = BACK;
    const board = cards(q.q, q.opts(a).map(([v, text, small], i) => [`ask-${v.toLowerCase().replaceAll(' ', '-')}`, text, small, on(v), () => {
      clearTimeout(timer); put(s, q.k, v, info.now); go.keep(q.k); if (on(v) === 'true') go.note(NOTES[i]);
      [...board.children].forEach((b, n) => b.setAttribute('aria-pressed', on(q.opts(a)[n][0]))); if (!q.many) timer = setTimeout(next, STAY);
    }, Pictures.of(q.k, v)]), q.two);
    const more = q.many && lead('asknext', 'Next', next);
    return [el('div', { className: 'asktop' }, back, bar, quiet('askskip', 'Skip', () => { clearTimeout(timer); next(); })),
      el('div', { className: 'words' }, head(q.q), q.note && el('p', { textContent: typeof q.note === 'function' ? q.note(a) : q.note })), board, el('div', { className: 'foot' }, more, quiet('askrest', 'Skip the rest', () => to(asked(a).length + 1)))];
  },
  plan(info, go, to) {
    const s = info.saved, l = lesson(s), list = picks(info.songs, s), row = (small, text, more) => el('li', {}, el('small', { textContent: small }), el('strong', { textContent: text }), more && el('small', { textContent: more })), back = el('button', { id: 'askback', ariaLabel: 'Back', onclick: () => to(step - 1) }); back.innerHTML = BACK;
    const days = el('div', { className: 'pick', role: 'group', ariaLabel: 'Days of practice a week' }, ...[1, 2, 3, 4, 5, 6, 7].map(n => { const b = el('button', { id: `day-${n}`, textContent: n, ariaLabel: n === 1 ? '1 day a week' : `${n} days a week`, onclick: () => { put(s, 'goal', String(n), info.now); go.keep('goal'); [...days.children].forEach((e, i) => e.setAttribute('aria-pressed', i + 1 === n)); } }); b.setAttribute('aria-pressed', n === s.goal); return b; }));
    return [el('div', { className: 'asktop' }, back), el('div', { className: 'words' }, head('Your plan')),
      el('ul', { className: 'plan' }, l && row('First lesson', l.title, `About ${l.minutes} minutes`), list.length && row('Songs that fit', list.map(x => x.title).join(', ')), el('li', {}, el('small', { textContent: 'Days a week' }), days, el('small', { textContent: 'One minute is enough for a day to count' }))),
      el('div', { className: 'tips' }, ...tips(s.about).map(t => el('p', { textContent: t }))), el('div', { className: 'foot' }, lead('firstnote', 'Play your first note', () => { go.ready(); to(step + 1); }), quiet('gohome', 'Go to Home', () => go.finish('home')))];
  },
  note(info, go, to) {
    const l = lesson(info.saved), first = songFirst(info.saved.about) && picks(info.songs, info.saved, 1)[0], says = el('p', { role: 'status', textContent: 'Tap C, the white key just left of the two black keys. On a piano, your right thumb plays it.' });
    const begins = lead('startfirst', first ? `Start ${first.title}` : l ? 'Start the first lesson' : 'Go to Home', () => go.finish(first ? first.id : l ? `learn-${l.id}` : 'home')), back = el('button', { id: 'askback', ariaLabel: 'Back', onclick: () => to(step - 1) }); back.innerHTML = BACK; begins.hidden = true;
    deep = null; const names = ['C', 'D', 'E', 'F', 'G'], WHERE = 'just before the two black keys';
    const tap = m => { // any key on the 3D piano, or one of the five buttons
      deep = { midi: m, at: performance.now() }; go.note(m); [...board.querySelectorAll('button')].forEach((b, k) => b.setAttribute('aria-pressed', NOTES[k] === m)); if (m === 60) { says.textContent = 'That’s middle C, your first note.'; begins.hidden = false; return; }
      const n = Lesson.letter(m); says.textContent = Lesson.isBlack(m) ? 'That was a black key. C is the white key just left of the two black keys.' : n === 'C' ? `That was ${m > 60 ? 'a higher' : 'a lower'} C. Middle C is further ${m > 60 ? 'left' : 'right'}.` : `That was ${n}. C is further ${m > 60 ? 'left' : 'right'}, ${WHERE}.`;
    };
    const board = keys('Piano keys', names.map((n, i) => [`key-${n}`, n, i ? '' : 'Thumb', false, () => tap(NOTES[i])])); board.classList.add('real');
    if (info.keyAt) { // see-through buttons lie over the 3D piano for keyboards and screen readers; a finger or mouse plays the key it is really on
      board.classList.add('deep'); [...board.children].forEach((b, i) => { b.dataset.key = NOTES[i]; }); board.prepend(el('div', { className: 'slot', ariaHidden: 'true' }));
      board.addEventListener('click', e => { if (!e.detail || !e.clientX && !e.clientY) return; e.stopPropagation(); const m = info.keyAt(e.clientX, e.clientY); if (m) tap(m); }, true);
    }
    return [el('div', { className: 'asktop' }, back), el('div', { className: 'words' }, head('Play your first note'), says), board, el('div', { className: 'foot' }, begins, quiet('gohome', 'Go to Home', () => go.finish('home')))];
  },
};
// info: { saved, songs, now }. go: { to(place), finish(place), keep(question), ready(), note(midi) }.
function draw(box, info, go) {
  const n = asked(info.saved.about).length, name = !step ? 'open' : step <= n ? 'ask' : step === n + 1 ? 'plan' : 'note', to = k => { clearTimeout(timer); step = Math.max(0, k); go.redraw(); };
  const page = el('section', { className: `welcome is-${name}` }, ...SCREENS[name](info, go, to)); box.replaceChildren(page); if (seen === step) return;
  const d = seen === null ? 0 : step > seen ? 36 : -36; seen = step; if (!d) return; page.querySelector('#asktitle').focus({ preventScroll: true }); scrollTo(0, 0);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) page.animate([{ opacity: 0, transform: `translateX(${d}px)` }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.3,1)' }); else page.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
}
globalThis.Welcome = { ahead, played: () => deep, ASK, asked, HEAR, isNew, put, answer, suggested, lesson, picks, songFirst, tips, begin, draw, stop: () => clearTimeout(timer) };
}
