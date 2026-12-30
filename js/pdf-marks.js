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
add('E4E2', 'restDouble', 'restWhole', 'restHalf', 'rest4', 'rest8', 'rest16', 'rest32', 'rest64', 'rest128'); add('E4EE', 'restMany', 'restMany', 'restMany', 'restMany', 'restMany', 'restDouble', 'restWhole', 'restHalf');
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
function collect(ops, { OPS, view, w, h, fontOf, names = {} }) {
  const out = { w, h, marks: [], words: [], lines: [], polys: [], curves: [], pictures: 0 }, O = OPS, pt = (m, x, y) => to(m, x, y).map(r2);
  let m = view, stack = [], width = 1, font = null, size = 1, tm = [1, 0, 0, 1, 0, 0], x = 0, y = 0, gapC = 0, gapW = 0, across = 1, rise = 0, lead = 0, shown = 0; const push = () => stack.push([m, width, font, size, gapC, gapW, across, rise, lead, shown]), pop = () => { if (stack.length) [m, width, font, size, gapC, gapW, across, rise, lead, shown] = stack.pop(); };
  const move = (dx, dy) => { x += dx; y += dy; [tx, ty] = [x, y]; }; let tx = 0, ty = 0, word = null;
  const flush = () => { if (word?.t.trim()) out.words.push({ ...word, t: word.t.replace(/\s+/g, ' ').trim() }); word = null; };
  const show = items => {
    for (const g of items) {
      if (typeof g === 'number') { tx -= g / 1000 * size * across; continue; } if (!g) continue;
      const full = mul(m, tm), [px, py] = pt(full, tx, ty + rise), s = r2(Math.hypot(full[2], full[3]) * Math.abs(size)), wide = (g.width || 0) / 1000 * size, [ex, ey] = pt(full, tx + wide * across, ty + rise), f = font?.name || '', n = shown === 3 ? null : sign(g, f.replace(/^[A-Z]{6}\+/, ''), names[font?.key] || names[f]);
      if (n) { flush(); out.marks.push({ n, x: px, y: py, s, w: r2(Math.hypot(ex - px, ey - py)) }); }
      else if (shown !== 3) { const c = g.unicode || ''; if (word && (Math.abs(py - word.y) > 0.6 || px - word.end > s * 0.9 || px < word.x - 1 || Math.abs(s - word.s) > 0.6)) flush(); if (/\S/.test(c) || word) { word ||= { t: '', x: px, y: py, s, f }; if (word.t && px - word.end > s * 0.16) word.t += ' '; word.t += /\s/.test(c) ? ' ' : c; word.end = ex; } }
      tx += (wide + gapC + (g.isSpace ? gapW : 0)) * across;
    }
  };
  const path = (how, data) => { // straight pieces become lines, filled straight shapes become polys, anything round becomes a curve
    const fills = [O.fill, O.eoFill, O.fillStroke, O.eoFillStroke, O.closeFillStroke, O.closeEOFillStroke].includes(how), strokes = [O.stroke, O.closeStroke, O.fillStroke, O.eoFillStroke, O.closeFillStroke, O.closeEOFillStroke].includes(how); if (!fills && !strokes || !data) return;
    const parts = []; let p = null; const thick = r2(width * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])));
    for (let i = 0; i < data.length;) { const c = data[i++]; if (c === 0) { p = { pts: [pt(m, data[i], data[i + 1])], round: false }; parts.push(p); i += 2; } else if (c === 1) { p?.pts.push(pt(m, data[i], data[i + 1])); i += 2; } else if (c === 2) { if (p) { p.round = true; p.pts.push(pt(m, data[i], data[i + 1]), pt(m, data[i + 2], data[i + 3]), pt(m, data[i + 4], data[i + 5])); } i += 6; } else if (c === 3) { if (p) { p.round = true; p.pts.push(pt(m, data[i], data[i + 1]), pt(m, data[i + 2], data[i + 3])); } i += 4; } else if (c === 4) { if (p) p.shut = true; } else break; }
    for (const q of parts) {
      if (q.shut && (q.pts[0][0] !== q.pts.at(-1)[0] || q.pts[0][1] !== q.pts.at(-1)[1])) q.pts.push(q.pts[0]); if (q.pts.length < 2) continue;
      const xs = q.pts.map(a => a[0]), ys = q.pts.map(a => a[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); if (x1 - x0 > w * 0.95 && y1 - y0 > h * 0.95) continue; // the paper itself
      if (q.round) { out.curves.push({ p: q.pts, fill: fills }); continue; }
      if (fills) {
        const box = q.pts.every(([a, b]) => (Math.abs(a - x0) < 0.02 || Math.abs(a - x1) < 0.02) && (Math.abs(b - y0) < 0.02 || Math.abs(b - y1) < 0.02));
        if (box && x1 - x0 <= y1 - y0) out.lines.push({ x1: r2((x0 + x1) / 2), y1: y0, x2: r2((x0 + x1) / 2), y2: y1, w: r2(x1 - x0), fill: true }); else if (box && y1 - y0 < 1.2) out.lines.push({ x1: x0, y1: r2((y0 + y1) / 2), x2: x1, y2: r2((y0 + y1) / 2), w: r2(y1 - y0), fill: true }); else out.polys.push({ p: q.pts });
      } else for (let i = 1; i < q.pts.length; i++) { const [a, b] = [q.pts[i - 1], q.pts[i]]; if (a[0] !== b[0] || a[1] !== b[1]) out.lines.push({ x1: a[0], y1: a[1], x2: b[0], y2: b[1], w: thick }); }
    }
  };
  ops.fnArray.forEach((f, i) => {
    const a = ops.argsArray[i];
    if (f === O.save) push(); else if (f === O.restore) pop(); else if (f === O.transform) m = mul(m, a);
    else if (f === O.paintFormXObjectBegin) { push(); if (a[0]) m = mul(m, a[0]); } else if (f === O.paintFormXObjectEnd) pop();
    else if (f === O.setLineWidth) width = a[0]; else if (f === O.setGState) { for (const [k, v] of a[0]) if (k === 'LW') width = v; else if (k === 'Font') { font = fontOf(v[0]); size = v[1]; } }
    else if (f === O.beginText) { tm = [1, 0, 0, 1, 0, 0]; x = y = tx = ty = 0; } else if (f === O.setFont) { font = fontOf(a[0]); size = a[1]; } else if (f === O.setTextMatrix) { tm = [...(a.length === 1 ? a[0] : a)]; x = y = tx = ty = 0; }
    else if (f === O.moveText) move(a[0], a[1]); else if (f === O.setLeadingMoveText) { lead = -a[1]; move(a[0], a[1]); } else if (f === O.nextLine) move(0, -lead); else if (f === O.setLeading) lead = -a[0];
    else if (f === O.setCharSpacing) gapC = a[0]; else if (f === O.setWordSpacing) gapW = a[0]; else if (f === O.setHScale) across = a[0] / 100; else if (f === O.setTextRise) rise = a[0]; else if (f === O.setTextRenderingMode) shown = a[0];
    else if (f === O.showText || f === O.showSpacedText) show(a[0]); else if (f === O.constructPath) path(a[0], a[1]?.[0]);
    else if (f === O.paintImageXObject || f === O.paintInlineImageXObject || f === O.paintImageMaskXObject) out.pictures++;
  }); flush(); return out;
}
globalThis.PdfMarks = { collect, sign, called };
}
