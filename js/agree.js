// Merges 1-5 OMR readings of the same staff into one stronger reading, and marks doubt.
// Plain JS global: Agree.merge(readings, { size }?), Agree.fit(lines).
{
const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const LIFT = { '#': 1, '##': 2, b: -1, bb: -2 };
const META = new WeakMap();

const grid = t => Math.round(t * 960) / 960;
const clamp01 = v => (typeof v === 'number' && Number.isFinite(v)) ? Math.max(0, Math.min(1, v)) : 0.5;

function tokR(t) { return typeof t?.r === 'string' ? t.r : ''; }
function tokP(t) { return typeof t?.p === 'string' ? t.p : ''; }
function tokL(t) { return typeof t?.l === 'string' ? t.l : ''; }
function tokPos(t) { return typeof t?.pos === 'string' ? t.pos : ''; }
function tokS(t) { return typeof t?.s === 'string' ? t.s : ''; }
function isRestTok(t) { return /^rest_/.test(tokR(t)); }
function tokSure(t) {
  const s = t?.sure;
  if (!Array.isArray(s)) return [0.5, 0.5, 0.5, 0.5];
  return [clamp01(s[0]), clamp01(s[1]), clamp01(s[2]), clamp01(s[3])];
}
function tokX(t) {
  return Array.isArray(t?.at) && typeof t.at[0] === 'number' && Number.isFinite(t.at[0]) ? t.at[0] : null;
}
function cloneTok(t, overrides) {
  const out = { ...t };
  if (Array.isArray(t?.sure)) out.sure = [...t.sure];
  if (Array.isArray(t?.at)) out.at = [...t.at];
  if (overrides) Object.assign(out, overrides);
  return out;
}

function beats(r) {
  if (!r || typeof r !== 'string') return 0;
  if (/^rest_\d+m$/.test(r)) return 4;
  const m = /_(\d+)(G?)(\.*)$/.exec(r);
  if (!m || m[2]) return 0;
  const n = +m[1] || 1;
  return (4 / n) * (2 - 0.5 ** m[3].length);
}

function plainDuration(d) {
  if (!d || d <= 0) return d;
  for (const k of [3, 5, 7]) {
    const n = 4 / d;
    if (Math.abs(n % 1) < 1e-6 && n % k === 0) return d * k / (2 ** Math.floor(Math.log2(k)));
  }
  return d;
}

function parseTimeUnit(r) {
  if (!r || typeof r !== 'string') return 0;
  const parts = r.split('/');
  const den = parts.length > 1 ? +parts[1] : 0;
  return Number.isFinite(den) && den > 0 ? den : 0;
}

function parseTimeSize(r) {
  if (!r || typeof r !== 'string') return 0;
  const m = /(\d+)\/(\d+)/.exec(r);
  if (!m) return 0;
  const num = +m[1], den = +m[2];
  if (!num || !den) return 0;
  const v = grid((num * 4) / den);
  return v >= 1 && v <= 8 ? v : 0;
}

function diatonicPos(p) {
  if (!p || p.length !== 2) return null;
  const idx = 'CDEFGAB'.indexOf(p[0]);
  const oct = +p[1];
  if (idx < 0 || !Number.isFinite(oct)) return null;
  return oct * 7 + idx;
}

function pitchMidi(p, l) {
  if (!p || p.length !== 2 || STEP[p[0]] === undefined) return null;
  const oct = +p[1];
  if (!Number.isFinite(oct)) return null;
  return 12 * (oct + 1) + STEP[p[0]] + (LIFT[l] || 0);
}

function clefFamily(c) {
  if (!c || typeof c !== 'string') return '';
  const m = /^clef_([A-Z]\d*)(?:_(8va|8vb))?/.exec(c);
  if (m) return m[1] + (m[2] ? '_' + m[2] : '');
  return c;
}

function makeBar() {
  return {
    chords: [],
    endBarlines: [],
    suffixMeta: [],
    time: 0,
    beats: 0,
    whole: false,
    hasWhole: false,
    twoVoice: false,
    minX: null,
    maxX: null,
    span: 0
  };
}

function finalizeChord(g) {
  g.d = g.ds.length ? Math.min(...g.ds) : 0;
  g.isPureRest = g.members.length > 0 && g.notes.length === 0;
  g.isGrace = g.rests.length === 0 && g.d === 0;
  g.whole = g.members.length > 0 && g.members.every(t => /^rest_(0|\d+m)/.test(tokR(t)));
  let sx = 0, cx = 0;
  for (const t of g.members) {
    const x = tokX(t);
    if (x !== null) { sx += x; cx++; }
  }
  g.x = cx ? sx / cx : null;
  g.relX = null;
  g.sortedNotes = [...g.notes].sort((a, b) => {
    const da = diatonicPos(tokP(a)) ?? 9999;
    const db = diatonicPos(tokP(b)) ?? 9999;
    if (da !== db) return da - db;
    const ma = pitchMidi(tokP(a), tokL(a)) ?? 9999;
    const mb = pitchMidi(tokP(b), tokL(b)) ?? 9999;
    return ma - mb;
  });
  let sureSum = 0;
  for (const t of g.members) {
    const s = tokSure(t);
    sureSum += isRestTok(t) ? s[0] : Math.min(s[0], s[1], s[2]);
  }
  g.meanSure = g.members.length ? sureSum / g.members.length : 0.5;
}

function finalizeBar(bar) {
  let total = 0, minX = Infinity, maxX = -Infinity;
  let hasV1 = false, hasV2 = false;
  for (const c of bar.chords) {
    finalizeChord(c);
    if (!c.isGrace) total += c.d;
    if (c.x !== null) {
      if (c.x < minX) minX = c.x;
      if (c.x > maxX) maxX = c.x;
    }
    for (const t of c.members) {
      if (/2$/.test(tokPos(t))) hasV2 = true;
      else if (tokPos(t)) hasV1 = true;
    }
  }
  bar.beats = grid(total);
  bar.whole = bar.chords.length > 0 && bar.chords.every(c => c.whole);
  bar.hasWhole = bar.chords.some(c => c.whole);
  bar.twoVoice = hasV1 && hasV2;
  if (minX <= maxX) {
    bar.minX = minX;
    bar.maxX = maxX;
    bar.span = maxX - minX;
    if (bar.span > 8) {
      for (const c of bar.chords) {
        if (c.x !== null) c.relX = (c.x - bar.minX) / bar.span;
      }
    }
  } else {
    bar.minX = null;
    bar.maxX = null;
    bar.span = 0;
  }
}

function barFits(bar, size) {
  if (!bar || !size || size <= 0) return false;
  if (bar.whole) return true;
  if (Math.abs(bar.beats - size) < 1e-3) return true;
  if (bar.beats < size - 1e-6 && !bar.hasWhole) {
    let total = 0;
    for (const c of bar.chords) if (!c.isGrace) total += plainDuration(c.d);
    if (Math.abs(total - size) < 1e-3) return true;
  }
  return false;
}

function parseStaff(tokens) {
  const staff = {
    clef: null, clefTok: null,
    key: null, keyTok: null,
    time: null, timeTok: null,
    leadingMeta: [],
    leadingBarlines: [],
    bars: [],
    noteCount: 0,
    eventCount: 0,
    sureSum: 0,
    sureCount: 0
  };
  if (!Array.isArray(tokens)) return staff;
  let bar = makeBar();
  let seenMusic = false;
  let join = false;
  let pendingMeta = [];

  for (const raw of tokens) {
    if (!raw || typeof raw !== 'object') continue;
    const r = tokR(raw);
    if (!r) continue;
    if (r === 'chord') {
      if (bar.chords.length) {
        join = true;
        bar.chords[bar.chords.length - 1]._nextJoinTok = raw;
      }
      continue;
    }
    if (/barline|repeat/.test(r)) {
      join = false;
      if (!seenMusic && bar.chords.length === 0) {
        staff.leadingBarlines.push(raw);
      } else if (bar.chords.length > 0) {
        if (pendingMeta.length) { bar.suffixMeta.push(...pendingMeta); pendingMeta = []; }
        bar.endBarlines.push(raw);
        finalizeBar(bar);
        staff.bars.push(bar);
        bar = makeBar();
      } else if (staff.bars.length > 0) {
        staff.bars[staff.bars.length - 1].endBarlines.push(raw);
      }
      continue;
    }
    if (/^clef/.test(r)) {
      join = false;
      if (!seenMusic && bar.chords.length === 0 && !staff.clef) {
        staff.clef = r;
        staff.clefTok = raw;
      } else {
        pendingMeta.push(raw);
      }
      continue;
    }
    if (/^keySig/.test(r)) {
      join = false;
      if (!seenMusic && bar.chords.length === 0 && !staff.key) {
        staff.key = r;
        staff.keyTok = raw;
      } else {
        pendingMeta.push(raw);
      }
      continue;
    }
    if (/^timeSig/.test(r)) {
      join = false;
      if (!seenMusic && bar.chords.length === 0 && !staff.time) {
        staff.time = r;
        staff.timeTok = raw;
      } else {
        pendingMeta.push(raw);
      }
      bar.time = parseTimeUnit(r);
      continue;
    }
    if (!/^(note|rest)_/.test(r)) {
      join = false;
      if (!seenMusic && bar.chords.length === 0) staff.leadingMeta.push(raw);
      else pendingMeta.push(raw);
      continue;
    }

    seenMusic = true;
    const d = beats(r);
    const isRest = /^rest_/.test(r);
    const isGrace = !isRest && d === 0;

    if (join && bar.chords.length && !isGrace && !bar.chords[bar.chords.length - 1].isGrace) {
      const g = bar.chords[bar.chords.length - 1];
      g.joinToks.push(g._nextJoinTok || null);
      delete g._nextJoinTok;
      g.members.push(raw);
      if (isRest) g.rests.push(raw);
      else g.notes.push(raw);
      if (d > 0) g.ds.push(d);
      join = false;
    } else {
      if (bar.chords.length) delete bar.chords[bar.chords.length - 1]._nextJoinTok;
      join = false;
      const g = {
        members: [raw],
        notes: isRest ? [] : [raw],
        rests: isRest ? [raw] : [],
        joinToks: [],
        ds: d > 0 ? [d] : [],
        d,
        isPureRest: isRest,
        isGrace,
        whole: false,
        beforeMeta: pendingMeta.length ? pendingMeta : []
      };
      pendingMeta = [];
      bar.chords.push(g);
    }
    if (!isRest && !isGrace) {
      staff.noteCount++;
      const s = tokSure(raw);
      staff.sureSum += Math.min(s[0], s[1], s[2]);
      staff.sureCount++;
    }
  }
  if (bar.chords.length > 0) {
    if (pendingMeta.length) bar.suffixMeta.push(...pendingMeta);
    finalizeBar(bar);
    staff.bars.push(bar);
  } else if (pendingMeta.length) {
    if (staff.bars.length > 0) staff.bars[staff.bars.length - 1].suffixMeta.push(...pendingMeta);
    else staff.leadingMeta.push(...pendingMeta);
  }
  for (const b of staff.bars) staff.eventCount += b.chords.length;
  return staff;
}

// --- Chord & Member Distance ---

function singleNoteDist(a, b) {
  const pa = tokP(a), pb = tokP(b);
  const la = tokL(a), lb = tokL(b);
  let pCost = 0;
  if (pa === pb) {
    pCost = la === lb ? 0 : 0.25;
  } else {
    const da = diatonicPos(pa), db = diatonicPos(pb);
    if (da === null || db === null) pCost = 1.2;
    else {
      const dd = Math.abs(da - db);
      if (dd === 1) pCost = 0.42;
      else if (dd === 2) pCost = 0.85;
      else pCost = Math.min(2.4, 0.85 + 0.35 * (dd - 2));
      if (la !== lb) pCost += 0.15;
    }
  }
  const ra = tokR(a), rb = tokR(b);
  let rCost = 0;
  if (ra !== rb) {
    const ba = beats(ra) || 0.25, bb = beats(rb) || 0.25;
    rCost = 0.32 + 0.25 * Math.min(1, Math.abs(Math.log2(ba / bb)));
  }
  return pCost + rCost;
}

function memberDist(a, b) {
  const raRest = isRestTok(a), rbRest = isRestTok(b);
  if (raRest !== rbRest) return 2.6;
  const va = /2$/.test(tokPos(a)), vb = /2$/.test(tokPos(b));
  if (raRest && rbRest) {
    let c = 0;
    if (tokR(a) !== tokR(b)) {
      const ba = beats(tokR(a)) || 0.25, bb = beats(tokR(b)) || 0.25;
      c += 0.3 + 0.25 * Math.min(1, Math.abs(Math.log2(ba / bb)));
    }
    if (va !== vb) c += 0.25;
    return c;
  }
  return singleNoteDist(a, b) + (va !== vb ? 0.04 : 0);
}

function chordDist(a, b) {
  if (a.isGrace !== b.isGrace) return 3.2;
  let xCost = 0;
  if (a.relX !== null && b.relX !== null) {
    xCost = 0.45 * Math.abs(a.relX - b.relX);
  }
  if (a.isPureRest && b.isPureRest) {
    const ra = tokR(a.members[0]), rb = tokR(b.members[0]);
    let rCost = 0;
    if (ra !== rb) {
      const ba = a.d || 1, bb = b.d || 1;
      rCost = 0.45 * Math.min(1.5, Math.abs(Math.log2(ba / bb)) + 0.3);
    }
    return rCost + xCost;
  }
  if (a.isPureRest !== b.isPureRest) {
    const dClose = Math.abs((a.d || 0) - (b.d || 0)) < 1e-3;
    return (dClose ? 2.35 : 2.85) + xCost;
  }
  const na = a.sortedNotes, nb = b.sortedNotes;
  const m = na.length, n = nb.length;
  let noteCost = 0;
  if (m === 1 && n === 1) {
    noteCost = singleNoteDist(na[0], nb[0]);
  } else if (m === 0 || n === 0) {
    noteCost = 2.5;
  } else {
    const dp = Array.from({ length: m + 1 }, () => new Float64Array(n + 1));
    for (let i = 1; i <= m; i++) dp[i][0] = i * 1.1;
    for (let j = 1; j <= n; j++) dp[0][j] = j * 1.1;
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const sub = dp[i - 1][j - 1] + singleNoteDist(na[i - 1], nb[j - 1]);
        const del = dp[i - 1][j] + 1.1;
        const ins = dp[i][j - 1] + 1.1;
        dp[i][j] = sub < del ? (sub < ins ? sub : ins) : (del < ins ? del : ins);
      }
    }
    noteCost = dp[m][n] / Math.max(m, n);
  }
  // Small penalty if voice-rest attachment differs between two note chords
  const restDiff = a.rests.length !== b.rests.length ? 0.2 : 0;
  return noteCost + restDiff + xCost;
}

