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
  setTimeout(mend, 1500);
}
async function remove(id) { if (job?.rec.id === id) { stop(); $('upbox').close(); } recs.delete(id); App.drop(id); try { await Library.remove(id); } catch (e) { console.error(e); } }

const rename = (id, title) => { const rec = recs.get(id), name = title.replace(/\s+/g, ' ').trim().slice(0, 80); if (!rec || !name) return; if (name !== rec.raw.title && rec.speed && !rec.speed.sheet) { rec.speed = null; rec.raw.paced = false; } rec.raw.title = rec.made.title = name; if (rec.sheet) rec.sheet = { ...rec.sheet, title: name }; if (job?.rec === rec) $('upname').value = name; keep(rec); };
// What 100% speed means, for songs that didn't say: pictures, and files without a speed. set: the learner has chosen it.
const speedOf = id => { const rec = recs.get(id); return rec?.raw.tempo && (rec.pages.length || rec.raw.paced || rec.speed === null || rec.raw.warnings?.some(w => /gives no speed/.test(w))) ? { bpm: rec.raw.tempo[0][1], set: !!rec.raw.paced && rec.speed?.sure !== false, found: rec.speed?.bpm === rec.raw.tempo[0][1] && !rec.speed.sheet ? rec.speed : null, sheet: !!rec.speed?.sheet && rec.speed.bpm === rec.raw.tempo[0][1], more: rec.raw.tempo.length > 1, seeking: seeking.has(id), none: rec.sought === rec.raw.title, off: !!rec.nosearch || !BpmLookup.worth(rec.raw.title), title: rec.raw.title } : null; };
function setSpeed(id, bpm, from) { const rec = recs.get(id); if (!rec || !Number.isFinite(bpm)) return; bpm = Math.max(20, Math.min(300, bpm)); const k = bpm / (rec.raw.tempo?.[0]?.[1] || bpm), near = v => Math.max(20, Math.min(300, Math.round(v * k))); rec.raw.tempo = (rec.raw.tempo || [[1, bpm]]).map(([b, v, ...t], i) => [b, i ? near(v) : bpm, ...t]); rec.raw.paced = true; rec.speed = from; if (rec.sheet) rec.sheet = { ...rec.sheet, bars: rec.sheet.bars.map((b, i) => ({ ...b, ...(!i ? { tempo: bpm } : b.tempo ? { tempo: near(b.tempo) } : {}), ...(b.mid ? { mid: b.mid.map(([v, t]) => [near(v), t]) } : {}) })) }; rec.raw.warnings = (rec.raw.warnings || []).filter(w => !/gives no speed/.test(w)); if (job?.rec === rec) { $('upbpm').value = bpm; typed = true; } keep(Library.make(rec, App.hand())); }
let typed = false, found = null, paper = null, asked = '', state = ''; // the upload window: the speed was typed by the learner, or found on the web, or printed on the sheet, and the name it was looked up for
$('upbpm').oninput = () => { typed = true; tell(''); };
const tell = (text, link) => { $('upspeed').replaceChildren(text || UNREAD, ...(link ? [' ', el('a', { href: link[1], target: '_blank', rel: 'noopener', textContent: link[0] })] : [])); }, UNREAD = $('upspeed').textContent;
// Looks up how fast a song goes by its name (js/bpm-lookup.js), for songs that don't say. Only the name is sent.
const said = r => `${r.sure ? '' : 'About '}${r.bpm} BPM, found on`, web = t => ['Search the web for it', BpmLookup.searchUrl(t)];
async function seekHere() { // while the pages are being read
  const me = job, title = $('upname').value.trim(); if (!me || typed || paper || !me.looked || title === asked) return; // the web is only asked when the sheet gives no speed
  asked = title; state = ''; if (found) { found = null; $('upbpm').value = 100; } if (!BpmLookup.worth(title)) return tell('');
  tell('Looking up how fast this song goes…'); const r = await BpmLookup.find(title); while (job === me && App.playing()) await new Promise(ok => setTimeout(ok, 500)); if (job !== me || asked !== title || typed) return; state = r.state;
  if (r.state === 'found') { found = r; $('upbpm').value = r.bpm; tell(`${said(r)}`, [r.site, r.url]); } else tell(`${r.state === 'none' ? 'The speed wasn’t found' : 'The sheet may not say how fast it goes'}, so 100 is a guess. Type it if you know it.`, web(title));
}
$('upname').onchange = seekHere;
const seeking = new Set();
// again: the learner pressed the button. Otherwise each name is looked up once.
async function seek(id, again) {
  const rec = recs.get(id); if (rec && !rec.looked && !again) await look(rec); const own = speedOf(id), title = rec?.raw.title; if (!own || own.set || seeking.has(id) || job?.rec === rec || !again && rec.sought === title || !BpmLookup.worth(title)) return; seeking.add(id); App.redraw();
  const r = await BpmLookup.find(title); while (recs.get(id) === rec && (Editor.isOpen() || App.playing())) await new Promise(ok => setTimeout(ok, 500)); // never change the speed under the learner's hands
  seeking.delete(id); if (recs.get(id) !== rec) return; if (!['off', 'failed'].includes(r.state)) rec.sought = title; rec.nosearch = r.state === 'off';
  if (r.state === 'found' && !speedOf(id)?.set && rec.raw.title === title) setSpeed(id, r.bpm, r); else { if (rec.sought) Library.put(rec).catch(() => {}); App.redraw(); }
}

