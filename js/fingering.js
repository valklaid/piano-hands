// Chooses fingers with the rules in fingering/FINGERING.md: printed fingers first, then as little hand travel as possible (js/hand-path.js says how far each hand type's fingers reach),
// thumb turns after 2 to 4, the thumb off black keys where it can be, and the stored chord shapes.
{
const L = Lesson, WIDTH = 48; // how many possible fingerings are followed at once
const combos = []; for (let k = 0; k <= 5; k++) combos[k] = [];
for (let m = 1; m < 32; m++) { const f = [1, 2, 3, 4, 5].filter(i => m >> (i - 1) & 1); combos[f.length].push(f); }
// Chord shapes by the steps between keys, from the thumb outwards for the right hand and from the little finger for the left.
const SHAPES = { right: { '3,3': '135', '3,4': '125', '4,3': '135' }, left: { '3,3': '531', '3,4': '531', '4,3': '521' } };
const step = s => s <= 2 ? 2 : s <= 4 ? 3 : s <= 6 ? 4 : s;

// How awkward one hand shape is. keys: [{ x: outward position in white keys, midi }], sorted outwards.
function shape(keys, f, hand, type) {
  let c = 0;
  keys.forEach((k, i) => {
    if (L.isBlack(k.midi)) c += f[i] === 1 ? (keys.length > 1 ? 0.8 : 2) : f[i] === 5 ? 0.4 : 0;
    if (i) c += 0.45 * Math.abs(k.x - keys[i - 1].x - (f[i] - f[i - 1]));
  });
  if (keys.length > 1) {
    const fit = HandTypes.fit(keys.map((k, i) => ({ hand, midi: k.midi, finger: f[i] })), type); c += fit === 'wide' ? 9 : fit ? 1.2 : 0;
    const low = hand === 'right' ? keys : [...keys].reverse(), ff = hand === 'right' ? f : [...f].reverse();
    if (keys.length === 3 && SHAPES[hand][low.slice(1).map((k, i) => step(k.midi - low[i].midi)).join()] === ff.join('')) c -= 1.6;
    if (keys.length === 2 && Math.abs(keys[1].midi - keys[0].midi) === 12 && f[0] === 1 && f[1] === 5) c -= 1;
  } else if (f[0] === 4) c += 0.05;
  return c;
}
// Travel: where the hand can sit for every note since it last moved. A note outside that moves the hand, just far enough.
const MOVE = 1, FAR = 0.7, OFF = 0.35, FOLD = 0.9, STRAIN = 0.1, SLACK = 1.5; // opening the fingers costs less than skipping one between near keys
function travel(was, notes, type, pause) {
  const now = HandPath.zone(notes, type); if (!was) return { cost: 0, zone: now };
  const lo = Math.max(was[0], now[0]), hi = Math.min(was[1], now[1]); if (lo <= hi) return { cost: 0, zone: [lo, hi] };
  const right = now[0] > was[1], d = right ? now[0] - was[1] : was[0] - now[1];
  return { cost: (MOVE + FAR * d) * (pause ? 0.5 : 1), zone: right ? [now[0], Math.min(now[1], now[0] + SLACK)] : [Math.max(now[0], now[1] - SLACK), now[1]] };
}
// How awkward it is to go from one shape to the next. A pause makes any move easy.
function move(a, fa, b, fb, pause) {
  if (a.length === 1 && b.length === 1) {
    const dx = b[0].x - a[0].x, p = fa[0], q = fb[0], df = q - p, far = Math.abs(dx); let c;
    if (!dx) c = p === q ? 0 : 1.5;
    else if (p === q) c = 4 + far * 0.1;
    else if (dx > 0 === df > 0) { const off = Math.abs(dx - df); c = off <= 0.5 ? 0 : far < Math.abs(df) ? off * FOLD : far <= Math.abs(df) + 3 ? off * OFF : 3.5 + far * 0.1; }
    else if (dx > 0 && q === 1 && far <= 3) c = p === 5 ? 40 : 2 + (p === 2 ? 1.8 : 0) + Math.max(0, far - 1) * 0.6; // thumb under
    else if (dx < 0 && p === 1 && far <= 3) c = q === 5 ? 40 : 2 + (q === 2 ? 1.8 : 0) + Math.max(0, far - 1) * 0.6;  // finger over the thumb
    else c = q === 1 && p !== 5 || p === 1 && q !== 5 ? 5 + far * 0.1 : 14;
    return pause ? c * 0.25 : c;
  }
  const mid = (k, f) => k.reduce((s, n, i) => s + n.x - f[i], 0) / k.length; let c = Math.abs(mid(b, fb) - mid(a, fa)) * STRAIN;
  b.forEach((n, i) => { const j = a.findIndex(o => o.midi === n.midi); if (j >= 0 && fa[j] !== fb[i]) c += 0.8; });
  return pause ? c * 0.4 : c;
}

// list: [{ n: note, t: beat it starts }]. Sets n.finger; a note with n.marked, or a finger already, keeps it.
function assign(list, type) {
  const dropped = [];
  for (const hand of L.HANDS) {
    const side = hand === 'right' ? 1 : -1, mine = list.filter(e => e.n.hand === hand).sort((a, b) => a.t - b.t);
    const key = e => ({ e, midi: e.n.midi, x: side * L.keyPos(e.n.midi), fixed: e.n.finger });
    const slices = [];
    for (const e of mine) { const k = key(e), last = slices.at(-1); if (last && last.t === e.t) last.keys.push(k); else slices.push({ t: e.t, keys: [k] }); }
    for (const s of slices) {
      s.keys.sort((a, b) => a.x - b.x);
      if (s.keys.length > 5) { const outer = [...s.keys.slice(0, 1), ...s.keys.slice(-4)]; dropped.push(...s.keys.filter(k => !outer.includes(k)).map(k => k.e.n)); s.keys = outer; }
    }
    const reaches = new Map(), wide = new Map();
    const reachOf = (midi, f) => { const k = midi * 8 + f; let v = reaches.get(k); if (!v) reaches.set(k, v = HandPath.reach({ hand, midi, finger: f }, type)); return v; };
    const isWide = (m1, f1, m2, f2) => { const k = ((m1 * 8 + f1) * 128 + m2) * 8 + f2; let v = wide.get(k); if (v === undefined) wide.set(k, v = HandTypes.fit([{ hand, midi: m1, finger: f1 }, { hand, midi: m2, finger: f2 }], type) === 'wide'); return v; };
    // Phrases end at a pause. A phrase that comes back gets the fingers it had the first time.
    const phrases = []; slices.forEach((s, i) => { const p = slices[i - 1]; s.pause = !!p && (s.t - p.t >= 2 || Math.max(...p.keys.map(k => k.e.t + k.e.n.d)) <= s.t - 0.9); if (!p || s.pause && phrases.at(-1).length > 3 || s.t % 4 === 0 && phrases.at(-1).length > 7) phrases.push([]); phrases.at(-1).push(s); });
    const seen = new Map(); let beam = [{ cost: 0, keys: null, f: null, held: [], back: null, zone: null }];
    for (const ph of phrases) {
      const name = ph.map(s => `${s.t - ph[0].t}:${s.keys.map(k => k.midi).join('+')}`).join(' '), old = seen.get(name); let k = 0;
      for (const s of ph) {
        const again = old?.[k++], againKey = again && again.join(), next = [], allCombos = combos[s.keys.length];
        const fits = f => s.keys.every((q, i) => !q.fixed || q.fixed === f[i]), printed = allCombos.some(fits); // printed fingers no hand can use are left out
        const opts = [];
        for (const f of allCombos) {
          if (printed && !fits(f)) continue;
          const fKey = f.join(), held = []; let lo = -Infinity, hi = Infinity;
          for (let i = 0; i < s.keys.length; i++) {
            const q = s.keys[i], r = reachOf(q.midi, f[i]);
            if (r[0] > lo) lo = r[0]; if (r[1] < hi) hi = r[1];
            held.push({ ...q, f: f[i], lo: r[0], hi: r[1], end: q.e.t + q.e.n.d });
          }
          opts.push({ f, fKey, lo, hi, held, base: shape(s.keys, f, hand, type) + (again ? (againKey === fKey ? -1.5 : 1.5) : 0) });
        }
        const pauseK = s.pause ? 0.5 : 1;
        for (const st of beam) {
          const held = st.held.length ? st.held.filter(h => h.end > s.t + 1e-6) : st.held, was = st.zone;
          for (const opt of opts) {
            const { f } = opt; let c = st.cost + opt.base + (st.keys ? move(st.keys, st.f, s.keys, f, s.pause) : f[0] === 1 && s.keys.length === 1 ? 0 : 0.1);
            let let_go = null, on = held, lo = opt.lo, hi = opt.hi;
            if (held.length) {
              for (const h of held) {
                let drop = false;
                for (let i = 0; i < s.keys.length; i++) { const q = s.keys[i]; if (f[i] === h.f || (q.x - h.x) * (f[i] - h.f) < 0 || isWide(q.midi, f[i], h.midi, h.f)) { drop = true; break; } }
                if (drop) { (let_go ||= []).push(h); c += 5; }
                else { if (h.lo > lo) lo = h.lo; if (h.hi < hi) hi = h.hi; }
              }
              if (let_go) on = held.filter(h => !let_go.includes(h));
            }
            const nowLo = lo > hi ? (lo + hi) / 2 : lo, nowHi = lo > hi ? nowLo : hi;
            let z0 = nowLo, z1 = nowHi;
            if (was) {
              const ilo = Math.max(was[0], nowLo), ihi = Math.min(was[1], nowHi);
              if (ilo <= ihi) { z0 = ilo; z1 = ihi; }
              else {
                const right = nowLo > was[1], d = right ? nowLo - was[1] : was[0] - nowHi;
                c += (MOVE + FAR * d) * pauseK;
                if (right) { z0 = nowLo; z1 = Math.min(nowHi, nowLo + SLACK); } else { z0 = Math.max(nowLo, nowHi - SLACK); z1 = nowHi; }
              }
            }
            next.push({ cost: c, z0, z1, opt, on, let_go, st });
          }
        }
        next.sort((a, b) => a.cost - b.cost); beam = []; const had = new Map(); // keep the best few, but not many copies of one shape
        for (const n of next) {
          const onF = n.on.length ? n.on.map(h => h.f).join() + ',' : '', id = `${n.opt.fKey}/${onF}${n.opt.fKey}/${Math.round(n.z0)},${Math.round(n.z1)}`, c = had.get(id) || 0;
          if (c < 4) { had.set(id, c + 1); beam.push({ cost: n.cost, zone: [n.z0, n.z1], keys: s.keys, f: n.opt.f, let_go: n.let_go || [], t: s.t, held: n.on.length ? [...n.on, ...n.opt.held] : n.opt.held, back: n.st }); if (beam.length === WIDTH) break; }
        }
      }
      const f = []; let b = beam[0]; for (let j = 0; j < ph.length; j++) { f.unshift(b.f); b = b.back; } if (!old) seen.set(name, f);
    }
    for (let b = beam[0]; b?.keys; b = b.back) { b.keys.forEach((k, i) => { k.e.n.finger = b.f[i]; }); for (const h of b.let_go) h.e.n.d = Math.min(h.e.n.d, b.t - h.e.t); }
  }
  return dropped;
}

// Fingers for a whole imported song; returns the song, ready for Lesson.compile.
function finish(song, type) {
  const start = [0]; let m = 0; for (let b = 1; b <= song.bars; b++) { while (song.meter[m + 1]?.[0] <= b) m++; start.push(start[b - 1] + song.meter[m][1]); }
  const dropped = assign(song.notes.map(n => ({ n, t: Math.round((start[n.bar - 1] + n.t) * 960) / 960 })), type);
  if (dropped.length) { song.notes = song.notes.filter(n => !dropped.includes(n)); song.warnings.push(`${dropped.length} inner ${dropped.length === 1 ? 'note was' : 'notes were'} left out, because one hand had more than five keys at once.`); }
  return song;
}
globalThis.Fingering = { assign, finish };
}
