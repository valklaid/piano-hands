// Turns the music signs, lines, polygons, curves and words extracted from PDF pages into notes.
// Plain script with globalThis.PdfScore = { read(pages, options = {}) }, no dependencies.
{
const STEPS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const STEP_SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];

// Diatonic index D = octave * 7 + stepIndex (C4 = 28, E4 = 30, G4 = 32, F3 = 24, G2 = 18).
const CLEF_REF = {
  gClef: 32, gClef8vb: 25, gClef8va: 39, gClef15mb: 18, gClef15ma: 46,
  fClef: 24, fClef8vb: 17, fClef8va: 31, fClef15mb: 10, fClef15ma: 38,
  cClef: 28,
};
const DEFAULT_CLEF_POS = { gClef: 2, fClef: 6, cClef: 4 };

const ACC_VAL = {
  flat: -1, natural: 0, sharp: 1, sharp2: 2, sharpSharp: 2,
  flat2: -2, naturalFlat: -1, naturalSharp: 1, sharp3: 3, flat3: -3,
};
const HEAD_DUR = { headDouble: 8, headWhole: 4, headHalf: 2, headBlack: 1 };
const REST_DUR = {
  restDouble: 8, restWhole: 4, restHalf: 2, rest4: 1,
  rest8: 0.5, rest16: 0.25, rest32: 0.125, rest64: 0.0625, rest128: 0.03125, rest256: 1 / 64, rest512: 1 / 128, rest1024: 1 / 256,
};
const NOTE_GLYPH_DUR = { noteWhole: 4, noteHalf: 2, noteQuarter: 1, note8: 0.5, note16: 0.25 };
const STAC_NAMES = new Set(['staccato', 'staccatissimo', 'marcatoStaccato', 'accentStaccato', 'tenutoStaccato']);
const ACC_NAMES = new Set(['accent', 'marcato', 'marcatoStaccato', 'accentStaccato', 'tenutoAccent']);

const grid = t => Math.round(t * 960) / 960;
const r2 = v => Math.round(v * 100) / 100;
const beatOf = (size, unit) => {
  if (globalThis.MusicXML?.beatOf) return globalThis.MusicXML.beatOf(size, unit);
  return unit >= 8 ? (Math.abs(size / 1.5 % 1) < 1e-6 && size > 1.5 ? 1.5 : 0.5) : 1;
};

function keyAlter(key, step) {
  if (!key) return 0;
  if (key > 0) return SHARP_ORDER.indexOf(step) < key ? 1 : 0;
  return FLAT_ORDER.indexOf(step) < -key ? -1 : 0;
}

function diatonicToPitch(d, alter) {
  const octave = Math.floor(d / 7);
  const stepIdx = ((d % 7) + 7) % 7;
  const step = STEPS[stepIdx];
  const midi = 12 * (octave + 1) + STEP_SEMI[step] + alter;
  return { midi, typed: { step, alter, octave }, step, octave };
}

function median(arr) {
  if (!arr.length) return 0;
  const s = arr.slice().sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/* ==================== 1. STAVES ==================== */

function findStaves(page) {
  const lines = page.lines || [];
  const pageW = page.w || 600;
  const pageH = page.h || 800;
  const hSegs = [];
  const minSegLen = Math.max(2, pageW * 0.004);
  const maxLineW = Math.max(2.2, pageH * 0.004);
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const x0 = Math.min(l.x1, l.x2), x1 = Math.max(l.x1, l.x2);
    const dx = x1 - x0, dy = Math.abs(l.y2 - l.y1);
    if (dx < minSegLen || dy > Math.max(0.6, dx * 0.01)) continue;
    // Exclude very thick filled horizontal rectangles (like multi-bar rest bars)
    if (l.w && l.w > maxLineW && dx < pageW * 0.15) continue;
    hSegs.push({ idx: i, x0, x1, y: (l.y1 + l.y2) / 2, w: l.w || 0.5 });
  }
  if (hSegs.length < 5) return { staves: [], usedLineIdx: new Set() };

  // Cluster horizontal segments by y
  hSegs.sort((a, b) => a.y - b.y || a.x0 - b.x0);
  const yTol = Math.max(0.55, pageH * 0.0007);
  const yGroups = [];
  for (const seg of hSegs) {
    const last = yGroups[yGroups.length - 1];
    if (last && Math.abs(seg.y - last.y) <= yTol) {
      last.segs.push(seg);
      last.ySum += seg.y;
      last.y = last.ySum / last.segs.length;
    } else {
      yGroups.push({ y: seg.y, ySum: seg.y, segs: [seg] });
    }
  }

  // Merge contiguous/overlapping segments within each y cluster into spans
  const spans = [];
  const xGapTol = Math.max(3.5, pageW * 0.008);
  for (const g of yGroups) {
    g.segs.sort((a, b) => a.x0 - b.x0);
    let cur = null;
    for (const s of g.segs) {
      if (cur && s.x0 <= cur.x1 + xGapTol) {
        cur.x1 = Math.max(cur.x1, s.x1);
        cur.ySum += s.y;
        cur.count++;
        cur.y = cur.ySum / cur.count;
        cur.idxs.push(s.idx);
      } else {
        if (cur) spans.push(cur);
        cur = { x0: s.x0, x1: s.x1, y: s.y, ySum: s.y, count: 1, idxs: [s.idx] };
      }
    }
    if (cur) spans.push(cur);
  }

  // Filter candidate long staff lines
  const minSpan = Math.max(16, pageW * 0.035);
  const cand = spans.filter(s => s.x1 - s.x0 >= minSpan).sort((a, b) => a.y - b.y);
  const usedSpan = new Set();
  const rawStaves = [];
  const minSp = Math.max(1.5, pageH * 0.0015);
  const maxSp = Math.max(28, pageH * 0.08);
  const maxStaffH = maxSp * 4.5;

  for (let i = 0; i < cand.length; i++) {
    if (usedSpan.has(i)) continue;
    // Try to form a 5-line staff starting at cand[i]
    const base = cand[i];
    const baseW = base.x1 - base.x0;
    // Collect candidates below base with matching horizontal span
    const below = [];
    for (let j = i + 1; j < cand.length; j++) {
      if (usedSpan.has(j)) continue;
      const c = cand[j];
      const dy = c.y - base.y;
      if (dy > maxStaffH) break;
      if (dy < minSp * 0.9) continue;
      const ov = Math.min(base.x1, c.x1) - Math.max(base.x0, c.x0);
      const un = Math.max(base.x1, c.x1) - Math.min(base.x0, c.x0);
      if (ov >= un * 0.72) below.push({ j, c });
    }
    let found = null;
    for (let k = 0; k < below.length; k++) {
      const sp = below[k].c.y - base.y;
      if (sp < minSp || sp > maxSp) continue;
      if (baseW < sp * 5.5) continue;
      const tol = Math.max(0.5, sp * 0.11);
      const picked = [i, below[k].j];
      for (let lineNo = 2; lineNo <= 4; lineNo++) {
        const targetY = base.y + lineNo * sp;
        let best = null, bestErr = tol;
        for (const b of below) {
          if (picked.includes(b.j)) continue;
          const err = Math.abs(b.c.y - targetY);
          if (err < bestErr) { bestErr = err; best = b.j; }
        }
        if (best === null) break;
        picked.push(best);
      }
      if (picked.length === 5) {
        const ys = picked.map(idx => cand[idx].y);
        const gaps = [ys[1] - ys[0], ys[2] - ys[1], ys[3] - ys[2], ys[4] - ys[3]];
        const meanSp = (ys[4] - ys[0]) / 4;
        if (gaps.every(g => Math.abs(g - meanSp) <= Math.max(0.5, meanSp * 0.1))) {
          found = { picked, ys, sp: meanSp };
          break;
        }
      }
    }
    if (found) { // the ledger lines of a run of high notes are no staff
      const long = found.picked.flatMap(i => cand[i].idxs).map(i => Math.abs(lines[i].x2 - lines[i].x1)).sort((a, b) => b - a); if (long[4] < found.sp * 5) found = null; }
    if (found) {
      const x0 = Math.min(...found.picked.map(idx => cand[idx].x0));
      const x1 = Math.max(...found.picked.map(idx => cand[idx].x1));
      const idxs = [];
      for (const idx of found.picked) {
        usedSpan.add(idx);
        idxs.push(...cand[idx].idxs);
      }
      rawStaves.push({
        y0: found.ys[0], y1: found.ys[1], y2: found.ys[2], y3: found.ys[3], y4: found.ys[4],
        ys: found.ys, sp: found.sp, x0, x1, lineIdxs: idxs,
      });
    }
  }

  if (!rawStaves.length) return { staves: [], usedLineIdx: new Set() };

  // Filter out small ossia staves compared to main staff spacing on this page
  const sps = rawStaves.map(s => s.sp);
  const topSp = Math.max(...sps);
  const mainSps = sps.filter(v => v >= topSp * 0.85);
  const refSp = median(mainSps.length ? mainSps : sps);
  const staves = [];
  const usedLineIdx = new Set();
  for (const st of rawStaves) {
    // Always mark all staff lines as used so ossia lines don't become ledger/tuplet lines
    for (const idx of st.lineIdxs) usedLineIdx.add(idx);
    if (st.sp >= refSp * 0.82) staves.push(st);
  }
  staves.sort((a, b) => a.y0 - b.y0);
  return { staves, usedLineIdx };
}

/* ==================== 2. VERTICAL LINES, BRACES, SYSTEMS ==================== */

function collectVerticals(page, usedLineIdx, refSp) {
  const raw = [];
  const lines = page.lines || [];
  for (let i = 0; i < lines.length; i++) {
    if (usedLineIdx.has(i)) continue;
    const l = lines[i];
    const y0 = Math.min(l.y1, l.y2), y1 = Math.max(l.y1, l.y2);
    const dy = y1 - y0, dx = Math.abs(l.x2 - l.x1);
    if (dy < refSp * 1.2 || dx > Math.max(0.5, refSp * 0.12)) continue;
    raw.push({ x: (l.x1 + l.x2) / 2, y0, y1, w: l.w || 0.5, idx: i });
  }
  // Thick barlines might also be in polys as thin vertical rectangles
  const polys = page.polys || [];
  for (let i = 0; i < polys.length; i++) {
    const pts = polys[i].p;
    if (!pts || pts.length < 4) continue;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [px, py] of pts) {
      if (px < x0) x0 = px; if (px > x1) x1 = px;
      if (py < y0) y0 = py; if (py > y1) y1 = py;
    }
    const w = x1 - x0, h = y1 - y0;
    if (h >= refSp * 3.2 && w > 0.1 && w <= refSp * 1.2 && w < h * 0.35) {
      raw.push({ x: (x0 + x1) / 2, y0, y1, w, polyIdx: i });
    }
  }
  // Merge collinear touching/overlapping vertical segments at same x
  raw.sort((a, b) => a.x - b.x || a.y0 - b.y0);
  const merged = [];
  const xTol = Math.max(0.35, refSp * 0.08);
  const yGapTol = Math.max(1.0, refSp * 0.45);
  for (const v of raw) {
    let hit = null;
    for (let k = merged.length - 1; k >= 0; k--) {
      const m = merged[k];
      if (v.x - m.x > xTol) break;
      if (Math.abs(v.w - m.w) <= Math.max(0.5, refSp * 0.25) && v.y0 <= m.y1 + yGapTol && v.y1 >= m.y0 - yGapTol) {
        hit = m;
        break;
      }
    }
    if (hit) {
      hit.y0 = Math.min(hit.y0, v.y0);
      hit.y1 = Math.max(hit.y1, v.y1);
      hit.w = Math.max(hit.w, v.w);
      hit.segs.push(v);
    } else {
      merged.push({ x: v.x, y0: v.y0, y1: v.y1, w: v.w, segs: [v] });
    }
  }
  return merged;
}

function findBraces(page, staves) {
  const braces = [];
  for (const m of page.marks || []) {
    if (m.n === 'brace') {
      // SMuFL brace origin is bottom-left; height ~ s
      braces.push({ x: m.x, y0: m.y - m.s, y1: m.y });
    }
  }
  // Also detect braces drawn as tall narrow curves to the left of staves
  const refSp = staves.length ? median(staves.map(s => s.sp)) : 5;
  for (const c of page.curves || []) {
    const pts = c.p;
    if (!pts || pts.length < 4) continue;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [px, py] of pts) {
      if (px < x0) x0 = px; if (px > x1) x1 = px;
      if (py < y0) y0 = py; if (py > y1) y1 = py;
    }
    const w = x1 - x0, h = y1 - y0;
    if (h >= refSp * 7 && w <= refSp * 3.5 && h > w * 3) {
      braces.push({ x: (x0 + x1) / 2, y0, y1 });
    }
  }
  return braces;
}

function staffClefHint(page, st) {
  const sp = st.sp;
  let firstClef = null;
  for (const m of page.marks || []) {
    if (CLEF_REF[m.n] === undefined) continue;
    if (m.x < st.x0 - sp * 1.5 || m.x > st.x0 + sp * 10) continue;
    if (m.y < st.y0 - sp * 2.5 || m.y > st.y4 + sp * 2.5) continue;
    if (!firstClef || m.x < firstClef.x) firstClef = m;
  }
  return firstClef?.n || null;
}

function buildSystems(page, staves, vertLines) {
  if (!staves.length) return [];
  const braces = findBraces(page, staves);
  const n = staves.length;

  // Check pairwise connections between adjacent staves i and i+1
  const bracedPair = Array(n - 1).fill(false);
  const innerBarJoined = Array(n - 1).fill(false);
  const leftJoined = Array(n - 1).fill(false);

  for (let i = 0; i < n - 1; i++) {
    const a = staves[i], b = staves[i + 1];
    const sp = (a.sp + b.sp) / 2;
    const xOverlap = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
    if (xOverlap < Math.min(a.x1 - a.x0, b.x1 - b.x0) * 0.5) continue;

    // Brace connecting a and b
    for (const br of braces) {
      if (br.x <= Math.min(a.x0, b.x0) + sp * 1.5 && br.x >= Math.min(a.x0, b.x0) - sp * 6) {
        if (Math.abs(br.y0 - a.y0) <= sp * 2.5 && Math.abs(br.y1 - b.y4) <= sp * 2.5) {
          bracedPair[i] = true;
          break;
        }
      }
    }
    // Vertical lines spanning across gap between a and b
    for (const v of vertLines) {
      if (v.y0 <= a.y4 + sp * 0.5 && v.y1 >= b.y0 - sp * 0.5) {
        if (v.x >= Math.min(a.x0, b.x0) - sp * 2.0 && v.x <= Math.min(a.x0, b.x0) + sp * 1.2) {
          leftJoined[i] = true;
        } else if (v.x > Math.min(a.x0, b.x0) + sp * 1.2 && v.x <= Math.max(a.x1, b.x1) + sp * 1.0) {
          innerBarJoined[i] = true;
        }
      }
    }
  }

  // Group staves into raw systems
  const rawSystems = [];
  let start = 0;
  for (let i = 0; i < n; i++) {
    const connected = i < n - 1 && (bracedPair[i] || innerBarJoined[i] || leftJoined[i]);
    if (!connected) {
      rawSystems.push({ from: start, to: i, staves: staves.slice(start, i + 1) });
      start = i + 1;
    }
  }

  // Rule 1 fallback: lone treble and lone bass staff stacked with no connecting line/brace -> pair them
  const mergedSystems = [];
  for (let i = 0; i < rawSystems.length; i++) {
    const cur = rawSystems[i], nxt = rawSystems[i + 1];
    if (cur.staves.length === 1 && nxt && nxt.staves.length === 1) {
      const a = cur.staves[0], b = nxt.staves[0];
      const sp = (a.sp + b.sp) / 2;
      const cA = staffClefHint(page, a), cB = staffClefHint(page, b);
      const xMatch = Math.abs(a.x0 - b.x0) <= sp * 3 && Math.abs(a.x1 - b.x1) <= sp * 3;
      const gap = b.y0 - a.y4;
      const nextGap = rawSystems[i + 2] ? rawSystems[i + 2].staves[0].y0 - b.y4 : Infinity;
      if (xMatch && /^gClef/.test(cA || '') && /^fClef/.test(cB || '') && gap > sp && gap < sp * 20 && gap <= nextGap * 1.15) {
        mergedSystems.push({ from: cur.from, to: nxt.to, staves: [a, b] });
        i++;
        continue;
      }
    }
    mergedSystems.push(cur);
  }

  // Pick piano pair (or single staff) in each system, and find labels of left-out staves
  const systems = [];
  for (const sys of mergedSystems) {
    const k = sys.staves.length;
    let rightIdx = 0, leftIdx = -1;
    if (k === 1) {
      rightIdx = 0;
    } else if (k === 2) {
      rightIdx = 0;
      leftIdx = 1;
    } else {
      // Find braced pair inside this system (prefer bottom-most or labeled Piano)
      const bPairs = [];
      for (let j = 0; j < k - 1; j++) {
        if (bracedPair[sys.from + j]) bPairs.push(j);
      }
      if (bPairs.length) {
        rightIdx = bPairs[bPairs.length - 1];
        leftIdx = rightIdx + 1;
      } else {
        // Pair joined by inner barlines running through both (and ideally not through neighbors)
        const iPairs = [];
        for (let j = 0; j < k - 1; j++) {
          if (innerBarJoined[sys.from + j]) iPairs.push(j);
        }
        if (iPairs.length) {
          rightIdx = iPairs[iPairs.length - 1];
          leftIdx = rightIdx + 1;
        } else {
          // Bottom two staves (treble + bass)
          rightIdx = k - 2;
          leftIdx = k - 1;
        }
      }
    }

    const leftOutNames = [];
    for (let j = 0; j < k; j++) {
      if (j === rightIdx || j === leftIdx) continue;
      const st = sys.staves[j];
      const sp = st.sp;
      const labelWords = (page.words || []).filter(w =>
        w.end <= st.x0 + sp * 0.5 && w.x >= st.x0 - sp * 25 &&
        w.y >= st.y0 - sp * 2 && w.y <= st.y4 + sp * 2 &&
        !/^\d+$/.test(w.t.trim())
      ).sort((a, b) => a.x - b.x);
      const name = labelWords.map(w => w.t.trim()).join(' ').trim();
      leftOutNames.push(name || 'another staff');
    }

    const pianoStaves = leftIdx >= 0 ? [sys.staves[rightIdx], sys.staves[leftIdx]] : [sys.staves[rightIdx]];
    const sp = median(pianoStaves.map(s => s.sp));
    systems.push({
      allStaves: sys.staves,
      staves: pianoStaves,
      right: sys.staves[rightIdx],
      left: leftIdx >= 0 ? sys.staves[leftIdx] : null,
      leftOutNames,
      sp,
      x0: Math.min(...pianoStaves.map(s => s.x0)),
      x1: Math.max(...pianoStaves.map(s => s.x1)),
      y0: pianoStaves[0].y0,
      y1: pianoStaves[pianoStaves.length - 1].y4,
      allY0: sys.staves[0].y0,
      allY1: sys.staves[sys.staves.length - 1].y4,
    });
  }
  return systems;
}

/* ==================== 3. BAR LINES, BARS, VOLTAS ==================== */

