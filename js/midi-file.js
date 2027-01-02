// Reads a Standard MIDI File (.mid) into a raw song ready for Fingering.finish and Lesson.compile.
{
const ERR = {
  not: 'This is not a MIDI file.',
  empty: 'This MIDI file has no piano notes in it.',
  drums: 'This MIDI file only has drums, with no piano notes.',
  smpte: 'This MIDI file uses film timing (SMPTE), which is not supported.',
  cut: 'This MIDI file is cut short or damaged.',
  long: 'This MIDI file is too long for one song.',
};
const NO_BEAT_WARN = 'This file has no beat, so the bars are a guess.';
const HAND_RE = {
  right: /\b(right|rh|r\.h\.?|treble|soprano|melody)\b|right\s*hand/i,
  left: /\b(left|lh|l\.h\.?|bass|accomp\w*)\b|left\s*hand/i,
};
const PIANO_NAME_RE = /piano|klavier|keyboard|grand|upright|harpsichord|clavi/i;
const GENERIC_NAME_RE = /^(?:track\s*\d*|midi\s*\d*|untitled|piano|keyboard|right|left|rh|lh|right\s*hand|left\s*hand|treble|bass)$/i;

const grid = t => Math.round(t * 960) / 960;
const u16 = (b, p) => (b[p] << 8) | b[p + 1];
const u32 = (b, p) => ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0;
const ascii = (b, p, n) => String.fromCharCode(...b.subarray(p, p + n));
const decodeText = bytes => {
  try { return new TextDecoder('utf-8', { fatal: false }).decode(bytes).replace(/\0/g, '').trim(); }
  catch { return String.fromCharCode(...bytes).replace(/\0/g, '').trim(); }
};
function readVlq(b, st) {
  let v = 0;
  for (let i = 0; i < 4; i++) {
    if (st.p >= st.end) throw new Error(ERR.cut);
    const x = b[st.p++];
    v = (v << 7) | (x & 0x7f);
    if (!(x & 0x80)) return v;
  }
  throw new Error(ERR.cut);
}

/* ---------- binary SMF parser ---------- */
function parseTrack(b, start, end, trackIndex) {
  const st = { p: start, end };
  const notes = [], tempos = [], timeSigs = [], keySigs = [], pedals = [];
  const open = new Map(), programs = new Map();
  let tick = 0, running = 0, name = '', inst = '', drumCount = 0;

  const closeAllOn = ch => {
    for (const [k, list] of open) {
      if ((k >> 7) !== ch) continue;
      for (const n of list) { n.endTick = tick; notes.push(n); }
      open.delete(k);
    }
  };

  while (st.p < end) {
    tick += readVlq(b, st);
    if (st.p >= end) throw new Error(ERR.cut);
    let status;
    if (b[st.p] >= 0x80) {
      status = b[st.p++];
      running = status < 0xf0 ? status : 0; // SysEx, system common and meta events clear running status
    } else {
      if (!running) throw new Error(ERR.cut);
      status = running;
    }

    if (status === 0xff) {
      if (st.p >= end) throw new Error(ERR.cut);
      const type = b[st.p++], len = readVlq(b, st);
      if (st.p + len > end) throw new Error(ERR.cut);
      const data = b.subarray(st.p, st.p + len);
      st.p += len;
      if (type === 0x2f) break; // End of Track
      if (type === 0x03 && !name) name = decodeText(data);
      else if (type === 0x04 && !inst) inst = decodeText(data);
      else if (type === 0x51 && len === 3) {
        const us = (data[0] << 16) | (data[1] << 8) | data[2];
        if (us > 0) tempos.push({ tick, us });
      } else if (type === 0x58 && len >= 2) {
        const num = data[0], dd = data[1];
        if (num > 0 && dd <= 7) timeSigs.push({ tick, num, den: 1 << dd });
      } else if (type === 0x59 && len >= 2) {
        const sf = data[0] > 127 ? data[0] - 256 : data[0];
        if (sf >= -7 && sf <= 7) keySigs.push({ tick, sf, mi: data[1] });
      }
      continue;
    }

    if (status === 0xf0 || status === 0xf7) {
      const len = readVlq(b, st);
      if (st.p + len > end) throw new Error(ERR.cut);
      st.p += len;
      continue;
    }

    if (status >= 0xf1) {
      const skip = status === 0xf2 ? 2 : status === 0xf1 || status === 0xf3 ? 1 : 0;
      if (st.p + skip > end) throw new Error(ERR.cut);
      st.p += skip;
      continue;
    }

    const hi = status & 0xf0, ch = status & 0x0f;
    const need = hi === 0xc0 || hi === 0xd0 ? 1 : 2;
    if (st.p + need > end) throw new Error(ERR.cut);
    const d1 = b[st.p++], d2 = need === 2 ? b[st.p++] : 0;

    if (hi === 0x90 && d2 > 0) {
      if (ch === 9) { drumCount++; continue; }
      const k = (ch << 7) | d1;
      let list = open.get(k);
      if (!list) open.set(k, list = []);
      list.push({ track: trackIndex, ch, midi: d1, startTick: tick, endTick: tick });
    } else if (hi === 0x80 || (hi === 0x90 && d2 === 0)) {
      if (ch === 9) continue;
      const k = (ch << 7) | d1, list = open.get(k);
      if (list?.length) {
        const n = list.shift();
        n.endTick = tick;
        notes.push(n);
        if (!list.length) open.delete(k);
      }
    } else if (hi === 0xb0) {
      if (ch !== 9 && d1 === 64) pedals.push({ track: trackIndex, ch, tick, on: d2 >= 64 });
      else if (ch !== 9 && (d1 === 120 || d1 === 123)) closeAllOn(ch);
    } else if (hi === 0xc0) {
      if (ch !== 9 && !programs.has(ch)) programs.set(ch, d1);
    }
  }

  // Close any notes left open if the track ended without Note Offs.
  for (const list of open.values()) {
    for (const n of list) { n.endTick = Math.max(tick, n.startTick); notes.push(n); }
  }
  return { index: trackIndex, name, inst, notes, tempos, timeSigs, keySigs, pedals, programs, drumCount, endTick: tick };
}

function parseSmf(bytes) {
  const b = bytes instanceof Uint8Array
    ? bytes
    : ArrayBuffer.isView(bytes)
      ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
      : bytes instanceof ArrayBuffer
        ? new Uint8Array(bytes)
        : null;
  if (!b || b.length < 4 || ascii(b, 0, 4) !== 'MThd') throw new Error(ERR.not);
  if (b.length < 14) throw new Error(ERR.cut);
  const headerLen = u32(b, 4);
  if (headerLen < 6) throw new Error(ERR.not);
  if (8 + headerLen > b.length) throw new Error(ERR.cut);
  const format = u16(b, 8), ntrks = u16(b, 10), division = u16(b, 12);
  if (format > 2) throw new Error(ERR.not);
  if (division & 0x8000) throw new Error(ERR.smpte);
  if (!division) throw new Error(ERR.not);

  const tracks = [];
  let p = 8 + headerLen;
  while (p < b.length) {
    if (p + 8 > b.length) {
      if (tracks.length < ntrks) throw new Error(ERR.cut);
      break;
    }
    const id = ascii(b, p, 4), len = u32(b, p + 4), body = p + 8;
    if (body + len > b.length) throw new Error(ERR.cut);
    if (id === 'MTrk') tracks.push(parseTrack(b, body, body + len, tracks.length));
    p = body + len;
  }
  if (tracks.length < ntrks) throw new Error(ERR.cut);
  return { format, ppq: division, tracks };
}

/* ---------- tempo & time-signature helpers ---------- */
function buildTempoMap(rawTempos, ppq) {
  const sorted = [...rawTempos].sort((a, b) => a.tick - b.tick);
  const map = [];
  for (const e of sorted) {
    if (map.length && map.at(-1).tick === e.tick) map[map.length - 1] = e;
    else map.push(e);
  }
  if (!map.length || map[0].tick > 0) map.unshift({ tick: 0, us: 500000 });
  let sec = 0;
  const segs = map.map((e, i) => {
    if (i) sec += (e.tick - map[i - 1].tick) * (map[i - 1].us / 1e6 / ppq);
    return { tick: e.tick, us: e.us, sec, secPerTick: e.us / 1e6 / ppq };
  });
  const secAt = tick => {
    let lo = 0, hi = segs.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (segs[m].tick <= tick) lo = m; else hi = m - 1; }
    return segs[lo].sec + (tick - segs[lo].tick) * segs[lo].secPerTick;
  };
  const msPerQAt = tick => {
    let lo = 0, hi = segs.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (segs[m].tick <= tick) lo = m; else hi = m - 1; }
    return segs[lo].us / 1000;
  };
  return { segs, secAt, msPerQAt };
}