function chordIndelCost(c) {
  if (c.isGrace) return 1.1;
  return 1.5;
}

function alignChordSeq(seqA, seqB) {
  const m = seqA.length, n = seqB.length;
  const dp = Array.from({ length: m + 1 }, () => new Float64Array(n + 1));
  const bt = Array.from({ length: m + 1 }, () => new Uint8Array(n + 1));
  for (let i = 1; i <= m; i++) { dp[i][0] = dp[i - 1][0] + chordIndelCost(seqA[i - 1]); bt[i][0] = 2; }
  for (let j = 1; j <= n; j++) { dp[0][j] = dp[0][j - 1] + chordIndelCost(seqB[j - 1]); bt[0][j] = 3; }
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const sub = dp[i - 1][j - 1] + chordDist(seqA[i - 1], seqB[j - 1]);
      const del = dp[i - 1][j] + chordIndelCost(seqA[i - 1]);
      const ins = dp[i][j - 1] + chordIndelCost(seqB[j - 1]);
      if (sub <= del && sub <= ins) { dp[i][j] = sub; bt[i][j] = 1; }
      else if (del <= ins) { dp[i][j] = del; bt[i][j] = 2; }
      else { dp[i][j] = ins; bt[i][j] = 3; }
    }
  }
  const pairs = [];
  let i = m, j = n;
  while (i > 0 || j > 0) {
    const move = bt[i][j];
    if (move === 1) { pairs.push([i - 1, j - 1]); i--; j--; }
    else if (move === 2) { pairs.push([i - 1, -1]); i--; }
    else { pairs.push([-1, j - 1]); j--; }
  }
  pairs.reverse();
  return { cost: dp[m][n], pairs };
}

function chordSeqCost(seqA, seqB) {
  const m = seqA.length, n = seqB.length;
  let prev = new Float64Array(n + 1), curr = new Float64Array(n + 1);
  for (let j = 1; j <= n; j++) prev[j] = prev[j - 1] + chordIndelCost(seqB[j - 1]);
  for (let i = 1; i <= m; i++) {
    curr[0] = prev[0] + chordIndelCost(seqA[i - 1]);
    const ai = seqA[i - 1], delC = chordIndelCost(ai);
    for (let j = 1; j <= n; j++) {
      const sub = prev[j - 1] + chordDist(ai, seqB[j - 1]);
      const del = prev[j] + delC;
      const ins = curr[j - 1] + chordIndelCost(seqB[j - 1]);
      curr[j] = sub < del ? (sub < ins ? sub : ins) : (del < ins ? del : ins);
    }
    const tmp = prev; prev = curr; curr = tmp;
  }
  return prev[n];
}

// --- Bar Identity & Splitting / Merging Helpers ---

function tokensSameFields(a, b) {
  return tokR(a) === tokR(b) && tokP(a) === tokP(b) && tokL(a) === tokL(b) && tokPos(a) === tokPos(b) && tokS(a) === tokS(b);
}

function metaSame(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (tokR(a[i]) !== tokR(b[i])) return false;
  return true;
}

function barsIdentical(a, b) {
  if (!a || !b) return false;
  if (a.chords.length !== b.chords.length) return false;
  if (!metaSame(a.suffixMeta, b.suffixMeta)) return false;
  if (!metaSame(a.endBarlines, b.endBarlines)) return false;
  for (let i = 0; i < a.chords.length; i++) {
    const ca = a.chords[i], cb = b.chords[i];
    if (ca.members.length !== cb.members.length) return false;
    if (!metaSame(ca.beforeMeta, cb.beforeMeta)) return false;
    for (let m = 0; m < ca.members.length; m++) {
      if (!tokensSameFields(ca.members[m], cb.members[m])) return false;
    }
  }
  return true;
}

function concatBars(b1, b2) {
  const merged = makeBar();
  merged.chords = b1.chords.concat(b2.chords);
  merged.endBarlines = b2.endBarlines.slice();
  merged.suffixMeta = b2.suffixMeta.slice();
  merged.time = b1.time || b2.time;
  finalizeBar(merged);
  return merged;
}

function splitBarAt(bar, cut) {
  const b1 = makeBar();
  const b2 = makeBar();
  b1.chords = bar.chords.slice(0, cut);
  b2.chords = bar.chords.slice(cut);
  b1.time = bar.time;
  b2.endBarlines = bar.endBarlines.slice();
  b2.suffixMeta = bar.suffixMeta.slice();
  finalizeBar(b1);
  finalizeBar(b2);
  return [b1, b2];
}

function findBestSplit(longBar, partA, partB) {
  const combined = partA.chords.concat(partB.chords);
  const { pairs } = alignChordSeq(combined, longBar.chords);
  const boundary = partA.chords.length;
  let cut = 0;
  for (const [ia, ib] of pairs) {
    if (ia >= 0 && ia < boundary && ib >= 0) cut = ib + 1;
    else if (ia >= boundary) break;
  }
  return splitBarAt(longBar, cut);
}

function splitOversizedBars(staff, targetSize, maxBarCount) {
  if (!targetSize || targetSize <= 0 || staff.bars.length >= maxBarCount) return staff;
  let changed = false;
  const outBars = [];
  for (const b of staff.bars) {
    if (!b.twoVoice && !b.whole && b.beats >= targetSize * 1.6) {
      const cuts = [];
      let cum = 0;
      for (let i = 0; i < b.chords.length; i++) {
        if (!b.chords[i].isGrace) cum = grid(cum + b.chords[i].d);
        if (Math.abs(cum - targetSize) < 1e-3 && i < b.chords.length - 1) {
          let rem = 0;
          for (let j = i + 1; j < b.chords.length; j++) if (!b.chords[j].isGrace) rem += b.chords[j].d;
          if (rem >= targetSize * 0.4) {
            cuts.push(i + 1);
            cum = 0;
          }
        }
      }
      if (cuts.length) {
        changed = true;
        let prev = 0;
        for (let k = 0; k < cuts.length; k++) {
          const nb = makeBar();
          nb.chords = b.chords.slice(prev, cuts[k]);
          if (k === 0) nb.time = b.time;
          finalizeBar(nb);
          outBars.push(nb);
          prev = cuts[k];
        }
        const last = makeBar();
        last.chords = b.chords.slice(prev);
        last.endBarlines = b.endBarlines.slice();
        last.suffixMeta = b.suffixMeta.slice();
        finalizeBar(last);
        outBars.push(last);
        continue;
      }
    }
    outBars.push(b);
  }
  if (!changed) return staff;
  return { ...staff, bars: outBars };
}