function findSystemBarlines(page, sys, vertLines) {
  const sp = sys.sp;
  const s0 = sys.right, s1 = sys.left;

  // Quick list of full-size heads in this system to reject stems
  const heads = [];
  for (const m of page.marks || []) {
    if (!HEAD_DUR[m.n]) continue;
    if (m.x < sys.x0 - sp * 2 || m.x > sys.x1 + sp * 2) continue;
    if (m.y < sys.y0 - sp * 8 || m.y > sys.y1 + sp * 8) continue;
    if ((m.s ?? sp * 4) < sp * 3.2) continue;
    heads.push(m);
  }

  const isBarlineSegForStaff = (v, st) =>
    Math.abs(v.y0 - st.y0) <= sp * 0.55 && Math.abs(v.y1 - st.y4) <= sp * 0.55;

  const spansBoth = v =>
    s1 && Math.abs(v.y0 - s0.y0) <= sp * 0.65 && Math.abs(v.y1 - s1.y4) <= sp * 0.65;

  // Collect candidate barline verticals
  const barVerts = [];
  const xTol = sp * 0.35;

  if (s1) {
    const onS0 = [], onS1 = [];
    for (const v of vertLines) {
      if (v.x < sys.x0 - sp * 1.2 || v.x > sys.x1 + sp * 1.2) continue;
      if (spansBoth(v)) {
        barVerts.push({ x: v.x, w: v.w, both: true, v });
      } else if (isBarlineSegForStaff(v, s0)) {
        onS0.push(v);
      } else if (isBarlineSegForStaff(v, s1)) {
        onS1.push(v);
      } else if (v.y0 <= s0.y0 + sp * 0.55 && v.y1 >= s1.y4 - sp * 0.55 && v.y0 >= sys.allY0 - sp * 0.8 && v.y1 <= sys.allY1 + sp * 0.8) {
        // Multi-staff system barline spanning across extra staves too
        barVerts.push({ x: v.x, w: v.w, both: true, v });
      }
    }
    // Pair separate s0 + s1 barlines at the same x (like clementi.json)
    for (const v0 of onS0) {
      if (barVerts.some(b => Math.abs(b.x - v0.x) <= xTol && Math.abs(b.w - v0.w) <= sp * 0.25)) continue;
      const v1 = onS1.find(u => Math.abs(u.x - v0.x) <= xTol);
      const stem = v => heads.some(h => Math.min(Math.abs(v.x - h.x), Math.abs(v.x - h.x - (h.w || sp * 1.25))) <= sp * 0.28 && Math.min(Math.abs(v.y0 - h.y), Math.abs(v.y1 - h.y)) <= sp * 0.45);
      if (v1 && !(stem(v0) && stem(v1))) { // two stems, one in each staff, can be just as long as a bar line
        barVerts.push({ x: (v0.x + v1.x) / 2, w: Math.max(v0.w, v1.w), both: false, v: v0, v2: v1 });
      }
    }
  } else {
    // Single-staff system: vertical must align tightly with s0.y0..s0.y4 AND not be a stem
    for (const v of vertLines) {
      if (v.x < sys.x0 - sp * 1.2 || v.x > sys.x1 + sp * 1.2) continue;
      if (!isBarlineSegForStaff(v, s0)) continue;
      // Reject if clearly a stem attached to a head
      const touchesHead = heads.some(h => {
        const hw = h.w || sp * 1.25;
        const nearX = Math.abs(v.x - h.x) <= sp * 0.28 || Math.abs(v.x - (h.x + hw)) <= sp * 0.28;
        const nearEnd = Math.abs(v.y0 - h.y) <= sp * 0.45 || Math.abs(v.y1 - h.y) <= sp * 0.45;
        return nearX && nearEnd;
      });
      if (!touchesHead) barVerts.push({ x: v.x, w: v.w, both: false, v });
    }
  }

  // Also support barline glyphs in marks (barSingle, barDouble, barFinal)
  for (const m of page.marks || []) {
    if (m.n !== 'barSingle' && m.n !== 'barDouble' && m.n !== 'barFinal') continue;
    if (m.x < sys.x0 - sp || m.x > sys.x1 + sp) continue;
    if (m.y < sys.y0 - sp * 2 || m.y > sys.y1 + sp * 2) continue;
    barVerts.push({ x: m.x + (m.w || 0) / 2, w: m.n === 'barFinal' ? sp * 0.5 : sp * 0.15, glyph: true });
  }

  barVerts.sort((a, b) => a.x - b.x);

  // Cluster thin+thick double/final/repeat barlines into single barline events
  const clusters = [];
  const headOrRestXs = (page.marks || [])
    .filter(m => (HEAD_DUR[m.n] || REST_DUR[m.n]) && m.x >= sys.x0 - sp && m.x <= sys.x1 + sp && m.y >= sys.y0 - sp * 6 && m.y <= sys.y1 + sp * 6 && (m.s ?? sp * 4) >= sp * 3.0)
    .map(m => m.x + (m.w || sp) / 2);

  for (const bv of barVerts) {
    const last = clusters[clusters.length - 1];
    if (last && bv.x - last.x1 <= sp * 2.2) {
      const hasContentBetween = headOrRestXs.some(hx => hx > last.x1 + sp * 0.15 && hx < bv.x - sp * 0.15);
      if (!hasContentBetween) {
        last.x1 = Math.max(last.x1, bv.x);
        last.xMid = (last.x0 + last.x1) / 2;
        last.lines.push(bv);
        if (bv.w >= sp * 0.35) last.hasThick = true;
        continue;
      }
    }
    clusters.push({
      x0: bv.x, x1: bv.x, xMid: bv.x,
      lines: [bv],
      hasThick: bv.w >= sp * 0.35,
      isDouble: false,
      repeatLeft: false,
      repeatRight: false,
    });
  }

  // Mark double/repeat barlines and collect all line indices that belong to barlines
  const barlineLineIdxs = new Set();
  const barlinePolyIdxs = new Set();
  for (const cl of clusters) {
    if (cl.lines.length >= 2 || cl.hasThick) cl.isDouble = true;
    for (const bv of cl.lines) {
      for (const vv of [bv.v, bv.v2]) {
        if (!vv) continue;
        for (const seg of vv.segs || []) {
          if (seg.idx !== undefined) barlineLineIdxs.add(seg.idx);
          if (seg.polyIdx !== undefined) barlinePolyIdxs.add(seg.polyIdx);
        }
      }
    }
  }

  // Detect repeat dots adjacent to each barline cluster
  for (const m of page.marks || []) {
    if (m.n !== 'repeatDot' && m.n !== 'repeatDots') continue;
    if (m.y < sys.y0 - sp * 1.5 || m.y > sys.y1 + sp * 1.5) continue;
    const mx = m.x + (m.w || 0) / 2;
    for (const cl of clusters) {
      if (mx < cl.x0 && cl.x0 - mx <= sp * 2.2) cl.repeatLeft = true;
      else if (mx > cl.x1 && mx - cl.x1 <= sp * 2.2) cl.repeatRight = true;
    }
  }

  // Ensure start and end boundaries exist
  if (!clusters.length || clusters[0].x0 - sys.x0 > sp * 1.8) {
    clusters.unshift({ x0: sys.x0, x1: sys.x0, xMid: sys.x0, lines: [], hasThick: false, isDouble: false, repeatLeft: false, repeatRight: false, synthetic: true });
  }
  if (sys.x1 - clusters[clusters.length - 1].x1 > sp * 1.8) {
    clusters.push({ x0: sys.x1, x1: sys.x1, xMid: sys.x1, lines: [], hasThick: false, isDouble: false, repeatLeft: false, repeatRight: false, synthetic: true });
  }

  return { clusters, barlineLineIdxs, barlinePolyIdxs };
}

function findVoltas(page, sys, bars, usedLineIdx) {
  const sp = sys.sp;
  const s0 = sys.right;
  const lines = page.lines || [];
  // Horizontal lines above top staff (1.5..10 sp above s0.y0) spanning at least 4 sp
  const hLines = [];
  for (let i = 0; i < lines.length; i++) {
    if (usedLineIdx.has(i)) continue;
    const l = lines[i];
    const x0 = Math.min(l.x1, l.x2), x1 = Math.max(l.x1, l.x2);
    const dy = Math.abs(l.y2 - l.y1), y = (l.y1 + l.y2) / 2;
    if (dy > sp * 0.25 || x1 - x0 < sp * 4) continue;
    if (y >= s0.y0 - sp * 10 && y <= s0.y0 - sp * 1.2 && x1 >= sys.x0 && x0 <= sys.x1 + sp) {
      hLines.push({ x0, x1, y, idx: i });
    }
  }
  // Vertical hooks near left/right of those horizontal lines
  const vLines = [];
  for (let i = 0; i < lines.length; i++) {
    if (usedLineIdx.has(i)) continue;
    const l = lines[i];
    const y0 = Math.min(l.y1, l.y2), y1 = Math.max(l.y1, l.y2);
    const dx = Math.abs(l.x2 - l.x1), x = (l.x1 + l.x2) / 2;
    if (dx > sp * 0.25 || y1 - y0 < sp * 1.0 || y1 - y0 > sp * 5.0) continue;
    if (y0 >= s0.y0 - sp * 10 && y1 <= s0.y0 + sp * 0.5) {
      vLines.push({ x, y0, y1, idx: i });
    }
  }

  const voltas = [], silent = [];
  const voltaWords = new Set();
  for (const h of hLines) {
    const leftHook = vLines.find(v => Math.abs(v.x - h.x0) <= sp * 0.6 && Math.abs(v.y0 - h.y) <= sp * 0.6);
    if (!leftHook) continue;
    // Look for ending number word near left corner (below h.y, right of h.x0)
    const numWord = (page.words || []).find(w => {
      const t = w.t.trim();
      if (!/^\d+(?:\s*[.,-]\s*\d+)*\.?$/.test(t)) return false;
      return w.x >= h.x0 - sp * 0.5 && w.x <= h.x0 + sp * 5.0 && w.y >= h.y && w.y <= h.y + sp * 4.5;
    });
    if (!numWord) { silent.push(h); continue; }
    const nums = numWord.t.match(/\d+/g).map(Number);
    voltas.push({ x0: h.x0, x1: h.x1, y: h.y, nums, maxNum: Math.max(...nums), minNum: Math.min(...nums) });
    voltaWords.add(numWord);
  }

  // Brackets whose number can't be read: the first one ends at a repeat sign, the next one follows it
  for (const h of silent.sort((a, b) => a.x0 - b.x0)) {
    const last = bars.filter(b => Math.min(b.x1, h.x1) - Math.max(b.x0, h.x0) > (b.x1 - b.x0) * 0.45).at(-1), before = voltas.filter(v => Math.abs(v.x1 - h.x0) < sp * 3).at(-1);
    if (!last) continue; const n = before ? before.maxNum + 1 : last.endsAtRepeat ? 1 : 0; if (n) voltas.push({ x0: h.x0, x1: h.x1, y: h.y, nums: [n], maxNum: n, minNum: n });
  }

  // Assign ending numbers to bars covered by a volta bracket
  for (const v of voltas) {
    for (const bar of bars) {
      const ov = Math.min(bar.x1, v.x1) - Math.max(bar.x0, v.x0);
      if (ov > (bar.x1 - bar.x0) * 0.45) {
        bar.ending = v.maxNum;
        bar.endingNums = v.nums;
      }
    }
  }
  return { voltas, voltaWords };
}

/* ==================== 4. TITLE, COMPOSER, TEMPO, PEDAL ==================== */

function mergeWordLines(words) {
  if (!words.length) return [];
  const sorted = words.slice().sort((a, b) => a.y - b.y || a.x - b.x);
  const lines = [];
  for (const w of sorted) {
    const t = (w.t || '').trim();
    if (!t) continue;
    const end = w.end ?? (w.x + t.length * w.s * 0.5);
    const prev = lines.find(l => Math.abs(l.y - w.y) <= Math.max(1.5, Math.min(l.s, w.s) * 0.35) && Math.abs(l.s - w.s) <= Math.max(1.5, l.s * 0.2) && w.x >= l.end - w.s * 0.5 && w.x - l.end <= w.s * 1.6);
    if (prev) {
      prev.t += (w.x - prev.end > w.s * 0.15 ? ' ' : '') + t;
      prev.end = Math.max(prev.end, end);
      prev.words.push(w);
    } else {
      lines.push({ t, x: w.x, end, y: w.y, s: w.s, f: w.f || '', words: [w] });
    }
  }
  return lines;
}

