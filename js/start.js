// The four main places: Home, Songs, Learn and Settings. Easy to replace: app.js only calls StartMenu.draw(place, box, info, go).
// info: { songs, last, resume, handName, saved, started(song), doneIn(song), partDone(song, n) }. go: see drawPlace in app.js.
{
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const TITLES = { home: 'Home', songs: 'Songs', learn: 'Learn', settings: 'Settings' };
const ORDER = ['home', 'songs', 'learn', 'settings'];
const pick = (name, now, opts, fn) => el('div', { className: 'pick', role: 'group', ariaLabel: name }, ...opts.map(([v, text]) => { const b = el('button', { id: `pick-${v}`, textContent: text, onclick: () => fn(v) }); b.setAttribute('aria-pressed', v === now); return b; }));
const toggle = (id, text, on, fn) => { const b = el('button', { id, className: 'switch', onclick: () => fn(!on) }, el('span', { textContent: text })); b.setAttribute('aria-pressed', on); return b; };

const into = (draw, ...args) => { const box = el('div'); draw(box, ...args); return box; };
const GO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
const bunch = (title, ...kids) => el('section', { className: 'bunch' }, el('h2', { textContent: title }), el('div', { className: 'card' }, ...kids));
const line = (id, text, value, onclick) => { const b = el('button', { id, className: 'line', onclick }, el('span', { textContent: text }), value && el('small', { textContent: value }), el('i')); b.lastChild.innerHTML = GO; return b; };
// The big card on Home: carry on with the open song, or the next step of the path (js/path.js).
function main(info, go, way) {
  const s = info.last, x = way.now, begun = way.done || Object.keys(info.saved.course).length;
  if (s) return { title: s.title, sub: info.resume, press: 'Continue', open: () => go.open(s.id), id: s.id };
  if (!x) return { title: 'Choose a song', sub: 'You finished your path', press: 'Songs', open: () => go.to('songs') };
  const { title, open, long } = step(info, go, x); return { title, sub: `${begun ? 'Next' : 'Your first'} ${x.kind}, ${long}`, press: 'Start', open, id: x.id, kind: x.kind };
}
// A step of the path as something to press.
function step(info, go, x) {
  if (x.kind === 'lesson') { const l = Course.byId(x.id); return { title: l.title, open: () => go.lesson(l.id), long: `about ${l.minutes} minutes` }; }
  const s = info.songs.find(s => s.id === x.id); return { title: s.title, open: () => go.open(s.id), long: SongList.facts(s, info).level.toLowerCase() };
}
const PLACES = {
  home(info, go) {
    const way = Path.look(info.songs, info.saved), m = main(info, go, way), todo = way.next.filter(x => !x.state && x.id !== m.id), after = todo.find(x => x.kind !== m.kind) || todo[0], list = Path.picks(info.songs, info.saved, 5), week = into(Rewards.draw, info, go), redo = () => go.redraw(); week.className = 'card weekly'; // after: the next step of the other kind, or simply the next one when a song is open
    const lead = el('button', { id: 'continue', onclick: m.open }, el('span', { className: 'words' }, el('strong', { textContent: m.title }), el('span', { textContent: m.sub })), el('span', { className: 'pill', textContent: m.press }));
    const to = after && step(info, go, after), next = to && el('button', { id: 'nextup', className: 'card', onclick: to.open }, el('small', { textContent: `${m.kind ? 'Coming up' : 'Next'} on your path` }), el('strong', { textContent: to.title }), el('span', { textContent: after.why }));
    const old = info.songs.find(s => s.id === info.due && s.id !== m.id), rest = [old, ...list.filter(s => ![m.id, after?.id, old?.id].includes(s.id))].filter(Boolean).slice(0, 3); // old: a learned song that is about to be forgotten
    const p = info.plan, date = p && ReadyView.card({ title: p.song.title, days: p.days, steps: p.steps, ticks: p.ticks, state: p.state, done: p.done, of: p.of }, { open: i => go.open(p.id, p.todo[i]), change: () => go.date(p.id), done: () => go.undate(p.id) }); // a date comes before the next step of the path
    return [info.people.length > 1 && PeopleView.chip(info.people, People.id, go.people.use), el('div', { className: 'dash' }, el('div', { className: 'card go' }, el('div', { className: 'slot', onclick: m.open }), lead), week, date || next), rest.length && el('section', { className: 'picked' }, el('h2', {}, 'Picked for you', el('button', { id: 'gosongs', className: 'quiet', textContent: 'All songs', onclick: () => go.to('songs') })), el('div', { className: 'cards' }, ...rest.map(s => SongList.card(s, info, go, redo))))].filter(Boolean);
  },
  songs: (info, go) => [into(SongList.draw, info, go)],
  learn: (info, go) => [into(Course.draw, info, go)],
  settings(info, go) {
    const s = info.saved, vol = (k, text) => { const out = el('output', { ariaLive: 'off', textContent: `${Math.round(s.vol[k] * 100)}%` }), r = el('input', { id: `vol-${k}`, type: 'range', min: 0, max: 100, value: Math.round(s.vol[k] * 100) }); r.oninput = () => { out.textContent = `${r.value}%`; go.volume(k, r.value); }; return el('label', { className: 'vol' }, text, out, r); }, part = (...kids) => el('div', { className: 'group' }, ...kids), sub = (text, note) => el('h3', {}, text, note && el('small', { textContent: note }));
    return [bunch('Who is learning', into(PeopleView.settings, { people: info.people, now: People.id }, go.people)), bunch('Language', part(sub('Every button, message and lesson'), Languages.menu(Tongue.now, go.language))),
      bunch('Practice', into(Rewards.settings, info, go), into(Reminder.draw, info, go), part(toggle('resthands', 'Remind me to rest my hands', s.rest, go.rest))),
      bunch('Hands', line('gohands', 'Hand size and colour', info.handName, go.hands)),
      bunch('Notes', part(sub('Note names', 'On the keys, in the sheet music and in every lesson'), pick('Note names', s.names, [['abc', 'C D E'], ['do', 'Do Re Mi']], go.names))),
      bunch('Look', part(sub('Light or dark', 'Sheet music always stays dark on light paper'), pick('Light or dark', s.look, [['device', 'Same as my device'], ['light', 'Light'], ['dark', 'Dark']], go.look)), part(sub('Colour-blind mode', 'Blue for the right hand and orange for the left'), toggle('safe', 'Use blue and orange', s.safe, go.safe))),
      bunch('Sound', part(toggle('soundall', 'All sound', !s.mute, go.mute), vol('piano', 'Piano'), vol('click', 'Metronome'), vol('music', 'Backing music'))),
      bunch('Keep your progress', into(BackupView.settings, go.backup), into(Offline.settings)),
      bunch('Help', line('howto', 'How it works', '', go.help), el('details', { className: 'about' }, el('summary', { textContent: 'About this app and credits' }), document.getElementById('credit').content.cloneNode(true)))];
  },
};
const draw = (place, box, info, go) => { const id = box.contains(document.activeElement) && document.activeElement.id; box.replaceChildren(...PLACES[place](info, go)); if (id) (document.getElementById(id) || id === 'learnskip' && document.getElementById('learnnext') || /^like-/.test(id) && document.getElementById('find'))?.focus?.({ preventScroll: true }); }; // the heart is gone when it was taken off among the favourites
globalThis.StartMenu = { draw, TITLES, ORDER };
}
