// Pure editing rules for a sheet music document. No drawing or screen code here.
{
const DIV = 960;
const HANDS = ['right', 'left'];
const DIATONIC = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const BASES = [4, 2, 1, 0.5, 0.25, 0.125];
const MIN_MIDI = 21;
const MAX_MIDI = 108;

const ticks = t => Math.round(t * DIV);
const grid = t => Math.round(t * DIV) / DIV;
const valueAt = (list, bar) => list.filter(x => x[0] <= bar).pop()[1];

const typedToMidi = ({ step, alter, octave }) =>
  12 * (octave + 1) + SEMI[step] + alter;

function keyAlter(step, fifths) {
  const idx = SHARP_ORDER.indexOf(step);
  if (fifths > 0) return idx < fifths ? 1 : 0;
  if (fifths < 0) return 6 - idx < -fifths ? -1 : 0;
  return 0;
}

function stepByLetters(typed, steps, fifths) {
  const pos = typed.octave * 7 + DIATONIC.indexOf(typed.step) + steps;
  const octave = Math.floor(pos / 7);
  const step = DIATONIC[((pos % 7) + 7) % 7];
  const alter = steps % 7 ? keyAlter(step, fifths) : typed.alter; // an octave keeps the sign
  const next = { step, alter, octave };
  return { midi: typedToMidi(next), typed: next };
}

function spellNote(midi, fifths) {
  const L = globalThis.Lesson;
  return L.spell(midi, fifths, L.scale(fifths));
}

const cloneTyped = t => ({ step: t.step, alter: t.alter, octave: t.octave });

function cloneNote(n) {
  const out = { ...n, typed: cloneTyped(n.typed) };
  return out;
}

function editNote(n, { pitch = false, stripTie = false } = {}) {
  const out = cloneNote(n);
  delete out.unsure;
  if (pitch) {
    delete out.finger;
    delete out.marked;
  }
  if (stripTie) delete out.tie;
  return out;
}

function cloneEvent(ev) {
  const out = { d: ev.d, notes: ev.notes.map(cloneNote) };
  if (ev.acc) out.acc = true;
  if (ev.stac) out.stac = true;
  if (ev.skip) out.skip = true;
  return out;
}

function cloneBar(bar, { dropTempo = false } = {}) {
  const out = {
    size: bar.size,
    pulse: bar.pulse,
    right: bar.right.map(v => v.map(cloneEvent)),
    left: bar.left.map(v => v.map(cloneEvent)),
  };
  if (!dropTempo && bar.tempo !== undefined) out.tempo = bar.tempo;
  if (!dropTempo && bar.mid) out.mid = bar.mid; // speeds that change inside the bar: [BPM, beat]
  if (bar.pedal) out.pedal = bar.pedal.map(m => [m[0], m[1]]);
  return out;
}

const voiceTicks = voice => voice.reduce((s, ev) => s + ticks(ev.d), 0);

function eventStartTicks(voice, idx) {
  let t = 0;
  for (let k = 0; k < idx; k++) t += ticks(voice[k].d);
  return t;
}

function maxBarTicks(bar) {
  let best = ticks(bar.size);
  for (const h of HANDS) {
    for (const v of bar[h]) {
      const len = voiceTicks(v);
      if (len > best) best = len;
    }
  }
  return best;
}

function barSel(doc, barIdx) {
  const b = Math.max(0, Math.min(barIdx, doc.bars.length - 1));
  const bar = doc.bars[b];
  if (bar.right.length > 0 && bar.right[0].length > 0) {
    return { bar: b, hand: 'right', voice: 0, event: 0, note: -1 };
  }
  return { bar: b, hand: 'right', voice: 0, event: -1, note: -1 };
}

function defaultPitch(hand, key) {
  const midi = hand === 'right' ? 72 : 48;
  return { midi, typed: spellNote(midi, key) };
}

/* ---------- lengths ---------- */

const LENGTH_MAP = new Map();
for (const triplet of [false, true]) {
  for (const dots of [0, 1, 2]) {
    for (const base of BASES) {
      const mult = 2 - Math.pow(0.5, dots);
      const t = ticks(base * mult * (triplet ? 2 / 3 : 1));
      if (!LENGTH_MAP.has(t)) LENGTH_MAP.set(t, { base, dots, triplet });
    }
  }
}

function beats({ base, dots = 0, triplet = false }) {
  return grid(base * (2 - Math.pow(0.5, dots)) * (triplet ? 2 / 3 : 1));
}

function lengthOf(d) {
  if (typeof d !== 'number' || !Number.isFinite(d) || d <= 0) return null;
  const t = ticks(d);
  if (Math.abs(d - t / DIV) > 1e-6) return null;
  const hit = LENGTH_MAP.get(t);
  return hit ? { base: hit.base, dots: hit.dots, triplet: hit.triplet } : null;
}

/* ---------- ties and pedals ---------- */

function hasTieTargetInBars(bars, bi, hand, vi, ei, midi) {
  const bar = bars[bi];
  const voice = bar[hand][vi];
  if (ei + 1 < voice.length) {
    return voice[ei + 1].notes.some(n => n.midi === midi);
  }
  if (bi + 1 >= bars.length) return false;
  const len = voiceTicks(voice);
  if (len !== maxBarTicks(bar) && len !== ticks(bar.size)) return false; // a bar that is too long for now in the other hand keeps this tie
  for (const nv of bars[bi + 1][hand]) {
    if (nv.length > 0 && !nv[0].skip && nv[0].notes.some(n => n.midi === midi)) {
      return true;
    }
  }
  return false;
}

function cleanTies(bars, indices) {
  const seen = new Set();
  for (const bi of indices) {
    if (bi < 0 || bi >= bars.length || seen.has(bi)) continue;
    seen.add(bi);
    const bar = bars[bi];
    let barChanged = false;
    let nextBar = bar;
    for (const hand of HANDS) {
      const voices = bar[hand];
      let handChanged = false;
      let nextVoices = voices;
      for (let vi = 0; vi < voices.length; vi++) {
        const voice = voices[vi];
        let voiceChanged = false;
        let nextVoice = voice;
        for (let ei = 0; ei < voice.length; ei++) {
          const ev = voice[ei];
          if (!ev.notes.length) continue;
          let evChanged = false;
          let nextNotes = ev.notes;
          for (let ni = 0; ni < ev.notes.length; ni++) {
            const n = ev.notes[ni];
            if (n.tie && !hasTieTargetInBars(bars, bi, hand, vi, ei, n.midi)) {
              if (!evChanged) {
                nextNotes = ev.notes.slice();
                evChanged = true;
              }
              const copy = cloneNote(n);
              delete copy.tie;
              nextNotes[ni] = copy;
            }
          }
          if (evChanged) {
            if (!voiceChanged) {
              nextVoice = voice.slice();
              voiceChanged = true;
            }
            nextVoice[ei] = { ...ev, notes: nextNotes };
          }
        }
        if (voiceChanged) {
          if (!handChanged) {
            nextVoices = voices.slice();
            handChanged = true;
          }
          nextVoices[vi] = nextVoice;
        }
      }
      if (handChanged) {
        if (!barChanged) {
          nextBar = { ...bar };
          barChanged = true;
        }
        nextBar[hand] = nextVoices;
      }
    }
    if (barChanged) bars[bi] = nextBar;
  }
  return bars;
}

function fixPedals(bars) {
  const edits = new Map();
  const getPedal = bi => {
    if (edits.has(bi)) return edits.get(bi);
    return bars[bi].pedal ? bars[bi].pedal.map(m => [m[0], m[1]]) : [];
  };
  let openBar = -1;
  for (let bi = 0; bi < bars.length; bi++) {
    const rawPedal = bars[bi].pedal;
    if (!rawPedal || !rawPedal.length) continue;
    const next = [];
    let changed = false;
    for (const [t, kind] of rawPedal) {
      if (kind === 'start') {
        if (openBar >= 0) {
          if (openBar === bi) {
            next.push([t, 'stop']);
            changed = true;
          } else {
            const prev = getPedal(openBar);
            prev.push([bars[openBar].size, 'stop']);
            edits.set(openBar, prev);
          }
        }
        openBar = bi;
        next.push([t, kind]);
      } else if (kind === 'stop') {
        if (openBar < 0) {
          changed = true;
        } else {
          openBar = -1;
          next.push([t, kind]);
        }
      }
    }
    if (changed) edits.set(bi, next);
  }
  if (openBar >= 0) {
    const prev = getPedal(openBar);
    prev.push([bars[openBar].size, 'stop']);
    edits.set(openBar, prev);
  }
  for (const [bi, p] of edits) {
    if (p.length) {
      bars[bi] = { ...bars[bi], pedal: p };
    } else {
      const { pedal, ...rest } = bars[bi];
      bars[bi] = rest;
    }
  }
  return bars;
}

/* ---------- open / close / check / at / walk ---------- */

function open(raw) {
  const L = globalThis.Lesson;
  const barCount = Math.max(1, raw.bars || 1);
  const meter = raw.meter && raw.meter.length ? raw.meter : [[1, 4]];
  const actualSizes = [];
  const starts = [0];
  for (let b = 1; b <= barCount; b++) {
    const sz = grid(valueAt(meter, b));
    actualSizes.push(sz);
    starts.push(starts[b - 1] + sz);
  }
  const startTicks = starts.map(ticks);

  const rawNotes = (raw.notes || []).filter(
    n => n.midi >= MIN_MIDI && n.midi <= MAX_MIDI && n.d > 0
  );
  const absNotes = rawNotes
    .map(n => ({ ...n, t: grid(starts[n.bar - 1] + n.t) }))
    .sort((a, b) => a.t - b.t);
  const key = raw.key !== undefined ? raw.key : L.keyOf(absNotes);
  const scale = L.scale(key);

  const tempoByBar = new Map(), midByBar = new Map();
  if (Array.isArray(raw.tempo)) {
    for (const [b, bpm, beat] of raw.tempo) {
      if (beat > 0) { if (b >= 1 && b <= barCount) midByBar.set(b, [...(midByBar.get(b) || []), [bpm, beat]]); continue; }
      if (b >= 1 && b <= barCount && !tempoByBar.has(b)) tempoByBar.set(b, bpm);
    }
  } else if (raw.bpm !== undefined) {
    tempoByBar.set(1, raw.bpm);
  }

  const pedalByBar = Array.from({ length: barCount }, () => []);
  const docPedal = raw.pedal === 'bar' ? 'bar' : undefined;
  if (Array.isArray(raw.pedal)) {
    for (const [b0, t0, b1, t1] of raw.pedal) {
      if (b0 >= 1 && b0 <= barCount) pedalByBar[b0 - 1].push([grid(t0), 'start']);
      if (b1 >= 1 && b1 <= barCount) pedalByBar[b1 - 1].push([grid(t1), 'stop']);
    }
    for (const list of pedalByBar) {
      list.sort((a, b) => a[0] - b[0]);
    }
  }

  const doubtSet = new Set(Array.isArray(raw.doubt) ? raw.doubt : []);
  const piecesByBar = Array.from({ length: barCount }, () => ({ right: [], left: [] }));

  for (const n of rawNotes) {
    const absStart = ticks(starts[n.bar - 1] + n.t);
    const absEnd = absStart + ticks(n.d);
    if (absEnd <= absStart) continue;
    const typed = n.typed ? cloneTyped(n.typed) : L.spell(n.midi, key, scale);
    let first = true;
    for (let i = Math.max(0, n.bar - 1); i < barCount; i++) {
      const bStart = startTicks[i];
      if (bStart >= absEnd) break;
      const bEnd = i < barCount - 1 ? startTicks[i + 1] : Math.max(startTicks[barCount], absEnd);
      const a = Math.max(absStart, bStart);
      const b = Math.min(absEnd, bEnd);
      if (b <= a) continue;
      const hasTie = b < absEnd && i < barCount - 1;
      let noteObj;
      let acc = false;
      let stac = false;
      if (first) {
        const { hand, bar, t, d, acc: nAcc, stac: nStac, typed: _t, ...extra } = n;
        noteObj = { ...extra, midi: n.midi, typed: cloneTyped(typed) };
        if (hasTie) noteObj.tie = true;
        acc = !!nAcc;
        stac = !!nStac;
        first = false;
      } else {
        noteObj = { midi: n.midi, typed: cloneTyped(typed) };
        if (hasTie) noteObj.tie = true;
      }
      piecesByBar[i][n.hand].push({
        a: a - bStart,
        b: b - bStart,
        note: noteObj,
        acc,
        stac,
      });
    }
  }

  const bars = [];
  for (let i = 0; i < barCount; i++) {
    const bNum = i + 1;
    const size = raw.over && raw.over[bNum] !== undefined
      ? grid(raw.over[bNum])
      : actualSizes[i];
    const pulse = raw.pulse ? grid(valueAt(raw.pulse, bNum)) : 1;
    const sizeT = ticks(size);
    const isDoubt = doubtSet.has(bNum);

    const buildHand = pieces => {
      const chords = new Map();
      for (const p of pieces) {
        const k = `${p.a}:${p.b}`;
        let c = chords.get(k);
        if (!c) {
          c = { a: p.a, b: p.b, notes: [], acc: false, stac: false };
          chords.set(k, c);
        }
        c.notes.push(p.note);
        if (p.acc) c.acc = true;
        if (p.stac) c.stac = true;
      }
      const list = [...chords.values()].sort(
        (x, y) =>
          x.a - y.a ||
          Math.max(...y.notes.map(o => o.midi)) - Math.max(...x.notes.map(o => o.midi))
      );
      const rows = [];
      for (const c of list) {
        c.notes.sort((x, y) => x.midi - y.midi);
        let row = rows.find(r => r[r.length - 1].b <= c.a);
        if (!row) {
          row = [];
          rows.push(row);
        }
        row.push(c);
      }
      return rows.map((row, v) => {
        const events = [];
        let cur = 0;
        for (const c of row) {
          if (c.a > cur) {
            const gap = (c.a - cur) / DIV;
            events.push(v === 0 ? { d: gap, notes: [] } : { d: gap, notes: [], skip: true });
          }
          const ev = { d: (c.b - c.a) / DIV, notes: c.notes };
          if (c.acc) ev.acc = true;
          if (c.stac) ev.stac = true;
          events.push(ev);
          cur = c.b;
        }
        if (v === 0 && !isDoubt && cur < sizeT) {
          events.push({ d: (sizeT - cur) / DIV, notes: [] });
        }
        return events;
      });
    };

    const bar = {
      size,
      pulse,
      right: buildHand(piecesByBar[i].right),
      left: buildHand(piecesByBar[i].left),
    };
    if (tempoByBar.has(bNum)) bar.tempo = tempoByBar.get(bNum);
    if (midByBar.has(bNum)) bar.mid = midByBar.get(bNum);
    if (pedalByBar[i].length) bar.pedal = pedalByBar[i];
    bars.push(bar);
  }

  return {
    title: raw.title ?? '',
    by: raw.by ?? '',
    key,
    pickup: raw.pickup ?? (barCount > 1 && ticks(actualSizes[0]) < ticks(actualSizes[1]) ? true : undefined),
    pedal: docPedal,
    bars,
  };
}

function check(doc) {
  const out = [];
  for (let i = 0; i < doc.bars.length; i++) {
    const bar = doc.bars[i];
    const needsT = ticks(bar.size);
    for (const hand of HANDS) {
      const voices = bar[hand];
      for (let v = 0; v < voices.length; v++) {
        const hasT = voiceTicks(voices[v]);
        if (hasT > needsT || (v === 0 && hasT < needsT)) {
          out.push({
            bar: i,
            hand,
            voice: v,
            has: hasT / DIV,
            needs: needsT / DIV,
          });
        }
      }
    }
  }
  return out;
}

function close(doc, raw = {}) {
  const M = globalThis.MusicXML;
  const barSizes = [];
  const barSizeTicks = [];
  const over = {};
  for (let i = 0; i < doc.bars.length; i++) {
    const bar = doc.bars[i];
    const maxT = maxBarTicks(bar);
    barSizeTicks.push(maxT);
    barSizes.push(maxT / DIV);
    if (maxT > ticks(bar.size)) over[i + 1] = bar.size;
  }

  const consumed = new Set();
  const rawNotes = [];

  for (let bi = 0; bi < doc.bars.length; bi++) {
    const bar = doc.bars[bi];
    for (const hand of HANDS) {
      const voices = bar[hand];
      for (let vi = 0; vi < voices.length; vi++) {
        const voice = voices[vi];
        let curT = 0;
        for (let ei = 0; ei < voice.length; ei++) {
          const ev = voice[ei];
          const evT = ticks(ev.d);
          for (let ni = 0; ni < ev.notes.length; ni++) {
            const k = `${bi}:${hand}:${vi}:${ei}:${ni}`;
            if (consumed.has(k)) continue;
            const n = ev.notes[ni];
            let totalT = evT;
            let cb = bi;
            let cv = vi;
            let ce = ei;
            let cn = n;
            let cEndT = curT + evT;

            while (cn.tie) {
              let next = null;
              const cVoice = doc.bars[cb][hand][cv];
              if (ce + 1 < cVoice.length) {
                const nev = cVoice[ce + 1];
                const nni = nev.notes.findIndex(
                  (x, idx) => x.midi === n.midi && !consumed.has(`${cb}:${hand}:${cv}:${ce + 1}:${idx}`)
                );
                if (nni >= 0) {
                  const dT = ticks(nev.d);
                  next = { b: cb, v: cv, e: ce + 1, ni: nni, endT: cEndT + dT, note: nev.notes[nni], dT };
                }
              } else if (cb + 1 < doc.bars.length && cEndT === barSizeTicks[cb]) {
                const nVoices = doc.bars[cb + 1][hand];
                const order = [];
                if (cv < nVoices.length) order.push(cv);
                for (let vv = 0; vv < nVoices.length; vv++) if (vv !== cv) order.push(vv);
                for (const vv of order) {
                  const nv = nVoices[vv];
                  if (nv.length > 0 && !nv[0].skip) {
                    const nni = nv[0].notes.findIndex(
                      (x, idx) => x.midi === n.midi && !consumed.has(`${cb + 1}:${hand}:${vv}:0:${idx}`)
                    );
                    if (nni >= 0) {
                      const dT = ticks(nv[0].d);
                      next = { b: cb + 1, v: vv, e: 0, ni: nni, endT: dT, note: nv[0].notes[nni], dT };
                      break;
                    }
                  }
                }
              }
              if (!next) break;
              consumed.add(`${next.b}:${hand}:${next.v}:${next.e}:${next.ni}`);
              totalT += next.dT;
              cb = next.b;
              cv = next.v;
              ce = next.e;
              cn = next.note;
              cEndT = next.endT;
            }

            const { tie, typed, ...rest } = n;
            const outNote = {
              ...rest,
              hand,
              midi: n.midi,
              bar: bi + 1,
              t: curT / DIV,
              d: totalT / DIV,
            };
            if (typed) outNote.typed = cloneTyped(typed);
            if (ev.acc) outNote.acc = true;
            if (ev.stac) outNote.stac = true;
            rawNotes.push(outNote);
          }
          curT += evT;
        }
      }
    }
  }

  const tempo = [];
  const pulse = [];
  for (let i = 0; i < doc.bars.length; i++) {
    const b = doc.bars[i];
    if (b.tempo !== undefined) tempo.push([i + 1, b.tempo]);
    for (const [bpm, beat] of b.mid || []) if (beat < b.size) tempo.push([i + 1, bpm, beat]);
    if (!pulse.length || pulse[pulse.length - 1][1] !== b.pulse) {
      pulse.push([i + 1, b.pulse]);
    }
  }

  let pedal;
  if (doc.pedal === 'bar') {
    pedal = 'bar';
  } else {
    const spans = [];
    let down = null;
    for (let i = 0; i < doc.bars.length; i++) {
      const marks = doc.bars[i].pedal;
      if (!marks) continue;
      for (const [t, kind] of marks) {
        if (kind === 'start') {
          if (down) spans.push([down[0], down[1], down[0], doc.bars[down[2]].size]);
          down = [i + 1, grid(t), i];
        } else if (kind === 'stop' && down) {
          spans.push([down[0], down[1], i + 1, grid(t)]);
          down = null;
        }
      }
    }
    if (down) spans.push([down[0], down[1], down[0], doc.bars[down[2]].size]);
    if (spans.length) pedal = spans;
  }

  const built = M.build({
    title: doc.title,
    by: doc.by,
    notes: rawNotes,
    bars: barSizes,
    key: doc.key,
    ...(doc.pickup !== undefined ? { pickup: doc.pickup } : {}),
    tempo,
    pedal,
    pulse,
    warnings: Array.isArray(raw.warnings) ? [...raw.warnings] : [],
  });

  const out = { ...raw, ...built };
  if (doc.pickup === undefined) delete out.pickup;
  if (!built.pedal) delete out.pedal;
  if (Object.keys(over).length) out.over = over;
  else delete out.over;

  const doubt = [...new Set(check(doc).map(p => p.bar + 1))].sort((a, b) => a - b);
  if (doubt.length) out.doubt = doubt;
  else delete out.doubt;

  return out;
}

function at(doc, sel) {
  if (!doc || !sel) {
    return { bar: undefined, voice: undefined, event: undefined, note: undefined, t: undefined };
  }
  const bar = doc.bars[sel.bar];
  if (!bar || !HANDS.includes(sel.hand)) {
    return { bar, voice: undefined, event: undefined, note: undefined, t: undefined };
  }
  const voice = sel.voice >= 0 ? bar[sel.hand][sel.voice] : undefined;
  if (!voice) {
    return { bar, voice: undefined, event: undefined, note: undefined, t: undefined };
  }
  const event = sel.event >= 0 ? voice[sel.event] : undefined;
  if (!event) {
    return { bar, voice, event: undefined, note: undefined, t: undefined };
  }
  const t = eventStartTicks(voice, sel.event) / DIV;
  const note = sel.note >= 0 ? event.notes[sel.note] : undefined;
  return { bar, voice, event, note, t };
}

function walk(doc, sel, d) {
  const step = d > 0 ? 1 : d < 0 ? -1 : 0;
  if (!step || !doc || !sel || !HANDS.includes(sel.hand)) return sel;
  const bar = doc.bars[sel.bar];
  if (!bar) return sel;

  const voices = bar[sel.hand];
  if (voices.length > 0 && sel.event >= 0) {
    const voice = voices[sel.voice];
    if (voice) {
      for (let k = sel.event + step; k >= 0 && k < voice.length; k += step) {
        if (!voice[k].skip) {
          return { bar: sel.bar, hand: sel.hand, voice: sel.voice, event: k, note: -1 };
        }
      }
    }
  }

  for (let nb = sel.bar + step; nb >= 0 && nb < doc.bars.length; nb += step) {
    const nVoices = doc.bars[nb][sel.hand];
    if (!nVoices.length) {
      return { bar: nb, hand: sel.hand, voice: 0, event: -1, note: -1 };
    }
    const nv = sel.voice >= 0 && sel.voice < nVoices.length ? sel.voice : 0;
    const nVoice = nVoices[nv];
    if (step > 0) {
      for (let k = 0; k < nVoice.length; k++) {
        if (!nVoice[k].skip) return { bar: nb, hand: sel.hand, voice: nv, event: k, note: -1 };
      }
    } else {
      for (let k = nVoice.length - 1; k >= 0; k--) {
        if (!nVoice[k].skip) return { bar: nb, hand: sel.hand, voice: nv, event: k, note: -1 };
      }
    }
  }

  return sel;
}

/* ---------- shared edit helpers ---------- */

function replaceHand(doc, barIdx, hand, nextVoices, tieBars) {
  const nextBar = { ...doc.bars[barIdx], [hand]: nextVoices };
  const bars = doc.bars.slice();
  bars[barIdx] = nextBar;
  if (tieBars) cleanTies(bars, tieBars);
  return { ...doc, bars };
}

function replaceVoice(doc, barIdx, hand, voiceIdx, nextVoice, tieBars) {
  const voices = doc.bars[barIdx][hand].slice();
  voices[voiceIdx] = nextVoice;
  return replaceHand(doc, barIdx, hand, voices, tieBars);
}

function replaceEvent(doc, sel, nextEvent, tieBars) {
  const voice = doc.bars[sel.bar][sel.hand][sel.voice].slice();
  voice[sel.event] = nextEvent;
  return replaceVoice(doc, sel.bar, sel.hand, sel.voice, voice, tieBars);
}

function targetNoteIndices(event, selNote) {
  if (!event || !event.notes.length) return null;
  if (selNote === -1) return event.notes.map((_, i) => i);
  if (selNote >= 0 && selNote < event.notes.length) return [selNote];
  return null;
}

function trimTrailingSkips(voice, voiceIdx) {
  if (voiceIdx === 0) return voice;
  let end = voice.length;
  while (end > 0 && voice[end - 1].skip) end--;
  return end === voice.length ? voice : voice.slice(0, end);
}

function shrinkRestsAfter(voice, afterIdx, barSizeTicks) {
  let excess = voiceTicks(voice) - barSizeTicks;
  if (excess <= 0) return voice;
  const out = voice.slice(0, afterIdx + 1);
  for (let k = afterIdx + 1; k < voice.length; k++) {
    const ev = voice[k];
    if (excess > 0 && ev.notes.length === 0) {
      const rT = ticks(ev.d);
      if (rT <= excess) {
        excess -= rT;
        continue;
      }
      out.push({ ...ev, d: (rT - excess) / DIV });
      excess = 0;
    } else {
      out.push(ev);
    }
  }
  return out;
}

function placeEvent(doc, sel, newEv, noteSel) {
  const bar = doc.bars[sel.bar];
  const hand = sel.hand;
  const voices = bar[hand];
  const dT = ticks(newEv.d);
  const sizeT = ticks(bar.size);

  if (!voices.length) {
    const v0 = [newEv];
    if (dT < sizeT) v0.push({ d: (sizeT - dT) / DIV, notes: [] });
    const nextDoc = replaceHand(doc, sel.bar, hand, [v0], [sel.bar - 1, sel.bar]);
    return {
      doc: nextDoc,
      sel: { bar: sel.bar, hand, voice: 0, event: 0, note: noteSel },
    };
  }

  const voice = voices[sel.voice];
  const ev = voice && sel.event >= 0 ? voice[sel.event] : undefined;
  if (!ev || ev.skip) return { doc, sel, say: 'Nothing can be added here.' };

  if (ev.notes.length === 0) {
    const rT = ticks(ev.d);
    const before = voice.slice(0, sel.event);
    const after = voice.slice(sel.event + 1);
    let nextVoice;
    if (dT < rT) {
      nextVoice = [...before, newEv, { d: (rT - dT) / DIV, notes: [] }, ...after];
    } else {
      nextVoice = [...before, newEv, ...after];
      if (dT > rT) nextVoice = shrinkRestsAfter(nextVoice, sel.event, sizeT);
    }
    nextVoice = trimTrailingSkips(nextVoice, sel.voice);
    const nextDoc = replaceVoice(doc, sel.bar, hand, sel.voice, nextVoice, [sel.bar - 1, sel.bar]);
    return { doc: nextDoc, sel: { ...sel, event: sel.event, note: noteSel } };
  }

  let nextVoice = [
    ...voice.slice(0, sel.event + 1),
    newEv,
    ...voice.slice(sel.event + 1),
  ];
  nextVoice = shrinkRestsAfter(nextVoice, sel.event + 1, sizeT);
  nextVoice = trimTrailingSkips(nextVoice, sel.voice);
  const nextDoc = replaceVoice(doc, sel.bar, hand, sel.voice, nextVoice, [sel.bar - 1, sel.bar]);
  return { doc: nextDoc, sel: { ...sel, event: sel.event + 1, note: noteSel } };
}

function cleanupVoicesAfterNoteRemoved(voices, voiceIdx, barSizeTicks) {
  const voice = voices[voiceIdx];
  if (voiceIdx > 0 && voice.every(ev => ev.notes.length === 0)) {
    const next = voices.filter((_, i) => i !== voiceIdx);
    return { voices: next, droppedVoice: true };
  }
  if (
    voices.length === 1 &&
    voices[0].every(ev => ev.notes.length === 0) &&
    voiceTicks(voices[0]) === barSizeTicks
  ) {
    return { voices: [], clearedHand: true };
  }
  return { voices };
}

/* ---------- note and event edits ---------- */

function move(doc, sel, steps) {
  const { event } = at(doc, sel);
  const idxs = targetNoteIndices(event, sel.note);
  if (!idxs) return { doc, sel, say: 'Pick a note first.' };
  if (!steps) return { doc, sel };

  const targetSet = new Set(idxs);
  const tagged = event.notes.map((n, i) => {
    if (!targetSet.has(i)) return { n, tracked: false };
    const { midi, typed } = stepByLetters(n.typed, steps, doc.key);
    return { n: { ...editNote(n, { pitch: true }), midi, typed }, tracked: i === sel.note };
  });

  for (const item of tagged) {
    if (item.n.midi < MIN_MIDI) return { doc, sel, say: 'That is below the piano keyboard.' };
    if (item.n.midi > MAX_MIDI) return { doc, sel, say: 'That is above the piano keyboard.' };
  }
  const midis = new Set(tagged.map(x => x.n.midi));
  if (midis.size < tagged.length) {
    return { doc, sel, say: 'Two notes in a chord cannot share a key.' };
  }

  tagged.sort((a, b) => a.n.midi - b.n.midi);
  const nextNotes = tagged.map(x => x.n);
  const nextNoteIdx = sel.note === -1 ? -1 : tagged.findIndex(x => x.tracked);
  const nextDoc = replaceEvent(doc, sel, { ...event, notes: nextNotes }, [sel.bar - 1, sel.bar]);
  return { doc: nextDoc, sel: { ...sel, note: nextNoteIdx } };
}

function sign(doc, sel, alter) {
  if (![-1, 0, 1].includes(alter)) return { doc, sel, say: 'Use flat, natural, or sharp.' };
  const { event } = at(doc, sel);
  const idxs = targetNoteIndices(event, sel.note);
  if (!idxs) return { doc, sel, say: 'Pick a note first.' };

  const targetSet = new Set(idxs);
  const tagged = event.notes.map((n, i) => {
    if (!targetSet.has(i)) return { n, tracked: false };
    const typed = { step: n.typed.step, alter, octave: n.typed.octave };
    const midi = typedToMidi(typed);
    return { n: { ...editNote(n, { pitch: true }), midi, typed }, tracked: i === sel.note };
  });

  for (const item of tagged) {
    if (item.n.midi < MIN_MIDI || item.n.midi > MAX_MIDI) {
      return { doc, sel, say: 'That note is outside the piano keyboard.' };
    }
  }
  const midis = new Set(tagged.map(x => x.n.midi));
  if (midis.size < tagged.length) {
    return { doc, sel, say: 'Two notes in a chord cannot share a key.' };
  }

  tagged.sort((a, b) => a.n.midi - b.n.midi);
  const nextNotes = tagged.map(x => x.n);
  const nextNoteIdx = sel.note === -1 ? -1 : tagged.findIndex(x => x.tracked);
  const nextDoc = replaceEvent(doc, sel, { ...event, notes: nextNotes }, [sel.bar - 1, sel.bar]);
  return { doc: nextDoc, sel: { ...sel, note: nextNoteIdx } };
}

function pitch(doc, sel, midi) {
  if (!Number.isInteger(midi) || midi < MIN_MIDI || midi > MAX_MIDI) {
    return { doc, sel, say: 'Pick a key on the piano.' };
  }
  const { event } = at(doc, sel);
  const idxs = targetNoteIndices(event, sel.note);
  if (!idxs) return { doc, sel, say: 'Pick a note first.' };
  if (idxs.length > 1) {
    return { doc, sel, say: 'Two notes in a chord cannot share a key.' };
  }

  const targetIdx = idxs[0];
  const typed = spellNote(midi, doc.key);
  const tagged = event.notes.map((n, i) => {
    if (i !== targetIdx) return { n, tracked: false };
    return { n: { ...editNote(n, { pitch: true }), midi, typed }, tracked: true };
  });

  const midis = new Set(tagged.map(x => x.n.midi));
  if (midis.size < tagged.length) {
    return { doc, sel, say: 'Two notes in a chord cannot share a key.' };
  }

  tagged.sort((a, b) => a.n.midi - b.n.midi);
  const nextNotes = tagged.map(x => x.n);
  const nextNoteIdx = sel.note === -1 ? -1 : tagged.findIndex(x => x.tracked);
  const nextDoc = replaceEvent(doc, sel, { ...event, notes: nextNotes }, [sel.bar - 1, sel.bar]);
  return { doc: nextDoc, sel: { ...sel, note: nextNoteIdx } };
}

function length(doc, sel, spec) {
  const { bar, voice, event } = at(doc, sel);
  if (!event || event.skip) return { doc, sel, say: 'Pick a note or rest first.' };
  if (
    !spec ||
    !BASES.includes(spec.base) ||
    ![0, 1, 2].includes(spec.dots ?? 0)
  ) {
    return { doc, sel, say: 'Pick a valid note length.' };
  }
  const newD = beats({ base: spec.base, dots: spec.dots ?? 0, triplet: !!spec.triplet });
  if (ticks(newD) <= 0) return { doc, sel, say: 'Pick a valid note length.' };

  const nextEv = {
    ...event,
    d: newD,
    notes: event.notes.map(n => editNote(n)),
  };
  let nextVoice = voice.slice();
  nextVoice[sel.event] = nextEv;
  nextVoice = shrinkRestsAfter(nextVoice, sel.event, ticks(bar.size));
  nextVoice = trimTrailingSkips(nextVoice, sel.voice);

  const nextDoc = replaceVoice(doc, sel.bar, sel.hand, sel.voice, nextVoice, [sel.bar - 1, sel.bar]);
  return { doc: nextDoc, sel };
}

function tie(doc, sel) {
  const { event } = at(doc, sel);
  const idxs = targetNoteIndices(event, sel.note);
  if (!idxs) return { doc, sel, say: 'Pick a note to tie.' };

  const canTie = i =>
    hasTieTargetInBars(doc.bars, sel.bar, sel.hand, sel.voice, sel.event, event.notes[i].midi);

  const anyTied = idxs.some(i => event.notes[i].tie);
  const needOn = idxs.filter(i => !event.notes[i].tie && canTie(i));
  const turnOff = anyTied && needOn.length === 0;

  if (!turnOff && needOn.length === 0) {
    return { doc, sel, say: 'To tie, the next note must be the same key.' };
  }

  const nextNotes = event.notes.map((n, i) => {
    if (!idxs.includes(i)) return n;
    if (turnOff) {
      if (!n.tie) return n;
      return editNote(n, { stripTie: true });
    }
    if (!needOn.includes(i)) return n;
    return { ...editNote(n), tie: true };
  });

  const nextDoc = replaceEvent(doc, sel, { ...event, notes: nextNotes });
  return { doc: nextDoc, sel };
}

function mark(doc, sel, kind) {
  if (kind !== 'acc' && kind !== 'stac') return { doc, sel, say: 'Pick an accent or staccato.' };
  const { event } = at(doc, sel);
  if (!event || event.skip || !event.notes.length) {
    return { doc, sel, say: 'A rest cannot have a mark.' };
  }
  const nextEv = { ...event, notes: event.notes.map(n => editNote(n)) };
  if (nextEv[kind]) delete nextEv[kind];
  else nextEv[kind] = true;
  const nextDoc = replaceEvent(doc, sel, nextEv);
  return { doc: nextDoc, sel };
}

function finger(doc, sel, n) {
  if (!Number.isInteger(n) || n < 0 || n > 5) {
    return { doc, sel, say: 'Pick a finger from 1 to 5.' };
  }
  const { event } = at(doc, sel);
  if (!event || !event.notes.length) return { doc, sel, say: 'Pick a note first.' };

  if (sel.note === -1 && event.notes.length > 1) {
    if (n !== 0) return { doc, sel, say: 'Pick one note of the chord for that finger.' };
    const nextNotes = event.notes.map(note => {
      const out = editNote(note);
      delete out.finger;
      delete out.marked;
      return out;
    });
    const nextDoc = replaceEvent(doc, sel, { ...event, notes: nextNotes });
    return { doc: nextDoc, sel };
  }

  const idx = sel.note === -1 ? 0 : sel.note;
  if (idx < 0 || idx >= event.notes.length) return { doc, sel, say: 'Pick a note first.' };

  const nextNotes = event.notes.map((note, i) => {
    if (i === idx) {
      const out = editNote(note);
      if (n === 0) {
        delete out.finger;
        delete out.marked;
      } else {
        out.finger = n;
        out.marked = true;
      }
      return out;
    }
    if (n !== 0 && note.finger === n) {
      const out = cloneNote(note);
      delete out.finger;
      delete out.marked;
      return out;
    }
    return note;
  });

  const nextDoc = replaceEvent(doc, sel, { ...event, notes: nextNotes });
  return { doc: nextDoc, sel };
}

function addToChord(doc, sel) {
  const { event } = at(doc, sel);
  if (!event || !event.notes.length) return { doc, sel, say: 'Pick a note first.' };
  if (event.notes.length >= 5) {
    return { doc, sel, say: 'A chord can have at most five notes.' };
  }

  const existing = new Set(event.notes.map(n => n.midi));
  const hi = event.notes[event.notes.length - 1];
  const lo = event.notes[0];
  let cand = stepByLetters(hi.typed, 2, doc.key);

  if (cand.midi > MAX_MIDI || cand.midi < MIN_MIDI || existing.has(cand.midi)) {
    cand = stepByLetters(lo.typed, -1, doc.key);
    if (cand.midi < MIN_MIDI || cand.midi > MAX_MIDI || existing.has(cand.midi)) {
      cand = stepByLetters(lo.typed, -2, doc.key);
    }
  }
  if (cand.midi < MIN_MIDI || cand.midi > MAX_MIDI || existing.has(cand.midi)) {
    return { doc, sel, say: 'There is no room for another note.' };
  }

  const added = { midi: cand.midi, typed: cand.typed };
  const nextNotes = [...event.notes, added].sort((a, b) => a.midi - b.midi);
  const newIdx = nextNotes.indexOf(added);
  const nextDoc = replaceEvent(doc, sel, { ...event, notes: nextNotes });
  return { doc: nextDoc, sel: { ...sel, note: newIdx } };
}

function insert(doc, sel, opts) {
  if (!doc || !sel || !HANDS.includes(sel.hand) || !doc.bars[sel.bar]) {
    return { doc, sel, say: 'Pick a bar first.' };
  }
  const d = opts?.d;
  const dT = typeof d === 'number' && Number.isFinite(d) ? ticks(d) : 0;
  if (dT <= 0) return { doc, sel, say: 'Pick a length to insert.' };
  const cleanD = dT / DIV;
  const isRest = !!opts.rest;

  const bar = doc.bars[sel.bar];
  const voices = bar[sel.hand];

  if (!voices.length) {
    const newEv = isRest
      ? { d: cleanD, notes: [] }
      : { d: cleanD, notes: [defaultPitch(sel.hand, doc.key)] };
    return placeEvent(doc, sel, newEv, isRest ? -1 : 0);
  }

  const { voice, event } = at(doc, sel);
  if (!event || event.skip) return { doc, sel, say: 'Nothing can be inserted here.' };

  let newEv;
  if (isRest) {
    newEv = { d: cleanD, notes: [] };
  } else if (event.notes.length > 0) {
    const src = sel.note >= 0 && sel.note < event.notes.length
      ? event.notes[sel.note]
      : event.notes[event.notes.length - 1];
    newEv = { d: cleanD, notes: [{ midi: src.midi, typed: cloneTyped(src.typed) }] };
  } else {
    let ref = null;
    for (let k = sel.event - 1; k >= 0; k--) {
      if (voice[k].notes.length) {
        ref = voice[k].notes[voice[k].notes.length - 1];
        break;
      }
    }
    if (!ref) {
      for (let k = sel.event + 1; k < voice.length; k++) {
        if (voice[k].notes.length) {
          ref = voice[k].notes[voice[k].notes.length - 1];
          break;
        }
      }
    }
    const note = ref
      ? { midi: ref.midi, typed: cloneTyped(ref.typed) }
      : defaultPitch(sel.hand, doc.key);
    newEv = { d: cleanD, notes: [note] };
  }

  return placeEvent(doc, sel, newEv, isRest ? -1 : 0);
}

function remove(doc, sel) {
  const { bar, voice, event } = at(doc, sel);
  if (!event || event.skip) return { doc, sel, say: 'Nothing to remove here.' };
  const sizeT = ticks(bar.size);
  const hand = sel.hand;

  // Remove one note from a multi-note chord
  if (event.notes.length > 1 && sel.note >= 0 && sel.note < event.notes.length) {
    const nextNotes = event.notes.filter((_, i) => i !== sel.note);
    const nextNote = Math.min(sel.note, nextNotes.length - 1);
    const nextDoc = replaceEvent(doc, sel, { ...event, notes: nextNotes }, [sel.bar - 1, sel.bar]);
    return { doc: nextDoc, sel: { ...sel, note: nextNote } };
  }

  // Last note (or whole chord when sel.note === -1) becomes a rest of the same length
  if (event.notes.length > 0) {
    const nextVoice = voice.slice();
    nextVoice[sel.event] = { d: event.d, notes: [] };
    const voices = bar[hand].slice();
    voices[sel.voice] = nextVoice;
    const cleaned = cleanupVoicesAfterNoteRemoved(voices, sel.voice, sizeT);
    const nextDoc = replaceHand(doc, sel.bar, hand, cleaned.voices, [sel.bar - 1, sel.bar]);
    if (cleaned.clearedHand) {
      return { doc: nextDoc, sel: { bar: sel.bar, hand, voice: 0, event: -1, note: -1 } };
    }
    if (cleaned.droppedVoice) {
      const hasV0 = cleaned.voices.length > 0 && cleaned.voices[0].length > 0;
      return { doc: nextDoc, sel: { bar: sel.bar, hand, voice: 0, event: hasV0 ? 0 : -1, note: -1 } };
    }
    return { doc: nextDoc, sel: { ...sel, note: -1 } };
  }

  // Remove a rest: later events move up
  let nextVoice = voice.filter((_, i) => i !== sel.event);
  nextVoice = trimTrailingSkips(nextVoice, sel.voice);
  let voices = bar[hand].slice();

  if (nextVoice.length === 0) {
    if (sel.voice > 0) {
      voices = voices.filter((_, i) => i !== sel.voice);
      const nextDoc = replaceHand(doc, sel.bar, hand, voices, [sel.bar - 1, sel.bar]);
      const hasV0 = voices.length > 0 && voices[0].length > 0;
      return { doc: nextDoc, sel: { bar: sel.bar, hand, voice: 0, event: hasV0 ? 0 : -1, note: -1 } };
    }
    if (voices.length > 1) {
      voices = voices.slice(1);
      voices[0] = voices[0].map(ev => (ev.skip ? { d: ev.d, notes: [] } : ev));
      const nextDoc = replaceHand(doc, sel.bar, hand, voices, [sel.bar - 1, sel.bar]);
      return { doc: nextDoc, sel: { bar: sel.bar, hand, voice: 0, event: 0, note: -1 } };
    }
    const nextDoc = replaceHand(doc, sel.bar, hand, [], [sel.bar - 1, sel.bar]);
    return { doc: nextDoc, sel: { bar: sel.bar, hand, voice: 0, event: -1, note: -1 } };
  }

  voices[sel.voice] = nextVoice;
  const cleaned = cleanupVoicesAfterNoteRemoved(voices, sel.voice, sizeT);
  const nextDoc = replaceHand(doc, sel.bar, hand, cleaned.voices, [sel.bar - 1, sel.bar]);
  if (cleaned.clearedHand) {
    return { doc: nextDoc, sel: { bar: sel.bar, hand, voice: 0, event: -1, note: -1 } };
  }
  if (cleaned.droppedVoice) {
    const hasV0 = cleaned.voices.length > 0 && cleaned.voices[0].length > 0;
    return { doc: nextDoc, sel: { bar: sel.bar, hand, voice: 0, event: hasV0 ? 0 : -1, note: -1 } };
  }

  let nextEvIdx = Math.min(sel.event, nextVoice.length - 1);
  if (nextVoice[nextEvIdx].skip) {
    let found = -1;
    for (let k = nextEvIdx; k < nextVoice.length; k++) if (!nextVoice[k].skip) { found = k; break; }
    if (found < 0) {
      for (let k = nextEvIdx - 1; k >= 0; k--) if (!nextVoice[k].skip) { found = k; break; }
    }
    nextEvIdx = found;
  }
  return { doc: nextDoc, sel: { ...sel, event: nextEvIdx, note: -1 } };
}

function shift(doc, sel, d) {
  const step = d > 0 ? 1 : d < 0 ? -1 : 0;
  if (!step) return { doc, sel, say: 'Pick a direction to move.' };
  const { voice, event } = at(doc, sel);
  if (!event || event.skip) return { doc, sel, say: 'Nothing to move here.' };
  const other = sel.event + step;
  if (other < 0 || other >= voice.length || voice[other].skip) {
    return {
      doc,
      sel,
      say: step < 0 ? 'This is already first in the bar.' : 'This is already last in the bar.',
    };
  }
  const nextVoice = voice.slice();
  const movedEv = event.notes.length
    ? { ...event, notes: event.notes.map(n => editNote(n)) }
    : event;
  nextVoice[sel.event] = voice[other];
  nextVoice[other] = movedEv;
  const nextDoc = replaceVoice(doc, sel.bar, sel.hand, sel.voice, nextVoice, [sel.bar - 1, sel.bar]);
  return { doc: nextDoc, sel: { ...sel, event: other } };
}

function otherHand(doc, sel) {
  const { bar, voice, event } = at(doc, sel);
  if (!event || event.skip || !event.notes.length) {
    return { doc, sel, say: 'Pick a note to move to the other hand.' };
  }
  const fromHand = sel.hand;
  const toHand = fromHand === 'right' ? 'left' : 'right';
  const movingAll = sel.note === -1 || event.notes.length === 1;
  if (!movingAll && (sel.note < 0 || sel.note >= event.notes.length)) {
    return { doc, sel, say: 'Pick a note to move to the other hand.' };
  }

  const evStartT = eventStartTicks(voice, sel.event);
  const evDurT = ticks(event.d);
  const evEndT = evStartT + evDurT;
  const sizeT = ticks(bar.size);

  const movingNotes = (movingAll ? event.notes : [event.notes[sel.note]]).map(n =>
    editNote(n, { pitch: true, stripTie: true })
  );
  const newEv = { d: event.d, notes: movingNotes };
  if (movingAll && event.acc) newEv.acc = true;
  if (movingAll && event.stac) newEv.stac = true;

  const toVoices = bar[toHand];
  let nextToVoices = null;
  let nextSel = null;

  if (!toVoices.length) {
    const v0 = [];
    if (evStartT > 0) v0.push({ d: evStartT / DIV, notes: [] });
    const evIdx = v0.length;
    v0.push(newEv);
    if (evEndT < sizeT) v0.push({ d: (sizeT - evEndT) / DIV, notes: [] });
    nextToVoices = [v0];
    nextSel = {
      bar: sel.bar,
      hand: toHand,
      voice: 0,
      event: evIdx,
      note: movingAll && movingNotes.length > 1 ? -1 : 0,
    };
  }

  // 1. Join an event with the same start and length
  if (!nextToVoices) {
    for (let v = 0; v < toVoices.length && !nextToVoices; v++) {
      const tv = toVoices[v];
      let cur = 0;
      for (let e = 0; e < tv.length; e++) {
        const te = tv[e];
        const td = ticks(te.d);
        if (te.notes.length > 0 && cur === evStartT && td === evDurT) {
          const dup = movingNotes.some(m => te.notes.some(x => x.midi === m.midi));
          if (dup) return { doc, sel, say: 'The other hand already has that note there.' };
          if (te.notes.length + movingNotes.length > 5) return { doc, sel, say: 'A chord can have at most five notes.' };
          const merged = [...te.notes, ...movingNotes].sort((a, b) => a.midi - b.midi);
          const mergedEv = { ...te, notes: merged };
          if (newEv.acc) mergedEv.acc = true;
          if (newEv.stac) mergedEv.stac = true;
          const nextV = tv.slice();
          nextV[e] = mergedEv;
          nextToVoices = toVoices.slice();
          nextToVoices[v] = nextV;
          nextSel = {
            bar: sel.bar,
            hand: toHand,
            voice: v,
            event: e,
            note: movingAll ? -1 : merged.indexOf(movingNotes[0]),
          };
          break;
        }
        cur += td;
      }
    }
  }

  // 2. Take that part of a rest
  if (!nextToVoices) {
    for (let v = 0; v < toVoices.length && !nextToVoices; v++) {
      const tv = toVoices[v];
      let cur = 0;
      const spans = tv.map(te => {
        const s = cur;
        cur += ticks(te.d);
        return [s, cur];
      });
      let first = -1;
      let last = -1;
      for (let k = 0; k < spans.length; k++) {
        if (spans[k][1] > evStartT && spans[k][0] < evEndT) {
          if (first === -1) first = k;
          last = k;
        }
      }
      if (first !== -1 && spans[first][0] <= evStartT && spans[last][1] >= evEndT) {
        let allRests = true;
        for (let k = first; k <= last; k++) {
          if (tv[k].notes.length > 0) {
            allRests = false;
            break;
          }
        }
        if (allRests) {
          const before = tv.slice(0, first);
          const after = tv.slice(last + 1);
          const mid = [];
          const lead = evStartT - spans[first][0];
          if (lead > 0) {
            mid.push(v > 0 ? { d: lead / DIV, notes: [], skip: true } : { d: lead / DIV, notes: [] });
          }
          const evIdx = before.length + mid.length;
          mid.push(newEv);
          const trail = spans[last][1] - evEndT;
          if (trail > 0 && (v === 0 || after.length > 0)) {
            mid.push(v > 0 ? { d: trail / DIV, notes: [], skip: true } : { d: trail / DIV, notes: [] });
          }
          nextToVoices = toVoices.slice();
          nextToVoices[v] = [...before, ...mid, ...after];
          nextSel = {
            bar: sel.bar,
            hand: toHand,
            voice: v,
            event: evIdx,
            note: movingAll && movingNotes.length > 1 ? -1 : 0,
          };
        }
      }
    }
  }

  // 3. Start a new voice
  if (!nextToVoices) {
    const nv = [];
    if (evStartT > 0) nv.push({ d: evStartT / DIV, notes: [], skip: true });
    const evIdx = nv.length;
    nv.push(newEv);
    nextToVoices = [...toVoices, nv];
    nextSel = {
      bar: sel.bar,
      hand: toHand,
      voice: toVoices.length,
      event: evIdx,
      note: movingAll && movingNotes.length > 1 ? -1 : 0,
    };
  }

  // Update source hand as in remove
  let nextFromVoices;
  if (!movingAll) {
    const nextNotes = event.notes.filter((_, i) => i !== sel.note);
    const nextFromVoice = voice.slice();
    nextFromVoice[sel.event] = { ...event, notes: nextNotes };
    nextFromVoices = bar[fromHand].slice();
    nextFromVoices[sel.voice] = nextFromVoice;
  } else {
    const nextFromVoice = voice.slice();
    nextFromVoice[sel.event] = { d: event.d, notes: [] };
    const voices = bar[fromHand].slice();
    voices[sel.voice] = nextFromVoice;
    nextFromVoices = cleanupVoicesAfterNoteRemoved(voices, sel.voice, sizeT).voices;
  }

  const nextBar = { ...bar, [fromHand]: nextFromVoices, [toHand]: nextToVoices };
  const bars = doc.bars.slice();
  bars[sel.bar] = nextBar;
  cleanTies(bars, [sel.bar - 1, sel.bar]);
  return { doc: { ...doc, bars }, sel: nextSel };
}

function copy(doc, sel) {
  const { event } = at(doc, sel);
  if (!event || event.skip) return null;
  return cloneEvent(event);
}

function paste(doc, sel, event) {
  if (!doc || !sel || !HANDS.includes(sel.hand) || !doc.bars[sel.bar]) {
    return { doc, sel, say: 'Pick a bar first.' };
  }
  if (!event || event.skip || !Array.isArray(event.notes)) {
    return { doc, sel, say: 'Nothing to paste.' };
  }
  const dT = typeof event.d === 'number' && Number.isFinite(event.d) ? ticks(event.d) : 0;
  if (dT <= 0) return { doc, sel, say: 'Nothing to paste.' };

  const notes = [];
  const seen = new Set();
  for (const n of event.notes) {
    if (!Number.isInteger(n.midi) || n.midi < MIN_MIDI || n.midi > MAX_MIDI) {
      return { doc, sel, say: 'That note is outside the piano keyboard.' };
    }
    if (seen.has(n.midi)) continue;
    seen.add(n.midi);
    const typed = n.typed && typedToMidi(n.typed) === n.midi
      ? cloneTyped(n.typed)
      : spellNote(n.midi, doc.key);
    const copyNote = editNote({ ...n, typed }, { stripTie: true });
    notes.push(copyNote);
  }
  notes.sort((a, b) => a.midi - b.midi);

  const newEv = { d: dT / DIV, notes };
  if (notes.length && event.acc) newEv.acc = true;
  if (notes.length && event.stac) newEv.stac = true;

  const noteSel = notes.length === 1 ? 0 : -1;
  return placeEvent(doc, sel, newEv, noteSel);
}

function accept(doc, sel) {
  const { event } = at(doc, sel);
  const idxs = targetNoteIndices(event, sel.note);
  if (!idxs) return { doc, sel, say: 'Pick a note first.' };
  if (!idxs.some(i => event.notes[i].unsure)) return { doc, sel };

  const targetSet = new Set(idxs);
  const nextNotes = event.notes.map((n, i) => {
    if (!targetSet.has(i) || !n.unsure) return n;
    const out = cloneNote(n);
    delete out.unsure;
    return out;
  });
  const nextDoc = replaceEvent(doc, sel, { ...event, notes: nextNotes });
  return { doc: nextDoc, sel };
}

function fill(doc, sel) {
  if (!doc || !sel || !HANDS.includes(sel.hand) || !doc.bars[sel.bar]) {
    return { doc, sel, say: 'Pick a bar first.' };
  }
  const bar = doc.bars[sel.bar];
  const voices = bar[sel.hand];
  if (!voices.length) return { doc, sel, say: 'This bar is already full.' };
  const v0 = voices[0];
  const hasT = voiceTicks(v0);
  const needsT = ticks(bar.size);
  if (hasT >= needsT) return { doc, sel, say: 'This bar is already full.' };
  const nextV0 = [...v0, { d: (needsT - hasT) / DIV, notes: [] }];
  const nextDoc = replaceVoice(doc, sel.bar, sel.hand, 0, nextV0, [sel.bar]);
  return { doc: nextDoc, sel };
}

/* ---------- bar edits ---------- */

function addBar(doc, i) {
  if (!Number.isInteger(i) || i < 0 || i >= doc.bars.length) {
    return { doc, sel: barSel(doc, 0), say: 'Pick a bar first.' };
  }
  const ref = !i && doc.pickup && doc.bars.length > 1 ? doc.bars[1] : doc.bars[i]; // a bar after a short first bar is a whole one
  const empty = { size: ref.size, pulse: ref.pulse, right: [], left: [] };
  const bars = [...doc.bars.slice(0, i + 1), empty, ...doc.bars.slice(i + 1)];
  cleanTies(bars, [i]);
  const nextDoc = { ...doc, bars };
  return { doc: nextDoc, sel: barSel(nextDoc, i + 1) };
}

function removeBars(doc, from, to) {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    to < from ||
    to >= doc.bars.length
  ) {
    return { doc, sel: barSel(doc, 0), say: 'Pick valid bars to remove.' };
  }
  if (from === 0 && to === doc.bars.length - 1) {
    return { doc, sel: barSel(doc, 0), say: 'You cannot remove the only bar.' };
  }

  let movedTempo;
  for (let k = from; k <= to; k++) {
    if (doc.bars[k].tempo !== undefined) movedTempo = doc.bars[k].tempo;
  }

  const after = doc.bars.slice(to + 1);
  if (movedTempo !== undefined && after.length > 0 && after[0].tempo === undefined) {
    after[0] = { ...after[0], tempo: movedTempo };
  }

  const bars = [...doc.bars.slice(0, from), ...after];
  if (from > 0) cleanTies(bars, [from - 1]);
  fixPedals(bars);

  const nextDoc = { ...doc, bars };
  if (from === 0 && doc.pickup) nextDoc.pickup = false;
  return { doc: nextDoc, sel: barSel(nextDoc, Math.min(from, bars.length - 1)) };
}