function extractTitleAndBy(page, firstSys) {
  if (!page || !firstSys) return { title: '', by: '' };
  const sp = firstSys.sp;
  const topY = firstSys.allY0 - sp * 2.2;
  const above = (page.words || []).filter(w => w.y < topY && (w.t || '').trim());
  const lines = mergeWordLines(above).filter(l => !/^=\s*\d/.test(l.t) && !/^\d+$/.test(l.t));
  if (!lines.length) return { title: '', by: '' };

  const pageW = page.w || 600;
  const centerX = pageW / 2;

  // Title: biggest centred line above first staff
  const centered = lines.filter(l => {
    const mid = (l.x + l.end) / 2;
    return Math.abs(mid - centerX) <= pageW * 0.18;
  });
  let titleLine = null;
  if (centered.length) {
    centered.sort((a, b) => b.s - a.s || a.y - b.y);
    titleLine = centered[0];
  }

  // Composer (`by`): right-aligned words above the first staff (not the title)
  const rightAligned = lines.filter(l => {
    if (l === titleLine) return false;
    const isRight = l.x > pageW * 0.42 && (l.end >= firstSys.x1 - sp * 5 || l.end >= pageW * 0.72);
    return isRight && !/^\(?[𝅝𝅗𝅥♩♪♫♬𝅘𝅥𝅘𝅥𝅮𝅘𝅥𝅯]/.test(l.t);
  });
  let byLine = null;
  if (rightAligned.length) {
    rightAligned.sort((a, b) => b.s - a.s || b.y - a.y);
    byLine = rightAligned[0];
  }

  return {
    title: titleLine ? titleLine.t.trim() : '',
    by: byLine ? byLine.t.trim() : '',
  };
}

function extractPageTempos(page, systems) {
  if (!systems.length) return [];
  const found = [];
  const words = page.words || [];
  const marks = page.marks || [];
  const usedWords = new Set();

  const parseBpmStr = (str, unit) => {
    const m = /(?:=\s*(?:c\.|ca\.|circa|approx\.?)?|(?:c\.|ca\.|circa|approx\.?)\s*)\s*(\d+(?:\.\d+)?)(?:\s*[-–—]\s*(\d+(?:\.\d+)?))?/i.exec(str);
    if (!m) return null;
    const a = parseFloat(m[1]), b = m[2] ? parseFloat(m[2]) : a;
    const bpm = Math.round(((a + b) / 2) * unit);
    return bpm >= 10 && bpm <= 400 ? bpm : null;
  };

  const findSystemAndBar = (x, y) => {
    let bestSys = null, bestDist = Infinity;
    for (const sys of systems) {
      const sp = sys.sp;
      if (y <= sys.y0 + sp * 2.5 && y >= sys.allY0 - sp * 16) {
        const d = Math.abs(sys.allY0 - y);
        if (d < bestDist) { bestDist = d; bestSys = sys; }
      }
    }
    if (!bestSys || !bestSys.bars.length) return null;
    const sp = bestSys.sp;
    for (const bar of bestSys.bars) {
      if (x >= bar.x0 - sp * 1.5 && x <= bar.x1 + sp * 0.5) return bar;
    }
    return x < bestSys.bars[0].x0 ? bestSys.bars[0] : bestSys.bars[bestSys.bars.length - 1];
  };

  // 1. Music glyph note sign (noteQuarter, noteHalf, note8, ...) + optional dot + words '= 77'
  for (const m of marks) {
    const baseUnit = NOTE_GLYPH_DUR[m.n];
    if (!baseUnit) continue;
    const refS = m.s || 20;
    const spEst = refS / 4;
    let unit = baseUnit;
    // Check for noteDot or dot immediately to the right
    const dots = marks.filter(d =>
      (d.n === 'noteDot' || d.n === 'dot') &&
      d.x > m.x && d.x - (m.x + (m.w || spEst)) <= spEst * 2.5 &&
      Math.abs(d.y - m.y) <= spEst * 1.5
    );
    if (dots.length === 1) unit *= 1.5;
    else if (dots.length >= 2) unit *= 1.75;

    // Collect words to the right on the same baseline
    const rightWords = words.filter(w =>
      Math.abs(w.y - m.y) <= spEst * 2.2 &&
      w.x >= m.x - spEst * 0.5 && w.x - (m.x + (m.w || spEst)) <= spEst * 12
    ).sort((a, b) => a.x - b.x);
    if (!rightWords.length) continue;

    // Join contiguous words starting near the note glyph
    let str = '', prevEnd = m.x + (m.w || spEst);
    const taken = [];
    for (const w of rightWords) {
      if (w.x - prevEnd > spEst * 5.5 && taken.length) break;
      if (w.x - prevEnd > spEst * 6.0 && !taken.length) break;
      str += (str ? ' ' : '') + w.t.trim();
      prevEnd = w.end ?? (w.x + w.t.length * w.s * 0.5);
      taken.push(w);
    }
    const bpm = parseBpmStr(str, unit);
    if (bpm !== null) {
      const bar = findSystemAndBar(m.x, m.y);
      if (bar) {
        found.push({ bar, x: m.x, bpm });
        for (const w of taken) usedWords.add(w);
      }
    }
  }

  // 2. Unicode note sign inside words: '(♩ = 77)', '♩. = 60', '♪ = 120', etc.
  const glyphMap = { '𝅝': 4, '𝅗𝅥': 2, '♩': 1, '𝅘𝅥': 1, '♪': 0.5, '𝅘𝅥𝅮': 0.5, '♫': 0.5, '𝅘𝅥𝅯': 0.25 };
  const wordLines = mergeWordLines(words.filter(w => !usedWords.has(w)));
  for (const wl of wordLines) {
    const m = /([𝅝𝅗𝅥♩♪♫𝅘𝅥𝅘𝅥𝅮𝅘𝅥𝅯])\s*(\.{1,2})?\s*(?:=\s*(?:c\.|ca\.|circa|approx\.?)?|(?:c\.|ca\.|circa|approx\.?)\s*)\s*(\d+(?:\.\d+)?)(?:\s*[-–—]\s*(\d+(?:\.\d+)?))?/u.exec(wl.t);
    if (!m) continue;
    let unit = glyphMap[m[1]] || 1;
    if (m[2] === '.') unit *= 1.5;
    else if (m[2] === '..') unit *= 1.75;
    const a = parseFloat(m[3]), b = m[4] ? parseFloat(m[4]) : a;
    const bpm = Math.round(((a + b) / 2) * unit);
    if (bpm >= 10 && bpm <= 400) {
      const bar = findSystemAndBar(wl.x, wl.y);
      if (bar) found.push({ bar, x: wl.x, bpm });
    }
  }

  return found;
}

function extractSystemPedalEvents(page, sys, usedLineIdx) {
  const sp = sys.sp;
  const botStaff = sys.left || sys.right;
  const yMin = botStaff.y4 - sp * 1.0;
  const yMax = botStaff.y4 + sp * 14.0;
  const events = [];

  for (const m of page.marks || []) {
    if (m.n !== 'pedal' && m.n !== 'pedalUp') continue;
    if (m.x < sys.x0 - sp * 2 || m.x > sys.x1 + sp * 2) continue;
    if (m.y < yMin || m.y > yMax) continue;
    events.push({ type: m.n === 'pedal' ? 'down' : 'up', x: m.x + (m.w || 0) * 0.25, y: m.y, fromMark: true });
  }
  // Pedal words ('Ped.', 'Ped', '*')
  for (const w of page.words || []) {
    const t = (w.t || '').trim();
    if (w.x < sys.x0 - sp * 2 || w.x > sys.x1 + sp * 2 || w.y < botStaff.y4 + sp * 0.5 || w.y > yMax) continue;
    if (/^Ped\.?$/i.test(t)) events.push({ type: 'down', x: w.x, y: w.y, fromMark: true });
    else if (t === '*' || t === '∗') events.push({ type: 'up', x: w.x, y: w.y, fromMark: true });
  }

  // Pedal lines (horizontal lines below bottom staff with hooks / notches)
  const hLines = [], vLines = [], diagLines = [];
  const lines = page.lines || [];
  for (let i = 0; i < lines.length; i++) {
    if (usedLineIdx.has(i)) continue;
    const l = lines[i];
    const x0 = Math.min(l.x1, l.x2), x1 = Math.max(l.x1, l.x2);
    const y0 = Math.min(l.y1, l.y2), y1 = Math.max(l.y1, l.y2);
    if (y0 < botStaff.y4 + sp * 1.2 || y1 > yMax) continue;
    if (x1 < sys.x0 - sp || x0 > sys.x1 + sp) continue;
    const dx = x1 - x0, dy = y1 - y0;
    if (dy <= sp * 0.25 && dx >= sp * 2.5) hLines.push({ x0, x1, y: (y0 + y1) / 2 });
    else if (dx <= sp * 0.25 && dy >= sp * 0.6 && dy <= sp * 3.0) vLines.push({ x: (x0 + x1) / 2, y0, y1 });
    else if (dx >= sp * 0.3 && dx <= sp * 2.0 && dy >= sp * 0.5 && dy <= sp * 2.5) diagLines.push({ x0, x1, y0, y1, l });
  }
  for (const h of hLines) {
    const leftHook = vLines.find(v => Math.abs(v.x - h.x0) <= sp * 0.5 && Math.abs(v.y1 - h.y) <= sp * 0.5);
    const rightHook = vLines.find(v => Math.abs(v.x - h.x1) <= sp * 0.5 && Math.abs(v.y1 - h.y) <= sp * 0.5);
    const nearPedMark = events.find(e => e.type === 'down' && Math.abs(e.y - h.y) <= sp * 2.0 && Math.abs(e.x - h.x0) <= sp * 4.5);
    if (leftHook && !nearPedMark) events.push({ type: 'down', x: h.x0, y: h.y });
    if (rightHook) events.push({ type: 'up', x: h.x1, y: h.y });
  }
  // Detect '^' change notches (pair of diagonals meeting at a peak above a pedal line)
  for (let i = 0; i < diagLines.length; i++) {
    for (let j = i + 1; j < diagLines.length; j++) {
      const a = diagLines[i], b = diagLines[j];
      const left = a.x0 <= b.x0 ? a : b, right = a.x0 <= b.x0 ? b : a;
      if (Math.abs(left.x1 - right.x0) <= sp * 0.5 && Math.abs(left.y0 - right.y0) <= sp * 0.5) {
        const baseY = Math.max(left.y1, right.y1);
        const onPedLine = hLines.some(h => Math.abs(h.y - baseY) <= sp * 0.6 && (Math.abs(h.x1 - left.x0) <= sp * 0.6 || Math.abs(h.x0 - right.x1) <= sp * 0.6));
        if (onPedLine) events.push({ type: 'change', x: (left.x1 + right.x0) / 2, y: baseY });
      }
    }
  }

  events.sort((a, b) => a.x - b.x);
  return events;
}

/* ==================== 5. 8VA / 8VB SPANNERS ==================== */

function findSystemOctaveSpanners(page, sys, usedLineIdx) {
  const sp = sys.sp;
  const s0 = sys.right, s1 = sys.left;
  const spanners = [];
  const marks = page.marks || [];
  const words = page.words || [];
  const lines = page.lines || [];

  const octKind = name => {
    if (name === '8va') return 1;
    if (name === '8vb') return -1;
    if (name === '15ma') return 2;
    if (name === '15mb') return -2;
    return 0;
  };

  // Horizontal dashed/solid segments near this system
  const hSegs = [];
  for (let i = 0; i < lines.length; i++) {
    if (usedLineIdx.has(i)) continue;
    const l = lines[i];
    const x0 = Math.min(l.x1, l.x2), x1 = Math.max(l.x1, l.x2);
    const dy = Math.abs(l.y2 - l.y1), y = (l.y1 + l.y2) / 2;
    if (dy > sp * 0.3 || x1 - x0 < sp * 0.3) continue;
    if (x1 < sys.x0 - sp || x0 > sys.x1 + sp) continue;
    if (y < sys.y0 - sp * 14 || y > sys.y1 + sp * 14) continue;
    hSegs.push({ x0, x1, y, idx: i });
  }
  const vHooks = [];
  for (let i = 0; i < lines.length; i++) {
    if (usedLineIdx.has(i)) continue;
    const l = lines[i];
    const y0 = Math.min(l.y1, l.y2), y1 = Math.max(l.y1, l.y2);
    const dx = Math.abs(l.x2 - l.x1), x = (l.x1 + l.x2) / 2;
    if (dx > sp * 0.25 || y1 - y0 < sp * 0.5 || y1 - y0 > sp * 3.5) continue;
    if (y0 < sys.y0 - sp * 14 || y1 > sys.y1 + sp * 14) continue;
    vHooks.push({ x, y0, y1 });
  }

  const traceLineFrom = (xStart, yRef) => {
    const sameY = hSegs.filter(h => Math.abs(h.y - yRef) <= sp * 1.5 && h.x1 > xStart - sp * 0.5).sort((a, b) => a.x0 - b.x0);
    let endX = xStart, curY = yRef, count = 0;
    for (const seg of sameY) {
      if (seg.x0 > endX + sp * 3.2) break;
      if (count && Math.abs(seg.y - curY) > sp * 0.25) continue; // a ledger line or another line beside it
      if (seg.x1 > endX) { endX = seg.x1; curY = seg.y; count++; }
    }
    const hook = vHooks.find(v => Math.abs(v.x - endX) <= sp * 0.6 && (Math.abs(v.y0 - curY) <= sp * 0.6 || Math.abs(v.y1 - curY) <= sp * 0.6));
    return { endX, hasLine: count > 0, hook, lineY: curY };
  };

  const candidates = [];
  for (const m of marks) {
    const shift = octKind(m.n);
    if (!shift) continue;
    if (m.x < sys.x0 - sp * 2 || m.x > sys.x1 + sp * 2) continue;
    if (m.y < sys.y0 - sp * 14 || m.y > sys.y1 + sp * 14) continue;
    candidates.push({ x: m.x, endX0: m.x + (m.w || sp * 2), y: m.y, shift, explicit: true });
  }
  for (const w of words) {
    const t = (w.t || '').trim();
    if (w.x < sys.x0 - sp * 2 || w.x > sys.x1 + sp * 2) continue;
    if (w.y < sys.y0 - sp * 14 || w.y > sys.y1 + sp * 14) continue;
    let shift = 0, explicit = false;
    if (/^\(?8(?:va)?\)?$/i.test(t)) { shift = 1; explicit = /va/i.test(t); }
    else if (/^\(?8(?:vb|ba)\)?$/i.test(t)) { shift = -1; explicit = true; }
    else if (/^\(?15(?:ma)?\)?$/i.test(t)) { shift = 2; explicit = /ma/i.test(t); }
    else if (/^\(?15mb\)?$/i.test(t)) { shift = -2; explicit = true; }
    if (shift) {
      candidates.push({ x: w.x, endX0: w.end ?? (w.x + sp * 2.5), y: w.y, shift, explicit });
    }
  }

  // a lone "8" or "15" with a dashed line after it, in the number signs of the music font
  const digits = marks.filter(m => /^digit[158]$/.test(m.n));
  for (const m of digits) {
    const end = m.x + (m.w || sp), five = m.n === 'digit1' && digits.find(d => d.n === 'digit5' && Math.abs(d.y - m.y) < sp * 0.4 && d.x > m.x && d.x - end < sp * 0.6);
    if (m.n !== 'digit8' && !five) continue;
    if (m.x < sys.x0 - sp * 2 || m.x > sys.x1 + sp * 2 || m.y < sys.y0 - sp * 14 || m.y > sys.y1 + sp * 14) continue;
    if (hSegs.some(h => Math.abs(h.y - m.y) < sp * 2.2 && h.x1 <= m.x + sp * 0.2 && h.x1 > m.x - sp * 1.5)) continue; // the number of a group, in the middle of its bracket
    candidates.push({ x: m.x, endX0: five ? five.x + (five.w || sp) : end, y: m.y - sp * 0.7, shift: five ? 2 : 1, explicit: false });
  }

  for (const c of candidates) {
    if (!owns(sys, c)) continue; // the "8" of the row below or above
    const traced = traceLineFrom(c.endX0, c.y);
    if (!c.explicit && !traced.hasLine) continue;
    // Determine which staff and direction (+ or -)
    let staffIdx = 0;
    let shift = c.shift;
    if (!s1) {
      staffIdx = 0;
      if (c.y > s0.y4 && shift > 0) shift = -shift;
    } else {
      if (c.y < s0.y0) {
        staffIdx = 0;
        if (shift < 0) shift = -shift;
      } else if (c.y > s1.y4) {
        staffIdx = 1;
        if (shift > 0) shift = -shift;
      } else {
        // Between s0 and s1: use hook direction or sign/proximity
        if (traced.hook) {
          const hookPointsUp = traced.hook.y0 < traced.lineY - sp * 0.2;
          staffIdx = hookPointsUp ? 0 : 1;
          shift = hookPointsUp ? -Math.abs(shift) : Math.abs(shift);
        } else {
          const d0 = c.y - s0.y4, d1 = s1.y0 - c.y;
          staffIdx = d0 <= d1 ? 0 : 1;
          if (staffIdx === 0 && shift > 0) shift = -shift;
          if (staffIdx === 1 && shift < 0) shift = -shift;
        }
      }
    }
    const endX = traced.hasLine ? traced.endX : c.endX0 + sp * 2.5;
    if (spanners.some(o => o.staffIdx === staffIdx && Math.sign(o.shift) === Math.sign(shift) && Math.abs(o.x0 - c.x) < sp * 2.5)) continue; // "8" and its small "va", read as two signs
    spanners.push({
      staffIdx, x0: c.x, x1: endX, shift,
      openRight: traced.hasLine && !traced.hook && endX >= sys.x1 - sp * 2.5,
    });
  }
  return spanners;
}

/* ==================== 6. SYSTEM & BAR CONTENT EXTRACTION ==================== */

// Very high and very low notes can reach past the middle between two systems. Their ledger lines tell which one they belong to.
function lostAndFound(page, systems) {
  const flat = (page.lines || []).filter(l => Math.abs(l.y1 - l.y2) < 0.3), marks = page.marks || [];
  systems.forEach((a, i) => { const b = systems[i + 1]; if (!b) return; const from = a.y1, to = b.y0, sp = (a.sp + b.sp) / 2;
    const has = (m, y) => flat.some(l => Math.abs(l.y1 - y) < sp * 0.2 && Math.min(l.x1, l.x2) < m.x + sp * 0.5 && Math.max(l.x1, l.x2) > m.x + sp * 0.7 && Math.abs(l.x1 - l.x2) < sp * 4), full = (m, y0, sign, n) => { for (let k = 1; k <= n; k++) if (!has(m, y0 + sign * k * sp)) return false; return true; };
    for (const m of marks) { if (!HEAD_DUR[m.n] || m.y < from + sp * 1.7 || m.y > to - sp * 1.7) continue; const up = full(m, from, 1, Math.floor((m.y - from) / sp + 0.2)), down = full(m, to, -1, Math.floor((to - m.y) / sp + 0.2)); if (up === down) continue; m.sys = up ? a : b;
      for (const o of marks) if (!HEAD_DUR[o.n] && o.x > m.x - sp * 4 && o.x < m.x + sp * 4 && (ACC_VAL[o.n] !== undefined || o.n === 'dot' ? Math.abs(o.y - m.y) < sp * 0.7 : /^flag/.test(o.n) && Math.abs(o.x - m.x) < sp * 1.6 && Math.abs(o.y - m.y) < sp * 5)) o.sys = m.sys; } });
}
const owns = (sys, m) => m.sys ? m.sys === sys : m.y >= Math.max(sys.top, sys.y0 - sys.sp * 11) && m.y <= Math.min(sys.bottom, sys.y1 + sys.sp * 11);

// A flag, dot or sign belongs to the row of its note, also where it stands past the middle between two rows.
function followTheNote(page, systems) {
  const marks = page.marks || [], heads = marks.filter(m => HEAD_DUR[m.n]), up = (page.lines || []).filter(l => Math.abs(l.x1 - l.x2) < 0.4 && Math.abs(l.y1 - l.y2) > 3), none = {};
  const rowOf = m => systems.find(s => owns(s, m)) || none, sp = systems.length ? systems[0].sp : 5;
  for (const m of marks) {
    if (m.sys || HEAD_DUR[m.n]) continue; const flag = /^flag/.test(m.n), dot = m.n === 'dot'; if (!flag && !dot && ACC_VAL[m.n] === undefined) continue;
    let own = null, off = Infinity;
    if (flag) for (const l of up) { const y0 = Math.min(l.y1, l.y2), y1 = Math.max(l.y1, l.y2), isUp = /^flagUp/.test(m.n); if (Math.abs(l.x1 - m.x) > sp * 0.65 || Math.abs((isUp ? y0 : y1) - m.y) > sp * 1.3) continue;
      for (const h of heads) { const d = Math.abs(h.y - (isUp ? y1 : y0)); if (d < sp * 0.6 && d < off && Math.min(Math.abs(l.x1 - h.x), Math.abs(l.x1 - h.x - (h.w || sp * 1.2))) < sp * 0.4) { off = d; own = h; } } }
    else for (const h of heads) { const gap = dot ? m.x - h.x - (h.w || sp * 1.2) : h.x - m.x - (m.w || sp), dy = Math.abs(h.y - m.y); if (dy > sp * (dot ? 0.7 : 0.2) || gap < -sp * 0.2 || gap > sp * 2.2) continue; if (gap + dy < off) { off = gap + dy; own = h; } }
    if (own) { const row = rowOf(own); if (row !== rowOf(m)) m.sys = row; }
  }
}

// A group number can stand far above its row, past the middle to the row before it. It belongs to the row of the note, stem end or rest nearest to it.
function numberRows(page, systems) {
  const ends = [], up = (page.lines || []).filter(l => Math.abs(l.x1 - l.x2) < 0.4 && Math.abs(l.y1 - l.y2) > 3), marks = page.marks || [], rows = new Map(), other = { sp: systems[0]?.sp || 5 }; // `other`: the singer's row and the like
  for (const m of marks) { if (!HEAD_DUR[m.n] && !REST_DUR[m.n]) continue; const sys = systems.find(s => owns(s, m)) || other; const sp = sys.sp, w = m.w || sp; ends.push({ x: m.x + w / 2, y: m.y, sys });
    if (HEAD_DUR[m.n]) for (const l of up) if (Math.min(Math.abs(l.x1 - m.x), Math.abs(l.x1 - m.x - w)) < sp * 0.36 && Math.min(l.y1, l.y2) < m.y + sp * 0.5 && Math.max(l.y1, l.y2) > m.y - sp * 0.5) { const far = Math.abs(l.y1 - m.y) > Math.abs(l.y2 - m.y) ? l.y1 : l.y2; if (Math.abs(far - m.y) < sp * 16) ends.push({ x: l.x1, y: far, sys }); } }
  const give = (o, x, y) => { let best = null, off = Infinity; for (const e of ends) { if (Math.abs(e.x - x) > e.sys.sp * 5) continue; const d = Math.abs(e.y - y) + Math.abs(e.x - x) * 0.3; if (d < off) { off = d; best = e.sys; } } if (best && off < best.sp * 14) rows.set(o, best); };
  for (const w of page.words || []) if (/^\d{1,2}(:\d{1,2})?$/.test((w.t || '').trim())) give(w, (w.x + (w.end ?? w.x)) / 2, w.y); for (const m of marks) if (/^tuplet\d$/.test(m.n)) give(m, m.x + (m.w || 0) / 2, m.y);
  page.numberRows = rows;
}
function assignStaffIndex(y, sys, ledgerLines, xMid) {
  if (!sys.left) return 0;
  const s0 = sys.right, s1 = sys.left, sp = sys.sp;
  if (y <= s0.y4 + sp * 1.5) return 0;
  if (y >= s1.y0 - sp * 1.5) return 1;
  // In the gap between s0 and s1: check ledger lines aligned to s0 vs s1
  if (ledgerLines && ledgerLines.length && xMid !== undefined) {
    const steps = (from, sign) => { const n = Math.floor(sign * (y - from) / sp + 0.2); for (let k = 1; k <= n; k++) if (!ledgerLines.some(l => xMid > l.x0 - sp * 0.5 && xMid < l.x1 + sp * 0.5 && Math.abs(l.y - from - sign * k * sp) < sp * 0.22)) return false; return true; };
    const up = steps(s0.y4, 1), down = steps(s1.y0, -1); if (up !== down) return up ? 0 : 1; // the ledger lines run all the way to its own staff
  }
  return Math.abs(y - s0.y4) <= Math.abs(y - s1.y0) ? 0 : 1;
}

function clefBottomLineD(clefMark, staff) {
  const ref = CLEF_REF[clefMark.n];
  if (ref === undefined) return null;
  const sp = staff.sp;
  const rawPos = (staff.y4 - clefMark.y) / (sp / 2);
  let pos = Math.round(rawPos);
  // Standard clef positions are on staff lines (even pos 0..8)
  const baseName = clefMark.n.startsWith('gClef') ? 'gClef' : clefMark.n.startsWith('fClef') ? 'fClef' : 'cClef';
  const defPos = DEFAULT_CLEF_POS[baseName];
  if (Math.abs(rawPos - defPos) <= 1.1) pos = defPos;
  else if (pos % 2 !== 0) pos = Math.abs(rawPos - (pos - 1)) < Math.abs(rawPos - (pos + 1)) ? pos - 1 : pos + 1;
  return ref - pos;
}

function detectKeySigInSlice(marks, staff, bottomD, firstContentX, isSystemStart) {
  const sp = staff.sp;
  const cands = marks
    .filter(m => (m.n === 'sharp' || m.n === 'flat' || m.n === 'natural') && m.x < firstContentX - sp * 0.05)
    .sort((a, b) => a.x - b.x);
  if (!cands.length) return { key: null, usedMarks: [] };

  // Separate optional cancellation naturals from sharps/flats
  let i = 0;
  const naturals = [];
  while (i < cands.length && cands[i].n === 'natural') naturals.push(cands[i++]);
  const rest = cands.slice(i);

  // Pure natural cancellation (mid-piece return to C major)
  if (!rest.length) {
    if (naturals.length >= 1) {
      // Check steps match sharp or flat prefix
      const steps = naturals.map(m => {
        const pos = Math.round((staff.y4 - m.y) / (sp / 2));
        return STEPS[((bottomD + pos) % 7 + 7) % 7];
      });
      const isSharpCancel = steps.every((s, idx) => s === SHARP_ORDER[idx]);
      const isFlatCancel = steps.every((s, idx) => s === FLAT_ORDER[idx]);
      if ((isSharpCancel || isFlatCancel) && naturals.every(m => {
        const pos = Math.round((staff.y4 - m.y) / (sp / 2));
        return pos >= -1 && pos <= 9;
      })) {
        return { key: 0, usedMarks: naturals, sigMarks: naturals, allCancel: true };
      }
    }
    return { key: null, usedMarks: [] };
  }

  const kind = rest[0].n;
  if (kind !== 'sharp' && kind !== 'flat') return { key: null, usedMarks: [] };
  // Collect contiguous run of same kind with regular key-sig spacing
  const sig = [];
  const order = kind === 'sharp' ? SHARP_ORDER : FLAT_ORDER;
  for (const m of rest) {
    if (m.n !== kind || sig.length >= 7) break;
    const pos = Math.round((staff.y4 - m.y) / (sp / 2));
    if (pos < -1 || pos > 9) break;
    const step = STEPS[((bottomD + pos) % 7 + 7) % 7];
    if (step !== order[sig.length]) break;
    if (sig.length > 0 && m.x - sig[sig.length - 1].x > sp * 2.4) break;
    sig.push(m);
  }
  if (!sig.length) return { key: null, usedMarks: [] };
  return {
    key: kind === 'sharp' ? sig.length : -sig.length,
    usedMarks: [...naturals, ...sig],
    sigMarks: sig,
  };
}

function detectTimeSigInSlice(marks, staff, xMin, xMax) {
  const sp = staff.sp;
  const slice = marks.filter(m => m.x >= xMin && m.x <= xMax && m.y >= staff.y0 - sp * 1.2 && m.y <= staff.y4 + sp * 1.2);

  // Common / Cut time
  const sym = slice.find(m => m.n === 'timeCommon' || m.n === 'timeCut');
  if (sym) {
    return {
      size: 4,
      unit: sym.n === 'timeCommon' ? 4 : 2,
      xEnd: sym.x + (sym.w || sp * 1.8),
      usedMarks: [sym],
    };
  }

  // SMuFL time0..time9, or LilyPond full-size in-staff digit0..digit9
  const digits = slice.filter(m => {
    if (/^time[0-9]$/.test(m.n)) return true;
    if (/^digit[0-9]$/.test(m.n) && (m.s || 0) >= sp * 3.0 && m.y >= staff.y0 - sp * 0.4 && m.y <= staff.y4 + sp * 0.4) return true;
    return false;
  });
  if (digits.length < 2) return null;

  const top = digits.filter(d => d.y < staff.y2 - sp * 0.05).sort((a, b) => a.x - b.x);
  const bot = digits.filter(d => d.y > staff.y2 + sp * 0.05).sort((a, b) => a.x - b.x);
  if (!top.length || !bot.length) return null;

  // Cluster digits horizontally near the first time-sig column
  const anchorX = Math.min(top[0].x, bot[0].x);
  const topCluster = top.filter(d => d.x - anchorX <= sp * 4.5);
  const botCluster = bot.filter(d => d.x - anchorX <= sp * 4.5);
  if (!topCluster.length || !botCluster.length) return null;

  const num = parseInt(topCluster.map(d => d.n.slice(-1)).join(''), 10);
  const den = parseInt(botCluster.map(d => d.n.slice(-1)).join(''), 10);
  if (!(num >= 1 && num <= 32 && [1, 2, 4, 8, 16, 32].includes(den))) return null;

  const usedMarks = [...topCluster, ...botCluster];
  const xEnd = Math.max(...usedMarks.map(m => m.x + (m.w || sp * 1.6)));
  return { size: grid(num * 4 / den), unit: den, xEnd, usedMarks };
}

function extractBeamsInBar(page, sys, bar, barlinePolyIdxs, usedLineIdx) {
  const sp = sys.sp;
  const beams = [];
  const xMinBar = bar.x0 - sp * 0.6, xMaxBar = bar.x1 + sp * 0.6;
  const yMinSys = sys.y0 - sp * 14, yMaxSys = sys.y1 + sp * 14; // only beams that touch a stem of this system count

  const polys = page.polys || [];
  for (let i = 0; i < polys.length; i++) {
    if (barlinePolyIdxs.has(i)) continue;
    const pts = polys[i].p;
    if (!pts || pts.length < 4 || pts.length > 6) continue;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [px, py] of pts) {
      if (px < x0) x0 = px; if (px > x1) x1 = px;
      if (py < y0) y0 = py; if (py > y1) y1 = py;
    }
    const w = x1 - x0;
    if (w < sp * 0.55 || x1 < xMinBar || x0 > xMaxBar || y1 < yMinSys || y0 > yMaxSys) continue;
    // Left-edge points and right-edge points
    const leftPts = pts.filter(([px]) => Math.abs(px - x0) <= Math.max(0.4, w * 0.08));
    const rightPts = pts.filter(([px]) => Math.abs(px - x1) <= Math.max(0.4, w * 0.08));
    if (leftPts.length < 2 || rightPts.length < 2) continue;
    const yL0 = Math.min(...leftPts.map(p => p[1])), yL1 = Math.max(...leftPts.map(p => p[1]));
    const yR0 = Math.min(...rightPts.map(p => p[1])), yR1 = Math.max(...rightPts.map(p => p[1]));
    const thickL = yL1 - yL0, thickR = yR1 - yR0;
    if (thickL < sp * 0.22 || thickL > sp * 0.95 || thickR < sp * 0.22 || thickR > sp * 0.95) continue;
    const yLeft = (yL0 + yL1) / 2, yRight = (yR0 + yR1) / 2;
    const slope = Math.abs(yRight - yLeft) / w;
    if (slope > 1.25) continue;
    beams.push({ x0, x1, yLeft, yRight, thick: (thickL + thickR) / 2 });
  }

  // Also check thick slanted/horizontal lines in page.lines (some programs or tests draw beams as thick lines)
  const lines = page.lines || [];
  for (let i = 0; i < lines.length; i++) {
    if (usedLineIdx.has(i)) continue;
    const l = lines[i];
    if (!l.w || l.w < sp * 0.28 || l.w > sp * 0.9) continue;
    const leftFirst = l.x1 <= l.x2;
    const x0 = leftFirst ? l.x1 : l.x2, x1 = leftFirst ? l.x2 : l.x1;
    const yLeft = leftFirst ? l.y1 : l.y2, yRight = leftFirst ? l.y2 : l.y1;
    const w = x1 - x0;
    if (w < sp * 0.65 || x1 < xMinBar || x0 > xMaxBar) continue;
    if (Math.max(yLeft, yRight) < yMinSys || Math.min(yLeft, yRight) > yMaxSys) continue;
    if (Math.abs(yRight - yLeft) / w > 1.25) continue;
    // Skip multi-bar rest bars centered in a staff with no heads
    if (Math.abs(yRight - yLeft) < sp * 0.1 && (Math.abs(yLeft - sys.right.y2) < sp * 0.3 || (sys.left && Math.abs(yLeft - sys.left.y2) < sp * 0.3))) {
      // Only treat as beam if it's not a multi-bar rest; stems will verify attachment anyway
    }
    beams.push({ x0, x1, yLeft, yRight, thick: l.w });
  }

  return beams;
}

