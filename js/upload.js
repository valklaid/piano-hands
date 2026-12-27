// Adding sheet music: choosing files, reading them, and checking the notes the reader was unsure of.
{
const $ = id => document.getElementById(id), el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const recs = new Map(), plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
let job = null, filing = false, unsaved = false; // job: the pictures being read now. filing: a MusicXML file is being read now

/* ---------- songs on this device ---------- */
const songOf = rec => ({ ...rec.made, id: rec.id, mine: true, partial: rec.partial, about: '', unsure: rec.raw.notes.filter(n => n.unsure).length });
async function keep(rec) { recs.set(rec.id, rec); App.put(songOf(rec)); try { await Library.put(rec); } catch (e) { console.error(e); unsaved = true; } }
const refit = id => { const rec = recs.get(id); if (rec && rec.hand !== App.hand()) keep(Library.make(rec, App.hand())); };
async function start() {
  let all = []; try { all = await Library.all(); } catch (e) { console.error(e); }
  for (const rec of all.sort((a, b) => b.added - a.added)) { recs.set(rec.id, rec); try { App.put(songOf(rec)); } catch (e) { console.error(e); } }
}
async function remove(id) { if (job?.rec.id === id) { stop(); $('upbox').close(); } recs.delete(id); App.drop(id); try { await Library.remove(id); } catch (e) { console.error(e); } }

const rename = (id, title) => { const rec = recs.get(id), name = title.replace(/\s+/g, ' ').trim().slice(0, 80); if (!rec || !name) return; rec.raw.title = rec.made.title = name; if (job?.rec === rec) $('upname').value = name; keep(rec); };
// What 100% speed means, for songs that didn't say: pictures, and files without a speed. set: the learner has chosen it.
const speedOf = id => { const rec = recs.get(id); return rec?.raw.tempo && (rec.pages.length || rec.raw.paced || rec.raw.warnings?.some(w => /gives no speed/.test(w))) ? { bpm: rec.raw.tempo[0][1], set: !!rec.raw.paced } : null; };
function setSpeed(id, bpm) { const rec = recs.get(id); if (!rec || !Number.isFinite(bpm)) return; bpm = Math.max(20, Math.min(300, bpm)); rec.raw.tempo = [[1, bpm]]; rec.raw.paced = true; rec.raw.warnings = (rec.raw.warnings || []).filter(w => !/gives no speed/.test(w)); if (job?.rec === rec) { $('upbpm').value = bpm; typed = true; } keep(Library.make(rec, App.hand())); }
let typed = false; // the speed in the upload window was typed by the learner
$('upbpm').oninput = () => { typed = true; };

/* ---------- reading ---------- */
const nameOf = f => f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'My sheet music';
const isXml = f => /\.(musicxml|mxl|xml)$/i.test(f.name) || /musicxml/.test(f.type), isPicture = f => /^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(f.name);
const paint = () => new Promise(r => setTimeout(r, 30));
function take(files) {
  files = [...files]; if (!files.length || job || filing) return; // one at a time
  const xml = files.filter(isXml), pics = files.filter(isPicture).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (xml.length) return readXml(xml[0], files.length - 1);
  if (!pics.length) return fail(files.some(f => /pdf$/i.test(f.name)) ? 'PDF files can\'t be read yet. Take a screenshot of each page and add those pictures, or use a MusicXML file.' : files.some(f => /\.(mscz|mid|midi|sib|musx?)$/i.test(f.name)) ? 'That kind of file can\'t be read here. In your music program, choose Export, then MusicXML, and add that file.' : 'That file isn\'t sheet music this app can read. Use a MusicXML file, or a picture (PNG or JPG).');
  if (pics.length > 1) return order(pics); readPictures(pics);
}
const fresh = title => ({ id: 'my-' + Date.now().toString(36), added: Date.now(), pages: [], raw: { title } });
async function readXml(file, others) {
  filing = true; const t0 = performance.now(); view('busy'); say('Reading the file…', 0.3); await paint();
  try {
    const raw = await MusicXML.read(await file.arrayBuffer()); if (!raw.title || /^untitled/i.test(raw.title)) raw.title = nameOf(file); say('Choosing fingers…', 0.6); await paint();
    const rec = Library.make({ ...fresh(raw.title), raw }, App.hand()); await keep(rec); if (others) rec.made.warnings.push('Only the first MusicXML file was read. Add the others one at a time.');
    done(rec, (performance.now() - t0) / 1000);
  } catch (e) { console.error(e); fail(e.message || 'That file could not be read.'); } finally { filing = false; }
}
async function picture(file) { // as grey pixels, at a size that is quick to work with
  let im; try { im = await createImageBitmap(file); } catch { throw new Error(`${file.name} can't be opened as a picture. Save it as PNG or JPG and try again.`); }
  const k = Math.min(1, 2400 / Math.max(im.width, im.height)), c = el('canvas', { width: Math.round(im.width * k), height: Math.round(im.height * k) }), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0, c.width, c.height); im.close(); return Staves.grey(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
}
function photo({ w, h, d }) { // the straightened page, kept so unsure notes can be shown on it
  const c = el('canvas', { width: w, height: h }), g = c.getContext('2d'), p = g.createImageData(w, h); for (let i = 0; i < w * h; i++) { p.data[i * 4] = p.data[i * 4 + 1] = p.data[i * 4 + 2] = d[i]; p.data[i * 4 + 3] = 255; }
  g.putImageData(p, 0, 0); return new Promise(r => c.toBlob(r, 'image/jpeg', 0.8));
}
const stopped = why => Object.assign(new Error('The note reader stopped: ' + why), { reader: true });
async function readPictures(files) {
  const me = job = { workers: [], stop: false, rec: fresh(files.length === 1 && !/^(image|img|screenshot|photo|scan|pasted|dsc|pxl)(?![a-z])/i.test(files[0].name) ? nameOf(files[0]) : 'My sheet music'), read: 0, total: 0 }, t0 = performance.now(), rec = me.rec;
  $('upname').value = rec.raw.title; $('upbpm').value = 100; typed = false; view('busy'); say('Looking for the lines of music…', 0.02); await paint(); if (me.stop) return;
  try {
    const lines = []; let blank = 0;
    for (const [n, f] of files.entries()) {
      const page = await picture(f); if (me.stop) return;
      const p = Staves.find(page), sys = Staves.systems(p); if (!sys.length) { blank++; continue; } const at = rec.pages.length, shot = await photo(p.img); if (me.stop) return; rec.pages.push(shot);
      for (const s of sys) lines.push({ jobs: ['right', 'left'].filter(h => s[h]).map(h => { const c = Staves.cut(p.img, p.staves, s[h]); return { hand: h, data: c.data, page: (x, y) => [...c.toPage(x, y), at] }; }), alone: !s.left });
      say(`Looking for the lines of music on page ${n + 1}…`, 0.02); await paint(); if (me.stop) return;
    }
    if (!lines.length) throw new Error('No lines of music were found in that picture. Use a sharp picture of the whole page, taken straight from above in good light.');
    me.blank = blank; me.total = lines.length; const todo = lines.flatMap((l, i) => l.jobs.map(j => ({ ...j, line: i }))), all = todo.length; let ready = 0;
    const share = new Map(), loading = (w, part) => { if (me.stop) return; share.set(w, part); if (!ready) say(`Getting the note reader ready (only slow the first time)…`, 0.03 + 0.12 * share.get(me.workers[0])); };
    const work = async first => { // two at once where the device can take it
      const w = new Worker('js/reader-worker.js'); me.workers.push(w); let id = 0;
      const ask = image => new Promise((ok, no) => { const mine = ++id; w.onerror = () => no(stopped('error')); w.onmessage = ({ data: m }) => { if (m.type === 'loading') loading(w, m.part); else if (m.id === mine) m.type === 'failed' ? no(stopped(m.message)) : ok(m.tokens); }; w.postMessage({ id: mine, image }); });
      try { await ask(null); if (me.stop) return; ready ||= performance.now(); first?.(); while (todo.length && !me.stop) { const t = todo.shift(); report(); try { lines[t.line][t.hand] = await ask({ data: t.data }); } catch (e) { todo.unshift(t); throw e; } lines[t.line].page = { ...lines[t.line].page, [t.hand]: t.page }; if (!me.stop) await grow(); } } finally { w.terminate(); }
    };
    const report = () => { const left = all - todo.length - 1, sofar = performance.now() - ready, each = left > 1 ? sofar / left : 0, s = Math.round(each * (all - left) / 1000); say(`Reading line ${Math.min(me.read + 1, me.total)} of ${me.total}${each ? `, about ${s > 75 ? Math.ceil(s / 60) + ' minutes' : Math.max(5, Math.ceil(s / 5) * 5) + ' seconds'} left` : '…'}`, 0.15 + 0.83 * left / all); };
    const grow = async () => {
      let n = 0; while (n < lines.length && lines[n].right && (lines[n].alone || lines[n].left)) n++; if (n <= me.read) return report(); me.read = n;
      const song = PictureSong.song(lines.slice(0, n), { title: $('upname').value.trim() || rec.raw.title, bpm: speed() }); if (!song.notes.length) return report();
      rec.raw = { ...MusicXML.build(song), doubt: song.doubt, paced: typed }; rec.partial = n < lines.length ? [n, lines.length] : null; Library.make(rec, App.hand()); await keep(rec); if (me.stop) return; report();
      $('upfirst').hidden = !(rec.raw.bars >= 4 || !rec.partial);
    };
    const many = (navigator.hardwareConcurrency || 2) >= 6 && !(navigator.deviceMemory < 8) && all > 2; let second = null;
    await work(() => { if (many) second = work().catch(e => { if (!me.stop) console.error(e); }); }).catch(e => { if (!second) throw e; if (!me.stop) console.error(e); }); await second; // if one of the two fails, the other goes on
     if (todo.length && !me.stop) await work(); if (me.stop) return; if (todo.length || me.read < lines.length) throw stopped('stopped early');
    if (!rec.raw.notes?.length) throw new Error('No notes were found in that picture.');
    done(rec, (performance.now() - t0) / 1000);
  } catch (e) {
    if (me.stop) return; me.stop = true; console.error(e); for (const w of me.workers) w.terminate();
    fail(e.reader ? `The note reader stopped. ${rec.raw.notes ? `The first ${plural(me.read, 'line')} ${me.read === 1 ? 'is' : 'are'} saved.` : 'Check your connection, close other tabs, then try again.'}` : e.message);
  }
}
const speed = () => Math.max(20, Math.min(300, parseInt($('upbpm').value, 10) || 100));

/* ---------- the upload window ---------- */
let mode = 'pick', words = '';
function view(v) {
  mode = v; $('upbox').dataset.view = v; $('upfirst').hidden = true; $('upstop').hidden = !job; $('upfields').hidden = !job;
  $('uptitle').textContent = { pick: 'Add your sheet music', order: 'Put the pages in order', busy: 'Reading your music', done: 'Your song is ready', fail: 'That didn\'t work' }[v]; if (!$('upbox').open && v !== 'done') $('upbox').showModal(); App.redraw();
}
function say(text, part) { words = text; $('upsay').textContent = text; $('upbar').value = part; App.redraw(); }
function fail(text) { job = null; view('fail'); $('upsay').textContent = text; $('upbox').querySelector('[data-again]').focus(); }
function done(rec, secs) {
  if (job) { rec.raw.title = $('upname').value.trim() || rec.raw.title; rec.raw.tempo[0][1] = speed(); rec.raw.paced = typed; rec.partial = null; Library.make(rec, App.hand()); keep(rec); }
  const blank = job?.blank, was = job; job = null; view('done'); if (was && !$('upbox').open) return; if (!$('upbox').open) $('upbox').showModal();
  const s = songOf(rec), took = secs < 1 ? 'under a second' : secs < 90 ? plural(Math.round(secs), 'second') : `${Math.floor(secs / 60)} min ${Math.round(secs % 60)} s`;
  $('upsay').textContent = `${s.title}: ${plural(s.bars, 'bar')} and ${plural(s.notes.length, 'note')}, read in ${took}.`;
  $('upnotes').replaceChildren(...[s.unsure && `${plural(s.unsure, 'note')} may be wrong. ${s.unsure === 1 ? 'It has' : 'They have'} a ? on ${s.unsure === 1 ? 'it' : 'them'} until you check ${s.unsure === 1 ? 'it' : 'them'}.`, rec.pages.length && !s.unsure && 'The reader was sure of every note, but it can still be wrong. Fix a note if it sounds off.', blank && `${plural(blank, 'page')} had no lines of music and ${blank === 1 ? 'was' : 'were'} skipped.`, 'Fingers were chosen by the app\'s own rules, not by a teacher.', unsaved && 'This browser won\'t store the song, so it will be gone when you close the page.', ...s.warnings].filter(Boolean).map(t => el('li', { textContent: t })));
  $('upcheck').hidden = !s.unsure; $('upcheck').onclick = () => { $('upbox').close(); App.go(rec.id); check(rec.id); }; $('upgo').onclick = () => { $('upbox').close(); App.go(rec.id); }; $('upgo').className = 'lead'; $('upgo').focus();
}
function order(files) {
  view('order'); const draw = () => $('uplist').replaceChildren(...files.map((f, i) => {
    const img = el('img', { alt: '', src: URL.createObjectURL(f), onload: () => URL.revokeObjectURL(img.src) }), move = d => { [files[i], files[i + d]] = [files[i + d], files[i]]; draw(); };
    return el('li', {}, img, el('span', { textContent: `Page ${i + 1}` }), el('button', { textContent: '↑', ariaLabel: `Move page ${i + 1} up`, disabled: !i, onclick: () => move(-1) }), el('button', { textContent: '↓', ariaLabel: `Move page ${i + 1} down`, disabled: i === files.length - 1, onclick: () => move(1) }), el('button', { textContent: '✕', ariaLabel: `Leave out page ${i + 1}`, onclick: () => { files.splice(i, 1); files.length ? draw() : view('pick'); } }));
  })); draw(); $('upread').onclick = () => readPictures(files);
}
const stop = () => { const j = job; if (!j) return; j.stop = true; job = null; for (const w of j.workers) w.terminate(); view('pick'); };

/* ---------- checking notes ---------- */
const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'], name = m => NOTES[m % 12] + (Math.floor(m / 12) - 1);
const LONG = [0.125, 0.25, 0.375, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8], quarters = v => { const w = Math.floor(v), f = v - w, s = { 0: '', 0.125: '⅛', 0.25: '¼', 0.375: '⅜', 0.5: '½', 0.625: '⅝', 0.75: '¾', 0.875: '⅞' }[f] ?? f.toFixed(2).slice(1); return (w || !s ? w : '') + s; };
let fix = null; // { rec, list, i, undo }
const sizeOf = (raw, bar) => raw.meter.filter(([b]) => b <= bar).at(-1)[1];
function check(id, noteId) {
  const rec = recs.get(id); if (!rec) return; if (job?.rec === rec) return show(); const ns = rec.raw.notes, by = (a, b) => ns[a].bar - ns[b].bar || ns[a].t - ns[b].t || ns[a].midi - ns[b].midi;
  const list = ns.map((n, i) => i).filter(i => ns[i].unsure || i === noteId).sort(by); if (!list.length) list.push(0);
  fix = { rec, list, i: Math.max(0, list.indexOf(noteId)), changed: false }; $('fixbox').showModal(); drawFix(true);
}
const now = () => fix.rec.raw.notes[fix.list[fix.i]];
function drawFix(play) {
  const n = now(), { rec, list, i } = fix, left = rec.raw.notes.filter(m => m.unsure).length, size = sizeOf(rec.raw, n.bar);
  $('fixtitle').textContent = left ? `${plural(left, 'note')} to check` : 'All checked'; $('fixwhere').textContent = `Bar ${n.bar}, ${n.hand} hand${n.unsure ? '' : ', checked'}`;
  $('fixkey').textContent = name(n.midi); $('fixbeat').textContent = quarters(n.t + 1); $('fixlong').textContent = `${quarters(n.d)} ${n.d > 1 ? 'beats' : 'beat'}`; $('fixcount').textContent = `${i + 1} of ${list.length}`;
  $('fixprev').disabled = !i; $('fixnext').disabled = i === list.length - 1; $('fixearly').disabled = n.t <= 0; $('fixlate').disabled = n.t >= size - 0.25; $('fixshort').disabled = n.d <= LONG[0]; $('fixlonger').disabled = n.d >= LONG.at(-1); $('fixdown').disabled = n.midi <= 21; $('fixup').disabled = n.midi >= 108;
  $('fixok').textContent = n.unsure ? 'It\'s right' : left ? 'Next' : 'Done'; showPage(n); if (play) App.play(n.midi);
}
const pages = new Map();
async function showPage(n) {
  const c = $('fixview'), blob = n.at && fix.rec.pages[n.at[2]]; c.hidden = !blob; $('fixhelp').textContent = blob ? 'The ring shows about where the app was reading. Compare it with the note below, then fix what is different.' : 'Compare this note with your sheet music, then fix what is different.'; if (!blob) return;
  let im = pages.get(blob); if (!im) pages.set(blob, im = await createImageBitmap(blob)); if (!fix || now() !== n) return;
  const r = c.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); const g = c.getContext('2d'), k = Math.max(c.width / im.width, c.height / (im.width * 0.2)), [x, y] = n.at;
  const ox = Math.min(0, Math.max(c.width - im.width * k, c.width / 2 - x * k)), oy = Math.min(0, Math.max(c.height - im.height * k, c.height / 2 - y * k)); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(im, ox, oy, im.width * k, im.height * k);
  g.strokeStyle = n.hand === 'right' ? '#2f6bff' : '#d93a26'; g.lineWidth = 3 * dpr; g.beginPath(); g.ellipse(x * k + ox, y * k + oy, im.width * 0.022 * k, im.width * 0.03 * k, 0, 0, 7); g.stroke();
}
const change = fn => { const n = now(), { midi, t } = n; fn(n); if (n.midi !== midi || n.t !== t) { delete n.marked; delete n.finger; } fix.changed = true; now().unsure = false; drawFix(true); };
const step = d => { const n = Math.max(0, Math.min(fix.list.length - 1, fix.i + d)); fix.i = n; drawFix(true); };
const longer = d => change(n => { const k = LONG.findIndex(v => v >= n.d - 1e-6); if (d > 0 && LONG[k] > n.d + 1e-6) d = 0; n.d = LONG[Math.max(0, Math.min(LONG.length - 1, (k < 0 ? LONG.length : k) + d))]; });
function onward() { const ns = fix.rec.raw.notes, l = fix.list, k = [...l.keys()].map(j => (fix.i + 1 + j) % l.length).find(j => ns[l[j]].unsure); if (k === undefined) return $('fixbox').close(); fix.i = k; drawFix(true); }
Object.assign($('fixdown'), { onclick: () => change(n => n.midi--) }); $('fixup').onclick = () => change(n => n.midi++);
$('fixearly').onclick = () => change(n => { n.t = Math.max(0, Math.ceil(n.t * 4 - 1 - 1e-6) / 4); }); $('fixlate').onclick = () => change(n => { n.t = Math.floor(n.t * 4 + 1 + 1e-6) / 4; });
$('fixshort').onclick = () => longer(-1); $('fixlonger').onclick = () => longer(1); $('fixplay').onclick = () => App.play(now().midi); $('fixprev').onclick = () => step(-1); $('fixnext').onclick = () => step(1);
$('fixok').onclick = () => { if (now().unsure) { now().unsure = false; fix.changed = true; } onward(); };
$('fixdrop').onclick = () => { // take the note out; the others keep their order
  const ns = fix.rec.raw.notes, gone = fix.list[fix.i]; if (ns.length === 1) return; ns.splice(gone, 1); fix.changed = true; fix.list = fix.list.filter(j => j !== gone).map(j => j > gone ? j - 1 : j); if (!fix.list.length) return $('fixbox').close(); fix.i = Math.min(fix.i, fix.list.length - 1); drawFix(true);
};
$('fixadd').onclick = () => { const n = now(), ns = fix.rec.raw.notes, taken = ns.filter(m => m.bar === n.bar && Math.abs(m.t - n.t) < 1e-6).map(m => m.midi); let midi = n.midi + 1; while (taken.includes(midi)) midi++; if (midi > 108) { midi = n.midi - 1; while (taken.includes(midi)) midi--; } if (midi < 21) return; ns.push({ ...n, midi, unsure: true, finger: undefined, marked: undefined }); fix.changed = true; fix.list.splice(++fix.i, 0, ns.length - 1); drawFix(true); };
$('fixclose').onclick = () => $('fixbox').close();
$('fixbox').onclose = () => { const f = fix; fix = null; pages.clear(); if (f?.changed) { keep(Library.make(f.rec, App.hand())); } };

/* ---------- wiring ---------- */
$('upfile').onchange = e => { const f = [...e.target.files]; e.target.value = ''; take(f); };
for (const b of document.querySelectorAll('[data-again]')) b.onclick = () => { view('pick'); $('upfile').click(); };
$('upclose').onclick = () => $('upbox').close(); $('upstop').onclick = stop; $('upfirst').onclick = () => { $('upbox').close(); App.go(job.rec.id); };
$('upfields').onsubmit = e => e.preventDefault();
const box = $('upbox'), stops = e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); return true; } };
addEventListener('dragover', e => { if (stops(e)) document.body.classList.add('drop'); }); addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
addEventListener('drop', e => { document.body.classList.remove('drop'); if (stops(e) && !job && !$('fixbox').open) { const f = [...e.dataTransfer.files]; if (!box.open) show(); take(f); } });
addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])]; if (f.length && box.open && !job) take(f); });
function show() { if (!job) view(mode === 'done' || mode === 'fail' ? 'pick' : mode); if (!box.open) box.showModal(); }
globalThis.Uploads = { start, show, check, remove, rename, speedOf, setSpeed, refit, status: id => job && (!id || job.rec.id === id) ? { words, id: job.rec.id } : null };
}