// Songs added before the app could read a printed speed: it is looked for on the saved pages, once. A speed the learner typed stays.
async function look(rec) {
  const typedIn = rec.raw.paced && !rec.speed, wait = async () => { while (recs.get(rec.id) === rec && (Editor.isOpen() || App.playing())) await new Promise(ok => setTimeout(ok, 500)); return recs.get(rec.id) === rec && job?.rec !== rec; };
  if (!rec.pages.length || rec.from || typedIn || !await wait()) return; rec.looked = true; const list = []; let sure = true;
  try { for (const [i, blob] of rec.pages.entries()) { await paint(); for (const [bar, bpm, ok] of TempoMark.place(TempoMark.find(Staves.find(await picture({ file: blob, name: 'page' }))), rec.raw.notes, i)) { list.push([bar, bpm]); sure &&= ok; } if (!await wait()) return; } } catch (e) { console.error(e); return; }
  if (!list.length) { Library.put(rec).catch(() => {}); return; } const speeds = tidy(list); rec.raw.tempo = speeds; rec.raw.paced = true; rec.speed = { bpm: speeds[0][1], sheet: true, sure };
  if (rec.sheet) { const same = rec.sheet.bars.length === rec.raw.bars, at = new Map(speeds.map(([b, v]) => [b - 1, v])); rec.sheet = { ...rec.sheet, bars: rec.sheet.bars.map((b, i) => { const { tempo, ...rest } = b, v = !i ? speeds[0][1] : same ? at.get(i) : tempo; return v ? { ...rest, tempo: v } : rest; }) }; }
  await keep(Library.make(rec, App.hand())); App.redraw();
}
// Speeds in the order of the bars, one for each bar, starting at the first.
function tidy(list) { const out = []; for (const [b, v, ...t] of [...list].sort((p, q) => p[0] - q[0])) if (!out.length) out.push([1, v]); else if (out.at(-1)[1] !== v) out.at(-1)[0] === b && !t.length ? out.at(-1)[1] = v : out.push([b, v, ...t]); return out; }

// PDFs that an earlier version read with a fault, or had to read as pictures, are read again by themselves. A sheet the learner has changed is left alone.
async function mend() {
  for (const rec of [...recs.values()]) if (rec.v < READER && rec.file?.pages && !rec.sheet && !rec.partial) try {
    const free = async () => { while (recs.get(rec.id) === rec && (job || filing || Editor.isOpen() || App.playing())) await new Promise(ok => setTimeout(ok, 500)); return recs.get(rec.id) === rec && !rec.sheet; }; if (!await free()) continue;
    const p = await Pdf.open(new File([rec.file.blob], rec.file.name)); let got, pages = []; try { for (const i of rec.file.pages) pages.push(await p.pages[i].marks()); got = PdfScore.read(pages); } finally { p.close(); } if (!got?.notes.length && !rec.exact) { rec.v = READER; await keep(rec); } if (!got?.notes.length || !await free()) continue; // a scan stays as it was
    const used = [...new Set(got.notes.map(n => n.at[2]))].sort((a, b) => a - b); if (used.length !== rec.pages.length) continue; const old = rec.raw, k = pages.map(q => (rec.exact ? 1800 : 2400) / Math.max(q.w, q.h)); for (const n of got.notes) { const i = n.at[2]; n.at = [Math.round(n.at[0] * k[i]), Math.round(n.at[1] * k[i]), used.indexOf(i)]; }
    const list = got.tempo.length ? tidy(got.tempo) : old.tempo, own = old.paced && !rec.speed ? old.tempo[0][1] / list[0][1] : 1; got.tempo = list.map(([b, v, ...t]) => [b, Math.max(20, Math.min(300, Math.round(v * own))), ...t]);
    rec.raw = { ...MusicXML.build({ ...got, title: old.title }), doubt: got.doubt, over: got.over, paced: old.paced || list !== old.tempo }; if (list !== old.tempo && (rec.speed || !old.paced)) rec.speed = { bpm: list[0][1], sheet: true, sure: true }; rec.v = READER; rec.exact = true; delete rec.byEye; await keep(Library.make(rec, App.hand())); App.redraw();
  } catch (e) { console.error(e); }
}