// --- Header Voting (Clef, Key, Time) ---

function voteHeaderClef(staves, baseW, expectedClef) {
  const scores = new Map();
  const counts = new Map();
  const sureSums = new Map();
  const bestTok = new Map();
  let activeCount = 0;
  for (let k = 0; k < staves.length; k++) {
    if (baseW[k] < 0.25) continue;
    activeCount++;
    const c = staves[k].clef;
    if (!c) continue;
    const s = tokSure(staves[k].clefTok)[0];
    const w = baseW[k] * Math.max(0.1, s);
    scores.set(c, (scores.get(c) || 0) + w);
    counts.set(c, (counts.get(c) || 0) + 1);
    sureSums.set(c, (sureSums.get(c) || 0) + s);
    if (!bestTok.has(c) || w > bestTok.get(c).w) bestTok.set(c, { w, tok: staves[k].clefTok });
  }
  if (scores.size === 0) {
    if (expectedClef) return { clef: expectedClef, tok: { r: expectedClef, p: '', l: '', pos: '', s: '', sure: [0.9, 0.9, 0.9, 0.9], at: [0, 0] } };
    return { clef: null, tok: null };
  }
  let winClef = null, winScore = -1;
  for (const [c, sc] of scores) if (sc > winScore) { winScore = sc; winClef = c; }

  if (expectedClef && winClef !== expectedClef) {
    const winCount = counts.get(winClef) || 0;
    const expCount = counts.get(expectedClef) || 0;
    const winMeanSure = winCount ? sureSums.get(winClef) / winCount : 0;
    const strongOverride =
      (winCount >= 2 && winCount === activeCount && winMeanSure >= 0.75) ||
      (winCount >= 2 && expCount === 0 && winCount / Math.max(1, activeCount) >= 0.66 && winMeanSure >= 0.88);
    if (!strongOverride) {
      winClef = expectedClef;
    }
  }
  const chosen = bestTok.get(winClef)?.tok;
  if (chosen) return { clef: winClef, tok: cloneTok(chosen) };
  const anyTok = staves.find(s => s.clefTok)?.clefTok;
  return {
    clef: winClef,
    tok: anyTok ? cloneTok(anyTok, { r: winClef }) : { r: winClef, p: '', l: '', pos: '', s: '', sure: [0.9, 0.9, 0.9, 0.9], at: [0, 0] }
  };
}

function voteHeaderKey(staves, W, expectedKey) {
  const NONE = '__NONE__';
  const scores = new Map();
  const counts = new Map();
  const sureSums = new Map();
  const bestTok = new Map();
  let maxW = 0;
  for (const w of W) if (w > maxW) maxW = w;
  let activeCount = 0;

  for (let k = 0; k < staves.length; k++) {
    if (W[k] < 0.25 * maxW) continue;
    activeCount++;
    const key = staves[k].key || NONE;
    const s = staves[k].keyTok ? tokSure(staves[k].keyTok)[0] : 0.75;
    const w = W[k] * Math.max(0.1, s);
    scores.set(key, (scores.get(key) || 0) + w);
    counts.set(key, (counts.get(key) || 0) + 1);
    sureSums.set(key, (sureSums.get(key) || 0) + s);
    if (staves[k].keyTok && (!bestTok.has(key) || w > bestTok.get(key).w)) {
      bestTok.set(key, { w, tok: staves[k].keyTok });
    }
  }
  let winKey = NONE, winScore = -1;
  for (const [k, sc] of scores) if (sc > winScore) { winScore = sc; winKey = k; }

  if (expectedKey !== undefined) {
    const exp = expectedKey || NONE;
    if (winKey !== exp) {
      const winCount = counts.get(winKey) || 0;
      const expCount = counts.get(exp) || 0;
      const winMeanSure = winCount ? sureSums.get(winKey) / winCount : 0;
      const strongOverride =
        (winCount >= 2 && winCount === activeCount && winMeanSure >= 0.8) ||
        (winCount >= 2 && expCount === 0 && winCount / Math.max(1, activeCount) >= 0.66 && winMeanSure >= 0.9);
      if (!strongOverride) winKey = exp;
    }
  }
  if (winKey === NONE) return { key: null, tok: null };
  const chosen = bestTok.get(winKey)?.tok;
  if (chosen) return { key: winKey, tok: cloneTok(chosen) };
  const anyTok = staves.find(s => s.keyTok)?.keyTok || staves.find(s => s.clefTok)?.clefTok;
  return {
    key: winKey,
    tok: anyTok ? cloneTok(anyTok, { r: winKey, p: '', l: '', pos: '', s: '' }) : { r: winKey, p: '', l: '', pos: '', s: '', sure: [0.9, 0.9, 0.9, 0.9], at: [0, 0] }
  };
}

function voteHeaderTime(staves, W) {
  const scores = new Map();
  const bestTok = new Map();
  let presentW = 0, absentW = 0;
  for (let k = 0; k < staves.length; k++) {
    const t = staves[k].time;
    if (!t) { absentW += W[k]; continue; }
    const s = tokSure(staves[k].timeTok)[0];
    const w = W[k] * Math.max(0.1, s);
    presentW += w;
    scores.set(t, (scores.get(t) || 0) + w);
    if (!bestTok.has(t) || w > bestTok.get(t).w) bestTok.set(t, { w, tok: staves[k].timeTok });
  }
  if (presentW <= absentW * 0.8 || scores.size === 0) return { time: null, tok: null };
  let win = null, best = -1;
  for (const [t, sc] of scores) if (sc > best) { best = sc; win = t; }
  return { time: win, tok: cloneTok(bestTok.get(win).tok) };
}

// --- Infer Target Bar Size & Reading Weights ---

function inferBarSize(staves, W) {
  const votes = new Map();
  let unit = 4;
  for (const s of staves) {
    if (s.time) {
      const u = parseTimeUnit(s.time);
      if (u) unit = u;
      const sz = parseTimeSize(s.time);
      if (sz) votes.set(sz, (votes.get(sz) || 0) + 1.5);
    }
  }
  for (let k = 0; k < staves.length; k++) {
    const wk = W ? W[k] : 1;
    for (const b of staves[k].bars) {
      if (b.whole || b.beats <= 0) continue;
      votes.set(b.beats, (votes.get(b.beats) || 0) + wk);
    }
  }
  const fits = [...votes]
    .filter(([v]) => v >= 1 && v <= 8 && Math.abs((v * unit) / 4 - Math.round((v * unit) / 4)) < 1e-6)
    .sort((a, b) => b[1] - a[1]);
  if (fits.length && fits[0][1] >= 1.5) return fits[0][0];
  return 0;
}

function computeBaseWeights(staves) {
  const n = staves.length;
  const counts = staves.map(s => s.noteCount);
  const sorted = [...counts].sort((a, b) => a - b);
  const refNotes = n === 2 ? Math.max(sorted[0], sorted[1]) : sorted[Math.floor(n / 2)];
  const eventCounts = staves.map(s => s.eventCount);
  const sortedEv = [...eventCounts].sort((a, b) => a - b);
  const refEv = n === 2 ? Math.max(sortedEv[0], sortedEv[1]) : sortedEv[Math.floor(n / 2)];

  return staves.map(s => {
    if (s.eventCount === 0 && refEv > 0) return 0.005;
    let w = 1.0;
    if (refNotes >= 4) {
      const ratio = s.noteCount / refNotes;
      if (ratio < 0.35) w *= 0.12;
      else if (ratio < 0.6) w *= 0.45;
      else if (ratio > 1.85) w *= 0.35;
      else if (ratio > 1.45) w *= 0.7;
    } else if (refEv >= 2 && s.eventCount < refEv * 0.4) {
      w *= 0.25;
    }
    const meanSure = s.sureCount ? s.sureSum / s.sureCount : 0.7;
    w *= 0.45 + 0.55 * meanSure;
    return Math.max(0.01, w);
  });
}

function refineWeights(staves, baseW, chosenClef, targetSize) {
  const chosenFam = clefFamily(chosenClef);
  return staves.map((s, k) => {
    let w = baseW[k];
    if (chosenFam && s.clef && clefFamily(s.clef) !== chosenFam) {
      w *= 0.08;
    }
    if (targetSize > 0 && s.bars.length >= 2) {
      let fitCount = 0;
      for (const b of s.bars) if (barFits(b, targetSize)) fitCount++;
      w *= 0.6 + 0.4 * (fitCount / s.bars.length);
    }
    return Math.max(0.005, w);
  });
}

// --- Bar-Level Alignment Across Readings ---

function alignBarsToRef(refBars, otherBars) {
  const m = refBars.length, n = otherBars.length;
  const dp = Array.from({ length: m + 1 }, () => new Float64Array(n + 1));
  const bt = Array.from({ length: m + 1 }, () => new Uint8Array(n + 1));
  const barDelCost = b => b.chords.reduce((s, c) => s + chordIndelCost(c), 0) + 0.2;

  for (let i = 1; i <= m; i++) { dp[i][0] = dp[i - 1][0] + barDelCost(refBars[i - 1]); bt[i][0] = 2; }
  for (let j = 1; j <= n; j++) { dp[0][j] = dp[0][j - 1] + barDelCost(otherBars[j - 1]); bt[0][j] = 3; }

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      let best = dp[i - 1][j - 1] + chordSeqCost(refBars[i - 1].chords, otherBars[j - 1].chords);
      let move = 1;

      const del = dp[i - 1][j] + barDelCost(refBars[i - 1]);
      if (del < best) { best = del; move = 2; }

      const ins = dp[i][j - 1] + barDelCost(otherBars[j - 1]);
      if (ins < best) { best = ins; move = 3; }

      if (j >= 2) {
        const comb = otherBars[j - 2].chords.concat(otherBars[j - 1].chords);
        const c12 = dp[i - 1][j - 2] + chordSeqCost(refBars[i - 1].chords, comb) + 0.4;
        if (c12 < best) { best = c12; move = 4; }
      }
      if (i >= 2) {
        const comb = refBars[i - 2].chords.concat(refBars[i - 1].chords);
        const c21 = dp[i - 2][j - 1] + chordSeqCost(comb, otherBars[j - 1].chords) + 0.4;
        if (c21 < best) { best = c21; move = 5; }
      }
      dp[i][j] = best;
      bt[i][j] = move;
    }
  }
  const ops = [];
  let i = m, j = n;
  while (i > 0 || j > 0) {
    const mv = bt[i][j];
    if (mv === 1) { ops.push({ type: '1:1', ri: i - 1, oi: j - 1 }); i--; j--; }
    else if (mv === 2) { ops.push({ type: '1:0', ri: i - 1 }); i--; }
    else if (mv === 3) { ops.push({ type: '0:1', gap: i, oi: j - 1 }); j--; }
    else if (mv === 4) { ops.push({ type: '1:2', ri: i - 1, oi1: j - 2, oi2: j - 1 }); i--; j -= 2; }
    else { ops.push({ type: '2:1', ri1: i - 2, ri2: i - 1, oi: j - 1 }); i -= 2; j--; }
  }
  ops.reverse();
  return ops;
}