function beamYAt(beam, x) {
  const t = beam.x1 === beam.x0 ? 0 : (x - beam.x0) / (beam.x1 - beam.x0);
  return beam.yLeft + (beam.yRight - beam.yLeft) * t;
}

function detectMultiBarRest(page, sys, bar, usedLineIdx) {
  const sp = sys.sp;
  // Must have no non-grace heads in this bar
  const hasHead = (page.marks || []).some(m =>
    HEAD_DUR[m.n] && (m.s ?? sp * 4) >= sp * 3.0 &&
    m.x >= bar.x0 && m.x <= bar.x1 &&
    m.y >= sys.y0 - sp * 8 && m.y <= sys.y1 + sp * 8
  );
  if (hasHead) return 0;

  let hasThickBar = false;
  for (const m of page.marks || []) {
    if (m.n === 'restMany' && m.x >= bar.x0 && m.x <= bar.x1 && m.y >= sys.y0 - sp && m.y <= sys.y1 + sp) {
      hasThickBar = true;
      break;
    }
  }
  if (!hasThickBar) {
    for (let i = 0; i < (page.lines || []).length; i++) {
      if (usedLineIdx.has(i)) continue;
      const l = page.lines[i];
      const x0 = Math.min(l.x1, l.x2), x1 = Math.max(l.x1, l.x2);
      const dy = Math.abs(l.y2 - l.y1), y = (l.y1 + l.y2) / 2;
      if (dy <= sp * 0.2 && x1 - x0 >= sp * 2.0 && (l.w || 0) >= sp * 0.45 && x0 >= bar.x0 && x1 <= bar.x1) {
        if (Math.abs(y - sys.right.y2) <= sp * 0.6 || (sys.left && Math.abs(y - sys.left.y2) <= sp * 0.6)) {
          hasThickBar = true;
          break;
        }
      }
    }
  }
  if (!hasThickBar) {
    for (const poly of page.polys || []) {
      const pts = poly.p;
      if (!pts || pts.length < 4) continue;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [px, py] of pts) {
        if (px < x0) x0 = px; if (px > x1) x1 = px;
        if (py < y0) y0 = py; if (py > y1) y1 = py;
      }
      const w = x1 - x0, h = y1 - y0, ym = (y0 + y1) / 2;
      if (w >= sp * 2.0 && h >= sp * 0.45 && h <= sp * 1.6 && x0 >= bar.x0 && x1 <= bar.x1) {
        if (Math.abs(ym - sys.right.y2) <= sp * 0.6 || (sys.left && Math.abs(ym - sys.left.y2) <= sp * 0.6)) {
          hasThickBar = true;
          break;
        }
      }
    }
  }
  if (!hasThickBar) return 0;

  // Look for integer number centered above the staff in this bar
  const barMidX = (bar.x0 + bar.x1) / 2;
  for (const w of page.words || []) {
    const t = (w.t || '').trim();
    if (!/^\d{1,3}$/.test(t)) continue;
    const val = parseInt(t, 10);
    if (val < 2 || val > 200) continue;
    const wx = (w.x + (w.end ?? w.x + w.s)) / 2;
    if (wx >= bar.x0 + sp && wx <= bar.x1 - sp && Math.abs(wx - barMidX) <= (bar.x1 - bar.x0) * 0.35 &&
        w.y >= sys.right.y0 - sp * 6 && w.y <= sys.right.y0 - sp * 0.3) {
      return val;
    }
  }
  // Or digit marks above staff
  const digs = (page.marks || []).filter(m =>
    /^digit[0-9]$/.test(m.n) && m.x >= bar.x0 + sp && m.x <= bar.x1 - sp &&
    m.y >= sys.right.y0 - sp * 6 && m.y <= sys.right.y0 - sp * 0.3
  ).sort((a, b) => a.x - b.x);
  if (digs.length) {
    const val = parseInt(digs.map(d => d.n.slice(-1)).join(''), 10);
    if (val >= 2 && val <= 200) return val;
  }
  return 0;
}

/* ==================== 7. BAR ITEMS, TUPLETS, PITCH, ARTICULATIONS ==================== */

function findTupletsInBar(page, sys, bar, usedLineIdx, voltaWords) {
  const sp = sys.sp;
  const lines = page.lines || [];
  const tuplets = [];
  const usedWords = new Set();

  // Collect small horizontal/slanted bracket arms and short vertical hooks inside this bar
  const barLines = [];
  for (let i = 0; i < lines.length; i++) {
    if (usedLineIdx.has(i)) continue;
    const l = lines[i];
    const x0 = Math.min(l.x1, l.x2), x1 = Math.max(l.x1, l.x2);
    const y0 = Math.min(l.y1, l.y2), y1 = Math.max(l.y1, l.y2);
    if (x1 < bar.x0 - sp || x0 > bar.x1 + sp) continue;
    if (y1 < Math.max(sys.top - sp * 6, sys.y0 - sp * 18) || y0 > Math.min(sys.bottom + sp * 6, sys.y1 + sp * 18)) continue;
    barLines.push({ x0, x1, y0, y1, l, dx: x1 - x0, dy: y1 - y0, idx: i });
  }

  const mine = o => page.numberRows?.has(o) ? page.numberRows.get(o) === sys && o.y >= sys.y0 - sp * 18 && o.y <= sys.y1 + sp * 18 : o.y >= Math.max(sys.top, sys.y0 - sp * 10) && o.y <= Math.min(sys.bottom, sys.y1 + sp * 10);
  // Tuplet numbers: tuplet0..9 marks or italic/bracketed integer words
  const numCandidates = [];
  // Merge multi-digit tuplet marks (e.g. tuplet1 + tuplet3 = 13)
  const tMarks = (page.marks || []).filter(m =>
    /^tuplet[0-9]$/.test(m.n) && m.x >= bar.x0 - sp * 0.5 && m.x <= bar.x1 + sp * 0.5 && mine(m)
  ).sort((a, b) => a.y - b.y || a.x - b.x);
  for (const tm of tMarks) {
    const prev = numCandidates.find(c => c.fromMark && Math.abs(c.y - tm.y) <= sp * 0.6 && tm.x - c.x1 <= sp * 1.2 && tm.x >= c.x0);
    if (prev) {
      prev.text += tm.n.slice(-1);
      prev.x1 = Math.max(prev.x1, tm.x + (tm.w || sp));
      prev.xMid = (prev.x0 + prev.x1) / 2;
      prev.k = parseInt(prev.text, 10);
    } else {
      const x1 = tm.x + (tm.w || sp);
      numCandidates.push({
        text: tm.n.slice(-1), k: parseInt(tm.n.slice(-1), 10),
        x0: tm.x, x1, xMid: (tm.x + x1) / 2, y: tm.y, fromMark: true, italic: true,
      });
    }
  }

  for (const w of page.words || []) {
    if (voltaWords.has(w)) continue;
    const t = (w.t || '').trim();
    const ratioM = /^(\d{1,2})(?::(\d{1,2}))?$/.exec(t);
    if (!ratioM) continue;
    const k = parseInt(ratioM[1], 10);
    if (k < 2 || k > 24) continue;
    if (w.x < bar.x0 - sp * 0.5 || w.x > bar.x1 + sp * 0.5) continue;
    if (!mine(w)) continue;
    // Skip bar numbers at very start of system above top staff
    if (bar.isFirstInSystem && w.x <= sys.x0 + sp * 2.0 && w.y < sys.right.y0 - sp * 0.5) continue;
    const x1 = w.end ?? (w.x + w.s * 0.6 * t.length);
    const italic = /italic|oblique/i.test(w.f || '');
    numCandidates.push({
      text: t, k, normal: ratioM[2] ? parseInt(ratioM[2], 10) : null,
      x0: w.x, x1, xMid: (w.x + x1) / 2, y: w.y, fromMark: false, italic, word: w,
    });
  }

  // Match bracket arms to each number candidate
  for (const nc of numCandidates) {
    // Look for left arm ending near nc.x0 and right arm starting near nc.x1 at similar y (or continuous bracket line near nc.y)
    const leftArm = barLines.find(bl =>
      bl.dx >= sp * 0.5 && bl.dy <= bl.dx * 0.6 &&
      Math.abs(bl.x1 - nc.x0) <= sp * 1.4 &&
      Math.abs((bl.y0 + bl.y1) / 2 - nc.y) <= sp * 1.8 &&
      bl.x0 < nc.x0 - sp * 0.3
    );
    const rightArm = barLines.find(bl =>
      bl.dx >= sp * 0.5 && bl.dy <= bl.dx * 0.6 &&
      Math.abs(bl.x0 - nc.x1) <= sp * 1.4 &&
      Math.abs((bl.y0 + bl.y1) / 2 - nc.y) <= sp * 1.8 &&
      bl.x1 > nc.x1 + sp * 0.3
    );
    if (leftArm && rightArm) {
      // Check hooks to confirm direction (bracket above -> hooks point down; below -> hooks point up)
      const by = (leftArm.y0 + leftArm.y1 + rightArm.y0 + rightArm.y1) / 4;
      const staffIdx = assignStaffIndex(by, sys);
      tuplets.push({
        k: nc.k, normal: nc.normal, x0: leftArm.x0, x1: rightArm.x1, xMid: nc.xMid, y: by,
        hasBracket: true, staffIdx,
      });
      if (nc.word) usedWords.add(nc.word);
      continue;
    }

    // Continuous bracket line directly above/below number
    const contLine = barLines.find(bl =>
      bl.dx >= sp * 2.5 && bl.dy <= bl.dx * 0.5 &&
      nc.xMid > bl.x0 + sp * 0.5 && nc.xMid < bl.x1 - sp * 0.5 &&
      Math.abs((bl.y0 + bl.y1) / 2 - nc.y) <= sp * 2.0
    );
    if (contLine) {
      const hasHook = barLines.some(v => v.dx <= sp * 0.25 && v.dy >= sp * 0.4 && v.dy <= sp * 2.5 && (Math.abs(v.x0 - contLine.x0) <= sp * 0.4 || Math.abs(v.x0 - contLine.x1) <= sp * 0.4));
      if (hasHook) {
        const by = (contLine.y0 + contLine.y1) / 2;
        const staffIdx = assignStaffIndex(by, sys);
        tuplets.push({
          k: nc.k, normal: nc.normal, x0: contLine.x0, x1: contLine.x1, xMid: nc.xMid, y: by,
          hasBracket: true, staffIdx,
        });
        if (nc.word) usedWords.add(nc.word);
        continue;
      }
    }

    // Unbracketed tuplet: must be tuplet* mark or italic number
    if (nc.fromMark || nc.italic) {
      const staffIdx = assignStaffIndex(nc.y, sys);
      tuplets.push({
        k: nc.k, normal: nc.normal, x0: nc.x0, x1: nc.x1, xMid: nc.xMid, y: nc.y,
        hasBracket: false, staffIdx,
      });
      if (nc.word) usedWords.add(nc.word);
    }
  }

  return { tuplets, tupletWords: usedWords };
}

function tupletFactor(k, normal, isCompound) {
  if (normal) return normal / k;
  if (k === 2) return 3 / 2;
  if (k === 4 && isCompound) return 3 / 4;
  // Largest power of 2 strictly less than k (3->2, 5->4, 6->4, 7->4, 9->8, 13->8)
  const m = 2 ** Math.floor(Math.log2(k - 0.5));
  return m / k;
}

