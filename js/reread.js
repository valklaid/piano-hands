// Reads chosen bars of a sheet again, without touching the others. Each bar is read several times: with its whole line, enlarged on its own,
// and enlarged with the bars beside it. A new reading only counts when at least two readings agree and its beats add up.
// Bars are counted from 0, in a sheet as js/score-edit.js keeps it. Nothing is changed here: run() says what it would change.
{
const HANDS = ['right', 'left'], TOGETHER = 3, grid = t => Math.round(t * 960), median = l => l.slice().sort((a, b) => a - b)[l.length >> 1];
const events = (bar, hand) => bar[hand].flatMap((v, voice) => { let t = 0; return v.flatMap(e => { const at = t; t += e.d; return e.notes.map(n => ({ n, e, voice, t: at, d: e.d })); }); });
const full = (bar, hand) => bar[hand].reduce((most, v) => Math.max(most, v.reduce((t, e) => t + e.d, 0)), 0);
const fits = (bar, hand, size = bar.size) => !bar[hand].length || Math.abs(full(bar, hand) - size) < 2e-3 && (bar[hand][0] || []).reduce((t, e) => t + e.d, 0) > size - 2e-3;
const word = x => `${grid(x.t)}:${x.n.midi}:${grid(x.d)}`, sign = (bar, hand) => events(bar, hand).map(word).sort().join(' ');
const doubt = (doc, i, hand) => events(doc.bars[i], hand).some(x => x.n.unsure) || !fits(doc.bars[i], hand);
// The bars worth reading again: [{ bar, hand }]. first: the sheet as it was read; what the learner has changed since is left out.
function unsure(doc, first) {
  const out = []; const mine = first && first !== doc ? changed(doc, first) : null;
  doc.bars.forEach((_, bar) => { for (const hand of HANDS) if (doubt(doc, bar, hand) && !mine?.has(bar + hand)) out.push({ bar, hand }); }); return out;
}
// Which bars differ from the sheet as it was read. When bars were added or taken out, the start and the end are lined up; everything between counts as changed.
function changed(doc, first) {
  const a = doc.bars, b = first.bars, whole = q => HANDS.map(h => sign(q, h)).join('|'), out = new Set(), off = a.length - b.length; let head = 0, tail = 0;
  if (off) { while (head < Math.min(a.length, b.length) && whole(a[head]) === whole(b[head])) head++; while (tail < Math.min(a.length, b.length) - head && whole(a.at(-1 - tail)) === whole(b.at(-1 - tail))) tail++; }
  a.forEach((q, i) => { const was = !off ? b[i] : i < head ? b[i] : i >= a.length - tail ? b[i - off] : null; for (const h of HANDS) if (!was || sign(q, h) !== sign(was, h)) out.add(i + h); }); return out;
}

/* ---------- pictures ---------- */
// A new small picture: the start of the line (clef and key) followed by the chosen stretch, straightened. Gives { img, staff, back }, back(x, y) on the page.
function stretch(img, staff, { x0, x1, head, above, below, spare }) {
  const u = staff.u, tall = Math.round(13 * u), a = Math.max(0, Math.round(staff.x0 - u)), h = Math.max(0, Math.round(head) - a), from = Math.round(x0), w = Math.max(1, Math.round(x1) - from), join = h ? Math.round(u * 0.6) : 0, W = h + join + w, size = spare ? Math.max(Math.round(1.3 * W), Math.round(spare * u)) : 0, H = tall * 2 + 1, d = new Uint8Array(W * H).fill(255);
  const src = x => x < h ? a + x : from + x - h - join;
  for (let x = 0; x < W; x++) {
    const blank = x >= h && x < h + join, sx = blank ? a + Math.max(0, h - 1) : src(x); if (sx < 0 || sx >= img.w) continue; const mid = staff.y(sx);
    for (let y = 0; y < H; y++) { const off = y - tall; if (off < -above || off > below || blank && Math.abs(off) > 2.4 * u) continue; const sy = mid + off, y0 = Math.floor(sy), f = sy - y0; if (y0 < 0 || y0 + 1 >= img.h) continue; d[y * W + x] = img.d[y0 * img.w + sx] * (1 - f) + img.d[(y0 + 1) * img.w + sx] * f; }
  }
  return { img: { w: W, h: H, d }, staff: { u, x0: h ? Math.max(0, staff.x0 - a) : 0, x1: W - 1, y: () => tall }, wide: size, start: h + join, back: (x, y) => { const sx = src(Math.max(0, Math.min(W - 1, x))); return [sx, staff.y(sx) + y - tall]; } };
}
// wide: leave room on the right as if the staff were this wide, so its notes come out smaller
const image = (img, staves, s, wide) => { const c = Staves.cut(img, staves, s, wide); return { data: c.data, strip: Staves.strip(img, s, c), toPage: c.toPage }; };
// Tokens of one staff as js/picture-song.js wants them, with places on the page.
async function readStaff(ask, img, staves, s, back, page, wide) {
  const { toPage, ...send } = image(img, staves, s, wide), tokens = await ask(send); for (const t of tokens) if (t.xy) t.xy = [...(back ? back(t.xy[0], t.xy[1]) : t.xy.slice(0, 2)), page];
  return { tokens, page: (x, y) => { const p = toPage(x, y); return [...(back ? back(...p) : p), page]; } };
}
// A line of music as a sheet of its own, with what the reader made of its bars.
function made(right, left, size, key) {
  const lift = q => q && q.tokens, song = PictureSong.song([{ right: lift(right), left: lift(left) || null, page: { right: right.page, left: left?.page } }], { size, bpm: 100 }); if (!song.notes.length) return null;
  const raw = MusicXML.build(structuredClone(song)); if (key !== undefined) raw.key = key; return { doc: ScoreEdit.open(raw), places: song.places };
}

/* ---------- choosing between readings ---------- */
// now: the bar as it is, seen: the same bar in each new reading (or null). exact: the notes came from the file itself. chosen: the learner says this bar is wrong.
// tiny: the lines are less than 5 pixels apart, where an enlarged reading is no better than the first. Gives { say: 'same' | 'new' | 'none', bar, sure }.
// The rules come from 198 doubtful bars in 20 pieces with known answers: two readings that agree are right more often than not only where the bar is broken or
// the learner says so; elsewhere it takes three. Otherwise only doubtful chords change, when the rhythm is the same and every reading agrees.
// Where the ink itself speaks against a note (js/heads.js), reading it again the same way proves nothing: that reader makes the same slip each time.
// Such a mark only goes when a reading that has the note was not spoken against. Other marks are only the reader's hesitation, and agreement settles that.
const against = (notes, hand, seen) => { const ink = l => l.filter(x => x.n.unsure === 'ink').map(word), told = seen.map(b => [new Set(events(b, hand).map(word)), new Set(ink(events(b, hand)))]), out = new Set(); for (const w of [...new Set([...ink(notes), ...told.flatMap(t => [...t[1]])])]) if (!told.some(([all, bad]) => all.has(w) && !bad.has(w))) out.add(w); return out; };
function choose(now, hand, seen, rules) { const r = pickReading(now, hand, seen, rules), bad = against(events(now, hand), hand, seen.filter(Boolean)); return bad.size ? { ...r, sure: new Set([...r.sure].filter(w => !bad.has(w))) } : r; }
function pickReading(now, hand, seen, { exact = false, chosen = false, tiny = false } = {}) {
  const good = seen.filter(b => b && fits(b, hand, now.size) && events(b, hand).length), mine = sign(now, hand), whole = fits(now, hand), notes = events(now, hand), votes = new Map();
  for (const b of good) { const k = sign(b, hand); votes.set(k, [...(votes.get(k) || []), b]); }
  const [best, next] = [...votes].sort((a, b) => b[1].length - a[1].length), same = votes.get(mine)?.length || 0, others = best?.[1].length || 0;
  if (whole && same >= (tiny ? 3 : 1) && same > good.length - same) return { say: 'same', sure: new Set(notes.map(word)) };
  if (best && best[0] !== mine && others > 1 && next?.[1].length !== others && others > same && (!whole || !tiny && !exact && others > 2 || chosen && !tiny && !(exact && !notes.some(x => x.n.unsure)))) {
    const list = best[1], sure = new Set(list.flatMap(b => events(b, hand).filter(x => !x.n.unsure).map(word))); return { say: 'new', bar: list.find(b => !events(b, hand).some(x => x.n.unsure)) || list[0], sure, votes: others };
  }
  if (!whole || tiny || good.length < 2) return { say: 'none', sure: new Set() };
  const slot = x => `${grid(x.t)}/${grid(x.d)}`, slots = b => [...new Set(events(b, hand).map(slot))].sort().join(' '), alike = good.filter(b => slots(b) === slots(now)), sure = new Set(); let changed = 0;
  for (const x of notes) if (good.every(b => events(b, hand).some(y => word(y) === word(x)))) sure.add(word(x));
  if (alike.length < 2 || alike.length < good.length || exact) return { say: 'none', sure };
  const chord = (b, k) => events(b, hand).filter(x => slot(x) === k), bar = { ...now, [hand]: now[hand].map(v => { let t = 0; return v.map(e => {
    const k = slot({ t, d: e.d }); t += e.d; if (!e.notes.some(n => n.unsure) || now[hand].length > 1 && chord(now, k).length !== e.notes.length) return e; const all = alike.map(b => chord(b, k)), pitches = l => l.map(x => x.n.midi).sort().join(); if (all.some(l => pitches(l) !== pitches(all[0])) || pitches(chord(now, k)) === pitches(all[0])) return e;
    changed++; for (const x of all[0]) sure.add(word(x)); return { ...e, notes: all[0].map(x => ({ ...x.n })) }; }); }) };
  return changed ? { say: 'new', bar, sure: new Set([...sure, ...notes.filter(x => !x.n.unsure).map(word)]), votes: alike.length } : { say: 'none', sure };
}
// The sheet with one hand of one bar replaced. Fingers, marks and ties stay where the note stays.
function put(doc, i, hand, bar, sure) {
  const old = events(doc.bars[i], hand), size = doc.bars[i].size, near = (x, y) => x.n.midi === y.n.midi && Math.abs(x.t - y.t) < 0.02; let t;
  const voices = bar[hand].map((v, voice) => { t = 0; return v.map(e => { const at = t; t += e.d; const last = at + e.d > size - 2e-3, was = old.find(y => Math.abs(y.t - at) < 0.02 && Math.abs(y.d - e.d) < 0.02); return { ...(was ? { ...(was.e.acc ? { acc: true } : {}), ...(was.e.stac ? { stac: true } : {}) } : {}), d: e.d, ...(e.skip ? { skip: true } : {}), notes: e.notes.map(n => {
    const x = { n, t: at, d: e.d }, o = old.find(y => near(x, y)), held = last ? old.some(y => y.n.midi === n.midi && y.n.tie && y.t + y.d > size - 2e-3) : !!n.tie, { unsure, tie, ...rest } = n; return { ...(o ? o.n : {}), ...rest, ...(o?.n.marked ? { finger: o.n.finger, marked: true } : {}), ...(held ? { tie: true } : { tie: undefined }), ...(sure.has(word(x)) ? { unsure: undefined } : { unsure: n.unsure || true }) };
  }) }; }); });
  for (const e of voices.flat()) for (const n of e.notes) for (const k of ['tie', 'unsure']) if (n[k] === undefined) delete n[k];
  return { ...doc, bars: doc.bars.map((b, k) => k === i ? { ...b, [hand]: voices } : b) };
}
const calm = (doc, i, hand, sure) => ({ ...doc, bars: doc.bars.map((b, k) => { if (k !== i) return b; return { ...b, [hand]: b[hand].map(v => { let t = 0; return v.map(e => { const at = t; t += e.d; return e.notes.some(n => n.unsure && sure.has(word({ n, t: at, d: e.d }))) ? { ...e, notes: e.notes.map(n => { if (!n.unsure || !sure.has(word({ n, t: at, d: e.d }))) return n; const { unsure, ...rest } = n; return rest; }) } : e; }); }) }; }) });

/* ---------- reading ---------- */
// Bars that stand beside each other are read together, a few at a time.
function groups(doc, want, where) {
  const bars = [...new Set(want.map(w => w.bar))].sort((a, b) => a - b), out = []; for (const b of bars) { const l = out.at(-1), p = where(b); if (l && b === l.at(-1) + 1 && l.length < TOGETHER && doc.bars[b].size === doc.bars[l[0]].size && p !== null && p === where(l[0])) l.push(b); else out.push([b]); } return out;
}
// doc: the sheet. want: [{ bar, hand }]. page(i): the picture of page i as { img, k }, k: its pixels for each pixel the notes' places count in. ask(image): the note reader.
// chosen: the learner picked these bars. file: the same sheet read again from the file itself (a doc), when there is one. Gives { doc, rows: [{ bar, hand, old, now }], checked, left }.
async function run({ doc, want, page, ask, file = null, exact = false, chosen = false, told, signal, debug }) {
  const stop = () => signal?.aborted, start = doc, rows = [], done = new Set(), readings = new Map(); let out = doc;
  const settle = (w, r) => { if (r.say === 'new') { out = put(out, w.bar, w.hand, r.bar, r.sure); rows.push({ ...w, old: start.bars[w.bar], now: out.bars[w.bar], votes: r.votes }); done.add(w); } else { if (r.sure.size) out = calm(out, w.bar, w.hand, r.sure); if (r.say === 'same') done.add(w); } };
  // First the file: when the app reads files better than it did, its bar is simply taken over.
  if (file && file.bars.length === doc.bars.length) for (const w of want) { const b = file.bars[w.bar], all = events(b, w.hand); if (!all.length || !fits(b, w.hand, doc.bars[w.bar].size) || all.some(x => x.n.unsure)) continue; settle(w, sign(b, w.hand) === sign(doc.bars[w.bar], w.hand) ? { say: 'same', sure: new Set(all.map(word)) } : { say: 'new', bar: b, sure: new Set(all.map(word)), votes: 0 }); }
  const rest = want.filter(w => !done.has(w)), spots = i => HANDS.flatMap(h => doc.bars[i] ? events(doc.bars[i], h).filter(x => x.n.at).map(x => ({ hand: h, at: x.n.at })) : []);
  const sheets = new Map(), pageOf = async i => { if (!sheets.has(i)) { if (sheets.size > 1) sheets.delete(sheets.keys().next().value); const got = await page(i); if (!got) return null; const p = Staves.find(got.img); sheets.set(i, { p, k: got.k, lines: Staves.systems(p) }); } return sheets.get(i); };
  // Which line of music a bar stands on: found by where its notes were read.
  const line = async i => { const l = spots(i); if (!l.length) return null; const n = median(l.map(s => s.at[2])), q = await pageOf(n); if (!q || !q.lines.length) return null; const here = l.filter(s => s.at[2] === n), far = (s, y, x) => Math.max(0, Math.abs(s.y(x) - y) / s.u - 2);
    const cost = q.lines.map(sys => here.reduce((t, { hand, at }) => { const x = at[0] * q.k, y = at[1] * q.k; return t + Math.min(...(sys.left ? [sys[hand]] : [sys.right]).map(s => far(s, y, x))); }, 0) / here.length), at = cost.indexOf(Math.min(...cost)); return cost[at] < 9 ? { page: n, q, at, sys: q.lines[at] } : null; };
  const found = new Map(); for (const w of rest) for (const i of [w.bar - 1, w.bar, w.bar + 1]) if (!found.has(i) && doc.bars[i]) { found.set(i, await line(i)); if (stop()) return { doc: start, rows: [], checked: 0, left: want.length, stopped: true }; }
  const id = i => found.get(i) ? `${found.get(i).page}/${found.get(i).at}` : null, lines = new Map(), list = groups(doc, rest, id); let n = 0;
  for (const bars of list) {
    told?.(n++, list.length, bars); if (stop()) break; const spot = found.get(bars[0]); if (!spot) continue; const { page: pg, sys } = spot, { p, k } = await pageOf(pg), size = doc.bars[bars[0]].size, hands = sys.left ? HANDS : ['right'], key = `${pg}/${spot.at}`, rules = { exact, chosen, tiny: sys.right.u < 5 };
    const xs = i => spots(i).filter(s => s.at[2] === pg).map(s => s.at[0] * k), u = sys.right.u, seen = new Map(bars.flatMap(b => HANDS.map(h => [b + h, []])));
    const both = async (cutter, back) => { const got = {}; await Promise.all(hands.map(async h => { if (stop()) return; const c = cutter(h); got[h] = await readStaff(ask, c.img, c.staves, c.staff, c.back && ((x, y) => c.back(x, y)), pg, c.wide); })); return stop() ? null : got; };
    const toDoc = b => { for (const h of HANDS) for (const x of events(b, h)) if (x.n.at) x.n.at = [Math.round(x.n.at[0] / k), Math.round(x.n.at[1] / k), pg]; return b; };
    // 1. the whole line, once for all of its bars
    if (!lines.has(key)) { const got = await both(h => ({ img: p.img, staves: p.staves, staff: sys[h] })); lines.set(key, got && made(got.right, got.left, size, doc.key)); } if (stop()) break; const whole = lines.get(key);
    const inLine = i => { const x = xs(i); if (!whole || !x.length) return -1; const m = median(x); return whole.places.findIndex(q => m >= (q.x0 ?? 0) - u * 0.5 && (q.x1 === null || m < q.x1 + u * 0.3)); };
    for (const b of bars) { const at = inLine(b); if (at >= 0) for (const h of HANDS) { const q = whole.doc.bars[at]; if (exact || sign(q, h) !== sign(start.bars[b], h)) seen.get(b + h).push(toDoc(structuredClone(q))); } } // for a picture this is mostly the reading the sheet came from, which can't confirm itself
    // 2. enlarged on their own, and 3. with the bars beside them
    const first = xs(bars[0]), last = xs(bars.at(-1)); if (!first.length || !last.length) continue; const edge = (i, side) => { const at = inLine(i), q = whole?.places[at]; return q ? side ? q.x1 : q.x0 : null; };
    const before = found.get(bars[0] - 1) && id(bars[0] - 1) === key ? xs(bars[0] - 1) : [], after = found.get(bars.at(-1) + 1) && id(bars.at(-1) + 1) === key ? xs(bars.at(-1) + 1) : [];
    const from = edge(bars[0], 0) || (before.length ? (Math.max(...before) + Math.min(...first) + u) / 2 : 0), to = edge(bars.at(-1), 1) ?? (after.length ? (Math.max(...last) + u + Math.min(...after)) / 2 : sys.right.x1);
    const opening = from < sys.right.x0 + u * 3, start0 = opening ? null : lineHead(whole, sys, u, spots, k); if (!opening && !start0) continue;
    const limit = (s, dir) => { const i = p.staves.indexOf(s), o = p.staves[i + dir], x = (s.x0 + s.x1) / 2; return o ? Math.max(3 * s.u, Math.min(13 * s.u, Math.abs(o.y(x) - s.y(x)) - 2.6 * o.u)) : 13 * s.u; };
    const shots = [{ x0: from - u * 0.2, x1: to + u * 0.7, skip: 0, n: bars.length }];
    if (before.length || after.length) { const a = before.length ? edge(bars[0] - 1, 0) : null, z = after.length ? edge(bars.at(-1) + 1, 1) : null, b0 = a && a > sys.right.x0 + 3 * u ? a : null; if (b0 || z) shots.push({ x0: (b0 || from) - u * 0.2, x1: (z || to) + u * 0.7, skip: b0 ? 1 : 0, n: bars.length + (b0 ? 1 : 0) + (z ? 1 : 0) }); }
    shots.push({ x0: from - u * 0.4, x1: to + u * 0.7, skip: 0, n: bars.length, wide: 78 }, { x0: from - u * 0.1, x1: to + u * 0.5, skip: 0, n: bars.length, wide: 95, spare: true });
    const open = () => rest.some(w => bars.includes(w.bar) && choose(start.bars[w.bar], w.hand, seen.get(w.bar + w.hand), rules).say === 'none');
    let lost = 0; for (const s of shots) {
      if (s.spare && !lost) break; // one more only when a reading came to nothing
      if (s.wide && !debug && !open()) break; // a third look, a little smaller, only where the first two didn't settle it
      const cutter = h => { const staff = sys[h], c = stretch(p.img, staff, { x0: opening && !s.skip ? staff.x0 - u : s.x0, x1: Math.min(p.img.w - 1, s.x1), head: opening && !s.skip ? 0 : start0 || staff.x0 + u * 8, above: limit(staff, -1), below: limit(staff, 1) }); return { img: c.img, staves: [c.staff], staff: c.staff, back: c.back, wide: c.wide }; };
      const got = await both(cutter); if (!got) break; const m = made(got.right, got.left, size, doc.key); const mine = m && pickBars(m, bars, s, xs, u, size); if (debug) for (const w of rest) if (bars.includes(w.bar)) debug(w, mine?.[bars.indexOf(w.bar)] ? structuredClone(mine[bars.indexOf(w.bar)]) : null, s.spare ? 'spare' : s.wide ? 'small' : s.skip || s.n > bars.length ? 'wide' : 'own'); if (!mine?.some(Boolean)) { lost++; continue; } bars.forEach((b, j) => { if (mine[j]) for (const h of HANDS) seen.get(b + h).push(toDoc(structuredClone(mine[j]))); });
    }
    if (stop()) break;
    for (const w of rest) if (bars.includes(w.bar)) debug?.(w, seen.get(w.bar + w.hand), 'all'), readings.set(w.bar + w.hand, seen.get(w.bar + w.hand)), settle(w, choose(start.bars[w.bar], w.hand, seen.get(w.bar + w.hand), rules));
  }
  rows.sort((a, b) => a.bar - b.bar || HANDS.indexOf(a.hand) - HANDS.indexOf(b.hand)); return { doc: out, rows, readings, checked: done.size, left: want.filter(w => doubt(out, w.bar, w.hand)).length, stopped: !!stop() };
}
// Which bars of a new reading are the asked ones. Often there is one too many: an empty one made of the signs at the start, or a piece of the next bar at the edge.
// Then the place of the notes on the page tells: a bar counts when all of its notes stand within the old bar. Otherwise that reading is left out for that bar.
function pickBars(m, bars, shot, xs, u, size) {
  const all = m.doc.bars; if (all.length === shot.n) return bars.map((_, j) => all[j + shot.skip]); const at = all.map(b => HANDS.flatMap(h => events(b, h)).filter(x => Number.isFinite(x.n.at?.[0])).map(x => x.n.at[0]));
  return bars.map(i => { const old = xs(i), a = Math.min(...old) - u * 1.5, z = Math.max(...old) + u * 1.5, hit = at.flatMap((l, j) => l.some(x => x >= a && x <= z) ? [j] : []); return hit.length === 1 && at[hit[0]].every(x => x >= a && x <= z) && at[hit[0]].length * 2 >= old.length && Math.abs(all[hit[0]].size - size) < 2e-3 ? all[hit[0]] : null; });
}
// Where the clef and key at the start of a line end: just before its first note.
function lineHead(whole, sys, u) {
  const first = whole ? Math.min(...HANDS.flatMap(h => events(whole.doc.bars[0], h)).filter(x => x.n.at).map(x => x.n.at[0])) : Infinity, least = sys.right.x0 + u * 3.4; return Number.isFinite(first) ? Math.max(least, Math.min(first - u * 1.1, sys.right.x0 + u * 14)) : null;
}
// The learner has chosen a reading of a bar, or says that the bar is right as it is: its marks go.
const all = (bar, hand) => new Set(events(bar, hand).map(word)), take = (doc, i, hand, bar) => put(doc, i, hand, bar, all(bar, hand)), keep = (doc, i, hand) => calm(doc, i, hand, all(doc.bars[i], hand));
globalThis.Reread = { pickBars, unsure, changed, choose, put, take, keep, stretch, run, events };
}
