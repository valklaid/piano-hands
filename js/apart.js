// Keeps the two hands from passing through each other. Each hand is first placed as if it were alone (js/pose.js); this then changes both places a little:
// a resting thumb folds in, a hand with room moves aside, and when the notes need both hands in one spot, one goes further in over the keys and a little higher, as pianists do.
// Fingers that play never leave their keys; they only move along them. Measurements in cm, x away from the thumb, as in js/pose.js.
{
const { solve } = Pose, NONE = { out: 0, in: 0, over: 0, up: 0, tuck: 0 };
const ROOM = { out: [0, 9, 0.8], in: [0, 4.6, 1.2], over: [0, 4, 0.8], up: [0, 3.5, 0.8], tuck: [0, 3.2, 0.8] }; // least, most and first step of each change
const PRICE = { out: 0.35, in: 0.5, over: 0.4, up: 0.45, tuck: 0.12 }, CLEAR = 0.15, WIDE = 0.55; // how much each cm costs; air there must be between two fingers, and air that is better, since hands are never quite still
// How thick a finger is: from its middle line to its skin.
const sizes = new Map(), thick = (H, f) => { let s = sizes.get(H.id); if (!s) sizes.set(H.id, s = HandTypes.typeOf(H.id).mid.map(m => m[0] / 2)); return s[f]; };

const cl = x => x < 0 ? 0 : x > 1 ? 1 : x;
// The shortest way between two bones [ax, ay, az, bx, by, bz].
function between(p, q, flat) {
  const k = flat ? 0 : 1, s = flat ? 0.615 : 0; // flat: as the learner sees it, from above and in front
  const ux = p[3] - p[0], uy = (p[4] - p[1]) * k, uz = p[5] - p[2] - (p[4] - p[1]) * s, vx = q[3] - q[0], vy = (q[4] - q[1]) * k, vz = q[5] - q[2] - (q[4] - q[1]) * s, rx = p[0] - q[0], ry = (p[1] - q[1]) * k, rz = p[2] - q[2] - (p[1] - q[1]) * s;
  const a = ux * ux + uy * uy + uz * uz || 1e-9, e = vx * vx + vy * vy + vz * vz || 1e-9, f = vx * rx + vy * ry + vz * rz, c = ux * rx + uy * ry + uz * rz, b = ux * vx + uy * vy + uz * vz, d = a * e - b * b;
  const m = d > 1e-9 ? cl((b * f - c * e) / d) : 0, t = cl((b * m + f) / e), n = cl((b * t - c) / a);
  const x = rx + ux * n - vx * t, y = ry + uy * n - vy * t, z = rz + uz * n - vz * t; return Math.sqrt(x * x + y * y + z * z);
}
// The bones of a posed hand: three for each finger, and the thumb's side of the palm. 
const bone = (f, H, a, b) => ({ f, r: thick(H, f), p: [a[0], a[1], a[2], b[0], b[1], b[2]], low: Math.min(a[0], b[0]), high: Math.max(a[0], b[0]) });
function bonesOf(joints, H, wrist) {
  const out = []; joints.forEach((j, f) => { for (let i = 0; i < 3; i++) out.push(bone(f, H, j[i], j[i + 1])); });
  out.push(bone(1, H, joints[1][0], wrist)); return out;
}
// How deep two hands are inside each other, and how much one covers the other for the learner.
function clash(A, B, air = WIDE) {
  let deep = 0, seen = 0;
  for (const a of A) for (const b of B) {
    const need = a.r + b.r + air; if (a.low - b.high > need || b.low - a.high > need) continue; const { p } = a, q = b.p;
    const eye = between(p, q, true); if (eye > need * 1.18) continue; seen = Math.max(seen, need - eye); deep = Math.max(deep, need - between(p, q)); // seen from a slant, a gap looks up to 1.18 times its size, never more
  }
  return { deep, seen };
}

// One hand: { at: where its resting finger 3 is, sign: 1 right, -1 left, plan: from Pose.turn, H: its bones, on: fingers that play or are about to }.
function shifted(h, c) {
  const { plan, on } = h, tips = plan.tips.map((t, f) => {
    const busy = on.includes(f), black = busy && t[1] > 1.5, z = Math.max(black ? -12.5 : f ? -11.5 : -9.5, t[2] - c.in);
    if (busy) return [t[0], t[1], Math.min(t[2], z)];
    const fold = f ? 0 : Math.min(c.tuck, Math.max(0, plan.tips[1][0] - t[0] - 1.6)); // a thumb folds towards finger 2, never past it
    return [t[0] + c.out + fold, t[1] + c.up + (z < -5.6 && t[2] >= -5.6 ? 1.4 : 0) + fold * 0.1, Math.min(t[2], z)];
  });
  // Resting fingers keep their place between the playing ones, however far the hand moves aside.
  tips.forEach((t, f) => { if (on.includes(f) || !c.out) return; const a = on.filter(g => g < f).sort((a, b) => b - a)[0], b = on.filter(g => g > f).sort((a, b) => a - b)[0]; if (b !== undefined) t[0] = Math.min(t[0], f ? tips[b][0] - (b - f) * 1.5 : Math.max(plan.tips[0][0], tips[b][0] - 0.1 - b * 1.5)); if (a) t[0] = Math.max(t[0], tips[a][0] + (f - a) * 1.5); });
  return { ...plan, x: plan.x + c.out, z: plan.z - c.in - c.over, up: c.up, tips };
}
function pose(h, plan) {
  const { H, sign, at } = h, c = Math.cos(plan.turn), s = Math.sin(plan.turn), y = plan.up || 0, room = ([a, b, d]) => [at + sign * (plan.x + c * a - s * d), b + y, plan.z + s * a + c * d];
  const joints = [], hover = []; let far = 0, near = 9; // hover: a finger about to play is also looked at above its key, before it falls
  plan.tips.forEach((t, f) => {
    const down = h.on.includes(f), a = t[0] - plan.x, d = t[2] - plan.z, q = [c * a + s * d, t[1] - y + (down ? -0.8 : 0.35), c * d - s * a], { base, len } = H[f], all = len[0] + len[1] + len[2], D = Math.hypot(q[0] - base[0], q[1] - base[1], q[2] - base[2]), k = D / all;
    if (down) { far = Math.max(far, k); near = Math.min(near, k); } joints.push(solve(f, k > 0.985 && !down ? q.map((v, i) => base[i] + (v - base[i]) * 0.985 / k) : q, H, 12).map(room));
    if (h.soon?.includes(f)) { const j = solve(f, [q[0], q[1] + 1.8, q[2]], H, 12).map(room); for (let i = 0; i < 3; i++) hover.push(bone(f, H, j[i], j[i + 1])); }
  });
  const b = H[1].base; const read = h.on.map(f => { const [x, y, z] = plan.tips[f], black = y > 1.5; return [at + sign * x, Math.max(-12.9, Math.min(black ? -8 : -5.1, z - 3.3)) - (black ? 0.77 : 0)]; }); // about where the letters of its keys are, as the learner sees them
  return { far, near, read, joints, bones: [...bonesOf(joints, H, room([b[0] + 0.6, b[1], b[2] + 6])), ...hover] };
}
const widest = h => Math.max(4, ...h.plan.tips.map(t => Math.abs(t[0]))) + 4;

// How many letters of keys to play a hand hides from the learner.
const hidden = (bones, spots) => spots.filter(([x, z]) => bones.some(({ p }) => { const az = p[2] - p[1] * 0.615, dx = p[3] - p[0], dz = p[5] - p[4] * 0.615 - az, t = cl(((x - p[0]) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)), u = p[0] + dx * t - x, v = az + dz * t - z; return u * u + v * v < 1; })).length;
// Changes the places of both hands so that they stay apart. was: what the last call returned, so that the hands keep their arrangement from note to note.
function settle(left, right, was) {
  const two = [left, right]; if (right.at - left.at > widest(left) + widest(right)) return { deep: 0, change: [NONE, NONE], plans: two.map(h => h.plan) };
  const first = two.map(h => pose(h, shifted(h, NONE)));
  const made = [new Map(), new Map()], view = (k, c) => { const id = `${c.out},${c.in},${c.over},${c.up},${c.tuck}`; let v = made[k].get(id); if (!v) made[k].set(id, v = pose(two[k], shifted(two[k], c))); return v; };
  const cost = cs => {
    const [a, b] = [view(0, cs[0]), view(1, cs[1])], { deep, seen } = clash(a.bones, b.bones); let sum = Math.max(0, deep - WIDE + CLEAR) * 14 + deep * 1.2 + Math.max(0, seen - WIDE + CLEAR) * 2.5 + (hidden(a.bones, b.read) + hidden(b.bones, a.read)) * 2.5;
    [a, b].forEach((v, k) => { /* no finger stretched too far, or bent more than it can */ sum += Math.max(0, v.far - Math.max(0.985, first[k].far)) * 400 + Math.max(0, Math.min(0.58, first[k].near) - v.near) * 400; });
    cs.forEach((c, k) => { for (const n in PRICE) { const d = c[n]; sum += d * PRICE[n] * (n === 'out' && two[k].on.length ? 3 : 1) + (n === 'in' ? d * d * 0.12 : 0); // far in, a hand hides its own keys and leaves the picture
      if (was) sum += Math.abs(d - was.change[k][n]) * (n === 'tuck' ? 0.05 : 0.2); } });
    return sum;
  };
  const search = (start, only) => {
    let cs = start, best = cost(cs);
    for (const step of [1, 0.4]) for (let round = 0; round < 4; round++) {
      let better = false;
      for (let k = 0; k < 2; k++) if (only === undefined || only === k) for (const n in ROOM) for (const way of [1, -1]) for (let go = true; go;) {
        const [low, high, size] = ROOM[n], v = Math.max(low, Math.min(high, Math.round((cs[k][n] + way * size * step) * 1e4) / 1e4)); go = false; if (v === cs[k][n]) continue;
        const next = [...cs]; next[k] = { ...cs[k], [n]: v }; const c = cost(next); if (c < best - 1e-6) { best = c; cs = next; go = better = true; }
      }
      if (!better) break;
    }
    return { cs, best };
  };
  const { deep, seen } = clash(first[0].bones, first[1].bones); if (deep <= WIDE - CLEAR && seen <= WIDE - CLEAR) return { deep: 0, seen: 0, two: deep > 0 ? two : undefined, change: [NONE, NONE], plans: two.map(h => shifted(h, NONE)) }; // two: near each other, so they sway and lift less
  // From where the hands are now, from their own places, and with either one further in.
  const above = { ...NONE, in: 3.2, over: 1.6, up: 1.6 }, high = { ...NONE, over: 3.2, up: 3.2 }, tries = [[NONE, NONE], [above, NONE], [NONE, above], [high, NONE], [NONE, high]]; if (was) tries.unshift(was.change);
  // A hand with nothing to play goes right out of the way, so that the other one needn't change at all.
  const alone = [0, 1].filter(k => !two[k].on.length).flatMap(k => [3.2, 7.2].map(out => search([0, 1].map(i => i === k ? { ...NONE, out } : NONE), k)));
  const clear = alone.filter(t => t.best < 5).sort((a, b) => a.best - b.best)[0]; // then there is nothing more to look for
  const won = clear || [...alone, ...tries.map(cs => [cost(cs), cs]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(t => search(t[1]))].reduce((a, b) => b.best < a.best - 0.05 ? b : a);
  const end = clash(...won.cs.map((c, k) => view(k, c).bones), CLEAR); return { two, deep: end.deep, seen: end.seen, change: won.cs, plans: two.map((h, k) => shifted(h, won.cs[k])), cost: won.best };
}
globalThis.Apart = { last: a => a()?.two?.map((h, k) => pose(h, a().plans[k]).joints), settle, clash, bonesOf, between, thick };
}