function buildBarSlots(staves, W, targetSize, partnerBarCount) {
  const n = staves.length;
  let maxW = 0;
  for (const w of W) if (w > maxW) maxW = w;
  const maxBars = Math.max(0, ...staves.map((s, k) => W[k] >= 0.25 * maxW ? s.bars.length : 0));
  if (maxBars === 0) return [];

  const work = staves.map((s, k) => (W[k] >= 0.15 * maxW ? splitOversizedBars(s, targetSize, maxBars) : s));

  const activeBarCounts = [];
  for (let k = 0; k < n; k++) if (W[k] >= 0.25 * maxW) activeBarCounts.push(work[k].bars.length);
  const allSameCount = activeBarCounts.length > 0 && activeBarCounts.every(c => c === activeBarCounts[0]);

  if (allSameCount && activeBarCounts[0] > 0) {
    const B = activeBarCounts[0];
    const slots = Array.from({ length: B }, () => new Array(n).fill(null));
    for (let k = 0; k < n; k++) {
      if (work[k].bars.length === B) {
        for (let b = 0; b < B; b++) slots[b][k] = work[k].bars[b];
      } else if (work[k].bars.length > 0) {
        const refIdx = work.findIndex((s, idx) => W[idx] >= 0.25 * maxW);
        const ops = alignBarsToRef(work[refIdx].bars, work[k].bars);
        for (const op of ops) {
          if (op.type === '1:1') slots[op.ri][k] = work[k].bars[op.oi];
          else if (op.type === '1:2') slots[op.ri][k] = concatBars(work[k].bars[op.oi1], work[k].bars[op.oi2]);
          else if (op.type === '2:1') {
            const [p1, p2] = findBestSplit(work[k].bars[op.oi], work[refIdx].bars[op.ri1], work[refIdx].bars[op.ri2]);
            slots[op.ri1][k] = p1;
            slots[op.ri2][k] = p2;
          }
        }
      }
    }
    return slots;
  }

  const countVotes = new Map();
  for (let k = 0; k < n; k++) {
    if (work[k].bars.length > 0) {
      countVotes.set(work[k].bars.length, (countVotes.get(work[k].bars.length) || 0) + W[k]);
    }
  }
  let refIdx = 0, bestRefScore = -1e9;
  for (let k = 0; k < n; k++) {
    const bars = work[k].bars;
    if (!bars.length) continue;
    let fitFrac = 0;
    if (targetSize > 0) {
      let fits = 0;
      for (const b of bars) if (barFits(b, targetSize)) fits++;
      fitFrac = fits / bars.length;
    }
    let sc = W[k] * 2.0 + fitFrac * 3.0 + (countVotes.get(bars.length) || 0) * 0.8;
    if (partnerBarCount && bars.length === partnerBarCount) sc += 0.9;
    if (sc > bestRefScore) { bestRefScore = sc; refIdx = k; }
  }

  const refBars = work[refIdx].bars;
  const B = refBars.length;
  const allOps = new Array(n);
  for (let k = 0; k < n; k++) {
    if (k === refIdx || !work[k].bars.length) continue;
    allOps[k] = alignBarsToRef(refBars, work[k].bars);
  }

  const splitWeight = new Float64Array(B);
  const splitDonor = new Array(B).fill(-1);
  const mergeWeight = new Float64Array(B);
  const totalNonRefW = W.reduce((s, w, k) => (k === refIdx ? s : s + w), 0);

  for (let k = 0; k < n; k++) {
    if (!allOps[k]) continue;
    for (const op of allOps[k]) {
      if (op.type === '1:2' && targetSize > 0 && !barFits(refBars[op.ri], targetSize)) {
        if (barFits(work[k].bars[op.oi1], targetSize) && barFits(work[k].bars[op.oi2], targetSize)) {
          splitWeight[op.ri] += W[k];
          if (splitDonor[op.ri] < 0 || W[k] > W[splitDonor[op.ri]]) splitDonor[op.ri] = k;
        }
      } else if (op.type === '2:1' && targetSize > 0) {
        if (!barFits(refBars[op.ri1], targetSize) && !barFits(refBars[op.ri2], targetSize) && barFits(work[k].bars[op.oi], targetSize)) {
          mergeWeight[op.ri1] += W[k];
        }
      }
    }
  }

  let refinedRef = null;
  const thresh = Math.max(W[refIdx] * 0.7, totalNonRefW * 0.45);
  for (let i = 0; i < B; i++) {
    if (splitWeight[i] > thresh || mergeWeight[i] > thresh) {
      refinedRef = [];
      for (let r = 0; r < B; r++) {
        if (r + 1 < B && mergeWeight[r] > thresh) {
          refinedRef.push(concatBars(refBars[r], refBars[r + 1]));
          r++;
        } else if (splitDonor[r] >= 0 && splitWeight[r] > thresh) {
          const dk = splitDonor[r];
          const op = allOps[dk].find(o => o.type === '1:2' && o.ri === r);
          const [p1, p2] = findBestSplit(refBars[r], work[dk].bars[op.oi1], work[dk].bars[op.oi2]);
          refinedRef.push(p1, p2);
        } else {
          refinedRef.push(refBars[r]);
        }
      }
      break;
    }
  }

  const finalRef = refinedRef || refBars;
  const FB = finalRef.length;
  const slots = Array.from({ length: FB }, () => new Array(n).fill(null));
  const gaps = Array.from({ length: FB + 1 }, () => []);

  for (let k = 0; k < n; k++) {
    if (!work[k].bars.length) continue;
    if (!refinedRef && k === refIdx) {
      for (let i = 0; i < FB; i++) slots[i][k] = finalRef[i];
      continue;
    }
    const ops = (!refinedRef && allOps[k]) ? allOps[k] : alignBarsToRef(finalRef, work[k].bars);
    for (const op of ops) {
      if (op.type === '1:1') {
        slots[op.ri][k] = work[k].bars[op.oi];
      } else if (op.type === '1:2') {
        slots[op.ri][k] = concatBars(work[k].bars[op.oi1], work[k].bars[op.oi2]);
      } else if (op.type === '2:1') {
        const [p1, p2] = findBestSplit(work[k].bars[op.oi], finalRef[op.ri1], finalRef[op.ri2]);
        slots[op.ri1][k] = p1;
        slots[op.ri2][k] = p2;
      } else if (op.type === '0:1') {
        gaps[op.gap].push({ k, bar: work[k].bars[op.oi] });
      }
    }
  }

  const totalW = W.reduce((a, b) => a + b, 0);
  const out = [];
  for (let g = 0; g <= FB; g++) {
    if (gaps[g].length) {
      const byK = new Map();
      for (const item of gaps[g]) {
        if (!byK.has(item.k)) byK.set(item.k, []);
        byK.get(item.k).push(item.bar);
      }
      const maxLen = Math.max(...[...byK.values()].map(a => a.length));
      for (let idx = 0; idx < maxLen; idx++) {
        let gw = 0;
        const slot = new Array(n).fill(null);
        for (const [k, arr] of byK) {
          if (arr[idx]) { slot[k] = arr[idx]; gw += W[k]; }
        }
        if (gw > totalW * 0.5) out.push(slot);
      }
    }
    if (g < FB) {
      let sw = 0;
      for (let k = 0; k < n; k++) if (slots[g][k]) sw += W[k];
      if (sw > totalW * 0.35 || (sw > 0 && n <= 2)) out.push(slots[g]);
    }
  }
  return out;
}

// --- Merging Members & Chords Inside One Bar Slot ---

function mergeRestMember(entries, W, W_rhythm, activeCount, totalActiveW, lockedR) {
  let winR = lockedR || null;
  if (!winR) {
    const rVotes = new Map();
    for (const e of entries) {
      const r = tokR(e.tok);
      const w = W_rhythm[e.k] * Math.max(0.05, tokSure(e.tok)[0]);
      rVotes.set(r, (rVotes.get(r) || 0) + w);
    }
    let best = -1;
    for (const [r, sc] of rVotes) if (sc > best) { best = sc; winR = r; }
  }

  const posVotes = new Map();
  for (const e of entries) {
    const pos = tokPos(e.tok);
    const w = W[e.k] * Math.max(0.05, tokSure(e.tok)[0]);
    posVotes.set(pos, (posVotes.get(pos) || 0) + w);
  }
  let winPos = '', bestPos = -1;
  for (const [pos, sc] of posVotes) if (sc > bestPos) { bestPos = sc; winPos = pos; }

  const sVotes = new Map();
  for (const e of entries) {
    const s = tokS(e.tok);
    const w = W[e.k] * Math.max(0.05, tokSure(e.tok)[3]);
    sVotes.set(s, (sVotes.get(s) || 0) + w);
  }
  let winS = '', bestS = -1;
  for (const [s, sc] of sVotes) if (sc > bestS) { bestS = sc; winS = s; }

  let baseTok = entries[0].tok, bestBase = -1;
  for (const e of entries) {
    const s = tokSure(e.tok);
    const sc = (tokR(e.tok) === winR ? 10 : 0) + (tokPos(e.tok) === winPos ? 2 : 0) + W[e.k] * s[0];
    if (sc > bestBase) { bestBase = sc; baseTok = e.tok; }
  }

  let maxW = 0;
  for (const w of W) if (w > maxW) maxW = w;
  let agreeCount = 0, activeAgreeCount = 0, sureSum = 0, wSum = 0;
  for (const e of entries) {
    const s = tokSure(e.tok);
    if (tokR(e.tok) === winR) {
      agreeCount++;
      if (W[e.k] >= 0.25 * maxW) activeAgreeCount++;
      sureSum += W[e.k] * s[0];
      wSum += W[e.k];
    }
  }
  const avgS = wSum > 0 ? sureSum / wSum : 0.7;
  const out = cloneTok(baseTok, {
    r: winR,
    pos: winPos,
    s: winS,
    sure: [avgS, avgS, avgS, avgS]
  });
  return { tok: out, agreeCount, disagreed: activeAgreeCount < activeCount, isRest: true };
}