// A damaged or odd file can ask for millions of bars: say so before any work starts.
const MOST = { bars: 3000, notes: 60000, seconds: 3 * 3600 };
function tooLong(tracks, timeSigs, ppq, tempoMap) {
  const notes = tracks.reduce((n, t) => n + t.notes.length, 0), end = tracks.reduce((m, t) => t.notes.reduce((a, n) => Math.max(a, n.endTick), m), 0);
  const sigs = [{ tick: 0, num: 4, den: 4 }, ...timeSigs].sort((a, b) => a.tick - b.tick); let bars = 0;
  sigs.forEach((s, i) => { const span = (Math.min(end, sigs[i + 1]?.tick ?? end) - s.tick) / ppq; if (span > 0) bars += span / (s.num * 4 / s.den); });
  if (notes > MOST.notes || !(bars <= MOST.bars) || !(tempoMap.secAt(end) <= MOST.seconds)) throw new Error(ERR.long);
}

function buildBars(rawTimeSigs, ppq, targetQ, warnings) {
  const sorted = [...rawTimeSigs].sort((a, b) => a.tick - b.tick);
  const sigs = [];
  for (const e of sorted) {
    if (sigs.length && sigs.at(-1).tick === e.tick) sigs[sigs.length - 1] = e;
    else sigs.push(e);
  }
  let cur = { num: 4, den: 4, barQ: 4 }, idx = 0;
  if (sigs.length && sigs[0].tick === 0) { cur = { ...sigs[0], barQ: sigs[0].num * 4 / sigs[0].den }; idx = 1; }
  const bars = [], pulse = [[1, MusicXML.beatOf(cur.barQ, cur.den)]], starts = [0];
  let curQ = 0;
  const pushBar = ts => { bars.push(grid(ts.barQ)); curQ = grid(curQ + ts.barQ); starts.push(curQ); };
  const recordPulse = (barNum, ts) => {
    const p = MusicXML.beatOf(ts.barQ, ts.den);
    if (pulse.at(-1)[0] === barNum) pulse[pulse.length - 1][1] = p;
    else if (pulse.at(-1)[1] !== p) pulse.push([barNum, p]);
  };

  for (; idx < sigs.length; idx++) {
    const ev = sigs[idx], evQ = ev.tick / ppq;
    if (evQ >= targetQ - 1e-6) break;
    while (curQ + cur.barQ <= evQ + 1e-6) pushBar(cur);
    const nextTs = { num: ev.num, den: ev.den, barQ: ev.num * 4 / ev.den };
    if (evQ > curQ + 1e-6) {
      // Mid-bar time signature change: finish the current bar and apply the change at the next bar line.
      const barBefore = bars.length + 1;
      pushBar(cur);
      if (warnings) warnings.push(`A time signature change in bar ${barBefore} was moved to bar ${bars.length + 1}.`);
    }
    cur = nextTs;
    recordPulse(bars.length + 1, cur);
  }
  while (!bars.length || curQ < targetQ - 1e-6) pushBar(cur);
  return { bars, starts, pulse, lastTs: cur };
}

