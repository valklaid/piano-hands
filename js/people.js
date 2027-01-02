// Who is learning on this device. Everyone has their own progress and settings; added songs are shared.
// The first person keeps the place the app has always used, so an older version still finds its progress.
{
const LIST = 'piano-hands-people', BASE = 'piano-hands', MAX = 6, COLOURS = 6, ID = /^(main|[a-z0-9]{8,20})$/;
const keyOf = id => id === 'main' ? BASE : `${BASE}:${id}`;
const cut = Intl.Segmenter && new Intl.Segmenter(undefined, { granularity: 'grapheme' }); // 20 letters as people count them, in any alphabet
const neat = v => { const t = String(v ?? '').slice(0, 400).replace(/\s+/g, ' ').trim(); return (cut ? Array.from(cut.segment(t), x => x.segment) : [...t]).slice(0, 20).join('').trim(); };
const box = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } }, drop(k) { try { localStorage.removeItem(k); } catch {} } };
// Rubbish in the list must never hide the first person's progress.
function read(text = box.get(LIST)) {
  let p; try { p = JSON.parse(text); } catch { p = null; }
  const seen = new Set(), list = (Array.isArray(p?.list) ? p.list : []).filter(x => x && typeof x.id === 'string' && ID.test(x.id) && !seen.has(x.id) && seen.add(x.id))
    .slice(0, MAX).map((x, i) => ({ id: x.id, name: neat(x.name) || `Player ${i + 1}`, colour: Number.isInteger(x.colour) && x.colour >= 0 && x.colour < COLOURS ? x.colour : i % COLOURS }));
  if (!list.length) list.push({ id: 'main', name: 'Player 1', colour: 0 });
  return { now: list.some(x => x.id === p?.now) ? p.now : list[0].id, list };
}
const write = p => box.set(LIST, JSON.stringify(p));
const fresh = list => { let id; do { id = Array.from({ length: 12 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join(''); } while (list.some(x => x.id === id)); return id; };
let mine = read().now; // this window stays with this person until the page is opened again, whatever another window does
globalThis.People = {
  MAX, LIST, read, keyOf, get id() { return mine; }, get key() { return keyOf(mine); }, get list() { return read().list; },
  // start: what the new person begins with. Returns the new person, or null when there is no room.
  add(name, start = {}, id) { const p = read(); if (p.list.length >= MAX) return null; id = typeof id === 'string' && ID.test(id) && !p.list.some(x => x.id === id) ? id : fresh(p.list); const used = new Set(p.list.map(x => x.colour)), colour = [...Array(COLOURS).keys()].find(c => !used.has(c)) ?? 0;
    const who = { id, name: neat(name) || `Player ${p.list.length + 1}`, colour }; if (!box.set(keyOf(id), JSON.stringify(start))) return null; p.list.push(who); if (!write(p)) { box.drop(keyOf(id)); return null; } return who; },
  rename(id, name) { const p = read(), x = p.list.find(x => x.id === id); if (!x || !neat(name)) return false; x.name = neat(name); return write(p); },
  use(id) { const p = read(); if (!p.list.some(x => x.id === id)) return false; p.now = id; return write(p); },
  // The last person can't be removed. Returns who is next.
  remove(id) { const p = read(), i = p.list.findIndex(x => x.id === id); if (i < 0 || p.list.length < 2) return ''; p.list.splice(i, 1); if (p.now === id) p.now = p.list[0].id; if (!write(p)) return ''; box.drop(keyOf(id)); return p.now; },
  progress: id => box.get(keyOf(id)), keep: (id, saved) => box.set(keyOf(id), JSON.stringify(saved)),
};
}