function copyBars(doc, from, to) {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    to < from ||
    to >= doc.bars.length
  ) {
    return [];
  }
  return doc.bars.slice(from, to + 1).map(b => cloneBar(b));
}

function pasteBars(doc, i, bars) {
  if (!Number.isInteger(i) || i < 0 || i >= doc.bars.length) {
    return { doc, sel: barSel(doc, 0), say: 'Pick a bar first.' };
  }
  if (!Array.isArray(bars) || !bars.length) {
    return { doc, sel: barSel(doc, i), say: 'Nothing to paste.' };
  }
  const inserted = bars.map(b => cloneBar(b, { dropTempo: true }));
  const nextBars = [...doc.bars.slice(0, i + 1), ...inserted, ...doc.bars.slice(i + 1)];
  const tieCheck = [i];
  for (let k = 0; k < inserted.length; k++) tieCheck.push(i + 1 + k);
  cleanTies(nextBars, tieCheck);
  fixPedals(nextBars);

  const nextDoc = { ...doc, bars: nextBars };
  return { doc: nextDoc, sel: barSel(nextDoc, i + 1) };
}

function repeatBars(doc, from, to) {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    to < from ||
    to >= doc.bars.length
  ) {
    return { doc, sel: barSel(doc, 0), say: 'Pick valid bars to repeat.' };
  }
  return pasteBars(doc, to, copyBars(doc, from, to));
}

