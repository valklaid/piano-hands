// Finds piano notes in sound from the microphone. No browser parts in here, so it can be measured with recordings (test/listen/measure.js).
// It knows which notes the song expects, and answers yes, no or not sure. When in doubt it is not sure.
{
const TREES = globalThis.PitchTrees || (typeof require === 'function' ? require('./pitch-trees.js') : []);
const RATE = 22050, HOP = 256, LOW = 21, HIGH = 108, KEEP = 1 << 17, MODEL = 43844, FRAMES = 172;
const hz = m => 440 * 2 ** ((m - 69) / 12);

// Size of each frequency in n samples of x starting at from (Hann window), padded to size.
const plans = new Map();
function plan(size) {
  if (!plans.has(size)) { const cos = new Float64Array(size / 2), sin = new Float64Array(size / 2), rev = new Uint32Array(size), bits = Math.log2(size);
    for (let i = 0; i < size / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / size); sin[i] = Math.sin(2 * Math.PI * i / size); }
    for (let i = 0; i < size; i++) rev[i] = rev[i >> 1] >> 1 | (i & 1) << bits - 1; plans.set(size, { cos, sin, rev, re: new Float64Array(size), im: new Float64Array(size) }); }
  return plans.get(size);
}
const windows = new Map(), hann = n => { let w = windows.get(n); if (!w) { if (windows.size > 8) windows.clear(); windows.set(n, w = Float64Array.from({ length: n }, (_, j) => 0.5 - 0.5 * Math.cos(2 * Math.PI * (j + 0.5) / n))); } return w; };
function turn({ cos, sin, re, im }, size) {
  for (let len = 2; len <= size; len *= 2) { const half = len / 2, step = size / len;
    for (let a = 0; a < size; a += len) for (let k = 0; k < half; k++) { const p = a + k, q = p + half, c = cos[k * step], s = sin[k * step], r = re[q] * c + im[q] * s, t = im[q] * c - re[q] * s; re[q] = re[p] - r; im[q] = im[p] - t; re[p] += r; im[p] += t; } }
}
function spectrum(x, from, n, size) {
  const p = plan(size), { rev, re, im } = p, w = hann(n); im.fill(0);
  for (let i = 0; i < size; i++) { const j = rev[i]; re[i] = j < n ? (x[from + j] || 0) * w[j] : 0; } turn(p, size);
  const out = new Float32Array(size / 2); for (let i = 0; i < size / 2; i++) out[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]) * 4 / n; return out;
}
// Two spectra for the work of one.
function spectra(x, y, n, size) {
  const p = plan(size), { rev, re, im } = p, w = hann(n), A = new Float32Array(size / 2), B = new Float32Array(size / 2);
  for (let i = 0; i < size; i++) { const j = rev[i]; if (j < n) { re[i] = x[j] * w[j]; im[i] = y[j] * w[j]; } else re[i] = im[i] = 0; } turn(p, size);
  for (let i = 0; i < size / 2; i++) { const j = size - i & size - 1; A[i] = Math.hypot(re[i] + re[j], im[i] - im[j]) * 2 / n; B[i] = Math.hypot(im[i] + im[j], re[j] - re[i]) * 2 / n; } return [A, B];
}

// How well each key explains what was just added to the sound. before and after hold the same number of samples.
function match(before, after, n = after.length, [A, B] = spectra(after, before, n, 16384)) {
  const size = 16384, D = new Float32Array(size / 2); for (let i = 0; i < D.length; i++) D[i] = Math.max(0, A[i] - 1.2 * B[i]);
  const per = size / RATE, score = new Float32Array(HIGH + 1), cents = new Float32Array(HIGH + 1);
  let all = 0; for (let i = Math.round(50 * per); i < D.length; i++) all += D[i] ** 2; all = Math.sqrt(all) || 1;
  const near = (f, tol) => { const a = Math.max(1, Math.floor(f * (1 - tol) * per)), b = Math.min(D.length - 2, Math.ceil(f * (1 + tol) * per)); let k = a; for (let i = a; i <= b; i++) if (D[i] > D[k]) k = i; return a > b ? [0, f] : [D[k] >= D[k - 1] && D[k] >= D[k + 1] ? D[k] : 0, k / per]; };
  for (let m = LOW; m <= HIGH; m++) {
    const f = hz(m); let s = 0, off = 0, weigh = 0;
    for (let h = 1; h <= 10; h++) {
      const at = f * h * Math.sqrt(1 + 4e-4 * h * h); if (at > RATE / 2.2) break;
      const [v, where] = near(at, 0.026), [mid] = near(f * (h - 0.5) * Math.sqrt(1 + 4e-4 * h * h), 0.02), w = 0.8 ** (h - 1);
      s += w * (Math.sqrt(v / all) - 0.6 * Math.sqrt(mid / all)); if (h < 4) { off += v * 1200 * Math.log2(where / at); weigh += v; }
    }
    score[m] = s; cents[m] = weigh ? off / weigh : 0;
  }
  let top = LOW; for (let m = LOW; m <= HIGH; m++) if (score[m] > score[top]) top = m;
  let rest = 0; for (let m = LOW; m <= HIGH; m++) if (Math.abs(m - top) > 0 && score[m] > rest) rest = score[m];
  return { score, cents, top, rest, D };
}