function mergeNoteMember(entries, W, W_rhythm, W_slur, activeCount, totalActiveW, lockedR) {
  let winR = lockedR || null;
  if (!winR) {
    const rVotes = new Map();
    for (const e of entries) {
      const r = tokR(e.tok);
      const w = W_rhythm[e.k] * Math.max(0.05, tokSure(e.tok)[0]);
      rVotes.set(r, (rVotes.get(r) || 0) + w);
    }
    let best = -1;
    for (const [r, sc] of rVotes) if (sc > best) { best = sc; winR = r; }
  }

  const pVotes = new Map();
  for (const e of entries) {
    const p = tokP(e.tok);
    const validBonus = (p.length === 2 && STEP[p[0]] !== undefined) ? 1.0 : 0.2;
    const w = W[e.k] * Math.max(0.05, tokSure(e.tok)[1]) * validBonus;
    pVotes.set(p, (pVotes.get(p) || 0) + w);
  }
  let winP = '', bestP = -1;
  for (const [p, sc] of pVotes) if (sc > bestP) { bestP = sc; winP = p; }

  const lVotes = new Map();
  for (const e of entries) {
    const l = tokL(e.tok);
    const sameLetter = winP && tokP(e.tok)[0] === winP[0] ? 1.0 : 0.2;
    const w = W[e.k] * Math.max(0.05, tokSure(e.tok)[2]) * sameLetter;
    lVotes.set(l, (lVotes.get(l) || 0) + w);
  }
  let winL = '', bestL = -1;
  for (const [l, sc] of lVotes) if (sc > bestL) { bestL = sc; winL = l; }

  const posVotes = new Map();
  for (const e of entries) {
    const pos = tokPos(e.tok);
    const w = W[e.k] * Math.max(0.05, tokSure(e.tok)[0]);
    posVotes.set(pos, (posVotes.get(pos) || 0) + w);
  }
  let winPos = '', bestPos = -1;
  for (const [pos, sc] of posVotes) if (sc > bestPos) { bestPos = sc; winPos = pos; }

  const sVotes = new Map();
  for (const e of entries) {
    const s = tokS(e.tok);
    const w = W_slur[e.k] * Math.max(0.05, tokSure(e.tok)[3]);
    sVotes.set(s, (sVotes.get(s) || 0) + w);
  }
  let winS = '', bestS = -1;
  for (const [s, sc] of sVotes) if (sc > bestS) { bestS = sc; winS = s; }

  let baseTok = entries[0].tok, bestBase = -1;
  for (const e of entries) {
    const s = tokSure(e.tok);
    const match = (tokP(e.tok) === winP ? 3 : 0) + (tokL(e.tok) === winL ? 2 : 0) + (tokR(e.tok) === winR ? 2 : 0);
    const sc = match * 10 + W[e.k] * (s[0] + s[1] + s[2]);
    if (sc > bestBase) { bestBase = sc; baseTok = e.tok; }
  }

  let agreeCount = 0;
  let activeAgreeCount = 0;
  const fieldSure = [0, 0, 0, 0];
  const fieldAgreeW = [0, 0, 0, 0];
  const fieldDisagreeW = [0, 0, 0, 0];
  const fieldMatch = [
    t => tokR(t) === winR,
    t => tokP(t) === winP,
    t => tokL(t) === winL,
    t => tokS(t) === winS
  ];
  let maxW = 0;
  for (const w of W) if (w > maxW) maxW = w;
  let presentW = 0;
  for (const e of entries) {
    const wk = W[e.k];
    presentW += wk;
    const s = tokSure(e.tok);
    if (tokR(e.tok) === winR && tokP(e.tok) === winP && tokL(e.tok) === winL) {
      agreeCount++;
      if (wk >= 0.25 * maxW) activeAgreeCount++;
    }
    for (let f = 0; f < 4; f++) {
      if (fieldMatch[f](e.tok)) {
        fieldSure[f] += wk * s[f];
        fieldAgreeW[f] += wk;
      } else {
        fieldDisagreeW[f] += wk * Math.max(0.3, s[f]);
      }
    }
  }
  const absentW = Math.max(0, totalActiveW - presentW);
  const sure = [0, 0, 0, 0];
  for (let f = 0; f < 4; f++) {
    const denom = fieldAgreeW[f] + fieldDisagreeW[f] + absentW * 0.7;
    sure[f] = denom > 1e-6 ? Math.max(0.05, Math.min(1, fieldSure[f] / denom)) : 0.5;
  }

  const disagreed = activeAgreeCount < activeCount;
  const out = cloneTok(baseTok, { r: winR, p: winP, l: winL, pos: winPos, s: winS, sure });
  return { tok: out, agreeCount, disagreed, isRest: false };
}

function alignChordMembers(chordEntries, W, W_rhythm, W_slur, activeCount, totalActiveW, lockedAnchorK) {
  // Pick anchor chord (locked anchor if specified, else highest rhythm/quality weight)
  let anchorIdx = 0;
  if (lockedAnchorK !== null) {
    const idx = chordEntries.findIndex(e => e.k === lockedAnchorK);
    if (idx >= 0) anchorIdx = idx;
  } else {
    let bestSc = -1;
    for (let i = 0; i < chordEntries.length; i++) {
      const sc = W_rhythm[chordEntries[i].k] * (0.5 + chordEntries[i].chord.meanSure);
      if (sc > bestSc) { bestSc = sc; anchorIdx = i; }
    }
  }

  const anchorEntry = chordEntries[anchorIdx];
  const anchorMembers = anchorEntry.chord.members;
  const L = anchorMembers.length;
  // Preserve EXACT original member order of anchor!
  const cols = Array.from({ length: L }, (_, i) => [{ k: anchorEntry.k, tok: anchorMembers[i] }]);
  const extras = Array.from({ length: L + 1 }, () => []);

  for (let ei = 0; ei < chordEntries.length; ei++) {
    if (ei === anchorIdx) continue;
    const otherMembers = chordEntries[ei].chord.members;
    const M = otherMembers.length;
    // Bipartite minimum-distance matching (notes with notes, rests with rests)
    const pairs = [];
    for (let i = 0; i < L; i++) {
      for (let j = 0; j < M; j++) {
        if (isRestTok(anchorMembers[i]) !== isRestTok(otherMembers[j])) continue;
        const d = memberDist(anchorMembers[i], otherMembers[j]);
        if (d < 2.2) pairs.push({ i, j, d, od: Math.abs(i - j) });
      }
    }
    pairs.sort((a, b) => a.d - b.d || a.od - b.od);
    const usedA = new Uint8Array(L);
    const usedB = new Uint8Array(M);
    const matchBtoA = new Int16Array(M).fill(-1);
    for (const p of pairs) {
      if (usedA[p.i] || usedB[p.j]) continue;
      usedA[p.i] = 1;
      usedB[p.j] = 1;
      matchBtoA[p.j] = p.i;
      cols[p.i].push({ k: chordEntries[ei].k, tok: otherMembers[p.j] });
    }
    // Collect any unmatched extra members at their relative position
    let lastSlot = -1;
    for (let j = 0; j < M; j++) {
      if (matchBtoA[j] >= 0) {
        lastSlot = matchBtoA[j];
      } else if (lockedAnchorK === null) {
        extras[lastSlot + 1].push({ k: chordEntries[ei].k, tok: otherMembers[j] });
      }
    }
  }

  // Assemble ordered member columns (anchor order + any extra clusters)
  const allCols = [];
  for (let g = 0; g <= L; g++) {
    if (lockedAnchorK === null && extras[g].length) {
      const clusters = [];
      for (const item of extras[g]) {
        const rest = isRestTok(item.tok);
        const dp = rest ? null : diatonicPos(tokP(item.tok));
        const cl = clusters.find(c => {
          if (c.some(x => x.k === item.k)) return false;
          if (isRestTok(c[0].tok) !== rest) return false;
          if (rest) return tokR(c[0].tok) === tokR(item.tok) || memberDist(c[0].tok, item.tok) < 0.5;
          const dp0 = diatonicPos(tokP(c[0].tok));
          return dp !== null && dp0 !== null && Math.abs(dp - dp0) <= 1;
        });
        if (cl) cl.push(item);
        else clusters.push([item]);
      }
      for (const cl of clusters) allCols.push({ entries: cl, lockedR: null, lockedKeep: false });
    }
    if (g < L) {
      const lock = lockedAnchorK !== null && anchorEntry.k === lockedAnchorK;
      allCols.push({
        entries: cols[g],
        lockedR: lock ? tokR(anchorMembers[g]) : null,
        lockedKeep: lock
      });
    }
  }

  // Presence vote per member inside the chord
  const chordPresentW = chordEntries.reduce((s, e) => s + W_rhythm[e.k], 0);
  const kept = [];
  for (const col of allCols) {
    let pw = 0;
    for (const e of col.entries) pw += W_rhythm[e.k];
    const aw = Math.max(0, chordPresentW - pw);
    const isRestCol = isRestTok(col.entries[0].tok);
    const keep = col.lockedKeep || pw > aw || (pw === aw && col.entries.some(e => tokSure(e.tok)[isRestCol ? 0 : 1] >= 0.75));
    if (keep) {
      kept.push(
        isRestCol
          ? mergeRestMember(col.entries, W, W_rhythm, activeCount, totalActiveW, col.lockedR)
          : mergeNoteMember(col.entries, W, W_rhythm, W_slur, activeCount, totalActiveW, col.lockedR)
      );
    }
  }
  if (!kept.length && allCols.length) {
    allCols.sort((a, b) => b.entries.reduce((s, e) => s + W[e.k], 0) - a.entries.reduce((s, e) => s + W[e.k], 0));
    const col = allCols[0];
    const isRestCol = isRestTok(col.entries[0].tok);
    kept.push(
      isRestCol
        ? mergeRestMember(col.entries, W, W_rhythm, activeCount, totalActiveW, col.lockedR)
        : mergeNoteMember(col.entries, W, W_rhythm, W_slur, activeCount, totalActiveW, col.lockedR)
    );
  }

  // Chord-level slur/tie preservation: PictureSong reads slurStart/slurStop across the whole chord group.
  // If majority weight of readings had slurStart or slurStop on the chord, ensure it wasn't lost by splitting across members.
  const noteKept = kept.filter(it => !it.isRest);
  if (noteKept.length > 0 && chordEntries.length >= 2) {
    const totalSlurW = chordEntries.reduce((s, e) => s + W_slur[e.k], 0);
    for (const tag of ['slurStart', 'slurStop']) {
      const re = new RegExp(tag);
      if (noteKept.some(it => re.test(tokS(it.tok)))) continue;
      let tagW = 0, sampleTag = tag;
      for (const e of chordEntries) {
        const hit = e.chord.notes.find(n => re.test(tokS(n)));
        if (hit) { tagW += W_slur[e.k]; sampleTag = tokS(hit); }
      }
      if (tagW > totalSlurW * 0.5) {
        const target = noteKept[0].tok;
        target.s = target.s ? (re.test(target.s) ? target.s : `${target.s}_${tag}`) : (re.test(sampleTag) ? tag : tag);
      }
    }
  }

  return kept;
}