/* ---------- song edits ---------- */

function setTime(doc, i, size, pulse) {
  if (!Number.isInteger(i) || i < 0 || i >= doc.bars.length) {
    return { doc, sel: barSel(doc, 0), say: 'Pick a bar first.' };
  }
  if (
    typeof size !== 'number' ||
    !Number.isFinite(size) ||
    ticks(size) <= 0 ||
    typeof pulse !== 'number' ||
    !Number.isFinite(pulse) ||
    ticks(pulse) <= 0
  ) {
    return { doc, sel: barSel(doc, i), say: 'Pick a valid time signature.' };
  }

  const newSize = grid(size);
  const newPulse = grid(pulse);
  const isPickup =
    doc.pickup === true ||
    (doc.pickup !== false &&
      doc.bars.length > 1 &&
      ticks(doc.bars[0].size) < ticks(doc.bars[1].size));

  const bars = doc.bars.slice();
  const changed = [];

  if (i === 0 && isPickup) {
    if (ticks(bars[0].pulse) !== ticks(newPulse)) {
      bars[0] = { ...bars[0], pulse: newPulse };
      changed.push(0);
    }
    if (bars.length > 1) {
      const oldSizeT = ticks(bars[1].size);
      const oldPulseT = ticks(bars[1].pulse);
      for (let k = 1; k < bars.length; k++) {
        if (ticks(bars[k].size) !== oldSizeT || ticks(bars[k].pulse) !== oldPulseT) break;
        if (ticks(bars[k].size) !== ticks(newSize) || ticks(bars[k].pulse) !== ticks(newPulse)) {
          bars[k] = { ...bars[k], size: newSize, pulse: newPulse };
          changed.push(k);
        }
      }
    }
  } else {
    const oldSizeT = ticks(bars[i].size);
    const oldPulseT = ticks(bars[i].pulse);
    for (let k = i; k < bars.length; k++) {
      if (ticks(bars[k].size) !== oldSizeT || ticks(bars[k].pulse) !== oldPulseT) break;
      if (ticks(bars[k].size) !== ticks(newSize) || ticks(bars[k].pulse) !== ticks(newPulse)) {
        bars[k] = { ...bars[k], size: newSize, pulse: newPulse };
        changed.push(k);
      }
    }
  }

  if (!changed.length) return { doc, sel: barSel(doc, i) };
  // Pedal marks after the new end of a bar move to its end; a press there would have no length left.
  let cut = false;
  for (const k of changed) {
    const { pedal, size: end } = bars[k];
    if (!pedal || !pedal.some(m => m[0] > end)) continue;
    cut = true;
    const next = pedal.map(([t, kind]) => [Math.min(t, end), kind]);
    bars[k] = { ...bars[k], pedal: next.filter(([t, kind], j) => !(t === end && (kind === 'start' && next[j + 1]?.[1] === 'stop' || kind === 'stop' && next[j - 1]?.[1] === 'start' && next[j - 1][0] === end))) };
    const last = bars[k].pedal.at(-1);
    if (last?.[1] === 'start' && last[0] === end) { // held into the next bar: it is pressed there instead
      bars[k].pedal.pop();
      if (bars[k + 1]) bars[k + 1] = { ...bars[k + 1], pedal: [[0, 'start'], ...(bars[k + 1].pedal || [])].filter((m, j, l) => !(m[0] === 0 && (m[1] === 'start' && l[j + 1]?.[1] === 'stop' && l[j + 1][0] === 0 || m[1] === 'stop' && l[j - 1]?.[1] === 'start'))) };
    }
    if (!bars[k].pedal.length) delete bars[k].pedal;
  }
  if (cut) fixPedals(bars);
  cleanTies(bars, changed);
  const nextDoc = { ...doc, bars };
  if (isPickup && bars.length > 1 && ticks(bars[0].size) >= ticks(bars[1].size)) nextDoc.pickup = false;
  return { doc: nextDoc, sel: barSel(nextDoc, i) };
}

