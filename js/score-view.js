// Draws a song that is being checked or edited (a doc from js/score-edit.js) as rows of sheet music, and says which note is where.
// Only rows near the screen are drawn, and after an edit only the row that changed, so long songs stay quick on a phone.
{
const ASK = 12; // how wide a "?" mark is, in pixels (also in editor.css)
const HANDS = ['right', 'left'], DIV = 960, ticks = t => Math.round(t * DIV), el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const sizeOf = bar => Math.max(bar.size, ...HANDS.flatMap(h => bar[h].map(v => v.reduce((t, e) => t + e.d, 0))));

/* ---------- a row as MusicXML ---------- */
// from and to are bars counted from 0, both included. order[bar][voice] lists what every drawn note or rest belongs to, in time order.
function rowXml(doc, from, to, only) {
  const order = []; let last = '';
  const measures = doc.bars.slice(from, to + 1).map((bar, k) => {
    const i = from + k, before = doc.bars[i - 1], full = ticks(sizeOf(bar)), [beats, unit] = Sheet.timeOf(bar.size, bar.pulse), time = `${beats}/${unit}`, pickup = !i && doc.pickup && doc.bars.length > 1, map = {}; order.push(map);
    const was = before && (i > 1 || !doc.pickup) ? Sheet.timeOf(before.size, before.pulse).join('/') : '', shown = pickup ? Sheet.timeOf(doc.bars[1].size, doc.bars[1].pulse) : [beats, unit], show = !i || !pickup && time !== was && !(i === 1 && doc.pickup);
    let out = ''; if (!k || time !== last) out += `<attributes>${k ? '' : `<divisions>${DIV}</divisions><key><fifths>${doc.key}</fifths></key>`}<time${show ? '' : ' print-object="no"'}><beats>${shown[0]}</beats><beat-type>${shown[1]}</beat-type></time>${k ? '' : only ? `<clef><sign>${only === 'left' ? 'F</sign><line>4' : 'G</sign><line>2'}</line></clef>` : '<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>'}</attributes>`;
    last = time; let back = 0;
    HANDS.forEach((hand, h) => {
      if (only && hand !== only) return;
      const voices = bar[hand].length ? bar[hand] : [null];
      voices.forEach((voice, v) => {
        if (h && !only || v) out += `<backup><duration>${back}</duration></backup>`; back = 0; const id = h * 4 + v + 1, tail = `<voice>${id}</voice>`, staff = only ? '' : `<staff>${h + 1}</staff>`, list = map[id] = [], pieces = [];
        if (!voice) { list.push({ bar: i, hand, voice: 0, event: -1, rest: true }); out += `<note><rest measure="yes"/><duration>${full}</duration>${tail}${staff}</note>`; back = full; return; }
        voice.forEach((e, n) => { if (e.skip) pieces.push({ skip: ticks(e.d) }); else { const all = Sheet.split(ticks(e.d), !e.notes.length); all.forEach((p, q) => pieces.push({ ...p, e, n, first: !q, end: q === all.length - 1 })); } }); Sheet.tuplets(pieces);
        for (const p of pieces) {
          if (p.skip) { out += `<forward><duration>${p.skip}</duration>${tail}${staff}</forward>`; back += p.skip; continue; } back += p.ticks;
          const { e } = p, look = `<type>${p.type}</type>${'<dot/>'.repeat(p.dots || 0)}`, ratio = p.ratio ? `<time-modification><actual-notes>${p.ratio[0]}</actual-notes><normal-notes>${p.ratio[1]}</normal-notes></time-modification>` : '', group = (p.open ? '<tuplet type="start" bracket="yes"/>' : '') + (p.close ? '<tuplet type="stop"/>' : ''), sel = { bar: i, hand, voice: v, event: p.n, first: p.first };
          if (!e.notes.length) { list.push({ ...sel, rest: true }); out += `<note><rest/><duration>${p.ticks}</duration>${tail}${look}${ratio}${staff}${group && `<notations>${group}</notations>`}</note>`; continue; }
          list.push(sel); const arts = p.first ? `${e.stac ? '<staccato/>' : ''}${e.acc ? '<accent/>' : ''}` : '';
          e.notes.forEach((n, q) => {
            const s = n.typed, a = !p.first, b = !p.end, marks = (a ? '<tied type="stop"/>' : '') + (b ? '<tied type="start"/>' : '') + (q ? '' : group) + (q || !arts ? '' : `<articulations>${arts}</articulations>`) + (n.marked && n.finger && p.first ? `<technical><fingering>${n.finger}</fingering></technical>` : '');
            out += `<note>${q ? '<chord/>' : ''}<pitch><step>${s.step}</step>${s.alter ? `<alter>${s.alter}</alter>` : ''}<octave>${s.octave}</octave></pitch><duration>${p.ticks}</duration>${a ? '<tie type="stop"/>' : ''}${b ? '<tie type="start"/>' : ''}${tail}${look}${ratio}${staff}${marks && `<notations>${marks}</notations>`}</note>`;
          });
        }
      });
    });
    return `<measure number="${i + 1}"${pickup ? ' implicit="yes"' : ''}>${out}</measure>`;
  });
  return { order, text: `<?xml version="1.0" encoding="UTF-8"?>\n<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${measures.join('')}</part></score-partwise>` };
}

/* ---------- which bars share a row ---------- */
const width = (bar, first, key) => { // about how wide a bar is drawn, in pixels at full size
  const at = new Set(), signs = HANDS.reduce((s, h) => s + bar[h].flat().filter(e => e.notes.some(n => n.typed.alter)).length, 0); for (const h of HANDS) for (const v of bar[h]) { let t = 0; for (const e of v) { at.add(ticks(t)); t += e.d; } }
  return Math.max(90, 30 + at.size * 23 + signs * 6) + (first ? 60 + Math.abs(key) * 11 : 0);
};
function pack(doc, room) {
  const rows = []; let row = null, used = 0; doc.bars.forEach((bar, i) => { const w = width(bar, false, 0); if (!row || used + w > room || row.to - row.from >= 7) { row = { from: i, to: i }; rows.push(row); used = width(bar, true, doc.key); } else { row.to = i; used += w; } }); return rows;
}

/* ---------- drawing ---------- */
// createScoreView(box, { fit, only, numbers }): numbers: false leaves out the bar numbers (buttons). whole: true draws a bar smaller when it is too long for the box, so that all of it is seen. fit draws smaller in a low box, so both staffs are seen. only: 'right' or 'left' draws that hand alone. .show(doc), .select(sel), .notes(issues, unsure), .light(beats by bar), .onpick = sel => …
function createScoreView(box, { fit = false, only = null, numbers = true, whole = false } = {}) {
  let near = 1, marks = [], squeeze = 1; // near: how far the learner has zoomed in, marks: notes to ring
  let doc = null, rows = [], room = 0, sel = null, range = null, issues = [], busy = null, lit = null, scale = 1; const wanted = new Set(), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const paper = el('div', { className: 'scorepaper' }); box.replaceChildren(paper); box.classList.add('score');
  const seen = new IntersectionObserver(list => { for (const e of list) { const r = rows.find(r => r.box === e.target); if (!r) continue; r.near = e.isIntersecting; if (r.near) want(r); } }, { root: box, rootMargin: '600px 0px' });
  const want = r => { if (r.done !== key(r)) { wanted.add(r); run(); } };
  const key = r => doc.bars.slice(r.from, r.to + 1).concat(r.from ? [doc.bars[r.from - 1]] : []); // compared bar by bar below
  const fresh = r => r.heads && r.drawnKey === doc.key && r.drawnPick === doc.pickup && r.drawnFrom === r.from && r.drawn.length === r.to - r.from + 1 && r.drawn.every((b, i) => b === doc.bars[r.from + i]) && r.before === (doc.bars[r.from - 1] ? Sheet.timeOf(doc.bars[r.from - 1].size, doc.bars[r.from - 1].pulse).join() : '');
  async function run() {
    if (busy) return busy; busy = (async () => {
      try { await Sheet.load(); while (wanted.size) { const list = [...wanted], r = list.find(r => sel && r.from <= sel.bar && r.to >= sel.bar) || list[0]; wanted.delete(r); if (!rows.includes(r) || fresh(r)) continue; try { await drawRow(r); } catch (e) { if (!doc || !rows.includes(r)) continue; console.error(e); r.box.replaceChildren(el('p', { className: 'sheetnote', textContent: `Bars ${r.from + 1} to ${r.to + 1} can’t be drawn.` })); r.heads = []; r.drawn = doc.bars.slice(r.from, r.to + 1); } await new Promise(q => setTimeout(q)); } }
      catch (e) { if (doc) paper.replaceChildren(el('p', { className: 'sheetnote', textContent: e.message })); }
    })(); try { await busy; } finally { busy = null; } if (wanted.size) return run();
  }
  async function drawRow(r) {
    const mine = doc, { text, order } = rowXml(mine, r.from, r.to, only), art = el('div', { className: 'scoreart' }), hold = el('div', { className: 'scoretest' }, art); art.style.width = `${room}px`; paper.append(hold); // laid out off the screen, then swapped in at once
    let osmd; try {
      osmd = new opensheetmusicdisplay.OpenSheetMusicDisplay(art, { backend: 'svg', autoResize: false, drawTitle: false, drawSubtitle: false, drawComposer: false, drawLyricist: false, drawPartNames: false, drawMetronomeMarks: false, drawMeasureNumbers: false, disableCursor: true, autoBeam: true, fingeringPosition: 'aboveorbelow', defaultColorMusic: '#17151c', drawingParameters: 'compacttight' });
      Object.assign(osmd.EngravingRules, { FingeringTextSize: 1.7, PageTopMargin: 3.4, PageBottomMargin: 2, PageLeftMargin: 1, PageRightMargin: 1, BetweenStaffDistance: 4, StaffDistance: 5.5, MinSkyBottomDistBetweenSystems: 3, StretchLastSystemLine: true });
      osmd.zoom = scale; await osmd.load(text); if (mine !== doc) { if (doc && rows.includes(r)) wanted.add(r); return; } osmd.zoom = scale; osmd.render();
      for (let i = 0; whole && i < 3; i++) { const long = Math.max(...[...art.querySelectorAll('.staffline, .osmd-staffline, .head')].map(e => e.getBoundingClientRect().right), 0) - art.getBoundingClientRect().left; if (long <= room + 1 || scale < 0.36) break; const k = Math.max(0.35 / scale, room / long * 0.97); squeeze *= k; osmd.zoom = scale *= k; osmd.render(); }
      r.heads = places(art, osmd, order, r); r.spans = spans(art, osmd, r); r.asks = asks(art, r);
    } finally { hold.remove(); }
    if (!rows.includes(r)) return; const low = art.offsetHeight; Object.assign(r, { drawn: mine.bars.slice(r.from, r.to + 1), drawnKey: mine.key, drawnPick: mine.pickup, drawnFrom: r.from, before: mine.bars[r.from - 1] ? Sheet.timeOf(mine.bars[r.from - 1].size, mine.bars[r.from - 1].pulse).join() : '' });
    r.over = el('div', { className: 'scoreover' }); r.box.replaceChildren(r.under = el('div', { className: 'scoreunder' }), art, r.over); r.box.style.minHeight = ''; signs(r); if (lit) lamp(r);
  }
  // Where every note and rest sits on the paper, in pixels, and what it is.
  function places(art, osmd, order, r) {
    const out = [], frame = art.getBoundingClientRect();
    osmd.GraphicSheet.MeasureList.forEach((staves, i) => {
      const by = new Map(); staves.forEach(m => { if (m) for (const se of m.staffEntries) for (const ve of se.graphicalVoiceEntries) { const id = ve.parentVoiceEntry.ParentVoice.VoiceId; if (!by.has(id)) by.set(id, []); by.get(id).push({ ve, t: se.relInMeasureTimestamp.RealValue }); } });
      for (const [id, list] of by) { const names = order[i]?.[id] || []; list.sort((a, b) => a.t - b.t).forEach(({ ve }, k) => {
        const what = names[k]; if (!what) return; const event = what.event < 0 ? null : doc.bars[what.bar][what.hand][what.voice]?.[what.event];
        for (const g of ve.notes) {
          const src = g.sourceNote; if (!src) continue; const heads = g.getNoteheadSVGs?.() || [], node = what.rest ? g.getSVGGElement?.() : ve.notes.length === heads.length ? heads[g.vfnoteIndex ?? 0] : heads[0]; if (!node) continue; const q = node.getBoundingClientRect(); if (!q.width) continue;
          const note = what.rest ? -1 : event.notes.findIndex(n => n.midi === src.halfTone + 12); if (!what.rest && note < 0) continue;
          node.classList.add(what.rest ? 'sil' : 'head', what.hand); out.push({ ...what, note, unsure: !what.rest && what.first && !!event.notes[note].unsure, node, x: q.left - frame.left + q.width / 2, y: q.top - frame.top + q.height / 2, w: q.width, h: q.height, stem: g.getStemSVG?.(), t: list[k].t * 4 });
        }
      }); }
    }); return out;
  }
  // Where the small "?" marks go: as near to their notes as they fit without covering a note, a sign, a line of beams or each other. Several unsure notes in one chord share one mark.
  function asks(art, r) {
    const groups = []; for (const h of r.heads) if (h.unsure) { const g = groups.find(g => g[0].bar === h.bar && g[0].hand === h.hand && g[0].voice === h.voice && g[0].event === h.event); g ? g.push(h) : groups.push([h]); } if (!groups.length) return [];
    const frame = art.getBoundingClientRect(), full = [], add = (x, y, w, h) => full.push([x - frame.left, y - frame.top, x - frame.left + w, y - frame.top + h]);
    for (const e of art.querySelectorAll('svg path, svg rect, svg text, svg polygon, svg ellipse, svg line')) {
      const q = e.getBoundingClientRect(); if (!q.width && !q.height || q.height < 3 && q.width > 60) continue; // the staff's own lines
      if (q.width > 22 && q.height > 5 && e.getTotalLength) { const m = e.getScreenCTM(), l = e.getTotalLength(), n = Math.min(80, Math.ceil(q.width / 4) * 2); for (let i = 0; i <= n; i++) { const p = e.getPointAtLength(l * i / n).matrixTransform(m); add(p.x - 1.5, p.y - 1.5, 3, 3); } } else add(q.left, q.top, q.width, q.height); // curves and beams lean, so points along them are used
    }
    for (const s of r.spans) full.push([s.x, s.y - 31 * scale, s.x + 30, s.y - 31 * scale + 24]); // the bar numbers
    const R = ASK / 2 + 1, clear = (x, y) => x > R && y > R && x < frame.width - R && y < frame.height - R && !full.some(b => x + R > b[0] && x - R < b[2] && y + R > b[1] && y - R < b[3]);
    return groups.map(g => {
      const top = g.reduce((a, b) => b.y < a.y ? b : a), low = g.reduce((a, b) => b.y > a.y ? b : a); let best = null;
      for (const [h, way] of [[top, -1], [low, 1]]) for (let up = 0; up < 90; up += 2) for (const side of [0, -5, 5, -10, 10, -15, 15]) { const x = h.x + side, y = h.y + way * (h.h / 2 + R + up), cost = up + Math.abs(side) * 0.8 + (way > 0 ? 3 : 0); if ((!best || cost < best.cost) && clear(x, y)) best = { x, y, cost, h }; }
      for (const h of g) for (const way of [-1, 1]) for (let far = 0; far < 12; far += 2) { const x = h.x + way * (h.w / 2 + R + far), cost = far + 4; if ((!best || cost < best.cost) && clear(x, h.y)) best = { x, y: h.y, cost, h }; }
      if (!best) return null; full.push([best.x - R, best.y - R, best.x + R, best.y + R]); return { ...best, n: g.length };
    }).filter(Boolean);
  }
  function spans(art, osmd, r) { // the box of every bar
    const zoom = 10 * scale, out = []; osmd.GraphicSheet.MeasureList.forEach((staves, i) => { const a = staves[0].PositionAndShape, b = staves.at(-1).PositionAndShape; out[i] = { x: a.AbsolutePosition.x * zoom, y: a.AbsolutePosition.y * zoom, w: a.Size.width * zoom, h: (b.AbsolutePosition.y + 4 - a.AbsolutePosition.y) * zoom, mid: b.AbsolutePosition.y * zoom }; }); return out;
  }
  const put = (e, x, y, w, h) => { Object.assign(e.style, { left: `${x}px`, top: `${y}px` }); if (w !== undefined) Object.assign(e.style, { width: `${w}px`, height: `${h}px` }); return e; };
  const same = (a, b) => a && b && a.bar === b.bar && a.hand === b.hand && a.voice === b.voice && a.event === b.event;
  function signs(r) { // bar numbers, warnings, question marks, ties over the end of a row, and what is selected
    if (!r.over) return; const over = [], under = []; r.spans.forEach((s, k) => {
      const i = r.from + k, bad = issues.filter(q => q.bar === i), on = range && i >= range[0] && i <= range[1]; if (on) under.push(put(el('i', { className: 'inrange' }), s.x, s.y - 12 * scale, s.w, s.h + 24 * scale));
      for (const q of bad) under.push(put(el('i', { className: 'badbar' }), s.x, (q.hand === 'left' ? s.mid : s.y) - 6 * scale, s.w, 52 * scale));
      if (!numbers) return; const num = el('button', { className: `barnum${bad.length ? ' bad' : ''}`, textContent: bad.length ? `${i + 1} !` : i + 1, ariaLabel: `Bar ${i + 1}${bad.length ? ', beats don’t add up' : ''}`, tabIndex: -1, onclick: () => api.onbar?.(i) }); over.push(put(num, s.x + (k && r.spans[k - 1].y === s.y ? 0 : 0), s.y - 31 * scale));
    });
    for (const h of r.heads) {
      const mine = sel && same(h, sel) && (h.note === sel.note || sel.note < 0 || h.rest); h.node.classList.toggle('picked', !!mine); if (mine) under.push(put(el('i', { className: 'pickring' }), h.x - h.w / 2 - 7, h.y - h.h / 2 - 7, h.w + 14, h.h + 14));
      const event = h.rest || !same(h, h) ? null : doc.bars[h.bar][h.hand][h.voice]?.[h.event], note = event?.notes[h.note]; if (note?.tie && r.heads.findLast(q => same(q, h) && q.note === h.note) === h) over.push(tie(r, h, note));
    }
    for (const h of r.heads) if (marks.some(m => same(m, h) && m.note === h.note)) under.push(put(el('i', { className: 'markring' }), h.x - h.w / 2 - 5, h.y - h.h / 2 - 5, h.w + 10, h.h + 10));
    for (const a of r.asks || []) {
      const dx = a.h.x - a.x, dy = a.h.y - a.y, d = Math.hypot(dx, dy), far = d - ASK / 2 - a.h.h / 2; if (far > 6) { const line = put(el('i', { className: 'asks' }), a.x, a.y, d - a.h.h / 2, 1); line.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`; under.push(line); }
      over.push(put(el('b', { className: 'ask', textContent: '?', title: a.n > 1 ? `The reader was not sure about these ${a.n} notes` : 'The reader was not sure about this note' }), a.x - ASK / 2, a.y - ASK / 2));
    }
    r.under.replaceChildren(...under); r.over.replaceChildren(...over.filter(Boolean));
  }
  function tie(r, h, note) { // a curve to the next note with the same key, or to the end of the row
    const next = r.heads.find(q => !q.rest && q.first && q.hand === h.hand && (q.bar === h.bar && q.voice === h.voice && q.event === h.event + 1 || q.bar === h.bar + 1 && q.t < 1e-6) && Math.abs(q.y - h.y) < 3), x = h.x + h.w / 2 + 1, to = next ? next.x - next.w / 2 - 1 : x + 26, w = Math.max(10, to - x), down = h.hand === 'left', d = down ? 1 : -1, high = Math.min(11, 5 + w / 14);
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'tie'); s.setAttribute('width', w); s.setAttribute('height', 14); s.innerHTML = down ? `<path d="M0 1Q${w / 2} ${high + 4} ${w} 1Q${w / 2} ${high} 0 1z"/>` : `<path d="M0 13Q${w / 2} ${10 - high} ${w} 13Q${w / 2} ${14 - high} 0 13z"/>`; return put(s, x, h.y + d * (h.h / 2) + (down ? 0 : -14));
  }
  const rowOf = bar => rows.find(r => r.from <= bar && r.to >= bar);

  // Shows a doc. Rows whose bars are the same objects as before keep their drawing.
  function show(next, { keep = true } = {}) {
    const was = doc, edge = getComputedStyle(box), w = Math.floor(box.clientWidth - (parseFloat(edge.paddingLeft) || 0) - (parseFloat(edge.paddingRight) || 0)) - 4; doc = next; if (w < 100) return; if (Math.abs(w - room) > 1) squeeze = 1; const high = box.clientHeight, size = Math.round((w < 560 ? 0.92 : 1) * (fit && high && high < 240 ? Math.max(0.6, high / 240) : 1) * near * 100) / 100 * squeeze; const relay = !keep || !rows.length || size !== scale || Math.abs(w - room) > 1 || was?.bars.length !== doc.bars.length || rows.some(r => doc.bars.slice(r.from, r.to + 1).reduce((s, b, i) => s + width(b, !i, doc.key), 0) > (room / scale) * 1.5);
    if (relay) { room = w; scale = size; const old = rows, stay = new Map(old.filter(r => r.heads).map(r => [r.drawn?.[0], r])); // rows that only moved are used again
      const used = new Set(); rows = pack(doc, room / scale).map(p => { const o = stay.get(doc.bars[p.from]); if (o && !used.has(o) && o.from === p.from && o.to === p.to && old.room === room && old.scale === scale) { used.add(o); return o; } const r = { ...p, box: el('div', { className: 'scorerow' }) }; r.box.style.minHeight = `${Math.round(190 * scale)}px`; return r; }); rows.room = room; rows.scale = scale;
      for (const r of old) if (!used.has(r)) seen.unobserve(r.box); paper.replaceChildren(...rows.map(r => r.box)); for (const r of rows) if (!used.has(r)) seen.observe(r.box); }
    for (const r of rows) if (r.heads && !fresh(r)) { wanted.add(r); } else if (r.heads) signs(r); if (sel) { const r = rowOf(sel.bar); if (r && !fresh(r)) wanted.add(r); } return wanted.size ? run() : Promise.resolve();
  }
  function select(s, { bars = null, scroll = true } = {}) { sel = s; range = bars; for (const r of rows) if (r.heads) signs(r); if (scroll && s) reveal(s.bar, s); }
  async function reveal(bar, s) { const r = rowOf(bar); if (!r) return; if (!fresh(r)) { wanted.add(r); await run(); } const h = s && r.heads?.find(h => same(h, s)), top = r.box.offsetTop + (h ? h.y - 60 : 0), low = r.box.offsetTop + (h ? h.y + 60 : r.box.offsetHeight), v = box.scrollTop, H = box.clientHeight; if (top < v + 8 || low > v + H - 8) box.scrollTo({ top: Math.max(0, r.box.offsetHeight < H ? r.box.offsetTop - (H - r.box.offsetHeight) / 2 : top - H / 3), behavior: calm.matches ? 'instant' : 'smooth' }); }
  // Lights what sounds at a moment: bar and beat in the bar; null for none.
  function light(bar, t) { const was = lit; lit = bar === null ? null : { bar, t }; for (const r of rows) if (r.heads && (was && r.from <= was.bar && r.to >= was.bar || lit && r.from <= bar && r.to >= bar)) lamp(r); if (lit && was?.bar !== bar) reveal(bar); }
  function lamp(r) { for (const h of r.heads) { const e = lit && lit.bar === h.bar && !h.rest && doc.bars[h.bar][h.hand][h.voice]?.[h.event]; h.node.classList.toggle('now', !!e && h.t <= lit.t + 1e-3 && h.t + e.d > lit.t + 1e-3); } }
  box.addEventListener('click', e => { // the nearest note or rest, also when the tap is beside it
    if (e.target.closest('button')) return; const row = e.target.closest('.scorerow'), r = rows.find(q => q.box === row); if (!r?.heads?.length) return; const f = r.box.getBoundingClientRect(), x = e.clientX - f.left, y = e.clientY - f.top; let best = null, least = 46;
    for (const h of r.heads) { const far = Math.hypot((h.x - x) * 1.1, h.y - y) + (h.rest ? 4 : 0); if (far < least) { least = far; best = h; } } if (best) api.onpick?.({ bar: best.bar, hand: best.hand, voice: best.voice, event: best.event, note: best.note });
  });
  let wide = 0; const resize = new ResizeObserver(() => { if (!box.isConnected) { resize.disconnect(); seen.disconnect(); return; } const w = `${box.clientWidth}${fit ? 'x' + box.clientHeight : ''}`; if (doc && box.clientWidth && w !== wide) { wide = w; const s = sel; show(doc)?.then?.(() => s && reveal(s.bar, s)); } }); resize.observe(box);
  const api = { show, select, light, reveal, flag: list => { issues = list; for (const r of rows) if (r.heads) signs(r); }, idle: () => busy || Promise.resolve(), clear() { doc = null; for (const r of rows) seen.unobserve(r.box); rows = []; wanted.clear(); paper.replaceChildren(); sel = lit = range = null; issues = []; }, onpick: null, onbar: null, rows: () => rows,
    mark(list) { marks = list; for (const r of rows) if (r.heads) signs(r); },
    zoom(k) { if (k === near) return; near = k; if (doc) { const s = sel; show(doc)?.then?.(() => s && reveal(s.bar, s)); } }, get near() { return near; },
    middle() { const y = box.scrollTop + box.clientHeight / 2, r = rows.find(r => r.box.offsetTop + r.box.offsetHeight > y) || rows.at(-1); return r ? [r.from, r.to] : null; } }; return api;
}
globalThis.createScoreView = createScoreView; globalThis.ScoreView = { rowXml, pack };
}