/* ---------- stream selection (>2 pitched tracks) ---------- */
function selectStreams(tracks, format, warnings) {
  const allNotes = tracks.flatMap(t => t.notes);
  const drumCount = tracks.reduce((s, t) => s + t.drumCount, 0);
  if (!allNotes.length) throw new Error(drumCount ? ERR.drums : ERR.empty);

  const inRange = n => n.midi >= 21 && n.midi <= 108;
  const outCount = allNotes.filter(n => !inRange(n)).length;
  const validTracks = tracks.map(t => ({ ...t, notes: t.notes.filter(inRange) }));
  const pitchedTracks = validTracks.filter(t => t.notes.length > 0);
  if (!pitchedTracks.length) throw new Error(ERR.empty);
  if (outCount) warnings.push(`${outCount} ${outCount === 1 ? 'note was' : 'notes were'} outside the piano range and left out.`);

  // Format 2 tracks are sequential patterns, not simultaneous instruments.
  if (format === 2) {
    const merged = pitchedTracks.flatMap(t => t.notes);
    return { streams: [{ name: '', notes: merged, track: -1, ch: -1 }], keptTracks: new Set(pitchedTracks.map(t => t.index)), keptChs: null };
  }

  // Build candidate streams: by track in format 1, or by channel if 1 track has multiple channels.
  let streams;
  let byChannel = false;
  if (pitchedTracks.length === 1) {
    const t = pitchedTracks[0], byCh = new Map();
    for (const n of t.notes) { let l = byCh.get(n.ch); if (!l) byCh.set(n.ch, l = []); l.push(n); }
    if (byCh.size > 1) {
      byChannel = true;
      streams = [...byCh.entries()].map(([ch, notes]) => ({
        name: t.name || t.inst, notes, track: t.index, ch,
        prog: t.programs.has(ch) ? t.programs.get(ch) : null,
        label: `channel ${ch + 1}`,
      }));
    } else {
      const ch = [...byCh.keys()][0];
      streams = [{ name: t.name || t.inst, notes: t.notes, track: t.index, ch, prog: t.programs.get(ch) ?? null, label: t.name || t.inst || `track ${t.index + 1}` }];
    }
  } else {
    streams = pitchedTracks.map(t => {
      const progs = [...t.programs.values()];
      const prog = progs.length ? (progs.find(p => p <= 7) ?? progs[0]) : null;
      return { name: `${t.name} ${t.inst}`.trim(), notes: t.notes, track: t.index, ch: -1, prog, label: t.name || t.inst || `track ${t.index + 1}` };
    });
  }

  if (streams.length <= 2) {
    return {
      streams,
      keptTracks: new Set(streams.map(s => s.track)),
      keptChs: byChannel ? new Set(streams.map(s => s.ch)) : null,
    };
  }

  // More than 2 pitched tracks/channels: prefer piano programs 0-7 if any, else melody + lowest line.
  const anyExplicitProg = streams.some(s => s.prog !== null);
  const piano = anyExplicitProg
    ? streams.filter(s => (s.prog !== null ? s.prog <= 7 : PIANO_NAME_RE.test(s.name)))
    : streams.filter(s => PIANO_NAME_RE.test(s.name));

  let kept;
  if (piano.length) {
    kept = piano;
  } else {
    const meanOf = s => s.notes.reduce((a, n) => a + n.midi, 0) / s.notes.length;
    const ranked = [...streams].sort((a, b) => meanOf(a) - meanOf(b));
    const lowest = ranked[0], melody = ranked[ranked.length - 1];
    kept = [melody, lowest];
  }

  const dropped = streams.filter(s => !kept.includes(s));
  if (dropped.length) {
    const what = dropped.map(s => s.label).join(', ');
    warnings.push(piano.length
      ? `Only the piano ${kept.length === 1 ? 'track is' : 'tracks are'} used. Left out: ${what}.`
      : `Only the melody and bass are used. Left out: ${what}.`);
  }
  return {
    streams: kept,
    keptTracks: new Set(kept.map(s => s.track)),
    keptChs: byChannel ? new Set(kept.map(s => s.ch)) : null,
  };
}

/* ---------- human timing detection & per-beat quantization ---------- */
function clusterChords(notes, maxMs = 35) {
  const sorted = [...notes].sort((a, b) => a.startMs - b.startMs || a.midi - b.midi);
  const clusters = [];
  for (const n of sorted) {
    const last = clusters.at(-1);
    const samePitch = last && last.notes.some(o => o.midi === n.midi);
    if (last && n.startMs - last.firstMs <= maxMs && (!samePitch || n.startMs - last.firstMs <= 5)) {
      last.notes.push(n);
      last.sumQ += n.startQ;
      last.sumMs += n.startMs;
      last.q = last.sumQ / last.notes.length;
      last.ms = last.sumMs / last.notes.length;
    } else {
      clusters.push({ firstMs: n.startMs, notes: [n], sumQ: n.startQ, sumMs: n.startMs, q: n.startQ, ms: n.startMs });
    }
  }
  return clusters;
}

