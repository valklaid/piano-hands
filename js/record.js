// Record yourself: the microphone's sound, kept only on this device. Takes are in a store of their own (IndexedDB), so an older version of the app still opens its songs.
{
const KEEP = 3, MOST = 600, TYPES = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']; // mp4 first: it plays everywhere, also on an iPhone
const WORDS = { asking: 'Your browser may ask to use the microphone. Choose Allow.', blocked: 'The microphone isn’t allowed here. Allow it for this page in your browser, then try again.', none: 'No microphone found. Connect one, then try again.', unsupported: 'This browser can’t record here. Try an up-to-date Chrome, Edge, Safari or Firefox.', failed: 'The recording didn’t work. Close other apps that use the microphone, then try again.', full: 'This device has no room for the recording.', empty: 'Nothing was recorded. Try again.' };
const HEAR = { echoCancellation: false, noiseSuppression: false, autoGainControl: false }; // cleaning made for speech damages piano sound
let db = null;
const open = () => db ||= new Promise((ok, no) => { const r = indexedDB.open('piano-hands-takes', 1); r.onupgradeneeded = () => r.result.createObjectStore('takes', { keyPath: 'id' }); r.onsuccess = () => { r.result.onclose = () => { db = null; }; ok(r.result); }; r.onerror = () => { db = null; no(r.error); }; });
const run = async (mode, fn) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction('takes', mode), q = fn(t.objectStore('takes')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); };
const all = () => run('readonly', s => s.getAll());
const list = async (song, who) => (await all()).filter(t => t.song === song && t.who === who).sort((a, b) => b.at - a.at);
const remove = id => run('readwrite', s => s.delete(id));
async function wipe(fits) { for (const t of await all()) if (fits(t)) await remove(t.id); } // a person or a song is gone
let live = null; // { song, who, began, rec, stream }
// done(take or null, words): called once, however the recording ends. Call it from a click.
async function start({ song, who, done }) {
  if (live) return; const md = globalThis.navigator?.mediaDevices; if (!md?.getUserMedia || !globalThis.MediaRecorder) return done(null, WORDS.unsupported);
  const me = live = { song, who, began: 0 }; let stream;
  try { stream = await md.getUserMedia({ audio: HEAR }); } catch (e) { if (live === me) live = null; return done(null, /NotAllowed|Security/.test(e?.name) ? WORDS.blocked : /NotFound|Overconstrained/.test(e?.name) ? WORDS.none : WORDS.failed); }
  const quiet = () => { for (const t of stream.getTracks()) t.stop(); }; if (live !== me) { quiet(); return done(null, ''); } // stopped while the browser was still asking
  const parts = [], type = TYPES.find(t => MediaRecorder.isTypeSupported(t)); let ended = false, rec;
  const end = async words => { if (ended) return; ended = true; clearTimeout(me.timer); const secs = (performance.now() - me.began) / 1000; if (live === me) live = null; quiet(); if (words) return done(null, words);
    const blob = new Blob(parts, { type: rec.mimeType || type || '' }); if (!blob.size || secs < 0.5) return done(null, WORDS.empty); const take = { id: `take-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, song, who, at: Date.now(), secs, blob };
    try { await run('readwrite', s => s.put(take)); done(take, ''); } catch (e) { console.error(e); done(null, WORDS.full); } };
  try { rec = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 128000 }); rec.start(1000); } catch (e) { console.error(e); return end(WORDS.failed); }
  rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); }; rec.onerror = () => end(WORDS.failed); rec.onstop = () => end(''); me.stop = () => { if (rec.state !== 'inactive') rec.stop(); };
  for (const t of stream.getTracks()) t.onended = me.stop; // unplugged, or taken by another app: keep what there is
  me.began = performance.now(); me.timer = setTimeout(me.stop, MOST * 1000); me.onbegin?.(); return me;
}
function stop() { if (!live) return; if (live.stop) live.stop(); else live = null; }
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
globalThis.Takes = { KEEP, WORDS, start, stop, list, remove, wipe, clock, get on() { return !!live?.began; }, get busy() { return !!live; }, get secs() { return live?.began ? (performance.now() - live.began) / 1000 : 0; } };
}

// The part of the Listen panel with the Record button and what was recorded.
// go: { song(), who, before(): called just before recording, changed(): the recording began or ended }
{
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
let sounding = null, url = '', drawn = 0, about = ''; // the take that plays
const hush = () => { if (!sounding) return; sounding.pause(); sounding = null; URL.revokeObjectURL(url); for (const b of document.querySelectorAll('#takes .play')) { b.textContent = 'Play'; b.ariaLabel = b.name; } };
globalThis.TakesView = function (box, go) {
  const say = el('p', { id: 'recsay', role: 'status' }), rec = el('button', { id: 'rec' }), rows = el('div', { id: 'takes' });
  box.append(el('h3', { textContent: 'Record yourself' }), el('p', { textContent: `Play, then hear how it sounds. Up to ${Takes.KEEP} recordings a song, kept only on this device.` }), rec, say, rows);
  const draw = async () => {
    const mine = ++drawn, s = go.song(); if (about !== (s?.id || '')) { about = s?.id || ''; say.textContent = ''; rows.replaceChildren(); rec.disabled = !Takes.on; } rec.textContent = Takes.on ? 'Stop recording' : 'Record'; rec.classList.toggle('on', Takes.on); let l = []; try { l = s ? await Takes.list(s.id, go.who) : []; } catch (e) { console.error(e); } if (mine !== drawn) return;
    rec.disabled = Takes.busy && !Takes.on || !Takes.on && l.length >= Takes.KEEP; if (rec.disabled && !Takes.busy) say.textContent = `You have ${Takes.KEEP} recordings of this song. Delete one to record again.`;
    rows.replaceChildren(...l.map((t, i) => { const name = `Recording ${l.length - i}`, play = el('button', { className: 'play', textContent: 'Play', ariaLabel: `Play recording ${l.length - i}` }), _ = play.name = play.ariaLabel, bin = el('button', { textContent: 'Delete', ariaLabel: `Delete recording ${l.length - i}` });
      const at = new Date(t.at).toLocaleString(document.documentElement.lang || undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
      play.onclick = () => { const own = sounding?.take === t.id; hush(); rows.querySelectorAll('.play').forEach(b => { b.textContent = 'Play'; b.ariaLabel = b.name; }); if (own) return; go.before(); url = URL.createObjectURL(t.blob); const a = sounding = new Audio(url); a.take = t.id; play.textContent = 'Stop'; play.ariaLabel = null; const end = () => { if (sounding === a) { hush(); play.textContent = 'Play'; play.ariaLabel = play.name; } }; a.onended = end; a.play().catch(e => { console.error(e); end(); say.textContent = 'This recording can’t be played here.'; }); };
      bin.onclick = async () => { if (!bin.classList.contains('sure')) { bin.classList.add('sure'); bin.textContent = 'Really delete?'; bin.ariaLabel = null; return; } if (sounding?.take === t.id) hush(); await Takes.remove(t.id); say.textContent = ''; await draw(); rec.focus(); };
      return el('div', { className: 'take' }, el('div', {}, el('strong', { textContent: name }), el('small', { textContent: `${Takes.clock(t.secs)} · ${at}` })), play, bin); }));
  };
  rec.onclick = () => { const id = go.song()?.id; if (Takes.on) return Takes.stop(); if (!id) return; hush(); go.before(); say.textContent = Takes.WORDS.asking; rec.disabled = true;
    Takes.start({ song: id, who: go.who, done: (take, words) => { if (about === id) say.textContent = take ? 'Saved. Press Play to hear it.' : words; go.changed(); draw(); } }).then(live => { if (!live) return; say.textContent = ''; rec.disabled = false; go.changed(); draw(); }); };
  return { draw, hush };
};
}
