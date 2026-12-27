// Soft backing music: held strings and a plucked bass that follow the harmony of the song. Real recordings, see music/CREDITS.txt.
// Which chord fits is worked out from the notes of both hands; a backing note that would rub against a note being held is shortened or left out.
{
const KINDS = { '': [0, 4, 7], m: [0, 3, 7], dim: [0, 3, 6] }, NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const CHORDS = Object.keys(KINDS).flatMap(kind => NAMES.map((n, root) => ({ name: n + kind, root, kind, tones: KINDS[kind].map(x => (root + x) % 12) })));
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]; // Krumhansl's key profiles
const LOW = 48, HIGH = 67, BASS = 36, EPS = 1e-6; // strings between LOW and HIGH, bass from BASS up
// Loop points in seconds, chosen where the recording repeats without a seam.
const STRINGS = { 50: [2.4549, 6.46], 53: [2.4598, 7.12], 57: [1.4848, 7.18], 60: [2.1936, 6.06], 64: [1.6717, 6.12], 67: [1.7005, 6.32] }, PLUCKS = [38, 42, 45, 49];

const pc = m => ((m % 12) + 12) % 12, clash = (a, b) => [1, 6, 11].includes(pc(a - b));
const over = (n, a, b) => Math.min(b, n.t + n.d) - Math.max(a, n.t);

// The chords that belong to the key the whole song is in, the three main ones first.
function atHome(notes) {
  const sum = Array(12).fill(0); for (const n of notes) sum[pc(n.midi)] += n.d;
  const fit = (prof, k) => { const mp = prof.reduce((a, b) => a + b) / 12, ms = sum.reduce((a, b) => a + b) / 12; let x = 0, y = 0, z = 0; for (let i = 0; i < 12; i++) { const p = prof[i] - mp, s = sum[(i + k) % 12] - ms; x += p * s; y += p * p; z += s * s; } return x / Math.sqrt(y * z || 1); };
  let best = [-2]; for (let k = 0; k < 12; k++) for (const minor of [false, true]) { const f = fit(minor ? MINOR : MAJOR, k); if (f > best[0]) best = [f, k, minor]; }
  const [, k, minor] = best, list = minor ? [[0, 'm', 0.45], [5, 'm', 0.45], [7, '', 0.45], [3, '', 0.2], [7, 'm', 0.2], [8, '', 0.2], [10, '', 0.2]] : [[0, '', 0.45], [5, '', 0.45], [7, '', 0.45], [2, 'm', 0.2], [4, 'm', 0.2], [9, 'm', 0.2]];
  return new Map(list.map(([d, kind, v]) => [NAMES[(k + d) % 12] + kind, v]));
}
const IN_C = new Map([['C', 0.45], ['F', 0.45], ['G', 0.45], ['Dm', 0.2], ['Em', 0.2], ['Am', 0.2]]); // for exercises that say they are in C
// How well each chord fits between two beats, -1 to about 1.5, or null in silence.
function fits(notes, a, b, home) {
  const now = notes.filter(n => over(n, a, b) > EPS); if (!now.length) return null;
  const w = Array(12).fill(0), low = now.reduce((x, n) => n.midi < x.midi ? n : x); let all = 0;
  for (const n of now) { const x = over(n, a, b) / (b - a) * (n.d < (b - a) * 0.75 && n.t > a + EPS ? 0.5 : 1); w[pc(n.midi)] += x; all += x; }
  return CHORDS.map(c => {
    if (home === IN_C && !home.has(c.name)) return -9;
    let s = 0; for (let p = 0; p < 12; p++) if (w[p]) s += c.tones.includes(p) ? w[p] : p === (c.root + 10) % 12 && c.kind !== 'dim' ? 0 : -w[p]; // a seventh neither helps nor hurts
    return s / all + (low.hand === 'left' ? [0.45, 0.15, 0.1][c.tones.indexOf(pc(low.midi))] || 0 : 0) + (home.get(c.name) || 0) - (c.kind === 'dim' ? 0.4 : 0);
  });
}
// The best path of chords through the song. Chords like to change at a bar line, sometimes in the middle, seldom elsewhere.
function harmony(song) {
  const w = song.whole, home = song.course ? IN_C : atHome(w.notes), units = [];
  w.bars.forEach((from, i) => { const to = w.bars[i + 1] ?? w.beats, p = w.pulses[i], n = Math.max(1, Math.round((to - from) / p)); if (w.pickup && !i) return; for (let k = 0; k < n; k++) units.push({ bar: i + 1, a: from + k * p, b: Math.min(to, from + (k + 1) * p), cost: !k ? 0.15 : n % 2 === 0 && k === n / 2 ? 0.5 : 1 }); });
  let score = CHORDS.map(() => 0); const back = [];
  for (const u of units) {
    u.fit = fits(w.notes, u.a, u.b, home); let top = 0; for (let c = 1; c < score.length; c++) if (score[c] > score[top]) top = c;
    back.push(score.map((s, c) => s >= score[top] - u.cost ? c : top)); score = score.map((s, c) => Math.max(s, score[top] - u.cost) + (u.fit ? u.fit[c] : 0));
  }
  let c = score.indexOf(Math.max(...score)); for (let i = units.length - 1; i >= 0; i--) { units[i].chord = CHORDS[c]; c = back[i][c]; }
  const out = []; for (const u of units) { const p = out.at(-1); if (p && p.bar === u.bar && p.chord === u.chord) { p.b = u.b; } else out.push({ bar: u.bar, a: u.a, b: u.b, chord: u.chord, pulse: u.b - u.a }); }
  for (const s of out) { // clear: most of what sounds belongs to the chord
    let good = 0, all = 0; for (const n of w.notes) { const x = over(n, s.a, s.b); if (x <= EPS) continue; all += x; if (s.chord.tones.includes(pc(n.midi)) || pc(n.midi) === (s.chord.root + 10) % 12) good += x; }
    s.silent = !all; s.clear = good / all >= 0.6 && s.chord.kind !== 'dim';
    if (!s.clear && all) { const low = w.notes.filter(n => n.hand === 'left' && over(n, s.a, s.b) > EPS).sort((x, y) => x.midi - y.midi)[0]; s.root = low ? pc(low.midi) : null; } else s.root = s.chord.root;
  }
  return out;
}

