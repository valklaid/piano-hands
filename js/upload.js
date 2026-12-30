// Adding sheet music: choosing files, reading them, and checking the notes the reader was unsure of.
{
const $ = id => document.getElementById(id), el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const recs = new Map(), plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
let job = null, filing = false, unsaved = false; // job: the pictures being read now. filing: a MusicXML file or a PDF is being opened now

/* ---------- songs on this device ---------- */
const songOf = rec => ({ ...rec.made, copied: !!rec.from && rec.made.title === rec.first?.title, id: rec.id, mine: true, partial: rec.partial, about: '', unsure: rec.raw.notes.filter(n => n.unsure).length });
async function keep(rec) { recs.set(rec.id, rec); App.put(songOf(rec)); try { await Library.put(rec); unsaved = false; } catch (e) { console.error(e); unsaved = true; } }
const refit = id => { const rec = recs.get(id); if (rec && rec.hand !== App.hand()) keep(Library.make(rec, App.hand())); };
async function start() {
  let all = []; try { all = await Library.all(); } catch (e) { console.error(e); }
  for (const rec of all.sort((a, b) => b.added - a.added)) { recs.set(rec.id, rec); if (rec.stale) try { Library.make(rec, App.hand()); delete rec.stale; Library.put(rec).catch(() => {}); } catch (e) { console.error(e); } try { App.put(songOf(rec)); } catch (e) { console.error(e); } }
}
async function remove(id) { if (job?.rec.id === id) { stop(); $('upbox').close(); } recs.delete(id); App.drop(id); try { await Library.remove(id); } catch (e) { console.error(e); } }

const rename = (id, title) => { const rec = recs.get(id), name = title.replace(/\s+/g, ' ').trim().slice(0, 80); if (!rec || !name) return; if (name !== rec.raw.title && rec.speed) { rec.speed = null; rec.raw.paced = false; } rec.raw.title = rec.made.title = name; if (rec.sheet) rec.sheet = { ...rec.sheet, title: name }; if (job?.rec === rec) $('upname').value = name; keep(rec); };
// What 100% speed means, for songs that didn't say: pictures, and files without a speed. set: the learner has chosen it.
const speedOf = id => { const rec = recs.get(id); return rec?.raw.tempo && (rec.pages.length || rec.raw.paced || rec.speed === null || rec.raw.warnings?.some(w => /gives no speed/.test(w))) ? { bpm: rec.raw.tempo[0][1], set: !!rec.raw.paced && rec.speed?.sure !== false, found: rec.speed?.bpm === rec.raw.tempo[0][1] ? rec.speed : null, seeking: seeking.has(id), none: rec.sought === rec.raw.title, off: !!rec.nosearch || !BpmLookup.worth(rec.raw.title), title: rec.raw.title } : null; };
function setSpeed(id, bpm, from) { const rec = recs.get(id); if (!rec || !Number.isFinite(bpm)) return; bpm = Math.max(20, Math.min(300, bpm)); const k = bpm / (rec.raw.tempo?.[0]?.[1] || bpm), near = v => Math.max(20, Math.min(300, Math.round(v * k))); rec.raw.tempo = (rec.raw.tempo || [[1, bpm]]).map(([b, v], i) => [b, i ? near(v) : bpm]); rec.raw.paced = true; rec.speed = from; if (rec.sheet) rec.sheet = { ...rec.sheet, bars: rec.sheet.bars.map((b, i) => !i ? { ...b, tempo: bpm } : b.tempo ? { ...b, tempo: near(b.tempo) } : b) }; rec.raw.warnings = (rec.raw.warnings || []).filter(w => !/gives no speed/.test(w)); if (job?.rec === rec) { $('upbpm').value = bpm; typed = true; } keep(Library.make(rec, App.hand())); }
let typed = false, found = null, asked = '', state = ''; // the upload window: the speed was typed by the learner, or found on the web, and the name it was looked up for
$('upbpm').oninput = () => { typed = true; tell(''); };
const tell = (text, link) => { $('upspeed').replaceChildren(text || UNREAD, ...(link ? [' ', el('a', { href: link[1], target: '_blank', rel: 'noopener', textContent: link[0] })] : [])); }, UNREAD = $('upspeed').textContent;
// Looks up how fast a song goes by its name (js/bpm-lookup.js), for songs that don't say. Only the name is sent.
const said = r => `${r.sure ? '' : 'About '}${r.bpm} BPM, found on`, web = t => ['Search the web for it', BpmLookup.searchUrl(t)];
async function seekHere() { // while the pages are being read
  const me = job, title = $('upname').value.trim(); if (!me || typed || title === asked) return; asked = title; state = ''; if (found) { found = null; $('upbpm').value = 100; } if (!BpmLookup.worth(title)) return tell('');
  tell('Looking up how fast this song goes…'); const r = await BpmLookup.find(title); while (job === me && App.playing()) await new Promise(ok => setTimeout(ok, 500)); if (job !== me || asked !== title || typed) return; state = r.state;
  if (r.state === 'found') { found = r; $('upbpm').value = r.bpm; tell(`${said(r)}`, [r.site, r.url]); } else tell(`${r.state === 'none' ? 'The speed wasn’t found' : 'The sheet may not say how fast it goes'}, so 100 is a guess. Type it if you know it.`, web(title));
}
$('upname').onchange = seekHere;
const seeking = new Set();
// again: the learner pressed the button. Otherwise each name is looked up once.
async function seek(id, again) {
  const rec = recs.get(id), own = speedOf(id), title = rec?.raw.title; if (!own || own.set || seeking.has(id) || job?.rec === rec || !again && rec.sought === title || !BpmLookup.worth(title)) return; seeking.add(id); App.redraw();
  const r = await BpmLookup.find(title); while (recs.get(id) === rec && (Editor.isOpen() || App.playing())) await new Promise(ok => setTimeout(ok, 500)); // never change the speed under the learner's hands
  seeking.delete(id); if (recs.get(id) !== rec) return; if (!['off', 'failed'].includes(r.state)) rec.sought = title; rec.nosearch = r.state === 'off';
  if (r.state === 'found' && !speedOf(id)?.set && rec.raw.title === title) setSpeed(id, r.bpm, r); else { if (rec.sought) Library.put(rec).catch(() => {}); App.redraw(); }
}

/* ---------- reading ---------- */
const nameOf = f => f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'My sheet music';
const isXml = f => /\.(musicxml|mxl|xml)$/i.test(f.name) || /musicxml/.test(f.type), isPicture = f => /^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(f.name);
const isPdf = f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf', vague = n => /^(image|img|screenshot|photo|scan|pasted|dsc|pxl|untitled|document|download)?[\s\d._()-]*$/i.test(n.replace(/\.[^.]+$/, '')) || /^(image|img|screenshot|photo|scan|pasted|dsc|pxl)(?![a-z])/i.test(n);
const paint = () => new Promise(r => setTimeout(r, 30));
let pdfs = []; const shut = () => { for (const p of pdfs) p.close(); pdfs = []; };
// Pages to read, in order: a picture is { name, file }, a page of a PDF is { name, draw }.
async function take(files) {
  files = [...files]; if (!files.length || job || filing) return; // one at a time
  const xml = files.filter(isXml), rest = files.filter(f => isPdf(f) || isPicture(f)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (xml.length) return shut(), readXml(xml[0], files.length - 1);
  if (!rest.length) return fail(files.some(f => /\.(mscz|mid|midi|sib|musx?)$/i.test(f.name)) ? 'That kind of file can’t be read here. In your music program, choose Export, then MusicXML or PDF, and add that file.' : 'That file isn’t sheet music this app can read. Use a MusicXML file, a PDF, or a picture (PNG or JPG).');
  const named = rest.find(f => !vague(f.name)), title = named && (rest.length === 1 || isPdf(named)) ? nameOf(named) : 'My sheet music', list = []; shut();
  filing = true; try {
    if (rest.some(isPdf)) { view('busy'); say('Opening the PDF…', 0.01); await paint(); }
    for (const f of rest) { if (!isPdf(f)) { list.push({ name: f.name, file: f }); continue; } const p = await Pdf.open(f); pdfs.push(p); list.push(...p.pages.map(q => ({ ...q, pdf: true }))); }
  } catch (e) { shut(); return fail(e.message); } finally { filing = false; }
  if (list.length > 1) return order(list, title); readPictures(list, title);
}
const fresh = title => ({ id: 'my-' + Date.now().toString(36), added: Date.now(), pages: [], raw: { title }, ok: false }); // ok: false until the learner has said the sheet is right
async function readXml(file, others) {
  filing = true; view('busy'); say('Reading the file…', 0.3); await paint();
  try {
    const raw = await MusicXML.read(await file.arrayBuffer()); if (!raw.title || /^untitled/i.test(raw.title)) raw.title = nameOf(file); say('Choosing fingers…', 0.6); await paint();
    const rec = Library.make({ ...fresh(raw.title), raw }, App.hand()); await keep(rec); if (others) rec.made.warnings.push('Only the first MusicXML file was read. Add the others one at a time.');
    done(rec);
  } catch (e) { console.error(e); fail(e.message || 'That file could not be read.'); } finally { filing = false; }
}
async function picture({ file, name, draw }) { // as grey pixels, at a size that is quick to work with
  if (draw) { const c = await draw(2400), g = c.getContext('2d', { willReadFrequently: true }), d = Staves.grey(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height); c.width = 0; return d; }
  let im; try { im = await createImageBitmap(file); } catch { throw new Error(`${name} can't be opened as a picture. Save it as PNG or JPG and try again.`); }
  const k = Math.min(1, 2400 / Math.max(im.width, im.height)), c = el('canvas', { width: Math.round(im.width * k), height: Math.round(im.height * k) }), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0, c.width, c.height); im.close(); return Staves.grey(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
}
function photo({ w, h, d }) { // the straightened page, kept so unsure notes can be shown on it
  const c = el('canvas', { width: w, height: h }), g = c.getContext('2d'), p = g.createImageData(w, h); for (let i = 0; i < w * h; i++) { p.data[i * 4] = p.data[i * 4 + 1] = p.data[i * 4 + 2] = d[i]; p.data[i * 4 + 3] = 255; }
  g.putImageData(p, 0, 0); return new Promise(r => c.toBlob(r, 'image/jpeg', 0.8));
}
const stopped = why => Object.assign(new Error('The note reader stopped: ' + why), { reader: true });
async function readPictures(files, title) {
  const me = job = { workers: [], stop: false, rec: fresh(title), read: 0, total: 0 }, rec = me.rec;
  $('upname').value = rec.raw.title; $('upbpm').value = 100; typed = false; found = null; asked = ''; tell(''); view('busy'); seekHere(); say('Looking for the lines of music…', 0.02); await paint(); if (me.stop) return;
  try {
    const lines = [], pdf = files.some(f => f.pdf); let blank = 0;
    for (const [n, f] of files.entries()) {
      const page = await picture(f); if (me.stop) return;
      const p = Staves.find(page), sys = Staves.systems(p); if (!sys.length) { blank++; continue; } const at = rec.pages.length, shot = await photo(p.img); if (me.stop) return; rec.pages.push(shot);
      for (const s of sys) lines.push({ jobs: ['right', 'left'].filter(h => s[h]).map(h => { const c = Staves.cut(p.img, p.staves, s[h]); return { hand: h, data: c.data, page: (x, y) => [...c.toPage(x, y), at] }; }), alone: !s.left });
      say(`Looking for the lines of music on page ${n + 1}…`, 0.02); await paint(); if (me.stop) return;
    }
    if (!lines.length) throw new Error(pdf ? 'No lines of music were found in that PDF. Check that it holds printed sheet music, or add a sharper picture of the page.' : 'No lines of music were found in that picture. Use a sharp picture of the whole page, taken straight from above in good light.');
    shut(); me.blank = blank; me.total = lines.length; const todo = lines.flatMap((l, i) => l.jobs.map(j => ({ ...j, line: i }))), all = todo.length; let ready = 0;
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
      rec.raw = { ...MusicXML.build(song), doubt: song.doubt, over: song.over, paced: typed || !!found }; rec.speed = !typed && found || undefined; rec.partial = n < lines.length ? [n, lines.length] : null; Library.make(rec, App.hand()); await keep(rec); if (me.stop) return; report();
      $('upfirst').hidden = !(rec.raw.bars >= 4 || !rec.partial);
    };
    const many = (navigator.hardwareConcurrency || 2) >= 6 && !(navigator.deviceMemory < 8) && all > 2; let second = null;
    await work(() => { if (many) second = work().catch(e => { if (!me.stop) console.error(e); }); }).catch(e => { if (!second) throw e; if (!me.stop) console.error(e); }); await second; // if one of the two fails, the other goes on
    if (todo.length && !me.stop) await work(); if (me.stop) return; if (todo.length || me.read < lines.length) throw stopped('stopped early');
    if (!rec.raw.notes?.length) throw new Error('No notes were found on that page.');
    done(rec);
  } catch (e) {
    shut(); if (me.stop) return; me.stop = true; console.error(e); for (const w of me.workers) w.terminate();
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
function done(rec) {
  if (job) { rec.raw.title = $('upname').value.trim() || rec.raw.title; rec.raw.tempo[0][1] = speed(); if (found && asked !== rec.raw.title) { found = null; rec.raw.tempo[0][1] = 100; } rec.raw.paced = typed || !!found; rec.speed = !typed && found || undefined; if (asked === rec.raw.title && ['none', 'found'].includes(state)) rec.sought = asked; rec.nosearch = state === 'off'; rec.partial = null; Library.make(rec, App.hand()); keep(rec); }
  if (job?.blank) rec.blank = job.blank; const was = job; job = null; view('done'); if (was && !$('upbox').open) return App.redraw(); // the learner has started already: the sheet is shown the next time they open the song
  $('upbox').close(); confirm(rec.id);
}
const small = new WeakMap(); // a little picture of each page, drawn once
async function thumb(img, f) { try { if (!small.has(f)) small.set(f, f.file ? URL.createObjectURL(f.file) : (await f.draw(240)).toDataURL('image/jpeg', 0.7)); img.src = small.get(f); } catch (e) { if (img.isConnected) console.error(e); } }
function order(files, title) {
  view('order'); const all = files, near = new IntersectionObserver(l => { for (const e of l) if (e.isIntersecting) { near.unobserve(e.target); thumb(e.target, e.target.page); } }, { root: $('upbox'), rootMargin: '300px' });
  const draw = () => { $('uplist').replaceChildren(...files.map((f, i) => {
    const img = el('img', { alt: '', page: f, draggable: false }), move = d => { [files[i], files[i + d]] = [files[i + d], files[i]]; draw(); }; near.observe(img);
    return el('li', {}, el('button', { className: 'look', ariaLabel: `See page ${i + 1} large`, title: 'See it large', onclick: () => PageView.open({ files, at: i, small: q => small.get(q), from: k => $('uplist').children[k]?.querySelector('img') }) }, img), el('span', { textContent: `Page ${i + 1}` }), el('button', { textContent: '↑', ariaLabel: `Move page ${i + 1} up`, disabled: !i, onclick: () => move(-1) }), el('button', { textContent: '↓', ariaLabel: `Move page ${i + 1} down`, disabled: i === files.length - 1, onclick: () => move(1) }), el('button', { textContent: '✕', ariaLabel: `Leave out page ${i + 1}`, onclick: () => { files = files.filter(x => x !== f); files.length ? draw() : (shut(), view('pick')); } }));
  })); $('upread').textContent = files.length === 1 ? 'Read this page' : `Read these ${files.length} pages`; $('uplong').textContent = files.length > 5 ? `This takes about ${files.length} minutes. Leave out the pages you don’t need.` : ''; };
  $('uprange').hidden = all.length < 7; const [a, b] = [$('upfrom'), $('upto')]; a.max = b.max = all.length; a.value = 1; b.value = all.length; a.onchange = b.onchange = () => { const x = Math.max(1, Math.min(all.length, parseInt(a.value, 10) || 1)), y = Math.max(x, Math.min(all.length, parseInt(b.value, 10) || all.length)); a.value = x; b.value = y; files = all.slice(x - 1, y); draw(); };
  draw(); $('upread').onclick = () => { near.disconnect(); readPictures(files, title); };
}
const stop = () => { const j = job; if (!j) return; j.stop = true; job = null; shut(); for (const w of j.workers) w.terminate(); view('pick'); };

/* ---------- the sheet: checking and editing (js/editor.js) ---------- */
// A song that comes with the app becomes the learner's own copy the first time something in it is changed. dry: it has no pedal, so none is suggested.
function copyOf(song) {
  const w = song.whole, start = b => w.bars[b - 1], barAt = t => Math.max(1, w.bars.findLastIndex(b => b <= t + 1e-6) + 1), spot = t => { const b = barAt(t); return [b, t - start(b)]; };
  return { ...(w.pedal.length ? {} : { dry: true }), title: `${song.named} (my version)`.slice(0, 80), by: song.by || '', imported: true, key: song.key, pickup: w.pickup, meter: song.meter, pulse: song.pulse || [[1, 1]], tempo: song.tempo, bars: song.count, ...(song.starts ? { starts: song.starts } : {}), warnings: [],
    notes: w.notes.map(n => ({ hand: n.hand, midi: n.midi, bar: n.bar, t: Math.round((n.t - start(n.bar)) * 960) / 960, d: n.d, typed: n.spell, finger: n.finger, marked: true })), pedal: w.pedal.map(([a, b]) => [...spot(a), ...(b >= w.beats - 1e-6 ? [song.count, w.beats - start(song.count)] : spot(b))]) };
}
// mode: 'confirm' or 'edit'. at: { bar, hand, t }, where to begin. after(id, result) says where to go when the screen closes.
function sheet(id, mode, at, after, song) {
  let rec = recs.get(id); if (!rec && !song) return; const raw = rec ? rec.raw : copyOf(song), first = rec?.first || raw;
  Editor.open({ raw, first, sheet: rec?.sheet, pages: rec?.pages || [], edited: !!rec?.sheet, builtIn: !rec, ours: !rec || !!rec.from, notes: [...new Set([...(rec?.blank ? [`${plural(rec.blank, 'page')} had no lines of music and ${rec.blank === 1 ? 'was' : 'were'} skipped.`] : []), ...(rec?.made?.warnings || raw.warnings || []), ...(unsaved ? ['This browser won’t store the song, so it will be gone when you close the page.'] : [])])],
    save(doc, told) {
      rec ||= { ...fresh(raw.title), raw, from: song.id }; const old = rec.raw; rec.first ||= structuredClone(first); rec.raw = ScoreEdit.close(doc, old); if (rec.raw.bars !== old.bars) delete rec.raw.starts;
      if (JSON.stringify(rec.raw.tempo) !== JSON.stringify(old.tempo)) { rec.raw.paced = true; rec.raw.warnings = (rec.raw.warnings || []).filter(w => !/gives no speed/.test(w)); }
      rec.sheet = doc; rec.stale = true; if (!rec.made) Library.make(rec, App.hand()); recs.set(rec.id, rec); Library.put(rec).then(() => { unsaved = false; told?.(true); }, e => { console.error(e); unsaved = true; told?.(false); });
    },
    closed(r) { if (rec) { if (r.done || r.changed) rec.ok = true; if (rec.stale || !rec.made) Library.make(rec, App.hand()); delete rec.stale; if (r.changed || r.done) keep(rec); } after?.(rec?.id || id, r); },
  }, mode, at);
}
const confirm = id => sheet(id, 'confirm', null, (id, r) => { if (r.done) App.go(id); });
// From a lesson: at the note on screen, and back to the same place afterwards.
function edit(song) { const at = App.spot(); if (job?.rec.id === song.id) return show(); sheet(song.id, 'edit', at, (id, r) => App.back(id, at, r), song.mine ? null : song); }
const ask = id => { const rec = recs.get(id); if (!rec || rec.ok !== false || job?.rec === rec || Editor.isOpen()) return; sheet(id, 'confirm', null, () => { if (rec.ok === false) { rec.ok = true; keep(rec); } }); };

/* ---------- wiring ---------- */
$('upfile').onchange = e => { const f = [...e.target.files]; e.target.value = ''; take(f); };
for (const b of document.querySelectorAll('[data-again]')) b.onclick = () => { view('pick'); $('upfile').click(); };
$('upbox').onclose = () => { if (mode !== 'order') return; shut(); $('uplist').replaceChildren(); mode = $('upbox').dataset.view = 'pick'; $('uptitle').textContent = 'Add your sheet music'; }; // a page list that was left is forgotten
$('upclose').onclick = () => $('upbox').close(); $('upstop').onclick = stop; $('upfirst').onclick = () => { $('upbox').close(); App.go(job.rec.id); };
$('upfields').onsubmit = e => e.preventDefault();
const box = $('upbox'), stops = e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); return true; } };
addEventListener('dragover', e => { if (stops(e)) document.body.classList.add('drop'); }); addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
addEventListener('drop', e => { document.body.classList.remove('drop'); if (stops(e) && !job && !Editor.isOpen()) { const f = [...e.dataTransfer.files]; if (!box.open) show(); take(f); } });
addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])]; if (f.length && box.open && !job) take(f); });
function show() { if (!job) view(mode === 'done' || mode === 'fail' ? 'pick' : mode); if (!box.open) box.showModal(); }
globalThis.Uploads = { start, show, edit, ask, remove, rename, speedOf, setSpeed, seek, refit, status: id => job && (!id || job.rec.id === id) ? { words, id: job.rec.id } : null };
}
