// Gives the learner up to 3 readings to pick from when the sheet reader is unsure about one bar for one hand.
// Pure rules, no DOM, never mutates inputs. Sets globalThis.Choices = { make, same, differ }.
{
const DIV = 960;
const DIATONIC = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const BASES = [4, 2, 1, 0.5, 0.25, 0.125];
const MIN_MIDI = 21;
const MAX_MIDI = 108;
const SHARP_NAMES = [
  ['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0],
  ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0],
];
const FLAT_NAMES = [
  ['C', 0], ['D', -1], ['D', 0], ['E', -1], ['E', 0], ['F', 0],
  ['G', -1], ['G', 0], ['A', -1], ['A', 0], ['B', -1], ['B', 0],
];

const ticks = t => Math.round(t * DIV);
const grid = t => Math.round(t * DIV) / DIV;
const typedToMidi = ({ step, alter, octave }) =>
  12 * (octave + 1) + SEMI[step] + alter;

function keyAlter(step, fifths) {
  const f = Math.max(-7, Math.min(7, fifths | 0));
  const idx = SHARP_ORDER.indexOf(step);
  if (f > 0) return idx < f ? 1 : 0;
  if (f < 0) return 6 - idx < -f ? -1 : 0;
  return 0;
}

function spell(midi, fifths) {
  const L = globalThis.Lesson;
  if (L && typeof L.spell === 'function' && typeof L.scale === 'function') {
    const res = L.spell(midi, fifths, L.scale(fifths));
    if (res && SEMI[res.step] !== undefined && typedToMidi(res) === midi) {
      return { step: res.step, alter: res.alter, octave: res.octave };
    }
  }
  const pc = ((midi % 12) + 12) % 12;
  for (const step of DIATONIC) {
    const alter = keyAlter(step, fifths);
    if (((SEMI[step] + alter) % 12 + 12) % 12 === pc) {
      const octave = Math.round((midi - SEMI[step] - alter) / 12) - 1;
      return { step, alter, octave };
    }
  }
  const [step, alter] = (fifths < 0 ? FLAT_NAMES : SHARP_NAMES)[pc];
  const octave = Math.round((midi - SEMI[step] - alter) / 12) - 1;
  return { step, alter, octave };
}

/* ---------- lengths (same grid and table as js/score-edit.js) ---------- */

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

/* ---------- comparing bars ---------- */

const voiceTicks = voice => voice.reduce((sum, ev) => sum + ticks(ev.d), 0);

function fits(bar, hand, size = bar.size) {
  const voices = bar?.[hand];
  if (!voices || !voices.length) return true;
  const needsT = ticks(size);
  if (voiceTicks(voices[0]) !== needsT) return false;
  for (let v = 1; v < voices.length; v++) {
    if (voiceTicks(voices[v]) > needsT) return false;
  }
  return true;
}

function noteList(bar, hand) {
  const out = [];
  const voices = bar?.[hand] || [];
  for (let vi = 0; vi < voices.length; vi++) {
    const voice = voices[vi];
    let t = 0;
    for (let ei = 0; ei < voice.length; ei++) {
      const ev = voice[ei];
      const d = ticks(ev.d);
      for (let ni = 0; ni < ev.notes.length; ni++) {
        const n = ev.notes[ni];
        out.push({ voice: vi, event: ei, note: ni, t, d, n, key: `${t}:${n.midi}:${d}` });
      }
      t += d;
    }
  }
  return out;
}

function signature(bar, hand) {
  return noteList(bar, hand).map(x => x.key).sort().join(' ');
}

function same(a, b, hand) {
  return signature(a, hand) === signature(b, hand);
}

function differ(now, bar, hand) {
  const counts = new Map();
  for (const x of noteList(now, hand)) {
    counts.set(x.key, (counts.get(x.key) || 0) + 1);
  }
  const out = [];
  for (const x of noteList(bar, hand)) {
    const left = counts.get(x.key) || 0;
    if (left > 0) {
      counts.set(x.key, left - 1);
    } else {
      out.push({ voice: x.voice, event: x.event, note: x.note });
    }
  }
  return out;
}

function distance(now, bar, hand) {
  const counts = new Map();
  for (const x of noteList(now, hand)) {
    counts.set(x.key, (counts.get(x.key) || 0) + 1);
  }
  let extra = 0;
  for (const x of noteList(bar, hand)) {
    const left = counts.get(x.key) || 0;
    if (left > 0) counts.set(x.key, left - 1);
    else extra++;
  }
  let missing = 0;
  for (const left of counts.values()) missing += left;
  return extra + missing;
}

/* ---------- cloning and merging ---------- */

function validTyped(n, key) {
  const t = n.typed;
  if (
    t &&
    typeof t === 'object' &&
    SEMI[t.step] !== undefined &&
    Number.isInteger(t.alter) &&
    Number.isInteger(t.octave) &&
    typedToMidi(t) === n.midi
  ) {
    return { step: t.step, alter: t.alter, octave: t.octave };
  }
  return spell(n.midi, key);
}

function cloneNote(n, key) {
  const out = { ...n, typed: validTyped(n, key) };
  if (Array.isArray(n.at)) out.at = n.at.slice();
  return out;
}

function cloneEvent(ev, key) {
  const out = { d: ev.d, notes: ev.notes.map(n => cloneNote(n, key)) };
  if (ev.acc) out.acc = true;
  if (ev.stac) out.stac = true;
  if (ev.skip) out.skip = true;
  return out;
}

function cloneVoice(voice, key) {
  return voice.map(ev => cloneEvent(ev, key));
}

function replaceHandBar(now, hand, voices, key) {
  const other = hand === 'right' ? 'left' : 'right';
  const out = {
    ...now,
    size: now.size,
    pulse: now.pulse,
    [other]: (now[other] || []).map(v => cloneVoice(v, key)),
    [hand]: voices,
  };
  if (now.pedal) out.pedal = now.pedal.map(m => m.slice());
  if (now.mid) out.mid = now.mid.map(m => m.slice());
  return out;
}

function buildFromSeen(now, hand, rep, key) {
  const oldNotes = noteList(now, hand);
  const sizeT = ticks(now.size);
  const nearT = ticks(0.02);
  const voices = rep[hand].map(voice => {
    let t = 0;
    return voice.map(ev => {
      const atT = t;
      const dT = ticks(ev.d);
      t += dT;
      const last = atT + dT >= sizeT - 2;
      const notes = ev.notes.map(n => {
        const o = oldNotes.find(y => y.n.midi === n.midi && Math.abs(y.t - atT) <= nearT);
        const held = last && oldNotes.some(y => y.n.midi === n.midi && y.n.tie && y.t + y.d >= sizeT - 2);
        const out = cloneNote(n, key);
        if (o) {
          if (out.at === undefined && o.n.at !== undefined) {
            out.at = Array.isArray(o.n.at) ? o.n.at.slice() : o.n.at;
          }
          if (o.n.marked) {
            if (o.n.finger !== undefined) out.finger = o.n.finger;
            out.marked = true;
          } else if (out.finger === undefined && o.n.finger !== undefined) {
            out.finger = o.n.finger;
          }
          if (o.n.tie) out.tie = true;
        }
        if (held) out.tie = true;
        return out;
      });
      const outEv = { d: ev.d, notes };
      if (ev.acc) outEv.acc = true;
      if (ev.stac) outEv.stac = true;
      if (ev.skip) outEv.skip = true;
      return outEv;
    });
  });
  return replaceHandBar(now, hand, voices, key);
}

/* ---------- synthesizing extra readings ---------- */

function makeSign(now, hand, key) {
  const notes = noteList(now, hand);
  if (!notes.some(x => x.n.unsure)) return null;

  const byTick = new Map();
  for (const x of notes) {
    let list = byTick.get(x.t);
    if (!list) {
      list = [];
      byTick.set(x.t, list);
    }
    list.push(x);
  }
  const tickOrder = [...byTick.keys()].sort((a, b) => a - b);

  const changes = new Map();
  const barAlter = new Map();

  for (const t of tickOrder) {
    const group = byTick.get(t);
    const nextAlters = [];
    for (const x of group) {
      const typed = validTyped(x.n, key);
      const pos = `${typed.step}:${typed.octave}`;
      let finalAlter = typed.alter;
      if (x.n.unsure) {
        const kAlter = keyAlter(typed.step, key);
        let want = null;
        if (typed.alter !== kAlter) {
          want = kAlter;
        } else if (barAlter.has(pos) && barAlter.get(pos) !== typed.alter) {
          want = barAlter.get(pos);
        }
        if (want !== null) {
          const newTyped = { step: typed.step, alter: want, octave: typed.octave };
          const newMidi = typedToMidi(newTyped);
          if (newMidi >= MIN_MIDI && newMidi <= MAX_MIDI) {
            changes.set(`${x.voice}:${x.event}:${x.note}`, { midi: newMidi, typed: newTyped });
            finalAlter = want;
          }
        }
      }
      nextAlters.push([pos, finalAlter]);
    }
    for (const [pos, alter] of nextAlters) {
      barAlter.set(pos, alter);
    }
  }

  if (!changes.size) return null;

  const voices = now[hand].map((voice, vi) =>
    voice.map((ev, ei) => {
      const outEv = {
        d: ev.d,
        notes: ev.notes.map((n, ni) => {
          const ch = changes.get(`${vi}:${ei}:${ni}`);
          const out = cloneNote(n, key);
          if (ch) {
            out.midi = ch.midi;
            out.typed = ch.typed;
            delete out.finger;
            delete out.marked;
            delete out.tie;
          }
          return out;
        }),
      };
      if (ev.acc) outEv.acc = true;
      if (ev.stac) outEv.stac = true;
      if (ev.skip) outEv.skip = true;
      return outEv;
    })
  );

  return replaceHandBar(now, hand, voices, key);
}

function rhythmCandidates(d) {
  const len = lengthOf(d);
  const out = [];
  const add = v => {
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return;
    const g = grid(v);
    if (ticks(g) === ticks(d)) return;
    if (!lengthOf(g)) return;
    if (!out.some(x => ticks(x) === ticks(g))) out.push(g);
  };
  add(d / 2);
  add(d * 2);
  if (len) {
    if (len.dots === 0) add(beats({ base: len.base, dots: 1, triplet: len.triplet }));
    if (len.dots > 0) add(beats({ base: len.base, dots: len.dots - 1, triplet: len.triplet }));
  }
  return out;
}

function makeRhythm(now, hand, key, usedSigs) {
  if (fits(now, hand, now.size)) return [];
  const voices = now[hand];
  if (!voices || !voices.length) return [];
  const hasUnsure = noteList(now, hand).some(x => x.n.unsure);
  const sizeT = ticks(now.size);
  const vLens = voices.map(voiceTicks);
  const out = [];
  const localSigs = new Set(usedSigs);

  for (let vi = 0; vi < voices.length; vi++) {
    let othersOk = true;
    for (let ov = 0; ov < voices.length; ov++) {
      if (ov === vi) continue;
      if (ov === 0 ? vLens[ov] !== sizeT : vLens[ov] > sizeT) {
        othersOk = false;
        break;
      }
    }
    if (!othersOk) continue;

    const voice = voices[vi];
    for (let ei = 0; ei < voice.length; ei++) {
      const ev = voice[ei];
      if (ev.skip) continue;
      if (hasUnsure && !ev.notes.some(n => n.unsure)) continue;
      const oldT = ticks(ev.d);
      for (const newD of rhythmCandidates(ev.d)) {
        const newLen = vLens[vi] - oldT + ticks(newD);
        const ok = vi === 0 ? newLen === sizeT : newLen <= sizeT;
        if (!ok) continue;
        const nextVoices = voices.map((v, k) =>
          k !== vi
            ? cloneVoice(v, key)
            : v.map((e, j) => cloneEvent(j === ei ? { ...e, d: newD } : e, key))
        );
        const bar = replaceHandBar(now, hand, nextVoices, key);
        const sig = signature(bar, hand);
        if (localSigs.has(sig)) continue;
        localSigs.add(sig);
        out.push({
          bar,
          kind: 'new',
          votes: 0,
          made: 'rhythm',
          _fit: true,
          _diff: distance(now, bar, hand),
          _sig: sig,
        });
      }
    }
  }

  out.sort((a, b) => a._diff - b._diff);
  return out;
}

/* ---------- main API ---------- */

function pickRep(list, hand, size) {
  let best = list[0];
  let bestFit = fits(best, hand, size) ? 1 : 0;
  let bestUnsure = noteList(best, hand).filter(x => x.n.unsure).length;
  for (let i = 1; i < list.length; i++) {
    const b = list[i];
    const f = fits(b, hand, size) ? 1 : 0;
    const u = noteList(b, hand).filter(x => x.n.unsure).length;
    if (f > bestFit || (f === bestFit && u < bestUnsure)) {
      best = b;
      bestFit = f;
      bestUnsure = u;
    }
  }
  return best;
}

const byRank = (a, b) =>
  (b._fit - a._fit) || (b.votes - a.votes) || (a._diff - b._diff);

function make(now, hand, seen, { key = 0, most = 3 } = {}) {
  const limit = Math.max(1, Number.isFinite(most) ? Math.floor(most) : 3);
  const want = limit - 1;
  const nowSig = signature(now, hand);

  const groups = new Map();
  for (const b of seen || []) {
    if (!b || !Array.isArray(b[hand])) continue;
    const sig = signature(b, hand);
    let list = groups.get(sig);
    if (!list) {
      list = [];
      groups.set(sig, list);
    }
    list.push(b);
  }

  if (groups.has('') && groups.get('').length < 2) {
    groups.delete('');
  }

  const nowVotes = groups.get(nowSig)?.length || 0;
  groups.delete(nowSig);

  const first = { bar: now, kind: 'now', votes: nowVotes, made: null };
  if (want === 0) return [first];

  const good = [];
  const bad = [];
  const usedGoodSigs = new Set([nowSig]);
  const usedBadSigs = new Set([nowSig]);

  for (const [sig, list] of groups) {
    const rep = pickRep(list, hand, now.size);
    const isFit = fits(rep, hand, now.size);
    const bar = buildFromSeen(now, hand, rep, key);
    const item = {
      bar,
      kind: 'new',
      votes: list.length,
      made: null,
      _fit: isFit ? 1 : 0,
      _diff: distance(now, bar, hand),
      _sig: sig,
    };
    if (isFit) {
      good.push(item);
      usedGoodSigs.add(sig);
    } else {
      bad.push(item);
      usedBadSigs.add(sig);
    }
  }

  good.sort(byRank);
  bad.sort(byRank);

  const synthGoal = Math.min(2, want);
  const badSynth = [];

  if (good.length < synthGoal) {
    const signBar = makeSign(now, hand, key);
    if (signBar) {
      const sig = signature(signBar, hand);
      const isFit = fits(signBar, hand, now.size);
      const item = {
        bar: signBar,
        kind: 'new',
        votes: 0,
        made: 'sign',
        _fit: isFit ? 1 : 0,
        _diff: distance(now, signBar, hand),
        _sig: sig,
      };
      if (isFit && !usedGoodSigs.has(sig)) {
        good.push(item);
        usedGoodSigs.add(sig);
      } else if (!isFit && !usedBadSigs.has(sig)) {
        badSynth.push(item);
        usedBadSigs.add(sig);
      }
    }
  }

  if (good.length < synthGoal) {
    const repairs = makeRhythm(now, hand, key, usedGoodSigs);
    for (const r of repairs) {
      if (good.length >= synthGoal) break;
      good.push(r);
      usedGoodSigs.add(r._sig);
    }
  }

  const pool = good.length ? good.sort(byRank) : [...bad, ...badSynth].sort(byRank);
  const chosen = pool.slice(0, want).map(({ bar, kind, votes, made }) => ({ bar, kind, votes, made }));
  return [first, ...chosen];
}

globalThis.Choices = { make, same, differ };
}
