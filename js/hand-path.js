// Where each hand sits through a part: it stays still while the fingers can reach, and travels as little as it can when they can't.
// Places are where finger 3 rests, in white keys (Lesson.keyPos). See hand-movement/RESEARCH.md.
{
const L = Lesson, GRID = 0.25, MOVE = 2.5, STRETCH = 1.2, EASE = 0.002, TINY = 1e4;
// How many white keys each finger can open away from its resting key, thumb first, while the palm stays still.
// The outer fingers' limits were read off the 3D hands (Pose.place); fingers 2 to 4 are held to a comfortable part of that, scaled by the hand's stretch.
// These four hands were measured. Every other one gets its limits from its own stretch, between or beyond them, so only size counts and never whose hand it is.
const OPEN = { large: [2, 1.4, 1, 1.2, 1.5], small: [1.5, 1.1, 0.8, 0.95, 1], older: [1.5, 0.95, 0.7, 0.8, 1], young: [1, 0.55, 0.4, 0.5, 0.5] };
const CLOSE = { large: [1.3, 1, 1, 1, 1.3], small: [1.2, 0.9, 0.8, 0.9, 1.2], older: [1.1, 0.85, 0.7, 0.85, 1.1], young: [1, 0.75, 0.4, 0.75, 1] }; // and how far it can fold in
const KNOWN = ['young', 'older', 'small', 'large'], spanOf = id => HandTypes.typeOf(id).room, limits = {};
function limit(table, type, f) {
  const x = spanOf(type), up = KNOWN.findIndex(k => spanOf(k) >= x), at = up < 0 ? KNOWN.length - 1 : Math.max(1, up), a = KNOWN[at - 1], b = KNOWN[at];
  return table[a][f] + (table[b][f] - table[a][f]) * (x - spanOf(a)) / (spanOf(b) - spanOf(a));
}
const limitsOf = type => { const { id } = HandTypes.typeOf(type); return limits[id] ||= { out: OPEN.large.map((_, f) => limit(OPEN, id, f)), back: CLOSE.large.map((_, f) => limit(CLOSE, id, f)) }; };
// Extra soft reach past a finger's comfortable limit when it opens outwards, never when it folds in (the thumb would meet finger 2): 0.5 key for a large adult, less for smaller hands.
const give = type => Math.max(0.1, 0.25 + 0.25 * (spanOf(type) - spanOf('young')) / (spanOf('large') - spanOf('young')));
// The places from which this finger reaches this key without moving the hand: [lowest, highest].
function reach(n, type) {
  const f = n.finger - 1, out = limitsOf(type).out[f], back = limitsOf(type).back[f], c = L.anchor([n]);
  return (f < 2) === (n.hand === 'right') ? [c - back, c + out] : [c - out, c + back];
}
// The places that serve every one of these notes. When none does, the middle of what is missing: every finger is then short by the same amount.
function zone(notes, type) {
  let lo = -Infinity, hi = Infinity; for (const n of notes) { const [a, b] = reach(n, type); lo = Math.max(lo, a); hi = Math.min(hi, b); }
  return lo > hi ? [(lo + hi) / 2, (lo + hi) / 2] : [lo, hi];
}
// One place for each of a hand's steps, looking ahead through the whole part.
function plan(steps, type) {
  let last = null; const rows = [], extra = give(type);
  steps.forEach((s, i) => {
    const notes = [...s.held, ...s.notes];
    // Soft reach lets a finger stretch a little past its limit, unless HandTypes.fit says the chord is too wide.
    const g = notes.length > 1 && HandTypes.fit(notes, type) === 'wide' ? 0 : extra;
    let rawLo = -Infinity, rawHi = Infinity, softLo = -Infinity, softHi = Infinity;
    for (const n of notes) {
      const [a, b] = reach(n, type), up = n.finger < 3 === (n.hand === 'right'); // up: this finger opens when the hand sits higher
      rawLo = Math.max(rawLo, a); rawHi = Math.min(rawHi, b); softLo = Math.max(softLo, up ? a : a - g); softHi = Math.min(softHi, up ? b + g : b);
    }
    const [lo, hi] = rawLo > rawHi ? [(rawLo + rawHi) / 2, (rawLo + rawHi) / 2] : [rawLo, rawHi];
    const ease = Math.max(lo, Math.min(hi, L.anchor(notes))), spots = [];
    if (softLo <= softHi) for (let x = Math.ceil((softLo - 1e-6) / GRID) * GRID; x <= softHi + 1e-6; x += GRID) spots.push(x);
    if (!spots.length) spots.push(Math.round((rawLo + rawHi) / 2 / GRID) * GRID);
    const spotSet = new Set(spots), before = steps[i - 1], wide = Math.max(0.5, (hi - lo) / 2);
    const rest = before && !s.held.length && Math.max(...[...before.held, ...before.notes].map(n => n.t + n.d)) < s.t - 1e-6;
    const row = spots.map(x => {
      let cost = 0, from = -1;
      if (last) {
        cost = Infinity;
        last.forEach((p, j) => {
          if (!Number.isFinite(p.cost)) return;
          const d = Math.abs(x - p.x), serves = spotSet.has(p.x) && p.x >= lo - 1e-6 && p.x <= hi + 1e-6;
          // Stay put while the old place still serves, except in a rest when moving saves a later move.
          if (!rest && serves && d > 1e-6) return;
          const move = d > 1e-6 ? MOVE * (rest ? 0.7 : 1) + d + (d <= 0.5 + 1e-6 ? TINY : 0) : 0;
          const c = p.cost + move;
          if (c < cost) { cost = c; from = j; }
        });
      }
      const over = g > 0 && softLo <= softHi ? Math.max(0, rawLo - x, x - rawHi) : 0;
      const stretch = over > 0 ? STRETCH * (Math.min(over, g) / g) ** 2 : 0;
      return { x, from, cost: cost + stretch + EASE * ((x - ease) / wide) ** 2 };
    });
    rows.push(row); last = row;
  });
  const out = []; if (!last) return out;
  let k = last.reduce((b, p, i) => p.cost < last[b].cost ? i : b, 0); for (let i = rows.length - 1; i >= 0; i--) { out.push(rows[i][k].x); k = rows[i][k].from; }
  return out.reverse();
}
// The keys the idle fingers can wait over: what each plays next, or played last, while the hand stays where it is.
function waiting(steps, places, i) {
  const s = steps[i], busy = new Set([...s.held, ...s.notes].map(n => n.finger)), out = [], look = d => {
    for (let k = i + d, left = 12; steps[k] && places[k] === places[i] && left; k += d, left--) for (const n of steps[k].notes) if (!busy.has(n.finger)) { busy.add(n.finger); out.push(n); }
  };
  look(1); look(-1); return out;
}
// Smooth minimum of two positive numbers, always strictly below both.
const smin = (a, b) => { const m = Math.min(a, b), M = Math.max(a, b); return m / (1 + (m / M) ** 8) ** 0.125; };
// When a hand move starts (leave seconds before the next note) and how long it glides (take).
// Keeps the hand on its old key long enough for a learner to see it, more so when the fingers cannot hold on.
function timing(go, gap, stays) {
  if (!(gap > 0)) return { leave: 0, take: 0 };
  const t0 = 0.34 + 0.13 * Math.tanh(Math.abs(go) / 9), cap = (stays ? 0.8 : 0.6) * gap;
  const leave = smin(t0 + 0.31, cap), take = smin(t0, leave * 0.88);
  return { leave, take };
}
globalThis.HandPath = { spanOf, reach, zone, plan, waiting, timing, OPEN, CLOSE };
}