/* ---------- reading ---------- */
const nameOf = f => f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'My sheet music';
const isMidi = f => /\.(mid|midi|kar)$/i.test(f.name) || /\bmidi?$/.test(f.type);
const isXml = f => /\.(musicxml|mxl|xml)$/i.test(f.name) || /musicxml/.test(f.type) || isMidi(f), isPicture = f => /^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(f.name);
const isPdf = f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf', vague = n => /^(image|img|screenshot|photo|scan|pasted|dsc|pxl|untitled|document|download)?[\s\d._()-]*$/i.test(n.replace(/\.[^.]+$/, '')) || /^(image|img|screenshot|photo|scan|pasted|dsc|pxl)(?![a-z])/i.test(n);
const paint = () => new Promise(r => setTimeout(r, 30));
let pdfs = []; const shut = () => { for (const p of pdfs) p.close(); pdfs = []; };
// Pages to read, in order: a picture is { name, file }, a page of a PDF is { name, draw }.
async function take(files) {
  files = [...files]; if (!files.length || job || filing) return; // one at a time
  const xml = files.filter(isXml), rest = files.filter(f => isPdf(f) || isPicture(f)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (xml.length) return shut(), readXml(xml[0], files.length - 1);
  if (!rest.length) return fail(files.some(f => /\.(mscz|sib|musx?)$/i.test(f.name)) ? 'That kind of file can’t be read here. In your music program, choose Export, then MusicXML or PDF, and add that file.' : 'That file isn’t sheet music this app can read. Use a MusicXML or MIDI file, a PDF, or a picture (PNG or JPG).');
  const named = rest.find(f => !vague(f.name)), title = over ? over.raw.title : named && (rest.length === 1 || isPdf(named)) ? nameOf(named) : 'My sheet music', list = []; shut();
  filing = true; try {
    if (rest.some(isPdf)) { view('busy'); say('Opening the PDF…', 0.01); await paint(); }
    for (const f of rest) { if (!isPdf(f)) { list.push({ name: f.name, file: f }); continue; } const p = await Pdf.open(f); pdfs.push(p); list.push(...p.pages.map(q => ({ ...q, pdf: true }))); }
  } catch (e) { shut(); return fail(e.message); } finally { filing = false; }
  if (list.length > 1) return order(list, title); readPictures(list, title);
}
const READER = 5; // goes up when a fault in the PDF reader is fixed: see mend
const fresh = title => ({ id: over?.id || 'my-' + Date.now().toString(36), added: over?.added || Date.now(), v: READER, pages: [], raw: { title }, ok: false }); // ok: false until the learner has said the sheet is right
// Reading a song again (over is that song): its name and a speed the learner typed stay, everything else is fresh.
let over = null;
function swap(rec) {
  const o = over; over = null; if (!o) return rec; rec.raw.title = o.raw.title; if (o.nosearch) rec.nosearch = true;
  if (o.raw.paced && !o.speed && !(job && typed)) { const bpm = o.raw.tempo[0][1], k = bpm / rec.raw.tempo[0][1]; rec.raw.tempo = rec.raw.tempo.map(([b, v, ...t], i) => [b, i ? Math.max(20, Math.min(300, Math.round(v * k))) : bpm, ...t]); rec.raw.paced = true; delete rec.speed; }
  return rec;
}
function again(id) {
  const rec = recs.get(id); if (!rec || job || filing) return job || filing ? show() : undefined; const b = (text, lead, onclick) => el('button', { textContent: text, className: lead ? 'lead' : '', onclick }), title = rec.raw.title, start = fn => () => { over = rec; fn(); };
  const saved = rec.file || rec.pages.length, xml = rec.file && !rec.file.pages, yes = rec.sheet ? 'Replace my changes' : 'Read it again';
  const read = start(async () => {
    if (!rec.file) return readPictures(rec.pages.map((file, i) => ({ name: `Page ${i + 1}`, file })), title); const file = new File([rec.file.blob], rec.file.name); if (xml) return readXml(file);
    view('busy'); say('Opening the PDF…', 0.01); try { shut(); const p = await Pdf.open(file); pdfs.push(p); readPictures(rec.file.pages.map(i => ({ ...p.pages[i], pdf: true })), title); } catch (e) { shut(); fail(e.message); }
  });
  const pick = b(saved ? 'Choose the file' : rec.sheet ? 'Replace my changes: choose the file' : 'Choose the file', !saved, start(() => $('upfile').click()));
  $('upreread').replaceChildren(el('p', { textContent: `The new reader makes fewer mistakes. "${title}" is read again from the start, and you check it before you play.` }),
    ...(rec.sheet ? [el('p', { className: 'loses', textContent: 'You have changed this sheet. Reading it again replaces your changes. The name and a speed you typed stay.' })] : []),
    ...(!rec.file && rec.pages.length ? [el('p', { textContent: 'Did it come from a PDF? Choose that PDF again for the best result. Only the page pictures were kept.' })] : !saved ? [el('p', { textContent: 'The file wasn’t kept, so choose it again.' })] : []),
    el('div', { className: 'act' }, ...(saved ? [b(rec.file ? yes : rec.sheet ? 'Replace my changes: read the saved pages' : 'Read the saved pages', true, read)] : []), ...(rec.file ? [] : [pick]), b('Cancel', false, () => $('upbox').close())));
  view('again'); if (!$('upbox').open) $('upbox').showModal();
}
async function readXml(file, others) {
  filing = true; view('busy'); say('Reading the file…', 0.3); await paint();
  try {
    const raw = isMidi(file) ? MidiFile.read(await file.arrayBuffer(), nameOf(file)) : await MusicXML.read(await file.arrayBuffer()); if (!raw.title || /^untitled/i.test(raw.title)) raw.title = nameOf(file); say('Choosing fingers…', 0.6); await paint();
    const rec = Library.make(swap({ ...fresh(raw.title), raw, looked: true, ...(file.size < 3e7 ? { file: { name: file.name, blob: file } } : {}) }), App.hand()); await keep(rec); if (others) rec.made.warnings.push('Only the first file was read. Add the others one at a time.');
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
  $('upname').value = rec.raw.title; $('upbpm').value = 100; typed = false; found = paper = null; asked = ''; tell(''); view('busy'); say(files.every(f => f.marks) ? 'Reading the music in the PDF…' : 'Looking for the lines of music…', 0.02); await paint(); if (me.stop) return;
  try {
    keepFile(rec, files); if (await exact(files, me) || me.stop) return; rec.byEye = files.some(f => f.marks) || undefined;
    say('Looking for the lines of music…', 0.02); await paint(); const tempos = [];
    const lines = [], pdf = files.some(f => f.pdf); let blank = 0;
    for (const [n, f] of files.entries()) {
      const page = await picture(f); if (me.stop) return;
      const p = Staves.find(page), sys = Staves.systems(p); if (!sys.length) { blank++; continue; } const at = rec.pages.length, shot = await photo(p.img); for (const m of TempoMark.find(p)) tempos.push({ ...m, page: at }); if (me.stop) return; rec.pages.push(shot);
      for (const s of sys) lines.push({ view: { img: p.img, right: s.right, left: s.left }, jobs: ['right', 'left'].filter(h => s[h]).map(h => { const c = Staves.cut(p.img, p.staves, s[h]); return { hand: h, data: c.data, strip: Staves.strip(p.img, s[h], c), at, page: (x, y) => [...c.toPage(x, y), at] }; }), alone: !s.left });
      say(`Looking for the lines of music on page ${n + 1}…`, 0.02); await paint(); if (me.stop) return;
    }
    if (!lines.length) throw new Error(pdf ? 'No lines of music were found in that PDF. Check that it holds printed sheet music, or add a sharper picture of the page.' : 'No lines of music were found in that picture. Use a sharp picture of the whole page, taken straight from above in good light.');
    shut(); me.looked = rec.looked = true; const pace = notes => rec.pages.flatMap((_, i) => TempoMark.place(tempos.filter(m => m.page === i), notes, i)).map(m => m.slice(0, 2)); if (tempos.length) printed([[1, tempos[0].bpm]], tempos.every(m => m.sure)); else seekHere(); me.blank = blank; me.total = lines.length; const todo = lines.flatMap((l, i) => l.jobs.map(j => ({ ...j, line: i }))), all = todo.length; let ready = 0;
    const share = new Map(), loading = (w, part) => { if (me.stop) return; share.set(w, part); if (!ready) say(`Getting the note reader ready (only slow the first time)…`, 0.03 + 0.12 * share.get(me.workers[0])); };
    const work = async first => { // two at once where the device can take it
      const w = new Worker('js/reader-worker.js'); me.workers.push(w); let id = 0;
      const ask = image => new Promise((ok, no) => { const mine = ++id; w.onerror = () => no(stopped('error')); w.onmessage = ({ data: m }) => { if (m.type === 'loading') loading(w, m.part); else if (m.id === mine) m.type === 'failed' ? no(stopped(m.message)) : ok(m.tokens); }; w.postMessage({ id: mine, image }); });
      try { await ask(null); if (me.stop) return; ready ||= performance.now(); first?.(); while (todo.length && !me.stop) { const t = todo.shift(); report(); try { lines[t.line][t.hand] = mark(await ask({ data: t.data, strip: t.strip }), t.at); } catch (e) { todo.unshift(t); throw e; } lines[t.line].page = { ...lines[t.line].page, [t.hand]: t.page }; if (!me.stop) await grow(); } } finally { w.terminate(); }
    };
    const report = () => { const left = all - todo.length - 1, sofar = performance.now() - ready, each = left > 1 ? sofar / left : 0, s = Math.round(each * (all - left) / 1000); say(`Reading line ${Math.min(me.read + 1, me.total)} of ${me.total}${each ? `, about ${s > 75 ? Math.ceil(s / 60) + ' minutes' : Math.max(5, Math.ceil(s / 5) * 5) + ' seconds'} left` : '…'}`, 0.15 + 0.83 * left / all); };
    const grow = async () => {
      let n = 0; while (n < lines.length && lines[n].right && (lines[n].alone || lines[n].left)) n++; if (n <= me.read) return report(); me.read = n;
      const song = PictureSong.song(lines.slice(0, n), { title: $('upname').value.trim() || rec.raw.title, bpm: speed() }); if (!song.notes.length) return report(); if (paper) { paper = { ...paper, list: tidy(pace(song.notes)) }; if (!paper.list.length) paper.list = [[1, tempos[0].bpm]]; song.tempo = speeds(); } me.places = song.places;
      rec.raw = { ...MusicXML.build(song), doubt: song.doubt, over: song.over, paced: typed || !!found || !!paper }; rec.speed = source(); rec.partial = n < lines.length ? [n, lines.length] : null; Library.make(rec, App.hand()); if (over) return report(); await keep(rec); if (me.stop) return; report();
      $('upfirst').hidden = !(rec.raw.bars >= 4 || !rec.partial);
    };
    const many = (navigator.hardwareConcurrency || 2) >= 6 && !(navigator.deviceMemory < 8) && all > 2; let second = null;
    await work(() => { if (many) second = work().catch(e => { if (!me.stop) console.error(e); }); }).catch(e => { if (!second) throw e; if (!me.stop) console.error(e); }); await second; // if one of the two fails, the other goes on
    if (todo.length && !me.stop) await work(); if (me.stop) return; if (todo.length || me.read < lines.length) throw stopped('stopped early');
    if (!rec.raw.notes?.length) throw new Error('No notes were found on that page.');
    const spaces = lines.map(l => l.view.right.u).sort((a, b) => a - b); rec.tiny = spaces[spaces.length >> 1] < 5.5 || undefined;
    if (me.places && await SecondLook.ready()) { const looks = await SecondLook.pictures(rec.raw, me.places, lines.map(l => l.view)); if (looks.length) rec.looks = looks; if (me.stop) return; }
    done(rec);
  } catch (e) {
    shut(); if (me.stop) return; me.stop = true; console.error(e); for (const w of me.workers) w.terminate();
    fail(e.reader ? `The note reader stopped. ${rec.raw.notes ? `The first ${plural(me.read, 'line')} ${me.read === 1 ? 'is' : 'are'} saved.` : 'Check your connection, close other tabs, then try again.'}` : e.message);
  }
}
const mark = (tokens, page) => { for (const t of tokens) if (t.xy) t.xy[2] = page; return tokens; };
// The speed for the song being read: typed by the learner, printed on the sheet, or found on the web, in that order. Later changes keep their share.
const speeds = () => { const l = paper?.list || [[1, speed()]], k = typed ? speed() / l[0][1] : 1; return l.map(([b, v, ...t]) => [b, k === 1 ? v : Math.max(20, Math.min(300, Math.round(v * k))), ...t]); };
const source = () => typed ? undefined : paper ? { bpm: paper.list[0][1], sheet: true, sure: paper.sure } : found || undefined;
function printed(list, sure = true) { paper = { list, sure }; if (typed) return; $('upbpm').value = Math.round(list[0][1]); tell(sure ? list.length > 1 ? `The sheet starts at ${list[0][1]} BPM and changes speed later. Both are used.` : 'This is the speed printed on your sheet.' : 'This looks like the speed printed on your sheet. Check it.'); }
// The file itself is kept too, so that it can be read again with a better reader.
function keepFile(rec, files) { const from = [...new Set(files.map(f => f.of?.[0]))]; if (from.length === 1 && from[0] && from[0].size < 3e7) rec.file = { name: from[0].name, blob: from[0], pages: files.map(f => f.of[1]) }; }
// A PDF made by a music program holds the notes themselves, so they are read exactly. false: these pages are scans, to be read as pictures.
async function exact(files, me) {
  if (!files.every(f => f.marks)) return false; const pages = []; let got;
  try { for (const [i, f] of files.entries()) { pages.push(await f.marks()); if (me.stop) return true; say(`Reading page ${i + 1} of ${files.length}…`, 0.05 + 0.45 * (i + 1) / files.length); await paint(); }
    const scan = p => p.pictures && !p.marks.some(m => /^head|^note/.test(m.n)); if (pages.some(scan)) return false; got = PdfScore.read(pages); } catch (e) { console.error(e); return false; }
  if (!got?.notes.length) return false; const rec = me.rec, used = new Set(got.notes.map(n => n.at?.[2])), where = new Map();
  for (const [i, f] of files.entries()) { if (!used.has(i)) continue; const c = await f.draw(1800), k = c.width / pages[i].w; if (me.stop) return true; where.set(i, [k, rec.pages.length]); rec.pages.push(await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.85))); c.width = 0; say('Drawing the pages…', 0.5 + 0.45 * (i + 1) / files.length); }
  for (const n of got.notes) if (n.at) { const [k, p] = where.get(n.at[2]); n.at = [Math.round(n.at[0] * k), Math.round(n.at[1] * k), p]; }
  shut(); me.looked = rec.looked = true; me.blank = files.length - used.size; const title = rec.raw.title; if (got.title && $('upname').value === title && (vague(title) || title === 'My sheet music')) { $('upname').value = got.title.slice(0, 80); }
  if (got.tempo.length) printed(tidy(got.tempo)); got.tempo = speeds(); rec.raw = { ...MusicXML.build({ ...got, title: $('upname').value.trim() || title }), doubt: got.doubt, over: got.over, paced: typed || !!found || !!paper }; rec.exact = true; done(rec); return true;
}
const speed = () => Math.max(20, Math.min(300, parseInt($('upbpm').value, 10) || 100));

