// The learner's own path: lessons and songs in order, chosen from the welcome answers. Pure rules, no drawing. js/course.js, js/start.js and js/welcome.js show it.
// Which order and why, with sources: learn/PATHS.md. The path never depends on progress, so it doesn't change under someone's feet; progress only decides what comes next.
{
// From the easiest song to the hardest.
const ORDER = ['hot-cross-buns', 'mary-lamb', 'ode-to-joy', 'twinkle', 'au-clair', 'frere-jacques', 'london-bridge', 'jingle-bells', 'saints', 'amazing-grace', 'silent-night', 'minuet-in-g', 'clementi-sonatina', 'fur-elise', 'prelude-in-c', 'the-entertainer'];
const LEVELS = { none: 'New to piano', little: 'Beginner', some: 'Getting going', sure: 'Skilled player' };
// The songs a gap in a path may hold: what the learner likes comes first, then the first in the list. An id on its own is always that song.
const EASY = ['hot-cross-buns', 'twinkle', 'jingle-bells', 'au-clair', 'frere-jacques'], FIRST = ['hot-cross-buns', 'twinkle', 'ode-to-joy', 'jingle-bells', 'saints', 'au-clair', 'frere-jacques', 'london-bridge'], LATER = ['saints', 'jingle-bells', 'amazing-grace', 'silent-night', 'minuet-in-g', 'frere-jacques'], SLOW = ['amazing-grace', 'silent-night', 'minuet-in-g', 'saints'], KNOWN = ['twinkle', 'ode-to-joy', 'jingle-bells', 'amazing-grace', 'minuet-in-g'];
const READ = ['read-c', 'read-db', 'read-ea', 'read-fg'], CHORDS = ['chord-c', 'chord-f', 'chord-g', 'chord-change'];
// The second half of both beginner paths. early: reading comes before songs, for someone about to start lessons with a teacher.
const grow = early => [...(early ? [] : [FIRST, ...READ]), 'first-chord', FIRST, 'read-lengths', 'read-bars', 'read-outer', 'scale-right', 'scale-left', LATER, ...CHORDS, 'read-sharps', 'read-tune', 'chord-both', 'chord-song', 'pedal', SLOW];
const PATHS = {
  none: a => a.early ? ['keys', 'fingers', 'beats', 'first-tune', 'left-tune', 'longer-tune', ...READ, 'together', 'both-tune', FIRST, ...grow(true)] : ['keys', 'fingers', 'beats', 'first-tune', 'left-tune', 'longer-tune', 'together', 'both-tune', ...grow()],
  little: a => a.early ? ['fingers', EASY, 'beats', 'left-tune', 'longer-tune', ...READ, 'together', 'both-tune', FIRST, ...grow(true)] : ['fingers', EASY, 'beats', 'left-tune', 'longer-tune', 'together', 'both-tune', ...grow()],
  some: a => [...(a.song ? [KNOWN] : []), ...(a.reads === 'no'
    ? ['read-c', 'read-db', LATER, 'read-ea', 'read-fg', 'scale-right', 'read-lengths', 'read-bars', LATER, 'scale-left', 'first-chord', 'read-outer', ...CHORDS, 'read-sharps', 'read-tune']
    : ['scale-right', LATER, 'scale-left', 'first-chord', ...CHORDS, LATER, ...(a.reads ? ['read-fg'] : READ), 'read-lengths', 'read-bars', 'read-outer', 'read-sharps', 'read-tune']), 'chord-both', 'chord-song', 'pedal', SLOW, 'minuet-in-g', 'fur-elise'],
  sure: a => [...(a.back ? ['minuet-in-g'] : a.song ? ['clementi-sonatina'] : []), ...(a.reads === 'no' ? ['read-c', 'read-db', 'clementi-sonatina', 'read-ea', 'read-fg', 'fur-elise', 'read-lengths', 'read-bars', 'read-outer', 'prelude-in-c', 'read-sharps', 'read-tune']
    : ['clementi-sonatina', 'read-lengths', 'read-bars', 'fur-elise', 'read-outer', 'read-sharps', 'prelude-in-c', 'read-tune']), 'chord-change', 'chord-both', 'chord-song', 'the-entertainer'],
};
const WHY = {
  keys: 'Everything starts from middle C', fingers: 'Every song here uses these numbers', beats: 'A steady beat holds a tune together', 'first-tune': 'A whole tune with three keys', 'left-tune': 'Your left hand gets its own turn', 'longer-tune': 'The first one with all five fingers',
  together: 'The step before real two-hand songs', 'both-tune': 'Your first song with both hands', 'scale-right': 'Move past five keys without a gap', 'scale-left': 'The same move for your left hand', 'first-chord': 'Three keys at once, under most songs', pedal: 'Your hands are ready, so add your foot',
  'read-c': 'Reading starts from one note', 'read-db': 'The notes next to middle C', 'read-ea': 'Read by steps and skips', 'read-fg': 'All five notes under each hand', 'read-lengths': 'See how long to hold a note', 'read-bars': 'Count along with any page', 'read-outer': 'Read further from middle C', 'read-sharps': 'Read the black keys', 'read-tune': 'Put your reading to work',
  'chord-c': 'The same chord in either hand', 'chord-f': 'The second of three useful chords', 'chord-g': 'The third of three useful chords', 'chord-change': 'Move smoothly from chord to chord', 'chord-both': 'The same chords in two places', 'chord-song': 'Play a tune over its chords',
};
const LIKES = { Classical: 'classical music', 'Folk and hymns': 'folk and hymns', 'Nursery rhyme': 'nursery rhymes', Carol: 'Christmas carols' };

const about = saved => saved.about || {}, wants = (saved, w) => [about(saved).why || []].flat().includes(w);
// Where the path starts. Someone who asks to start from zero does; if they play well, they begin one level lower. note: what that means, in one line.
function level(saved) {
  const a = about(saved), had = LEVELS[a.level] ? a.level : 'none', id = wants(saved, 'zero') ? had === 'sure' ? 'some' : 'none' : had, song = wants(saved, 'songs') || wants(saved, 'back'), reads = a.reads === 'no';
  return { id, name: LEVELS[id], note: { none: 'Starts from the very beginning.', little: 'Skips the very first lesson, and a song comes early.', some: `${song ? 'A song first, then ' : 'Starts with '}${reads ? 'reading music, scales and chords.' : 'scales, chords and longer songs.'}`, sure: reads ? 'Learn to read music, with harder songs in between.' : 'Harder songs, and only the lessons that still help.' }[id] };
}
// Every step of the path, in order: { kind: 'lesson' or 'song', id, why }.
function route(songs, saved) {
  const a = about(saved);
  const back = wants(saved, 'back'), likes = [a.music || []].flat(), used = new Set(), out = []; let said = '';
  for (const x of PATHS[level(saved).id]({ reads: a.reads, back, song: back || wants(saved, 'songs'), early: wants(saved, 'lessons') })) {
    if (WHY[x]) { if (!(a.reads === 'yes' && x.startsWith('read-')) && !(x === 'pedal' && a.age === '7')) out.push({ kind: 'lesson', id: x, why: WHY[x] }); continue; } // someone under 8 may not reach the pedal
    const pool = [x].flat().map(id => songs.find(s => s.id === id)).filter(s => s && !used.has(s.id)), s = pool.find(s => likes.includes(s.type)) || pool[0]; if (!s) continue; used.add(s.id);
    const fits = likes.includes(s.type) && !said.includes(s.type) && LIKES[s.type]; if (fits) said += s.type; // said once for each kind of music, then each song speaks for itself
    out.push({ kind: 'song', id: s.id, why: fits ? `You like ${fits}` : back && !out.length ? 'A good one to get back into it' : s.about.replace(/\.$/, '') });
  }
  return out;
}
const key = x => x.kind === 'song' ? `song-${x.id}` : x.id; // where a skip is kept in saved.course
// 'done', 'skipped' or ''. Half of a song's parts is enough to move on, so a long song never blocks the path.
function state(songs, saved, x) {
  const course = saved.course || {}, mark = course[key(x)] || ''; if (x.kind === 'lesson') return mark;
  const s = songs.find(s => s.id === x.id); return s && Lesson.partsDone(saved, s) >= Math.ceil(s.parts.length / 2) ? 'done' : mark;
}
// all: the path with the state of each step. now: the next step, or null at the end. next: what is left, in the order it comes, then what was skipped. done: how many are done.
function look(songs, saved) {
  const all = route(songs, saved).map(x => ({ ...x, state: state(songs, saved, x) })), next = [...all.filter(x => !x.state), ...all.filter(x => x.state === 'skipped')];
  return { level: level(saved), all, next, now: next[0]?.state === '' ? next[0] : null, done: all.filter(x => x.state === 'done').length };
}
const now = (songs, saved) => look(songs, saved).now;
// Songs that fit, best first: the ones on the path, then others near the learner's level. Learned songs and the one open now are left out.
function picks(songs, saved, n = 4) {
  const l = look(songs, saved), high = l.level.id === 'sure', row = high ? [...ORDER].reverse() : l.level.id === 'some' ? [...ORDER.slice(7), ...ORDER.slice(0, 7).reverse()] : ORDER, ids = [...l.next.filter(x => x.kind === 'song').map(x => x.id), ...row];
  return [...new Set(ids)].map(id => songs.find(s => s.id === id)).filter(s => s && s.id !== saved.last && Lesson.partsDone(saved, s) < s.parts.length && (['some', 'sure'].includes(l.level.id) || !l.now || s.level === 'Easy')).slice(0, n);
}
globalThis.Path = { ORDER, level, route, state, look, now, key, picks };
}
