// The four main places: Home, Songs, Learn and Settings. Easy to replace: app.js only calls StartMenu.draw(place, box, info, go).
// info: { songs, last, resume, handName, saved, started(song), doneIn(song), partDone(song, n) }. go: see drawPlace in app.js.
{
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const TITLES = { home: 'Home', songs: 'Songs', learn: 'Learn', settings: 'Settings' };
const ORDER = ['home', 'songs', 'learn', 'settings'];
const pick = (name, now, opts, fn) => el('div', { className: 'pick', role: 'group', ariaLabel: name }, ...opts.map(([v, text]) => { const b = el('button', { id: `pick-${v}`, textContent: text, onclick: () => fn(v) }); b.setAttribute('aria-pressed', v === now); return b; }));
const toggle = (id, text, on, fn) => { const b = el('button', { id, className: 'switch', onclick: () => fn(!on) }, el('span', { textContent: text })); b.setAttribute('aria-pressed', on); return b; };

const into = (draw, info, go) => { const box = el('div'); draw(box, info, go); return box; };
const GO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
const bunch = (title, ...kids) => el('section', { className: 'bunch' }, el('h2', { textContent: title }), el('div', { className: 'card' }, ...kids));
const line = (id, text, value, onclick) => { const b = el('button', { id, className: 'line', onclick }, el('span', { textContent: text }), value && el('small', { textContent: value }), el('i')); b.lastChild.innerHTML = GO; return b; };
// The big card on Home: carry on, or the first thing of the plan.
function main(info, go) {
  const s = info.last, saved = info.saved, l = Welcome.lesson(saved), song = Welcome.songFirst(saved.about) && Welcome.picks(info.songs, saved, 1)[0], begun = Object.keys(saved.course).length;
  if (s) return { title: s.title, sub: info.resume, press: 'Continue', open: () => go.open(s.id) };
  if (song && !begun) return { title: song.title, sub: 'Your first song', press: 'Start', open: () => go.open(song.id), song };
  if (l) return { title: l.title, sub: `${begun ? 'Next' : 'Your first'} lesson, about ${l.minutes} minutes`, press: begun ? 'Continue' : 'Start', open: () => go.lesson(l.id), lesson: l };
  return { title: 'Choose a song', sub: 'You finished every lesson', press: 'Songs', open: () => go.to('songs') };
}
const PLACES = {
  home(info, go) {
    const m = main(info, go), l = Welcome.lesson(info.saved), list = Welcome.picks(info.songs, info.saved, 4).filter(s => s !== m.song), week = into(Rewards.draw, info, go), redo = () => go.redraw(); week.className = 'card weekly';
    const lead = el('button', { id: 'continue', onclick: m.open }, el('span', { className: 'words' }, el('strong', { textContent: m.title }), el('span', { textContent: m.sub })), el('span', { className: 'pill', textContent: m.press }));
    const also = (m.lesson || !l) && !m.song && list[0], up = (small, title, about, open) => el('button', { id: 'nextup', className: 'card', onclick: open }, el('small', { textContent: small }), el('strong', { textContent: title }), el('span', { textContent: about }));
    const next = also ? up('A song that fits', also.title, SongList.facts(also, info).level, () => go.open(also.id)) : l && !m.lesson && up('Next lesson', l.title, `${l.about}. ${l.minutes}\u00a0min`, () => go.lesson(l.id)), rest = list.filter(s => s !== also).slice(0, 3);
    return [el('div', { className: 'dash' }, el('div', { className: 'card go' }, el('div', { className: 'slot', onclick: m.open }), lead), week, next), rest.length && el('section', { className: 'picked' }, el('h2', {}, 'Picked for you', el('button', { id: 'gosongs', className: 'quiet', textContent: 'All songs', onclick: () => go.to('songs') })), el('div', { className: 'cards' }, ...rest.map(s => SongList.card(s, info, go, redo))))].filter(Boolean);
  },
  songs: (info, go) => [into(SongList.draw, info, go)],
  learn: (info, go) => [into(Course.draw, info, go)],
  settings(info, go) {
    const s = info.saved, vol = (k, text) => { const out = el('output', { ariaLive: 'off', textContent: `${Math.round(s.vol[k] * 100)}%` }), r = el('input', { id: `vol-${k}`, type: 'range', min: 0, max: 100, value: Math.round(s.vol[k] * 100) }); r.oninput = () => { out.textContent = `${r.value}%`; go.volume(k, r.value); }; return el('label', { className: 'vol' }, text, out, r); }, part = (...kids) => el('div', { className: 'group' }, ...kids), sub = (text, note) => el('h3', {}, text, note && el('small', { textContent: note }));
    return [bunch('Practice', into(Rewards.settings, info, go), into(Reminder.draw, info, go)),
      bunch('Hands', line('gohands', 'Hand size and colour', info.handName, go.hands)),
      bunch('Look', part(sub('Light or dark', 'Sheet music always stays dark on light paper'), pick('Light or dark', s.look, [['device', 'Same as my device'], ['light', 'Light'], ['dark', 'Dark']], go.look)), part(sub('Colour-blind mode', 'Blue for the right hand and orange for the left'), toggle('safe', 'Use blue and orange', s.safe, go.safe))),
      bunch('Sound', part(toggle('soundall', 'All sound', !s.mute, go.mute), vol('piano', 'Piano'), vol('click', 'Metronome'), vol('music', 'Backing music'))),
      bunch('Help', line('howto', 'How it works', '', go.help), el('details', { className: 'about' }, el('summary', { textContent: 'About this app and credits' }), document.getElementById('credit').content.cloneNode(true)))];
  },
};
const draw = (place, box, info, go) => { const id = box.contains(document.activeElement) && document.activeElement.id; box.replaceChildren(...PLACES[place](info, go)); if (id) (document.getElementById(id) || /^like-/.test(id) && document.getElementById('find'))?.focus?.({ preventScroll: true }); }; // the heart is gone when it was taken off among the favourites
globalThis.StartMenu = { draw, TITLES, ORDER };
}