function setKey(doc, fifths, follow) {
  if (!Number.isInteger(fifths) || fifths < -7 || fifths > 7) {
    return { doc, sel: barSel(doc, 0), say: 'Pick a key from 7 flats to 7 sharps.' };
  }
  const L = globalThis.Lesson;
  const oldKey = doc.key;
  const newScale = L.scale(fifths);
  const bars = doc.bars.slice();
  const changedBars = [];

  for (let bi = 0; bi < bars.length; bi++) {
    const bar = bars[bi];
    let barChanged = false;
    let nextBar = bar;

    for (const hand of HANDS) {
      const voices = bar[hand];
      let handChanged = false;
      let nextVoices = voices;

      for (let vi = 0; vi < voices.length; vi++) {
        const voice = voices[vi];
        let voiceChanged = false;
        let nextVoice = voice;

        for (let ei = 0; ei < voice.length; ei++) {
          const ev = voice[ei];
          if (!ev.notes.length) continue;
          let evChanged = false;
          let nextNotes = ev.notes;

          if (follow) {
            const mapped = ev.notes.map(n => {
              const usualOld = keyAlter(n.typed.step, oldKey);
              if (n.typed.alter !== usualOld) return n;
              const usualNew = keyAlter(n.typed.step, fifths);
              if (usualNew === n.typed.alter) return n;
              const typed = { step: n.typed.step, alter: usualNew, octave: n.typed.octave };
              const midi = typedToMidi(typed);
              evChanged = true;
              return { ...n, midi, typed };
            });
            if (evChanged) {
              for (const n of mapped) {
                if (n.midi < MIN_MIDI || n.midi > MAX_MIDI) {
                  return { doc, sel: barSel(doc, 0), say: 'That key moves a note outside the piano keyboard.' };
                }
              }
              const midis = new Set(mapped.map(n => n.midi));
              if (midis.size < mapped.length) {
                return { doc, sel: barSel(doc, 0), say: 'That key makes two notes in a chord the same.' };
              }
              nextNotes = mapped.sort((a, b) => a.midi - b.midi);
            }
          } else {
            const mapped = ev.notes.map(n => {
              const typed = L.spell(n.midi, fifths, newScale);
              if (
                typed.step === n.typed.step &&
                typed.alter === n.typed.alter &&
                typed.octave === n.typed.octave
              ) {
                return n;
              }
              evChanged = true;
              return { ...n, typed };
            });
            if (evChanged) nextNotes = mapped;
          }

          if (evChanged) {
            if (!voiceChanged) {
              nextVoice = voice.slice();
              voiceChanged = true;
            }
            nextVoice[ei] = { ...ev, notes: nextNotes };
          }
        }

        if (voiceChanged) {
          if (!handChanged) {
            nextVoices = voices.slice();
            handChanged = true;
          }
          nextVoices[vi] = nextVoice;
        }
      }

      if (handChanged) {
        if (!barChanged) {
          nextBar = { ...bar };
          barChanged = true;
        }
        nextBar[hand] = nextVoices;
      }
    }

    if (barChanged) {
      bars[bi] = nextBar;
      changedBars.push(bi);
    }
  }

  if (follow && changedBars.length) {
    const tieCheck = [];
    for (const bi of changedBars) {
      tieCheck.push(bi - 1, bi);
    }
    cleanTies(bars, tieCheck);
  }

  if (fifths === oldKey && !changedBars.length) {
    return { doc, sel: barSel(doc, 0) };
  }
  const nextDoc = { ...doc, key: fifths, bars };
  return { doc: nextDoc, sel: barSel(nextDoc, 0) };
}