function isOnGrid(notes, ppq) {
  const tolQ = Math.max(2 / ppq, 0.004);
  let on = 0;
  for (const n of notes) {
    const q = n.startQ;
    const dBin = Math.abs(q - Math.round(q * 16) / 16);
    const dTri = Math.abs(q - Math.round(q * 12) / 12);
    if (Math.min(dBin, dTri) <= tolQ) on++;
  }
  return on / notes.length >= 0.95;
}

function isNoClick(clusters, tempoMap) {
  const single120 = tempoMap.segs.every(s => Math.abs(s.us - 500000) <= 2500);
  if (!single120 || clusters.length < 4) return false;
  // Measure alignment of onset phases with the 120-BPM beat grid across standard subdivisions.
  let c1 = 0, c2 = 0, c3 = 0, c4 = 0, c6 = 0;
  for (const c of clusters) {
    const a = 2 * Math.PI * c.q;
    c1 += Math.cos(a);
    c2 += Math.cos(2 * a);
    c3 += Math.cos(3 * a);
    c4 += Math.cos(4 * a);
    c6 += Math.cos(6 * a);
  }
  const n = clusters.length;
  return Math.max(c1, c2, c3, c4, c6) / n < 0.35;
}

function quantizeNotes(notes, ppq, rawTempos, tempoMap, rawTimeSigs, warnings) {
  for (const n of notes) {
    n.startQ = n.startTick / ppq;
    n.endQ = Math.max(n.endTick, n.startTick) / ppq;
    n.startMs = tempoMap.secAt(n.startTick) * 1000;
    n.endMs = tempoMap.secAt(Math.max(n.endTick, n.startTick)) * 1000;
  }

  // Case 1: Already quantized (sequenced / exported from notation).
  if (isOnGrid(notes, ppq)) {
    for (const n of notes) {
      n.q = grid(n.startQ);
      const d = grid(n.endQ - n.startQ);
      n.d = d > 0 ? d : 1 / 16;
    }
    return { quantized: false };
  }

  const clusters = clusterChords(notes, 35);

  // Case 2: Recorded without a metronome click (single 120 BPM, notes off grid everywhere).
  if (isNoClick(clusters, tempoMap)) {
    warnings.push(NO_BEAT_WARN);
    for (const n of notes) {
      n.q = grid(n.startQ);
      const d = grid(n.endQ - n.startQ);
      n.d = d > 0 ? d : 1 / 16;
    }
    return { quantized: false, noBeat: true };
  }

  // Case 3: Played by a person to a click — snap chords per beat to the simplest grid that fits.
  const rawMaxQ = notes.reduce((m, n) => Math.max(m, n.endQ), 0) + 1;
  const { bars: prelimBars, starts: prelimStarts } = buildBars(rawTimeSigs, ppq, rawMaxQ, null);

  // Partition each bar into beat windows (1 quarter each, plus any trailing fractional beat).
  const beats = [];
  for (let i = 0; i < prelimBars.length; i++) {
    const b0 = prelimStarts[i], len = prelimBars[i];
    for (let off = 0; off < len - 1e-6; off += 1) {
      const blen = Math.min(1, grid(len - off));
      const start = grid(b0 + off);
      beats.push({ start, end: grid(start + blen), len: blen, clusters: [], gridN: 1, msPerQ: tempoMap.msPerQAt(start * ppq) });
    }
  }

  const findBeat = q => {
    let lo = 0, hi = beats.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (beats[m].start <= q + 1e-9) lo = m; else hi = m - 1; }
    return beats[lo];
  };
  for (const c of clusters) findBeat(Math.max(0, c.q)).clusters.push(c);

  const maxErrMsFor = (beat, N) => {
    let m = 0;
    for (const c of beat.clusters) {
      const u = c.q - beat.start;
      const err = Math.abs(u - Math.round(u * N) / N) * beat.msPerQ;
      if (err > m) m = err;
    }
    return m;
  };

  // Detect whether triplets actually appear in this piece so a jittered 16th never turns into a lone triplet.
  let tripletBeats = 0, binaryFineBeats = 0;
  for (const beat of beats) {
    if (beat.clusters.length < 2 || Math.abs(beat.len - 1) > 1e-6) continue;
    const e2 = maxErrMsFor(beat, 2), e3 = maxErrMsFor(beat, 3), e4 = maxErrMsFor(beat, 4);
    if (e2 > 45 && e3 <= 35 && e4 > 40) tripletBeats++;
    if (e2 > 45 && e4 <= 35 && e3 > 40) binaryFineBeats++;
  }
  const hasTriplets = tripletBeats >= 2 || (tripletBeats >= 1 && binaryFineBeats === 0);

  const GRIDS = [1, 2, 4, 3, 8, 6, 12];
  const PENALTY = hasTriplets
    ? { 1: 0, 2: 1.0, 4: 2.2, 3: 1.8, 8: 4.5, 6: 3.6, 12: 5.5 }
    : { 1: 0, 2: 1.0, 4: 2.2, 3: 4.5, 8: 4.5, 6: 5.2, 12: 7.0 };

  for (const beat of beats) {
    if (!beat.clusters.length) continue;
    let bestN = 4, bestCost = Infinity;
    for (const N of GRIDS) {
      if (Math.abs(beat.len * N - Math.round(beat.len * N)) > 1e-6) continue; // grid must hit the end of fractional beats
      let cost = PENALTY[N];
      const slots = new Map();
      for (const c of beat.clusters) {
        const u = c.q - beat.start, slot = Math.round(u * N);
        const errMs = Math.abs(u - slot / N) * beat.msPerQ;
        cost += (errMs / 20) ** 2;
        const prev = slots.get(slot);
        if (prev) {
          const sameKey = c.notes.some(n => prev.notes.some(p => p.midi === n.midi));
          if (sameKey ? c.ms - prev.ms > 10 : c.ms - prev.ms > 55) cost += 6; // avoid collapsing distinct non-chord onsets
        }
        slots.set(slot, c);
      }
      if (cost < bestCost) { bestCost = cost; bestN = N; }
    }
    beat.gridN = bestN;
    for (const c of beat.clusters) {
      const u = c.q - beat.start;
      const snapped = grid(beat.start + Math.round(u * bestN) / bestN);
      c.snappedQ = Math.max(0, snapped);
      for (const n of c.notes) n.q = c.snappedQ;
    }
  }

  // Snap note lengths to clean grid points while never letting any note collapse to 0.
  for (const n of notes) {
    const rawDur = Math.max(0, n.endQ - n.startQ);
    const startBeat = findBeat(n.q);
    const endBeat = findBeat(Math.max(n.q, n.endQ));
    const endN = Math.max(startBeat.gridN, endBeat.gridN, 2);
    const snappedEnd = grid(endBeat.start + Math.round((n.endQ - endBeat.start) * endN) / endN);
    let d = grid(snappedEnd - n.q);
    if (d <= 0) {
      const fine = Math.max(endN, 8);
      d = grid(Math.max(1 / fine, Math.round(rawDur * fine) / fine));
    }
    n.d = d > 0 ? d : 1 / 16;
  }
  return { quantized: true };
}