/* ---------- the upload window ---------- */
let mode = 'pick', words = '';
function view(v) {
  mode = v; $('upbox').dataset.view = v; $('upfirst').hidden = true; $('upstop').hidden = !job; $('upfields').hidden = !job;
  $('uptitle').textContent = { pick: 'Add your sheet music', order: 'Put the pages in order', busy: 'Reading your music', again: 'Read this song again', done: 'Your song is ready', fail: 'That didn\'t work' }[v]; if (!$('upbox').open && v !== 'done') $('upbox').showModal(); App.redraw();
}
function say(text, part) { words = text; $('upsay').textContent = text; $('upbar').value = part; App.redraw(); }
function fail(text) { job = null; view('fail'); $('upsay').textContent = text; $('upbox').querySelector('[data-again]').focus(); }
// Never hide it when a sheet was hard to read.
function hard(raw, tiny) {
  const n = raw.notes.length, bad = raw.notes.filter(q => q.unsure).length, much = bad >= 8 && bad > n * 0.2; if (!much && !(tiny && bad >= 4)) return [];
  return [`${tiny ? 'This picture is very small, so the notes are blurry' : 'This sheet was hard to read'}: ${bad} of its ${n} notes may be wrong. ${tiny ? 'Open the picture at its full size and save that one, or take one picture of each half of the page.' : 'A sharper picture, a PDF from a music program or a MusicXML file works better.'}`];
}
function done(rec) {
  if (job) { rec.raw.title = $('upname').value.trim() || rec.raw.title; if (found && asked !== rec.raw.title) { found = null; $('upbpm').value = 100; } rec.raw.tempo = typed || paper ? speeds() : [[1, speed()]]; rec.raw.paced = typed || !!found || !!paper; rec.speed = source(); if (asked === rec.raw.title && ['none', 'found'].includes(state)) rec.sought = asked; rec.nosearch = state === 'off'; rec.partial = null; swap(rec); Library.make(rec, App.hand()); keep(rec); }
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
const stop = () => { const j = job; if (!j) return; j.stop = true; job = over = null; shut(); for (const w of j.workers) w.terminate(); view('pick'); };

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
  Editor.open({ raw, first, sheet: rec?.sheet, pages: rec?.pages || [], edited: !!rec?.sheet, builtIn: !rec, ours: !rec || !!rec.from, notes: [...new Set([...(rec?.second && !rec.sheet ? [rec.second] : []), ...(rec?.blank ? [`${plural(rec.blank, 'page')} had no lines of music and ${rec.blank === 1 ? 'was' : 'were'} skipped.`] : []), ...(rec?.byEye ? ['This PDF holds pictures of the music, not the notes themselves, so the app read it by eye.'] : []), ...(rec && !rec.sheet ? hard(raw, rec.tiny) : []), ...(rec && !rec.v && !rec.from ? ['This song was read by the older reader. To use the new one, hold the song in Songs, choose Fix unsure parts, then Read the whole sheet again.'] : []), ...(rec?.made?.warnings || raw.warnings || []), ...(unsaved ? ['This browser won’t store the song, so it will be gone when you close the page.'] : [])])],
    second: rec?.looks?.length && !rec.sheet ? { bars: rec.looks.length, run: (told, signal) => again2(rec, told, signal) } : null,
    fix: rec && rec.pages.length ? (doc, want, onsheet, onrest, onclose) => FixParts.run({ rec, doc, want, onsheet, onrest, onclose }) : null,
    looker: rec && rec.pages.length ? () => FixParts.looker(rec) : null,
    save(doc, told) {
      rec ||= { ...fresh(raw.title), raw, from: song.id }; const old = rec.raw; rec.first ||= structuredClone(first); rec.raw = ScoreEdit.close(doc, old); if (rec.raw.bars !== old.bars) delete rec.raw.starts;
      if (JSON.stringify(rec.raw.tempo) !== JSON.stringify(old.tempo)) { rec.raw.paced = true; rec.raw.warnings = (rec.raw.warnings || []).filter(w => !/gives no speed/.test(w)); }
      rec.sheet = doc; rec.stale = true; if (!rec.made) Library.make(rec, App.hand()); recs.set(rec.id, rec); Library.put(rec).then(() => { unsaved = false; told?.(true); }, e => { console.error(e); unsaved = true; told?.(false); });
    },
    closed(r) { if (rec) { if (r.done || r.changed) rec.ok = true; if (rec.stale || !rec.made) Library.make(rec, App.hand()); delete rec.stale; if (r.changed || r.done) keep(rec); } after?.(rec?.id || id, r); },
  }, mode, at);
}
// Claude has looked at the doubtful bars (js/second-look.js): keep what came out, and show the sheet again.
async function again2(rec, told, signal) {
  const r = await SecondLook.run(rec.raw, rec.looks, told, signal); if (signal.aborted) return;
  rec.raw = { ...rec.raw, notes: MusicXML.build({ ...rec.raw, bars: SecondLook.sizes(rec.raw), notes: r.notes }).notes }; if (!r.stopped) delete rec.looks;
  const left = rec.raw.notes.filter(n => n.unsure).length; rec.second = `Claude looked at ${plural(r.seen, 'doubtful bar')}${r.stopped ? ' and had to stop early' : ''}: ${plural(r.same, 'note')} confirmed${r.used ? `, ${plural(r.used, 'note')} changed` : ''}, ${left} still marked ?.`;
  Library.make(rec, App.hand()); await keep(rec); if (Editor.isOpen()) confirm(rec.id);
}
// "Fix unsure parts" in the song's menu: only the doubtful bars are read again, never the ones the learner changed.
function fix(id) {
  const rec = recs.get(id); if (!rec || job || filing) return job || filing ? show() : undefined; const doc = rec.sheet || ScoreEdit.open(rec.raw);
  FixParts.run({ rec, doc, want: Reread.unsure(doc, rec.sheet && rec.first ? ScoreEdit.open(rec.first) : null), onwhole: () => again(id), onclaude: rec.looks?.length && !rec.sheet ? () => confirm(id) : null, onsheet: d => {
    rec.raw = ScoreEdit.close(d, rec.raw); if (rec.sheet) rec.sheet = d; else if (rec.looks) { const left = new Set(Reread.unsure(d).map(w => w.bar + 1)); rec.looks = rec.looks.filter(l => left.has(l.bar)); if (!rec.looks.length) delete rec.looks; } keep(Library.make(rec, App.hand())); App.redraw(); } });
}
const confirm = id => sheet(id, 'confirm', null, (id, r) => { if (r.done) App.go(id); });
// From a lesson: at the note on screen, and back to the same place afterwards.
// fromList: from the Songs place, where no lesson is open.
function edit(song, fromList) { if (job?.rec.id === song.id) return show(); if (fromList) return sheet(song.id, 'edit', null, () => {}, song.mine ? null : song); const at = App.spot(); sheet(song.id, 'edit', at, (id, r) => App.back(id, at, r), song.mine ? null : song); }
const ask = id => { const rec = recs.get(id); if (!rec || rec.ok !== false || job?.rec === rec || Editor.isOpen()) return; sheet(id, 'confirm', null, () => { if (rec.ok === false) { rec.ok = true; keep(rec); } }); };

