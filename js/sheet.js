// Sheet music. Sheet.xml(song, part) writes a part as MusicXML; createSheet(box) draws it with OpenSheetMusicDisplay and follows the music.
{
const L = Lesson, DIV = 960, EPS = 1e-6, near = (a, b) => Math.abs(a - b) < EPS, round = t => Math.round(t * DIV);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/* ---------- lengths ---------- */
const TYPES = [[4, 'whole'], [2, 'half'], [1, 'quarter'], [0.5, 'eighth'], [0.25, '16th'], [0.125, '32nd'], [0.0625, '64th']], SHAPES = new Map(), PLAIN = [];
for (const [v, type] of TYPES) { SHAPES.set(round(v), { type }); SHAPES.set(round(v * 1.5), { type, dots: 1 }); PLAIN.push(round(v)); }
for (const [v, type] of TYPES) for (const [n, m] of [[3, 2], [5, 4], [7, 4]]) if (!SHAPES.has(round(v * m / n))) SHAPES.set(round(v * m / n), { type, ratio: [n, m] });
SHAPES.set(round(3.5), { type: 'half', dots: 2 });
// A length as one or more written notes. Odd leftovers from imported files stay on the last one, so nothing is lost.
function split(ticks, rest) {
  const out = []; let left = ticks;
  while (left > 0) {
    const s = SHAPES.get(left); if (s && !(rest && s.dots && left >= DIV)) { out.push({ ticks: left, ...s }); break; }
    const big = PLAIN.find(p => p <= left); if (!big) { if (out.length) out.at(-1).ticks += left; else out.push({ ticks: left, type: '64th' }); break; }
    out.push({ ticks: big, ...SHAPES.get(big) }); left -= big;
  }
  return out;
}
const timeOf = (size, pulse) => { const unit = pulse === 2 && near(size % 2, 0) ? 2 : pulse === 1.5 || pulse === 0.5 ? 8 : [4, 8, 16, 32].find(u => near(size * u / 4 % 1, 0) || near(size * u / 4 % 1, 1)) || 32; return [Math.max(1, Math.round(size * unit / 4)), unit]; };

/* ---------- MusicXML ---------- */
const struck = n => `${n.hand}:${round(n.t)}`, count = notes => notes.reduce((m, n) => m.set(struck(n), (m.get(struck(n)) || 0) + 1), new Map()); // how many notes a hand plays at once
// The notes of one hand in one bar, as lines (voices) in which nothing overlaps.
function voices(notes, from, to) {
  const chords = new Map();
  for (const n of notes) { const a = Math.max(n.t, from), b = Math.min(n.t + n.d, to); if (round(b) <= round(a)) continue; const key = `${round(a)}:${round(b)}`; if (!chords.has(key)) chords.set(key, { a: round(a) - round(from), b: round(b) - round(from), notes: [] }); chords.get(key).notes.push({ n, stop: n.t < from - EPS, start: n.t + n.d > to + EPS }); }
  const list = [...chords.values()].sort((x, y) => x.a - y.a || Math.max(...y.notes.map(o => o.n.midi)) - Math.max(...x.notes.map(o => o.n.midi))), rows = [];
  for (const c of list) { c.notes.sort((x, y) => x.n.midi - y.n.midi); let row = rows.find(r => r.at(-1).b <= c.a); if (!row) rows.push(row = []); row.push(c); }
  return rows;
}
// Marks where a bracket for triplets (and fives and sevens) begins and ends.
function tuplets(pieces) {
  let run = null; for (const p of pieces) {
    if (!p.ratio) { run = null; continue; } if (run && run.ratio !== p.ratio.join()) run = null;
    run ||= { ratio: p.ratio.join(), first: p, ticks: 0 }; run.ticks += p.ticks; if (run.first !== p && [240, 480, 960, 1920, 3840].includes(run.ticks)) { run.first.open = true; p.close = true; run = null; }
  }
}
const barsOf = part => part.bars.map((b, i) => [b, part.bars[i + 1] ?? part.beats]);
// drawn: for our own drawing, which writes the finger numbers of chords itself (js/sheet.js, fingers).
function xml(song, part = song.whole, drawn = false) {
  const alone = drawn ? new Set([...count(part.notes)].filter(([, n]) => n === 1).map(([k]) => k)) : null;
  const key = song.key ?? L.keyOf(song.whole.notes), bars = barsOf(part), size = i => bars[i][1] - bars[i][0]; let last = '', full = 0;
  const measures = bars.map(([from, to], i) => {
    const n = size(i), next = i + 1 < bars.length ? size(i + 1) : !i && part.pickup ? (song.whole.bars[2] ?? song.whole.beats) - song.whole.bars[1] : 0, short = i ? n < full - EPS && (!next || near(next, full) || near(n + next, full) || near(n + size(i - 1), full)) : part.pickup; // a pick-up, or a bar cut in two by a repeat
    full = short ? i ? full : next : n; const [beats, unit] = timeOf(full, part.pulses[short && !i ? 1 : i] ?? part.pulses[i]), time = `${beats}/${unit}`; let out = '';
    if (!i || time !== last) out += `<attributes>${i ? '' : `<divisions>${DIV}</divisions><key><fifths>${key}</fifths></key>`}<time><beats>${beats}</beats><beat-type>${unit}</beat-type></time>${i ? '' : '<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>'}</attributes>`;
    last = time; for (const [b, spb] of part.tempo) if (b >= from - EPS && b < to - EPS && near(b, from)) out += `<sound tempo="${Math.round(60 / spb)}"/>`;
    L.HANDS.forEach((hand, h) => {
      const rows = voices(part.notes.filter(o => o.hand === hand), from, to), ticks = round(to) - round(from); if (!rows.length) rows.push([]);
      if (h) out += `<backup><duration>${ticks}</duration></backup>`;
      rows.forEach((row, v) => {
        if (v) out += `<backup><duration>${ticks}</duration></backup>`; const voice = h * 4 + v + 1, tail = `<voice>${voice}</voice>`, pieces = []; let t = 0;
        const gap = end => { if (end > t) { if (v) pieces.push({ skip: end - t }); else if (!row.length) pieces.push({ ticks, whole: true }); else pieces.push(...split(end - t, true).map(p => ({ ...p, rest: true }))); } t = end; };
        for (const c of row) { gap(c.a); const all = split(c.b - c.a); all.forEach((p, k) => pieces.push({ ...p, notes: c.notes, first: !k, end: k === all.length - 1 })); t = c.b; } gap(ticks); tuplets(pieces);
        for (const p of pieces) {
          if (p.skip) { out += `<forward><duration>${p.skip}</duration>${tail}<staff>${h + 1}</staff></forward>`; continue; }
          if (p.whole) { out += `<note><rest measure="yes"/><duration>${ticks}</duration>${tail}<staff>${h + 1}</staff></note>`; continue; }
          const look = `<type>${p.type}</type>${'<dot/>'.repeat(p.dots || 0)}`, ratio = p.ratio ? `<time-modification><actual-notes>${p.ratio[0]}</actual-notes><normal-notes>${p.ratio[1]}</normal-notes></time-modification>` : '';
          const group = (p.open ? '<tuplet type="start" bracket="yes"/>' : '') + (p.close ? '<tuplet type="stop"/>' : '');
          if (p.rest) { out += `<note><rest/><duration>${p.ticks}</duration>${tail}${look}${ratio}<staff>${h + 1}</staff>${group && `<notations>${group}</notations>`}</note>`; continue; }
          p.notes.forEach(({ n, stop, start }, k) => {
            const s = n.spell || L.spell(n.midi, key, L.scale(key)), a = stop || !p.first, b = start || !p.end, finger = p.first && !stop && n.finger && (!alone || alone.has(struck(n))) ? `<technical><fingering>${n.finger}</fingering></technical>` : '';
            const marks = (a ? '<tied type="stop"/>' : '') + (b ? '<tied type="start"/>' : '') + (k ? '' : group) + (k || !p.first || stop || !(n.stac || n.acc) ? '' : `<articulations>${n.stac ? '<staccato/>' : ''}${n.acc ? '<accent/>' : ''}</articulations>`) + finger;
            out += `<note>${k ? '<chord/>' : ''}<pitch><step>${s.step}</step>${s.alter ? `<alter>${s.alter}</alter>` : ''}<octave>${s.octave}</octave></pitch><duration>${p.ticks}</duration>${a ? '<tie type="stop"/>' : ''}${b ? '<tie type="start"/>' : ''}${tail}${look}${ratio}<staff>${h + 1}</staff>${marks && `<notations>${marks}</notations>`}</note>`;
          });
        }
      });
    });
    return `<measure number="${part.from + i}"${short ? ' implicit="yes"' : ''}>${out}</measure>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<score-partwise version="4.0"><work><work-title>${esc(song.title)}</work-title></work><identification><creator type="composer">${esc(song.by || '')}</creator></identification><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${measures.join('')}</part></score-partwise>`;
}
/* ---------- drawing ---------- */
const PAD = 8, FOOT = 20, LIB = 'vendor/opensheetmusicdisplay.min.js', KEEP = 4, el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
let lib = null; // the library is big, so it is fetched the first time sheet music is opened
const load = () => lib ||= globalThis.opensheetmusicdisplay ? Promise.resolve() : new Promise((ok, no) => { const s = el('script', { src: LIB, onload: ok, onerror: () => { lib = null; s.remove(); no(new Error('The sheet music could not be loaded. Check your connection and try again.')); } }); document.head.append(s); });
const SIGN = { right: '✓', wrong: '✕', missed: '✕', unsure: '?' }, SAY = { right: 'right', wrong: 'wrong', missed: 'missed', unsure: 'not sure' }, LOOK = { right: 'ok', wrong: 'bad', missed: 'bad', unsure: 'maybe' };
const HEAD = 50; // how big note heads are drawn, so a letter fits inside (56 on a sideways phone, where everything is smaller); the library's own size is 39. Notes a third apart touch from 39 up: loosen() makes room between them
const STEP = { 0: 'C', 2: 'D', 4: 'E', 5: 'F', 7: 'G', 9: 'A', 11: 'B' }, svg = (tag, props, text) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in props) e.setAttribute(k, props[k]); if (text) e.textContent = text; return e; };

// createSheet(box): box is an empty element with a size. Set .onpick = beat => … to hear about clicks on a note.
// .flags(notes) puts a sign on notes that need a look; .pedal(spans, words) draws the pedal under the music.
function createSheet(box) {
  const cache = new Map(); let now = null, asked = 0, beat = null, marks = [], flags = [], spans = [], hint = '';
  box.classList.add('sheet'); const calm = matchMedia('(prefers-reduced-motion: reduce)');

  async function show(song, part = song.whole, stage = 'both', { line = box.clientHeight < 300, zoom } = {}) {
    const me = ++asked, width = Math.floor(box.clientWidth), scale = zoom || (width < 560 ? 0.8 : 1), text = xml(song, part, true), key = [Names.style, line ? `line ${innerHeight} ${innerWidth < 560} ${innerWidth <= 640} ${width}` : width, scale, text].join('|'); api.asked = [song, part, stage, { line, zoom }]; if (width < 60) return; // hidden: size() draws it later
    let page = cache.get(key);
    if (!page) {
      try { await load(); } catch (e) { if (me === asked) box.replaceChildren(el('p', { className: 'sheetnote', textContent: e.message })); throw e; }
      if (me !== asked) return; swipe.reset(); page = await draw(song, part, text, line, scale, width, () => me !== asked); if (!page) return; // something newer was asked for while this was being drawn
    }
    cache.delete(key); cache.set(key, page); while (cache.size > KEEP) cache.delete(cache.keys().next().value);
    if (me !== asked) return; if (line) box.parentElement.style.setProperty('--want', `${page.want}px`); const same = now === page; if (now && !same) { light(now, []); now.signs.replaceChildren(); } now = page; now.stage = stage; page.root.dataset.stage = stage; if (box.firstChild !== page.root || box.childNodes.length > 1) box.replaceChildren(page.root); page.root.style.display = '';
    if (!same) { swipe.reset(); beat = null; marks = []; box.scrollTo(0, 0); foot(page); paint(page, marks); wash(page); } if (beat === null) page.bar.hidden = true; return true;
  }

  async function draw(song, part, text, line, scale, width, stale) {
    const paper = el('div', { className: 'paper' }), bar = el('div', { className: 'sheetbar', hidden: true }), signs = el('div', { className: 'sheetsigns' }), feet = el('div', { className: 'sheetfeet' }), weak = el('div', { className: 'sheetweak', ariaHidden: 'true' }), sides = el('div', { className: 'sheetsides', ariaHidden: 'true' }, el('b', { className: 'r', textContent: 'R' }), el('b', { className: 'l', textContent: 'L' })), root = el('div', { className: line ? 'sheetpage oneline' : 'sheetpage', role: 'img', ariaLabel: `Sheet music for ${song.title}` }, sides, weak, bar, paper, feet, signs);
    root.style.width = line ? 'max-content' : `${width}px`; if (!line) paper.style.width = `${width}px`; // the library lays out for the width of this element, so it must be on the page
    const old = [...box.children]; for (const c of old) c.style.display = 'none'; box.append(root); let osmd, want = 0;
    try {
      osmd = new opensheetmusicdisplay.OpenSheetMusicDisplay(paper, { backend: 'svg', autoResize: false, drawTitle: false, drawSubtitle: false, drawComposer: false, drawLyricist: false, drawPartNames: false, drawMetronomeMarks: false, drawMeasureNumbers: !line, drawMeasureNumbersOnlyAtSystemStart: true, disableCursor: true, autoBeam: true, renderSingleHorizontalStaffline: line, fingeringPosition: 'aboveorbelow', defaultColorMusic: '#17151c', drawingParameters: 'compacttight' });
      Object.assign(osmd.EngravingRules, { VexFlowDefaultNotationFontScale: innerHeight <= 480 ? 56 : HEAD, FingeringTextSize: 1.9, FingeringPaddingY: 0.3, PageTopMargin: line ? 0.5 : 4, PageBottomMargin: line ? 0.5 : 3.5, PageLeftMargin: 1, PageRightMargin: 1, BetweenStaffDistance: 4, StaffDistance: innerHeight <= 480 ? 3.5 : 5, VoiceSpacingAddendVexflow: innerWidth <= 640 ? 4 : 6, MinSkyBottomDistBetweenSystems: 4 });
      osmd.zoom = scale; await osmd.load(text); if (stale()) { root.remove(); return null; } osmd.zoom = scale; osmd.render(); if (line) stretch(osmd, paper, width);
    } catch (e) { root.remove(); for (const c of old) c.style.display = ''; throw e; }
    const page = { root, paper, bar, signs, feet, weak, part, line, heads: [], lit: new Set() }, art = paper.querySelector('svg'), whole = art.getBBox(), room = [0, 0];
    for (let k = 0; k < 4; k++) { // numbers of chords may stand above or below everything else: then the page gets taller, so they are never cut off
      if (line) want = fit(art, whole, room); for (const e of art.querySelectorAll('.letters,.nums,.halo')) e.remove();
      Object.assign(page, places(paper, part, osmd)); const z = page.z, over = [-page.reach[0] / z, page.reach[1] / z - (whole.height + 8 + room[0] + room[1])]; if (!line || over.every(o => o < 0.5)) break; over.forEach((o, i) => { if (o > 0) room[i] += o + 2; });
    }
    page.want = want;
    if (line) L.HANDS.forEach((_, h) => { sides.children[h].style.top = `${page.staves[h] - 11}px`; }); else sides.remove(); root.remove(); for (const c of old) c.style.display = ''; return page;
  }

  // A short part would leave the end of the box empty: give its notes more room, so the line reaches across.
  function stretch(osmd, paper, width) {
    const rules = osmd.EngravingRules, usual = rules.VoiceSpacingMultiplierVexflow, goal = width - 14; let much = 1;
    for (let k = 0; k < 4; k++) {
      const art = paper.querySelector('svg'); fit(art, art.getBBox(), [0, 0]); const wide = parseFloat(art.style.width); if (wide > goal || wide > goal * 0.96 || much >= 2.4 || wide < goal * 0.4) { if (wide <= goal || !k) return; much *= 0.96 * goal / wide; }
      else much = Math.min(2.4, much * (1 + (goal / wide - 1) * 1.8)); // clefs and signs don't stretch, so the notes take a little more
      rules.VoiceSpacingMultiplierVexflow = usual * much; osmd.render();
    }
  }

  // One line of music fills the height it is given: cut off the empty paper above and below, then make it bigger or smaller.
  // The box may grow a little for tall music (--want in app.css sets how much).
  function fit(page, b, [above, below]) {
    const w = b.x + b.width + 24, h = b.height + 8 + above + below, rim = innerHeight <= 480 ? 3 + 3 + 14 : 2 * PAD + FOOT, want = Math.ceil(h * 1.3 + rim); // the edges of the box and the pedal line; phone.css makes them slim on a sideways phone
    box.parentElement.style.setProperty('--want', `${want}px`); const tall = Math.max(80, box.clientHeight - rim), k = Math.max(innerHeight <= 480 || innerWidth <= 640 ? 0.38 : 0.75, Math.min(1.8, tall / h)), side = 30 / k; page.setAttribute('viewBox', `${-side} ${b.y - 4 - above} ${w + side} ${h}`); page.setAttribute('width', (w + side) * k); page.setAttribute('height', h * k); page.style.width = `${(w + side) * k}px`; page.style.height = `${h * k}px`; return want;
  }

  // Where every note sits on the paper, in pixels, and which of our notes it is.
  function places(paper, part, osmd) {
    for (const e of paper.querySelectorAll('[data-moved]')) { e.removeAttribute('transform'); delete e.dataset.moved; } // measured again from where the library put them
    const heads = [], systems = [], frame = paper.getBoundingClientRect(), bars = barsOf(part), seen = new Map();
    for (const o of part.notes) { const k = `${o.hand}:${o.midi}`; if (!seen.has(k)) seen.set(k, []); seen.get(k).push(o); }
    osmd.GraphicSheet.MeasureList.forEach((staves, i) => staves.forEach((m, h) => { if (!m || !bars[i]) return; for (const se of m.staffEntries) for (const ve of se.graphicalVoiceEntries) for (const g of ve.notes) {
      const src = g.sourceNote; if (!src || src.isRest()) continue; const t = bars[i][0] + se.relInMeasureTimestamp.RealValue * 4, midi = src.halfTone + 12, hand = L.HANDS[h];
      const n = seen.get(`${hand}:${midi}`)?.find(o => t > o.t - 0.02 && t < o.t + o.d - 0.001), at = g.getNoteheadSVGs?.() || [], k = ve.notes.length === at.length ? at[g.vfnoteIndex ?? 0] : at[0]; if (!n || !k) continue;
      const r = k.getBoundingClientRect(), bits = [g.getStemSVG?.(), g.getFlagSVG?.(), ...(g.getModifierSVGs?.() || [])].filter(e => e?.classList), open = 'hw'.includes(ve.vfStaveNote?.duration?.[0]);
      k.classList.add('head', hand); for (const e of [...bits, ...(g.getBeamSVGs?.() || [])]) e?.classList?.add('bit', hand);
      heads.push({ n, t, d: src.Length.RealValue * 4, el: k, bits, open, letter: STEP[src.Pitch.FundamentalNote], x: r.left - frame.left + r.width / 2, y: r.top - frame.top + r.height / 2, w: r.width, h: r.height, bar: i });
    } }));
    const page = paper.querySelector('svg'), view = page.viewBox.baseVal, z = view.width ? page.getBoundingClientRect().width / view.width : 1, k = 10 * z, up = (view?.y || 0) * z, over = (view?.x || 0) * z; let staves = [];
    for (const p of osmd.GraphicSheet.MusicPages) for (const s of p.MusicSystems) {
      const lines = s.StaffLines, a = lines[0].PositionAndShape.AbsolutePosition.y * k - up, b = (lines.at(-1).PositionAndShape.AbsolutePosition.y + 4) * k - up, x = s.PositionAndShape, first = s.GraphicalMeasures?.[0]?.[0]?.MeasureNumber ?? 0;
      staves = staves.length ? staves : lines.map(l => (l.PositionAndShape.AbsolutePosition.y + 2) * k - up);
      systems.push({ mid: lines.length > 1 ? ((lines[0].PositionAndShape.AbsolutePosition.y + 4 + lines.at(-1).PositionAndShape.AbsolutePosition.y) * k) / 2 - up : 0, top: a - 26 * z, bottom: b + 26 * z, low: b, end: (x.AbsolutePosition.x + x.Size.width) * k - over, from: first });
    }
    for (const h of heads) h.sys = systems.reduce((b, s, i) => Math.abs((s.top + s.bottom) / 2 - h.y) < Math.abs((systems[b].top + systems[b].bottom) / 2 - h.y) ? i : b, 0);
    for (const h of heads) { const s = systems[h.sys]; s.top = Math.min(s.top, h.y - 16); s.bottom = Math.max(s.bottom, h.y + 16); }
    // Finger numbers belong to a hand too: the right hand's are above the staves, the left hand's below. Bar numbers stand before the first note.
    for (const e of page.querySelectorAll('text')) {
      if (!/^[1-5]$/.test(e.textContent)) continue; const r = e.getBoundingClientRect(), x = r.left - frame.left + r.width / 2, y = r.top - frame.top + r.height / 2;
      const k = systems.reduce((b, s, i) => Math.abs((s.top + s.bottom) / 2 - y) < Math.abs((systems[b].top + systems[b].bottom) / 2 - y) ? i : b, 0), mine = heads.filter(h => h.sys === k); if (!mine.length || x < Math.min(...mine.map(h => h.x)) - 12 * z) continue;
      e.classList.add('bit', y < (systems[k].top + systems[k].bottom) / 2 ? 'right' : 'left');
    }
    loosen(page, heads, z, frame); name(page, heads, z); const reach = fingers(page, heads, z, frame, systems);
    const spots = [...new Set(heads.map(h => h.t))].sort((a, b) => a - b).map(t => { const on = heads.filter(h => h.t === t); return { t, x: Math.min(...on.map(h => h.x)), w: Math.max(...on.map(h => h.w)), sys: on[0].sys }; });
    return { heads, systems, spots, staves, z, reach };
  }

  // Close chords: notes a third apart would melt into one blob. Each head becomes a little lower with a thin line of paper around it,
  // and sharps, flats, naturals and dots move a little away from the heads.
  function loosen(page, heads, z, frame) {
    const vx = page.viewBox.baseVal?.x || 0, vy = page.viewBox.baseVal?.y || 0, chords = new Map();
    for (const h of heads) { const g = h.el.closest('.vf-stavenote'), k = `${h.n.hand}:${round(h.t)}`; if (!chords.has(k)) chords.set(k, { heads: [], notes: new Set() }); const c = chords.get(k); c.heads.push(h); if (g) c.notes.add(g); }
    for (const { heads: own, notes } of chords.values()) {
      const tall = own.map(h => { const gap = Math.min(...own.filter(o => o !== h && Math.abs(o.x - h.x) < h.w * 0.6 && Math.abs(o.y - h.y) > z).map(o => Math.abs(o.y - h.y))); return gap < h.h + z ? Math.max(8 * z, gap - Math.max(0.7, 0.7 * z)) : 0; });
      own.forEach((h, i) => {
        if (!tall[i]) return; const s = Math.min(1, tall[i] / h.h), cy = h.y / z + vy; h.el.setAttribute('transform', `translate(0 ${cy * (1 - s)}) scale(1 ${s})`); h.el.dataset.moved = ''; h.h *= s; h.low = true;
        ([...notes][0] || h.el).before(svg('ellipse', { class: 'halo', cx: h.x / z + vx, cy, rx: h.w / z / 2 - 0.5, ry: h.h / z / 2 + 1 }));
      });
      const l = Math.min(...own.map(h => h.x - h.w / 2)), r = Math.max(...own.map(h => h.x + h.w / 2));
      for (const g of notes) for (const e of g.querySelectorAll('.vf-modifiers path')) {
        const b = e.getBoundingClientRect(), a = b.left - frame.left, c = b.right - frame.left, far = Math.max(1.5 / z, 2.5), dx = c < l + 3 * z ? -far : a > r - 3 * z ? 1.5 : 0;
        if (dx) { e.setAttribute('transform', `translate(${dx} 0)`); e.dataset.moved = ''; }
      }
    }
  }

  // Writes each note's letter inside its head. An open head gets a clean middle first, so the letter can be read.
  function name(page, heads, z) {
    const all = svg('g', { class: 'letters', transform: `translate(${page.viewBox.baseVal?.x || 0} ${page.viewBox.baseVal?.y || 0})` }), words = [];
    for (const h of heads) {
      const word = Names.note(h.letter), big = [0.86, 0.76, 0.68][word.length - 1] * (h.low ? h.open ? 1.2 : 1.28 : 1), g = svg('g', { class: `letter ${h.n.hand}${h.open ? ' open' : ''}${word.length > 1 ? ' long' : ''}${h.low ? ' low' : ''}`, transform: `translate(${h.x / z} ${h.y / z})` }), tall = h.h / z;
      if (h.open) g.append(svg('ellipse', { rx: Math.max(h.w / z / 2, tall * 0.62) - 0.7, ry: tall / 2 - 0.2 }));
      const top = g.cloneNode(); top.append(svg('text', { 'font-size': tall * big, y: tall * big * 0.355 }, word)); words.push(top); all.append(g); h.bits.push(g, top);
    }
    all.append(...words); page.append(all); // letters on top, so a chord can't cover them
  }

  // Finger numbers of chords: each beside its own note, or, when notes sit too close to write them big enough to read, in one short row like 1 2 3 5
  // (above for the right hand, below for the left). They keep clear of notes, stems and other numbers. Returns the highest and lowest point used.
  function fingers(page, heads, z, frame, systems) {
    const all = svg('g', { class: 'nums', transform: `translate(${page.viewBox.baseVal?.x || 0} ${page.viewBox.baseVal?.y || 0})` }), chords = new Map(), reach = [0, 0];
    for (const h of heads) { if (Math.abs(h.t - h.n.t) > 0.02 || !h.n.finger) continue; const k = struck(h.n); if (!chords.has(k)) chords.set(k, []); chords.get(k).push(h); }
    const groups = [...chords.values()].filter(g => g.length > 1).sort((a, b) => a[0].x - b[0].x);
    if (!groups.length) { page.append(all); return reach; }
    const CELL = 64, key = (x, y) => (x + 32768) * 65536 + (y + 32768);
    const put = (grid, b) => {
      const x0 = Math.floor(b.l / CELL), x1 = Math.floor(b.r / CELL), y0 = Math.floor(b.t / CELL), y1 = Math.floor(b.b / CELL);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const k = key(x, y); let list = grid.get(k); if (!list) grid.set(k, list = []); list.push(b); }
    };
    const hits = (a, b, m = 1) => a.l < b.r + m && b.l < a.r + m && a.t < b.b + m && b.t < a.b + m;
    const blocked = (grid, a, m = 1) => {
      const x0 = Math.floor((a.l - m) / CELL), x1 = Math.floor((a.r + m) / CELL), y0 = Math.floor((a.t - m) / CELL), y1 = Math.floor((a.b + m) / CELL);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const list = grid.get(key(x, y)); if (list) for (let i = 0; i < list.length; i++) if (hits(a, list[i], m)) return true; }
      return false;
    };
    const nearBox = (grid, l, r, t, b) => {
      const out = [], seen = new Set(), x0 = Math.floor(l / CELL), x1 = Math.floor(r / CELL), y0 = Math.floor(t / CELL), y1 = Math.floor(b / CELL);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const list = grid.get(key(x, y)); if (list) for (const q of list) if (!seen.has(q)) { seen.add(q); out.push(q); } }
      return out;
    };
    const box = r => ({ l: r.left - frame.left, r: r.right - frame.left, t: r.top - frame.top, b: r.bottom - frame.top });
    const taken = new Map(), marks = new Map(), ledgers = new Map();
    for (const e of page.querySelectorAll('text')) { if (!/^[1-5]$/.test(e.textContent)) continue; const b = box(e.getBoundingClientRect()), m = (b.b - b.t) * 0.2; put(taken, { l: b.l, r: b.r, t: b.t + m, b: b.b - m }); }
    for (const h of heads) put(taken, { l: h.x - h.w / 2, r: h.x + h.w / 2, t: h.y - h.h / 2, b: h.y + h.h / 2 });
    for (const e of page.querySelectorAll('.vf-modifiers path')) { const b = box(e.getBoundingClientRect()); put(marks, b); put(taken, b); }
    for (const e of page.querySelectorAll('.vf-stem,.vf-flag,.vf-beam,.vf-stavebarline,:is(.vf-timesignature,.vf-keysignature,.vf-clef) path')) put(taken, box(e.getBoundingClientRect()));
    for (const e of page.querySelectorAll('.vf-ledgers path')) put(ledgers, box(e.getBoundingClientRect()));
    const write = (h, x, y, size) => { const e = svg('text', { class: `num bit ${h.n.hand}`, x: x / z, y: (y + size * 0.36) / z, 'font-size': size / z }, String(h.n.finger)); all.append(e); h.bits.push(e); };
    const OFFSETS = [0, 0.4, 0.8, 1.2, -0.4];
    for (const g of groups) {
      g.sort((a, b) => a.n.midi - b.n.midi); const gap = Math.min(...g.slice(1).map((h, i) => g[i].y - h.y)), size = Math.min(Math.max(12, 14 * z), (gap - 2) / 0.72), cap = size * 0.72, wide = size * 0.62, off = Math.max(2.5, 3 * z);
      const left = Math.min(...g.map(h => h.x - h.w / 2)), yLo = Math.min(g[0].y, g.at(-1).y), yHi = Math.max(g[0].y, g.at(-1).y);
      const signs = nearBox(marks, left - 26 * z, left + 3, yLo - 12 * z, yHi + 12 * z).filter(m => m.r < left + 3 && m.r > left - 26 * z && m.b > g.at(-1).y - 12 * z && m.t < g[0].y + 12 * z);
      const short = nearBox(ledgers, left, left, yLo - cap / 2 - 1, yHi + cap / 2 + 1).filter(m => m.l < left && m.r > left && g.some(h => Math.abs(h.y - (m.t + m.b) / 2) < cap / 2 + 1));
      const x = Math.min(left, ...signs.map(m => m.l), ...short.map(m => m.l)) - wide / 2 - off, beside = g.map(h => ({ l: x - wide / 2, r: x + wide / 2, t: h.y - cap / 2, b: h.y + cap / 2 }));
      if (cap > 7.9 && !beside.some(b => blocked(taken, b, 0.5))) { g.forEach((h, i) => { write(h, x, h.y, size); put(taken, beside[i]); reach[0] = Math.min(reach[0], beside[i].t); reach[1] = Math.max(reach[1], beside[i].b); }); continue; }
      const up = g[0].n.hand === 'right', big = Math.max(11.5, 17 * z), high = big * 0.72, step = big * 0.84, half = (g.length * step) / 2, mid = (Math.min(...g.map(h => h.x)) + Math.max(...g.map(h => h.x))) / 2, row = (y, dx) => ({ l: mid + dx - half, r: mid + dx + half, t: y - high / 2, b: y + high / 2 });
      let y = up ? Math.min(...g.map(h => h.y - h.h / 2)) - high * 0.8 : Math.max(...g.map(h => h.y + h.h / 2)) + high * 0.8, dx = 0;
      for (let k = 0; k < 60; k++) {
        let hit = false;
        for (let j = 0; j < OFFSETS.length; j++) { const tryDx = OFFSETS[j] * step; if (!blocked(taken, row(y, tryDx))) { dx = tryDx; hit = true; break; } }
        if (hit) break; y += up ? -2 : 2;
      }
      g.forEach((h, i) => write(h, mid + dx + (i - (g.length - 1) / 2) * step, y, big)); const b = row(y, dx); put(taken, b); const s = systems[g[0].sys]; s.top = Math.min(s.top, b.t - 2); s.bottom = Math.max(s.bottom, b.b + 2); reach[0] = Math.min(reach[0], b.t - 1); reach[1] = Math.max(reach[1], b.b + 1);
    }
    page.append(all); return reach;
  }

  const inStage = (page, h) => page.stage === 'both' || h.n.hand === page.stage;
  function light(page, on) {
    const prev = page.litHeads;
    if (prev && prev.length === on.length && on.every((h, i) => h === prev[i])) return;
    page.litHeads = on; if (!on.length) page.lastBeat = null;
    const next = new Set(); for (const h of on) { next.add(h.el); for (const e of h.bits) next.add(e); }
    for (const e of page.lit) if (!next.has(e)) e.classList.remove('now');
    for (const e of next) if (!page.lit.has(e)) e.classList.add('now');
    page.lit = next;
  }
  // Lights the notes sounding at this beat (all held notes too) and keeps them in view.
  function at(t) {
    beat = t; if (!now) return; const p = now;
    if (p.lastBeat === t && p.lastStage === p.stage && (!p.bar.hidden || !p.spot)) return;
    p.lastBeat = t; p.lastStage = p.stage;
    if (!p.byTime) { p.byTime = [...p.heads].sort((a, b) => a.t - b.t); let m = 0; for (const h of p.byTime) if (h.d > m) m = h.d; p.maxDur = m; }
    const b = Math.max(0, t) + EPS, on = [];
    if (t >= -EPS && p.byTime.length) {
      const list = p.byTime, cut = b - p.maxDur;
      let l = 0, r = list.length;
      while (l < r) { const m = (l + r) >> 1; if (list[m].t < cut) l = m + 1; else r = m; }
      for (let i = l; i < list.length && list[i].t <= b; i++) { const h = list[i]; if (inStage(p, h) && h.t + h.d > b) on.push(h); }
    }
    light(p, on);
    let mine = p.spots;
    if (p.stage !== 'both') {
      if (p.only?.stage !== p.stage) { const has = new Set(); for (const h of p.heads) if (inStage(p, h)) has.add(h.t); p.only = { stage: p.stage, spots: p.spots.filter(s => has.has(s.t)) }; }
      mine = p.only.spots;
    }
    if (!mine.length) { p.spot = null; p.bar.hidden = true; return; }
    let l = 0, r = mine.length - 1;
    while (l < r) { const m = (l + r + 1) >> 1; if (mine[m].t <= b) l = m; else r = m - 1; }
    const s = mine[mine[l].t <= b ? l : 0];
    if (p.spot === s && p.shown === p.stage && !p.bar.hidden) return; p.spot = s; p.shown = p.stage;
    const y = p.systems[s.sys], w = Math.max(30, s.w + 14), top = p.stage === 'left' && y.mid ? y.mid : y.top, bottom = p.stage === 'right' && y.mid ? y.mid : y.bottom; // only the staff of the hand that plays
    if (!swipe.on) follow(p, s, y); // while it is dragged, the paper belongs to the finger
    Object.assign(p.bar.style, { transform: `translate(${s.x - w / 2}px,${top}px)`, width: `${w}px`, height: `${bottom - top}px` }); p.bar.hidden = false;
  }
  // One line of music that is taller than its place: the notes to play now come into view.
  function high(p, s) {
    const h = box.clientHeight;
    if (p.paper.offsetHeight + FOOT > h) {
      const list = p.byTime || p.heads; let l = 0, r = list.length, sum = 0, n = 0;
      while (l < r) { const m = (l + r) >> 1; if (list[m].t < s.t) l = m + 1; else r = m; }
      for (let i = l; i < list.length && list[i].t === s.t; i++) if (inStage(p, list[i])) { sum += list[i].y; n++; }
      if (n) { const mid = sum / n; if (mid < box.scrollTop + 20 || mid > box.scrollTop + h - 40) box.scrollTop = mid - h / 2; }
    }
  }
  function follow(p, s, y) {
    const go = { behavior: calm.matches ? 'instant' : 'smooth' }, w = box.clientWidth, h = box.clientHeight;
    if (p.line) {
      high(p, s);
      const x = s.x - box.scrollLeft; if (x < w * 0.12 || x > w * 0.7) box.scrollTo({ left: Math.max(0, s.x - w * 0.25), ...go });
    } else {
      const next = p.systems[s.sys + 1], end = PAD + (next && next.bottom - y.top + PAD < h ? next.bottom : y.bottom);
      if (y.top < box.scrollTop || end > box.scrollTop + h) box.scrollTo({ top: Math.max(0, y.top - 8), ...go });
    }
  }

  // list: [{ note, state }] or [{ id, state }], where state is right, wrong, missed or unsure. What was heard takes the place of a flag.
  function paint(page, list) {
    for (const h of page.heads) for (const e of [h.el, ...h.bits]) e.classList.remove('right-note', 'wrong-note'); page.signs.replaceChildren(); const same = (a, b) => a.hand === b.hand && a.midi === b.midi && near(a.t, b.t), of = (list, n) => list.find(m => m.note ? same(m.note, n) : m.id !== undefined && m.id === n.id);
    for (const h of page.heads) {
      if (Math.abs(h.t - h.n.t) > 0.02) continue; const state = of(list, h.n)?.state, flag = !SIGN[state] && of(flags, h.n); if (!SIGN[state] && !flag) continue;
      if (state && state !== 'unsure') for (const e of [h.el, ...h.bits]) e.classList.add(state === 'right' ? 'right-note' : 'wrong-note');
      const e = el('span', { className: flag ? 'flag' : LOOK[state], textContent: flag ? flag.sign : SIGN[state], title: flag ? flag.title : SAY[state] }); e.style.transform = `translate(${h.x + h.w / 2 - 3}px,${h.y - h.h / 2 - 7}px)`; page.signs.append(e);
    }
  }
  // The pedal, as on printed music: a line under the notes while it is down, turned up at both ends.
  function foot(page) {
    page.feet.replaceChildren(); if (!spans.length || !page.spots.length) return; const last = page.systems.length - 1;
    const where = t => { const i = page.spots.findLastIndex(s => s.t <= t + EPS), a = page.spots[Math.max(0, i)], b = page.spots[i + 1]; if (i < 0) return { x: a.x - 6, sys: a.sys }; if (near(a.t, t)) return { x: a.x - 6, sys: a.sys }; const next = b && b.sys === a.sys ? b : { t: b ? b.t : page.part.beats, x: page.systems[a.sys].end }; return { x: a.x + (next.x - a.x) * Math.min(1, (t - a.t) / (next.t - a.t || 1)) - 6, sys: a.sys }; };
    const draw = (x, to, s, from, end) => { const e = el('i', { className: `${from ? 'from ' : ''}${end ? 'to' : ''}` }); Object.assign(e.style, { left: `${x}px`, width: `${Math.max(4, to - x - 4)}px`, top: `${page.line ? page.paper.offsetHeight + 2 : page.systems[s].bottom + 2}px` }); page.feet.append(e); };
    for (const [a, b] of spans) { const p = where(a), q = b >= page.part.beats - EPS ? { x: page.systems[last].end, sys: last } : where(b); for (let s = p.sys; s <= q.sys; s++) draw(s === p.sys ? p.x : page.spots.find(o => o.sys === s)?.x ?? 0, s === q.sys ? q.x : page.systems[s].end, s, s === p.sys, s === q.sys); }
    if (hint) { const e = el('small', { textContent: hint }); e.style.top = `${page.line ? page.paper.offsetHeight + 7 : page.systems[0].bottom + 7}px`; e.style.left = `${page.spots[0].x}px`; page.feet.append(e); }
  }
  // A soft wash behind the bars that go wrong most, on the staff of that hand. list: [{ bar, hand }] with bar numbers of the song.
  let weakBars = [];
  function wash(page) {
    page.weak.replaceChildren(); for (const { bar, hand } of weakBars) { const on = page.heads.filter(h => h.n.bar === bar && h.n.hand === hand && Math.abs(h.t - h.n.t) <= 0.02); for (const k of new Set(on.map(h => h.sys))) {
      const l = on.filter(h => h.sys === k), y = page.systems[k], top = hand === 'left' && y.mid ? y.mid + 4 : y.top, bottom = hand === 'right' && y.mid ? y.mid - 4 : y.bottom, x = Math.min(...l.map(h => h.x - h.w)) - 6, e = el('i'); Object.assign(e.style, { left: `${x}px`, top: `${top}px`, width: `${Math.max(...l.map(h => h.x + h.w)) + 6 - x}px`, height: `${bottom - top}px` }); page.weak.append(e); } }
  }
  const weak = list => { weakBars = list; if (now) wash(now); };
  let last = []; // the newest marks, also those given while the music was still being drawn
  const mark = list => { last = marks = list || []; if (now) paint(now, marks); };
  const flag = list => { flags = list; if (now) paint(now, marks); }, pedal = (list, words = '') => { spans = list; hint = words; if (now) foot(now); };
  // Lays the music out again after the box has changed size; quick if nothing changed.
  async function size() { if (!api.asked) return; const t = beat; if (!await show(...api.asked)) return; if (last.length) mark(last); if (beat === null && t !== null) at(t); }
  const clear = () => { swipe.reset(); asked++; now = null; beat = null; last = marks = []; api.asked = null; cache.clear(); box.replaceChildren(); };

  box.addEventListener('click', e => {
    if (!now || !api.onpick) return; const r = now.paper.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let best = null, least = 44;
    for (const h of now.heads) { if (!inStage(now, h)) continue; const far = Math.hypot(h.x - x, (h.y - y) * 0.6); if (far < least) { least = far; best = h; } } if (best) api.onpick(best.t);
  });
  // Dragging one line of music sideways moves the song: see js/swipe.js. onswipe: { start(), move(t), end(t), cancel(), edge(side, far), turn(side) }, where t is a beat.
  // Only places where a note begins: a note tied over a bar line is not begun again.
  const mine = () => { if (now.begins?.stage !== now.stage) { const has = new Set(now.heads.filter(h => inStage(now, h) && Math.abs(h.t - h.n.t) <= 0.02).map(h => h.t)); now.begins = { stage: now.stage, spots: now.spots.filter(s => has.has(s.t)) }; } return now.begins.spots; };
  let held = []; // the notes under this swipe, also if the hand changes in the middle
  const swipe = Swipe.add(box, {
    view: () => { if (!now?.line || !api.onswipe) return null; const list = held = mine(); return { root: now.root, xs: list.map(s => s.x), k: Math.max(0, list.findLastIndex(s => s.t <= (now.spot?.t ?? 0) + EPS)) }; }, still: () => calm.matches,
    start: () => api.onswipe.start(), move: k => api.onswipe.move(held[k].t), end: k => api.onswipe.end(held[k].t), rest: () => { if (now?.line && now.spot) high(now, now.spot); }, edge: (side, far) => api.onswipe?.edge(side, far), turn: side => api.onswipe.turn(side), cancel: () => api.onswipe?.cancel(),
  });
  const api = { show, at, size, clear, mark, flag, pedal, weak, onpick: null, onswipe: null, rest: () => swipe.reset(), asked: null }; return api;
}
globalThis.createSheet = createSheet;
globalThis.Sheet = { xml, keyOf: L.keyOf, load, split, tuplets, timeOf };
}