function buildBarContents(page, sys, bar, barlineLineIdxs, barlinePolyIdxs, usedLineIdx, voltaWords, clefState, keySig, octaveSpanners, pageIdx) {
  const sp = sys.sp;
  const s0 = sys.right, s1 = sys.left;
  const staffCount = s1 ? 2 : 1;
  const staffObjs = s1 ? [s0, s1] : [s0];

  // Collect ledger lines in this bar for inter-staff pitch disambiguation
  const ledgerLines = [];
  for (let i = 0; i < (page.lines || []).length; i++) {
    if (usedLineIdx.has(i)) continue;
    const l = page.lines[i];
    const x0 = Math.min(l.x1, l.x2), x1 = Math.max(l.x1, l.x2);
    const dy = Math.abs(l.y2 - l.y1);
    if (dy <= sp * 0.2 && x1 - x0 >= sp * 0.9 && x1 - x0 <= sp * 3.5 && x1 >= bar.x0 - sp && x0 <= bar.x1 + sp) {
      const y = (l.y1 + l.y2) / 2;
      if (y >= Math.max(sys.top, sys.y0 - sp * 10) && y <= Math.min(sys.bottom, sys.y1 + sp * 10)) ledgerLines.push({ x0, x1, y });
    }
  }

  // Collect marks strictly owned by this bar (half-open interval prevents duplicates across barlines)
  const xStart = bar.isFirstInSystem ? bar.x0 - sp * 1.0 : bar.x0;
  const xEnd = bar.isLastInSystem ? bar.x1 + sp * 0.25 : bar.x1;
  const barMarks = (page.marks || []).filter(m => {
    const mx = m.x + (m.w || 0) * 0.2;
    return mx >= xStart && mx < xEnd && owns(sys, m);
  });

  // Estimate normal glyph size on this system (4 * sp, or median full head size)
  const headSizes = barMarks.filter(m => HEAD_DUR[m.n] && m.s >= sp * 3.2).map(m => m.s);
  const normalS = headSizes.length >= 2 ? median(headSizes) : sp * 4;
  const graceCutoff = normalS * 0.84;

  // Separate grace heads & normal heads, assign each to staff
  const graceHeads = [];
  const rawHeads = [];
  const rawRests = [];
  const rawFlags = [];
  const rawDots = [];
  const rawAccs = [];
  const rawArtics = [];
  const rawFingers = [];
  const rawClefs = [];

  for (const m of barMarks) {
    const mw = m.w || sp * 1.25;
    const xMid = m.x + mw / 2;
    if (HEAD_DUR[m.n]) {
      if ((m.s || normalS) < graceCutoff) {
        graceHeads.push(m);
        continue;
      }
      const staffIdx = assignStaffIndex(m.y, sys, ledgerLines, xMid);
      rawHeads.push({ mark: m, n: m.n, x: m.x, y: m.y, w: mw, xMid, staffIdx, baseDur: HEAD_DUR[m.n] });
    } else if (REST_DUR[m.n]) {
      if ((m.s || normalS) < graceCutoff) continue;
      const staffIdx = assignStaffIndex(m.y, sys);
      const isInterStaff = !!(s1 && m.y > s0.y4 + sp * 2.0 && m.y < s1.y0 - sp * 2.0);
      rawRests.push({ kind: 'rest', mark: m, n: m.n, x: m.x, y: m.y, yMid: m.y, w: m.w || sp * 1.1, xMid, staffIdx, d: REST_DUR[m.n], dots: 0, isInterStaff });
    } else if (/^flag(Up|Down)(\d)$/.test(m.n)) {
      if ((m.s || normalS) < graceCutoff) continue;
      const fm = /^flag(Up|Down)(\d)$/.exec(m.n);
      rawFlags.push({ mark: m, dir: fm[1] === 'Up' ? 'up' : 'down', count: +fm[2], x: m.x, y: m.y });
    } else if (m.n === 'dot') {
      if ((m.s || normalS) < graceCutoff) continue;
      const staffIdx = assignStaffIndex(m.y, sys);
      rawDots.push({ x: m.x, y: m.y, w: m.w || sp * 0.4, staffIdx });
    } else if (ACC_VAL[m.n] !== undefined) {
      if ((m.s || normalS) < graceCutoff) continue;
      if (bar.keySigMarks && bar.keySigMarks.has(m)) continue;
      const staffIdx = assignStaffIndex(m.y, sys, ledgerLines, xMid);
      rawAccs.push({ mark: m, n: m.n, alter: ACC_VAL[m.n], x: m.x, y: m.y, w: m.w || sp * 0.9, staffIdx });
    } else if (CLEF_REF[m.n] !== undefined) {
      const staffIdx = assignStaffIndex(m.y, sys);
      rawClefs.push({ mark: m, n: m.n, x: m.x, y: m.y, staffIdx });
    } else if (STAC_NAMES.has(m.n) || ACC_NAMES.has(m.n)) {
      const staffIdx = assignStaffIndex(m.y, sys);
      rawArtics.push({ mark: m, n: m.n, x: m.x, y: m.y, w: m.w || sp * 0.5, xMid, staffIdx, stac: STAC_NAMES.has(m.n), acc: ACC_NAMES.has(m.n) });
    } else if (/^finger[1-5]$/.test(m.n)) {
      const staffIdx = assignStaffIndex(m.y, sys);
      rawFingers.push({ x: m.x, y: m.y, xMid, staffIdx, finger: +m.n.slice(-1) });
    }
  }

  bar.graceCount = graceHeads.length;

  // Update per-staff clef timeline inside this bar
  const barClefs = Array.from({ length: staffCount }, () => []);
  for (const c of rawClefs) {
    const bd = clefBottomLineD(c.mark, staffObjs[c.staffIdx]);
    if (bd !== null) barClefs[c.staffIdx].push({ x: c.x, bottomD: bd, n: c.n });
  }
  for (let si = 0; si < staffCount; si++) barClefs[si].sort((a, b) => a.x - b.x);

  const clefAt = (si, x) => {
    let cur = clefState[si];
    for (const c of barClefs[si]) {
      if (c.x < x + sp * 0.1) cur = c.bottomD;
      else break;
    }
    return cur;
  };
  // Advance clefState to end of this bar (only for non-dropped bars later, or compute endClefState)
  const endClefState = clefState.slice();
  for (let si = 0; si < staffCount; si++) {
    if (barClefs[si].length) endClefState[si] = barClefs[si][barClefs[si].length - 1].bottomD;
  }

  // Extract beams in this bar
  const beams = extractBeamsInBar(page, sys, bar, barlinePolyIdxs, usedLineIdx);

  // Extract stems in this bar (vertical lines not barlines and not hooks)
  const stems = [];
  for (let i = 0; i < (page.lines || []).length; i++) {
    if (usedLineIdx.has(i) || barlineLineIdxs.has(i)) continue;
    const l = page.lines[i];
    const y0 = Math.min(l.y1, l.y2), y1 = Math.max(l.y1, l.y2);
    const dx = Math.abs(l.x2 - l.x1), dy = y1 - y0;
    const x = (l.x1 + l.x2) / 2;
    if (dx > Math.max(0.4, sp * 0.12) || dy < sp * 1.4) continue;
    if (x < xStart || x >= xEnd) continue;
    if (y1 < sys.y0 - sp * 14 || y0 > sys.y1 + sp * 14) continue;
    // Exclude stems belonging strictly to grace heads
    const touchesNormal = rawHeads.some(h => {
      if (h.n === 'headWhole' || h.n === 'headDouble') return false;
      const nearL = Math.abs(x - h.x) <= sp * 0.38;
      const nearR = Math.abs(x - (h.x + h.w)) <= sp * 0.38;
      return (nearL || nearR) && h.y >= y0 - sp * 0.55 && h.y <= y1 + sp * 0.55;
    });
    if (!touchesNormal) continue;
    stems.push({ x, y0, y1, heads: [], dir: null, flags: [], beams: [], beamGroup: -1 });
  }

  // Attach flags and beams to stems first so we know each stem's true direction!
  for (const st of stems) {
    for (const fl of rawFlags) {
      if (Math.abs(fl.x - st.x) > sp * 0.65) continue;
      const far = sp * (1.3 + Math.max(0, fl.count - 3) * 0.6); // the stem runs on past its flag when there are many
      if (fl.dir === 'up' && Math.abs(fl.y - st.y0) <= far) st.flags.push(fl);
      else if (fl.dir === 'down' && Math.abs(fl.y - st.y1) <= far) st.flags.push(fl);
    }
    for (let bi = 0; bi < beams.length; bi++) {
      const bm = beams[bi];
      if (st.x < bm.x0 - sp * 0.22 || st.x > bm.x1 + sp * 0.22) continue;
      const by = beamYAt(bm, st.x);
      if (by >= st.y0 - sp * 0.55 && by <= st.y1 + sp * 0.55) {
        st.beams.push({ bi, by });
      }
    }
    if (st.flags.length) {
      st.dir = st.flags[0].dir; st.beams = []; // a note with a flag has no beam: what crosses it belongs to another voice
    } else if (st.beams.length) {
      const minBy = Math.min(...st.beams.map(b => b.by));
      const maxBy = Math.max(...st.beams.map(b => b.by));
      const distTop = Math.abs(minBy - st.y0);
      const distBot = Math.abs(maxBy - st.y1);
      st.dir = distTop <= distBot ? 'up' : 'down';
      // Keep only beams near the free end (within 4.5 sp of tip) to avoid crossing beams from another voice
      st.beams = st.beams.filter(b => st.dir === 'up' ? (b.by - st.y0 <= sp * 4.5) : (st.y1 - b.by <= sp * 4.5));
      const deep = b => st.dir === 'up' ? b.by - st.y0 : st.y1 - b.by, row = st.beams.slice().sort((a, b) => deep(a) - deep(b)); // its own beams lie close together, from the tip on
      if (deep(row[0]) < sp * 0.7) { let end = 1; while (end < row.length && deep(row[end]) - deep(row[end - 1]) < sp * 1.05) end++; st.beams = row.slice(0, end); }
      st.row = row; const side = st.side = b => beams[b.bi].x1 < st.x + sp * 0.3 ? 'left' : beams[b.bi].x0 > st.x - sp * 0.3 ? 'right' : '', main = side(row[0]); if (main) st.beams = st.beams.filter(b => side(b) === main); // where one group ends another can begin, on a second stem in the same place
    }
  }

  // Two stems in the same place, one group ending where the next begins: the shorter stem is the one of the next group.
  for (const a of stems) for (const b of stems) {
    if (a === b || !a.row || !b.row || a.dir !== b.dir || Math.abs(a.x - b.x) > sp * 0.15 || (a.dir === 'up' ? b.y0 - a.y0 : a.y1 - b.y1) < sp * 0.3) continue; const own = a.beams[0] && a.side(a.beams[0]); if (!own || !b.beams.length || b.side(b.beams[0]) !== own) continue;
    const other = b.row.filter(q => b.side(q) && b.side(q) !== own && !a.beams.some(o => o.bi === q.bi)); if (other.length) b.beams = other;
  }

  // Attach stemmed heads (headBlack, headHalf) to stems
  const stemmableHeads = rawHeads.filter(h => h.n === 'headBlack' || h.n === 'headHalf');
  const stemlessHeads = rawHeads.filter(h => h.n === 'headWhole' || h.n === 'headDouble');

  for (const h of stemmableHeads) {
    const cands = [];
    for (const st of stems) {
      if (h.y < st.y0 - sp * 0.55 || h.y > st.y1 + sp * 0.55) continue;
      const errLeft = Math.abs(st.x - (h.x + h.w)); // head is on LEFT of stem (normal for stem UP)
      const errRight = Math.abs(st.x - h.x);        // head is on RIGHT of stem (normal for stem DOWN)
      const minErr = Math.min(errLeft, errRight);
      if (minErr > sp * 0.36) continue;
      const side = errLeft <= errRight ? 'left' : 'right';
      // Score: prefer matching stem end and natural side (left for up, right for down)
      let score = minErr;
      if (st.dir === 'up') {
        if (st.beams.length && h.y < Math.max(...st.beams.map(b => b.by)) + sp * 0.3) continue;
        if (side === 'right') score += sp * 0.25; // only seconds sit on right of up-stem
        // Up-stem heads sit near y1 (or stacked upward from y1, not at tip y0)
        if (Math.abs(h.y - st.y0) < sp * 0.6 && st.y1 - st.y0 > sp * 2.2) score += sp * 1.5;
      } else if (st.dir === 'down') {
        if (st.beams.length && h.y > Math.min(...st.beams.map(b => b.by)) - sp * 0.3) continue;
        if (side === 'left') score += sp * 0.25; // only seconds sit on left of down-stem
        if (Math.abs(h.y - st.y1) < sp * 0.6 && st.y1 - st.y0 > sp * 2.2) score += sp * 1.5;
      }
      if (st.dir && Math.abs(h.y - (st.dir === 'up' ? st.y1 : st.y0)) < sp * 0.5) score -= sp * 0.3; // a stem begins at a head
      cands.push({ st, side, score });
    }
    if (cands.length) {
      cands.sort((a, b) => a.score - b.score);
      // Check for shared unison head (touched by an up-stem on its right AND a down-stem on its left at the exact endpoints)
      const best = cands.find(c => !c.st.heads.some(o => Math.abs(o.x - h.x) < 0.3 && Math.abs(o.y - h.y) < 0.3)) || cands[0]; // two voices on the same note: one head for each stem
      best.st.heads.push(h);
      h.stem = best.st;
      if (cands.length >= 2) {
        const alt = cands[1];
        if (best.side !== alt.side && best.st.dir && alt.st.dir && best.st.dir !== alt.st.dir) {
          const endMatchBest = best.st.dir === 'up' ? Math.abs(h.y - best.st.y1) <= sp * 0.55 : Math.abs(h.y - best.st.y0) <= sp * 0.55;
          const endMatchAlt = alt.st.dir === 'up' ? Math.abs(h.y - alt.st.y1) <= sp * 0.55 : Math.abs(h.y - alt.st.y0) <= sp * 0.55;
          if (endMatchBest && endMatchAlt) {
            // Unison shared notehead between two voices: clone head for the second stem
            const clone = { ...h, stem: alt.st };
            alt.st.heads.push(clone);
            rawHeads.push(clone);
          }
        }
      }
    }
  }

  // Finalize stem direction for stems without flags/beams
  for (const st of stems) {
    if (!st.heads.length) continue;
    // Prevent mixed headHalf + headBlack on the same stem (keep majority / main-side type)
    if (st.heads.some(h => h.n === 'headHalf') && st.heads.some(h => h.n === 'headBlack')) {
      const counts = { headBlack: 0, headHalf: 0 };
      for (const h of st.heads) counts[h.n]++;
      const keepType = counts.headBlack >= counts.headHalf ? 'headBlack' : 'headHalf';
      const dropped = st.heads.filter(h => h.n !== keepType);
      st.heads = st.heads.filter(h => h.n === keepType);
      for (const dh of dropped) dh.stem = null;
    }
    if (!st.dir) {
      const meanY = st.heads.reduce((s, h) => s + h.y, 0) / st.heads.length;
      const dTop = Math.abs(meanY - st.y0), dBot = Math.abs(meanY - st.y1);
      if (Math.abs(dTop - dBot) > sp * 0.35) {
        st.dir = dBot < dTop ? 'up' : 'down';
      } else {
        const leftCount = st.heads.filter(h => Math.abs(st.x - (h.x + h.w)) <= Math.abs(st.x - h.x)).length;
        st.dir = leftCount >= st.heads.length / 2 ? 'up' : 'down';
      }
    }
  }

  // The heads on one stem belong to one hand: the ones that are clearly on a staff decide.
  if (s1) for (const st of stems) if (new Set(st.heads.map(h => h.staffIdx)).size > 1) { const far = h => h.staffIdx ? s1.y0 - h.y : h.y - s0.y4, sure = st.heads.slice().sort((a, b) => far(a) - far(b))[0].staffIdx; if (!st.heads.some(h => h.staffIdx !== sure && far(h) < sp * 0.6)) for (const h of st.heads) h.staffIdx = sure; }

  // Build beam groups (connected components of stems sharing a beam)
  const activeStems = stems.filter(st => st.heads.length > 0);
  let nextBgId = 0;
  const beamToStems = new Map();
  for (let si = 0; si < activeStems.length; si++) {
    for (const b of activeStems[si].beams) {
      if (!beamToStems.has(b.bi)) beamToStems.set(b.bi, []);
      beamToStems.get(b.bi).push(si);
    }
  }
  const visitedStem = new Set();
  for (let si = 0; si < activeStems.length; si++) {
    if (visitedStem.has(si) || !activeStems[si].beams.length) continue;
    const bgId = nextBgId++;
    const queue = [si];
    visitedStem.add(si);
    while (queue.length) {
      const cur = queue.shift();
      activeStems[cur].beamGroup = bgId;
      for (const b of activeStems[cur].beams) {
        for (const nb of beamToStems.get(b.bi) || []) {
          if (!visitedStem.has(nb)) { visitedStem.add(nb); queue.push(nb); }
        }
      }
    }
  }

  // Build chord items from stems + orphan stemmable heads + stemless whole/double heads
  const chords = [];
  for (const st of activeStems) {
    // Check if cross-staff chord (heads on both staves on ONE stem)
    const staffSet = new Set(st.heads.map(h => h.staffIdx));
    const headBase = st.heads[0].baseDur;
    let d = headBase;
    if (headBase === 1) {
      const flagN = st.flags.length ? Math.max(...st.flags.map(f => f.count)) : 0;
      const beamN = st.beams.length;
      const n = Math.max(flagN, beamN);
      d = 1 / (2 ** n);
    }
    // Canonical x: the main-column head x (left of up-stem, right of down-stem)
    const mainHeads = st.heads.filter(h =>
      st.dir === 'up' ? Math.abs(st.x - (h.x + h.w)) <= sp * 0.42 : Math.abs(st.x - h.x) <= sp * 0.42
    );
    const refHeads = mainHeads.length ? mainHeads : st.heads;
    const canonX = median(refHeads.map(h => h.x));
    const xMin = Math.min(...st.heads.map(h => h.x));
    const xMax = Math.max(...st.heads.map(h => h.x + h.w));
    const yMin = Math.min(...st.heads.map(h => h.y));
    const yMax = Math.max(...st.heads.map(h => h.y));
    const staffIdx = staffSet.size === 1 ? st.heads[0].staffIdx : (st.heads.filter(h => h.staffIdx === 0).length >= st.heads.length / 2 ? 0 : 1);
    const chord = {
      kind: 'chord',
      heads: st.heads,
      staffIdx,
      crossStaffHeads: staffSet.size > 1,
      x: canonX,
      xMin,
      xMax,
      xMid: (xMin + xMax) / 2,
      yMin,
      yMax,
      yMid: (yMin + yMax) / 2,
      stem: st,
      stemDir: st.dir,
      beamGroup: st.beamGroup,
      beamCount: st.beams.length,
      flagCount: st.flags.length ? Math.max(...st.flags.map(f => f.count)) : 0,
      hasUpFlag: st.flags.some(f => f.dir === 'up'),
      d,
      baseD: d,
      dots: 0,
    };
    for (const h of st.heads) h.chord = chord;
    chords.push(chord);
  }

  // Orphan stemmable heads (no stem found)
  for (const h of stemmableHeads) {
    if (h.chord) continue;
    const chord = {
      kind: 'chord', heads: [h], staffIdx: h.staffIdx, crossStaffHeads: false,
      x: h.x, xMin: h.x, xMax: h.x + h.w, xMid: h.xMid, yMin: h.y, yMax: h.y, yMid: h.y,
      stem: null, stemDir: null, beamGroup: -1, beamCount: 0, flagCount: 0, hasUpFlag: false,
      d: h.baseDur, baseD: h.baseDur, dots: 0,
    };
    h.chord = chord;
    chords.push(chord);
  }

  // Stemless heads (headWhole, headDouble): group simultaneous ones on same staff into chords
  stemlessHeads.sort((a, b) => a.staffIdx - b.staffIdx || a.x - b.x || a.y - b.y);
  const wholeGroups = [];
  for (const h of stemlessHeads) {
    const g = wholeGroups.find(wg => wg.staffIdx === h.staffIdx && wg.n === h.n && Math.abs(wg.x - h.x) <= sp * 1.45);
    if (g) g.heads.push(h);
    else wholeGroups.push({ staffIdx: h.staffIdx, n: h.n, x: h.x, heads: [h] });
  }
  for (const wg of wholeGroups) {
    const xMin = Math.min(...wg.heads.map(h => h.x));
    const xMax = Math.max(...wg.heads.map(h => h.x + h.w));
    const yMin = Math.min(...wg.heads.map(h => h.y));
    const yMax = Math.max(...wg.heads.map(h => h.y));
    const d = wg.heads[0].baseDur;
    const chord = {
      kind: 'chord', heads: wg.heads, staffIdx: wg.staffIdx, crossStaffHeads: false,
      x: xMin, xMin, xMax, xMid: (xMin + xMax) / 2, yMin, yMax, yMid: (yMin + yMax) / 2,
      stem: null, stemDir: null, beamGroup: -1, beamCount: 0, flagCount: 0, hasUpFlag: false,
      d, baseD: d, dots: 0,
    };
    for (const h of wg.heads) h.chord = chord;
    chords.push(chord);
  }

  // A two-note tremolo: strokes that float between two notes of the same length. Both are written at full length, and together they fill it once.
  const inside = (c, y) => c.stem ? y > c.stem.y0 - sp && y < c.stem.y1 + sp : Math.abs(y - c.yMid) < sp * 5;
  const edge = (c, side) => c.stem ? c.stem.x : side === 'left' ? c.xMax : c.xMin; const shaken = new Set();
  for (const bm of beams) {
    if (bm.x1 - bm.x0 < sp * 0.8) continue;
    const near = side => chords.filter(c => inside(c, side === 'left' ? bm.yLeft : bm.yRight) && (side === 'left' ? c.x < bm.x0 : c.x > bm.x1 - sp * 1.4)).sort((a, b) => side === 'left' ? edge(b, side) - edge(a, side) : edge(a, side) - edge(b, side))[0];
    const a = near('left'), b = near('right'); if (!a || !b || a === b || a.d !== b.d || shaken.has(a) || shaken.has(b)) continue;
    const gapA = bm.x0 - edge(a, 'left'), gapB = edge(b, 'right') - bm.x1; if (gapA < sp * 0.25 || gapB < sp * 0.25 || gapA > sp * 6 || gapB > sp * 6 || Math.abs(gapA - gapB) > sp * 2.5) continue;
    if (chords.some(c => c !== a && c !== b && c.staffIdx === a.staffIdx && c.x > a.x + sp && c.x < b.x - sp && inside(c, (bm.yLeft + bm.yRight) / 2))) continue;
    shaken.add(a); shaken.add(b); for (const c of [a, b]) { c.d /= 2; c.baseD /= 2; }
  }

  // Augmentation dots: group into horizontal dot-chains (single/double dots)
  rawDots.sort((a, b) => a.y - b.y || a.x - b.x);
  const dotChains = [];
  for (const dt of rawDots) {
    const prev = dotChains.find(dc => Math.abs(dc.y - dt.y) <= sp * 0.28 && dt.x - dc.xEnd <= sp * 1.25 && dt.x - dc.lastX > sp * 0.43); // dots that lie over each other belong to two notes
    if (prev) {
      prev.count++; prev.lastX = dt.x;
      prev.xEnd = dt.x + dt.w;
    } else {
      dotChains.push({ x: dt.x, lastX: dt.x, xEnd: dt.x + dt.w, y: dt.y, count: 1, staffIdx: dt.staffIdx });
    }
  }

  // Match each dot-chain to the nearest head or rest to its left at matching height
  const dotSwaps = bar.dotSwaps = [];
  for (const dc of dotChains) {
    const others = []; let bestTarget = null, bestScore = Infinity; const taken = i => i.dotX !== undefined && Math.abs(i.dotX - dc.x) > sp * 0.15; // it has its own dot already
    for (const ch of chords) {
      if (taken(ch)) continue;
      // Allow dot after flagged stem-up note (flag pushes dot further right!)
      const maxGap = ch.hasUpFlag ? sp * 3.1 : sp * 2.1;
      const rightEdge = ch.xMax;
      if (dc.x < ch.xMin + sp * 0.4 || dc.x - rightEdge > maxGap) continue;
      // Check vertical closeness to any head in this chord
      let minDy = Infinity;
      for (const h of ch.heads) {
        const dy = Math.abs(dc.y - h.y);
        if (dy < minDy) minDy = dy;
      }
      if (minDy > sp * 0.95) continue;
      // Ensure no OTHER later chord sits strictly between rightEdge and dc.x on same staff at similar y
      const blocked = chords.some(o => o !== ch && o.staffIdx === ch.staffIdx && !isSameX(o, ch, sp) && o.xMin > rightEdge - sp * 0.2 && o.xMin < dc.x - sp * 0.1 && Math.abs(o.yMid - dc.y) <= sp * 1.5);
      if (blocked) continue;
      const dx = Math.max(0, dc.x - rightEdge);
      const score = dx + minDy * 1.8; others.push([score, ch]);
      if (score < bestScore) { bestScore = score; bestTarget = ch; }
    }
    for (const r of rawRests) {
      if (taken(r)) continue;
      const rightEdge = r.x + r.w;
      if (dc.x < r.x + sp * 0.2 || dc.x - rightEdge > sp * 2.0) continue;
      const dy = Math.abs(dc.y - r.y);
      if (dy > sp * 1.2) continue;
      const dx = Math.max(0, dc.x - rightEdge);
      const score = dx + dy * 1.6 + sp * 0.2; others.push([score, r]);
      if (score < bestScore) { bestScore = score; bestTarget = r; }
    }
    if (bestTarget) {
      bestTarget.dots = Math.max(bestTarget.dots, dc.count); bestTarget.dotX = dc.x; for (const [, o] of others.sort((a, b) => a[0] - b[0]).slice(0, 4)) if (o !== bestTarget) dotSwaps.push({ from: bestTarget, to: o, k: 2 - 0.5 ** dc.count });
    }
  }

  for (const ch of chords) {
    if (ch.dots > 0) ch.d = grid(ch.baseD * (2 - 0.5 ** ch.dots));
  }
  for (const r of rawRests) {
    if (r.dots > 0) r.d = grid(r.d * (2 - 0.5 ** r.dots));
  }

  // Tuplets in this bar
  const { tuplets, tupletWords } = findTupletsInBar(page, sys, bar, usedLineIdx, voltaWords);
  const isCompound = bar.timeUnit >= 8 && Math.abs(bar.size / 1.5 % 1) < 1e-4 && bar.size > 1.5;

  // Apply explicit tuplets
  const allItems = [...chords, ...rawRests];
  const scaledItems = new Set();

  // 1. Bracketed tuplets first (disambiguate overlapping same-staff brackets by rightmost item alignment!)
  const bracketed = tuplets.filter(t => t.hasBracket);
  const usedBracketItems = new Set();
  // Group overlapping brackets on the same staff
  for (const tp of bracketed) { // the number stands in the middle of its bracket
    const from = tp.x0, to = tp.x1; [tp.x0, tp.x1] = [Math.min(tp.x0, 2 * tp.xMid - tp.x1), Math.max(tp.x1, 2 * tp.xMid - tp.x0)];
    const factor = tupletFactor(tp.k, tp.normal, isCompound);
    const reach = si => allItems.filter(it => it.staffIdx === si && it.xMid >= tp.x0 - sp * 0.9 && it.xMid <= tp.x1 + sp * 0.9), fills = l => { const unit = Math.min(...l.map(i => i.d)); return l.length > 0 && Math.abs(l.reduce((n, i) => n + i.d, 0) / unit / tp.k % 1) < 0.01; };
    // Two voices under one bracket: take the row whose lengths add up. A group whose beam goes on outside the bracket may be the other voice.
    const rowOf = si => {
      const inside = reach(si), stObj = staffObjs[si], above = tp.y < stObj.y2, pow = l => { if (l.length < 2 || l.some(i => scaledItems.has(i)) || l.some(a => l.some(b => a !== b && Math.abs(a.x - b.x) < sp * 0.6))) return false; // one voice plays one thing at a time
        const m = Math.log2(l.reduce((n, i) => n + i.d, 0) / tp.k); return Math.abs(m - Math.round(m)) < 0.01 && Math.abs(Math.min(...l.map(i => i.x)) - tp.x0) < sp * 1.8 && Math.abs(Math.max(...l.map(i => i.kind === 'chord' ? i.xMax : i.x + i.w)) - tp.x1) < sp * 2.5; };
      const row = up => inside.filter(it => it.kind === 'chord' ? it.stemDir === (up ? 'up' : 'down') : up ? it.y < stObj.y2 + sp * 0.3 : it.y > stObj.y2 - sp * 0.3), ways = [];
      for (const list of [row(above), row(above).filter(i => i.kind === 'chord'), row(!above), row(!above).filter(i => i.kind === 'chord'), inside]) { const out = [...new Set(list.filter(c => c.beamGroup >= 0 && chords.some(o => o.beamGroup === c.beamGroup && !inside.includes(o))).map(c => c.beamGroup))].slice(0, 4); for (let m = 0; m < 1 << out.length; m++) ways.push(list.filter(c => !(c.beamGroup >= 0 && out.some((g, i) => m >> i & 1 && g === c.beamGroup)))); }
      return ways.find(pow) || ways.map(l => l.filter(i => i.x < to - sp * 0.3 && i.x > from - sp * 0.9)).find(pow); // a note that only begins where the bracket ends is not in it
    }, hit = !fills(reach(tp.staffIdx)) && rowOf(tp.staffIdx);
    if (hit) { for (const it of hit) { it.d = grid(it.d * factor); it.tuplet = tp.k; scaledItems.add(it); usedBracketItems.add(it); } continue; }
    if (s1 && !bracketed.some(o => o !== tp && Math.min(o.x1, tp.x1) > Math.max(o.x0, tp.x0)) && !fills(reach(tp.staffIdx)) && fills(reach(1 - tp.staffIdx))) tp.staffIdx = 1 - tp.staffIdx; // a bracket between the hands belongs to the one whose notes it counts
    const inSpan = allItems.filter(it =>
      it.staffIdx === tp.staffIdx &&
      it.xMid >= tp.x0 - sp * 0.9 && it.xMid <= tp.x1 + sp * 0.9
    );
    if (!inSpan.length) continue;

    // Check if another bracket overlaps horizontally on the same staff (two-voice brackets like sch6 bar 9!)
    const siblings = bracketed.filter(o => o !== tp && o.staffIdx === tp.staffIdx && Math.min(o.x1, tp.x1) - Math.max(o.x0, tp.x0) > sp * 1.5);
    if (siblings.length) {
      // Split inSpan by stem direction (upper = 'up' / high rest, lower = 'down' / low rest)
      const stObj = staffObjs[tp.staffIdx];
      const upItems = inSpan.filter(it => it.kind === 'chord' ? it.stemDir === 'up' : it.y < stObj.y2);
      const downItems = inSpan.filter(it => it.kind === 'chord' ? it.stemDir === 'down' : it.y >= stObj.y2);
      // Compare each voice's rightmost item edge to tp.x1 (and sibling's x1)
      const rightErr = list => list.length ? Math.abs(Math.max(...list.map(it => it.kind === 'chord' ? it.xMax : it.x + it.w)) - tp.x1) : Infinity;
      const upErr = rightErr(upItems), downErr = rightErr(downItems);
      let chosen;
      if (Math.abs(upErr - downErr) > sp * 0.3) {
        chosen = upErr < downErr ? upItems : downItems;
      } else {
        // Fallback: upper bracket -> up voice, lower bracket -> down voice
        const isUpper = siblings.every(o => tp.y <= o.y);
        chosen = isUpper ? upItems : downItems;
      }
      for (const it of chosen) {
        if (!usedBracketItems.has(it)) {
          it.d = grid(it.d * factor);
          it.tuplet = tp.k;
          scaledItems.add(it);
          usedBracketItems.add(it);
        }
      }
    } else {
      // Single bracket on this staff: if multiple stem dirs inside, pick the voice on the side of the bracket or matching x1
      const chordDirs = new Set(inSpan.filter(it => it.kind === 'chord' && it.stemDir).map(it => it.stemDir));
      let chosen = inSpan;
      if (chordDirs.size >= 2 && inSpan.some(a => inSpan.some(b => a !== b && Math.abs(a.x - b.x) < sp * 1.3))) { // two voices, not one that turns its stems
        const stObj = staffObjs[tp.staffIdx];
        const above = tp.y < stObj.y2;
        const sideItems = inSpan.filter(it => it.kind === 'chord' ? (it.stemDir === (above ? 'up' : 'down')) : (above ? it.y < stObj.y2 : it.y >= stObj.y2));
        if (sideItems.length) chosen = sideItems;
      }
      for (const it of chosen) {
        if (!scaledItems.has(it)) {
          it.d = grid(it.d * factor);
          it.tuplet = tp.k;
          scaledItems.add(it);
        }
      }
    }
  }

  // 2. Unbracketed tuplets (over/under beam groups, including partial-beam sub-groups like cpe bar 3!)
  const unbracketed = tuplets.filter(t => !t.hasBracket), choices = bar.choices = [];
  const bgMap = new Map();
  for (const ch of chords) {
    if (ch.beamGroup >= 0) {
      if (!bgMap.has(ch.beamGroup)) bgMap.set(ch.beamGroup, []);
      bgMap.get(ch.beamGroup).push(ch);
    }
  }
  for (const list of bgMap.values()) list.sort((a, b) => a.x - b.x);

  const counts = (all, k, part) => { const u = all / k, m = Math.log2(u); return Math.abs(m - Math.round(m)) < 0.01 && u >= Math.min(...part.map(c => c.d)) * 0.66 && u <= Math.max(...part.map(c => c.d)) * 1.01; }; // k times a plain length
  for (const tp of unbracketed) {
    const factor = tupletFactor(tp.k, tp.normal, isCompound);
    // The number stands in the middle of its notes: a whole beam group, or the part of one that has more beams than its neighbours.
    const cands = []; for (const list of bgMap.values()) {
      const add = (part, extra) => { const x = (part[0].xMin + part.at(-1).xMax) / 2, tip = median(part.map(c => c.stemDir === 'up' ? c.stem.y0 : c.stem.y1)), dy = Math.abs(tp.y - tip); if (Math.abs(tp.xMid - x) < sp * 3 + (part.at(-1).xMax - part[0].xMin) * 0.12 && dy < sp * 9) cands.push({ part, score: Math.abs(tp.xMid - x) * 2 + dy + extra * sp }); };
      const unit = Math.min(...list.map(c => c.d)), sum = list.reduce((n, c) => n + c.d, 0) / unit; if (list.length === tp.k || Math.abs(sum - tp.k) < 0.01) add(list, 0); else if (list.length % tp.k === 0) add(list, 5);
      if (list.length > tp.k) for (let i = 0; i + tp.k <= list.length; i++) { const part = list.slice(i, i + tp.k), n = part[0].beamCount; if (part.every(c => c.beamCount === n)) add(part, list[i - 1]?.beamCount === n || list[i + tp.k]?.beamCount === n ? 3 : 0); }
      if (tp.k > 2) for (let i = 0; i < list.length; i++) for (let j = i, all = list[i].d; j < list.length; j++, all += list[j]?.d || 0) if (j > i && j - i + 1 !== tp.k && !(i === 0 && j === list.length - 1) && counts(all, tp.k, list.slice(i, j + 1))) add(list.slice(i, j + 1), 2); // lengths that differ, such as two dotted notes
    }
    for (const si of [0, 1]) for (const way of ['up', 'down']) { // a group that begins with a rest, or runs over two beams
      const row = allItems.filter(i => i.staffIdx === si && (i.kind === 'rest' || i.stemDir === way)).sort((a, b) => a.x - b.x);
      for (let i = 0; i + tp.k <= row.length; i++) { const part = row.slice(i, i + tp.k); if (part.some(c => c.d !== part[0].d) || part.every(c => c.kind === 'chord' && c.beamGroup === part[0].beamGroup)) continue; const left = c => c.xMin ?? c.x, x = (left(part[0]) + (part.at(-1).xMax ?? part.at(-1).x + part.at(-1).w)) / 2, tip = median(part.map(c => c.stem ? (way === 'up' ? c.stem.y0 : c.stem.y1) : c.y)), dy = Math.abs(tp.y - tip); if (Math.abs(tp.xMid - x) < sp * 3 && dy < sp * 9) cands.push({ part, score: Math.abs(tp.xMid - x) * 2 + dy + sp * 4 }); }
    }
    cands.sort((a, b) => a.score - b.score); const target = cands.find(c => !c.part.some(i => scaledItems.has(i)))?.part;
    if (target) { choices.push({ items: target, alts: cands.map(c => c.part).filter(p => p !== target).slice(0, 4), factor, k: tp.k });
      for (const ch of target) { ch.d = grid(ch.d * factor); ch.tuplet = tp.k; scaledItems.add(ch); }
    } else {
      // Fallback: unbracketed tuplet over unbeamed notes (take k closest items centered around tp.xMid)
      const cands = allItems.filter(it => it.staffIdx === tp.staffIdx && !scaledItems.has(it) && Math.abs(it.xMid - tp.xMid) <= sp * 8)
        .sort((a, b) => Math.abs(a.xMid - tp.xMid) - Math.abs(b.xMid - tp.xMid))
        .slice(0, tp.k);
      if (cands.length === tp.k) {
        for (const it of cands) {
          it.d = grid(it.d * factor);
          it.tuplet = tp.k;
          scaledItems.add(it);
        }
      }
    }
  }

  // Attach accidentals to noteheads (multi-column chord accidentals supported!)
  const headAccMap = new Map();
  rawAccs.sort((a, b) => a.x - b.x); // two signs before two heads on one line: first to first, second to second
  for (const acc of rawAccs) {
    const stObj = staffObjs[acc.staffIdx];
    const accPos = Math.round((stObj.y4 - acc.y) / (sp / 2));
    // Find nearest head on same staff to the right at exact same staff position
    const samePosHeads = rawHeads.filter(h => {
      if (headAccMap.has(h)) return false;
      if (Math.abs(h.y - acc.y) > sp * 0.24) return false;
      return h.x >= acc.x - sp * 0.15 && h.x - (acc.x + acc.w) <= sp * 5.8;
    }).sort((a, b) => a.x - b.x);
    if (!samePosHeads.length) continue;

    const target = samePosHeads[0];
    // Ensure there isn't an unrelated beat column strictly between acc and target
    // (Allow heads within 1.7 sp of target.x since they belong to the same chord/voice column)
    const intervening = rawHeads.some(o =>
      o.staffIdx === target.staffIdx && o !== target &&
      o.x > acc.x + acc.w + sp * 0.15 && o.x < target.x - sp * 1.75
    );
    if (intervening) continue;
    headAccMap.set(target, acc.alter);
  }

  // Compute pitches per staff using clef at head.x, key signature, bar accidentals, and 8va/8vb
  for (let si = 0; si < staffCount; si++) {
    const stObj = staffObjs[si];
    const stHeads = rawHeads.filter(h => h.staffIdx === si).sort((a, b) => a.x - b.x);
    const barAcc = new Map(); // key: `${step}${octave}` -> alter

    // Process column by column so simultaneous heads share any explicit accidental on that pitch
    let idx = 0;
    while (idx < stHeads.length) {
      const colX = stHeads[idx].x;
      const col = [];
      while (idx < stHeads.length && stHeads[idx].x - colX <= sp * 0.65) col.push(stHeads[idx++]);

      // First compute diatonic pitch & register explicit accidentals in this column
      for (const h of col) {
        const bottomD = clefAt(si, h.x);
        const pos = Math.round((stObj.y4 - h.y) / (sp / 2));
        let d = bottomD + pos;
        // Apply active 8va / 8vb spanner
        for (const oct of octaveSpanners) {
          if (oct.staffIdx === si && h.xMid >= oct.x0 - sp * 0.5 && h.xMid <= oct.x1 + sp * 0.5) {
            d += oct.shift * 7;
          }
        }
        const octNum = Math.floor(d / 7);
        const step = STEPS[((d % 7) + 7) % 7];
        h.diatonicD = d;
        h.diatonicKey = `${step}${octNum}`;
        h.step = step;
        h.octave = octNum;
        if (headAccMap.has(h)) {
          h.explicitAlter = headAccMap.get(h);
          barAcc.set(h.diatonicKey, h.explicitAlter);
        }
      }
      // Then resolve final alteration & midi for every head in this column
      for (const h of col) {
        const alter = h.explicitAlter !== undefined ? h.explicitAlter
          : barAcc.has(h.diatonicKey) ? barAcc.get(h.diatonicKey)
          : keyAlter(keySig, h.step);
        const pitch = diatonicToPitch(h.diatonicD, alter);
        h.alter = alter;
        h.midi = pitch.midi;
        h.typed = pitch.typed;
        h.at = [r2(h.xMid), r2(h.y), pageIdx];
      }
    }
  }

  // Attach articulations (staccato, accent, marcato)
  for (const ar of rawArtics) {
    let bestChord = null, bestScore = Infinity;
    for (const ch of chords) {
      if (ch.staffIdx !== ar.staffIdx && !ch.crossStaffHeads) continue;
      const dx = Math.abs(ar.xMid - ch.xMid);
      if (dx > sp * 1.35) continue;
      const yTop = ch.stem ? Math.min(ch.yMin, ch.stem.y0) : ch.yMin;
      const yBot = ch.stem ? Math.max(ch.yMax, ch.stem.y1) : ch.yMax;
      const dy = ar.y < yTop ? yTop - ar.y : ar.y > yBot ? ar.y - yBot : 0;
      if (dy > sp * 4.5) continue;
      const score = dx * 2 + dy;
      if (score < bestScore) { bestScore = score; bestChord = ch; }
    }
    if (bestChord) {
      for (const h of bestChord.heads) {
        if (ar.stac) h.stac = true;
        if (ar.acc) h.acc = true;
      }
    }
  }

  // Collect Roman single-digit fingerings from words (excluding bar numbers, voltas, tuplets)
  for (const w of page.words || []) {
    if (voltaWords.has(w) || tupletWords.has(w)) continue;
    const t = (w.t || '').trim();
    if (!/^[1-5]$/.test(t)) continue;
    if (/italic|oblique/i.test(w.f || '')) continue;
    if (w.s > sp * 2.6) continue;
    if (w.x < bar.x0 - sp * 0.4 || w.x > bar.x1 + sp * 0.4) continue;
    if (w.y < Math.max(sys.top, sys.y0 - sp * 9) || w.y > Math.min(sys.bottom, sys.y1 + sp * 9)) continue;
    if (bar.isFirstInSystem && w.x <= sys.x0 + sp * 2.0 && w.y < sys.right.y0 - sp * 0.5) continue;
    const x1 = w.end ?? (w.x + w.s * 0.6);
    const xMid = (w.x + x1) / 2;
    const staffIdx = assignStaffIndex(w.y, sys);
    rawFingers.push({ x: w.x, y: w.y, xMid, staffIdx, finger: +t });
  }

  // Attach fingerings to nearest chord/head
  const chordFingers = new Map();
  for (const fg of rawFingers) {
    let bestChord = null, bestScore = Infinity;
    for (const ch of chords) {
      if (ch.staffIdx !== fg.staffIdx && !ch.crossStaffHeads) continue;
      const dx = Math.abs(fg.xMid - ch.xMid);
      if (dx > sp * 1.15) continue;
      const yTop = ch.stem ? Math.min(ch.yMin, ch.stem.y0) : ch.yMin;
      const yBot = ch.stem ? Math.max(ch.yMax, ch.stem.y1) : ch.yMax;
      const dy = fg.y < yTop ? yTop - fg.y : fg.y > yBot ? fg.y - yBot : 0;
      if (dy > sp * 6.5) continue;
      const score = dx * 2.5 + dy;
      if (score < bestScore) { bestScore = score; bestChord = ch; }
    }
    if (bestChord) {
      if (!chordFingers.has(bestChord)) chordFingers.set(bestChord, []);
      chordFingers.get(bestChord).push(fg);
    }
  }
  for (const [ch, fgs] of chordFingers) {
    fgs.sort((a, b) => a.y - b.y);
    const headsByY = ch.heads.slice().sort((a, b) => a.y - b.y);
    if (fgs.length === 1) {
      const above = fgs[0].y < ch.yMid;
      const target = above ? headsByY[0] : headsByY[headsByY.length - 1];
      target.finger = fgs[0].finger;
      target.marked = true;
    } else {
      for (let i = 0; i < Math.min(fgs.length, headsByY.length); i++) {
        headsByY[i].finger = fgs[i].finger;
        headsByY[i].marked = true;
      }
    }
  }

  return {
    chords,
    rests: rawRests,
    heads: rawHeads,
    endClefState,
    hasExplicitTuplet: tuplets.length > 0,
  };
}

