// What is drawn on a page of a PDF, with what each thing is: music signs, words, straight lines, filled shapes and curves.
// Music programs put the real signs in the file (a black note head, a sharp, a treble clef), so nothing has to be guessed from a picture.
// Everything is in points, y going down. js/pdf-score.js turns it into notes.
{
// The standard list of music signs (SMuFL), used by MuseScore, Dorico, Finale and newer Sibelius files.
const hex = s => parseInt(s, 16), SIGNS = new Map(), add = (from, ...names) => names.forEach((n, i) => n && SIGNS.set(hex(from) + i, n));
add('E000', 'brace'); add('E030', 'barSingle', 'barDouble', 'barFinal'); add('E043', 'repeatDots', 'repeatDot'); add('E047', 'segno', 'coda');
add('E050', 'gClef', 'gClef15mb', 'gClef8vb', 'gClef8va', 'gClef15ma', 'gClef8vb', 'gClef8vb', 'gClef8vb'); add('E05C', 'cClef'); add('E062', 'fClef', 'fClef15mb', 'fClef8vb', 'fClef8va', 'fClef15ma'); add('E07A', 'gClef', 'cClef', 'fClef');
add('E080', ...Array.from({ length: 10 }, (_, i) => `time${i}`), 'timeCommon', 'timeCut', 'timePlus');
add('E0A0', 'headDouble', 'headDouble', 'headWhole', 'headHalf', 'headBlack');
add('E1D2', 'noteWhole', 'noteHalf', 'noteHalf', 'noteQuarter', 'noteQuarter', 'note8', 'note8', 'note16', 'note16'); add('E1E7', 'dot'); add('ECA2', 'noteWhole', 'noteHalf', 'noteHalf', 'noteQuarter', 'noteQuarter', 'note8', 'note8', 'note16', 'note16'); add('ECB7', 'noteDot');
for (let i = 0; i < 8; i++) add((0xE240 + i * 2).toString(16), `flagUp${i + 1}`, `flagDown${i + 1}`);
add('E260', 'flat', 'natural', 'sharp', 'sharp2', 'flat2', 'sharp3', 'flat3', 'naturalFlat', 'naturalSharp', 'sharpSharp'); add('E26A', 'parenLeft', 'parenRight');
add('E4A0', 'accent', 'accent', 'staccato', 'staccato', 'tenuto', 'tenuto', 'staccatissimo', 'staccatissimo', 'staccatissimo', 'staccatissimo', 'staccatissimo', 'staccatissimo', 'marcato', 'marcato', 'marcatoStaccato', 'marcatoStaccato', 'accentStaccato', 'accentStaccato', 'tenutoStaccato', 'tenutoStaccato', 'tenutoAccent', 'tenutoAccent'); add('E4C0', ...Array(8).fill('fermata'));
add('E4E2', 'restDouble', 'restWhole', 'restHalf', 'rest4', 'rest8', 'rest16', 'rest32', 'rest64', 'rest128', 'rest256', 'rest512', 'rest1024'); add('E4EE', 'restMany', 'restMany', 'restMany', 'restMany', 'restMany', 'restDouble', 'restWhole', 'restHalf');
add('E510', '8va', '8va', '8va', '8vb', '15ma', '15ma', '15ma', '15mb'); add('E51C', '8vb', '15mb'); add('E650', 'pedal', 'pedal'); add('E655', 'pedalUp'); add('E659', 'pedalUp');
add('E880', ...Array.from({ length: 10 }, (_, i) => `tuplet${i}`)); add('ED10', ...Array.from({ length: 6 }, (_, i) => `finger${i}`));
add('E520', 'dynP', 'dynM', 'dynF', 'dynR', 'dynS', 'dynZ', 'dynN'); for (let i = 0xE527; i <= 0xE54D; i++) SIGNS.set(i, 'dyn');
// Fonts from before that list, one letter for each sign (Finale's Maestro, Sibelius's Opus, Petrucci and others follow Sonata).
const OLD = /maestro(?!.*text)|^opus(?!.*(text|chord|figured|special|metronome|roman|function|percussion|big|note|japanese|pluspl))|sonata|petrucci|engraver(?!.*text)|helsinki(?!.*(text|special|metronome))|inkpen2(?!.*(text|script|special|metronome))|reprise(?!.*(text|special|metronome|title|stamp))|broadway ?copyist(?!.*text)|jazz(?!.*(text|chord|perc|cord))|ghent|toccata|fughetta|partita|november(?!2)|chaconne|tamburo|susato/i;
const LETTERS = { '&': 'gClef', V: 'gClef8vb', '?': 'fClef', t: 'fClef8vb', B: 'cClef', 'œ': 'headBlack', '\u02d9': 'headHalf', w: 'headWhole', W: 'headDouble', '#': 'sharp', b: 'flat', n: 'natural', '\u2039': 'sharp2', 'Ü': 'sharp2', 'º': 'flat2', '\u222b': 'flat2', '∑': 'restWhole', 'Ó': 'restHalf', 'Œ': 'rest4', '‰': 'rest8', '≈': 'rest16', 'Å': 'rest32', 'ﬂ': 'rest8', j: 'flagUp1', J: 'flagDown1', k: 'dot', '.': 'dot', r: 'flagUp2', R: 'flagDown2', K: 'flagUp2', c: 'timeCommon', C: 'timeCut', '>': 'accent', '^': 'marcato', v: 'marcato', '-': 'tenuto', U: 'fermata', u: 'fermata', '°': 'pedal', '*': 'pedalUp', p: 'dynP', P: 'dynM', f: 'dynF', F: 'dyn', '%': 'segno' };
const CODES = { 0xcf: 'headBlack', 0xfa: 'headHalf', 0xdc: 'sharp2', 0xba: 'flat2', 0xb7: 'restWhole', 0xee: 'restHalf', 0xce: 'rest4', 0xe4: 'rest8', 0xc5: 'rest16', 0xa8: 'rest32', 0xa1: 'pedal' };
// LilyPond names its signs.
const NAMED = [[/^noteheads\.s2/, 'headBlack'], [/^noteheads\.[sud]1/, 'headHalf'], [/^noteheads\.s0/, 'headWhole'], [/^noteheads\.sM1/, 'headDouble'], [/^clefs\.G(_change)?$/, 'gClef'], [/^clefs\.F(_change)?$/, 'fClef'], [/^clefs\.C(_change)?$/, 'cClef'], [/^accidentals\.sharp$/, 'sharp'], [/^accidentals\.flat$/, 'flat'], [/^accidentals\.natural$/, 'natural'], [/^accidentals\.doublesharp$/, 'sharp2'], [/^accidentals\.flatflat$/, 'flat2'], [/^accidentals\.leftparen$/, 'parenLeft'], [/^accidentals\.rightparen$/, 'parenRight'],
  [/^rests\.0o?$/, 'restWhole'], [/^rests\.1o?$/, 'restHalf'], [/^rests\.2$/, 'rest4'], [/^rests\.3$/, 'rest8'], [/^rests\.4$/, 'rest16'], [/^rests\.5$/, 'rest32'], [/^rests\.6$/, 'rest64'], [/^rests\.M1/, 'restDouble'], [/^dots\.dot$/, 'dot'], [/^flags\.u([3-7])$/, m => `flagUp${m[1] - 2}`], [/^flags\.d([3-7])$/, m => `flagDown${m[1] - 2}`], [/^timesig\.C44$/, 'timeCommon'], [/^timesig\.C22$/, 'timeCut'],
  [/^scripts\.staccato$/, 'staccato'], [/^scripts\.tenuto$/, 'tenuto'], [/^scripts\.sforzato$/, 'accent'], [/^scripts\.[ud]marcato$/, 'marcato'], [/^scripts\.[ud]staccatissimo$/, 'staccatissimo'], [/^scripts\.[ud]fermata$/, 'fermata'], [/^pedal\.Ped$/, 'pedal'], [/^pedal\.\*$/, 'pedalUp'], [/^brace/, 'brace'], [/^(zero|one|two|three|four|five|six|seven|eight|nine)$/, m => 'digit' + ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'].indexOf(m[1])], [/^[pmfrsz]$/, m => ({ p: 'dynP', m: 'dynM', f: 'dynF' })[m[0]] || 'dyn']];
const called = name => { for (const [re, to] of NAMED) { const m = re.exec(name); if (m) return typeof to === 'string' ? to : to(m); } return null; };
// names: signs by letter code for this font, when the file only gives names (see glyphNames).
function sign(g, font, names) {
  const c = g.unicode?.codePointAt(0) || 0; if (SIGNS.has(c)) return SIGNS.get(c); if (c >= 0xE000 && c <= 0xF8FF && !(c >= 0xF000 && c < 0xF100)) return 'sign';
  if (names) { const n = names[g.originalCharCode]; return n ? called(n) || 'sign' : null; }
  if (!OLD.test(font)) return null; const code = c >= 0xF000 && c < 0xF100 ? c - 0xF000 : g.originalCharCode;
  return CODES[code] || LETTERS[code > 32 && code < 127 ? String.fromCharCode(code) : g.unicode] || (code >= 48 && code < 58 ? `digit${code - 48}` : 'sign');
}
const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const to = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]], r2 = v => Math.round(v * 100) / 100;

// ops: what PDF.js getOperatorList() gives. view: the page's transform at size 1. fontOf(id) gives the font. OPS: the library's list of commands.
// A font whose signs are music, told by the drawings: what each of its letters shows. bad: its own names are wrong. outline(font, letter) gives the drawing.
const SAME = n => n?.replace(/^(time|finger|tuplet)(?=\d)/, 'digit').replace(/^rest(Whole|Half)$/, 'restBlock').replace(/^(staccato|repeatDots?|noteDot)$/, 'dot').replace(/^noteWhole$/, 'headWhole'), ANCHOR = /^(head|[gfc]Clef|flat|sharp|natural|rest(?!Block)|flag|brace)/;
function drawn(font, used, outline, own) {
  const seen = new Map(); let music = false, bad = 0, good = 0;
  for (const [c, g] of used) {
    const o = outline(font, g); if (!o?.length) continue; const m = SignShapes.match(SignShapes.rings(o), false, 0.05); if (!m) continue; if (m.n === 'headBlack' && m.k < 0.13) m.n = 'dot'; m.n = m.n.replace(/^textI?(?=\d)/, 'digit'); if (/^text/.test(m.n)) continue; seen.set(c, m);
    if (m.off < 0.03 && ANCHOR.test(m.n) || m.off < 0.012 && /^note(Quarter|8|16)$/.test(m.n)) { music = true; const n = own.get(c); if (n && n !== 'sign') SAME(n) === SAME(m.n) ? good++ : bad++; }
  }
  return music ? { seen, bad: bad > good } : null;
}
function collect(ops, { OPS, view, w, h, fontOf, names = {}, outline }) {
  const out = { w, h, marks: [], words: [], lines: [], polys: [], curves: [], pictures: 0 }, O = OPS, pt = (m, x, y) => to(m, x, y).map(r2);
  let m = view, stack = [], width = 1, font = null, size = 1, tm = [1, 0, 0, 1, 0, 0], x = 0, y = 0, gapC = 0, gapW = 0, across = 1, rise = 0, lead = 0, shown = 0, ink = [1, 1, 0, 0]; const push = () => stack.push([m, width, font, size, gapC, gapW, across, rise, lead, shown, ink]), pop = () => { if (stack.length) [m, width, font, size, gapC, gapW, across, rise, lead, shown, ink] = stack.pop(); };
  const swap = (a, i, v) => a.map((o, k) => k === i ? v : o), unseen = k => ink[k] < 0.05 || !!ink[k + 2], white = a => /^#f[a-f]f[a-f]f[a-f]$/i.test(a[0]) ? 1 : 0; // some programs lay clear or white boxes over every sign, for the mouse
  const move = (dx, dy) => { x += dx; y += dy; [tx, ty] = [x, y]; }; let tx = 0, ty = 0, word = null;
  const flush = () => { if (word?.t.trim()) out.words.push({ ...word, t: word.t.replace(/\s+/g, ' ').trim() }); word = null; };
  const kinds = new Map(), blobs = [], bare = f => (f.name || '').replace(/^[A-Z]{6}\+/, ''), kindOf = f => {
    if (!outline || !f) return null; if (kinds.has(f)) return kinds.get(f); const used = new Map(), own = new Map(); let on = null;
    ops.fnArray.forEach((c, i) => { const a = ops.argsArray[i]; if (c === O.setFont) on = fontOf(a[0]); else if (on === f && (c === O.showText || c === O.showSpacedText)) for (const g of a[0]) if (g?.fontChar && !used.has(g.fontChar)) { used.set(g.fontChar, g); own.set(g.fontChar, sign(g, bare(f), names[f.key] || names[f.name])); } });
    const k = drawn(f, used, outline, own); kinds.set(f, k); return k;
  };
  const spelt = new Map(), letter = (f, g) => { // files that don't say which character this is: numbers are known by their drawing
    const c = g.unicode || ''; if (!outline || !g.fontChar || /[^\s\x00-\x1f\x7f-\x9f\ufffd\ue000-\uf8ff]/.test(c)) return c; if (!spelt.has(f)) spelt.set(f, new Map()); const known = spelt.get(f); if (!known.has(g.fontChar)) { const o = outline(f, g), m = o?.length && SignShapes.match(SignShapes.rings(o), false, 0.05); known.set(g.fontChar, m ? /^(text|digit|tuplet)/.test(m.n) ? m.n.at(-1) : m.n === 'dot' ? '.' : c : /\w/.test(c) ? c : ' '); } // no drawing and no name: an empty space
    return known.get(g.fontChar);
  };
  const show = items => {
    const kind = kindOf(font), gone = shown === 3 || (shown % 4 === 1 ? unseen(1) : unseen(0));
    for (const g of items) {
      if (typeof g === 'number') { tx -= g / 1000 * size * across; continue; } if (!g) continue;
      const full = mul(m, tm), [px, py] = pt(full, tx, ty + rise), s = r2(Math.hypot(full[2], full[3]) * Math.abs(size)), wide = (g.width || 0) / 1000 * size, [ex, ey] = pt(full, tx + wide * across, ty + rise), f = font?.name || '', n = gone ? null : sign(g, f.replace(/^[A-Z]{6}\+/, ''), names[font?.key] || names[f]), look = !gone ? kind?.seen.get(g.fontChar) : null;
      if (look && (!n || n === 'sign' || kind.bad || look.off < 0.03 && SAME(n) !== SAME(look.n))) { // the drawing says what it is
        flush(); const [mx, my] = pt(full, tx + look.x * size * across, ty + rise + look.y * size), [nx, ny] = pt(full, tx + (look.x + look.adv) * size * across, ty + rise + look.y * size); out.marks.push({ n: look.n, x: mx, y: my, s: Math.abs(look.k - 0.25) < 0.06 ? s : r2(s * look.k * 4), w: r2(Math.hypot(nx - mx, ny - my)) });
      } else if (n && kind?.bad) { flush(); out.marks.push({ n: 'sign', x: px, y: py, s, w: r2(Math.hypot(ex - px, ey - py)) }); }
      else if (n) { flush(); out.marks.push({ n, x: px, y: py, s, w: r2(Math.hypot(ex - px, ey - py)) }); }
      else if (!gone) { const c = letter(font, g); if (word && (Math.abs(py - word.y) > 0.6 || px - word.end > s * 0.9 || px < word.x - 1 || Math.abs(s - word.s) > 0.6)) flush(); if (/\S/.test(c) || word) { word ||= { t: '', x: px, y: py, s, f }; if (word.t && px - word.end > s * 0.16) word.t += ' '; word.t += /\s/.test(c) ? ' ' : c; word.end = ex; } }
      tx += (wide + gapC + (g.isSpace ? gapW : 0)) * across;
    }
  };
  let drew = null; const same = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < Math.max(0.02, Math.abs(v) * 1e-4)), path = (how, data) => { // straight pieces become lines, filled straight shapes become polys, anything round becomes a curve
    const fills = [O.fill, O.eoFill, O.fillStroke, O.eoFillStroke, O.closeFillStroke, O.closeEOFillStroke].includes(how) && !unseen(0), strokes = [O.stroke, O.closeStroke, O.fillStroke, O.eoFillStroke, O.closeFillStroke, O.closeEOFillStroke].includes(how) && !unseen(1); if (!fills && !strokes || !data) return;
    const shape = data.length > 12, was = drew; drew = shape ? { w: data } : null; // LilyPond goes round each filled shape with a pen: that is one shape, not five
    if (shape && strokes && !fills && was?.filled && same(was.w, data)) return void (drew = null); if (shape && fills && !strokes) { drew.filled = true; if (was && !was.filled && same(was.w, data)) for (const k of ['lines', 'curves', 'polys']) out[k].length = was.had[k]; } if (drew) drew.had = { lines: out.lines.length, curves: out.curves.length, polys: out.polys.length };
    const parts = []; let p = null; const thick = r2(width * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])));
    for (let i = 0; i < data.length;) { const c = data[i++]; if (c === 0) { p = { pts: [pt(m, data[i], data[i + 1])], round: false }; parts.push(p); i += 2; } else if (c === 1) { p?.pts.push(pt(m, data[i], data[i + 1])); i += 2; } else if (c === 2) { if (p) { p.round = true; p.pts.push(pt(m, data[i], data[i + 1]), pt(m, data[i + 2], data[i + 3]), pt(m, data[i + 4], data[i + 5])); } i += 6; } else if (c === 3) { if (p) { p.round = true; p.pts.push(pt(m, data[i], data[i + 1]), pt(m, data[i + 2], data[i + 3])); } i += 4; } else if (c === 4) { if (p) p.shut = true; } else break; }
    const first = [out.curves.length, out.polys.length], blob = fills && outline && data.length > 24 ? { rs: SignShapes.rings(data, (a, b) => { const q = to(m, a, b); return [q[0], -q[1]]; }), odd: [O.eoFill, O.eoFillStroke, O.closeEOFillStroke].includes(how) } : null;
    for (const q of parts) {
      if (q.shut && (q.pts[0][0] !== q.pts.at(-1)[0] || q.pts[0][1] !== q.pts.at(-1)[1])) q.pts.push(q.pts[0]); if (q.pts.length < 2) continue;
      const xs = q.pts.map(a => a[0]), ys = q.pts.map(a => a[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); if (x1 - x0 > w * 0.95 && y1 - y0 > h * 0.95) continue; // the paper itself
      if (q.round) { out.curves.push({ p: q.pts, fill: fills }); continue; }
      if (fills) {
        const box = q.pts.every(([a, b]) => (Math.abs(a - x0) < 0.02 || Math.abs(a - x1) < 0.02) && (Math.abs(b - y0) < 0.02 || Math.abs(b - y1) < 0.02));
        if (box && x1 - x0 <= y1 - y0) out.lines.push({ x1: r2((x0 + x1) / 2), y1: y0, x2: r2((x0 + x1) / 2), y2: y1, w: r2(x1 - x0), fill: true }); else if (box && y1 - y0 < 1.2) out.lines.push({ x1: x0, y1: r2((y0 + y1) / 2), x2: x1, y2: r2((y0 + y1) / 2), w: r2(y1 - y0), fill: true }); else out.polys.push({ p: q.pts });
      } else for (let i = 1; i < q.pts.length; i++) { const [a, b] = [q.pts[i - 1], q.pts[i]]; if (a[0] !== b[0] || a[1] !== b[1]) out.lines.push({ x1: a[0], y1: a[1], x2: b[0], y2: b[1], w: thick }); }
    }
    if (blob) blobs.push({ ...blob, c: [first[0], out.curves.length], p: [first[1], out.polys.length] });
  };
  ops.fnArray.forEach((f, i) => {
    const a = ops.argsArray[i];
    if (f === O.save) push(); else if (f === O.restore) pop(); else if (f === O.transform) m = mul(m, a);
    else if (f === O.paintFormXObjectBegin) { push(); if (a[0]) m = mul(m, a[0]); } else if (f === O.paintFormXObjectEnd) pop();
    else if (f === O.setLineWidth) width = a[0]; else if (f === O.setGState) { for (const [k, v] of a[0]) if (k === 'LW') width = v; else if (k === 'ca') ink = swap(ink, 0, v); else if (k === 'CA') ink = swap(ink, 1, v); else if (k === 'Font') { font = fontOf(v[0]); size = v[1]; } }
    else if (f === O.setFillRGBColor) ink = swap(ink, 2, white(a)); else if (f === O.setStrokeRGBColor) ink = swap(ink, 3, white(a)); else if (f === O.setFillColorN) ink = swap(ink, 2, 0); else if (f === O.setStrokeColorN) ink = swap(ink, 3, 0);
    else if (f === O.beginText) { tm = [1, 0, 0, 1, 0, 0]; x = y = tx = ty = 0; } else if (f === O.setFont) { font = fontOf(a[0]); size = a[1]; } else if (f === O.setTextMatrix) { tm = [...(a.length === 1 ? a[0] : a)]; x = y = tx = ty = 0; }
    else if (f === O.moveText) move(a[0], a[1]); else if (f === O.setLeadingMoveText) { lead = -a[1]; move(a[0], a[1]); } else if (f === O.nextLine) move(0, -lead); else if (f === O.setLeading) lead = a[0];
    else if (f === O.setCharSpacing) gapC = a[0]; else if (f === O.setWordSpacing) gapW = a[0]; else if (f === O.setHScale) across = a[0] / 100; else if (f === O.setTextRise) rise = a[0]; else if (f === O.setTextRenderingMode) shown = a[0];
    else if (f === O.showText || f === O.showSpacedText) show(a[0]); else if (f === O.constructPath) path(a[0], a[1]?.[0]);
    else if (f === O.paintImageXObject || f === O.paintInlineImageXObject || f === O.paintImageMaskXObject) out.pictures++;
  }); flush(); if (outline) { painted(out, blobs); settle(out); } return out;
}
// The distance between two lines of a staff: the step that long level lines have most often.
function space(out) {
  const ys = [...new Set(out.lines.filter(l => Math.abs(l.y1 - l.y2) < 0.3 && Math.abs(l.x2 - l.x1) > out.w * 0.04).map(l => l.y1))].sort((a, b) => a - b), n = new Map(), near = v => ys.some(y => Math.abs(y - v) < 0.25);
  for (let i = 0; i < ys.length; i++) for (let j = i + 1; j < ys.length && ys[j] - ys[i] < 14; j++) { const d = ys[j] - ys[i]; if (d < 2.4 || ![2, 3, 4].every(k => near(ys[i] + d * k))) continue; const k = Math.round(d * 10); n.set(k, (n.get(k) || 0) + 1); }
  const best = [...n].sort((a, b) => b[1] - a[1])[0]; return best ? best[0] / 10 : 0;
}
// Files with no music font at all: the signs are filled shapes among the other drawings.
function painted(out, blobs) {
  if (!blobs.length || out.marks.some(m => /^head/.test(m.n))) return; const sp = space(out); if (!sp) return; const found = [], digits = [], flat = out.lines.filter(l => Math.abs(l.y1 - l.y2) < 0.3), among = b => flat.filter(l => Math.abs(l.y1 + (b.y0 + b.y1) / 2) < sp * 1.2 && Math.min(l.x1, l.x2) < b.x1 && Math.max(l.x1, l.x2) > b.x0).length > 2; // a number on the lines of a staff is a time signature, whatever its size
  const take = (rs, odd) => {
    const b = SignShapes.box(rs); if (b.w > sp * 9 || b.h > sp * 9 && b.w > sp * 3 || b.w < sp * 0.2 || b.h < sp * 0.2) return false; const m = SignShapes.match(rs, odd, 0.05); if (!m) return false; const k = m.k / sp; if (m.n === 'headBlack' && b.h < sp * 0.5) m.n = 'dot';
    if (!/^(brace|dot)/.test(m.n) && (k < (/^note/.test(m.n) ? 0.3 : 0.5) || k > 1.25) && !/^(text|digit|tuplet)/.test(m.n) || /^(dyn|paren|marcato|accent)/.test(m.n) && m.off > 0.03) return false; const num = /^(?:text(I?)|digit|tuplet)(.)$/.exec(m.n); if (num && b.h < sp * (among(b) ? 1.5 : 1.9)) digits.push({ t: num[2], x: r2(b.x0), y: r2(-b.y0), s: r2(m.k * 4), end: r2(b.x1), f: num[1] || /^tuplet/.test(m.n) ? 'Italic' : '' }); else if (num && num[2] !== '=') found.push({ n: 'digit' + num[2], x: r2(b.x0), y: r2(-(b.y0 + b.y1) / 2), s: r2(b.h * 2), w: r2(b.w) }); else if (num) return false; else found.push({ n: m.n, x: r2(m.x), y: r2(-m.y), s: r2(k > 0.8 && k < 1.25 ? sp * 4 : m.k * 4), w: r2(m.adv) }); return true;
  };
  for (const q of blobs) {
    if (take(q.rs, q.odd)) { q.done = true; continue; } if (q.rs.length < 2) continue; const groups = []; // several signs drawn in one go
    for (const r of q.rs) { const b = SignShapes.box([r]), hit = groups.filter(g => b.x0 < g.b.x1 && b.x1 > g.b.x0 && b.y0 < g.b.y1 && b.y1 > g.b.y0), one = { rs: [r, ...hit.flatMap(g => g.rs)] }; one.b = SignShapes.box(one.rs); for (const g of hit) groups.splice(groups.indexOf(g), 1); groups.push(one); }
    if (groups.length > 1) for (const g of groups) if (take(g.rs, q.odd)) q.done = true;
  }
  if (!found.some(m => ANCHOR.test(m.n))) return; // no music here after all
for (const [k, list] of [['c', 'curves'], ['p', 'polys']]) out[list] = out[list].filter((_, i) => !blobs.some(q => q.done && i >= q[k][0] && i < q[k][1]));
  out.marks.push(...found); digits.sort((a, b) => a.x - b.x); // numbers and "=" side by side make a word
  const dots = out.marks.filter(m => m.n === 'dot'); for (const d of digits) { const w = out.words.find(w => w.drawn && Math.abs(w.y - d.y) < d.s * (d.t === '=' || w.t.endsWith('=') ? 0.4 : 0.08) && d.x - w.end < d.s * 0.35 && d.x > w.x); if (w) { w.t += (w.t.endsWith('=') || d.t === '=' ? ' ' : '') + d.t; w.end = d.end; if (w.t === '= ' + d.t) w.y = d.y; } else out.words.push({ ...d, drawn: true }); }
}
// What only the place on the staff can tell: a half rest stands on a line, a whole rest hangs from one. A sign drawn twice counts once.
function settle(out) {
  const level = out.lines.filter(l => Math.abs(l.y1 - l.y2) < 0.3);
  for (const m of out.marks) { if (m.n === 'fClefBody') m.n = 'fClef'; if (m.n !== 'restBlock') continue; const sp = m.s / 4, near = y => Math.min(9, ...level.filter(l => Math.min(l.x1, l.x2) < m.x + sp && Math.max(l.x1, l.x2) > m.x).map(l => Math.abs(l.y1 - y))), top = m.y - sp * 0.55; if (near(top) < near(m.y)) { m.n = 'restWhole'; m.y = r2(top); } else m.n = 'restHalf'; }
  const heads = out.marks.filter(m => /^head/.test(m.n)); for (const m of out.marks) { // a dot straight above or below a note, with no note beside it, makes that note short
    if (m.n !== 'dot') continue; const sp = heads[0] ? heads[0].s / 4 : 5, x = m.x + m.w / 2, over = heads.some(h => x > h.x + h.w * 0.2 && x < h.x + h.w * 0.8 && Math.abs(h.y - m.y) > sp * 0.6 && Math.abs(h.y - m.y) < sp * 4), beside = heads.some(h => x > h.x + h.w && x - h.x - h.w < sp * 1.6 && Math.abs(h.y - m.y) < sp * 0.75); if (over && !beside) m.n = 'staccato';
  }
  const ends = c => { const xs = c.p.map(p => p[0]), ys = c.p.map(p => p[1]); return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; }, kept = []; for (const c of out.curves) { const e = ends(c); if (kept.some(k => e.every((v, i) => Math.abs(v - k[i]) < 0.6))) continue; kept.push(e); c.keep = true; } out.curves = out.curves.filter(c => { const k = c.keep; delete c.keep; return k; }); // a tie filled and then drawn round
  const dots = out.marks.filter(m => m.n === 'dot').sort((a, b) => a.x - b.x), up = out.lines.filter(l => Math.abs(l.x1 - l.x2) < 0.3), sp = space(out); // two dots beside a bar line, with no note before them, are a repeat sign
  if (sp) for (const [i, a] of dots.entries()) for (let j = i + 1; j < dots.length && dots[j].x - a.x < sp * 0.15; j++) {
    const b = dots[j], y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y); if (Math.abs(y1 - y0 - sp) > sp * 0.15 || !up.some(l => Math.abs(l.x1 - a.x) < sp * 2.2 && Math.min(l.y1, l.y2) < y0 - sp && Math.max(l.y1, l.y2) > y1 + sp)) continue;
    if (!out.marks.some(m => /^head/.test(m.n) && m.x < a.x && a.x - m.x < sp * 3 && (Math.abs(m.y - a.y) < sp * 0.7 || Math.abs(m.y - b.y) < sp * 0.7))) a.n = b.n = 'repeatDot';
  }
  for (const m of out.marks) { // a small note before "= 96" is a speed, not a note to play
    if (!/^head(Black|Half|Whole)$/.test(m.n)) continue; const sp = m.s / 4, eq = out.words.find(w => /^\s*=\s*(c|ca|circa)?\.?\s*\d/.test(w.t) && Math.abs(w.y - m.y) < sp * 2 && w.x > m.x && w.x - m.x < sp * 6); if (!eq) continue;
    if (out.marks.some(o => o !== m && /^note(Whole|Half|Quarter|8|16)$/.test(o.n) && o.x < eq.x && eq.x - o.x < sp * 6 && Math.abs(o.y - eq.y) < sp * 2.5)) continue; // the speed has its own small note: this one is a high note beside it
    const flag = out.marks.find(f => /^flagUp/.test(f.n) && f.x >= m.x && f.x < eq.x && Math.abs(f.y - m.y) < sp * 6); m.n = m.n === 'headHalf' ? 'noteHalf' : m.n === 'headWhole' ? 'noteWhole' : flag ? flag.n === 'flagUp1' ? 'note8' : 'note16' : 'noteQuarter'; if (flag) flag.n = 'sign';
  }
  const seen = new Set(); out.marks = out.marks.filter(m => { const k = [m.n, Math.round(m.x * 2), Math.round(m.y * 2)].join(); return seen.has(k) ? false : seen.add(k); });
}
globalThis.PdfMarks = { collect, sign, called };
}