/* ---------- overlap cleanup (one key pressed once at a time) ---------- */
function resolveOverlaps(notes) {
  notes.sort((a, b) => a.q - b.q || a.midi - b.midi || b.d - a.d);
  const keep = [], latest = new Map();
  for (const n of notes) {
    const o = latest.get(n.midi);
    if (o && Math.abs(o.q - n.q) < 1e-6) {
      o.d = Math.max(o.d, n.d);
      continue;
    }
    if (o && o.q + o.d > n.q + 1e-6) o.d = grid(n.q - o.q) || (n.q - o.q);
    if (n.d <= 0) n.d = 1 / 16;
    latest.set(n.midi, n);
    keep.push(n);
  }
  return keep;
}

/* ---------- hand assignment ---------- */
function namedHand(name) {
  if (!name) return '';
  const r = HAND_RE.right.test(name), l = HAND_RE.left.test(name);
  return r && !l ? 'right' : l && !r ? 'left' : '';
}

function assignHandsByStreams(streams) {
  if (streams.length === 1) {
    const h = namedHand(streams[0].name);
    if (!h) return false;
    for (const n of streams[0].notes) n.hand = h;
    return true;
  }
  if (streams.length !== 2) return false;

  const [a, b] = streams;
  const ha = namedHand(a.name), hb = namedHand(b.name);
  if (ha && ha !== hb) {
    const other = ha === 'right' ? 'left' : 'right';
    for (const n of a.notes) n.hand = ha;
    for (const n of b.notes) n.hand = other;
    return true;
  }
  if (hb && hb !== ha) {
    const other = hb === 'right' ? 'left' : 'right';
    for (const n of b.notes) n.hand = hb;
    for (const n of a.notes) n.hand = other;
    return true;
  }

  const meanA = a.notes.reduce((s, n) => s + n.midi, 0) / a.notes.length;
  const meanB = b.notes.reduce((s, n) => s + n.midi, 0) / b.notes.length;
  if (Math.abs(meanA - meanB) >= 3) {
    const hi = meanA > meanB ? a : b, lo = meanA > meanB ? b : a;
    for (const n of hi.notes) n.hand = 'right';
    for (const n of lo.notes) n.hand = 'left';
    return true;
  }
  return false;
}