function setTempo(doc, i, bpm) {
  if (!Number.isInteger(i) || i < 0 || i >= doc.bars.length) {
    return { doc, sel: barSel(doc, 0), say: 'Pick a bar first.' };
  }
  if (bpm === null) {
    if (i === 0) return { doc, sel: barSel(doc, 0), say: 'The first bar needs a speed.' };
    if (doc.bars[i].tempo === undefined) {
      return { doc, sel: barSel(doc, i), say: 'The speed doesn’t change in this bar.' };
    }
    const { tempo, ...rest } = doc.bars[i];
    const bars = doc.bars.slice();
    bars[i] = rest;
    const nextDoc = { ...doc, bars };
    return { doc: nextDoc, sel: barSel(nextDoc, i) };
  }
  if (typeof bpm !== 'number' || !Number.isFinite(bpm) || bpm < 20 || bpm > 300) {
    return { doc, sel: barSel(doc, i), say: 'The speed must be between 20 and 300.' };
  }
  if (doc.bars[i].tempo === bpm) return { doc, sel: barSel(doc, i) };
  const bars = doc.bars.slice();
  bars[i] = { ...doc.bars[i], tempo: bpm };
  const nextDoc = { ...doc, bars };
  return { doc: nextDoc, sel: barSel(nextDoc, i) };
}