/* ==================== 8. VOICE SEPARATION & BAR TIMING SOLVER ==================== */

function isSameX(a, b, sp) {
  const dx = Math.abs(a.x - b.x);
  if (dx <= sp * 0.65) return true;
  if (dx <= sp * 1.55) {
    // Same beam group is NEVER simultaneous
    if (a.kind === 'chord' && b.kind === 'chord' && a.beamGroup >= 0 && a.beamGroup === b.beamGroup) return false;
    // Different stem dirs on same staff with vertical collision (second/unison voice shift!)
    if (a.staffIdx === b.staffIdx && a.kind === 'chord' && b.kind === 'chord' && a.stemDir !== b.stemDir) {
      const yOverlap = Math.min(a.yMax, b.yMax) - Math.max(a.yMin, b.yMin) >= -sp * 1.15;
      if (yOverlap) return true;
    }
  }
  return false;
}

// When does each chord start? Notes and rests are read from left to right. Each one either stands with the one before it, or starts where some
// voice has just ended. Every way to do that is followed at once, and the one where the voices fill the bar with the least trouble wins.
const near = (a, b) => Math.abs(a - b) < 0.004;
function solveBarTiming(bar, ...rest) {
  for (const i of [...bar.chords, ...bar.rests]) i.written = i.d; let now = place(bar, ...rest), cost = bar.cost; // written: the length as drawn
  // A number like 6 stands between the hands: is it for this group or for the other one? Take what makes the bar add up.
  if (cost > 1.5) for (const c of bar.choices || []) for (const alt of c.alts) {
    const set = (list, f) => { for (const i of list) i.d = i.written *= f; }; if (alt.some(i => i.tuplet)) continue; for (const i of [...bar.chords, ...bar.rests]) i.d = i.written;
    set(c.items, 1 / c.factor); set(alt, c.factor); const next = place(bar, ...rest); if (bar.cost < cost - 0.5) { cost = bar.cost; now = next; for (const i of c.items) i.tuplet = 0; for (const i of alt) i.tuplet = c.k; c.items = alt; break; } set(c.items, c.factor); set(alt, 1 / c.factor); for (const i of [...bar.chords, ...bar.rests]) i.d = i.written; now = place(bar, ...rest);
  }
  // A dot between two notes or rests that stand together: is it for the one or the other?
  if (cost > 1.5) for (const { from, to, k } of bar.dotSwaps || []) {
    if (to.dots || !from.dots) continue; const all = [...bar.chords, ...bar.rests], was = [from.written, to.written]; for (const i of all) i.d = i.written; from.d = from.written = grid(from.written / k); to.d = to.written = grid(to.written * k);
    const next = place(bar, ...rest); if (bar.cost < cost - 0.5) { cost = bar.cost; now = next; to.dots = from.dots; from.dots = 0; } else { [from.written, to.written] = was; for (const i of all) i.d = i.written; now = place(bar, ...rest); }
  }
  return now;
}
function place(bar, barIndex, totalBars, sys, hadTuplet) {
  const sp = sys.sp, size = bar.size, silent = new Set(), all = [...bar.chords, ...bar.rests];
  for (const r of bar.rests) if (r.n === 'restWhole' && !r.dots && !r.tuplet && (all.every(o => o === r || o.staffIdx !== r.staffIdx) || Math.abs(r.written - size) > 0.01 || !all.some(o => o !== r && Math.abs(o.x - r.x) < sp * 1.5))) { r.t = 0; r.d = size; r.voiceId = -1; silent.add(r); } // a whole rest is a silent bar, however long the bar is
  const items = all.filter(i => !silent.has(i)).sort((a, b) => a.x - b.x), groups = new Map(); for (const c of bar.chords) if (c.beamGroup >= 0) groups.set(c.beamGroup, (groups.get(c.beamGroup) || 0) + 1);
  const short = barIndex === 0 || barIndex === totalBars - 1 || bar.endsAtRepeat || bar.startsAtRepeat || bar.endsAtDouble;
  let states = [{ odd: 0, t: 0, x: items[0]?.x ?? 0, from: items[0], v: [], cost: 0, last: null, col: [] }];
  for (const it of items) {
    const next = new Map(), dir = it.kind === 'chord' ? it.stemDir : null, beam = it.kind === 'chord' ? it.beamGroup : -1, n = groups.get(beam) || 0;
    const put = s => { const key = s.t.toFixed(3) + '|' + s.v.map(v => `${v.s}${v.dir || '-'}${v.end.toFixed(3)},${v.beam},${v.f}`).sort().join(';'), o = next.get(key); if (!o || o.cost > s.cost) next.set(key, s); };
    for (const s of states) {
      const times = [], dx = (it.x - s.x) / sp, own = beam < 0 ? null : s.v.find(v => v.beam === beam);
      const clash = s.col.some(o => o.staffIdx === it.staffIdx && (o.kind === it.kind && (it.kind === 'rest' ? Math.abs(o.x - it.x) > sp * 0.5 : o.stemDir && o.stemDir === dir)));
      if (!s.last) times.push([0, 0]); else {
        if (dx < 1.7 && !(clash && dx > 0.4)) times.push([s.t, dx < 0.45 ? 0 : s.col.some(o => o.staffIdx === it.staffIdx) ? 0.1 + dx * 0.25 : dx * 0.9]); // two voices on one staff push each other aside
        if (dx > 0.3) { const ends = [...new Set(s.v.map(v => Math.round(v.end * 960) / 960))].filter(e => e > s.t + 0.004).sort((a, b) => a - b); for (const [i, e] of ends.entries()) if (i < 5) times.push([e, (dx < 1.2 ? 0.8 : 0) + i * 0.02]); for (const e of [0.25, 0.5, 1].map(q => Math.floor(s.t / q + 1.001) * q)) if (e < size && !ends.some(o => near(o, e))) times.push([e, 1.3 + (s.v.some(v => v.end > e + 0.004) ? 0 : 1), s.v.some(v => v.end > e + 0.004) ? 0.3 : 1]); } // a rest that was hidden
      }
      for (const [t, c, o = 0] of times) {
        if (own && !near(own.end, t)) { if (t < own.end || own.end < s.t - 0.004) { if (!own.x || own.end > t) continue; } if (t > own.end + 0.004) continue; }
        const ways = own ? [[own, 0]] : [...s.v.filter(v => (v.s === it.staffIdx || it.isInterStaff) && v.end <= t + 0.004).map(v => [v, (v.s === it.staffIdx ? 0 : 0.4) + (near(v.end, t) ? 0 : 1.6) + (v.dir && dir && v.dir !== dir ? 0.35 : 0)]), [null, t < 0.004 ? 0.3 + 0.3 * s.v.filter(v => v.s === it.staffIdx).length : s.v.some(v => v.s === it.staffIdx && near(v.end, t)) ? 1.3 : 0.9]];
        const speeds = own ? [[own.f, 0]] : [[1, 0]]; if (!own && n && !it.tuplet && !it.dots) { if (n % 3 === 0) speeds.push([2 / 3, hadTuplet ? 0.7 : 2.2]); else if (n === 5) speeds.push([0.8, 2.4]); else if (n === 7) speeds.push([4 / 7, 2.6]); }
        for (const [v, w] of ways) for (const [f, k] of speeds) {
          const nv = { s: v && !own ? v.s : own ? own.s : it.staffIdx, dir: dir || v?.dir || null, end: Math.round((t + it.d * f) * 26880) / 26880, beam, f, id: v ? v.id : s.v.length };
          put({ odd: s.odd + o + (nv.end > size + 0.004 ? 1 : 0) + (k ? 0.4 : 0), t, x: it.x, v: v ? s.v.map(o => o === v ? nv : o) : [...s.v, nv], cost: s.cost + c + w + k + (nv.end > size + 0.004 ? 2.5 : 0), last: s, it, d: it.d * f, id: nv.id, col: near(t, s.t) && s.last ? [...s.col, it] : [it] });
        }
      }
    }
    if (!next.size) { const s = states[0], t = Math.min(...s.v.map(v => v.end).filter(e => e > s.t), s.t + 1); next.set('', { odd: 9, t, x: it.x, v: [...s.v, { s: it.staffIdx, dir, end: t + it.d, beam, f: 1, id: s.v.length }], cost: s.cost + 6, last: s, it, d: it.d, id: s.v.length, col: [it] }); }
    states = [...next.values()].sort((a, b) => a.cost - b.cost).slice(0, 80);
  }
  let best = null, second = null; for (const s of states) {
    const ends = s.v.map(v => v.end), top = Math.max(0, ...ends), same = ends.every(e => near(e, top)) && !silent.size; let whole = size, cost = s.cost;
    if (!s.v.length || near(top, size)) cost += ends.filter(e => e < size - 0.004).length; else if (same && top > 0.2) { whole = top; cost += short ? 0.1 : ends.length > 1 ? 1 : 2; } else { cost += 3 + ends.filter(e => !near(e, top)).length; whole = top > size ? top : size; }
    const o = { s, cost, whole, right: near(top, whole) }; if (!best || cost < best.cost) { second = best; best = o; } else if (!second || cost < second.cost) second = o;
  }
  const trace = o => { const out = new Map(); for (let s = o?.s; s?.last; s = s.last) out.set(s.it, s); return out; }, won = trace(best), other = trace(second), bad = [false, false], whole = best?.whole ?? size;
  for (const it of items) { const s = won.get(it); it.t = grid(s.t); it.d = grid(s.t + s.d) - it.t; it.voiceId = s.id; }
  const trouble = best && (best.s.odd >= 1 || best.cost > 7.5 || !best.right || !near(best.whole, size) && !short); for (const r of silent) r.d = whole;
  for (const it of items) if (trouble || second && second.cost - best.cost < 0.4 && !near(other.get(it).t, it.t)) bad[it.staffIdx] = true;
  bar.cost = best?.cost; bar.odd = best?.s.odd; for (const c of bar.chords) for (const h of c.heads) { h.t = c.t; h.d = c.d; h.voiceId = c.voiceId; h.unsure = bad[h.staffIdx]; } // set afresh: a bar can be tried in several ways
  return { actualSize: grid(whole), writtenSize: size, isOver: whole > size + 0.015, isDoubt: bad[0] || bad[1], isPickup: barIndex === 0 && whole < size - 0.004 };
}