function mergeChordColumn(colEntries, W, W_rhythm, W_slur, activeCount, totalActiveW, lockedAnchorK) {
  let pureRestW = 0, hasNoteW = 0;
  for (const e of colEntries) {
    const s = e.chord.meanSure;
    const w = W_rhythm[e.k] * (0.4 + 0.6 * s);
    if (e.chord.isPureRest) pureRestW += w;
    else hasNoteW += w;
  }
  const lockedEntry = lockedAnchorK !== null ? colEntries.find(e => e.k === lockedAnchorK) : null;
  const choosePureRest = lockedEntry ? lockedEntry.chord.isPureRest : (pureRestW > hasNoteW);
  const beforeMeta = voteInlineMeta(colEntries.map(e => ({ k: e.k, meta: e.chord.beforeMeta })), W, totalActiveW);

  const pool = choosePureRest
    ? colEntries.filter(e => e.chord.isPureRest)
    : colEntries.filter(e => !e.chord.isPureRest);
  const usePool = pool.length ? pool : colEntries;

  let joinTok = null;
  for (const e of usePool) {
    if (e.chord.joinToks?.length && e.chord.joinToks[0]) { joinTok = e.chord.joinToks[0]; break; }
  }

  const items = alignChordMembers(usePool, W, W_rhythm, W_slur, activeCount, totalActiveW, lockedAnchorK);
  const ds = items.map(it => beats(tokR(it.tok))).filter(d => d > 0);
  const d = ds.length ? Math.min(...ds) : 0;
  const isPureRest = items.length > 0 && items.every(it => it.isRest);
  const isGrace = !items.some(it => it.isRest) && d === 0;
  const whole = items.length > 0 && items.every(it => /^rest_(0|\d+m)/.test(tokR(it.tok)));

  return {
    isPureRest,
    isGrace,
    whole,
    d,
    beforeMeta,
    joinTok,
    items
  };
}

function voteInlineMeta(metaEntries, W, totalActiveW) {
  const byR = new Map();
  for (const e of metaEntries) {
    if (!e.meta || !e.meta.length) continue;
    const seen = new Set();
    for (const t of e.meta) {
      const r = tokR(t);
      if (!r || seen.has(r)) continue;
      seen.add(r);
      if (!byR.has(r)) byR.set(r, { w: 0, bestW: -1, tok: t });
      const rec = byR.get(r);
      rec.w += W[e.k];
      if (W[e.k] > rec.bestW) { rec.bestW = W[e.k]; rec.tok = t; }
    }
  }
  const out = [];
  for (const [, rec] of byR) {
    if (rec.w > totalActiveW * 0.5) out.push(cloneTok(rec.tok));
  }
  return out;
}

function voteBarlines(entries, W, totalActiveW) {
  const scores = new Map();
  const bestTok = new Map();
  let presentW = 0;
  for (const e of entries) {
    if (!e.bl || !e.bl.length) continue;
    presentW += W[e.k];
    const key = e.bl.map(tokR).join('|');
    scores.set(key, (scores.get(key) || 0) + W[e.k]);
    if (!bestTok.has(key) || W[e.k] > bestTok.get(key).w) {
      bestTok.set(key, { w: W[e.k], toks: e.bl });
    }
  }
  if (!scores.size) return { presentW: 0, totalW: totalActiveW, toks: [] };
  let win = null, best = -1;
  for (const [k, sc] of scores) if (sc > best) { best = sc; win = k; }
  return { presentW, totalW: totalActiveW, toks: bestTok.get(win).toks.map(t => cloneTok(t)) };
}

function emitIdenticalBar(slot, activeKs, W, targetSize, pickupSize) {
  let bestK = activeKs[0];
  for (const k of activeKs) if (W[k] > W[bestK]) bestK = k;
  const tpl = slot[bestK];
  let totalW = 0;
  for (const k of activeKs) totalW += W[k];

  const chords = tpl.chords.map((c, ci) => {
    const items = c.members.map((m, mi) => {
      const sure = [0, 0, 0, 0];
      for (const k of activeKs) {
        const s = tokSure(slot[k].chords[ci].members[mi]);
        for (let f = 0; f < 4; f++) sure[f] += W[k] * s[f];
      }
      for (let f = 0; f < 4; f++) sure[f] = totalW > 0 ? sure[f] / totalW : 0.5;
      return { tok: cloneTok(m, { sure }), agreeCount: activeKs.length, disagreed: false, isRest: isRestTok(m) };
    });
    return {
      isPureRest: c.isPureRest,
      isGrace: c.isGrace,
      whole: c.whole,
      d: c.d,
      beforeMeta: c.beforeMeta.map(t => cloneTok(t)),
      joinTok: c.joinToks[0] || null,
      joinToks: c.joinToks,
      items
    };
  });

  const addsUp = targetSize > 0
    ? (barFits(tpl, targetSize) || (pickupSize > 0 && Math.abs(tpl.beats - pickupSize) < 1e-3))
    : true;
  return {
    chords,
    beats: tpl.beats,
    whole: tpl.whole,
    hasWhole: tpl.hasWhole,
    suffixMeta: tpl.suffixMeta.map(t => cloneTok(t)),
    endBarlines: { presentW: totalW, totalW, toks: tpl.endBarlines.map(t => cloneTok(t)) },
    addsUp
  };
}

function mergeBarWithAnchor(slot, W, targetSize, barIdx, lockedAnchorK, pickupSize) {
  const n = slot.length;
  let maxW = 0;
  for (const w of W) if (w > maxW) maxW = w;

  const presentKs = [];
  for (let k = 0; k < n; k++) if (slot[k] && slot[k].chords.length > 0) presentKs.push(k);
  if (!presentKs.length) return { chords: [], beats: 0, whole: false, hasWhole: false, suffixMeta: [], endBarlines: { presentW: 0, totalW: 1, toks: [] }, addsUp: true };

  const activeKs = [];
  let totalActiveW = 0;
  for (let k = 0; k < n; k++) {
    if (W[k] >= 0.25 * maxW) {
      activeKs.push(k);
      totalActiveW += W[k];
    }
  }
  const activeCount = Math.max(1, activeKs.length);
  if (totalActiveW <= 0) totalActiveW = W.reduce((a, b) => a + b, 0);

  // Fast & exact path: all active readings have token-for-token identical bar
  if (lockedAnchorK === null && activeKs.length > 0 && activeKs.every(k => slot[k] && slot[k].chords.length > 0)) {
    const first = slot[activeKs[0]];
    if (activeKs.every(k => k === activeKs[0] || barsIdentical(first, slot[k]))) {
      return emitIdenticalBar(slot, activeKs, W, targetSize, barIdx === 0 ? pickupSize : 0);
    }
  }

  const fits = new Array(n).fill(false);
  let anyFit = false;
  for (const k of presentKs) {
    if (barFits(slot[k], targetSize) || (barIdx === 0 && pickupSize > 0 && Math.abs(slot[k].beats - pickupSize) < 1e-3)) {
      fits[k] = true;
      if (W[k] >= 0.25 * maxW) anyFit = true;
    }
  }

  // Fitting bars get strong rhythm/structure preference and mild slur preference; badly broken bars get reduced say
  const W_rhythm = W.map((w, k) => {
    if (!anyFit || !slot[k]) return w;
    if (fits[k]) return w * 2.25;
    const err = targetSize > 0 ? Math.abs(slot[k].beats - targetSize) / targetSize : 0;
    return err >= 0.4 ? w * 0.65 : w;
  });
  const W_slur = W.map((w, k) => (anyFit && fits[k] ? w * 1.4 : w));

  let anchorK = lockedAnchorK;
  if (anchorK === null || anchorK === undefined) {
    let bestSc = -1e9;
    for (const k of presentKs) {
      let distSum = 0, wSum = 0;
      for (const j of presentKs) {
        if (j === k) continue;
        distSum += W[j] * chordSeqCost(slot[k].chords, slot[j].chords);
        wSum += W[j];
      }
      const avgDist = wSum ? distSum / wSum : 0;
      const sc = W[k] * 2.0 + (fits[k] ? 1.8 : 0) - avgDist * 0.4;
      if (sc > bestSc) { bestSc = sc; anchorK = k; }
    }
  }

  const anchorBar = slot[anchorK];
  const L = anchorBar.chords.length;
  const cols = Array.from({ length: L }, (_, i) => [{ k: anchorK, chord: anchorBar.chords[i] }]);
  const gaps = Array.from({ length: L + 1 }, () => []);

  for (const k of presentKs) {
    if (k === anchorK) continue;
    const other = slot[k].chords;
    const { pairs } = alignChordSeq(anchorBar.chords, other);
    let lastAi = -1;
    for (const [ia, ib] of pairs) {
      if (ia >= 0 && ib >= 0) {
        cols[ia].push({ k, chord: other[ib] });
        lastAi = ia;
      } else if (ia >= 0) {
        lastAi = ia;
      } else if (ib >= 0 && lockedAnchorK === null) {
        gaps[lastAi + 1].push({ k, chord: other[ib] });
      }
    }
  }

  const allCols = [];
  for (let g = 0; g <= L; g++) {
    if (lockedAnchorK === null && gaps[g].length) {
      const byK = new Map();
      for (const item of gaps[g]) {
        if (!byK.has(item.k)) byK.set(item.k, []);
        byK.get(item.k).push(item.chord);
      }
      const maxIns = Math.max(...[...byK.values()].map(a => a.length));
      for (let idx = 0; idx < maxIns; idx++) {
        const gCol = [];
        for (const [k, arr] of byK) if (arr[idx]) gCol.push({ k, chord: arr[idx] });
        if (gCol.length) allCols.push({ entries: gCol, locked: false });
      }
    }
    if (g < L) {
      allCols.push({ entries: cols[g], locked: lockedAnchorK !== null });
    }
  }

  const totalStructW = presentKs.reduce((s, k) => s + W_rhythm[k], 0);
  const keptCols = [];
  for (const col of allCols) {
    if (col.locked) {
      keptCols.push(col);
      continue;
    }
    let pw = 0, pScore = 0;
    for (const e of col.entries) {
      pw += W_rhythm[e.k];
      pScore += W_rhythm[e.k] * (0.55 + 0.45 * e.chord.meanSure);
    }
    const aw = Math.max(0, totalStructW - pw);
    if (pScore > aw || (pw >= aw && col.entries.some(e => e.chord.meanSure >= 0.7))) {
      keptCols.push(col);
    }
  }

  const mergedChords = keptCols.map(col =>
    mergeChordColumn(col.entries, W, W_rhythm, W_slur, activeCount, totalActiveW, col.locked ? lockedAnchorK : null)
  );

  let totalBeats = 0;
  for (const c of mergedChords) if (!c.isGrace) totalBeats += c.d;
  totalBeats = grid(totalBeats);
  const whole = mergedChords.length > 0 && mergedChords.every(c => c.whole);
  const hasWhole = mergedChords.some(c => c.whole);
  const tempBar = { chords: mergedChords, beats: totalBeats, whole, hasWhole };

  const isPickup = barIdx === 0 && pickupSize > 0 && Math.abs(totalBeats - pickupSize) < 1e-3;
  const addsUp = targetSize > 0 ? (barFits(tempBar, targetSize) || isPickup) : true;

  for (const c of mergedChords) {
    for (const it of c.items) {
      const isSplit = it.disagreed && !(it.agreeCount >= 2 && addsUp);
      if (isSplit) {
        it.tok.split = true;
        if (!it.isRest) {
          const s = it.tok.sure;
          s[0] = Math.min(s[0], 0.55);
          s[1] = Math.min(s[1], 0.55);
          if (it.tok.ok !== undefined) s[0] = Math.min(s[0], 0.5);
        }
      }
    }
  }

  const suffixMeta = voteInlineMeta(presentKs.map(k => ({ k, meta: slot[k].suffixMeta })), W, totalActiveW);
  const endBarlines = voteBarlines(presentKs.map(k => ({ k, bl: slot[k].endBarlines })), W, totalActiveW);

  return { chords: mergedChords, beats: totalBeats, whole, hasWhole, suffixMeta, endBarlines, addsUp };
}

