// The hands a learner can choose, in centimetres, from published measurements (see hands/HAND-TYPES.md).
// Adults: US Air Force surveys by Garrett, 1970. Stretch: 473 adult pianists, Boyle, Boyle and Booker, 2015. Children: Wen 2020 and Porter; "about" values are estimates.
{
// fingers: visible length, thumb first. mid and end: [width, depth] at the middle and last joint (the thumb has one joint, used for both).
// The two averages keep the ids 'large' (male) and 'small' (female), because saved progress already uses them.
const AVERAGE = {
  female: { id: 'small', soft: 0.15, length: 17.9, breadth: 7.70, thick: 2.77, span: 20.1,
    fingers: [5.38, 6.91, 7.80, 7.32, 5.46], mid: [[1.91, 1.68], [1.83, 1.63], [1.83, 1.68], [1.70, 1.57], [1.45, 1.40]], end: [[1.91, 1.68], [1.55, 1.30], [1.52, 1.32], [1.45, 1.24], [1.32, 1.14]] },
  male: { id: 'large', soft: 0, length: 19.7, breadth: 8.97, thick: 3.28, span: 22.6,
    fingers: [5.87, 7.52, 8.56, 8.05, 6.15], mid: [[2.29, 2.01], [2.13, 1.96], [2.18, 2.01], [2.01, 1.88], [1.78, 1.68]], end: [[2.29, 2.01], [1.83, 1.55], [1.83, 1.60], [1.73, 1.52], [1.57, 1.37]] },
};
// How much people differ (standard deviations): Garrett for the hand, Boyle for the stretch.
const SPREAD = { female: { length: 0.86, breadth: 0.38, span: 1.35 }, male: { length: 0.94, breadth: 0.5, span: 1.43 } };
// Length and stretch go up together here, which is an estimate. Width follows less (their measured correlation is 0.545), so longer hands are slimmer for their length.
const SIZES = [['small', -1.28, 'Shorter than about 9 in 10 WHO hands.'], ['average', 0, 'The middle of all WHO hands.'], ['large', 1, 'Longer than about 5 in 6 WHO hands.'], ['extra large', 2, 'Longer than almost all WHO hands.']];
const cut = v => Math.round(v * 100) / 100, cap = s => s[0].toUpperCase() + s.slice(1);
function adult(sex, [size, z, about]) {
  const a = AVERAGE[sex], s = SPREAD[sex], length = a.length + z * s.length, breadth = a.breadth + z * 0.545 * s.breadth, long = length / a.length, wide = breadth / a.breadth, joint = l => l.map(p => p.map(v => cut(v * wide)));
  return { id: z ? `${sex}-${size.replace(' ', '-')}` : a.id, sex, size, short: cap(size), name: `${cap(size)} ${sex} hand`, about: about.replace('WHO', sex === 'female' ? 'women’s' : 'men’s'),
    length: cut(length), breadth: cut(breadth), thick: cut(a.thick * wide), span: cut(a.span + z * s.span), soft: a.soft, fingers: a.fingers.map(v => cut(v * long)), mid: joint(a.mid), end: joint(a.end) };
}
const TYPES = [
  ...['female', 'male'].flatMap(sex => SIZES.map(s => adult(sex, s))),
  { id: 'older', short: 'Older child', name: 'Older child’s hand', about: 'About 10 to 11 years old. Slim fingers.', length: 16.7, breadth: 7.6, thick: 2.6, span: 19.0, soft: 0.55,
    fingers: [5.3, 6.5, 7.2, 6.7, 5.5], mid: [[1.79, 1.6], [1.61, 1.46], [1.63, 1.48], [1.54, 1.40], [1.41, 1.28]], end: [[1.79, 1.6], [1.40, 1.2], [1.42, 1.22], [1.34, 1.16], [1.23, 1.07]] },
  { id: 'young', short: 'Young child', name: 'Young child’s hand', about: 'About 6 to 7 years old. Small palm and short, rounded fingers.', length: 13.9, breadth: 6.4, thick: 2.2, span: 15.8, soft: 1,
    fingers: [4.5, 5.4, 5.9, 5.3, 4.5], mid: [[1.56, 1.42], [1.40, 1.27], [1.43, 1.30], [1.35, 1.22], [1.23, 1.12]], end: [[1.56, 1.42], [1.22, 1.06], [1.24, 1.08], [1.17, 1.02], [1.07, 0.93]] },
];
const typeOf = id => TYPES.find(t => t.id === id) || TYPES.find(t => t.id === 'large');
// Female or male, as answered in the welcome or chosen with the hands (saved.about.gender). Anything else counts as not answered.
const sexOf = about => ['female', 'male'].includes(about?.gender) ? about.gender : '';
// The hands to choose from: one sex and both children, or everything when it isn't known.
const forSex = sex => ['female', 'male'].includes(sex) ? TYPES.filter(t => !t.sex || t.sex === sex) : TYPES;
// The same size of hand on the other list. Children's hands are on both.
const swap = (id, sex) => { const t = typeOf(id); return t.sex && ['female', 'male'].includes(sex) && t.sex !== sex ? TYPES.find(o => o.sex === sex && o.size === t.size).id : t.id; };

/* ---------- what the hand can reach ---------- */
// room: the stretch that this palm, thumb and little finger can carry. It is less than the span for a long stretch on slim fingers, whose inner fingers would else be drawn past their bones.
for (const t of TYPES) t.room = Math.min(t.span, 1.085 * (t.breadth + t.fingers[0] + t.fingers[4]));
const KEY = 2.35, EDGE = 0.55;
// Each pair's stretch as a share of 1 to 5. Thumb pairs: Parncutt 1997. 2 and 5: Boyle 2015. The other pairs are estimates.
const SHARE = { 12: 10 / 15, 13: 12 / 15, 14: 14 / 15, 15: 1, 23: 0.36, 24: 0.56, 25: 0.76, 34: 0.3, 35: 0.56, 45: 0.36 };
// '' fits, 'stretch' is possible but tight, 'wide' is out of reach. An octave needs 17.0 cm at the very least, and 19.3 to be comfortable.
function fit(notes, id) {
  const { span, room } = typeOf(id); let most = 0;
  notes.forEach((a, i) => notes.slice(i + 1).forEach(b => {
    const share = SHARE[Math.min(a.finger, b.finger) * 10 + Math.max(a.finger, b.finger)]; if (!share || a.hand !== b.hand) return;
    most = Math.max(most, (Math.abs(Lesson.keyPos(a.midi) - Lesson.keyPos(b.midi)) * KEY + EDGE) / ((share === 1 ? span : room) * share));
  }));
  return most > 1 ? 'wide' : most > 0.88 ? 'stretch' : '';
}
// How many white keys, first to last, thumb and little finger can hold together. It is the same sum as in fit.
for (const t of TYPES) t.keys = Math.floor((t.span - EDGE) / KEY) + 1;
// The first note of every chord in a part that this hand can't reach.
const tooWide = (part, stage, id) => Lesson.HANDS.filter(hand => Lesson.inStage({ hand }, stage))
  .flatMap(hand => Lesson.steps(part, hand).filter(s => fit([...s.held, ...s.notes], id) === 'wide').map(s => s.notes[0]));

/* ---------- the 3D shape ---------- */
const M = globalThis.HAND_MESH;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
// A bone's frame: origin, direction, "knuckle side", and sideways.
function frame(a, b, pole) {
  const d = norm(sub(b, a)), v = norm(add(pole, d, -dot(pole, d)));
  return { o: a, d, v, s: [d[1] * v[2] - d[2] * v[1], d[2] * v[0] - d[0] * v[2], d[0] * v[1] - d[1] * v[0]] };
}
// Which way each fingernail faces in the model.
const NAIL_UP = [[-0.66, 0.24, 0.71], [0.15, 1, 0], [0.1, 1, 0], [0.05, 1, 0], [0.3, 1, 0]];
// The model as measured: bones to the finger pads, knuckle width and thickness, wrist, middle fingertip, joint sizes. "web" is an average adult's visible finger length.
const BASE = {
  bones: [[3.25, 3.38, 1.8], [4.53, 2.43, 1.7], [4.69, 2.75, 1.8], [4.29, 2.66, 1.75], [3.46, 2.03, 1.65]], thumb: [4.71, 3.72, 1.94],
  breadth: 8.2, thick: 3.25, wrist: 9, tip: 9.8, web: [5.625, 7.215, 8.18, 7.685, 5.805],
  mid: [[2.07, 1.59], [1.70, 1.71], [1.74, 1.79], [1.61, 1.68], [1.46, 1.40]], end: [[2.07, 1.59], [1.55, 1.48], [1.58, 1.55], [1.46, 1.37], [1.36, 1.25]],
};
const rest = M && M.joints.map((j, f) => [j[0], j[1], j[2], add(j[2], norm(sub(j[3], j[2])), BASE.bones[f][2])]);
const SIT = [ // where each fingertip rests, and how the finger bends
  { tip: [0.75, -0.35], pole: [-0.7, 0.7, 0.1], curl: 0.8 }, { tip: [0.6, -3.0], pole: [0, 1, 0], curl: 0.3 }, { tip: [0.62, -3.5], pole: [0, 1, 0], curl: 0.3 },
  { tip: [0.6, -3.1], pole: [0.05, 1, 0], curl: 0.3 }, { tip: [0.55, -1.2], pole: [0.2, 1, 0], curl: 0.3 },
];
const KNUCKLES = [[-2.63, 1.9, 9.15], [-2.18, 3.0, 4.2], [0, 3.45, 3.9], [1.92, 3.05, 4.6], [3.68, 2.35, 5.7]]; // of the model itself, over the keys
const shapes = {};
// Bone lengths, knuckle positions and stretch factors for one type. Index 0 to 4 are the fingers.
function shape(id) {
  const t = typeOf(id); if (shapes[t.id]) return shapes[t.id];
  const long = t.fingers.map((l, f) => l / BASE.web[f]), palm = [t.breadth / BASE.breadth, t.thick / BASE.thick, (t.length - BASE.tip * long[2]) / BASE.wrist];
  const mid = [0, KNUCKLES[2][1] * long[2], -3.5 + 6.6 * long[2]];
  const out = SIT.map((s, f) => ({ ...s, base: mid.map((m, c) => m + (KNUCKLES[f][c] - KNUCKLES[2][c]) * palm[c]), len: (f ? BASE.bones[f] : BASE.thumb).map(l => l * long[f]) }));
  return shapes[t.id] = Object.assign(out, { id: t.id, palm, soft: t.soft });
}
// The model's joints, rebuilt with this type's palm and bones.
const joints = sh => rest.map((j, f) => { const out = [j[0].map((v, c) => v * sh.palm[c])]; for (let i = 0; i < 3; i++) out.push(add(out[i], norm(sub(j[i + 1], j[i])), sh[f].len[i])); return out; });
// Moves skin points onto the new bones. Each bone sets its own length, width and depth; the bone weights blend them where they meet.
function warp(id, points, weights) {
  const t = typeOf(id), sh = shape(id), now = joints(sh), ratio = (a, b) => a.map((v, i) => v / b[i]);
  const bones = rest.flatMap((j, f) => {
    const m = ratio(t.mid[f], BASE.mid[f]), e = ratio(t.end[f], BASE.end[f]), sizes = [f ? m : [(m[0] + sh.palm[0]) / 2, (m[1] + sh.palm[1]) / 2], m, e, e];
    return [0, 1, 2].map(i => ({ from: frame(j[i], j[i + 1], NAIL_UP[f]), to: now[f][i], was: Math.hypot(...sub(j[i + 1], j[i])), len: sh[f].len[i], a: sizes[i], b: sizes[i + 1] }));
  });
  return points.map((p, n) => {
    let out = p.map((v, c) => v * sh.palm[c] * weights[n][0]);
    bones.forEach((b, i) => {
      const w = weights[n][i + 1]; if (!w) return;
      const q = sub(p, b.from.o), along = dot(q, b.from.d) / b.was, u = Math.max(0, Math.min(1, along)), wide = b.a[0] + (b.b[0] - b.a[0]) * u, deep = b.a[1] + (b.b[1] - b.a[1]) * u;
      out = add(out, add(add(add(b.to, b.from.d, along < 0 ? along * b.was * sh.palm[2] : along * b.len), b.from.s, dot(q, b.from.s) * wide), b.from.v, dot(q, b.from.v) * deep), w);
    });
    return out;
  });
}
const skin = () => {
  const p = []; for (let i = 0; i < M.points.length; i += 3) p.push(M.points.slice(i, i + 3));
  return { p, w: M.weights.map((l, n) => {
    const o = new Array(16).fill(0), wrist = Math.max(0, Math.min(1, (p[n][2] - 5) / 2.5)); // fingers have no say past the wrist, so a moving thumb never pulls the arm
    for (let i = 0; i < l.length; i += 2) { const w = l[i + 1] / 255, keep = l[i] ? w * (1 - wrist) : w; o[l[i]] += keep; o[0] += w - keep; } return o;
  }) };
};
// Tape-measure a finished model.
function measure(id) {
  const { p, w } = skin(), q = warp(id, p, w), of = (n, f) => w[n][1 + f * 3] + w[n][2 + f * 3] + w[n][3 + f * 3], range = l => Math.max(...l) - Math.min(...l);
  const a = rest[1][0], b = rest[4][0], c = norm([b[0] - a[0], 0, b[2] - a[2]]), n = [-c[2], 0, c[0]], sh = shape(id);
  const across = norm([c[0] * sh.palm[0], 0, c[2] * sh.palm[2]]), row = p.map((_, i) => i).filter(i => of(i, 0) < 0.3 && Math.abs(dot(sub(p[i], a), n)) < 0.6);
  return {
    breadth: range(row.map(i => dot(q[i], across))), length: BASE.wrist * sh.palm[2] - Math.min(...q.map(v => v[2])),
    mid: rest.map((j, f) => { const k = f ? 1 : 2, fr = frame(j[k - 1], j[k], NAIL_UP[f]); return range(p.map((_, i) => i).filter(i => of(i, f) > 0.6 && Math.abs(dot(sub(p[i], j[k]), fr.d)) < 0.5).map(i => dot(q[i], fr.s))); }),
  };
}
globalThis.HandTypes = { TYPES, typeOf, sexOf, forSex, swap, fit, tooWide, shape, joints, warp, skin, measure, frame, rest, NAIL_UP };
}