/* ==================== 9. TIE RESOLUTION ==================== */

function extractHorizontalCurves(page, sys) {
  const sp = sys.sp;
  const out = [];
  for (const c of page.curves || []) {
    const pts = c.p;
    if (!pts || pts.length < 3) continue;
    let pL = pts[0], pR = pts[0], yMin = Infinity, yMax = -Infinity;
    for (const pt of pts) {
      if (pt[0] < pL[0]) pL = pt;
      if (pt[0] > pR[0]) pR = pt;
      if (pt[1] < yMin) yMin = pt[1];
      if (pt[1] > yMax) yMax = pt[1];
    }
    const dx = pR[0] - pL[0];
    const endDy = Math.abs(pR[1] - pL[1]);
    const h = yMax - yMin;
    if (dx < sp * 0.4) continue;
    if (endDy > sp * 1.45) continue;
    if (h > Math.max(sp * 3.8, dx * 0.45)) continue;
    if (yMax < Math.max(sys.top, sys.y0 - sp * 11) || yMin > Math.min(sys.bottom, sys.y1 + sp * 11)) continue;
    if (pR[0] < sys.x0 - sp || pL[0] > sys.x1 + sp) continue;
    const bend = pts.reduce((s, q) => s + q[1], 0) / pts.length - (pL[1] + pR[1]) / 2, off = bend > sp * 0.03 ? -sp * 0.6 : bend < -sp * 0.03 ? sp * 0.6 : 0; // a tie that hangs down starts just below its head, one that arches up just above it
    out.push({ xL: pL[0], yL: pL[1] + off, xR: pR[0], yR: pR[1] + off, dx, endDy });
  }
  return out;
}

function resolveTies(survivingBars, barStarts) {
  // Group surviving bars by (pageIdx, sysIdx) so we can match same-system curves and cross-system half-ties
  const sysKey = b => `${b.pageIdx}:${b.sysIdx}`;
  const sysGroups = [];
  const sysMap = new Map();
  for (let bi = 0; bi < survivingBars.length; bi++) {
    const b = survivingBars[bi];
    b.survIdx = bi;
    b.absStart = barStarts[bi];
    const key = sysKey(b);
    if (!sysMap.has(key)) {
      const grp = { key, page: b.page, sys: b.sys, bars: [], outgoing: [], incoming: [] };
      sysMap.set(key, grp);
      sysGroups.push(grp);
    }
    sysMap.get(key).bars.push(b);
  }

  const headAbsStart = h => h.barObj.absStart + h.t;
  const headAbsEnd = h => h.barObj.absStart + h.t + h.d;
  const samePitchCompat = (h1, h2) => {
    if (h1.staffIdx !== h2.staffIdx) return false;
    if (h1.diatonicD !== h2.diatonicD) return false;
    if (h2.explicitAlter !== undefined && h2.explicitAlter !== h1.alter) return false;
    if (h2.barObj === h1.barObj && h2.alter !== h1.alter) return false;
    return true;
  };

  // Track directed tie edges: h1 -> h2
  const tieNext = new Map();
  const tiePrev = new Map();

  // A slur runs from middle to middle, a tie from side to side: in a file whose ties do that, a curve from middle to middle is a slur, also between two equal notes.
  const mid = (x, h) => Math.abs((x - h.x) / h.w - 0.5) < 0.035; let apart = false;
  const tryLink = (h1, h2, c) => {
    if (c && mid(c.xL, h1) && mid(c.xR, h2) && (apart || h2.barObj !== h1.barObj && h2.explicitAlter === undefined && h2.alter !== h1.alter)) return false;
    if (tieNext.has(h1) || tiePrev.has(h2)) return false;
    tieNext.set(h1, h2);
    tiePrev.set(h2, h1);
    // Propagate accidental across barline when destination head had no explicit accidental
    if (h2.barObj !== h1.barObj && h2.explicitAlter === undefined && h2.alter !== h1.alter) {
      h2.alter = h1.alter;
      const p = diatonicToPitch(h2.diatonicD, h2.alter);
      h2.midi = p.midi;
      h2.typed = p.typed;
    }
    return true;
  };

  // 1. Same-system ties + detect outgoing/incoming half-ties
  for (const grp of sysGroups) {
    const sp = grp.sys.sp;
    const curves = extractHorizontalCurves(grp.page, grp.sys);
    const sysHeads = grp.bars.flatMap(b => b.heads);
    const firstBar = grp.bars[0], lastBar = grp.bars[grp.bars.length - 1];

    // Collect candidate normal ties (curve -> best pair h1, h2) and sort by vertical tightness
    const normalPairs = [];
    const leftoverCurves = [];

    for (const c of curves) {
      const leftCands = sysHeads.filter(h =>
        c.xL >= h.x - sp * 0.45 && c.xL <= Math.max(h.x + h.w, h.chord?.xMax || 0) + sp * 1.15 && // past a neighbour that stands on the other side of the stem
        Math.abs(c.yL - h.y) <= sp * 1.75
      );
      const rightCands = sysHeads.filter(h =>
        c.xR >= Math.min(h.x, h.chord?.xMin ?? Infinity) - sp * 1.6 && c.xR <= h.x + h.w + sp * 0.45 &&
        Math.abs(c.yR - h.y) <= sp * 1.75
      );

      let bestPair = null, bestErr = Infinity;
      for (const h1 of leftCands) {
        for (const h2 of rightCands) {
          if (h1 === h2 || h2.x <= h1.x + sp * 0.3) continue;
          if (!samePitchCompat(h1, h2)) continue;
          const tEnd1 = headAbsEnd(h1), tStart2 = headAbsStart(h2);
          const timeGap = Math.abs(tStart2 - tEnd1);
          // Must be consecutive in time (or no intervening head of same pitch/voice when bar is doubtful)
          if (timeGap > 0.04) {
            // Reject slurs over intervening notes!
            const hasBetween = sysHeads.some(o =>
              o !== h1 && o !== h2 && o.staffIdx === h1.staffIdx &&
              o.voiceId === h1.voiceId && o.x > h1.x + sp * 0.5 && o.x < h2.x - sp * 0.5
            );
            if (hasBetween) continue;
            if (!h1.unsure && !h2.unsure) continue;
          }
          const err = Math.abs(c.yL - h1.y) + Math.abs(c.yR - h2.y) + (c.endDy * 1.5);
          if (err < bestErr) { bestErr = err; bestPair = { h1, h2, err, c }; }
        }
      }

      if (bestPair) {
        normalPairs.push(bestPair);
      } else {
        leftoverCurves.push(c);
      }
    }

    // Greedy 1-to-1 matching by smallest vertical error
    normalPairs.sort((a, b) => a.err - b.err); if (normalPairs.some(p => !mid(p.c.xL, p.h1) && !mid(p.c.xR, p.h2))) apart = true;
    const matchedCurves = new Set();
    for (const pair of normalPairs) {
      if (tryLink(pair.h1, pair.h2, pair.c)) matchedCurves.add(pair.c);
    }

    // Detect outgoing half-ties (at end of system OR at right edge of a bar right before a dropped 1st ending!)
    for (const c of leftoverCurves) {
      // Outgoing at system end
      if (c.xR >= grp.sys.x1 - sp * 1.8) {
        const h1s = lastBar.heads.filter(h =>
          !tieNext.has(h) &&
          c.xL >= h.x - sp * 0.45 && c.xL <= Math.max(h.x + h.w, h.chord?.xMax || 0) + sp * 1.25 &&
          Math.abs(c.yL - h.y) <= sp * 1.75
        ).sort((a, b) => Math.abs(c.yL - a.y) - Math.abs(c.yL - b.y));
        if (h1s.length) {
          grp.outgoing.push({ c, h1s, bar: lastBar });
          continue;
        }
      }
      // Incoming at system start (curve starts left of first notehead)
      const h2s = firstBar.heads.filter(h =>
        !tiePrev.has(h) &&
        c.xL < h.x - sp * 0.3 &&
        c.xR >= Math.min(h.x, h.chord?.xMin ?? Infinity) - sp * 1.0 && c.xR <= h.x + h.w + sp * 0.5 &&
        Math.abs(c.yR - h.y) <= sp * 1.75
      ).sort((a, b) => Math.abs(c.yR - a.y) - Math.abs(c.yR - b.y));
      if (h2s.length) {
        grp.incoming.push({ c, h2s, bar: firstBar });
        continue;
      }
      // Incoming half-tie into a 2nd ending mid-system
      for (const b of grp.bars) {
        if (!b.afterDroppedEnding) continue;
        const eh2s = b.heads.filter(h =>
          !tiePrev.has(h) && h.t < 0.02 &&
          c.xL < h.x - sp * 0.2 && c.xL >= b.x0 - sp * 1.0 &&
          c.xR >= Math.min(h.x, h.chord?.xMin ?? Infinity) - sp * 1.0 && c.xR <= h.x + h.w + sp * 0.5 &&
          Math.abs(c.yR - h.y) <= sp * 1.75
        ).sort((a, b) => Math.abs(c.yR - a.y) - Math.abs(c.yR - b.y));
        if (eh2s.length) {
          const prevBar = survivingBars[b.survIdx - 1];
          if (prevBar) {
            const h2 = eh2s[0];
            const src = prevBar.heads.find(h1 => !tieNext.has(h1) && samePitchCompat(h1, h2) && Math.abs(headAbsEnd(h1) - headAbsStart(h2)) <= 0.04);
            if (src) tryLink(src, h2);
          }
        }
      }
    }
  }

  // 2. Match cross-system (and cross-page!) outgoing + incoming half-ties
  for (let gi = 0; gi < sysGroups.length - 1; gi++) {
    const g1 = sysGroups[gi], g2 = sysGroups[gi + 1];
    // Only connect consecutive surviving bars
    const b1 = g1.bars[g1.bars.length - 1], b2 = g2.bars[0];
    if (b2.survIdx !== b1.survIdx + 1) continue;

    // Pair outgoing curves with incoming curves 1-to-1
    const crossPairs = [];
    for (const out of g1.outgoing) {
      for (const inc of g2.incoming) {
        for (const h1 of out.h1s) {
          for (const h2 of inc.h2s) {
            if (!samePitchCompat(h1, h2)) continue;
            if (Math.abs(headAbsEnd(h1) - headAbsStart(h2)) > 0.04 && !h1.unsure && !h2.unsure) continue;
            const err = Math.abs(out.c.yL - h1.y) + Math.abs(inc.c.yR - h2.y);
            crossPairs.push({ h1, h2, err, xL: out.c.xL, xR: inc.c.xR });
          }
        }
      }
    }
    crossPairs.sort((a, b) => a.err - b.err);
    for (const p of crossPairs) if (!apart || !mid(p.xL, p.h1) || !mid(p.xR, p.h2)) tryLink(p.h1, p.h2);

  }

  // 3. Emit merged notes (follow tie chains from start heads)
  const notes = [];
  for (const b of survivingBars) {
    for (const h of b.heads) {
      if (tiePrev.has(h)) continue; // merged into earlier head
      let totalD = h.d;
      let unsure = !!h.unsure;
      let cur = h;
      while (tieNext.has(cur)) {
        cur = tieNext.get(cur);
        totalD += cur.d;
        if (cur.unsure) unsure = true;
      }
      const note = {
        hand: h.staffIdx === 0 ? 'right' : 'left',
        midi: h.midi,
        bar: b.barNum,
        t: grid(h.t),
        d: grid(totalD),
        typed: h.typed,
        at: h.at,
      };
      if (h.acc) note.acc = true;
      if (h.stac) note.stac = true;
      if (h.finger) { note.finger = h.finger; note.marked = true; }
      if (unsure) note.unsure = true;
      notes.push(note);
    }
  }

  notes.sort((a, b) => a.bar - b.bar || a.t - b.t || (a.hand === 'left') - (b.hand === 'left') || a.midi - b.midi);
  return notes;
}

/* ==================== 10. MAIN ENTRY POINT ==================== */