function mergeBarSlot(slot, W, targetSize, barIdx, pickupSize) {
  const res = mergeBarWithAnchor(slot, W, targetSize, barIdx, null, pickupSize);
  if (targetSize > 0 && !res.addsUp) {
    let maxW = 0;
    for (const w of W) if (w > maxW) maxW = w;
    let bestFitK = -1, bestFitSc = -1e9;
    for (let k = 0; k < slot.length; k++) {
      if (!slot[k] || !slot[k].chords.length || W[k] < 0.2 * maxW) continue;
      const fitsK = barFits(slot[k], targetSize) || (barIdx === 0 && pickupSize > 0 && Math.abs(slot[k].beats - pickupSize) < 1e-3);
      if (!fitsK) continue;
      let distSum = 0, wSum = 0;
      for (let j = 0; j < slot.length; j++) {
        if (j === k || !slot[j] || !slot[j].chords.length) continue;
        distSum += W[j] * chordSeqCost(slot[k].chords, slot[j].chords);
        wSum += W[j];
      }
      const sc = W[k] * 2.5 - (wSum ? distSum / wSum : 0) * 0.4;
      if (sc > bestFitSc) { bestFitSc = sc; bestFitK = k; }
    }
    if (bestFitK >= 0) {
      return mergeBarWithAnchor(slot, W, targetSize, barIdx, bestFitK, pickupSize);
    }
  }
  return res;
}

// --- Core Merge Pipeline ---

function mergeInternal(readings, opts = {}) {
  const staves = readings.map(parseStaff);
  const baseW = computeBaseWeights(staves);
  const { clef, tok: clefTok } = voteHeaderClef(staves, baseW, opts.expectedClef);
  const initialSize = (typeof opts.size === 'number' && opts.size > 0) ? opts.size : inferBarSize(staves, baseW);
  const W = refineWeights(staves, baseW, clef, initialSize);
  const targetSize = (typeof opts.size === 'number' && opts.size > 0) ? opts.size : (inferBarSize(staves, W) || initialSize);
  const { key, tok: keyTok } = voteHeaderKey(staves, W, opts.expectedKey);
  const { tok: timeTok } = voteHeaderTime(staves, W);

  let totalActiveW = 0, maxW = 0;
  for (const w of W) if (w > maxW) maxW = w;
  for (const w of W) if (w >= 0.25 * maxW) totalActiveW += w;
  if (totalActiveW <= 0) totalActiveW = W.reduce((a, b) => a + b, 0);

  const out = [];
  if (clefTok) out.push(clefTok);
  if (keyTok) out.push(keyTok);
  if (timeTok) out.push(timeTok);
  const leadingMeta = voteInlineMeta(staves.map((s, k) => ({ k, meta: s.leadingMeta })), W, totalActiveW);
  for (const t of leadingMeta) out.push(t);
  const leadingBl = voteBarlines(staves.map((s, k) => ({ k, bl: s.leadingBarlines })), W, totalActiveW);
  if (leadingBl.presentW > totalActiveW * 0.5) {
    for (const t of leadingBl.toks) out.push(t);
  }

  const slots = buildBarSlots(staves, W, targetSize, opts.partnerBarCount || null);
  const pickupSize = opts.pickupSize || 0;
  const mergedBars = [];
  for (let b = 0; b < slots.length; b++) {
    mergedBars.push(mergeBarSlot(slots[b], W, targetSize, b, b === 0 ? pickupSize : 0));
  }

  for (let b = 0; b < mergedBars.length; b++) {
    const mb = mergedBars[b];
    for (const c of mb.chords) {
      for (const m of c.beforeMeta) out.push(m);
      for (let i = 0; i < c.items.length; i++) {
        if (i > 0) {
          const jt = c.joinToks?.[i - 1] || c.joinTok;
          out.push(jt
            ? cloneTok(jt)
            : { r: 'chord', p: '', l: '', pos: '', s: '', sure: [1, 1, 1, 1], at: Array.isArray(c.items[i].tok.at) ? [...c.items[i].tok.at] : [0, 0] });
        }
        out.push(c.items[i].tok);
      }
    }
    for (const m of mb.suffixMeta) out.push(m);
    const isLast = b === mergedBars.length - 1;
    if (!isLast) {
      if (mb.endBarlines.toks.length) {
        for (const t of mb.endBarlines.toks) out.push(t);
      } else {
        out.push({ r: 'barline', p: '', l: '', pos: '', s: '', sure: [0.9, 0.9, 0.9, 0.9], at: [0, 0] });
      }
    } else if (mb.endBarlines.toks.length && mb.endBarlines.presentW > totalActiveW * 0.45) {
      for (const t of mb.endBarlines.toks) out.push(t);
    }
  }

  return {
    tokens: out,
    usedSize: targetSize,
    usedClef: clef,
    usedKey: key,
    barCount: mergedBars.length,
    allFit: mergedBars.length > 0 && mergedBars.every(b => b.addsUp)
  };
}

function merge(readings, opts = {}) {
  if (!Array.isArray(readings) || readings.length === 0) return [];
  if (readings.length === 1) return readings[0];
  const allNull = readings.every(r => r === null || r === undefined);
  if (allNull) return null;
  const valid = readings.filter(Array.isArray).slice(0, 5);
  if (valid.length === 0) return null;
  if (valid.length === 1) return valid[0];

  const safeOpts = opts && typeof opts === 'object' ? opts : {};
  const res = mergeInternal(valid, safeOpts);
  META.set(res.tokens, {
    readings: valid,
    usedSize: res.usedSize,
    usedClef: res.usedClef,
    usedKey: res.usedKey,
    barCount: res.barCount,
    allFit: res.allFit
  });
  return res.tokens;
}

// --- Cross-Line & Cross-Hand Fitting ---

function dominantHandHeader(stavesList) {
  const clefVotes = new Map();
  const keyVotes = new Map();
  const NONE = '__NONE__';

  for (const arr of stavesList) {
    if (!Array.isArray(arr) || !arr.length) continue;
    const meta = META.get(arr);
    if (meta && meta.readings) {
      const parsed = meta.readings.map(parseStaff);
      const bw = computeBaseWeights(parsed);
      for (let k = 0; k < parsed.length; k++) {
        if (parsed[k].clef) {
          const w = bw[k] * Math.max(0.1, tokSure(parsed[k].clefTok)[0]);
          clefVotes.set(parsed[k].clef, (clefVotes.get(parsed[k].clef) || 0) + w);
        }
        const ky = parsed[k].key || NONE;
        const kw = bw[k] * (parsed[k].keyTok ? Math.max(0.1, tokSure(parsed[k].keyTok)[0]) : 0.75);
        keyVotes.set(ky, (keyVotes.get(ky) || 0) + kw);
      }
    } else {
      const s = parseStaff(arr);
      if (s.clef) {
        const w = Math.max(0.1, tokSure(s.clefTok)[0]);
        clefVotes.set(s.clef, (clefVotes.get(s.clef) || 0) + w);
      }
      const ky = s.key || NONE;
      const kw = s.keyTok ? Math.max(0.1, tokSure(s.keyTok)[0]) : 0.75;
      keyVotes.set(ky, (keyVotes.get(ky) || 0) + kw);
    }
  }

  let domClef = null, bestC = 0;
  for (const [c, sc] of clefVotes) if (sc > bestC) { bestC = sc; domClef = c; }

  let domKey = undefined, bestK = 0;
  for (const [k, sc] of keyVotes) if (sc > bestK) { bestK = sc; domKey = k === NONE ? null : k; }

  return { domClef, domKey };
}

