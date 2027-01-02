// "Fix unsure parts" in a song's menu and "Fix all" on the sheet screen: reads some bars again (js/reread.js), shows the old and the new
// ones side by side (js/fix-view.js), and gives back the sheet the learner kept. js/upload.js knows the song's files and stores the result.
{
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const STOPPED = 'The note reader stopped. Check your connection, close other tabs, then try again.';
// The note reader, in one or two workers that only start when a picture has to be read.
function readers(waiting) {
  const most = (navigator.hardwareConcurrency || 2) >= 6 && !(navigator.deviceMemory < 8) ? 2 : 1, all = []; let n = 0;
  const start = () => { const w = new Worker('js/reader-worker.js'), mine = { w, calls: new Map(), load: 0 }; const fail = why => { const lost = [...mine.calls.values()]; mine.calls.clear(); w.terminate(); if (all.includes(mine)) all.splice(all.indexOf(mine), 1); for (const c of lost) c.no(Object.assign(new Error(why), { reader: true })); next(); }; // a reader that broke never answers again, so the next picture gets a new one
    w.onerror = () => fail('error'); w.onmessage = ({ data: m }) => { if (m.type === 'loading') return waiting(m.part); const c = mine.calls.get(m.id); if (!c) return; mine.calls.delete(m.id); m.type === 'failed' ? c.no(Object.assign(new Error(m.message), { reader: true })) : c.ok(m.tokens); }; all.push(mine); return mine; };
  // One picture at a time for each worker: two at once make the note reader fail.
  const queue = [], next = () => { while (queue.length) { const r = all.find(r => !r.calls.size) || (all.length < most ? start() : null); if (!r) return; const { image, ok, no } = queue.shift(), id = ++n, then = f => v => { f(v); next(); }; r.calls.set(id, { ok: then(ok), no: then(no) }); r.w.postMessage({ id, image }); } };
  return { ask: image => new Promise((ok, no) => { queue.push({ image, ok, no }); next(); }),
    close() { queue.length = 0; for (const r of all) { r.w.terminate(); for (const c of r.calls.values()) c.no(Object.assign(new Error('closed'), { closed: true })); r.calls.clear(); } } };
}
const grey = c => { const g = c.getContext('2d', { willReadFrequently: true }), d = Staves.grey(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height); return d; };
async function canvasOf(blob) { const im = await createImageBitmap(blob), c = el('canvas', { width: im.width, height: im.height }); c.getContext('2d').drawImage(im, 0, 0); im.close(); return c; }
// The pages of a song: drawn large from its PDF when that was kept, or else the saved pictures.
function pagesOf(rec) {
  let pdf = null; const open = () => pdf ||= Pdf.open(new File([rec.file.blob], rec.file.name)), drawn = rec.exact && rec.file?.pages?.length === rec.pages.length;
  return {
    async page(i) { if (!rec.pages[i]) return null; const kept = await canvasOf(rec.pages[i]); if (!drawn) { const img = grey(kept); kept.width = 0; return { img, k: 1 }; } const c = await (await open()).pages[rec.file.pages[i]].draw(2800), k = c.width / kept.width, img = grey(c); c.width = kept.width = 0; /* iPhones have little room for canvases */ return { img, k }; },
    // The notes as the file itself gives them, read again with today's reader.
    async file() { if (!rec.exact || !rec.file?.pages) return null; const p = await open(), pages = []; for (const i of rec.file.pages) pages.push(await p.pages[i].marks()); const got = PdfScore.read(pages); if (!got?.notes.length) return null;
      const used = [...new Set(got.notes.map(n => n.at[2]))].sort((a, b) => a - b), k = pages.map(q => 1800 / Math.max(q.w, q.h)); for (const n of got.notes) { const i = n.at[2]; n.at = [Math.round(n.at[0] * k[i]), Math.round(n.at[1] * k[i]), used.indexOf(i)]; } return { doc: ScoreEdit.open(MusicXML.build(got)), cut: got.cut || [] }; },
    close() { pdf?.then(p => p.close(), () => {}); },
  };
}
const low = () => innerHeight < 480; // a sideways phone: only the hand that was read again is shown, so it fits
// The part of the page a bar was read from, for the learner to compare with.
async function crop(box, rec, doc, i, hand) {
  const at = b => b ? (low() && doc.bars[i][hand]?.length ? [hand] : ['right', 'left']).flatMap(h => Reread.events(b, h)).filter(x => x.n.at).map(x => x.n.at) : [], mine = at(doc.bars[i]); if (!mine.length) return; const pg = mine[0][2], here = mine.filter(p => p[2] === pg), xs = here.map(p => p[0]), ys = here.map(p => p[1]), next = at(doc.bars[i + 1]).filter(p => p[2] === pg && p[0] > Math.max(...xs) && Math.abs(p[1] - ys[0]) < 200).map(p => p[0]);
  const c = await createImageBitmap(rec.pages[pg]), pad = c.width * 0.025, x0 = Math.max(0, Math.min(...xs) - pad * 1.6), x1 = Math.min(c.width, next.length ? Math.min(...next) - pad * 0.3 : Math.max(...xs) + pad * 2.4), y0 = Math.max(0, Math.min(...ys) - pad * 2), y1 = Math.min(c.height, Math.max(...ys) + pad * 2);
  const out = el('canvas', { width: Math.round(x1 - x0), height: Math.round(y1 - y0) }); out.getContext('2d').drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height); c.close();
  box.replaceChildren(el('img', { className: 'fix-crop', width: out.width, height: out.height, alt: `Bar ${i + 1} of your original`, src: out.toDataURL() })); // a picture: WebKit empties a canvas here when the phone is turned
}
// One bar of a sheet on its own.
function drawBar(box, doc, i, bar, hand) { const v = createScoreView(box, { only: low() ? hand : null, numbers: false, whole: true }), { tempo, mid, pedal, ...rest } = bar; if (low()) v.zoom(0.8); v.show({ ...doc, pickup: undefined, bars: [rest] }); return v; }

