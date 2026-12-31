// Hand anatomy and finger bending, for a right hand. Units are centimetres.
// x runs along the keys (finger 3 at 0), y is up from the key tops, z points at the player (0 = front edge of the keys).
{
const KEY = 2.35;
// The bones of the chosen hand type; every function takes another type's bones as its last argument.
const BIG = HandTypes.shape('large');
const lengths = (f, H = BIG) => H[f].len;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

const restTip = f => [(f - 2) * KEY, BIG[f].tip[0], BIG[f].tip[1]];

// Joint positions [base, joint, joint, tip] with the tip on the target.
function solve(f, target, H = BIG, fine = 26) {
  const { base, pole, curl } = H[f];
  const to = sub(target, base), D = Math.hypot(...to), u = norm(to);
  const all = H[f].len.reduce((a, b) => a + b), over = Math.max(1, D / all), len = H[f].len.map(l => l * over); // out of reach: still point at the key; the lesson warns
  const v = norm(add(pole, u, -dot(pole, u)));
  const end = t => [len[0] + len[1] * Math.cos(t) + len[2] * Math.cos(t * (1 + curl)), -len[1] * Math.sin(t) - len[2] * Math.sin(t * (1 + curl))];
  let lo = 0, hi = 1.75;
  for (let i = 0; i < fine; i++) { const m = (lo + hi) / 2; Math.hypot(...end(m)) > D ? lo = m : hi = m; }
  const t = lo, e = end(t), lift = Math.atan2(-e[1], e[0]);
  const joints = [base];
  [lift, lift - t, lift - t * (1 + curl)].forEach((a, i) => {
    const d = add([u[0] * Math.cos(a), u[1] * Math.cos(a), u[2] * Math.cos(a)], v, Math.sin(a));
    joints.push(add(joints[i], d, len[i]));
  });
  return joints;
}
// Works out where the hand and its fingertips go for a set of keys.
// keys: [{ f: 0 to 4, x: key centre in cm from finger 3's spot, thumb side negative, black }]
// Returns how far the hand moves sideways (x) and in towards the fallboard (z, negative), and five fingertip targets, measured from the resting hand.
function place(all, H = BIG, depth = 0) {
  let keys = all.filter(k => !k.idle); const idle = all.filter(k => k.idle);
  const tips = H.map((_, f) => restTip(f)), black = all.filter(k => k.black); // a hand that will need a black key from this place is already in, so it doesn't slide in and out
  // Black keys start further back, so the whole hand slides in to them, most of all for the thumb.
  const spot = f => f === 0 || f === 4 ? -7.1 : -7.6;
  const lead = Math.min(depth, ...black.map(k => (spot(k.f) - tips[k.f][2]) * (k.f === 0 ? 0.95 : 0.75)));
  for (const t of tips) t[2] += lead * 0.6;
  for (const k of keys) { tips[k.f][0] = k.x; if (k.black) { tips[k.f][1] += 1.2; tips[k.f][2] = spot(k.f); } }
  // Fingers 2 to 4 land further along their keys, rather than folding up, when the hand moves in.
  const deep = (f, z) => f > 0 && f < 4 ? Math.max(-12, Math.min(tips[f][2], restTip(f)[2] + z * 0.85)) : tips[f][2];
  const room = (k, t, x) => (lengths(k.f, H).reduce((a, b) => a + b) * 0.985) ** 2 - (t[0] - x - H[k.f].base[0]) ** 2 - (t[1] - 0.8 - H[k.f].base[1]) ** 2; // below 0: out of reach
  // Wide chords flatten the hand: move it in, and sideways if need be, until every playing finger can reach.
  const settle = x => {
    let z = lead, miss = 0;
    for (const k of keys) {
      const { base } = H[k.f], t = tips[k.f], left = room(k, t, x);
      z = Math.min(z, t[2] + Math.sqrt(Math.max(0, left)) - base[2]);
      if (left < 0) miss += -left;
    }
    return { x, z, cost: miss * 10 - z + Math.abs(x) * 0.8 };
  };
  let best = settle(0); for (let x = 0.2; x <= 3; x += 0.2) for (const s of [settle(x), settle(-x)]) if (s.cost < best.cost - 1e-6) best = s;
  const { x } = best, near = best.z - 1.2; let { z } = best;
  // Idle fingers wait over the keys they reach from there. They never pull the hand sideways, and move it in by a centimetre at most.
  for (const k of idle) { const t = [k.x, tips[k.f][1] + (k.black ? 1.2 : 0), k.black ? spot(k.f) : tips[k.f][2]], left = room(k, t, x); const need = left < 0 ? -99 : t[2] + Math.sqrt(left) - H[k.f].base[2]; if (need >= near) { z = Math.min(z, need); tips[k.f] = t; keys = [...keys, k]; } }
  tips.forEach((t, f) => {
    const k = keys.find(k => k.f === f);
    // Going further along a key must not spend more reach than settle left.
    const limit = k ? z + H[f].base[2] - Math.sqrt(Math.max(0, room(k, t, x))) : -Infinity;
    t[2] = Math.min(t[2], Math.max(limit, deep(f, z)));
    if (!k) t[0] += x;
    if ((!k || k.idle && !k.black) && t[2] < -5.6) t[1] += 1.4;
  });
  spread(tips, keys.map(k => k.f));
  // A finger with its knuckle almost above the key plays further in instead of curling into the palm.
  for (const k of keys) if (!k.black) {
    const t = tips[k.f], bent = () => Math.hypot(t[0] - x - H[k.f].base[0], t[1] - H[k.f].base[1], t[2] - z - H[k.f].base[2]) / lengths(k.f, H).reduce((a, b) => a + b);
    while (bent() < 0.68 && t[2] > -6.6) t[2] -= 0.2;
  }
  return { x, z, tips };
}
// How far the hand points outwards (towards finger 5), in radians, for a hand this many cm out from middle C. The forearm comes from an elbow beside the body, and the wrist straightens a little under half of that;
// a thumb reaching away turns the hand further out, as it does for octaves. Read off films of eight players, see hand-movement/RESEARCH.md.
function lean(out, keys, H = BIG) {
  const thumb = keys.find(k => k.f === 0 && !k.idle), reach = thumb ? Math.max(0, -thumb.x / KEY - 2) : 0, big = lengths(2).reduce((a, b) => a + b) / lengths(2, H).reduce((a, b) => a + b); // a small hand turns more for the same reach
  return Math.max(-0.45, Math.min(0.55, Math.atan((out - 15) / 38) * 0.75 + Math.min(0.32, reach * 0.17 * big)));
}
// Turns a placed hand about its middle fingertip, so that it stays put from note to note. Those fingertips stay on their keys, the others go with the hand. It turns less when a playing finger could no longer reach.
function turn({ x, z, tips }, keys, by, H = BIG) {
  const on = keys.filter(k => !k.idle), px = x, pz = restTip(2)[2] + z * 0.6;
  const go = (a, qx, qz) => { const c = Math.cos(a), s = Math.sin(a); return [px + c * (qx - px) - s * (qz - pz), pz + s * (qx - px) + c * (qz - pz)]; };
  const far = (a, f) => { const { base } = H[f], [bx, bz] = go(a, x + base[0], z + base[2]); return Math.hypot(tips[f][0] - bx, tips[f][1] - 0.8 - base[1], tips[f][2] - bz) / lengths(f, H).reduce((s, l) => s + l); };
  const good = a => on.every(k => far(a, k.f) <= Math.max(0.985, far(0, k.f)) && far(a, k.f) >= Math.min(0.55, far(0, k.f)));
  let a = by, much = 1; for (let n = 0; n < 16 && !good(a); n++) a = n < 15 ? by * (much *= 0.75) : 0;
  if (a && a !== by) for (let lo = much, hi = much / 0.75, n = 0; n < 8; n++) { const k = (lo + hi) / 2; good(by * k) ? lo = k : hi = k; a = by * lo; } // close to the furthest it can turn, so that a small change stays small
  const stay = keys.filter(k => !k.idle || tips[k.f][0] === k.x && far(a, k.f) < 0.985 && far(a, k.f) > 0.55).map(k => k.f).sort(), [nx, nz] = go(a, x, z);
  const out = tips.map((t, f) => { if (stay.includes(f)) return [...t]; // a waiting finger that can't keep its key rests with the hand
    const lost = keys.some(k => k.f === f), [qx, qz] = lost ? go(a, restTip(f)[0] + x, restTip(f)[2] + z * 0.6) : go(a, t[0], t[2]); return [qx, restTip(f)[1] + (qz < -5.6 ? 1.4 : 0), qz]; });
  spread(out, stay); for (let f = 1; f < 5; f++) if (!stay.includes(f)) { const g = stay.find(g => g > f), top = g ? out[g][0] - KEY * 0.25 * (g - f) : Infinity; out[f][0] = Math.min(top, Math.max(out[f][0], out[f - 1][0] + KEY * 0.4)); }
  return { x: nx, z: nz, tips: out, turn: a, far: Math.max(0, ...on.map(k => far(a, k.f))) }; // far: how stretched the longest reach is, 1 is straight
}
// Plan once for the whole place, including the keys the other fingers wait over.
// Keep those constraints when a note ends. A new key can require more depth
// or less turn, but releasing it never sends the wrist back out.
function position(out, use, H, previous) {
  const last = previous?.out === out && previous.H === H ? previous : null;
  const same = (k, p) => p.f === k.f && p.x === k.x && p.black === k.black, apart = p => use.every(k => (k.x - p.x) * (k.f - p.f) > 0);
  // A finger that let go of a key on the far side of one now playing has to come back, so its old key no longer counts.
  if (last && use.every(k => last.keys.some(p => same(k, p))) && last.keys.every(p => use.some(k => same(k, p)) || apart(p))) return last;
  const keys = use.map(({ f, x, black }) => ({ f, x, black }));
  if (last) {
    for (const p of last.keys) if (keys.every(k => (k.x - p.x) * (k.f - p.f) > 0)) keys.push(p);
  }
  const flat = place(keys, H, last?.depth);
  const plan = turn(flat, keys, last?.plan.turn ?? lean(out, []), H);
  return { out, H, keys, depth: flat.z, plan };
}
// Does a finger hide this spot on the keys? The learner looks down at about 58 degrees, so something 1 cm up hides what is 0.6 cm behind it.
function covers(fingers, [x, y, z], wide = 0.95) {
  const flat = ([a, b, c]) => [a, c - (b - y) * 0.615];
  return fingers.some(j => j.slice(1).some((q, i) => { const [ax, az] = flat(j[i]), [bx, bz] = flat(q), dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(ax + dx * t - x, az + dz * t - z) < wide; }));
}
// Idle fingers spread out between the playing ones, as an open hand does, and never cross them. A thumb tucked under is left alone.
function spread(tips, played) {
  const KEEP = KEY * 0.7, on = played.filter(f => f || (played.length > 1 ? played.every(g => !g || tips[g][0] - tips[0][0] > KEY * 0.2) : tips[0][0] < -KEY * 0.6)).sort((a, b) => a - b); // fingers whose keys hold the others in order
  if (!on.length) return;
  for (let f = 0; f < 5; f++) {
    if (played.includes(f)) continue; const t = tips[f], a = on.findLast(g => g < f), b = on.find(g => g > f);
    if (a !== undefined && b !== undefined) { const each = (tips[b][0] - tips[a][0]) / (b - a), even = tips[a][0] + each * (f - a), slip = Math.min(KEY * 0.4, Math.abs(each) * 0.4); t[0] = Math.max(even - slip, Math.min(even + slip, t[0])); }
    else if (a !== undefined) t[0] = Math.max(t[0], tips[a][0] + KEEP * (f - a));
    else t[0] = Math.min(t[0], tips[b][0] - KEEP * (b - f));
  }
}
// Moves one number to its goal in so many seconds, starting and ending at rest, as a hand does (the least jerk). The time counts only when the goal is new; a new goal on the way bends the path without a jolt.
const still = x => ({ x, v: 0, a: 0, goal: x, left: 0 });
// lead: speeds up sooner and settles longer, as a whole hand does on a jump; the fingers follow it with the even path.
function glide(g, goal, time, dt, lead) {
  if (Math.abs(goal - g.goal) > 1e-3) { g.goal = goal; g.left = time; } else if (!time) g.left = 0; // no time at all: go there now
  const T = g.left; g.left = Math.max(0, T - dt);
  if (dt >= T - 1e-9) { g.x = g.goal; g.v = g.a = 0; return g.x; }
  // What is left of the way is (1 - s) ** n times a small curve that starts with today's place, speed and push.
  const n = lead ? 4 : 3, s = dt / T, u = 1 - s, p = g.x - g.goal, q = g.v * T + n * p, r = (g.a * T * T - n * (n - 1) * p + 2 * n * q) / 2, c = p + s * (q + s * r), d = q + 2 * s * r;
  g.x = g.goal + u ** n * c; g.v = u ** (n - 1) * (u * d - n * c) / T; g.a = u ** (n - 2) * (n * (n - 1) * c - 2 * n * u * d + u * u * 2 * r) / (T * T);
  return g.x;
}
// Follows a goal that keeps moving, like a soft spring without a bounce. time: about how many seconds it takes to settle.
function follow(s, goal, time, dt) {
  if (!time) { s.x = goal; s.v = 0; return goal; }
  const w = 2 * Math.PI / time, e = Math.exp(-w * dt), d = s.x - goal, c = s.v + w * d; s.x = goal + (d + c * dt) * e; s.v = (s.v - w * c * dt) * e; return s.x;
}
// rest: total time off the keys, gap: seconds between the two attacks.
// The short gap between two notes that belong together is no rest, however slow the song is.
const air = (rest, gap) => Math.max(0, Math.min(1, (rest - 1) / 0.5)) * (gap > 0 ? Math.max(0, Math.min(1, (rest / gap - 0.3) / 0.15)) : 1);
// How much of the lift is left while the hand comes down: none once a finger starts to fall, hit seconds before its note.
function landing(due, hit, rest) { const s = Math.max(0, Math.min(1, (due - hit) / Math.max(0.25, Math.min(0.6, rest * 0.4)))); return s * s * (3 - 2 * s); }
// On the way the arm goes first and the fingers point back a little. speed: cm a second; returns the turn in radians, against the way it goes.
const trail = (speed, gap) => (4 * Math.PI / 180) * Math.tanh(speed / 70) * Math.max(0, Math.min(1, gap / 0.7));

const PRESS = 0.8, HOVER = 0.15;
// A late cue also needs room to rise. Keep the same deadlines for its
// entire approach, even as the time remaining runs down.
function stroke(gap, notice = Infinity) {
  const peak = Math.min(0.2, gap * 0.4, notice * 0.6);
  return { start: peak + Math.min(0.15, gap * 0.2), peak,
    lift: Math.max(0.4, 1.7 * peak / 0.2), hit: Math.min(0.08, gap * 0.3, notice * 0.3) };
}
// due is time remaining at the END of this frame. Split frames spanning
// a deadline so neither the top of the lift nor contact costs a frame.
function press(g, top, held, due, timing, dt, snap = false, returnTime = 0.12) {
  const low = top + HOVER, bottom = top - PRESS;
  if (due <= 0) return glide(g, bottom, 0, dt);
  if (held) return glide(g, bottom, snap ? 0 : 0.08, dt);
  const { start, peak, lift, hit } = timing;
  if (due >= start) return glide(g, low, snap ? 0 : returnTime, dt);
  const before = due + dt;
  function until(goal, from, end) {
    const left = Math.min(before, from) - end;
    if (left <= 0) return;
    if (g.left && g.goal === goal) g.left = left;
    glide(g, goal, snap ? 0 : left, left - Math.max(0, due - end));
  }
  until(low + lift, start, peak);
  if (due < peak) until(top, peak, hit);
  if (due < hit) until(bottom, hit, 0);
  return g.x;
}
function shift(distance, due, take, rest, timed) {
  if (take > 0 && Number.isFinite(take)) return take;
  const time = Math.max(0.24 + distance * 0.012, rest ? Math.min(0.9, due * 0.6) : 0);
  return timed ? Math.max(0.08, Math.min(time, due * 0.92)) : time;
}
globalThis.Pose = { position, PRESS, HOVER, stroke, press, shift, air, landing, trail, follow, glide, still, covers, place, lean, turn, KEY, lengths, solve, restTip, sub, add, dot, norm };
}
