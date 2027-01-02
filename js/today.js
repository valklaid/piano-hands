// What Home says about today: the song with a date (js/ready.js) and an old song to play again (js/recall.js). No drawing in here.
{
const pad = n => String(n).padStart(2, '0'), dayOf = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const HAND = { right: 'right hand', left: 'left hand', both: 'both hands' };
const codeOf = st => `${st.part}:${st.stage}:${st.mode}`;
function text(song, st) { const n = song.parts.length, hand = HAND[st.stage]; return n < 2 && st.mode === 'step' ? `Learn part 1: ${hand}` : n < 2 || st.part >= n ? `Play the whole song: ${hand}` : st.mode === 'step' ? `Learn part ${st.part + 1}: ${hand}` : `Loop part ${st.part + 1}: ${hand}`; }
// The list is made once a day, so what is ticked stays ticked and a finished day stays finished.
function plan(saved, songs, day) {
  let found = Ready.soonest(saved, songs, day);
  if (!found) for (const id of Object.keys(saved.ready || {})) { const s = songs.find(s => s.id === id), p = s && Ready.today(saved, s, day); if (p?.state === 'over' && (!found || p.days > found.days)) found = { id, ...p }; }
  if (!found) return null; const song = songs.find(s => s.id === found.id), e = saved.ready[found.id];
  if (found.state !== 'over' && (e.day !== day || !Array.isArray(e.todo) || found.state === 'today' && e.todo.length !== 1)) { e.day = day; e.todo = found.steps; e.did = {}; }
  const todo = (found.state === 'over' ? [] : e.todo).filter(st => st && HAND[st.stage] && Number.isInteger(st.part) && st.part >= 0 && st.part <= song.parts.length && ['step', 'loop'].includes(st.mode));
  return { ...found, song, date: e.date, todo, steps: todo.map(st => text(song, st)), ticks: todo.map(st => !!e.did?.[codeOf(st)]) };
}
// Something was practised to its end: tick it if it is on today's list.
function did(saved, song, at, day) { const e = saved.ready?.[song.id]; if (!e || e.day !== day || !Array.isArray(e.todo)) return; const same = st => codeOf(st) === codeOf(at) || song.parts.length === 1 && at.part === 1 && codeOf({ ...at, part: 0 }) === codeOf(st); const st = e.todo.find(same); if (st) (e.did ||= {})[codeOf(st)] = 1; }
globalThis.Today = { dayOf, plan, did, text };
}
