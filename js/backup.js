// All progress and added songs in one file, and back again. Nothing in this file changes the app's data by itself:
// read() gives what is in a file, merge() joins two people's progress without losing any.
{
const SORT = 'piano-hands-backup', FORM = 1;
const plain = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const to64 = async blob => { const b = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32766) s += btoa(String.fromCharCode(...b.subarray(i, i + 32766))); return s; }; // 32766 divides by 3, so the pieces join up
const from64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
// Pictures and PDFs inside a song become text, and blobs again on the way back.
async function pack(v) {
  if (v instanceof Blob) return { $blob: v.type || '', data: await to64(v) };
  if (ArrayBuffer.isView(v)) return pack([...v]);
  if (Array.isArray(v)) return Promise.all(v.map(pack));
  if (v && typeof v === 'object') return Object.fromEntries(await Promise.all(Object.entries(v).map(async ([k, x]) => [k, await pack(x)])));
  return v;
}
function unpack(v) {
  if (Array.isArray(v)) return v.map(unpack);
  if (v && typeof v === 'object') { if (typeof v.$blob === 'string' && typeof v.data === 'string') return new Blob([from64(v.data)], { type: v.$blob }); return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, unpack(x)])); }
  return v;
}
// people: [{ id, name, colour, saved }], songs: records from Library.
async function make(people, songs, made = new Date()) {
  const parts = [`{"sort":"${SORT}","form":${FORM},"made":${JSON.stringify(made.toISOString())},"people":${JSON.stringify(people)},"songs":[`];
  for (const [i, rec] of songs.entries()) parts.push(i ? ',\n' : '\n', JSON.stringify(await pack(rec)));
  return new Blob([...parts, ']}'], { type: 'application/json' });
}
const nameOf = (d = new Date()) => `piano-hands-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
// Returns { made, people, songs, bad } or { error }. A song that can't be drawn is left out and counted in bad. check(rec) throws for such a song.
function read(text, check = () => {}) {
  let f; try { f = JSON.parse(text); } catch { return { error: 'This file is damaged or is not from Piano hands.' }; }
  if (f?.sort !== SORT || !Array.isArray(f.people)) return { error: 'This file is not from Piano hands.' };
  if (!(f.form <= FORM)) return { error: 'This file comes from a newer version of the app. Open the newest version and try again.' };
  const people = f.people.filter(p => p && typeof p.id === 'string' && p.saved && typeof p.saved === 'object').slice(0, 6).map(p => ({ id: p.id, name: String(p.name || '').slice(0, 20), colour: p.colour, saved: Lesson.loadProgress(JSON.stringify(p.saved)) }));
  const songs = []; let bad = 0;
  for (const s of Array.isArray(f.songs) ? f.songs : []) try { const rec = unpack(s); if (typeof rec.id !== 'string' || !/^[\w-]{1,80}$/.test(rec.id) || rec.id in Object.prototype || !Array.isArray(rec.raw?.notes)) throw 0; check(rec); songs.push(rec); } catch { bad++; }
  if (!people.length && !songs.length) return { error: 'There is nothing in this file.' };
  return { made: typeof f.made === 'string' ? f.made : '', people, songs, bad };
}
const most = (a, b) => { const r = { ...b }; for (const [k, v] of Object.entries(a)) r[k] = Math.max(v, r[k] ?? v); return r; };
const begun = s => s.welcome || !!Object.keys(s.songs).length || !!Object.keys(s.days).length || !!Object.keys(s.course).length || !!Object.keys(s.stars).length;
// now: progress on this device. old: from the file. What was done counts from either one; choices stay as they are here.
function merge(now, old) {
  if (!begun(now)) return { ...structuredClone(old), lang: now.lang || old.lang };
  const r = structuredClone(now);
  for (const [id, v] of Object.entries(old.songs)) r.songs[id] = { ...v, ...r.songs[id] };
  r.stars = most(now.stars, old.stars); r.days = most(now.days, old.days); r.likes = { ...old.likes, ...now.likes };
  for (const [id, v] of Object.entries(old.course)) if (v === 'done' || !r.course[id]) r.course[id] = v;
  for (const k of ['at', 'titles', 'goals', 'speeds', 'about', 'slips', 'ready', 'fit', 'known']) if (old[k]) r[k] = { ...old[k], ...now[k] };
  for (const [id, v] of Object.entries(plain(old.recall))) { if (!Number.isInteger(v?.n) || !/^\d{4}-\d\d-\d\d$/.test(v.on)) continue; const h = plain(r.recall)[id]; if (!h || v.n > h.n || v.n === h.n && v.on > h.on) (r.recall ||= {})[id] = v; }
  const scores = e => Object.fromEntries(Object.entries(plain(e)).filter(([, v]) => Number.isFinite(v))); r.ear = { ...plain(old.ear), ...plain(now.ear), ...most(scores(now.ear), scores(old.ear)) };
  r.last ||= old.last; r.welcome ||= old.welcome; return r;
}
// What to suggest for a person in the file: join them with the same person here, with an untouched app, or add them. taken: who is already joined with someone else from the file.
const suggest = (p, here, taken = []) => { const same = here.find(x => x.id === p.id && x.name === p.name), to = same || (here.length === 1 && !begun(here[0].saved) ? here[0] : null); return to && !taken.includes(to.id) ? to.id : 'new'; };
globalThis.Backup = { make, read, merge, suggest, nameOf, begun };
}
