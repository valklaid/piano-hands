// Rewrites only the chords that are too wide for a chosen hand size, keeping the music recognisable.
// Teachers' order: 1 other hand takes inner note, 2 held note lets go earlier, 3 leave out doubled note then fifth, 4 move left-hand outer note one octave inwards.
{
const L = Lesson, H = HandTypes, P = HandPath, EPS = 1e-6;
const round960 = x => Math.round(x * 960) / 960;
const other = hand => hand === 'right' ? 'left' : 'right';
const side = hand => hand === 'right' ? 1 : -1;

// All strictly ordered finger subsets by chord size (0..5).
const COMBOS = Array.from({ length: 6 }, () => []);
for (let m = 1; m < 32; m++) { const f = [1, 2, 3, 4, 5].filter(i => m >> (i - 1) & 1); COMBOS[f.length].push(f); }
const SHAPES = { right: { '3,3': '135', '3,4': '125', '4,3': '135' }, left: { '3,3': '531', '3,4': '531', '4,3': '521' } };
const stepSize = s => s <= 2 ? 2 : s <= 4 ? 3 : s <= 6 ? 4 : s;

// Chord templates for recognising third, perfect fifth and seventh. Only a perfect fifth (7) may be left out.
const TEMPLATES = [
  { ivs: [0, 4, 7, 10], third: 4, fifth: 7, seventh: 10 },
  { ivs: [0, 4, 7, 11], third: 4, fifth: 7, seventh: 11 },
  { ivs: [0, 3, 7, 10], third: 3, fifth: 7, seventh: 10 },
  { ivs: [0, 3, 6, 10], third: 3, fifth: -1, seventh: 10 },
  { ivs: [0, 3, 6, 9], third: 3, fifth: -1, seventh: 9 },
  { ivs: [0, 3, 7, 11], third: 3, fifth: 7, seventh: 11 },
  { ivs: [0, 4, 7], third: 4, fifth: 7, seventh: -1 },
  { ivs: [0, 3, 7], third: 3, fifth: 7, seventh: -1 },
  { ivs: [0, 3, 6], third: 3, fifth: -1, seventh: -1 },
  { ivs: [0, 4, 8], third: 4, fifth: -1, seventh: -1 },
  { ivs: [0, 4, 10], third: 4, fifth: -1, seventh: 10 },
  { ivs: [0, 4, 11], third: 4, fifth: -1, seventh: 11 },
  { ivs: [0, 3, 10], third: 3, fifth: -1, seventh: 10 },
  { ivs: [0, 3, 11], third: 3, fifth: -1, seventh: 11 },
  { ivs: [0, 7, 10], third: -1, fifth: 7, seventh: 10 },
  { ivs: [0, 7, 11], third: -1, fifth: 7, seventh: 11 },
  { ivs: [0, 4], third: 4, fifth: -1, seventh: -1 },
  { ivs: [0, 3], third: 3, fifth: -1, seventh: -1 },
  { ivs: [0, 10], third: -1, fifth: -1, seventh: 10 },
  { ivs: [0, 11], third: -1, fifth: -1, seventh: 11 },
  { ivs: [0, 7], third: -1, fifth: 7, seventh: -1 },
];

const look = (song, handId) => H.tooWide(song.whole, 'both', handId).length;

function stepsOf(notes, hand) {
  const ns = notes.filter(n => n.alive && n.hand === hand).sort((a, b) => a.t - b.t || a.midi - b.midi);
  const out = [], active = [];
  for (let i = 0; i < ns.length; ) {
    const t = ns[i].t, group = [];
    while (i < ns.length && ns[i].t === t) group.push(ns[i++]);
    let w = 0;
    for (let j = 0; j < active.length; j++) if (active[j].t + active[j].d > t + EPS) active[w++] = active[j];
    active.length = w;
    out.push({ t, notes: group, held: active.slice() });
    for (const n of group) if (n.d > EPS) active.push(n);
  }
  return out;
}

const soundingAt = (notes, t, hand) => notes.filter(n => n.alive && (!hand || n.hand === hand) && n.t <= t + EPS && n.t + n.d > t + EPS);
const sortOut = (list, hand) => [...list].sort((a, b) => side(hand) * (L.keyPos(a.midi) - L.keyPos(b.midi)));

function analyzeChord(sounding) {
  if (!sounding.length) return { root: -1, thirdPc: -1, fifthPc: -1, seventhPc: -1 };
  const bassPc = Math.min(...sounding.map(n => n.midi)) % 12;
  const pcs = [...new Set(sounding.map(n => n.midi % 12))];
  if (pcs.length < 2) return { root: bassPc, thirdPc: -1, fifthPc: -1, seventhPc: -1 };
  let best = null;
  for (const r of pcs) {
    const rel = pcs.map(p => (p - r + 12) % 12);
    for (const T of TEMPLATES) {
      let matched = 0; for (const x of rel) if (T.ivs.includes(x)) matched++;
      if (matched < 2) continue;
      const missing = T.ivs.filter(x => !rel.includes(x)).length, extra = pcs.length - matched;
      const score = extra * 10 + missing * 6 - matched * 2 + (r === bassPc ? 0 : 1.5) + (T.fifth === 7 ? 0 : 0.1);
      if (!best || score < best.score) best = { score, r, T };
    }
  }
  if (!best) return { root: bassPc, thirdPc: -1, fifthPc: -1, seventhPc: -1 };
  const { r, T } = best;
  return {
    root: r,
    thirdPc: T.third >= 0 ? (r + T.third) % 12 : -1,
    fifthPc: T.fifth >= 0 ? (r + T.fifth) % 12 : -1,
    seventhPc: T.seventh >= 0 ? (r + T.seventh) % 12 : -1,
  };
}

// Shape cost matching js/fingering.js so refingered chords feel natural.
function shapeCost(sorted, f, hand, handId) {
  let c = 0;
  for (let i = 0; i < sorted.length; i++) {
    const m = sorted[i].midi;
    if (L.isBlack(m)) c += f[i] === 1 ? (sorted.length > 1 ? 0.8 : 2) : f[i] === 5 ? 0.4 : 0;
    if (i) c += 0.45 * Math.abs(side(hand) * (L.keyPos(m) - L.keyPos(sorted[i - 1].midi)) - (f[i] - f[i - 1]));
  }
  if (sorted.length > 1) {
    const ft = H.fit(sorted.map((n, i) => ({ hand, midi: n.midi, finger: f[i] })), handId);
    c += ft === 'wide' ? 1000 : ft === 'stretch' ? 1.2 : 0;
    const low = hand === 'right' ? sorted : [...sorted].reverse(), ff = hand === 'right' ? f : [...f].reverse();
    if (sorted.length === 3 && SHAPES[hand][low.slice(1).map((k, i) => stepSize(k.midi - low[i].midi)).join()] === ff.join('')) c -= 1.6;
    if (sorted.length === 2 && Math.abs(sorted[1].midi - sorted[0].midi) === 12 && f[0] === 1 && f[1] === 5) c -= 1;
  } else if (f[0] === 4) c += 0.05;
  return c;
}

// Finds a non-wide ordered fingering for chord, honouring locked fingers.
function validFingerings(chord, hand, handId, locked) {
  if (!chord.length) return [[]];
  if (chord.length > 5) return [];
  const sorted = sortOut(chord, hand);
  for (let i = 1; i < sorted.length; i++) if (sorted[i].midi === sorted[i - 1].midi) return [];
  const out = [];
  for (const f of COMBOS[sorted.length]) {
    let ok = true;
    if (locked) for (let i = 0; i < sorted.length; i++) if (locked.has(sorted[i].id) && locked.get(sorted[i].id) !== f[i]) { ok = false; break; }
    if (!ok) continue;
    if (H.fit(sorted.map((n, i) => ({ hand, midi: n.midi, finger: f[i] })), handId) === 'wide') continue;
    out.push({ f, sorted });
  }
  return out;
}

function lockedForStep(hs, si, changedTimes) {
  const s = hs[si], prevT = si > 0 ? hs[si - 1].t : -Infinity, locked = new Map();
  for (const h of s.held) {
    if (h.t !== prevT && !changedTimes.has(h.t) && h.hand === h.origHand && h.midi === h.origMidi) locked.set(h.id, h.finger);
  }
  return locked;
}

// Checks whether step si can be fingered without 'wide', also checking if a held note from neighbour si-1 can take its chosen finger there.
function stepFitsAt(hs, si, hand, handId, changedTimes) {
  if (si < 0 || si >= hs.length) return true;
  const s = hs[si], chord = [...s.held, ...s.notes];
  const locked = lockedForStep(hs, si, changedTimes);
  const opts = validFingerings(chord, hand, handId, locked);
  if (!opts.length) return false;
  const prevT = si > 0 ? hs[si - 1].t : -Infinity;
  const prevHeld = s.held.filter(h => h.t === prevT);
  if (!prevHeld.length) return true;
  // Step si-2 is outside the neighbour window of si, so held notes from <= si-2 stay locked unless already changed.
  const prevLocked = new Map();
  for (const h of hs[si - 1].held) {
    if (!changedTimes.has(h.t) && h.hand === h.origHand && h.midi === h.origMidi) prevLocked.set(h.id, h.finger);
  }
  const prevChord = [...hs[si - 1].held, ...hs[si - 1].notes];
  for (const opt of opts) {
    const pin = new Map(prevLocked);
    let clash = false;
    for (const h of prevHeld) {
      const idx = opt.sorted.findIndex(x => x.id === h.id);
      if (pin.has(h.id) && pin.get(h.id) !== opt.f[idx]) { clash = true; break; }
      pin.set(h.id, opt.f[idx]);
    }
    if (!clash && validFingerings(prevChord, hand, handId, pin).length) return true;
  }
  return false;
}

function checkNoCrossNoDup(notes, start, end) {
  const times = [start];
  for (const n of notes) if (n.alive && n.t > start + EPS && n.t < end - EPS) times.push(n.t);
  for (const t of new Set(times)) {
    const all = soundingAt(notes, t, null);
    if (new Set(all.map(n => n.midi)).size < all.length) return false;
    let maxL = -Infinity, minR = Infinity;
    for (const n of all) if (n.hand === 'left') { if (n.midi > maxL) maxL = n.midi; } else { if (n.midi < minR) minR = n.midi; }
    if (maxL >= minR) return false;
  }
  return true;
}

function canReachSilent(notes, note, toHand) {
  const hs = stepsOf(notes, toHand), pos = L.keyPos(note.midi);
  let prev = null, next = null;
  for (const s of hs) {
    if (s.t < note.t - EPS) prev = s;
    else if (s.t >= note.t + note.d - EPS && !next) { next = s; break; }
  }
  const avg = ns => ns.reduce((a, b) => a + L.keyPos(b.midi), 0) / ns.length;
  if (prev) {
    const prevEnd = Math.max(...[...prev.held, ...prev.notes].map(x => x.t + x.d)), gap = note.t - prevEnd, dist = Math.abs(pos - avg(prev.notes));
    if (gap <= 0.25 + EPS && dist > 8) return false;
    if (gap <= 0.5 + EPS && dist > 12) return false;
  }
  if (next) {
    const gap = next.t - (note.t + note.d), dist = Math.abs(pos - avg(next.notes));
    if (gap <= 0.25 + EPS && dist > 8) return false;
    if (gap <= 0.5 + EPS && dist > 12) return false;
  }
  return true;
}

function canMoveNoteToOther(notes, note, handId, origRhTop, changedTimes) {
  if (note.isTune) return false;
  const fromHand = note.hand, toHand = other(fromHand);
  if (toHand === 'left' ? note.midi > 84 : note.midi < 36) return false;
  // Other hand is not free if it plays a moving line while this note would have to be held.
  if (notes.some(x => x.alive && x.hand === toHand && x.t > note.t + EPS && x.t < note.t + note.d - EPS)) return false;
  if (notes.some(x => x.alive && x.hand === toHand && x.midi === note.midi && x.t < note.t + note.d - EPS && x.t + x.d > note.t + EPS)) return false;
  if (toHand === 'right' && origRhTop.has(note.t) && note.midi >= origRhTop.get(note.t)) return false;
  const otherNow = soundingAt(notes, note.t, toHand);
  if (toHand === 'left' && otherNow.length && note.midi <= Math.min(...otherNow.map(x => x.midi))) return false;
  if (!otherNow.length && !canReachSilent(notes, note, toHand)) return false;
  note.hand = toHand;
  let ok = checkNoCrossNoDup(notes, note.t, note.t + note.d);
  if (ok) {
    const toSteps = stepsOf(notes, toHand), si = toSteps.findIndex(s => s.t === note.t);
    ok = stepFitsAt(toSteps, si, toHand, handId, changedTimes[toHand]);
  }
  note.hand = fromHand;
  return ok;
}

// Validates (and optionally commits) an atomic action sequence at (hand, t).
function runAction(notes, hand, t, ops, handId, origRhTop, changedTimes, commit, changes) {
  const hs0 = stepsOf(notes, hand), si0 = hs0.findIndex(s => s.t === t);
  if (si0 < 0) return false;
  const s0 = hs0[si0], allBefore = soundingAt(notes, t, null);
  const roles = analyzeChord(allBefore);
  const origBassPc = allBefore.length ? Math.min(...allBefore.map(n => n.midi)) % 12 : -1;
  const hadThird = roles.thirdPc >= 0 && allBefore.some(n => n.midi % 12 === roles.thirdPc);
  const hadSeventh = roles.seventhPc >= 0 && allBefore.some(n => n.midi % 12 === roles.seventhPc);

  // Tier 0: refinger only.
  if (ops.length === 1 && ops[0].kind === 'finger') {
    if (!stepFitsAt(hs0, si0, hand, handId, changedTimes[hand])) return false;
    if (commit) changedTimes[hand].add(t);
    return true;
  }

  const saved = new Map();
  const snap = n => { if (!saved.has(n)) saved.set(n, { alive: n.alive, hand: n.hand, midi: n.midi, d: n.d }); };
  const rollback = () => { for (const [n, v] of saved) Object.assign(n, v); return false; };
  const touched = [], newChanges = [];
  let onlyShort = true, movedToOther = false, shiftedNotes = [];

  for (const op of ops) {
    if (op.kind === 'short') {
      const h = s0.held.find(n => n.alive && n.hand === hand && n.midi === op.midi && n.t + n.d > t + EPS);
      if (!h || h.isTune || t - h.t <= EPS) return rollback();
      snap(h);
      const newD = round960(t - h.t);
      if (newD <= EPS) return rollback();
      h.d = newD;
      touched.push(h);
      newChanges.push({ bar: h.bar, t: h.tBar, hand: h.hand, kind: 'short', midi: h.midi, to: newD });
    } else if (op.kind === 'other') {
      onlyShort = false;
      const n = s0.notes.find(x => x.alive && x.hand === hand && x.midi === op.midi);
      if (!n || !canMoveNoteToOther(notes, n, handId, origRhTop, changedTimes)) return rollback();
      snap(n);
      const toHand = other(hand);
      n.hand = toHand;
      movedToOther = true;
      touched.push(n);
      newChanges.push({ bar: n.bar, t: n.tBar, hand, kind: 'other', midi: n.midi, to: toHand });
    } else if (op.kind === 'out') {
      onlyShort = false;
      const n = s0.notes.find(x => x.alive && x.hand === hand && x.midi === op.midi);
      if (!n || n.isTune) return rollback();
      const curAll = soundingAt(notes, t, null);
      const pc = n.midi % 12, countPc = curAll.filter(x => x.midi % 12 === pc).length;
      if (countPc < 2 && pc !== roles.fifthPc) return rollback();
      snap(n);
      n.alive = false;
      touched.push(n);
      newChanges.push({ bar: n.bar, t: n.tBar, hand, kind: 'out', midi: n.midi });
    } else if (op.kind === 'octave') {
      onlyShort = false;
      if (hand !== 'left') return rollback();
      const n = s0.notes.find(x => x.alive && x.hand === 'left' && x.midi === op.midi);
      if (!n || n.isTune) return rollback();
      const curLeft = [...s0.held, ...s0.notes].filter(x => x.alive && x.hand === 'left' && x.t + x.d > t + EPS);
      if (n.midi !== Math.min(...curLeft.map(x => x.midi))) return rollback();
      const toMidi = op.to ?? n.midi + 12;
      snap(n);
      n.midi = toMidi;
      shiftedNotes.push(n);
      touched.push(n);
      newChanges.push({ bar: n.bar, t: n.tBar, hand: 'left', kind: 'octave', midi: op.midi, to: toMidi });
    } else {
      return rollback();
    }
  }

  // Verify musical and physical invariants on the resulting state.
  const allAfter = soundingAt(notes, t, null);
  if (!allAfter.length) return rollback();
  if (!onlyShort) {
    if (origBassPc >= 0 && Math.min(...allAfter.map(n => n.midi)) % 12 !== origBassPc) return rollback();
    if (hadThird && !allAfter.some(n => n.midi % 12 === roles.thirdPc)) return rollback();
    if (hadSeventh && !allAfter.some(n => n.midi % 12 === roles.seventhPc)) return rollback();
  }
  for (const n of shiftedNotes) {
    if (!checkNoCrossNoDup(notes, n.t, n.t + n.d)) return rollback();
  }
  if (movedToOther) {
    const toHand = other(hand), toSteps = stepsOf(notes, toHand), tsi = toSteps.findIndex(s => s.t === t);
    if (!stepFitsAt(toSteps, tsi, toHand, handId, changedTimes[toHand])) return rollback();
  }
  const hs1 = stepsOf(notes, hand), si1 = hs1.findIndex(s => s.t === t);
  if (si1 >= 0 && !stepFitsAt(hs1, si1, hand, handId, changedTimes[hand])) return rollback();
  for (const n of shiftedNotes) {
    for (let k = si1 + 1; k < hs1.length && hs1[k].t < n.t + n.d - EPS; k++) {
      if (!stepFitsAt(hs1, k, hand, handId, changedTimes[hand])) return rollback();
    }
  }

  if (!commit) return (rollback(), true);
  changedTimes[hand].add(t);
  if (movedToOther) changedTimes[other(hand)].add(t);
  for (const c of newChanges) changes.push(c);
  return true;
}

// Lists valid candidate action specs for step (hand, t) in strict teachers' order.
function candidatesForStep(notes, hand, t, handId, origRhTop, changedTimes, includeMulti) {
  const hs = stepsOf(notes, hand), si = hs.findIndex(s => s.t === t);
  if (si < 0) return [];
  const s = hs[si], chord = [...s.held, ...s.notes], allAtT = soundingAt(notes, t, null);
  const roles = analyzeChord(allAtT);
  const pcCounts = new Map(); for (const n of allAtT) pcCounts.set(n.midi % 12, (pcCounts.get(n.midi % 12) || 0) + 1);
  const minBass = Math.min(...allAtT.map(n => n.midi));
  const raw = [];

  // 0. Refinger only (no note change).
  raw.push([{ kind: 'finger' }]);

  // 1. Other hand takes the inner note.
  const innerMidi = hand === 'left' ? Math.max(...chord.map(n => n.midi)) : Math.min(...chord.map(n => n.midi));
  const innerNote = s.notes.find(n => n.midi === innerMidi && !n.isTune);
  if (innerNote && chord.length >= 2) raw.push([{ kind: 'other', midi: innerNote.midi }]);

  // 2. A held note lets go earlier when that alone solves it (never cut a tune note).
  const shortableHeld = s.held.filter(h => !h.isTune);
  if (shortableHeld.length) {
    const startAvg = s.notes.reduce((a, b) => a + L.keyPos(b.midi), 0) / s.notes.length;
    const heldOrder = [...shortableHeld].sort((a, b) => (Math.abs(L.keyPos(b.midi) - startAvg) - Math.abs(L.keyPos(a.midi) - startAvg)) || ((t - b.t) - (t - a.t)));
    for (const h of heldOrder) raw.push([{ kind: 'short', midi: h.midi }]);
    if (heldOrder.length >= 2) {
      for (let i = 0; i < heldOrder.length; i++) for (let j = i + 1; j < heldOrder.length; j++) {
        raw.push([{ kind: 'short', midi: heldOrder[i].midi }, { kind: 'short', midi: heldOrder[j].midi }]);
      }
      if (heldOrder.length > 2) raw.push(heldOrder.map(h => ({ kind: 'short', midi: h.midi })));
    }
  }

  // 3a. Leave out a doubled note (prefer non-bass, non-3rd/7th, inner side).
  const doubled = s.notes.filter(n => !n.isTune && pcCounts.get(n.midi % 12) >= 2).sort((a, b) => {
    const ab = +(a.midi === minBass) - +(b.midi === minBass); if (ab) return ab;
    const ae = +(a.midi % 12 === roles.thirdPc || a.midi % 12 === roles.seventhPc) - +(b.midi % 12 === roles.thirdPc || b.midi % 12 === roles.seventhPc); if (ae) return ae;
    return hand === 'left' ? b.midi - a.midi : a.midi - b.midi;
  });
  for (const n of doubled) raw.push([{ kind: 'out', midi: n.midi }]);
  for (let i = 0; i < doubled.length; i++) for (let j = i + 1; j < doubled.length; j++) {
    raw.push([{ kind: 'out', midi: doubled[i].midi }, { kind: 'out', midi: doubled[j].midi }]);
  }

  // 3b. Leave out the fifth.
  const fifths = roles.fifthPc >= 0 ? s.notes.filter(n => !n.isTune && n.midi % 12 === roles.fifthPc) : [];
  for (const n of fifths) raw.push([{ kind: 'out', midi: n.midi }]);

  // 4. Move the outer note of the left hand one octave inwards.
  const outerLeft = hand === 'left' ? s.notes.find(n => n.midi === Math.min(...chord.map(x => x.midi))) : null;
  if (outerLeft) raw.push([{ kind: 'octave', midi: outerLeft.midi, to: outerLeft.midi + 12 }]);

  // 5. Multi-step combinations (only when single rules cannot solve a wide chord, e.g. C2+G2+E3).
  if (includeMulti) {
    const multi = [];
    if (innerNote) {
      for (const h of shortableHeld) multi.push([{ kind: 'other', midi: innerNote.midi }, { kind: 'short', midi: h.midi }]);
      for (const n of doubled) if (n.midi !== innerNote.midi) multi.push([{ kind: 'other', midi: innerNote.midi }, { kind: 'out', midi: n.midi }]);
      for (const n of fifths) if (n.midi !== innerNote.midi) multi.push([{ kind: 'other', midi: innerNote.midi }, { kind: 'out', midi: n.midi }]);
      if (outerLeft && outerLeft.midi !== innerNote.midi) multi.push([{ kind: 'other', midi: innerNote.midi }, { kind: 'octave', midi: outerLeft.midi, to: outerLeft.midi + 12 }]);
    }
    for (const h of shortableHeld) {
      for (const n of doubled) multi.push([{ kind: 'short', midi: h.midi }, { kind: 'out', midi: n.midi }]);
      for (const n of fifths) multi.push([{ kind: 'short', midi: h.midi }, { kind: 'out', midi: n.midi }]);
      if (outerLeft) multi.push([{ kind: 'short', midi: h.midi }, { kind: 'octave', midi: outerLeft.midi, to: outerLeft.midi + 12 }]);
    }
    for (const d of doubled) {
      for (const f of fifths) if (f.midi !== d.midi) multi.push([{ kind: 'out', midi: d.midi }, { kind: 'out', midi: f.midi }]);
      if (outerLeft && outerLeft.midi !== d.midi) multi.push([{ kind: 'out', midi: d.midi }, { kind: 'octave', midi: outerLeft.midi, to: outerLeft.midi + 12 }]);
    }
    for (const f of fifths) {
      if (outerLeft && outerLeft.midi !== f.midi) multi.push([{ kind: 'out', midi: f.midi }, { kind: 'octave', midi: outerLeft.midi, to: outerLeft.midi + 12 }]);
    }
    for (const d of doubled) for (const f of fifths) if (outerLeft && f.midi !== d.midi && outerLeft.midi !== d.midi && outerLeft.midi !== f.midi) {
      multi.push([{ kind: 'out', midi: d.midi }, { kind: 'out', midi: f.midi }, { kind: 'octave', midi: outerLeft.midi, to: outerLeft.midi + 12 }]);
    }
    raw.push(...multi);
  }

  const seen = new Set(), out = [];
  for (const ops of raw) {
    const key = ops.map(o => `${o.kind}:${o.midi ?? ''}:${o.to ?? ''}`).join(';');
    if (seen.has(key)) continue;
    seen.add(key);
    if (runAction(notes, hand, t, ops, handId, origRhTop, changedTimes, false)) out.push(ops);
  }
  return out;
}

function patternKey(notes, hand, step) {
  const sm = step.notes.map(n => n.midi).sort((a, b) => a - b).join(',');
  const hm = step.held.map(n => n.midi).sort((a, b) => a - b).join(',');
  const maxEnd = Math.max(...step.notes.map(n => n.t + n.d));
  const otherSilent = !notes.some(n => n.alive && n.hand === other(hand) && n.t < maxEnd - EPS && n.t + n.d > step.t + EPS);
  return `${hand}|${sm}|${hm}|${otherSilent ? 1 : 0}`;
}

// Transition cost between two steps, matching FINGERING-SKILL.md and js/fingering.js.
function moveCost(a, fa, b, fb, hand, pause) {
  const s = side(hand);
  if (a.length === 1 && b.length === 1) {
    const dx = s * (L.keyPos(b[0].midi) - L.keyPos(a[0].midi)), p = fa[0], q = fb[0], df = q - p, far = Math.abs(dx);
    let c;
    if (!dx) c = p === q ? 0 : 1.5;
    else if (p === q) c = 4 + far * 0.1;
    else if (dx > 0 === df > 0) { const off = Math.abs(dx - df); c = off <= 0.5 ? 0 : far < Math.abs(df) ? off * 0.9 : far <= Math.abs(df) + 3 ? off * 0.35 : 3.5 + far * 0.1; }
    else if (dx > 0 && q === 1 && far <= 3) c = p === 5 ? 40 : 2 + (p === 2 ? 1.8 : 0) + Math.max(0, far - 1) * 0.6;
    else if (dx < 0 && p === 1 && far <= 3) c = q === 5 ? 40 : 2 + (q === 2 ? 1.8 : 0) + Math.max(0, far - 1) * 0.6;
    else c = q === 1 && p !== 5 || p === 1 && q !== 5 ? 5 + far * 0.1 : 14;
    return pause ? c * 0.25 : c;
  }
  const mid = (k, f) => k.reduce((sum, n, i) => sum + s * L.keyPos(n.midi) - f[i], 0) / k.length;
  let c = Math.abs(mid(b, fb) - mid(a, fa)) * 0.1;
  b.forEach((n, i) => { const j = a.findIndex(o => o.midi === n.midi); if (j >= 0 && fa[j] !== fb[i]) c += 0.8; });
  return pause ? c * 0.4 : c;
}

function travelStep(was, notes, handId, pause) {
  const now = P.zone(notes, handId);
  if (!was) return { cost: 0, zone: now };
  const lo = Math.max(was[0], now[0]), hi = Math.min(was[1], now[1]);
  if (lo <= hi) return { cost: 0, zone: [lo, hi] };
  const right = now[0] > was[1], d = right ? now[0] - was[1] : was[0] - now[1];
  return { cost: (1 + 0.7 * d) * (pause ? 0.5 : 1), zone: right ? [now[0], Math.min(now[1], now[0] + 1.5)] : [Math.max(now[0], now[1] - 1.5), now[1]] };
}

// Re-fingers only changed steps and their immediate neighbours using HandTypes.fit and HandPath.
function refingerHand(notes, hand, handId, changedSet) {
  const hs = stepsOf(notes, hand), N = hs.length;
  if (!N) return;
  const isChanged = hs.map(s => changedSet.has(s.t) || [...s.held, ...s.notes].some(n => n.hand !== n.origHand || n.midi !== n.origMidi));
  const isMutable = hs.map((_, i) => isChanged[i] || (i > 0 && isChanged[i - 1]) || (i + 1 < N && isChanged[i + 1]));
  const patternFingers = new Map();

  for (let i = 0; i < N; ) {
    if (!isMutable[i]) { i++; continue; }
    const a = i; while (i < N && isMutable[i]) i++;
    const b = i - 1;
    const prevLocked = a > 0 ? hs[a - 1] : null, nextLocked = b + 1 < N ? hs[b + 1] : null;
    // Notes starting before a that remain held into [a..b] have locked fingers.
    const initHeld = notes.filter(n => n.alive && n.hand === hand && n.t < hs[a].t - EPS && n.t + n.d > hs[a].t + EPS)
      .map(n => ({ n, midi: n.midi, f: n.finger, end: n.t + n.d }));
    const initKeys = prevLocked ? sortOut(prevLocked.notes, hand) : null;
    const initF = initKeys ? initKeys.map(n => n.finger) : null;
    const initZone = prevLocked ? P.zone([...prevLocked.held, ...prevLocked.notes], handId) : null;
    let beam = [{ cost: 0, zone: initZone, keys: initKeys, f: initF, held: initHeld, back: null }];

    for (let k = a; k <= b; k++) {
      const s = hs[k], startKeys = sortOut(s.notes, hand);
      const prevStep = k > 0 ? hs[k - 1] : null;
      const pause = !!prevStep && (s.t - prevStep.t >= 2 || Math.max(...[...prevStep.held, ...prevStep.notes].map(n => n.t + n.d)) <= s.t - 0.5);
      const pKey = startKeys.map(n => n.midi).join(','), again = isChanged[k] ? patternFingers.get(pKey) : null;
      const allCombos = COMBOS[Math.min(5, startKeys.length)];
      const next = [];

      for (const st of beam) {
        const activeHeld = st.held.filter(h => h.end > s.t + EPS);
        for (const f of allCombos) {
          const combined = [...activeHeld.map(h => ({ id: h.n.id, midi: h.midi, f: h.f, held: true })), ...startKeys.map((n, j) => ({ id: n.id, midi: n.midi, f: f[j], held: false }))]
            .sort((u, v) => side(hand) * (L.keyPos(u.midi) - L.keyPos(v.midi)));
          let illegal = 0;
          for (let m = 1; m < combined.length; m++) {
            if (combined[m].f <= combined[m - 1].f) { illegal += 1e6; break; }
          }
          const comboNotes = combined.map(c => ({ hand, midi: c.midi, finger: c.f }));
          let c = st.cost + illegal + shapeCost(combined, combined.map(x => x.f), hand, handId);
          if (st.keys) c += moveCost(st.keys, st.f, startKeys, f, hand, pause);
          const tr = travelStep(st.zone, comboNotes, handId, pause);
          c += tr.cost;
          if (!isChanged[k]) {
            if (startKeys.every((n, j) => f[j] === n.origFinger)) c -= 2.2;
          } else {
            startKeys.forEach((n, j) => { if (n.hand === n.origHand && n.midi === n.origMidi && f[j] === n.origFinger) c -= 0.2; });
            if (again && again === f.join(',')) c -= 1.5;
          }
          const newHeld = [...activeHeld, ...startKeys.map((n, j) => ({ n, midi: n.midi, f: f[j], end: n.t + n.d }))];
          next.push({ cost: c, zone: tr.zone, keys: startKeys, f, held: newHeld, back: st });
        }
      }
      next.sort((u, v) => u.cost - v.cost);
      beam = [];
      const seen = new Map();
      for (const st of next) {
        const id = `${st.f.join()}/${st.held.filter(h => h.end > s.t + EPS).map(h => h.f).join()}/${Math.round(st.zone[0])},${Math.round(st.zone[1])}`;
        const cnt = seen.get(id) || 0;
        if (cnt < 4) { seen.set(id, cnt + 1); beam.push(st); if (beam.length === 64) break; }
      }
    }

    // Score the join to the locked step after the island (and any notes held past b).
    if (nextLocked) {
      const nKeys = sortOut(nextLocked.notes, hand), nF = nKeys.map(n => n.finger);
      const lastS = hs[b], pause = nextLocked.t - lastS.t >= 2 || Math.max(...[...lastS.held, ...lastS.notes].map(n => n.t + n.d)) <= nextLocked.t - 0.5;
      for (const st of beam) {
        st.cost += moveCost(st.keys, st.f, nKeys, nF, hand, pause);
        // Check every locked step after b where a note from [a..b] stays held.
        for (let m = b + 1; m < N; m++) {
          const lockedS = hs[m], carried = st.held.filter(h => h.end > lockedS.t + EPS);
          if (!carried.length) break;
          const rest = [...lockedS.held.filter(x => !carried.some(h => h.n.id === x.id)), ...lockedS.notes];
          const comb = [...carried.map(h => ({ midi: h.midi, f: h.f })), ...rest.map(x => ({ midi: x.midi, f: x.finger }))]
            .sort((u, v) => side(hand) * (L.keyPos(u.midi) - L.keyPos(v.midi)));
          for (let q = 1; q < comb.length; q++) if (comb[q].f <= comb[q - 1].f) st.cost += 1e6;
          if (H.fit(comb.map(x => ({ hand, midi: x.midi, finger: x.f })), handId) === 'wide') st.cost += 1000;
        }
        const carriedNext = st.held.filter(h => h.end > nextLocked.t + EPS);
        const nextChord = [...carriedNext.map(h => ({ hand, midi: h.midi, finger: h.f })), ...nextLocked.notes.map(x => ({ hand, midi: x.midi, finger: x.finger }))];
        st.cost += travelStep(st.zone, nextChord, handId, pause).cost;
      }
      beam.sort((u, v) => u.cost - v.cost);
    }

    // Backtrack and apply chosen fingers.
    let cur = beam[0];
    const chosen = [];
    for (let k = b; k >= a; k--) { chosen.unshift(cur.f); cur = cur.back; }
    for (let k = a; k <= b; k++) {
      const startKeys = sortOut(hs[k].notes, hand), f = chosen[k - a];
      startKeys.forEach((n, j) => { n.finger = f[j] ?? 5; });
      if (isChanged[k]) {
        const pKey = startKeys.map(n => n.midi).join(',');
        if (!patternFingers.has(pKey)) patternFingers.set(pKey, f.join(','));
      }
    }
  }
}

function make(song, handId) {
  const bars = song.whole.bars;
  const notes = song.whole.notes.map(n => {
    const tBar = round960(n.t - bars[n.bar - 1]);
    const t = round960(bars[n.bar - 1] + tBar);
    const d = n.d > 1 / 480 ? round960(bars[n.bar - 1] + tBar + n.d) - t : n.d;
    return {
      id: n.id, bar: n.bar, tBar, t, d, midi: n.midi, hand: n.hand, finger: n.finger,
      alive: true, origHand: n.hand, origMidi: n.midi, origD: d, origFinger: n.finger, isTune: false,
    };
  });

  // Record original tune (top right-hand note at each right-hand onset).
  const origRhTop = new Map();
  for (const n of notes) if (n.hand === 'right') {
    const cur = origRhTop.get(n.t);
    if (cur === undefined || n.midi > cur) origRhTop.set(n.t, n.midi);
  }
  for (const n of notes) if (n.hand === 'right' && n.midi === origRhTop.get(n.t)) n.isTune = true;

  const changes = [], changedTimes = { right: new Set(), left: new Set() }, decided = new Map();
  const isWideStep = (s, hand) => H.fit([...s.held, ...s.notes], handId) === 'wide';

  // Collect all initially wide places in chronological order.
  const queue = [];
  for (const hand of L.HANDS) {
    for (const s of stepsOf(notes, hand)) if (isWideStep(s, hand)) queue.push({ hand, t: s.t });
  }
  queue.sort((a, b) => a.t - b.t || (a.hand === 'right' ? -1 : 1));

  for (let qi = 0; qi < queue.length; qi++) {
    const { hand, t } = queue[qi];
    const hs = stepsOf(notes, hand), si = hs.findIndex(s => s.t === t);
    if (si < 0 || !isWideStep(hs[si], hand)) continue;
    const pk = patternKey(notes, hand, hs[si]);

    if (decided.has(pk)) {
      const savedOps = decided.get(pk);
      if (savedOps && runAction(notes, hand, t, savedOps, handId, origRhTop, changedTimes, true, changes)) continue;
      if (!savedOps) continue;
      // Fallback only if context made the pattern's action illegal here.
      const alt = candidatesForStep(notes, hand, t, handId, origRhTop, changedTimes, false);
      const pick = alt[0] || candidatesForStep(notes, hand, t, handId, origRhTop, changedTimes, true)[0];
      if (pick) runAction(notes, hand, t, pick, handId, origRhTop, changedTimes, true, changes);
      continue;
    }

    // Gather all remaining wide occurrences of the same pattern so they change the same way.
    const hsByT = new Map(hs.map(s => [s.t, s]));
    const occs = [{ hand, t }];
    for (let qj = qi + 1; qj < queue.length; qj++) {
      if (queue[qj].hand !== hand) continue;
      const s2 = hsByT.get(queue[qj].t);
      if (s2 && isWideStep(s2, hand) && patternKey(notes, hand, s2) === pk) occs.push(queue[qj]);
    }

    let cands = candidatesForStep(notes, hand, t, handId, origRhTop, changedTimes, false);
    const pickBest = list => {
      if (!list.length) return null;
      if (occs.length === 1) return list[0];
      let bestOps = null, bestCount = -1;
      for (const ops of list) {
        let okCount = 0;
        for (const o of occs) if (runAction(notes, o.hand, o.t, ops, handId, origRhTop, changedTimes, false)) okCount++;
        if (okCount === occs.length) return ops;
        if (okCount > bestCount) { bestCount = okCount; bestOps = ops; }
      }
      return bestOps;
    };

    let chosen = pickBest(cands);
    // Only consider multi-step combos if no single rule works for all occurrences.
    if (!chosen || (occs.length > 1 && !occs.every(o => runAction(notes, o.hand, o.t, chosen, handId, origRhTop, changedTimes, false)))) {
      const multiCands = candidatesForStep(notes, hand, t, handId, origRhTop, changedTimes, true);
      const multiBest = pickBest(multiCands);
      if (multiBest && (!chosen || occs.filter(o => runAction(notes, o.hand, o.t, multiBest, handId, origRhTop, changedTimes, false)).length > occs.filter(o => runAction(notes, o.hand, o.t, chosen, handId, origRhTop, changedTimes, false)).length)) {
        chosen = multiBest;
      }
    }

    decided.set(pk, chosen);
    if (chosen) runAction(notes, hand, t, chosen, handId, origRhTop, changedTimes, true, changes);
  }

  for (const hand of L.HANDS) refingerHand(notes, hand, handId, changedTimes[hand]);

  const alive = notes.filter(n => n.alive);
  const left = H.tooWide({ notes: alive }, 'both', handId).length;
  const outNotes = alive.map(n => ({ bar: n.bar, t: n.tBar, midi: n.midi, d: n.d, hand: n.hand, finger: n.finger, id: n.id }));
  changes.sort((a, b) => a.bar - b.bar || a.t - b.t || (a.hand === 'right' ? -1 : 1) || a.midi - b.midi);
  return { notes: outNotes, changes, left };
}

globalThis.FitHand = { look, make };
}
