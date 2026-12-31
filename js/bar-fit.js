// Finds the note lengths that make a bar read from a picture add up. Lengths are the hardest thing to see in a blurry picture, but two things
// help: every bar must be full, and notes of both hands that are drawn above each other start together. The cheapest set of changes wins:
// cheap when the reader itself was in doubt (its other guesses are in `alt`), dear when it was sure.
{
const T = 48, PLAIN = [4, 3, 2, 1.5, 1, 0.75, 0.5, 0.375, 0.25, 0.125, 1 / 3, 2 / 3, 1 / 6], LIMIT = 14;
const tick = d => Math.round(d * T), step = g => Math.min(...g.ds), clash = 4;
const spots = b => { let t = 0; return b.groups.map(g => { const at = t; t += tick(step(g)); return at; }); };
// How well a start fits what stands above or below it in the other hand.
function against(x, t, other, u) {
  if (x === null || !other) return 0; let cost = 0, left = -1, right = Infinity;
  for (const o of other) { const gap = o.x - x; if (Math.abs(gap) < 0.7 * u) return o.t === t ? -1 : clash; if (gap < -1.2 * u) left = Math.max(left, o.t); else if (gap > 1.2 * u) right = Math.min(right, o.t); }
  if (t <= left) cost += clash; if (t >= right) cost += clash; return cost;
}
// One hand of one bar: the cheapest lengths that fill it. Gives { cost, steps: [length or null], gaps: [silence before each group, and at the end] }
function solve(b, size, other, u) {
  const full = tick(size), n = b.groups.length; let row = new Map([['0,1', { t: 0, k: 1, cost: 0, was: null }]]);
  const put = (map, s) => { const key = s.t + ',' + s.k, o = map.get(key); if (!o || s.cost < o.cost) map.set(key, s); };
  for (let i = 0; i <= n; i++) {
    const wide = new Map(row); // a silence the reader missed
    for (const s of row.values()) for (const d of [2, 1, 0.5, 0.25]) if (s.t + tick(d) <= full) put(wide, { t: s.t + tick(d), k: 1, cost: s.cost + (i === n || !i ? 6 : 7), was: s, gap: d });
    if (i === n) { row = wide; break; }
    const g = b.groups[i], now = step(g), next = new Map(), ways = new Map([[now, Math.min(3, -Math.log(g.p ?? 0.9))]]);
    for (const [d, p] of g.alt || []) if (d && !ways.has(d)) ways.set(d, Math.min(7, 0.7 - Math.log(p)));
    for (const d of PLAIN) if (!ways.has(d)) ways.set(d, d === now * 2 || d === now / 2 ? 6 : 7);
    for (const s of wide.values()) {
      const c = s.cost + against(g.x, s.t, other, u); if (c > LIMIT * 2) continue;
      for (const [d, p] of ways) { const t = s.t + tick(d); if (t > full) continue; const k = Math.round(d / now * 100) / 100; put(next, { t, k, cost: c + (k !== 1 && k === s.k ? Math.min(p, 1.5) : p), was: s, d }); }
    }
    row = next; if (!row.size) return null;
  }
  let best = null; for (const s of row.values()) if (s.t === full && (!best || s.cost < best.cost)) best = s; if (!best) return null;
  const steps = [], gaps = Array(n + 1).fill(0); let i = n; for (let s = best; s.was; s = s.was) if (s.gap) gaps[i] += s.gap; else { steps[--i] = s.d; }
  return { cost: best.cost, steps, gaps };
}
const price = (b, other, u) => { const at = spots(b); return b.groups.reduce((c, g, i) => c + Math.min(3, -Math.log(g.p ?? 0.9)) + against(g.x, at[i], other, u), 0); };
const marks = b => { const at = spots(b); return b.groups.map((g, i) => ({ x: g.x, t: at[i] })).filter(o => o.x !== null); };
function apply(b, { steps, gaps }) {
  const groups = []; let changed = false;
  b.groups.forEach((g, i) => {
    if (gaps[i]) { groups.push({ notes: [], ds: [gaps[i]], slur: '', x: null, mended: true }); changed = true; }
    const old = step(g), d = steps[i]; if (Math.abs(d - old) > 1e-6) { const fit = v => Math.abs(v - old) < 1e-6 || v < d ? d : v; g = { ...g, ds: g.ds.map(fit), notes: g.notes.map(n => ({ ...n, d: fit(n.d), unsure: true })), mended: true }; changed = true; }
    groups.push(g);
  });
  if (gaps.at(-1)) { groups.push({ notes: [], ds: [gaps.at(-1)], slur: '', x: null, mended: true }); changed = true; }
  return changed ? { ...b, groups, beats: Math.round(groups.reduce((s, g) => s + step(g), 0) * 960) / 960, mended: true } : b;
}
// right, left: bars as js/picture-song.js reads them (left may be missing). voices(bar) tells that a bar is already right with two voices. Gives [right, left].
function fix(right, left, size, u, voices = () => false) {
  const still = b => !b || b.groups.some(g => g.whole) || voices(b), full = b => b && Math.abs(b.beats - size) < 1e-3, all = [right, left], free = all.map(b => !still(b) && b.groups.length < 40);
  let best = all, low = Infinity; const steady = b => b && !b.groups.some(g => g.whole) && full(b);
  if (all.every((b, i) => !free[i] || full(b) && !b.groups.some((g, k) => against(g.x, spots(b)[k], steady(all[1 - i]) ? marks(all[1 - i]) : null, u) > 0))) return all; // nothing to mend
  // Trust one hand first, fit the other to it, and then the other way round.
  for (const order of [[0, 1], [1, 0]]) {
    const now = [...all]; let cost = 0;
    for (const i of [...order, order[0]]) {
      if (!free[i]) continue; const o = now[1 - i], other = o && steady(o) ? marks(o) : null, s = solve(all[i], size, other, u); if (!s) continue;
      now[i] = apply(all[i], s);
    }
    for (const i of [0, 1]) if (now[i] && free[i]) { cost += full(now[i]) ? 0 : 20; const o = now[1 - i], s = solve(all[i], size, o && steady(o) ? marks(o) : null, u); cost += s ? s.cost : 0; }
    if (cost < low) { low = cost; best = now; }
  }
  return best.map((b, i) => { if (b === all[i]) return b; const o = best[1 - i], s = solve(all[i], size, o && steady(o) ? marks(o) : null, u), was = price(all[i], o && steady(o) ? marks(o) : null, u); return s && (s.cost - was < LIMIT && !full(all[i]) || full(all[i]) && s.cost < was - 2) ? b : all[i]; });
}
// Old prints often leave out the 3 over triplets, so a bar looks too long: three equal notes in a row that start on a beat then take the time of two. Gives the bar with
// its triplets, or null when they don't fill the bar exactly or don't stand where the other hand's notes say.
function threes(b, size, other, u) {
  const groups = [...b.groups]; let t = 0, found = false;
  for (let i = 0; i < groups.length; i++) {
    const d = step(groups[i]), run = groups.slice(i, i + 3), even = n => Math.abs(n - Math.round(n)) < 1e-3;
    if (run.length === 3 && d <= 1 && even(Math.log2(d)) && run.every(g => step(g) === d) && even(t / (2 * d))) {
      const short = v => v === d ? d * 2 / 3 : v; run.forEach((g, k) => { groups[i + k] = { ...g, ds: g.ds.map(short), notes: g.notes.map(n => ({ ...n, d: short(n.d) })) }; }); t += 2 * d; i += 2; found = true;
    } else t += d;
  }
  if (!found || Math.abs(t - size) > 1e-3) return null; const out = { ...b, groups, beats: size }, at = spots(out), stand = other && !other.groups.some(g => g.whole) ? marks(other) : null;
  return groups.some((g, i) => against(g.x, at[i], stand, u) > 0) ? null : out;
}
// Beams are misread alike all through a bar: when every note of one length has to be half or twice as long, and that alone fills the bar, change them together.
function beams(b, size, other, u) {
  const stand = other && other.groups.length > 1 && !other.groups.some(g => g.whole) ? marks(other) : null, found = [];
  for (const d of new Set(b.groups.map(step))) for (const k of [0.5, 2]) {
    const same = b.groups.filter(g => step(g) === d); if (d > 1 || same.length < 3 || Math.abs(b.beats + same.length * d * (k - 1) - size) > 1e-3) continue;
    const steps = b.groups.map(g => step(g) === d ? d * k : step(g)), out = apply(b, { steps, gaps: Array(steps.length + 1).fill(0) }), at = spots(out); if (!out.groups.some((g, i) => against(g.x, at[i], stand, u) > 0)) found.push(out);
  }
  return found.length === 1 ? found[0] : null;
}
// Bar lines run through both staffs, so both hands of a line have the same bars at the same places. A bar line only one hand has is either
// one too many there, or one the other hand missed. Gives [right, left] with as many bars each; `guess` marks the bars that were cut, joined or left empty.
const sum = groups => Math.round(groups.reduce((t, g) => t + step(g), 0) * 960) / 960;
const join = (a, b) => ({ ...a, groups: [...a.groups, ...b.groups], beats: sum([...a.groups, ...b.groups]), end: b.end, repeat: a.repeat || b.repeat, drop: a.drop || b.drop, grace: a.grace + b.grace, guess: true });
function split(b, x, size, u) {
  let cut = -1, low = Infinity, t = 0;
  for (let i = 1; i < b.groups.length; i++) { t += step(b.groups[i - 1]); let c = Math.abs(t - size); b.groups.forEach((g, k) => { if (g.x !== null && (k < i ? g.x > x - 0.3 * u : g.x < x)) c += 5; }); if (c < low) { low = c; cut = i; } }
  if (cut < 0) return null; const a = b.groups.slice(0, cut), c = b.groups.slice(cut);
  return [{ ...b, groups: a, beats: sum(a), end: x, repeat: false, guess: true }, { ...b, groups: c, beats: sum(c), time: 0, grace: 0, clef: undefined, guess: true }];
}
function pair(right, left, size, u, even) {
  const R = right.length, L = left.length, off = (a, b) => a.end == null || b.end == null ? 1 : Math.abs(a.end - b.end) < 1.5 * u ? 0 : Math.min(8, 2 + Math.abs(a.end - b.end) / (4 * u));
  const D = Array.from({ length: R + 1 }, () => Array(L + 1).fill(null)); D[0][0] = { c: 0 };
  for (let i = 0; i <= R; i++) for (let j = 0; j <= L; j++) { const at = D[i][j]; if (!at) continue;
    for (const [a, b, c] of [[1, 1, 0], [1, 0, 5], [0, 1, 5], [2, 1, 2], [1, 2, 2]]) { const p = i + a, q = j + b; if (p > R || q > L) continue; const cost = at.c + c + (a && b ? off(right[p - 1], left[q - 1]) : 0); if (!D[p][q] || cost < D[p][q].c) D[p][q] = { c: cost, a, b }; }
  }
  const out = [[], []], blank = o => ({ groups: [], time: 0, grace: 0, beats: 0, end: o.end, guess: true }), moves = []; for (let i = R, j = L; i || j;) { const m = D[i][j]; i -= m.a; j -= m.b; moves.unshift([i, j, m.a, m.b]); }
  if (R === L && moves.every(m => m[2] === 1 && m[3] === 1)) return even ? halve([right, left], size, u) : [right, left];
  const near = b => Math.abs(b.beats - size);
  for (const [i, j, a, b] of moves) {
    if (a === 1 && b === 1) { out[0].push(right[i]); out[1].push(left[j]); }
    else if (!b) { out[0].push({ ...right[i], guess: true }); out[1].push(blank(right[i])); }
    else if (!a) { out[1].push({ ...left[j], guess: true }); out[0].push(blank(left[j])); }
    else { // two bars on one side, one on the other
      const [two, one, s] = a === 2 ? [[right[i], right[i + 1]], left[j], 0] : [[left[j], left[j + 1]], right[i], 1], whole = join(...two), x = two[0].end ?? middle(...two), parts = x === null ? null : split(one, x, size, u);
      if (parts && near(two[0]) + near(two[1]) + near(parts[0]) + near(parts[1]) < 2 * (near(whole) + near(one))) { out[s].push(...two); out[1 - s].push(...parts); }
      else if (!parts && near(whole) > near(two[0]) + near(two[1]) + size / 2) { const k = near(one) < size / 2 && one.end != null && two[0].end != null && Math.abs(one.end - two[0].end) < Math.abs(one.end - (two[1].end ?? Infinity)) ? 0 : 1, other = [blank(two[0]), blank(two[1])]; other[k] = { ...one, guess: true }; out[s].push(...two); out[1 - s].push(...other); } // one long note can't be cut: the other bar is missing
      else { out[s].push(whole); out[1 - s].push(one); }
    }
  }
  return even ? halve(out, size, u) : out;
}
// The end of one bar when its line wasn't seen: halfway between the notes on both sides.
const middle = (a, b) => { const p = a.groups.map(g => g.x).filter(x => x !== null).at(-1), q = b.groups.map(g => g.x).find(x => x !== null); return p === undefined || q === undefined ? null : (p + q) / 2; };
// Both hands missed the same bar line: one bar holds the time of two.
function halve([R, L], size, u) {
  const out = [[], []], many = b => b.beats > size * 1.6 && Math.abs(b.beats / size - Math.round(b.beats / size)) < 0.15;
  R.forEach((r, i) => {
    let a = r, b = L[i]; while (a && b && many(a) && many(b)) {
      let t = 0, k = 0; const lead = Math.abs(a.beats % size) < 1e-3 ? a : b, other = lead === a ? b : a; while (k < lead.groups.length && t < size - 1e-3) t += step(lead.groups[k++]);
      if (Math.abs(t - size) > 1e-3 || k >= lead.groups.length) break;
      const cut = g => ({ ...lead, groups: g, beats: sum(g), guess: true }), one = { ...cut(lead.groups.slice(0, k)), end: null, repeat: false }, two = { ...cut(lead.groups.slice(k)), time: 0, clef: undefined }, x = middle(one, two), parts = x === null ? null : split(other, x, size, u); if (!parts) break;
      const [p, q] = lead === a ? [one, parts[0]] : [parts[0], one]; out[0].push(p); out[1].push(q); [a, b] = lead === a ? [two, parts[1]] : [parts[1], two];
    }
    out[0].push(a); out[1].push(b);
  });
  return out;
}
globalThis.BarFit = { beams, threes, fix, pair };
}
