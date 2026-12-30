// Turns the symbols read from each staff into bars of notes, and marks everything that may be wrong.
// A note is "unsure" when the reader hesitated, or when its bar has the wrong number of beats.
{
const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, LIFT = { '#': 1, '##': 2, b: -1, bb: -2 }, SURE = 0.8;
const grid = t => Math.round(t * 960) / 960;
// "note_8." and friends: 4 is one beat, dots add half again, 12 is an eighth triplet. Grace notes last no time.
function beats(r) {
  if (/^rest_\d+m$/.test(r)) return 4; const m = /_(\d+)(G?)(\.*)$/.exec(r); if (!m || m[2]) return 0; const n = +m[1] || 1;
  return 4 / n * (2 - 0.5 ** m[3].length);
}
// Symbols of one staff, split at bar lines: [{ groups: [{ d, notes, slur }], time, beats }]
function bars(tokens, page) {
  const out = []; const key = tokens.find(t => /^keySig/.test(t.r)), sharps = key ? +key.r.split('_')[1] : 0; let bar = { groups: [], time: 0, grace: 0 }, join = false, oct = 0, clef = 0, first = null;
  const usual = p => { const order = 'FCGDAEB', i = order.indexOf(p); return sharps > 0 ? (i < sharps ? 1 : 0) : sharps < 0 ? (6 - i < -sharps ? -1 : 0) : 0; };
  for (const t of tokens) {
    if (t.r === 'chord') { join = true; continue; }
    if (/^volta/.test(t.r)) { first = t.r === 'voltaStart' ? out.length : null; join = false; continue; }
    if (/barline|repeat/.test(t.r)) { if (bar.groups.length) { out.push(bar); bar = { groups: [], time: 0, grace: 0 }; } join = false; if (/repeatStart/.test(t.r) && out.length) out.at(-1).repeat = true; if (/repeatEnd/.test(t.r)) { if (out.length) out.at(-1).repeat = true; if (first !== null) for (const b of out.slice(first)) b.drop = true; first = null; } continue; }
    if (/^clef/.test(t.r)) { clef = /8vb/.test(t.r) ? -12 : /8va/.test(t.r) ? 12 : 0; out.clef ||= t.r; bar.clef = t.r; join = false; continue; }
    if (/^octaveShift/.test(t.r)) { oct = /Stop/.test(t.r) ? 0 : /8vb/.test(t.r) ? -12 : 12; join = false; continue; }
    if (/^timeSig/.test(t.r)) { bar.time = +t.r.split('/')[1]; join = false; continue; }
    if (!/^(note|rest)_/.test(t.r)) { join = false; continue; }
    const d = beats(t.r), whole = /^rest_(0|\d+m)/.test(t.r); if (!d) { bar.grace++; join = false; continue; }
    const g = join && bar.groups.length ? bar.groups.at(-1) : (bar.groups.push({ notes: [], ds: [], slur: '' }), bar.groups.at(-1)); join = false; g.ds.push(d); if (whole) g.whole = true;
    bar.silent = Math.max(bar.silent || 1, +/^rest_(\d+)m/.exec(t.r)?.[1] || 1); // one sign for several silent bars
    if (/^rest/.test(t.r)) continue;
    const named = t.p.length === 2 && STEP[t.p[0]] !== undefined, shift = LIFT[t.l] || 0; if (!named) { bar.lost = true; continue; }
    // A sign that differs from the key is where this reader slips most: it misses double sharps, for one.
    const odd = shift !== usual(t.p[0]), [pr, pp, pl, ps] = t.sure, second = /2$/.test(t.pos), curve = /Stop/.test(t.s) && ps < SURE,
      doubt = t.ok === undefined ? Math.min(pr, pp, pl) < SURE || curve || odd && (pl < 0.97 || Math.abs(sharps) > 4 && !shift) : !t.ok && pp < 0.99 || t.sign === false || !!t.added || pr < 0.6 || curve; // js/heads.js has looked where the head stands and which sign it has
    g.notes.push({ midi: 12 * (+t.p[1] + 1) + STEP[t.p[0]] + shift + oct + clef, typed: { step: t.p[0], alter: shift, octave: +t.p[1] + (oct + clef) / 12 }, d, second, unsure: doubt, at: t.xy || page?.(...t.at) });
    if (/slurStart/.test(t.s)) g.slur += 'a'; if (/slurStop/.test(t.s)) g.slur += 'z';
  }
  if (bar.groups.length) out.push(bar);
  out.key = key ? sharps : null; for (const b of out) b.beats = grid(b.groups.reduce((s, g) => s + Math.min(...g.ds), 0));
  return out;
}
// When each group starts. One after the other, unless that overfills the bar and there are two voices: then each voice runs on its own.
function starts(b, size, step) {
  let t = 0; const row = b.groups.map(g => { const at = t; t += Math.min(...g.ds); return grid(at); }), voices = g => [...new Set(g.notes.map(n => n.second))];
  if (Math.abs(t - size) < 1e-6 || new Set(b.groups.flatMap(voices)).size < 2) return row;
  let good = null;
  for (const gap of [step, 0.5, 0.25, 0.125]) { // a note drawn further right starts later; by how much depends on rests the reader didn't see
    const end = new Map(); let last = null, before = [];
    const out = b.groups.map(g => {
      const mine = g.notes.length ? voices(g) : [false], at = Math.max(0, ...mine.map(v => end.get(v) || 0), last === null || mine.some(v => before.includes(v)) ? 0 : last + gap);
      for (const n of g.notes) end.set(n.second, at + n.d); if (!g.notes.length) end.set(false, at + g.ds[0]); last = at; before = mine; return grid(at);
    });
    const far = Math.max(...end.values()); if (Math.abs(far - size) < 1e-6) return out; if (far < size) good ||= out;
  }
  return good || row;
}
// lines: [{ right: tokens, left: tokens or null, page: { right, left } }] in reading order. Gives what MusicXML.build needs, plus the unsure bars.
// The reader sometimes counts one sharp or flat too few or too many before the clef. The notes themselves tell: when most of them carry the next sign, it belongs to the key.
function settle(key, notes) {
  const line = key < 0 || key === 0 && notes.filter(n => n.typed.step === 'B' && n.typed.alter === -1).length > notes.filter(n => n.typed.step === 'F' && n.typed.alter === 1).length ? 'BEADGCF' : 'FCGDAEB', alter = line[0] === 'B' ? -1 : 1, n = Math.abs(key);
  const share = l => { const all = notes.filter(q => q.typed.step === l); return all.length < 4 ? null : all.filter(q => q.typed.alter === alter).length / all.length; }, next = n < 7 ? share(line[n]) : null, last = n ? share(line[n - 1]) : null;
  return next > 0.6 ? alter * (n + 1) : last !== null && last < 0.2 ? alter * (n - 1) || 0 : key;
}
function song(lines, { title = 'My sheet music', bpm } = {}) {
  const notes = [], sizes = [], doubt = [], pulse = [], warnings = []; let size = 4, unit = 4, bar = 0, graces = 0, from = 0; const held = { right: new Map(), left: new Map() }, curves = { right: 0, left: 0 }, last = { right: null, left: null };
  lines = lines.map(l => ({ right: bars(l.right, l.page?.right), left: l.left ? bars(l.left, l.page?.left) : null }));
  // Without joining bar lines, a treble and a bass staff underneath each other are still one pair of hands.
  const joined = []; for (let i = 0; i < lines.length; i++) { const a = lines[i], b = lines[i + 1]; if (!a.left && b && !b.left && /G/.test(a.right.clef) && /F/.test(b.right.clef)) { joined.push({ right: a.right, left: b.right }); i++; } else joined.push(a); }
  // One sign for several silent bars stands under both hands, but its number may be read on one staff only: spread it out on both, or not at all.
  const hush = b => b?.groups.every(g => g.whole), spread = (b, n) => [b, ...Array.from({ length: n - 1 }, () => ({ ...b, groups: b.groups.map(g => ({ ...g, notes: [] })), time: 0, grace: 0 }))];
  for (const l of joined) {
    const right = [], left = []; for (let i = 0; i < Math.max(l.right.length, l.left?.length || 0); i++) {
      const r = l.right[i], f = l.left?.[i], n = [r, f].every(b => !b || hush(b)) ? Math.max(r?.silent || 1, f?.silent || 1) : 1; if (r) right.push(...spread(r, n)); if (f) left.push(...spread(f, n));
    }
    right.key = l.right.key; l.right = right; if (l.left) { left.key = l.left.key; l.left = left; }
  }
  let flat = joined.flatMap(l => Array.from({ length: Math.max(l.right.length, l.left?.length || 0) }, (_, i) => ({ right: l.right[i], left: l.left?.[i], uneven: !!l.left && l.left.length !== l.right.length })));
  const signed = joined.flatMap(l => [l.right.key, l.left?.key]).filter(k => k !== null && k !== undefined && Math.abs(k) <= 7), key = signed.sort((a, b) => signed.filter(k => k === b).length - signed.filter(k => k === a).length)[0]; // most lines agree on the key signature
  const over = {}, again = flat.some(b => b.right?.repeat); flat = flat.filter((b, i) => !(b.right?.drop || b.left?.drop) || i === flat.length - 1); // only the last ending is played
  flat.forEach((b, i) => { // the bar length comes from what most bars add up to, starting at each time signature
    const time = b.right?.time || b.left?.time; if (time || !i) {
      unit = time || 4; const next = flat.findIndex((q, j) => j > i && (q.right?.time || q.left?.time)), votes = new Map();
      for (const q of flat.slice(i, next < 0 ? undefined : next)) for (const s of [q.right, q.left]) if (s && !s.groups.every(g => g.whole)) votes.set(s.beats, (votes.get(s.beats) || 0) + (q.right?.beats === q.left?.beats ? 1.5 : 1));
      const fits = [...votes].filter(([v]) => v >= 1 && v <= 8 && Math.abs(v * unit / 4 - Math.round(v * unit / 4)) < 1e-6).sort((p, q) => q[1] - p[1]); size = fits[0]?.[0] || size;
    }
    b.size = size; if (time || !i) pulse.push([i + 1, globalThis.MusicXML?.beatOf(size, unit) || 1]);
  });
  flat.forEach((b, i) => {
    bar++; let long = 0, wrong = b.uneven; const sides = [['right', b.right], ['left', b.left]].filter(([, s]) => s);
    for (const [, s] of sides) if (s.beats < b.size - 1e-6 && !s.groups.some(g => g.whole)) { // it also sees triplets that aren't there
      const plain = d => { for (const k of [3, 5, 7]) { const n = 4 / d; if (Math.abs(n % 1) < 1e-6 && n % k === 0) return d * k / 2 ** Math.floor(Math.log2(k)); } return d; };
      const total = s.groups.reduce((t, g) => t + plain(Math.min(...g.ds)), 0); if (Math.abs(total - b.size) < 1e-6) { for (const g of s.groups) { g.ds = g.ds.map(plain); for (const n of g.notes) n.d = plain(n.d); } s.beats = b.size; }
    }
    const equal = sides.every(([, s]) => s.beats === sides[0][1].beats), pickup = i === 0 && equal && sides[0][1].beats < b.size, len = pickup ? sides[0][1].beats : b.size, step = Math.min(1, ...sides.flatMap(([, s]) => s.groups.flatMap(g => g.ds)));
    for (const [hand, s] of sides) {
      graces += s.grace; const rest = s.groups.length === 1 && s.groups[0].whole, bad = !rest && Math.abs(s.beats - len) > 1e-3 || s.lost; wrong ||= bad; let t = 0;
      const at = starts(s, len, step), keys = held[hand];
      s.groups.forEach((g, k) => {
        // A curve that ends on the note before it holds that note. The reader sometimes misses where a curve begins.
        const near = m => { const o = keys.get(m); return o && (o.group === last[hand] || Math.abs(o.end - from - at[k]) < 1e-6) && (/a/.test(o.group.slur) || !curves[hand]) ? o : null; };
        const tie = /z/.test(g.slur) && g.notes.filter(n => near(n.midi)).length * 2 >= g.notes.length, used = new Set(g.notes.map(n => n.midi)), now = [];
        for (const n of g.notes) {
          let o = tie && near(n.midi); if (tie && !o && n.unsure) o = [1, -1].filter(e => !used.has(n.midi + e)).map(e => near(n.midi + e)).find(Boolean);
          const m = o ? o.n : { hand, midi: n.midi, bar, t: at[k], d: 0, typed: n.typed, ...(n.at ? { at: n.at.map(Math.round) } : {}) }; if (!o) notes.push(m);
          m.d = grid(m.d + n.d); if (n.unsure || bad) m.unsure = true; now.push([m.midi, { n: m, end: from + at[k] + n.d, group: g }]);
        }
        for (const [m, o] of now) keys.set(m, o); t = Math.max(t, at[k] + Math.min(...g.ds));
        if (/z/.test(g.slur)) curves[hand] = Math.max(0, curves[hand] - 1); if (/a/.test(g.slur)) curves[hand]++; last[hand] = g;
      });
      long = Math.max(long, rest ? 0 : grid(t));
    }
    sizes.push(Math.max(len, long)); if (long > len + 1e-6) over[bar] = len; from += sizes.at(-1); if (wrong) doubt.push(bar);
  });
  if (graces) warnings.push(`${graces} small grace ${graces === 1 ? 'note was' : 'notes were'} left out to keep it simple.`);
  if (again) warnings.push('Repeats are played once.');
  return { title, by: '', ...(key === undefined ? {} : { key: settle(key, notes) }), over, notes, bars: sizes, tempo: bpm ? [[1, bpm]] : [], pedal: [], pulse, warnings, doubt };
}
globalThis.PictureSong = { song, bars };
}