// What the chord model (Basic Pitch) heard for each key: struck = a new hammer stroke, on = how strongly it sounds after that, was = before it.
function read({ note, onset }, at, until) { // at and until are frames of 256 samples
  const a = Math.max(0, Math.round(at) - 3), b = Math.max(a + 6, Math.min(FRAMES - 2, Math.round(until))), out = [];
  for (let m = LOW; m <= HIGH; m++) {
    const k = m - LOW; let struck = 0, on = 0, was = 0, n = 0;
    for (let j = a; j < b; j++) { struck = Math.max(struck, onset[j * 88 + k]); if (j >= a + 5) { on += note[j * 88 + k]; n++; } }
    for (let j = Math.max(0, a - 8); j < a - 1; j++) was = Math.max(was, note[j * 88 + k]);
    out[m] = { struck, on: n ? on / n : 0, was };
  }
  return out;
}

// Octaves, and an octave and a fifth, share so much of their sound that a microphone can't tell them apart safely.
const alike = d => { d = Math.abs(d); return d % 12 === 0 || d === 19 || d === 31; };
const explain = ({ light, keys }) => `light ${light?.top} ${light?.score[light.top].toFixed(2)} | ` + (keys || []).map((k, m) => [m, k.struck, k.on]).filter(k => k[1] > 0.4 && k[2] > 0.2).map(([m, a, b]) => `${m}:${a.toFixed(2)}/${b.toFixed(2)}`).join(' ');

// Basic Pitch by Spotify, see listen/CREDITS.txt.
async function chordModel(ort, file) {
  const s = await ort.InferenceSession.create(file, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  return async x => { const r = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, [1, MODEL, 1]) }); return { note: r['StatefulPartitionedCall:1'].data, onset: r['StatefulPartitionedCall:2'].data }; };
}

// Turns sound of any sample rate into 22050 a second, keeping out tones too high for it.
function resampler(rate) {
  const step = rate / RATE, wide = Math.ceil(12 * Math.max(1, step)), cut = Math.min(1, 1 / step) * 0.92, size = wide * 2;
  const table = Array.from({ length: 257 }, (_, p) => Float32Array.from({ length: size }, (_, j) => { const d = p / 256 + wide - 1 - j, a = Math.PI * d * cut; return (d ? Math.sin(a) / a : 1) * cut * (0.5 + 0.5 * Math.cos(Math.PI * d / wide)); })); // worked out once, for 256 places between two samples
  let tail = new Float32Array(wide * 2), pos = wide;
  return x => {
    const all = new Float32Array(tail.length + x.length); all.set(tail); all.set(x, tail.length); const out = new Float32Array(Math.max(0, Math.ceil((all.length - wide - pos) / step)) + 1); let n = 0;
    for (; pos + wide < all.length; pos += step) { const c = Math.floor(pos), k = table[Math.round((pos - c) * 256)], b = c - wide + 1; let v = 0; for (let j = 0; j < size; j++) v += all[b + j] * k[j]; out[n++] = v; }
    const drop = Math.max(0, Math.floor(pos) - wide); tail = all.slice(drop); pos -= drop; return out.slice(0, n);
  };
}


