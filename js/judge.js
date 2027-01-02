// Decides what the learner played: right, wrong, missed or not sure. No sound or drawing in here.
// steps: from Lesson.steps. waitFor: stay on a step until all its notes are in. source: 'cable' or 'microphone', which is never sure enough to say "missed".
// others: steps of the hand that isn't practised, so that playing it too isn't wrong. time: beats to seconds. from: first step to judge.
{
const EARLY = 0.35, LATE = 0.45, SLOW = 0.9; // seconds. SLOW: the microphone answers a moment after the note.
function create({ steps, waitFor = false, source = 'cable', others = [], time = b => b, from = 0 }) {
  const mic = source === 'microphone', list = steps.map((s, step) => s.notes.map(note => ({ note, step, t: time(s.t), state: '' }))), down = new Set();
  const slipped = new Set(); let index = from, now = -Infinity, wrong = 0, closed = from; // closed: steps before this are finished in play-along
  const J = { onchange: null, onstep: null, get index() { return index; }, get done() { return index >= list.length; } };
  const set = (x, state) => { if (x.state === state && state !== 'unsure') return; x.state = state; J.onchange?.({ note: x.note, state, step: x.step }); };
  const full = i => list[i].every(x => x.state === 'right');
  const next = () => { const i = index++; J.onstep?.(i); };
  const open = x => !x.state || x.state === 'unsure';
  const mine = when => waitFor ? list[index] || [] : list.slice(from).flat().filter(x => when >= x.t - EARLY && when <= x.t + LATE);
  const otherHand = (midi, when) => waitFor ? others.some(s => s.t >= (index ? steps[index - 1].t : -Infinity) - 1e-6 && s.t <= (steps[index + 1]?.t ?? Infinity) && s.notes.some(n => n.midi === midi)) : others.some(s => when >= time(s.t) - EARLY && when <= time(s.t) + LATE && s.notes.some(n => n.midi === midi));
  // when: the beat it was played at (only for playing along). sure: false when the microphone could not tell.
  J.play = (midi, when, sure = true) => {
    if (!mic) { if (down.has(midi)) return; down.add(midi); }
    if (J.done && waitFor) return; const at = waitFor ? 0 : when == null ? now : time(when), near = mine(at), dist = x => Math.abs(x.t - at);
    const x = near.filter(x => x.note.midi === midi && open(x)).sort((a, b) => a.t - b.t)[0]; // the oldest one still open, so a late first press can't use up the second of two quick notes
    if (x) { for (const y of near) if (y.step === x.step && y.note.midi === midi) set(y, sure ? 'right' : 'unsure'); // one key can belong to both hands
 if (sure && full(x.step)) { if (waitFor) next(); else J.onstep?.(x.step); } return; }
    if (!sure || near.some(x => x.note.midi === midi) || otherHand(midi, at)) return; // already in, or not ours to judge
    if (mic) { const o = near.filter(x => (x.note.midi - midi) % 12 === 0); if (o.length) { const c = o.sort((a, b) => dist(a) - dist(b))[0]; for (const x of o) if (x.step === c.step && !x.state) set(x, 'unsure'); return; } } // it can't tell octaves apart
    const step = waitFor ? index : near.sort((a, b) => dist(a) - dist(b))[0]?.step ?? -1; wrong++; slipped.add(step); J.onchange?.({ note: { midi }, state: 'wrong', step });
  };
  J.release = midi => { down.delete(midi); };
  // Playing along: call often with the beat now.
  J.at = beat => {
    if (waitFor) return; now = time(beat);
    for (; closed < list.length && now > list[closed][0].t + LATE + (mic ? SLOW : 0); closed++) for (const x of list[closed]) if (!x.state) set(x, mic ? 'unsure' : 'missed');
    index = Math.max(index, closed);
  };
  J.skip = () => { if (J.done) return; for (const x of list[index]) if (open(x)) set(x, 'skipped'); if (!waitFor) closed = Math.max(closed, index + 1); next(); };
  // The keys to listen for, at a beat or now.
  J.expected = beat => [...new Set(mine(beat == null ? now : time(beat)).filter(x => waitFor || x.state !== 'right').map(x => x.note.midi))];
  J.result = () => { const c = { right: 0, wrong, missed: 0, unsure: 0, skipped: 0 }; for (const x of list.flat()) if (x.state) c[x.state]++; const checked = c.right + c.wrong + c.missed; return { ...c, checked, share: checked ? c.right / checked : null }; };
  // For js/slips.js: every note heard for sure. A wrong key counts against one note of its step. Nothing is given when hardly anything was right: then nobody was really playing.
  J.slips = () => { const c = J.result(), used = new Set(); if (!c.right || c.right < c.checked / 4) return []; return list.flat().filter(x => x.state === 'right' || x.state === 'missed').map(x => { const off = x.state === 'right' && slipped.has(x.step) && !used.has(x.step); if (off) used.add(x.step); return { bar: x.note.bar, hand: x.note.hand, state: off ? 'wrong' : x.state }; }); };
  return J;
}
globalThis.Judge = { create };
}