/* ---------- wiring ---------- */
$('upfile').onchange = e => { const f = [...e.target.files]; e.target.value = ''; take(f); };
for (const b of document.querySelectorAll('[data-again]')) b.onclick = () => { view('pick'); $('upfile').click(); };
$('upbox').onclose = () => { if (!job && !filing) over = null; if (mode !== 'order') return; shut(); $('uplist').replaceChildren(); mode = $('upbox').dataset.view = 'pick'; $('uptitle').textContent = 'Add your sheet music'; }; // a page list that was left is forgotten
$('upclose').onclick = () => $('upbox').close(); $('upstop').onclick = stop; $('upfirst').onclick = () => { $('upbox').close(); App.go(job.rec.id); };
$('upfields').onsubmit = e => e.preventDefault();
const box = $('upbox'), stops = e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); return true; } };
addEventListener('dragover', e => { if (stops(e)) document.body.classList.add('drop'); }); addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
addEventListener('drop', e => { document.body.classList.remove('drop'); if (stops(e) && !job && !Editor.isOpen()) { const f = [...e.dataTransfer.files]; if (!box.open) show(); take(f); } });
addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])]; if (f.length && box.open && !job) take(f); });
function show() { if (!job) view(mode === 'done' || mode === 'fail' || mode === 'again' ? 'pick' : mode); if (!box.open) box.showModal(); }
const canAgain = id => { const rec = recs.get(id); return !!rec && !rec.from && !job; };
globalThis.Uploads = { canAgain, start, show, edit, again, fix, ask, remove, rename, speedOf, setSpeed, seek, refit, status: id => job && (!id || job.rec.id === id) ? { words, id: job.rec.id } : null };
}