// The longest stretch between a and b where this note rubs against nothing.
function room(notes, midi, a, b) {
  const bad = notes.filter(n => over(n, a, b) > EPS && clash(midi, n.midi)).sort((x, y) => x.t - y.t); let best = [a, a], from = a;
  for (const n of [...bad, { t: b, d: 0 }]) { if (n.t - from > best[1] - best[0] + EPS) best = [from, n.t]; from = Math.max(from, n.t + n.d); }
  return best;
}
function compose(song) {
  if (song.noBacking) return { events: [], parts: [] };
  const w = song.whole, out = []; let last = [55, 59, 64];
  const parts = harmony(song);
  for (const s of parts) {
    if (s.silent || s.root === null) continue; const len = s.b - s.a, tones = s.clear ? s.chord.tones : [s.root, (s.root + 7) % 12];
    const near = w.notes.filter(n => over(n, s.a, s.b) > EPS), tune = near.filter(n => n.hand === 'right'), roof = Math.min(HIGH, ...tune.map(n => n.midi - 1));
    const enough = r => r[1] - r[0] >= Math.max(len / 2, Math.min(s.pulse, len)) - EPS;
    // Strings: each tone of the chord once, as close as possible to where the hands of the players already are.
    const choices = tones.map(t => { const l = []; for (let m = LOW; m <= roof; m++) if (pc(m) === t) { const r = room(near, m, s.a, s.b); if (enough(r)) l.push({ m, r }); } return l; }).filter(l => l.length);
    let best = null; const walk = (i, got) => { if (i === choices.length) { const ms = got.map(x => x.m).sort((x, y) => x - y), cost = ms.reduce((c, m) => c + Math.min(...last.map(l => Math.abs(l - m))), 0) + ms.slice(1).reduce((c, m, k) => c + (m - ms[k] < 3 ? 6 : 0) + (m < 55 && m - ms[k] < 5 ? 2 : 0), 0); if (!best || cost < best.cost) best = { cost, got: [...got], ms }; return; } for (const x of choices[i]) walk(i + 1, [...got, x]); };
    if (choices.length) { walk(0, []); last = best.ms; for (const { m, r } of best.got) out.push({ t: r[0], d: r[1] - r[0], midi: m, voice: 'strings', gain: 0.6 }); }
    // Bass: the root, and in long bars the fifth halfway.
    const root = BASS + pc(s.root - BASS), fifth = root + 7 <= 50 ? root + 7 : root - 5, half = len > 3 * s.pulse + EPS ? len / 2 : len, wants = half < len ? [[s.a, [root, fifth]], [s.a + half, [fifth, root]]] : [[s.a, [root, fifth]]];
    for (const [t, ms] of wants) for (const m of ms) { const bad = near.filter(n => over(n, t, t + half) > EPS && clash(m, n.midi)), end = Math.min(t + half, ...bad.map(n => Math.max(t, n.t))); if (end - t >= Math.min(s.pulse, half) - EPS) { out.push({ t, d: end - t, midi: m, voice: 'bass', gain: t === s.a ? 0.9 : 0.7 }); break; } }
  }
  return { events: out.sort((a, b) => a.t - b.t || a.midi - b.midi), parts };
}

