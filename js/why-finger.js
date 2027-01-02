// One short, true reason why a note has its finger number, in plain English for a beginner.
// Uses a fixed set of 24 sentence templates (holes only for numbers, keys and fingers) so translations stay small.
{
const L = Lesson, HP = HandPath, HT = HandTypes, EPS = 1e-6;
const KINDS = ['under', 'over', 'octave', 'chord', 'hold', 'swap', 'repeat', 'black', 'run', 'stretch', 'jump', 'place'];

const keyOf = n => n.name || L.letter(n.midi);
const keyDist = (a, b) => Math.abs(L.keyPos(b.midi) - L.keyPos(a.midi));
const sameNote = (a, b) => a === b || (a.midi === b.midi && a.finger === b.finger && a.t === b.t && (a.id === undefined || b.id === undefined || a.id === b.id));
const noRest = (a, b) => a.t + a.d >= b.t - EPS;

// Cache single-hand projections and HandPath.plan per steps array so whole-song checks stay fast.
const projCache = new WeakMap(), planCache = new WeakMap();

function normalize(steps, i, hand) {
  let byHand = projCache.get(steps);
  if (!byHand) projCache.set(steps, byHand = {});
  let info = byHand[hand];
  if (!info) {
    let single = true;
    for (let k = 0; k < steps.length && single; k++) {
      const s = steps[k];
      if (!s || !Array.isArray(s.notes) || !Array.isArray(s.held)) return null;
      if (s.notes.some(n => n.hand !== hand) || s.held.some(n => n.hand !== hand)) single = false;
    }
    if (single) info = { steps, map: null };
    else {
      const out = [], map = new Map();
      for (let k = 0; k < steps.length; k++) {
        const s = steps[k], notes = s.notes.filter(n => n.hand === hand);
        if (!notes.length) continue;
        map.set(k, out.length);
        out.push({ ...s, notes, held: s.held.filter(n => n.hand === hand) });
      }
      info = { steps: out, map };
    }
    byHand[hand] = info;
  }
  const idx = info.map ? info.map.get(i) : i;
  return idx === undefined || idx < 0 || idx >= info.steps.length ? null : { steps: info.steps, i: idx };
}

function placesOf(steps, handId) {
  const id = HT.typeOf(handId).id;
  let byType = planCache.get(steps);
  if (!byType) planCache.set(steps, byType = {});
  return byType[id] || (byType[id] = HP.plan(steps, id));
}

function isStep(a, b, side) {
  if (!noRest(a, b)) return false;
  const dm = b.midi - a.midi, ad = Math.abs(dm);
  if (ad < 1 || ad > 2) return false;
  const dk = keyDist(a, b);
  if (dk < 0.5 - EPS || dk > 1.5 + EPS) return false;
  return (b.finger - a.finger) * side === Math.sign(dm);
}

function isStretch(a, b, handId, side) {
  if (!noRest(a, b)) return false;
  const dm = b.midi - a.midi, df = b.finger - a.finger;
  if (dm * side * df <= 0) return false;
  if (keyDist(a, b) < Math.abs(df) + 0.9 - EPS) return false;
  return HT.fit([a, b], handId) !== 'wide';
}

function of(rawSteps, rawI, note, handId) {
  if (!Array.isArray(rawSteps) || !Number.isInteger(rawI) || rawI < 0 || rawI >= rawSteps.length) return null;
  if (!note || (note.hand !== 'right' && note.hand !== 'left')) return null;
  if (!Number.isInteger(note.finger) || note.finger < 1 || note.finger > 5) return null;

  const hand = note.hand, side = hand === 'right' ? 1 : -1;
  const norm = normalize(rawSteps, rawI, hand);
  if (!norm) return null;
  const { steps, i } = norm, cur = steps[i], curNotes = cur.notes, curHeld = cur.held;
  if (!curNotes.some(n => sameNote(n, note))) return null;

  const prev = i > 0 ? steps[i - 1] : null, next = i + 1 < steps.length ? steps[i + 1] : null;
  const single = curNotes.length === 1 && curHeld.length === 0;
  const prevSingle = prev && prev.notes.length === 1 ? prev.notes[0] : null;
  const nextSingle = next && next.notes.length === 1 ? next.notes[0] : null;

  // 1. under: thumb passes under finger 2-4 going outward, with at least one outward note following.
  if (single && prevSingle && noRest(prevSingle, note) && note.finger === 1 && prevSingle.finger >= 2 && prevSingle.finger <= 4
      && (note.midi - prevSingle.midi) * side > 0 && keyDist(prevSingle, note) <= 3 + EPS) {
    let count = 0, ref = note;
    for (let k = i + 1; k < steps.length; k++) {
      const s = steps[k];
      if (s.notes.length !== 1) break;
      const m = s.notes[0];
      if (!noRest(ref, m) || (m.midi - ref.midi) * side <= 0 || m.finger <= ref.finger) break;
      count++; ref = m;
    }
    if (count >= 2) return { kind: 'under', say: `Your thumb goes under finger ${prevSingle.finger} here, so you have fingers left for the next ${count} notes.` };
    if (count === 1) {
      const nxt = steps[i + 1].notes[0];
      return { kind: 'under', say: `Your thumb goes under finger ${prevSingle.finger} here, ready for ${keyOf(nxt)} with finger ${nxt.finger}.` };
    }
  }

  // 2. over: finger 2-4 crosses over the thumb going inward.
  if (single && prevSingle && noRest(prevSingle, note) && prevSingle.finger === 1 && note.finger >= 2 && note.finger <= 4
      && (note.midi - prevSingle.midi) * side < 0 && keyDist(prevSingle, note) <= 3 + EPS) {
    if (nextSingle && noRest(note, nextSingle) && (nextSingle.midi - note.midi) * side < 0) {
      return {
        kind: 'over',
        say: side === 1
          ? `Finger ${note.finger} crosses over your thumb, because the tune goes on down.`
          : `Finger ${note.finger} crosses over your thumb, because the tune goes on up.`,
      };
    }
    return { kind: 'over', say: `Finger ${note.finger} crosses over your thumb to play ${keyOf(note)} after ${keyOf(prevSingle)}.` };
  }

  // 3. octave: thumb and little finger span 12 semitones in hand order (together, held, or adjacent).
  if (note.finger === 1 || note.finger === 5) {
    const isOct = o => !sameNote(o, note) && o.finger === 6 - note.finger && (o.midi - note.midi) * side === (o.finger - note.finger) * 3;
    const hit = curNotes.some(isOct) || curHeld.some(isOct)
      || (single && prevSingle && noRest(prevSingle, note) && isOct(prevSingle))
      || (single && nextSingle && noRest(note, nextSingle) && isOct(nextSingle));
    if (hit) return { kind: 'octave', say: 'Thumb and little finger reach the eight keys of this octave.' };
  }

  // 4. chord: 2+ notes struck together with fingers strictly in hand order.
  if (curNotes.length >= 2) {
    const sorted = [...curNotes].sort((a, b) => (a.midi - b.midi) * side);
    const inOrder = sorted.every((n, k) => !k || (n.midi !== sorted[k - 1].midi && n.finger > sorted[k - 1].finger));
    if (inOrder) {
      const skipOne = sorted.length >= 3 && sorted.every((n, k) => !k || (Math.abs(keyDist(sorted[k - 1], n) - 2) < EPS && n.finger - sorted[k - 1].finger === 2));
      if (skipOne) return { kind: 'chord', say: 'These fingers fit this chord: one key free between each.' };
      if (sorted.length === 2) {
        const other = sameNote(sorted[0], note) ? sorted[1] : sorted[0];
        return { kind: 'chord', say: `Finger ${note.finger} plays ${keyOf(note)} with finger ${other.finger} on ${keyOf(other)}, keeping your fingers in order.` };
      }
      return { kind: 'chord', say: `These ${sorted.length} fingers sit in order across this chord, with finger ${note.finger} on ${keyOf(note)}.` };
    }
  }

  // 5. hold: another note stays down while this free finger plays in order beside it.
  if (curNotes.length === 1 && curHeld.length > 0) {
    const valid = curHeld.every(h => h.finger !== note.finger && h.midi !== note.midi && (note.midi - h.midi) * side * (note.finger - h.finger) > 0);
    if (valid) {
      const h = curHeld.reduce((a, b) => Math.abs(b.midi - note.midi) < Math.abs(a.midi - note.midi) ? b : a);
      return {
        kind: 'hold',
        say: h.midi < note.midi
          ? `Keep ${keyOf(h)} down below, so finger ${note.finger} is free for ${keyOf(note)}.`
          : `Keep ${keyOf(h)} down above, so finger ${note.finger} is free for ${keyOf(note)}.`,
      };
    }
  }

  // 6. swap: a new finger on the same key makes room for the direction the tune goes next.
  if (curNotes.length === 1 && prev) {
    const p = prev.notes.find(n => n.midi === note.midi && n.finger !== note.finger);
    if (p) {
      const need = (p.finger - note.finger) * side;
      let target = null;
      for (let k = i + 1; k < steps.length && k <= i + 4; k++) {
        const ns = steps[k].notes;
        if (ns.length === 1 && ns[0].midi === note.midi) continue;
        if (ns.length && ns.every(m => (m.midi - note.midi) * need > 0)) {
          target = ns.reduce((a, b) => (b.midi - a.midi) * need > 0 ? b : a);
        }
        break;
      }
      if (target) return { kind: 'swap', say: `Switching from finger ${p.finger} to ${note.finger} on ${keyOf(note)} makes room for ${keyOf(target)} ahead.` };
    }
  }

  // 7. repeat: same key again with the same finger.
  if (single && prevSingle && prevSingle.midi === note.midi && prevSingle.finger === note.finger) {
    return { kind: 'repeat', say: `Same ${keyOf(note)} again with finger ${note.finger}, so your hand can stay still.` };
  }

  // 8. black: a longer finger (2, 3 or 4) takes a black key instead of the short thumb.
  if (curNotes.length === 1 && L.isBlack(note.midi) && note.finger >= 2 && note.finger <= 4) {
    return { kind: 'black', say: `This key is black, and the thumb is short, so finger ${note.finger} plays ${keyOf(note)}.` };
  }

  // 9. run: adjacent keys in a row, one finger per key.
  if (curNotes.length === 1) {
    const stepDir = (aIdx, bIdx) => {
      const a = steps[aIdx].notes, b = steps[bIdx].notes;
      if (a.length !== 1 || b.length !== 1) return 0;
      return isStep(a[0], b[0], side) ? Math.sign(b[0].midi - a[0].midi) : 0;
    };
    let best = 1;
    for (const dir of [1, -1]) {
      let lo = i, hi = i;
      while (lo > 0 && stepDir(lo - 1, lo) === dir) lo--;
      while (hi + 1 < steps.length && stepDir(hi, hi + 1) === dir) hi++;
      if (hi - lo + 1 > best) best = hi - lo + 1;
    }
    if (best >= 3) return { kind: 'run', say: `${best} keys in a row, so each finger has its own key.` };
    if (i + 1 < steps.length && stepDir(i, i + 1)) {
      const nxt = steps[i + 1].notes[0];
      return { kind: 'run', say: `Finger ${note.finger} on ${keyOf(note)} steps right onto finger ${nxt.finger} on ${keyOf(nxt)}.` };
    }
    if (i > 0 && stepDir(i - 1, i)) {
      const prv = steps[i - 1].notes[0];
      return { kind: 'run', say: `Finger ${note.finger} follows finger ${prv.finger} onto the next key, ${keyOf(note)}.` };
    }
  }

  // 10. stretch: hand opens wider than one key per finger while still fitting this hand size.
  if (single) {
    if (prevSingle && isStretch(prevSingle, note, handId, side)) {
      return { kind: 'stretch', say: `Open your hand a little wider from ${keyOf(prevSingle)} (finger ${prevSingle.finger}) to reach ${keyOf(note)}.` };
    }
    if (nextSingle && isStretch(note, nextSingle, handId, side)) {
      return { kind: 'stretch', say: `Finger ${note.finger} on ${keyOf(note)} lets your hand open wide enough for ${keyOf(nextSingle)} next.` };
    }
  }

  // 11. jump: the hand moves to a new place on the keyboard.
  const places = placesOf(steps, handId);
  if (curNotes.length === 1 && i > 0) {
    const go = places[i] - places[i - 1];
    const slide = prevSingle && prevSingle.finger === note.finger && prevSingle.midi !== note.midi ? note.midi - prevSingle.midi : 0;
    const dir = Math.abs(go) > 0.5 ? go : slide;
    if (dir > 0) return { kind: 'jump', say: `Your hand moves up here, so finger ${note.finger} lands on ${keyOf(note)}.` };
    if (dir < 0) return { kind: 'jump', say: `Your hand moves down here, so finger ${note.finger} lands on ${keyOf(note)}.` };
  }

  // 12. place: the hand sits in one spot, and this key falls under this finger.
  if (curNotes.length === 1) {
    const x = places[i], [rLo, rHi] = HP.reach(note, handId), anc = L.anchor([note]);
    if (x >= rLo - EPS && x <= rHi + EPS) {
      let lo = i, hi = i;
      while (lo > 0 && Math.abs(places[lo - 1] - x) <= EPS) lo--;
      while (hi + 1 < steps.length && Math.abs(places[hi + 1] - x) <= EPS) hi++;
      let hasOther = false;
      for (let k = lo; k <= hi && !hasOther; k++) if (steps[k].notes.some(n => n.midi !== note.midi)) hasOther = true;
      if (hasOther) {
        if (i > lo) {
          return {
            kind: 'place',
            say: Math.abs(anc - x) <= 0.5 + EPS
              ? `Your hand stays in place here, so ${keyOf(note)} sits right under finger ${note.finger}.`
              : `Your hand stays in place here, so finger ${note.finger} can reach ${keyOf(note)}.`,
          };
        }
        for (let k = i + 1; k <= hi; k++) {
          const other = steps[k].notes.find(n => n.midi !== note.midi);
          if (other) return { kind: 'place', say: `Your hand starts here, with finger ${note.finger} on ${keyOf(note)} ready for ${keyOf(other)}.` };
        }
      }
    }
  }

  return null;
}

globalThis.WhyFinger = { of, KINDS };
}