function setText(doc, fields) {
  if (!fields || typeof fields !== 'object') return { doc, sel: barSel(doc, 0) };
  const title = fields.title !== undefined ? String(fields.title) : doc.title;
  const by = fields.by !== undefined ? String(fields.by) : doc.by;
  if (title === doc.title && by === doc.by) return { doc, sel: barSel(doc, 0) };
  const nextDoc = { ...doc, title, by };
  return { doc: nextDoc, sel: barSel(nextDoc, 0) };
}

/* ---------- undo history ---------- */

function history(doc, limit = 200) {
  const past = [];
  const future = [];
  let cur = { doc, sel: null };

  return {
    get now() {
      return cur.doc;
    },
    get sel() {
      return cur.sel;
    },
    set sel(v) {
      cur = { doc: cur.doc, sel: v };
    },
    get canUndo() {
      return past.length > 0;
    },
    get canRedo() {
      return future.length > 0;
    },
    did({ doc: nextDoc, sel: nextSel }) {
      if (nextDoc === cur.doc) return { doc: cur.doc, sel: cur.sel };
      past.push(cur);
      if (past.length > limit) past.shift();
      cur = { doc: nextDoc, sel: nextSel };
      future.length = 0;
      return { doc: cur.doc, sel: cur.sel };
    },
    undo() {
      if (!past.length) return { doc: cur.doc, sel: cur.sel };
      future.push(cur);
      cur = past.pop();
      return { doc: cur.doc, sel: cur.sel };
    },
    redo() {
      if (!future.length) return { doc: cur.doc, sel: cur.sel };
      past.push(cur);
      cur = future.pop();
      return { doc: cur.doc, sel: cur.sel };
    },
  };
}

globalThis.ScoreEdit = {
  open,
  close,
  check,
  at,
  lengthOf,
  beats,
  walk,
  move,
  sign,
  pitch,
  length,
  tie,
  mark,
  finger,
  addToChord,
  insert,
  remove,
  shift,
  otherHand,
  copy,
  paste,
  accept,
  addBar,
  removeBars,
  copyBars,
  pasteBars,
  repeatBars,
  fill,
  setTime,
  setKey,
  setTempo,
  setText,
  history,
};
}