// Dynamic programming (beam search) over onset steps to split notes into left and right hands.
function splitHandsDp(notes) {
  const WIDTH = 64;
  const sorted = [...notes].sort((a, b) => a.q - b.q || a.midi - b.midi);
  const steps = [];
  for (const n of sorted) {
    const last = steps.at(-1);
    if (last && Math.abs(last.t - n.q) < 1e-6) last.notes.push(n);
    else steps.push({ t: n.q, notes: [n] });
  }

  // Gentle register preference in the shared central zone (F3..F#4), steeper outside it.
  const regRight = m => m >= 60 ? 0 : (60 - m) * 0.14 + (m < 53 ? (53 - m) * 0.25 : 0) + (m < 45 ? (45 - m) * 0.45 : 0);
  const regLeft = m => m <= 59 ? 0 : (m - 59) * 0.14 + (m > 66 ? (m - 66) * 0.25 : 0) + (m > 74 ? (m - 74) * 0.45 : 0);

  // Sublinear jump cost past an octave so normal waltz/stride jumps are not over-penalized.
  const moveCost = (dist, dt) => {
    if (dist <= 0) return 0;
    const speed = 1 / (1 + Math.max(0, dt) * 0.8);
    const base = Math.min(dist, 7) * 0.18 + Math.max(0, Math.min(dist, 12) - 7) * 0.14 + (dist > 12 ? Math.sqrt(dist - 12) * 0.45 : 0);
    return base * (0.35 + 0.65 * speed);
  };

  const handChordCost = (list, held, isRight, t, prior) => {
    if (!list.length) return 0;
    let c = 0;
    let newLo = 128, newHi = -1, minD = Infinity, maxD = 0;
    for (const n of list) {
      c += isRight ? regRight(n.midi) : regLeft(n.midi);
      if (n.midi < newLo) newLo = n.midi;
      if (n.midi > newHi) newHi = n.midi;
      if (n.d < minD) minD = n.d;
      if (n.d > maxD) maxD = n.d;
    }
    let allLo = newLo, allHi = newHi;
    let count = list.length;
    for (const h of held) {
      if (h.midi < allLo) allLo = h.midi;
      if (h.midi > allHi) allHi = h.midi;
      count++;
    }
    const newSpan = newHi - newLo, allSpan = allHi - allLo;
    if (newSpan > 12) c += 18 + 6 * (newSpan - 12);
    else if (allSpan > 12) c += 12 + 3 * (allSpan - 12);

    if (list.length > 1) {
      c += 0.06 * newSpan;
      if (newSpan === 10) c += 0.5;
      else if (newSpan === 11) c += 1.3;
      else if (newSpan === 12) c += 2.8;
      // Simultaneous notes of clearly different durations usually belong to separate voices/hands.
      const ratio = maxD / Math.max(1e-6, minD);
      if (ratio >= 1.75 && maxD - minD >= 0.2) c += 1.6;
      else if (ratio >= 1.45 && maxD - minD >= 0.5) c += 1.2;
    }

    // Striking new notes while already holding sustained notes in the same hand (polyphony).
    if (held.length) {
      for (const h of held) {
        const sameEnd = list.every(n => Math.abs(t + n.d - h.end) < 0.08);
        const rolled = sameEnd && list.every(n => n.d >= 0.72 * h.dur) && allSpan <= 9;
        if (rolled) {
          c += 0.35; // arpeggiated chord entering right after a held note and ending with it
        } else {
          c += 2.2;
          if (allSpan > 5) c += 0.25 * (Math.min(allSpan, 12) - 5);
          if (allSpan > 9 && allSpan <= 12) c += (allSpan - 9) * 0.7;
        }
      }
    }

    if (list.length > 5) c += 40 * (list.length - 5);
    else if (count > 5) c += 30 * (count - 5);

    // Repeated multi-note chord pattern consistency from constrained two-hand passages.
    if (prior && list.length >= 2) {
      const sig = list.map(n => n.midi).join(',');
      const pref = prior.get(sig);
      if (pref) c += pref.hand === (isRight ? 'right' : 'left') ? -pref.bonus : pref.bonus * 0.5;
    }
    return c;
  };

  const partitions = ns => {
    const k = ns.length, out = [];
    if (k <= 4) {
      const total = 1 << k;
      for (let mask = 0; mask < total; mask++) {
        const L = [], R = [];
        for (let i = 0; i < k; i++) (mask & (1 << i) ? R : L).push(ns[i]);
        out.push([L, R]);
      }
    } else {
      for (let s = 0; s <= k; s++) out.push([ns.slice(0, s), ns.slice(s)]);
    }
    return out;
  };

  const runDp = prior => {
    let beam = [{ cost: 0, lPos: null, rPos: null, lLo: null, lHi: null, rLo: null, rHi: null, lTime: -Infinity, rTime: -Infinity, heldL: [], heldR: [], t: 0, L: null, R: null, back: null }];

    for (const step of steps) {
      const t = step.t, parts = partitions(step.notes), next = [];
      for (const st of beam) {
        const heldL = st.heldL.length ? st.heldL.filter(h => h.end > t + 1e-6) : st.heldL;
        const heldR = st.heldR.length ? st.heldR.filter(h => h.end > t + 1e-6) : st.heldR;
        const heldLHi = heldL.length ? Math.max(...heldL.map(h => h.midi)) : -1;
        const heldRLo = heldR.length ? Math.min(...heldR.map(h => h.midi)) : 128;

        for (const [L, R] of parts) {
          let c = st.cost + handChordCost(L, heldL, false, t, prior) + handChordCost(R, heldR, true, t, prior);
          const lLo = L.length ? L[0].midi : null, lHi = L.length ? L[L.length - 1].midi : null;
          const rLo = R.length ? R[0].midi : null, rHi = R.length ? R[R.length - 1].midi : null;
          const curL = L.length ? (lLo + lHi) / 2 : null;
          const curR = R.length ? (rLo + rHi) / 2 : null;

          // Avoid splitting a compact >=3-note same-duration triad across two crowded hands.
          if (L.length && R.length && L.length + R.length >= 3 && rHi - lLo <= 8 && rLo - lHi >= 1 && rLo - lHi <= 4) {
            const allD = [...L, ...R].map(n => n.d);
            if (Math.max(...allD) / Math.max(1e-6, Math.min(...allD)) < 1.45) c += 0.5;
          }

          // Intra-step crossing and crossing held notes of the other hand.
          if (L.length && R.length && lHi > rLo) c += 16 + 2 * (lHi - rLo);
          if (L.length && heldR.length && lHi > heldRLo) c += 10 + 1.5 * (lHi - heldRLo);
          if (R.length && heldL.length && rLo < heldLHi) c += 10 + 1.5 * (heldLHi - rLo);

          // Crossing the other hand's recent position.
          if (L.length && st.rLo !== null && lHi > st.rLo) {
            c += (6 + 0.8 * (lHi - st.rLo)) * Math.exp(-Math.max(0, t - st.rTime) / 3);
          }
          if (R.length && st.lHi !== null && rLo < st.lHi) {
            c += (6 + 0.8 * (st.lHi - rLo)) * Math.exp(-Math.max(0, t - st.lTime) / 3);
          }

          // Moving far & activating an idle hand.
          if (L.length) {
            if (st.lPos !== null) c += moveCost(Math.abs(curL - st.lPos), t - st.lTime);
            else c += 1.2;
          }
          if (R.length) {
            if (st.rPos !== null) c += moveCost(Math.abs(curR - st.rPos), t - st.rTime);
            else c += 1.2;
          }

          // Discourage notes of one hand from jumping to the other hand mid-line.
          if (L.length && !R.length && st.rPos !== null && t - st.rTime <= 1.5) {
            const near = Math.min(...L.map(n => Math.abs(n.midi - st.rPos)));
            if (near <= 4 && (st.lPos === null || Math.abs(curL - st.lPos) > near)) {
              c += (5 - near) * 1.4 * Math.exp(-Math.max(0, t - st.rTime) / 1.5);
            }
          }
          if (R.length && !L.length && st.lPos !== null && t - st.lTime <= 1.5) {
            const near = Math.min(...R.map(n => Math.abs(n.midi - st.lPos)));
            if (near <= 4 && (st.rPos === null || Math.abs(curR - st.rPos) > near)) {
              c += (5 - near) * 1.4 * Math.exp(-Math.max(0, t - st.lTime) / 1.5);
            }
          }

          const nextHeldL = L.length ? [...heldL, ...L.map(n => ({ midi: n.midi, end: t + n.d, dur: n.d }))] : heldL;
          const nextHeldR = R.length ? [...heldR, ...R.map(n => ({ midi: n.midi, end: t + n.d, dur: n.d }))] : heldR;

          next.push({
            cost: c,
            lPos: curL ?? st.lPos, rPos: curR ?? st.rPos,
            lLo: lLo ?? st.lLo, lHi: lHi ?? st.lHi,
            rLo: rLo ?? st.rLo, rHi: rHi ?? st.rHi,
            lTime: L.length ? t : st.lTime,
            rTime: R.length ? t : st.rTime,
            heldL: nextHeldL, heldR: nextHeldR,
            t, L, R, back: st,
          });
        }
      }

      next.sort((a, b) => a.cost - b.cost);
      beam = [];
      const seen = new Map();
      for (const s of next) {
        const key = `${s.lPos === null ? '-' : Math.round(s.lPos / 2)},${s.rPos === null ? '-' : Math.round(s.rPos / 2)},${s.heldL.length},${s.heldR.length}`;
        const cnt = seen.get(key) || 0;
        if (cnt < 2) {
          seen.set(key, cnt + 1);
          beam.push(s);
          if (beam.length === WIDTH) break;
        }
      }
    }

    const path = [];
    for (let b = beam[0]; b?.back; b = b.back) path.push(b);
    return path.reverse();
  };

  // Pass 1: find hand assignments; collect multi-note chords whose hand is fixed by two-hand passages.
  const first = runDp(null);
  const votes = new Map();
  for (let i = 0; i < first.length; i++) {
    const s = first[i];
    const addVote = (list, hand, otherActiveNow) => {
      if (list.length < 2) return;
      const maxEnd = Math.max(...list.map(n => s.t + n.d));
      let otherActive = otherActiveNow;
      for (let j = i + 1; !otherActive && j < first.length && first[j].t < maxEnd - 1e-6; j++) {
        if ((hand === 'left' ? first[j].R : first[j].L).length) otherActive = true;
      }
      if (!otherActive) return;
      const sig = list.map(n => n.midi).join(',');
      let v = votes.get(sig);
      if (!v) votes.set(sig, v = { left: 0, right: 0 });
      v[hand]++;
    };
    const prev = i ? first[i - 1] : null;
    const heldRNow = prev ? prev.heldR.some(h => h.end > s.t + 1e-6) : false;
    const heldLNow = prev ? prev.heldL.some(h => h.end > s.t + 1e-6) : false;
    addVote(s.L, 'left', s.R.length > 0 || heldRNow);
    addVote(s.R, 'right', s.L.length > 0 || heldLNow);
  }

  const prior = new Map();
  for (const [sig, v] of votes) {
    if (v.left >= 1 && (v.right === 0 || (v.left >= 2 && v.left >= 4 * v.right))) {
      prior.set(sig, { hand: 'left', bonus: v.left >= 2 ? 6.5 : 4.0 });
    } else if (v.right >= 1 && (v.left === 0 || (v.right >= 2 && v.right >= 4 * v.left))) {
      prior.set(sig, { hand: 'right', bonus: v.right >= 2 ? 6.5 : 4.0 });
    }
  }

  // Pass 2: re-run DP with repeated-pattern consistency when any constrained chord patterns exist.
  const finalPath = prior.size ? runDp(prior) : first;
  for (const b of finalPath) {
    for (const n of b.L) n.hand = 'left';
    for (const n of b.R) n.hand = 'right';
  }
}

