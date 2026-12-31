// Claude's second look: pictures of the bars the app is unsure of go to the learner's own Claude, only after they ask for it on the sheet screen.
// Claude is not shown what the app read. What both read the same is no longer in doubt. Where they differ the note keeps its mark, and Claude's
// bar is only used when the app's bar didn't add up and Claude's does.
{
const STEPS = 'CDEFGAB', HALF = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, SPACE = 24, AT_ONCE = 4, MOST = 48, HANDS = ['right', 'left'], near = (a, b) => Math.abs(a - b) < 0.02;
async function ready() { try { const sample = await globalThis.claude?.use?.('sample'); return sample && (await sample.limits())?.images ? sample : null; } catch { return null; } }
const staffNotes = clef => { const m = /^clef_([GFC])(\d)/.exec(clef || '') || [0, 'G', 2], base = { G: 4 * 7 + 4, F: 3 * 7 + 3, C: 4 * 7 }[m[1]] + (/8va/.test(clef) ? 7 : /8vb/.test(clef) ? -7 : 0) - (m[2] - 1) * 2; return Array.from({ length: 5 }, (_, i) => STEPS[(base + i * 2) % 7] + Math.floor((base + i * 2) / 7)); };

// The bars worth asking about, each with its picture. places: from js/picture-song.js; views: for each line of music { img, right, left } (js/staves.js).
async function pictures(raw, places, views) {
  const doubt = new Set(raw.notes.filter(n => n.unsure).map(n => n.bar)), out = []; places.forEach((p, i) => { if (p.weak.right || p.weak.left) doubt.add(i + 1); });
  for (const bar of [...doubt].sort((a, b) => a - b).slice(0, MOST)) { const p = places[bar - 1], own = p && views[p.line], under = p && views[p.below], v = own && { ...own, left: own.left || (under?.img === own.img ? under.right : null) }; if (v && !v.left) p.clef.left = undefined; if (!v || p.x0 === null || p.x1 === null || p.x1 - p.x0 < 2 * v.right.u) continue;
    out.push({ bar, size: p.size, clef: p.clef, weak: p.weak, picture: await crop(v, p.x0, p.x1) }); }
  return out;
}
function crop({ img, right, left }, x0, x1) {
  const u = right.u, a = Math.max(0, Math.round(x0 - u)), b = Math.min(img.w, Math.round(x1 + u)), mid = (a + b) / 2, top = Math.max(0, Math.round(right.y(mid) - 8 * u)), low = Math.min(img.h, Math.round((left || right).y(mid) + 8 * u)), w = b - a, h = low - top;
  const small = document.createElement('canvas'); small.width = w; small.height = h; const g = small.getContext('2d'), d = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = img.d[(top + y) * img.w + a + x]; d.data[i + 3] = 255; } g.putImageData(d, 0, 0);
  const k = Math.min(SPACE / u, 1500 / w, 1200 / h), big = document.createElement('canvas'); big.width = Math.round(w * k); big.height = Math.round(h * k); const c = big.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(small, 0, 0, big.width, big.height);
  return new Promise(ok => big.toBlob(ok, 'image/jpeg', 0.9));
}