function patchPlainHeader(arr, domClef, domKey) {
  if (!Array.isArray(arr) || !arr.length) return;
  let firstMusicIdx = arr.findIndex(t => /^(note|rest)_/.test(tokR(t)));
  if (firstMusicIdx < 0) firstMusicIdx = arr.length;

  if (domClef) {
    let clefIdx = -1;
    for (let i = 0; i < firstMusicIdx; i++) {
      if (/^clef/.test(tokR(arr[i]))) { clefIdx = i; break; }
    }
    if (clefIdx >= 0) {
      if (arr[clefIdx].r !== domClef) arr[clefIdx] = cloneTok(arr[clefIdx], { r: domClef });
    } else {
      arr.unshift({ r: domClef, p: '', l: '', pos: '', s: '', sure: [0.9, 0.9, 0.9, 0.9], at: [0, 0] });
      firstMusicIdx++;
    }
  }

  if (domKey !== undefined) {
    let keyIdx = -1;
    for (let i = 0; i < firstMusicIdx; i++) {
      if (/^keySig/.test(tokR(arr[i]))) { keyIdx = i; break; }
    }
    if (domKey === null) {
      if (keyIdx >= 0) arr.splice(keyIdx, 1);
    } else if (keyIdx >= 0) {
      if (arr[keyIdx].r !== domKey) arr[keyIdx] = cloneTok(arr[keyIdx], { r: domKey });
    } else {
      const insertAt = arr.findIndex(t => /^clef/.test(tokR(t)));
      const pos = (insertAt >= 0 && insertAt < firstMusicIdx) ? insertAt + 1 : 0;
      arr.splice(pos, 0, { r: domKey, p: '', l: '', pos: '', s: '', sure: [0.9, 0.9, 0.9, 0.9], at: [0, 0] });
    }
  }
}

function computePageSizes(lines) {
  const parsed = lines.map(l => ({
    right: Array.isArray(l?.right) ? parseStaff(l.right) : null,
    left: Array.isArray(l?.left) ? parseStaff(l.left) : null
  }));
  const sections = [];
  let cur = { start: 0, unit: 4, lines: [] };
  for (let i = 0; i < parsed.length; i++) {
    const r = parsed[i].right, f = parsed[i].left;
    const tStr = r?.time || f?.time || r?.bars.find(b => b.time)?.time || f?.bars.find(b => b.time)?.time;
    const unit = typeof tStr === 'string' ? parseTimeUnit(tStr) : (typeof tStr === 'number' ? tStr : 0);
    if (i > 0 && unit) {
      sections.push(cur);
      cur = { start: i, unit, lines: [] };
    } else if (i === 0 && unit) {
      cur.unit = unit;
    }
    cur.lines.push(i);
  }
  sections.push(cur);

  const lineSize = new Array(lines.length).fill(0);
  let fallbackSize = 4;
  for (const sec of sections) {
    const votes = new Map();
    for (const i of sec.lines) {
      const r = parsed[i].right, f = parsed[i].left;
      const rBars = r ? r.bars : [];
      const fBars = f ? f.bars : [];
      const maxB = Math.max(rBars.length, fBars.length);
      for (let b = 0; b < maxB; b++) {
        const rb = rBars[b], fb = fBars[b];
        const same = rb && fb && !rb.whole && !fb.whole && Math.abs(rb.beats - fb.beats) < 1e-3;
        const w = same ? 1.5 : 1.0;
        if (rb && !rb.whole && rb.beats > 0) votes.set(rb.beats, (votes.get(rb.beats) || 0) + w);
        if (fb && !fb.whole && fb.beats > 0) votes.set(fb.beats, (votes.get(fb.beats) || 0) + w);
      }
      for (const side of ['right', 'left']) {
        const arr = lines[i]?.[side];
        const meta = Array.isArray(arr) ? META.get(arr) : null;
        if (!meta?.readings) continue;
        for (const rd of meta.readings) {
          const st = parseStaff(rd);
          for (const b of st.bars) {
            if (!b.whole && b.beats > 0) votes.set(b.beats, (votes.get(b.beats) || 0) + 0.35);
          }
        }
      }
    }
    const unit = sec.unit || 4;
    const fits = [...votes]
      .filter(([v]) => v >= 1 && v <= 8 && Math.abs((v * unit) / 4 - Math.round((v * unit) / 4)) < 1e-6)
      .sort((a, b) => b[1] - a[1]);
    const size = fits[0]?.[0] || fallbackSize;
    fallbackSize = size;
    for (const i of sec.lines) lineSize[i] = size;
  }

  // Detect genuine pickup on line 0 bar 0 when both hands (or single hand) agree on a shorter beat count
  let pickupSize = 0;
  if (parsed.length > 0 && lineSize[0] > 0) {
    const r0 = parsed[0].right?.bars[0], f0 = parsed[0].left?.bars[0];
    if (r0 && f0 && !r0.whole && !f0.whole && Math.abs(r0.beats - f0.beats) < 1e-3 && r0.beats > 0 && r0.beats < lineSize[0] - 1e-3) {
      pickupSize = r0.beats;
    } else if (r0 && !parsed[0].left && !r0.whole && r0.beats > 0 && r0.beats < lineSize[0] - 1e-3) {
      pickupSize = r0.beats;
    }
  }
  return { lineSize, pickupSize };
}

function fit(lines) {
  if (!Array.isArray(lines) || lines.length === 0) return lines;

  const hasExplicitLeft = lines.some(l => Array.isArray(l?.left));
  const groups = [];
  if (hasExplicitLeft) {
    groups.push(lines.map((l, i) => ({ i, side: 'right', arr: l?.right })).filter(x => Array.isArray(x.arr)));
    groups.push(lines.map((l, i) => ({ i, side: 'left', arr: l?.left })).filter(x => Array.isArray(x.arr)));
  } else {
    const clefs = lines.map(l => Array.isArray(l?.right) ? parseStaff(l.right).clef : null);
    let altPairs = 0;
    for (let i = 0; i + 1 < clefs.length; i += 2) {
      if (/G/.test(clefs[i] || '') && /F/.test(clefs[i + 1] || '')) altPairs++;
    }
    if (altPairs >= 2 || (lines.length === 2 && altPairs === 1)) {
      groups.push(lines.map((l, i) => ({ i, side: 'right', arr: l?.right })).filter(x => x.i % 2 === 0 && Array.isArray(x.arr)));
      groups.push(lines.map((l, i) => ({ i, side: 'right', arr: l?.right })).filter(x => x.i % 2 === 1 && Array.isArray(x.arr)));
    } else {
      groups.push(lines.map((l, i) => ({ i, side: 'right', arr: l?.right })).filter(x => Array.isArray(x.arr)));
    }
  }

  const { lineSize, pickupSize } = computePageSizes(lines);

  for (const grp of groups) {
    if (grp.length === 0) continue;
    const { domClef, domKey } = grp.length >= 2 ? dominantHandHeader(grp.map(x => x.arr)) : { domClef: null, domKey: undefined };

    for (const item of grp) {
      const arr = item.arr;
      const sz = lineSize[item.i] || 0;
      const pSz = item.i === 0 ? pickupSize : 0;
      const meta = META.get(arr);
      if (meta && meta.readings) {
        const needsUpdate =
          (sz > 0 && sz !== meta.usedSize) ||
          (pSz > 0) ||
          (domClef && domClef !== meta.usedClef) ||
          (domKey !== undefined && domKey !== meta.usedKey);
        if (needsUpdate) {
          const res = mergeInternal(meta.readings, {
            size: sz || undefined,
            pickupSize: pSz,
            expectedClef: domClef || undefined,
            expectedKey: domKey
          });
          arr.splice(0, arr.length, ...res.tokens);
          META.set(arr, {
            readings: meta.readings,
            usedSize: res.usedSize,
            usedClef: res.usedClef,
            usedKey: res.usedKey,
            barCount: res.barCount,
            allFit: res.allFit
          });
        }
      } else if (grp.length >= 2) {
        patchPlainHeader(arr, domClef, domKey);
      }
    }
  }

  if (hasExplicitLeft) {
    for (let i = 0; i < lines.length; i++) {
      const rArr = lines[i]?.right, lArr = lines[i]?.left;
      if (!Array.isArray(rArr) || !Array.isArray(lArr)) continue;
      const rMeta = META.get(rArr), lMeta = META.get(lArr);
      const rBars = rMeta ? rMeta.barCount : parseStaff(rArr).bars.length;
      const lBars = lMeta ? lMeta.barCount : parseStaff(lArr).bars.length;
      if (rBars === lBars) continue;
      const sz = lineSize[i] || 0;
      const pSz = i === 0 ? pickupSize : 0;
      if (rMeta && !rMeta.allFit && (!lMeta || lMeta.allFit) && lBars > 0) {
        const res = mergeInternal(rMeta.readings, {
          size: sz || undefined,
          pickupSize: pSz,
          expectedClef: rMeta.usedClef || undefined,
          expectedKey: rMeta.usedKey,
          partnerBarCount: lBars
        });
        if (res.barCount === lBars && (res.allFit || !rMeta.allFit)) {
          rArr.splice(0, rArr.length, ...res.tokens);
          META.set(rArr, { ...rMeta, barCount: res.barCount, allFit: res.allFit });
        }
      } else if (lMeta && !lMeta.allFit && (!rMeta || rMeta.allFit) && rBars > 0) {
        const res = mergeInternal(lMeta.readings, {
          size: sz || undefined,
          pickupSize: pSz,
          expectedClef: lMeta.usedClef || undefined,
          expectedKey: lMeta.usedKey,
          partnerBarCount: rBars
        });
        if (res.barCount === rBars && (res.allFit || !lMeta.allFit)) {
          lArr.splice(0, lArr.length, ...res.tokens);
          META.set(lArr, { ...lMeta, barCount: res.barCount, allFit: res.allFit });
        }
      }
    }
  }

  return lines;
}

globalThis.Agree = { merge, fit };
}
