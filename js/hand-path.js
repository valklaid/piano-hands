// Where each hand sits through a part: it stays still while the fingers can reach, and travels as little as it can when they can't.
// Places are where finger 3 rests, in white keys (Lesson.keyPos). See hand-movement/RESEARCH.md.
{
const L = Lesson, GRID = 0.25;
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
  let last = null; const rows = [];
  steps.forEach((s, i) => {
    const notes = [...s.held, ...s.notes], [lo, hi] = zone(notes, type), ease = Math.max(lo, Math.min(hi, L.anchor(notes))), before = steps[i - 1], spots = [];
    for (let x = Math.ceil(lo / GRID) * GRID; x <= hi + 1e-9; x += GRID) spots.push(x); if (!spots.length) spots.push(Math.round((lo + hi) / 2 / GRID) * GRID);
    const rest = before && Math.max(...before.notes.map(n => n.t + n.d)) < s.t - 1e-6, wide = Math.max(0.5, (hi - lo) / 2);
    // A finger that plays two different keys in a row takes the hand with it.
    const same = before && before.notes.length === 1 && s.notes.length === 1 && before.notes[0].finger === s.notes[0].finger ? L.keyPos(s.notes[0].midi) - L.keyPos(before.notes[0].midi) : 0;
    const row = spots.map(x => {
      let cost = 0, from = -1;
      if (last) { cost = Infinity; last.forEach((p, j) => { const d = Math.abs(x - p.x), c = p.cost + (d > 1e-6 ? 0.35 + d + Math.max(0, d - 3) * 0.5 : 0) * (rest ? 0.7 : 1) + (same ? Math.abs(x - p.x - same) * 0.6 : 0); if (c < cost) { cost = c; from = j; } }); }
      return { x, from, cost: cost + 0.12 * ((x - ease) / wide) ** 2 };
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
globalThis.HandPath = { spanOf, reach, zone, plan, waiting, OPEN, CLOSE };
}
