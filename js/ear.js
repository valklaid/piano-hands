// The home note is separate from the notes to copy. A tune stops just before the missing note.
{
const LEVELS = [
  { id: 1, title: 'Higher or lower?', about: 'Compare two notes' },
  { id: 2, title: 'Find the note', about: 'Choose C, D or E' },
  { id: 3, title: 'C to G', about: 'Choose from five keys' },
  { id: 4, title: 'C to C', about: 'Use the whole scale' },
  { id: 5, title: 'Copy 3 notes', about: 'Move one step at a time' },
  { id: 6, title: 'Copy 4 or 5 notes', about: 'Listen for small skips' },
  { id: 7, title: 'Finish the tune', about: 'Find the next note' },
  { id: 8, title: 'Happy or sad?', about: 'Hear major and minor chords' }
];
const scale = [60, 62, 64, 65, 67, 69, 71, 72];
// Song id, number of notes to hear, home note for the song.
const tunes = [
  ['ode-to-joy', 7, 60], ['twinkle', 6, 60], ['jingle-bells', 7, 60], ['hot-cross-buns', 5, 60],
  ['mary-lamb', 7, 60], ['au-clair', 4, 67], ['frere-jacques', 3, 67], ['london-bridge', 6, 60]
];

function ask(levelId, random = Math.random) {
  const pick = list => list[Math.min(list.length - 1, Math.floor(random() * list.length))];
  const id = Number(levelId);
  let home = 60, to = 72, answer, song, beats, prompt;
  if (id === 1) {
    answer = [pick([53, 55, 57, 59, 62, 64, 65, 67])];
  } else if (id >= 2 && id <= 4) {
    to = [64, 67, 72][id - 2];
    answer = [pick(scale.filter(m => m <= to))];
  } else if (id === 5 || id === 6) {
    const count = id === 5 ? 3 : pick([4, 5]);
    const skip = id === 6 ? pick([1, 2, 3]) : -1;
    let i = pick([0, 1, 2, 3, 4, 5, 6, 7]);
    answer = [scale[i]];
    while (answer.length < count) {
      const step = answer.length === skip ? 2 : 1;
      i = pick([i - step, i + step].filter(j => j >= 0 && j < scale.length));
      answer.push(scale[i]);
    }
  } else if (id === 7) {
    const [name, n, root] = pick(tunes);
    const raw = SONGS.find(s => s.id === name);
    const line = Lesson.compile(raw).whole.notes.filter(note => note.hand === 'right');
    song = raw.title;
    home = root;
    prompt = line.slice(0, n).map(note => note.midi);
    beats = line.slice(0, n).map(note => note.d);
    answer = [line[n].midi];
  } else if (id === 8) {
    answer = [home, pick([63, 64]), home + 7];
  } else throw new RangeError('Unknown ear training level');
  return { id, home, from: 60, to, prompt: prompt || answer.slice(), answer, song, beats };
}

function check(q, played) {
  const result = (ok, hint) => ({ ok, hint: ok ? '' : hint });
  if (q.id === 1) {
    const direction = n => Math.sign(n - q.home);
    return result(played.length === 1 && direction(played[0]) === direction(q.answer[0]), 'Listen to the second note again');
  }
  if (q.id === 8) {
    return result(played.length === 3 && q.answer.every(m => played.includes(m)), 'Listen to the chord again');
  }
  for (let i = 0; i < q.answer.length; i++) {
    if (i >= played.length) return result(false, 'Play the next note');
    if (played[i] !== q.answer[i]) return result(false, played[i] < q.answer[i] ? 'A bit higher' : 'A bit lower');
  }
  return result(played.length === q.answer.length, 'Try again');
}

globalThis.Ear = { LEVELS, ask, check };
}