// ---- what speaks for each expected key, as a list of numbers for the trees below ----
const lap = (m, h) => hz(m) * h * Math.sqrt(1 + 4e-4 * h * h);
function around(before, after) {
  const n = after.length, size = 16384, per = size / RATE, [A, B] = spectra(after, before, n, size), lt = match(before, after, n, [A, B]), D = lt.D;
  let a2 = 0, b2 = 0, d2 = 0; for (let i = Math.round(50 * per); i < D.length; i++) { a2 += A[i] ** 2; b2 += B[i] ** 2; d2 += D[i] ** 2; }
  return { ...lt, A, B, D, a2, b2, d2, n };
}
// How much this key's own overtones grew within the first tenth of a second, in dB, against all other sound.
function quickRise(m, [P0, P1]) { let t = 0, n = 0; for (let h = 1; h <= 8; h++) { const c = Math.round(lap(m, h) * 2048 / RATE); if (c > 1000) break; if (c < 4) continue; const x = Math.max(P1[c - 1], P1[c], P1[c + 1]), y = Math.max(P0[c - 1], P0[c], P0[c + 1]); t += Math.max(-10, Math.min(25, 20 * Math.log10((x + 1e-6) / (y + 1e-6)))); n++; } return n ? t / n : 0; }
function facts(m, want, L, st, keys) {
  const { score: s, cents, A, B, D, a2, b2, d2, n } = L, per = 16384 / RATE, v = d => s[m + d] || 0, wide = Math.max(2, Math.ceil(1.3 * 16384 / n));
  let own = 0, other = 0, best = 0; for (let k = LOW; k <= HIGH; k++) { if (s[k] > best) best = s[k]; if (k === m || want.includes(k)) continue; if (!alike(k - m)) { if (s[k] > own) own = s[k]; } else if (s[k] > other) other = s[k]; }
  let ha = 0, hb = 0, hd = 0, seen = 0, up = 0, low = 0; for (let h = 1; h <= 8; h++) { const c = Math.round(lap(m, h) * per); if (c + wide >= A.length) break; let x = 0, y = 0, z = 0; for (let i = Math.max(1, c - wide); i <= c + wide; i++) { x += A[i] ** 2; y += B[i] ** 2; z += D[i] ** 2; } ha += x; hb += y; hd += z; const r = 10 * Math.log10((x + 1e-12) / (y + 1e-12)); if (r > 3 && x > a2 * 0.003) seen++; up += Math.max(-6, Math.min(20, r)); if (h < 3) low += z; }
  const f = [m, n / RATE, v(0), v(0) / (best || 1), v(0) - own, v(0) - Math.max(v(1), v(-1)), v(0) - v(-12), v(0) - v(12), v(0) - other, Math.abs(cents[m] || 0), 10 * Math.log10((ha + 1e-12) / (hb + 1e-12)), hd / (d2 || 1), ha / (a2 || 1), seen, up / 8, low / (hd || 1), 10 * Math.log10((a2 + 1e-12) / (b2 + 1e-12)), st.up, st.high, want.length, hb / (a2 || 1), st.near ? quickRise(m, st.near) : 0, v(0) - v(-19), v(0) - v(7), v(0) - v(-7), 10 * Math.log10(a2 + 1e-12), L.first?.score[m] || 0, L.first ? Math.abs(cents[m] - L.first.cents[m]) : 0, L.fade];
  if (keys) { const q = d => keys[m + d] ? keys[m + d].struck * keys[m + d].on : 0, k = keys[m]; let str = 0; for (let j = LOW; j <= HIGH; j++) if (j !== m && !want.includes(j)) str = Math.max(str, keys[j].struck * keys[j].on); f.push(k.struck, k.on, k.was, Math.max(q(1), q(-1)), q(-12), q(12), Math.max(q(-19), q(-7)), str); }
  return f;
}
const STEPS = [2900, 4500, 7300, 13000], SKIP = 330, TOGETHER = 1300; // samples: 0.13, 0.2, 0.33 and 0.6 s after a stroke; the knock of the hammer itself is skipped
// Quarter-tone bands of a 2048 spectrum: first and last place of each.
const BANDS = []; { let last = 1; for (let q = 0; 55 * 2 ** (q / 24) <= 8000; q++) { const k = Math.round(55 * 2 ** (q / 24) * 2048 / RATE); if (k > last) { BANDS.push([last + 1, k]); last = k; } } }
// expected(at): the keys the song wants at that place in the sound. chord: the chord model, or nothing. emit({ midi, at, sure }). onlook, onstart and study are for tests and training.
function ear({ expected, chord = () => null, emit, onlook, onstart, study }) {
  const buf = new Float32Array(KEEP * 2); let have = 0, from = 0, next = 2048, looks = [], noise = null, seen = 0, busy = Promise.resolve(), doubt = 0; const shapes = [], rises = [], given = [], queue = [];
  const slice = (a, n) => { const out = new Float32Array(n), i = Math.max(0, from - a); if (i < n) out.set(buf.subarray(a + i - from, Math.min(have, a + n) - from), i); return out; };
  function hop(end) { // is a new note starting? Every band is compared with its neighbours a moment ago, so a voice that slides counts less than a key that is struck
    const X = spectrum(slice(end - 2048, 2048), 0, 2048, 2048), L = new Float32Array(BANDS.length), old = shapes[shapes.length - 3]; noise ||= X.slice();
    BANDS.forEach(([a, b], i) => { let v = 0, n = 0; for (let k = a; k <= b; k++) { v = Math.max(v, X[k]); n = Math.max(n, noise[k]); } L[i] = Math.log1p(v / (4 * n + 3e-5)); });
    for (let i = 0; i < 1024; i++) noise[i] += (X[i] - noise[i]) * (seen < 20 ? 0.1 : X[i] < noise[i] ? 0.05 : 0.002);
    let up = 0; if (old) for (let i = 0; i < L.length; i++) up += Math.max(0, L[i] - Math.max(old[i], old[i - 1] || 0, old[i + 1] || 0));
    shapes.push(L); if (shapes.length > 3) shapes.shift(); rises.push(++seen < 8 ? 0 : up / L.length); if (rises.length > 16) rises.shift();
    // a start is a peak, seen two hops later, that stands out from the hops before it
    const i = rises.length - 3, c = rises[i]; if (i < 4 || !(c > rises[i + 1] && c > rises[i + 2] && c >= rises[i - 1] && c >= rises[i - 2])) return;
    const before = rises.slice(Math.max(0, i - 8), i - 1).sort((a, b) => a - b), usual = before[before.length >> 1] || 0; if (c < 0.012 + usual) return;
    const at = Math.max(0, end - 2 * HOP - 1170), last = looks.at(-1), strong = c > 0.04 + 1.6 * usual, high = c / (usual + 0.01);
    const together = last && at - last.at < TOGETHER && !(last.step && strong && !last.strong); // keys struck together
    if (together && !(c > last.up * 1.2 && !last.step)) return;
    if (strong) for (const l of looks) if (!together || l !== last) l.until = Math.min(l.until, at);
    if (together) return Object.assign(last, { at, up: c, high, strong });
    const l = { at, until: Infinity, up: c, high, strong, step: 0, gave: new Set(), best: {} }; looks.push(l); onstart?.(at, l);
  }
  // One of the four looks at a stroke, each with more of its sound than the last.
  function look(l, k) {
    const end = Math.min(have, l.until, l.at + STEPS[k]), n = end - l.at - SKIP;
    if (n >= SHORT && l.light?.n !== n) { // a stroke soon after this one leaves less to look at
      const first = l.light?.first || l.light;
      const x = slice(l.at + SKIP, n), part = n >> 2, power = a => { let t = 1e-9; for (let i = a; i < a + part; i++) t += x[i] * x[i]; return t; };
      l.light = { ...around(slice(l.at - 200 - n, n), x), first, fade: 10 * Math.log10(power(n - part) / power(0)) };
    }
    l.near ||= [l.at - 2148, l.at + 200].map(a => spectrum(slice(a, 2048), 0, 2048, 2048));
    const light = l.light; if (!light) { l.step = 9; return; }
    if (study) return study.each(l, k, light, later, () => hear(l));
    const e = { l, k, light, ready: true }, i = queue.findIndex(q => q.l.at > l.at); queue.splice(i < 0 ? queue.length : i, 0, e);
    const heard = k !== 2 || l.done || !l.strong && !queue.some(q => q.l !== l) && !wants(l).some(m => l.best[m] > MAYBE) ? null : hear(l);
    if (heard) { e.ready = false; const answer = Promise.race([heard.catch(() => null), new Promise(r => setTimeout(r, PATIENCE))]).then(keys => { l.keys = keys || null; e.ready = true; flush(); }); busy = Promise.all([busy, answer]); }
    flush();
  }
  const later = f => { busy = busy.then(f).catch(() => {}); }; // for training
  function flush() { while (queue[0]?.ready) { const { l, k, light } = queue.shift(); decide(l, k, light); } } // in the order of the strokes, because an answer can move the song on
  function hear(l) { // asks the chord model about the last two seconds
    const frame = s => (MODEL - (have - s)) / HOP, at = frame(l.at), until = frame(Math.min(have, l.until - 512)), ask = () => { try { return chord(slice(have - MODEL, MODEL)); } catch { return null; } }, r = ask();
    return r && Promise.resolve(r).then(r => r && read(r, at, until));
  }
  // The keys to look for. The song may have moved on since the stroke, but a stroke that already gave a note keeps to that note's chord.
  const wants = l => l.want || [...new Set(expected(l.at))];
  function decide(l, k, light) {
    if (l.done) return; const want = wants(l), now = expected(l.at), out = []; onlook?.({ l, want, light, keys: l.keys, step: k });
    for (const m of want) {
      if (l.gave.has(m)) continue; const p = sureness(m, want, light, l, k); l.best[m] = Math.max(l.best[m] || 0, p);
      if (p > SURE[k] + (doubt > 1 ? 0.12 : l.strong ? 0 : 0.05) && now.includes(m) && !given.some(g => g.midi === m && Math.abs(g.at - l.at) < SAME)) { l.gave.add(m); l.want = want; given.push({ midi: m, at: l.at }); if (given.length > 30) given.shift(); out.push({ midi: m, at: l.at, sure: true }); }
    }
    if (want.length && want.every(m => l.gave.has(m))) l.done = true;
    const b = k === 2 && l.strong && l.keys && now.length && loudest(light, l.keys); // a key that isn't expected
    if (b && !(b in l.best) && !want.includes(b) && !now.includes(b) && !given.some(g => g.midi === b && Math.abs(g.at - l.at) < 4000) && grown(6, facts(b, [b], light, l, l.keys)) > WRONG) {
      const like = want.find(m => alike(m - b)), left = want.filter(m => !l.gave.has(m) && now.includes(m)); // for a chord it only counts when nothing of it was heard, or right beside a note that is still missing
      if (like) { if (left.includes(like)) l.best[like] = Math.max(l.best[like], MAYBE + 0.01); }
      else if (want.length === 1 || !l.gave.size && want.length < 4 || left.some(m => Math.abs(m - b) < 3)) { out.unshift({ midi: b, at: l.at, sure: true }); l.done = want.length === 1; }
    }
    if (k === 3 && !l.done) { l.done = true; for (const m of want) if (!l.gave.has(m) && now.includes(m) && l.strong && l.best[m] > MAYBE && !given.some(g => g.midi === m && Math.abs(g.at - l.at) < SAME)) out.push({ midi: m, at: l.at, sure: false }); if (l.strong && want.length && !out.length && !l.gave.size) doubt++; }
    if (out.length) doubt = 0; // several sounds in a row that were no piano key: probably somebody talking, so be harder to convince
    for (const e of out) emit(e);
  }
  return {
    push(x) {
      for (let a = 0; a < x.length; a += 2048) { const part = x.subarray(a, a + 2048); if (have - from + part.length > buf.length) { buf.copyWithin(0, KEEP, have - from); from += KEEP; } buf.set(part, have - from); have += part.length;
        while (next <= have) { hop(next); next += HOP; }
        for (const l of looks) while (l.step < STEPS.length && have >= l.at + STEPS[l.step]) look(l, l.step++);
        looks = looks.filter(l => l.step < STEPS.length && !l.done); }
    },
    idle: () => busy,
  };
}
// How likely it is that key m was struck, from 0 to 1. TREES were grown on real recordings, see test/listen/README.md.
const SURE = [0.8, 0.8, 0.75, 0.75], MAYBE = 0.35, WRONG = 0.92, SHORT = 1000, SAME = 2000, PATIENCE = 700; // PATIENCE: milliseconds to wait for the chord model
const sureness = (m, want, light, l, k) => grown(k + (k > 1 && l.keys ? 2 : 0), facts(m, want, light, l, l.keys));
function grown(which, f) {
  const t = TREES[which]; if (!t) return 0; let s = t.start;
  for (const tree of t.trees) { let i = 0; while (tree[i] >= 0) i = f[tree[i]] <= tree[i + 1] ? i + 3 : tree[i + 2]; s += tree[i + 1]; }
  return 1 / (1 + Math.exp(-s));
}
// The key that sounds most like it was just struck, whatever the song expects.
function loudest({ score }, keys) { let b = 0, most = 0; for (let m = LOW; m <= HIGH; m++) { const v = keys[m].struck * keys[m].on * (0.3 + Math.max(0, score[m])); if (v > most && keys[m].struck >= 0.5) { most = v; b = m; } } return b; }
globalThis.Pitch = { RATE, HOP, MODEL, FRAMES, hz, spectrum, match, read, ear, resampler, chordModel, explain, facts };
}