/* ---------- main entry point ---------- */
function read(bytes, name = '') {
  const { format, ppq, tracks } = parseSmf(bytes);
  const warnings = [];

  // Format 2 tracks are sequential independent patterns: lay them end-to-end on bar boundaries.
  if (format === 2) {
    let offset = 0, curTs = { num: 4, den: 4 };
    for (const tr of tracks) {
      if (tr.timeSigs.length && tr.timeSigs[0].tick === 0) curTs = tr.timeSigs[0];
      if (offset) {
        for (const n of tr.notes) { n.startTick += offset; n.endTick += offset; }
        for (const e of tr.tempos) e.tick += offset;
        for (const e of tr.timeSigs) e.tick += offset;
        for (const e of tr.keySigs) e.tick += offset;
        for (const e of tr.pedals) e.tick += offset;
      }
      if (tr.notes.length || tr.drumCount) {
        const lastTs = tr.timeSigs.at(-1) || curTs;
        const barTicks = Math.max(1, Math.round(ppq * lastTs.num * 4 / lastTs.den));
        const maxNoteEnd = tr.notes.reduce((m, n) => Math.max(m, n.endTick - offset), 0);
        const span = Math.max(tr.endTick, maxNoteEnd);
        offset += Math.max(1, Math.ceil((span - 1e-6) / barTicks)) * barTicks;
        curTs = lastTs;
      }
    }
  }

  const rawTempos = tracks.flatMap(t => t.tempos);
  const rawTimeSigs = tracks.flatMap(t => t.timeSigs);
  const rawKeySigs = tracks.flatMap(t => t.keySigs).sort((a, b) => a.tick - b.tick);
  const tempoMap = buildTempoMap(rawTempos, ppq);

  tooLong(tracks, rawTimeSigs, ppq, tempoMap);

  const { streams, keptTracks, keptChs } = selectStreams(tracks, format, warnings);
  const keptNotes = streams.flatMap(s => s.notes);

  quantizeNotes(keptNotes, ppq, rawTempos, tempoMap, rawTimeSigs, warnings);
  const cleanNotes = resolveOverlaps(keptNotes);
  if (!cleanNotes.length) throw new Error(ERR.empty);

  // Assign hands: use explicit 2-track/channel separation when valid, else DP over the steps.
  const keptSet = new Set(cleanNotes);
  const prunedStreams = streams.map(s => ({ ...s, notes: s.notes.filter(n => keptSet.has(n)) })).filter(s => s.notes.length);
  if (!assignHandsByStreams(prunedStreams)) splitHandsDp(cleanNotes);

  // Build final bars from time signatures covering all notes.
  const maxStartQ = cleanNotes.reduce((m, n) => Math.max(m, n.q), 0);
  const maxEndQ = cleanNotes.reduce((m, n) => Math.max(m, n.q + n.d), 0);
  const targetQ = Math.max(maxStartQ + 1e-6, maxEndQ - 0.5);
  const { bars, starts, pulse } = buildBars(rawTimeSigs, ppq, targetQ, warnings);
  const totalQ = starts[bars.length];

  const barAt = q => {
    let lo = 0, hi = bars.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= q + 1e-6) lo = m; else hi = m - 1; }
    let b = lo + 1, t = Math.max(0, grid(q - starts[lo]));
    if (t >= bars[lo] - 1e-6 && b < bars.length) { b++; t = 0; }
    return [b, t];
  };

  const outNotes = cleanNotes.map(n => {
    const [bar, t] = barAt(n.q);
    return { bar, t, midi: n.midi, d: grid(n.d) || n.d, hand: n.hand };
  });

  // Convert tempo events to [bar, BPM, beat?].
  const tempo = [];
  for (const seg of tempoMap.segs) {
    const q = seg.tick / ppq;
    if (tempo.length && q >= totalQ - 1e-6) break;
    const [b, t] = barAt(q);
    const bpm = Math.max(10, Math.min(400, Math.round(60e6 / seg.us)));
    tempo.push(t ? [b, bpm, t] : [b, bpm]);
  }
  if (!tempo.length) tempo.push([1, 120]);

  // Convert sustain pedal (CC 64) events from kept tracks/channels into [b0, t0, b1, t1] spans.
  const pedalEvs = tracks
    .flatMap(t => t.pedals)
    .filter(e => keptTracks.has(e.track) && (!keptChs || keptChs.has(e.ch)))
    .sort((a, b) => a.tick - b.tick || (a.on ? 1 : 0) - (b.on ? 1 : 0)); // lift before press at the same tick
  const pedal = [];
  let downTick = null;
  for (const e of pedalEvs) {
    if (e.on) { if (downTick === null) downTick = e.tick; }
    else if (downTick !== null) {
      if (e.tick > downTick) pedal.push([downTick, e.tick]);
      downTick = null;
    }
  }
  if (downTick !== null && totalQ * ppq > downTick) pedal.push([downTick, Math.round(totalQ * ppq)]);
  const outPedal = [];
  for (const [t0, t1] of pedal) {
    const q0 = Math.max(0, grid(t0 / ppq)), q1 = Math.min(totalQ, grid(t1 / ppq));
    if (q1 <= q0 + 1e-6 || q0 >= totalQ - 1e-6) continue;
    const [b0, bt0] = barAt(q0);
    const [b1, bt1] = q1 >= totalQ - 1e-6 ? [bars.length, bars[bars.length - 1]] : barAt(q1);
    outPedal.push([b0, bt0, b1, bt1]);
  }

  // Pick a clean song title: Track 0 name (unless generic/hand-only), else file name, else 'Untitled song'.
  const cleanFile = String(name || '').replace(/\.midi?$/i, '').trim();
  const track0Name = tracks[0]?.name || '';
  const title = (track0Name && !(tracks[0].notes.length && GENERIC_NAME_RE.test(track0Name)) ? track0Name : '')
    || cleanFile
    || tracks.map(t => t.name).find(s => s && !GENERIC_NAME_RE.test(s))
    || 'Untitled song';

  const key = rawKeySigs.length ? rawKeySigs[0].sf : undefined;
  const pickup = bars.length > 1 && bars[0] < bars[1];

  return MusicXML.build({
    title,
    by: '',
    notes: outNotes,
    bars,
    ...(key === undefined ? {} : { key }),
    pickup,
    tempo,
    ...(outPedal.length ? { pedal: outPedal } : {}),
    pulse,
    warnings,
  });
}

globalThis.MidiFile = { read };
}
