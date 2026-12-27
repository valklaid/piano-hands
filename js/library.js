// The learner's own songs, kept on this device (IndexedDB): { id, raw, made, hand, pages: [Blob], added, partial }.
// raw is what was read or fixed; made is raw with fingers for one hand type.
{
let db = null;
const open = () => db ||= new Promise((ok, no) => { const r = indexedDB.open('piano-hands', 1); r.onupgradeneeded = () => r.result.createObjectStore('songs', { keyPath: 'id' }); r.onsuccess = () => { r.result.onclose = () => { db = null; }; ok(r.result); }; r.onerror = () => { db = null; no(r.error); }; }); // after a failure the next try opens it again
const run = async (mode, fn) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('songs', mode), q = fn(t.objectStore('songs')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); };
globalThis.Library = {
  all: () => run('readonly', s => s.getAll()), put: rec => run('readwrite', s => s.put(rec)), remove: id => run('readwrite', s => s.delete(id)),
  // Fingers are worked out again from what was read, so a fix or another hand type can change them.
  make(rec, type) { const copy = structuredClone(rec.raw); copy.notes.forEach((n, id) => { n.id = id; if (!n.marked) delete n.finger; }); rec.made = Fingering.finish(copy, type); rec.hand = type; return rec; },
};
}