let open = null;
// rec: the song (js/upload.js). doc: its sheet now. want: the bars to read, [{ bar, hand }]. chosen: the learner picked them. onsheet(doc): the sheet as the learner has it now,
// after every choice. onwhole and onclaude: the other ways to get help, or null.
// onrest(readings): the learner goes on to the bars that are still in doubt, one by one; readings: for each bar and hand, what every new reading gave.
async function run({ rec, doc, want, chosen = false, onsheet, onwhole, onclaude, onrest, onclose }) {
  if (open) return; const stop = new AbortController(), undone = new Set(); let r = null, view = null, last = doc, shut = false; const now = () => r.rows.reduce((d, w, i) => undone.has(i) ? { ...d, bars: d.bars.map((b, k) => k === w.bar ? { ...b, [w.hand]: w.old[w.hand] } : b) } : d, r.doc), tell = () => { const d = now(); if (d !== last) { last = d; onsheet(d); } };
  const pages = pagesOf(rec), pool = readers(part => { if (!r) view.busy('Getting the note reader ready. Only slow the first time…', 0.02 + 0.1 * part); });
  view = open = FixView.open({ title: onrest ? 'Fix all' : 'Fix unsure parts', whole: !!onwhole, onstop: () => { stop.abort(); view.busy('Stopping after this line…', 1); }, onrest: () => { const all = r?.readings || new Map(); onrest(all); view.close(); }, onwhole: () => { view.close(); onwhole?.(); }, onclaude: () => { view.close(); onclaude?.(); },
    onkeep: (i, yes) => { yes ? undone.delete(i) : undone.add(i); tell(); }, onclose: () => { shut = true; stop.abort(); pool.close(); pages.close(); open = null; onclose?.(); },
    draw: (box, i, which) => which === 'page' ? crop(box, rec, doc, r.rows[i].bar, r.rows[i].hand) : drawBar(box, doc, r.rows[i].bar, { ...r.rows[i][which === 'old' ? 'old' : 'now'], ...(which === 'old' ? {} : { [r.rows[i].hand === 'right' ? 'left' : 'right']: r.rows[i].old[r.rows[i].hand === 'right' ? 'left' : 'right'] }) }, r.rows[i].hand) });
  if (!want.length) return view.show({ said: 'No part of this sheet is marked as unsure. If a note is wrong, open Edit sheet, choose the note and press Fix it.', rows: [], left: 0, claude: false });
  if (!rec.pages.length) return view.show({ said: 'There is no picture or PDF of this sheet to read again. Choose the file again, or change the notes yourself in Edit sheet.', rows: [], left: want.length, claude: false });
  const many = new Set(want.map(w => w.bar)).size; view.busy(many === 1 ? 'Reading 1 bar again…' : `Reading ${many} bars again…`, 0.02);
  try {
    const file = await pages.file().catch(e => { console.error(e); return null; }), off = file?.doc.bars.length === doc.bars.length ? [...new Set(want.map(w => w.bar + 1))].filter(b => file.cut.includes(b)) : []; if (shut) return; want = want.filter(w => !off.includes(w.bar + 1));
    const gone = off.length === 1 ? ` Bar ${off[0]} runs off the page in this PDF, so its last notes can’t be read. Add them in Edit sheet.` : off.length ? ` Bars ${off.join(', ')} run off the page in this PDF, so their last notes can’t be read. Add them in Edit sheet.` : '';
    if (!want.length) { r = { doc, rows: [], left: off.length }; return view.show({ said: gone.trim(), rows: [], left: off.length, claude: false }); }
    const got = await Reread.run({ doc, want, chosen, file: file?.doc, exact: !!rec.exact, page: i => pages.page(i), ask: image => pool.ask(image), signal: stop.signal, told: (n, all, list) => stop.signal.aborted || view.busy(`Reading bar ${list[0] + 1} again, ${n + 1} of ${all}…`, 0.12 + 0.86 * n / all) }); if (shut) return; r = got;
    const n = new Set(r.rows.map(w => w.bar)).size, sure = want.length - r.left - r.rows.length; tell();
    view.show({ said: (got.stopped ? 'Stopped early. ' : '') + (n === 1 ? '1 bar changed. Compare it with your sheet and keep the one that is right.' : n ? `${n} bars changed. Compare them with your sheet and keep the ones that are right.` : !r.left && !chosen ? 'Nothing had to change. Every bar read the same again, so the marks are gone.' : sure > 0 && !chosen ? 'No bar had to change. Some read the same again, so their marks are gone.' : 'Nothing changed: the new readings don’t agree. Choose the right one yourself.') + gone,
      rows: r.rows.map((w, id) => ({ id, bar: w.bar + 1, hand: w.hand, keep: true, page: true, why: '' })), left: new Set(want.filter(w => Reread.unsure({ ...r.doc, bars: [r.doc.bars[w.bar]] }).some(q => q.hand === w.hand)).map(w => w.bar)).size, claude: !!onclaude && r.left > 0, rest: !!onrest && r.left > 0 });
  } catch (e) { if (shut || e.closed) return; console.error(e); r = null; view.show({ said: e.reader ? STOPPED : 'These bars couldn’t be read again. Nothing was changed.', rows: [], left: want.length, claude: !!onclaude }); }
}
// Reads single bars for the one by one screen (js/checking.js). The note reader stays ready between bars. look() gives every reading of that bar and hand.
function looker(rec) {
  let pages = null, pool = null, file = null, waiting = null;
  return {
    async look(doc, spot, signal, told) {
      if (!rec.pages.length) return []; waiting = told; pages ||= pagesOf(rec); pool ||= readers(() => waiting?.()); file ||= pages.file().catch(e => { console.error(e); return null; }); const f = await file; if (signal.aborted) return [];
      const r = await Reread.run({ doc, want: [spot], chosen: true, file: f?.doc, exact: !!rec.exact, page: i => pages.page(i), ask: image => pool.ask(image), signal }), b = r.rows[0]?.now; return [...(b ? [b] : []), ...(r.readings?.get(spot.bar + spot.hand) || [])];
    },
    close() { pool?.close(); pages?.close(); pool = pages = null; },
  };
}
globalThis.FixParts = { run, looker };
}
