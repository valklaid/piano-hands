// The sight-reading lesson for people who already play. Its line comes from js/sight-line.js and changes with the date. Facts and sources: lessons/SOURCES.md.
{
const now = new Date(), today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
const LESSONS = [
  { id: 'sk-sight', list: 'skilled', title: 'Read a new line', about: 'Play music you have never seen', minutes: 5, play: { song: 'course-sight-today', part: 0, stage: 'both', mode: 'loop' }, note: 'Will it change?|This line changes with the date, so come back for another one.', steps: [
    { line: 'Choose music that is much easier', why: 'How much easier?|Piano teachers suggest at least two levels below the pieces you play now. Then you can keep going and still look at the page.', staff: ['treble', 'G4 A4 B4 G4 | C5 B4 A4:2', 4], right: 'G4.1 A4.2 B4.3 G4.1 C5.4 B4.3 A4.2:2', keys: ['C4', 'C5'] },
    { line: 'Look it over before you play', why: 'What do I look for?|The clef, any sharps or flats at the start, how many beats are in a bar, and the notes where your hands begin.', staff: ['treble', 'D5 C5 B4 A4 | G4:2 F4:2', 4, 'F#5'], pick: { ask: 'Which note here is a black key?', options: ['G', 'F', 'B'], answer: 'F', hint: 'The sharp at the start sits on the F line.' } },
    { line: 'Set a slow beat and keep it', why: 'What if I play a wrong note?|Let it go and join in again on the next beat. The aim is to keep the music moving, not to get every note.', beat: { bar: 4, on: [1, 2, 3, 4], bpm: 60 } },
    { line: 'Warm up your eyes', why: 'Why name them first?|If you know where each note is at once, you can look at the shape of the line instead.', quiz: { clef: 'bass', notes: ['C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'B3'], rounds: 7 } },
  ], teacher: 'joining in again after a wrong note, and seven quick bass notes as a warm-up for sight-reading' },
];
const SONGS = [{ id: 'course-sight-today', title: 'Today’s line', about: 'Eight new bars to read.', type: 'Warm-up', warmup: true, course: true, bpm: 66, noBacking: true, ...SightLine.make(today, 2) }];
// Yesterday's line is another line: nothing saved about it counts today. Called when the app starts, and with opened when a song is opened, which notes the date.
globalThis.SightToday = (saved, opened) => {
  const id = SONGS[0].id, old = saved.songs[id]; if (old?.[today]) return;
  if (old || saved.at[id]) { delete saved.songs[id]; delete saved.at[id]; delete saved.stars[id]; delete saved.speeds[id]; if (saved.last === id) saved.last = Object.keys(saved.at).pop() || ''; }
  if (opened === id) saved.songs[id] = { [today]: 1 };
};
(globalThis.MoreCourse ||= []).push({ LESSONS, SONGS });
}