const whole = new WeakMap(), cuts = new WeakMap(), of = song => { if (!whole.has(song)) whole.set(song, compose(song)); return whole.get(song); };
// Events of a part: { t, d in beats from its start, midi, voice: 'strings' or 'bass', gain }. Worked out once per song, so a part sounds as it does in the whole song.
function plan(song, part) {
  if (cuts.has(part)) return cuts.get(part); const from = song.whole.bars[part.from - 1], to = from + part.beats;
  const list = of(song).events.filter(e => e.t >= from - EPS && e.t < to - EPS).map(e => ({ ...e, t: e.t - from })); cuts.set(part, list); return list;
}
// What should already be sounding when the music starts at a beat in the middle: the rest of the held string notes.
const held = (song, part, beat) => plan(song, part).filter(e => e.voice === 'strings' && e.t < beat - EPS && e.t + e.d > beat + 0.1).map(e => ({ ...e, t: beat, d: e.t + e.d - beat }));
// For tests and checking: the chords chosen in each bar. "5" is a bare root and fifth, for bars whose harmony is not clear.
const chords = song => song.whole.bars.map((_, i) => of(song).parts.filter(s => s.bar === i + 1 && !s.silent && s.root !== null).map(s => ({ name: s.clear ? s.chord.name : NAMES[s.root] + '5', t: s.a, d: s.b - s.a })));

/* ---------- sound ---------- */
const buffers = new Map(); let loading = null;
const sampleFor = (voice, midi) => { const from = (voice === 'bass' ? PLUCKS : Object.keys(STRINGS).map(Number)).reduce((a, b) => Math.abs(b - midi) < Math.abs(a - midi) ? b : a); return { from, name: `${voice}-${from}`, rate: 2 ** ((midi - from) / 12) }; };
let decoder = null;
async function fetchOne(name) {
  const r = await fetch(`music/${name}.mp3`); if (!r.ok) throw new Error(`${name}: ${r.status}`);
  const b = await (decoder ||= new OfflineAudioContext(2, 1, 44100)).decodeAudioData(await r.arrayBuffer()); buffers.set(name, { b, from: Sound.onset(b.getChannelData(0), b.sampleRate) });
}
// Call it when backing music is switched on. Resolves to the number of recordings that failed; calling again tries those again.
const load = () => loading ||= Promise.allSettled([...Object.keys(STRINGS).map(m => `strings-${m}`), ...PLUCKS.map(m => `bass-${m}`)].filter(n => !buffers.has(n)).map(fetchOne)).then(l => { loading = null; return l.filter(x => x.status === 'rejected').length; });
// when: a time on the Sound clock. seconds: how long the event lasts at the speed now.
function play(e, when, seconds) {
  const { name, from, rate } = sampleFor(e.voice, e.midi), s = buffers.get(name); if (!s) return; const bass = e.voice === 'bass';
  Sound.music(s.b, when, { seconds, gain: e.gain, rate, from: s.from, loop: bass ? null : STRINGS[from].map(x => x + s.from), attack: bass ? 0.001 : 0.07, release: bass ? 0.06 : 0.12 });
}
globalThis.Backing = { plan, held, chords, load, play, sampleFor, ready: () => buffers.size === Object.keys(STRINGS).length + PLUCKS.length };
}