function read(pages, options = {}) {
  if (!Array.isArray(pages) || !pages.length) return null;

  const allSystems = [];
  const leftOutSet = [];
  let hasAnyValidStaff = false;

  // Phase 1: Staves, systems, bars, voltas per page
  for (let pi = 0; pi < pages.length; pi++) {
    const page = pages[pi];
    if (!page) continue;
    const { staves, usedLineIdx } = findStaves(page);
    if (!staves.length) continue;
    const refSp = median(staves.map(s => s.sp));
    const vertLines = collectVerticals(page, usedLineIdx, refSp);
    const systems = buildSystems(page, staves, vertLines);
    const blocks = systems.flatMap(s => { const lone = o => ({ y0: o.y0, y1: o.y4, sp: o.sp }), first = s.allStaves.indexOf(s.staves[0]), last = s.allStaves.indexOf(s.staves.at(-1)); return [...s.allStaves.slice(0, first).map(lone), s, ...s.allStaves.slice(last + 1).map(lone)]; });
    blocks.forEach((s, i) => { s.top = i ? (blocks[i - 1].y1 + s.y0) / 2 : -Infinity; s.bottom = blocks[i + 1] ? (s.y1 + blocks[i + 1].y0) / 2 : Infinity; }); // everything between two systems belongs to the nearer one
    lostAndFound(page, blocks); followTheNote(page, blocks); numberRows(page, systems);

    for (let si = 0; si < systems.length; si++) {
      const sys = systems[si];
      sys.pageIdx = pi;
      sys.sysIdx = si;
      sys.page = page;
      sys.usedLineIdx = usedLineIdx;

      for (const nm of sys.leftOutNames) {
        if (!leftOutSet.includes(nm)) leftOutSet.push(nm);
      }

      const { clusters, barlineLineIdxs, barlinePolyIdxs } = findSystemBarlines(page, sys, vertLines);
      sys.barlineLineIdxs = barlineLineIdxs;
      sys.barlinePolyIdxs = barlinePolyIdxs;

      const sp = sys.sp;
      const sysMarks = (page.marks || []).filter(m =>
        m.x >= sys.x0 - sp && m.x <= sys.x1 + sp && owns(sys, m)
      );

      // Build bar slices between consecutive barline clusters
      const rawBars = [];
      for (let ci = 0; ci < clusters.length - 1; ci++) {
        const leftCl = clusters[ci], rightCl = clusters[ci + 1];
        if (rightCl.x0 - leftCl.x1 < sp * 0.8) continue;
        const x0 = leftCl.xMid, x1 = rightCl.xMid;
        const hasContent = sysMarks.some(m =>
          (HEAD_DUR[m.n] || REST_DUR[m.n] || m.n === 'restMany') &&
          m.x >= x0 - sp * 0.2 && m.x <= x1 + sp * 0.2
        );
        // Check multi-bar rest thick bar too
        const multiCount = hasContent ? 0 : detectMultiBarRest(page, sys, { x0, x1 }, usedLineIdx);
        rawBars.push({
          pageIdx: pi, sysIdx: si, page, sys,
          x0, x1,
          leftCl, rightCl,
          hasContent: hasContent || multiCount > 0,
          multiRestCount: multiCount,
          startsAtRepeat: !!leftCl.repeatRight,
          endsAtRepeat: !!rightCl.repeatLeft,
          endsAtDouble: !!rightCl.isDouble,
          ending: null,
        });
      }

      // Drop empty leading strip (only clef/key/time before forward repeat/double bar)
      while (rawBars.length > 1 && !rawBars[0].hasContent) rawBars.shift();
      // Drop empty trailing strip (cautionary clef/key/time at end of system, Rule 2)
      while (rawBars.length > 1 && !rawBars[rawBars.length - 1].hasContent) rawBars.pop();
      // If the only bar on a system is completely empty (no heads/rests), skip it
      rawBars.forEach((b, i) => { if (!b.hasContent && rawBars[i + 1]) rawBars[i + 1].from = b.from ?? b.x0; }); // a new key or time between two bar lines counts for the bar after it
      const validBars = rawBars.filter(b => b.hasContent || rawBars.length === 1);
      validBars.forEach((b, idx) => {
        b.isFirstInSystem = idx === 0;
        b.isLastInSystem = idx === validBars.length - 1;
      });

      const { voltaWords } = findVoltas(page, sys, validBars, usedLineIdx);
      sys.voltaWords = voltaWords;
      sys.bars = validBars;
      sys.pedalEvents = extractSystemPedalEvents(page, sys, usedLineIdx);
      allSystems.push(sys);
    }
  }

  if (!allSystems.length) return null;

  // Title & composer from page 0 above first system
  const { title, by } = extractTitleAndBy(allSystems[0].page, allSystems[0]);

  // Tempos across all pages
  const rawTempos = [];
  for (let pi = 0; pi < pages.length; pi++) {
    const pSys = allSystems.filter(s => s.pageIdx === pi);
    if (pSys.length) rawTempos.push(...extractPageTempos(pages[pi], pSys));
  }

  // Phase 2: Clefs, key signatures, time signatures, octave spanners across systems in reading order
  const allBars = allSystems.flatMap(s => s.bars);
  if (!allBars.length) return null;

  let currentKey = 0;
  const seenKeys = new Set();
  let currentSize = 4, currentUnit = 4;
  let clefState = [30, 18]; // E4 (treble), G2 (bass) defaults
  let openOctave = [null, null]; // continuation across system breaks
  let hasStaffWithClef = false;

  for (const sys of allSystems) {
    const sp = sys.sp;
    const staffCount = sys.left ? 2 : 1;
    const staffObjs = sys.left ? [sys.right, sys.left] : [sys.right];
    const page = sys.page;

    // Octave spanners on this system (+ carry-over from previous system)
    const octSpanners = findSystemOctaveSpanners(page, sys, sys.usedLineIdx);
    for (let si = 0; si < staffCount; si++) {
      if (openOctave[si]) {
        // Carry over if a dashed line continues from left edge, or up to first hook
        const cont = octSpanners.find(o => o.staffIdx === si && o.x0 <= sys.x0 + sp * 10);
        if (!cont) {
          // Check if there's a continuing dashed line without label
          const lines = page.lines || [];
          const stObj = staffObjs[si];
          const yBandMin = openOctave[si].shift > 0 ? stObj.y0 - sp * 12 : stObj.y4 + sp * 0.5;
          const yBandMax = openOctave[si].shift > 0 ? stObj.y0 - sp * 0.5 : stObj.y4 + sp * 12;
          const segs = [];
          for (let i = 0; i < lines.length; i++) {
            if (sys.usedLineIdx.has(i)) continue;
            const l = lines[i];
            const lx0 = Math.min(l.x1, l.x2), lx1 = Math.max(l.x1, l.x2), ly = (l.y1 + l.y2) / 2;
            if (Math.abs(l.y2 - l.y1) <= sp * 0.25 && ly >= yBandMin && ly <= yBandMax && lx0 >= sys.x0 && lx1 <= sys.x1 + sp) {
              segs.push({ x0: lx0, x1: lx1 });
            }
          }
          if (segs.length >= 2) {
            segs.sort((a, b) => a.x0 - b.x0);
            if (segs[0].x0 <= sys.x0 + sp * 14) {
              let endX = segs[0].x1;
              for (const sg of segs) { if (sg.x0 <= endX + sp * 3.5) endX = Math.max(endX, sg.x1); else break; }
              octSpanners.push({ staffIdx: si, x0: sys.x0, x1: endX, shift: openOctave[si].shift, openRight: endX >= sys.x1 - sp * 2.5 });
            }
          }
        }
      }
      const trailing = octSpanners.find(o => o.staffIdx === si && o.openRight);
      openOctave[si] = trailing ? { shift: trailing.shift } : null;
    }

    const sysMarks = (page.marks || []).filter(m =>
      m.x >= sys.x0 - sp && m.x <= sys.x1 + sp && owns(sys, m)
    );

    // Check system-start clefs, key signature, and time signature in bar 0 (and mid-system key/time changes)
    for (let bi = 0; bi < sys.bars.length; bi++) {
      const bar = sys.bars[bi];
      const bxStart = bar.isFirstInSystem ? bar.x0 - sp * 1.0 : bar.from ?? bar.x0;
      const bxEnd = bar.isLastInSystem ? bar.x1 + sp * 0.25 : bar.x1;
      const bMarks = sysMarks.filter(m => {
        const mx = m.x + (m.w || 0) * 0.2;
        return mx >= bxStart && mx < bxEnd;
      });
      const isSysStart = bi === 0;

      // Update clefState from clefs at the start of the bar (before first content)
      const firstContent = bMarks
        .filter(m => (HEAD_DUR[m.n] || REST_DUR[m.n]) && (m.s || sp * 4) >= sp * 3.2)
        .sort((a, b) => a.x - b.x)[0];
      const firstContentX = firstContent ? firstContent.x : bar.x1;
      const startClefMaxX = isSysStart ? firstContentX : Math.min(firstContentX, bar.x0 + (bar.x1 - bar.x0) * 0.65);

      const staffClefsStart = [];
      for (let si = 0; si < staffCount; si++) {
        const stObj = staffObjs[si];
        const cStart = bMarks.filter(m =>
          CLEF_REF[m.n] !== undefined && m.x < startClefMaxX &&
          assignStaffIndex(m.y, sys) === si
        ).sort((a, b) => a.x - b.x);
        if (cStart.length) {
          hasStaffWithClef = true;
          const bd = clefBottomLineD(cStart[cStart.length - 1], stObj);
          if (bd !== null) clefState[si] = bd;
          staffClefsStart[si] = cStart[0]; staffClefsStart[si].low = clefBottomLineD(cStart[0], stObj); // the key stands after the first clef, even if another clef follows
        } else {
          staffClefsStart[si] = null;
        }
      }

      // Detect time signature (before first content)
      let timeSig = null;
      const timeUsed = new Set();
      for (let si = 0; si < staffCount; si++) {
        const ts = detectTimeSigInSlice(bMarks, staffObjs[si], (bar.from ?? bar.x0) - sp * 0.3, firstContentX);
        if (ts) {
          if (!timeSig) timeSig = ts;
          for (const um of ts.usedMarks) timeUsed.add(um);
        }
      }
      const preTimeX = timeSig ? Math.min(...[...timeUsed].map(m => m.x)) : firstContentX;

      // Detect key signature (after clef, before time signature & before first content)
      const keyRes = [];
      const keySigMarks = new Set();
      for (let si = 0; si < staffCount; si++) {
        const stObj = staffObjs[si];
        const clefEnd = staffClefsStart[si] ? staffClefsStart[si].x + (staffClefsStart[si].w || sp * 2.5) : bar.from ?? bar.x0;
        const stSlice = bMarks.filter(m =>
          m.x >= clefEnd - sp * 0.2 && m.x < preTimeX &&
          assignStaffIndex(m.y, sys) === si
        );
        const kr = detectKeySigInSlice(stSlice, stObj, staffClefsStart[si]?.low ?? clefState[si], preTimeX, isSysStart);
        keyRes.push(kr);
      }

      // Validate key signature vs first-note accidental!
      let detectedKey = null;
      if (staffCount === 2) {
        if (keyRes[0].key !== null && keyRes[0].key === keyRes[1].key) {
          // Both staves agree on the exact same key signature!
          // Extra guard for single-sign non-time-sig case: check it's not simultaneous identical first-note accidentals
          let isFirstNoteAcc = false;
          if (!timeSig && (Math.abs(keyRes[0].key) === 1 || (keyRes[0].allCancel && keyRes[0].sigMarks.length === 1))) {
            const m0 = keyRes[0].sigMarks[0], m1 = keyRes[1].sigMarks[0];
            const head0 = bMarks.find(h => HEAD_DUR[h.n] && assignStaffIndex(h.y, sys) === 0 && Math.abs(h.y - m0.y) <= sp * 0.3 && h.x > m0.x && h.x - (m0.x + (m0.w || sp)) <= sp * 0.75);
            const head1 = bMarks.find(h => HEAD_DUR[h.n] && assignStaffIndex(h.y, sys) === 1 && Math.abs(h.y - m1.y) <= sp * 0.3 && h.x > m1.x && h.x - (m1.x + (m1.w || sp)) <= sp * 0.75);
            if ((!isSysStart || keyRes[0].allCancel) && head0 && head1) isFirstNoteAcc = true;
          }
          if (!isFirstNoteAcc) {
            detectedKey = keyRes[0].key;
            for (const m of keyRes[0].usedMarks) keySigMarks.add(m);
            for (const m of keyRes[1].usedMarks) keySigMarks.add(m);
          }
        }
      } else if (keyRes[0].key !== null) {
        let isFirstNoteAcc = false;
        if (!timeSig && (Math.abs(keyRes[0].key) === 1 || (keyRes[0].allCancel && keyRes[0].sigMarks.length === 1))) {
          const m0 = keyRes[0].sigMarks[0];
          const head0 = bMarks.find(h => HEAD_DUR[h.n] && Math.abs(h.y - m0.y) <= sp * 0.3 && h.x > m0.x && h.x - (m0.x + (m0.w || sp)) <= sp * 0.85);
          const distClef = staffClefsStart[0] ? m0.x - (staffClefsStart[0].x + (staffClefsStart[0].w || sp * 2.5)) : Infinity;
          const distHead = head0 ? head0.x - (m0.x + (m0.w || sp)) : Infinity;
          if (head0 && (!isSysStart || keyRes[0].allCancel || distHead < distClef * 0.7)) isFirstNoteAcc = true;
        }
        if (!isFirstNoteAcc) {
          detectedKey = keyRes[0].key;
          for (const m of keyRes[0].usedMarks) keySigMarks.add(m);
        }
      }

      if (detectedKey !== null) {
        currentKey = detectedKey;
        seenKeys.add(currentKey);
      } else if (isSysStart && staffClefsStart.every(Boolean)) {
        currentKey = 0;
        seenKeys.add(0);
      } else if (isSysStart && allBars[0] === bar) {
        seenKeys.add(0);
      }

      if (timeSig) {
        currentSize = timeSig.size;
        currentUnit = timeSig.unit;
        bar.hasTimeSig = true;
      }
      // A new key can also stand at the end of the bar before, in front of a repeat sign.
      const before = sys.bars[bi - 1]; if (before && detectedKey === null) { const last = Math.max(...sysMarks.filter(m => (HEAD_DUR[m.n] || REST_DUR[m.n]) && m.x < bar.x0 && m.x > before.x0).map(m => m.x + (m.w || sp)));
        const tail = staffObjs.slice(0, staffCount).map((o, si) => detectKeySigInSlice(sysMarks.filter(m => m.x > last + sp * 0.3 && m.x < bar.x0 && assignStaffIndex(m.y, sys) === si), o, clefState[si], Infinity, false)); if (tail.every(k => k.key !== null && k.key === tail[0].key)) { currentKey = tail[0].key; seenKeys.add(currentKey); } }
      bar.keySig = currentKey;
      bar.keySigMarks = keySigMarks;
      bar.size = currentSize;
      bar.timeUnit = currentUnit;

      // Build bar contents (chords, rests, pitches, durations, articulations, fingerings)
      const built = buildBarContents(
        page, sys, bar, sys.barlineLineIdxs, sys.barlinePolyIdxs,
        sys.usedLineIdx, sys.voltaWords, clefState, currentKey, octSpanners, sys.pageIdx
      );
      bar.chords = built.chords;
      bar.rests = built.rests;
      bar.heads = built.heads;
      bar.hasExplicitTuplet = built.hasExplicitTuplet;
      for (const h of bar.heads) h.barObj = bar;
      if (built.heads.length) hasAnyValidStaff = true;
      clefState = built.endClefState;
    }
  }

  // Scan check: must have at least 1 staff with a clef and non-grace heads
  if (!hasStaffWithClef || !hasAnyValidStaff) return null;

  // Phase 3: Repeats & Endings (drop non-final endings, Rule 2)
  const hasRepeats = allBars.some(b => b.endsAtRepeat || b.startsAtRepeat || b.ending !== null);
  const dropFlags = allBars.map((b, i) => {
    if (b.ending === null) return false;
    let j = i;
    while (j < allBars.length && allBars[j].ending === b.ending) j++;
    if (j < allBars.length && allBars[j].ending !== null && allBars[j].ending > b.ending) return true;
    if (b.ending === 1 && allBars[j - 1].endsAtRepeat && j < allBars.length) return true;
    return false;
  });

  const survivingBars = [];
  let prevWasDropped = false;
  for (let i = 0; i < allBars.length; i++) {
    if (dropFlags[i]) {
      prevWasDropped = true;
      continue;
    }
    const b = allBars[i];
    b.afterDroppedEnding = prevWasDropped;
    prevWasDropped = false;
    survivingBars.push(b);
  }

  // Expand multi-bar rests (Rule 11)
  const expandedBars = [];
  for (const b of survivingBars) {
    expandedBars.push(b);
    if (b.multiRestCount > 1 && !b.heads.length) {
      for (let k = 1; k < b.multiRestCount; k++) {
        expandedBars.push({
          ...b,
          chords: [], rests: [], heads: [],
          graceCount: 0, hasTimeSig: false, multiRestCount: 0, syntheticRestBar: true,
        });
      }
    }
  }

  // Phase 4: Solve bar timing & voices
  const barsOut = [];
  const barStarts = [0];
  const over = {};
  const doubt = [];
  const pulse = [];
  let pickup = false;
  let graceTotal = 0;
  let hadTupletEarlier = false;

  for (let bi = 0; bi < expandedBars.length; bi++) {
    const b = expandedBars[bi];
    b.barNum = bi + 1;
    graceTotal += b.graceCount || 0;

    if (b.syntheticRestBar) {
      b.actualSize = b.size;
      barsOut.push(b.size);
      barStarts.push(grid(barStarts[barStarts.length - 1] + b.size));
      continue;
    }

    const res = solveBarTiming(b, bi, expandedBars.length, b.sys, hadTupletEarlier);
    if (b.hasExplicitTuplet || b.chords.some(c => c.tuplet)) hadTupletEarlier = true;

    b.actualSize = res.actualSize;
    barsOut.push(res.actualSize);
    barStarts.push(grid(barStarts[barStarts.length - 1] + res.actualSize));

    if (bi === 0 && res.isPickup) pickup = true;
    if (res.isOver) over[b.barNum] = res.writtenSize;
    if (res.isDoubt) doubt.push(b.barNum);

    if (bi === 0 || b.hasTimeSig) {
      const pBeat = beatOf(b.size, b.timeUnit);
      if (!pulse.length || pulse[pulse.length - 1][1] !== pBeat) {
        pulse.push([b.barNum, pBeat]);
      }
    }
  }

  // Phase 5: Resolve ties (intra-bar, cross-bar, cross-system, cross-page)
  const notes = resolveTies(expandedBars, barStarts);

  // Phase 6: Finalize Tempos (mapped to surviving bar numbers, deduplicated)
  // Phase 7: Finalize Pedal spans (Rule 10)
  const xToBeatInBar = (bar, x) => {
    const items = [...bar.chords, ...bar.rests].filter(it => it.t !== null).sort((a, b) => a.x - b.x);
    if (!items.length) return 0;
    let best = items[0], bestDx = Math.abs(x - items[0].x);
    for (const it of items) {
      const dx = Math.abs(x - it.x);
      if (dx < bestDx) { bestDx = dx; best = it; }
    }
    if (x > items[items.length - 1].x + bar.sys.sp * 2.5 && bar.x1 - x <= bar.sys.sp * 3.0) {
      return bar.actualSize;
    }
    return grid(best.t);
  };

  // A speed can change in the middle of a bar: [bar, speed, beat].
  const tempo = [];
  for (const tp of rawTempos.filter(t => t.bar.barNum).map(t => ({ ...t, at: t.bar.chords ? xToBeatInBar(t.bar, t.x) : 0 })).sort((a, b) => a.bar.barNum - b.bar.barNum || a.at - b.at)) {
    const last = tempo.at(-1); if (last && last[0] === tp.bar.barNum && near(last[2] || 0, tp.at)) last[1] = tp.bpm; else if (!last || last[1] !== tp.bpm) tempo.push(tp.at ? [tp.bar.barNum, tp.bpm, tp.at] : [tp.bar.barNum, tp.bpm]);
  }

  const pedal = [];
  let pedDown = null;
  for (const sys of allSystems) {
    if (!sys.pedalEvents || !sys.pedalEvents.length) continue;
    const sp = sys.sp;
    for (const ev of sys.pedalEvents) {
      const bar = sys.bars.find(b => b.barNum && ev.x >= b.x0 - sp * 1.0 && ev.x <= b.x1 + sp * 1.0);
      if (!bar) continue;
      const beat = xToBeatInBar(bar, ev.x);
      if ((ev.type === 'up' || ev.type === 'change' || ev.type === 'down') && pedDown) {
        if (bar.barNum > pedDown[0] || (bar.barNum === pedDown[0] && beat > pedDown[1] + 1e-4)) {
          pedal.push([pedDown[0], pedDown[1], bar.barNum, beat]);
        }
        pedDown = null;
      }
      if (ev.type === 'down' || ev.type === 'change') {
        pedDown = [bar.barNum, beat];
      }
    }
  }
  if (pedDown && expandedBars.length) {
    const lastBar = expandedBars[expandedBars.length - 1];
    if (lastBar.barNum > pedDown[0] || lastBar.actualSize > pedDown[1] + 1e-4) {
      pedal.push([pedDown[0], pedDown[1], lastBar.barNum, lastBar.actualSize]);
    }
  }

  // Phase 8: Warnings
  const warnings = [];
  if (leftOutSet.length) {
    warnings.push(`Only the piano part is used. Left out: ${leftOutSet.join(', ')}.`);
  }
  if (graceTotal > 0) {
    warnings.push(`${graceTotal} small grace ${graceTotal === 1 ? 'note was' : 'notes were'} left out to keep it simple.`);
  }
  const cut = expandedBars.filter(b => b.barNum && b.x1 > (b.page.w || Infinity) + b.sys.sp).map(b => b.barNum); // the file leaves out what lies past the edge of the paper
  if (cut.length) warnings.push(cut.length === 1 ? `Bar ${cut[0]} runs off the page in this PDF, so its last notes are missing. Add them in the editor.` : `Bars ${cut.join(', ')} run off the page in this PDF, so their last notes are missing. Add them in the editor.`);
  if (hasRepeats) {
    warnings.push('Repeats are played once.');
  }

  const out = {
    title,
    by,
    ...(seenKeys.size ? { key: [...seenKeys][0] } : {}),
    ...(pickup ? { pickup: true } : {}),
    notes,
    bars: barsOut,
    over,
    tempo,
    cut, // bars that run off the paper
    pulse,
    pedal,
    warnings,
    doubt,
  };
  return out;
}

globalThis.PdfScore = { read };
}