const keyWords = k => !k ? 'no sharps or flats' : `${Math.abs(k)} ${k > 0 ? 'sharp' : 'flat'}${Math.abs(k) > 1 ? 's' : ''} (${(k > 0 ? 'FCGDAEB' : 'BEADGCF').slice(0, Math.abs(k)).split('').join(', ')})`;
function prompt(looks, key) {
  return [`Each of the ${looks.length} pictures shows one bar of printed piano music, enlarged from a blurry sheet. Read the notes in each bar exactly.`,
    `Key signature: ${keyWords(key)}.`,
    ...looks.map((l, i) => `Picture ${i + 1}: bar ${l.bar}, ${l.size} quarter-note beats long. ${HANDS.filter(h => l.clef[h]).map((h, j, all) => `${all.length < 2 ? 'The staff' : j ? 'The lower staff (left hand)' : 'The upper staff (right hand)'} has the lines ${staffNotes(l.clef[h]).join(', ')} from the bottom up`).join('. ')}, unless the picture shows another clef.`),
    'For each note find the line or space its head is on, count ledger lines one by one, then use the key signature, any sign before the note, and signs earlier in the same bar. Give the note that sounds, such as F#4 or Bb3 (C4 is middle C).',
    'List each hand from left to right as [length in quarter-note beats, notes]. A chord is one entry with its notes separated by spaces. A rest has "" as notes. Put ~ before a note that is only held over from an earlier note by a tie. The lengths of a hand must add up to the bar. Notes of a second voice go in right2 or left2 with their own rests. Leave a hand out if you can’t read it.',
    'Reply with JSON only: {"bars":[{"picture":1,"right":[[1,"D4 F#4"],[0.5,""]],"left":[[4,"~G2 D3"]]}]}'].join('\n');
}
// One hand of one bar as Claude gave it: notes with their start, or null when it can't be used.
function events(list, size) {
  if (!Array.isArray(list) || !list.length || list.length > 64) return null; let t = 0; const out = [];
  for (const e of list) { if (!Array.isArray(e) || !Number.isFinite(e[0]) || e[0] <= 0 || typeof (e[1] ?? '') !== 'string' || (e[1] || '').length > 90) return null;
    for (const w of (e[1] || '').trim().split(/\s+/).filter(Boolean)) { const m = /^(~?)([A-G])(##|bb|#|b|♯|♭)?(\d)$/.exec(w); if (!m) return null; const alter = { '#': 1, '♯': 1, '##': 2, b: -1, '♭': -1, bb: -2 }[m[3]] || 0; out.push({ t, d: e[0], held: !!m[1], midi: 12 * (+m[4] + 1) + HALF[m[2]] + alter, typed: { step: m[2], alter, octave: +m[4] } }); }
    t += e[0]; }
  return Math.abs(t - size) < 0.03 ? out : null;
}
// What the two readings say together. Changes `notes` (a copy of raw.notes) and gives { same, used } for the count at the end.
function compare(notes, bars, look, answer) {
  const start = [0]; for (const b of bars) start.push(start.at(-1) + b); const from = start[look.bar - 1], r = { same: 0, used: 0 };
  for (const hand of HANDS) {
    if (!look.clef[hand]) continue; const one = events(answer?.[hand], look.size), two = answer?.[hand + '2']?.length ? events(answer[hand + '2'], look.size) : []; if (!one || !two) continue; const theirs = [...one, ...two];
    const mine = notes.filter(n => n.hand === hand && n.bar === look.bar), over = notes.filter(n => n.hand === hand && n.bar < look.bar && start[n.bar - 1] + n.t + n.d > from + 0.02), end = n => Math.min(n.d, look.size - n.t);
    const hits = new Map(); for (const c of theirs) { const n = mine.find(n => n.midi === c.midi && near(n.t, c.t) && near(end(n), c.d)); if (n) hits.set(n, c); }
    const met = new Set(hits.values()), extra = theirs.filter(c => !met.has(c) && !(c.held && over.some(o => o.midi === c.midi)));
    for (const [n, c] of hits) if (n.unsure && (!look.weak[hand] || near(n.d, c.d))) { delete n.unsure; r.same++; }
    if (!extra.length && hits.size === mine.length) continue;
    if (look.weak[hand] && !over.length) { // the app's own bar had to be mended or didn't add up
      for (const n of mine) if (!hits.has(n)) notes.splice(notes.indexOf(n), 1); for (const c of extra) { notes.push({ hand, midi: c.midi, bar: look.bar, t: Math.round(c.t * 960) / 960, d: Math.round(c.d * 960) / 960, typed: c.typed, unsure: true }); r.used++; }
    } else for (const n of mine) if (!hits.has(n)) n.unsure = true;
  }
  return r;
}
// looks: from pictures(). told(done, all) after each answer. Gives { notes, same, used, seen }, or throws what Claude's side threw when nothing was answered.
async function run(raw, looks, told, signal) {
  const sample = await ready(); if (!sample) throw Object.assign(new Error('Claude can’t be asked here.'), { code: 'not_granted' });
  const notes = structuredClone(raw.notes), bars = sizes(raw), total = { notes, same: 0, used: 0, seen: 0 }; let failed = null;
  for (let i = 0; i < looks.length; i += AT_ONCE) {
    const some = looks.slice(i, i + AT_ONCE); let got = null;
    try { got = await sample.json(prompt(some, raw.key || 0), { images: some.map(l => l.picture), signal, cache: true }); } catch (e) { failed = e; if (e?.name === 'AbortError' || ['not_granted', 'rate_limited'].includes(e?.code)) break; }
    for (const [k, l] of some.entries()) { const a = Array.isArray(got?.bars) && got.bars.find(b => b?.picture === k + 1); if (!a) continue; const r = compare(notes, bars, l, a); total.same += r.same; total.used += r.used; total.seen++; }
    told?.(Math.min(looks.length, i + AT_ONCE), looks.length);
  }
  if (!total.seen && failed) throw failed; total.stopped = !!failed && total.seen < looks.length; return total;
}
const sizes = raw => Array.from({ length: raw.bars }, (_, i) => raw.meter.findLast(m => m[0] <= i + 1)[1]);
globalThis.SecondLook = { ready, pictures, prompt, events, compare, run, sizes };
}
