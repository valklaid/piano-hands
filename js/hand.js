// The hand: a human hand model whose fingers bend to reach their keys, painted by js/skin.js.
{
const { solve, sub, add, dot, norm } = Pose, { frame, rest, NAIL_UP, shape, joints, warp, skin } = HandTypes;

// Loop subdivision: splits every triangle in four and rounds the surface off. Bone weights are smoothed the same way.
function subdivide(mesh) {
  const { p, w, t } = mesh, n = p.length, edges = new Map(), near = Array.from({ length: n }, () => new Set());
  const key = (a, b) => a < b ? a * 65536 + b : b * 65536 + a;
  for (let i = 0; i < t.length; i += 3) for (let c = 0; c < 3; c++) {
    const a = t[i + c], b = t[i + (c + 1) % 3], o = t[i + (c + 2) % 3], k = key(a, b);
    near[a].add(b); near[b].add(a); (edges.get(k) || edges.set(k, { a, b, o: [] }).get(k)).o.push(o);
  }
  const blend = (src, list) => { const out = new Array(src[0].length).fill(0); for (const [i, k] of list) for (let c = 0; c < out.length; c++) out[c] += src[i][c] * k; return out; };
  const even = near.map((s, i) => { const k = s.size, b = k === 3 ? 3 / 16 : 3 / (8 * k); return [[i, 1 - k * b], ...[...s].map(x => [x, b])]; });
  const odd = [...edges.values()].map((e, i) => { e.id = n + i; return e.o.length === 2 ? [[e.a, .375], [e.b, .375], [e.o[0], .125], [e.o[1], .125]] : [[e.a, .5], [e.b, .5]]; });
  const rules = [...even, ...odd], tri = [], id = (a, b) => edges.get(key(a, b)).id;
  for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [t[i], t[i + 1], t[i + 2]], ab = id(a, b), bc = id(b, c), ca = id(c, a); tri.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca); }
  return { p: rules.map(r => blend(p, r)), w: rules.map(r => blend(w, r)), t: tri };
}

// Where each point sits on the flat picture of the nails (js/nails.js): the hand laid out like a glove pressed flat, with room round every finger.
// Returns [across, along, side]: side is above 0 on the back of the hand, below 0 on the palm.
const FAN = [[0, 0, -0.95], [-3.1, 0.2, -0.24], [0, -0.3, -0.03], [2.9, 0.3, 0.17], [5.4, 1.7, 0.42]], AREA = [-11, -13.2, 21.4, 26.75];
const plane = q => [q[0] * 1.22, q[2] > 9 ? 9 + 4.4 * (1 - Math.exp((9 - q[2]) / 11)) : q[2]], FROM = FAN.map((f, i) => i ? f.slice(0, 2) : plane(rest[0][1])); // where each finger starts
const middles = rest.map((j, f) => [0, 1, 2].map(i => frame(j[i], j[i + 1], NAIL_UP[f])));
function flat(p, n, w) {
  const [px, pz] = plane(p), out = [px * w[0], pz * w[0], n[1] * w[0]];
  for (let f = 0; f < 5; f++) for (let i = 0; i < 3; i++) {
    const k = w[1 + f * 3 + i]; if (!k) continue;
    if (!f && !i) { out[0] += px * k; out[1] += pz * k; out[2] += n[1] * k; continue; }
    const m = middles[f][i], q = sub(p, m.o), side = Math.max(-1, Math.min(1, dot(n, m.s))), len = a => Math.hypot(...sub(rest[f][a + 1], rest[f][a]));
    const from = FROM[f], along = dot(q, m.d) + (i > 0 && f ? len(0) : 0) + (i > 1 ? len(1) : 0) + (f ? 0 : 0.5), across = Math.asin(side) * 0.42 + dot(q, m.s) * 0.75, c = Math.cos(FAN[f][2]), s = Math.sin(FAN[f][2]);
    out[0] += (from[0] + s * along + c * across) * k; out[1] += (from[1] - c * along + s * across) * k; out[2] += dot(n, m.v) * k;
  }
  return [(out[0] - AREA[0]) / AREA[2], (out[1] - AREA[1]) / AREA[3], out[2]];
}
// The original model as the drawings are made from it, and as every hand type borrows its details.
function drawnOut(p, k) { // the wrist drawn out into a forearm; how far is read off the original model, so every type gets the same smooth arm
  const of = skin().p; return p.map(([x, y, z], i) => { const back = Math.max(0, Math.min(2.1, of[i][2] - 9)), grow = 1 + back * 0.24, mid = 0.3 * k[0]; return [mid + (x - mid) * grow, y * grow, z + back * 22 * k[2]]; });
}
let first = null;
function source() {
  if (first) return first; const { p, w } = skin(), m = subdivide({ p: drawnOut(p, [1, 1, 1]), w: w.map((b, i) => [...b, HAND_MESH.shade[i] / 255]), t: HAND_MESH.triangles });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(m.p.flat(), 3)); g.setIndex(m.t); g.computeVertexNormals(); const a = g.attributes.normal.array;
  m.n = m.p.map((_, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]); m.uv = m.p.map((q, i) => flat(q, m.n[i], m.w[i])); return first = m;
}

// One geometry per hand type.
const geometries = {};
function buildGeometry(id, fine) {
  const { p, w } = skin(), s = source(), zero = p.map(() => new Array(16).fill(0));
  let m = { p: subdivide({ p: drawnOut(warp(id, p, w), shape(id).palm), w: zero, t: HAND_MESH.triangles }).p, w: s.w.map((b, i) => [...b.slice(0, 16), ...s.uv[i], s.p[i][2]]), t: s.t }; if (fine) m = subdivide(m);
  const N = m.p.length, geo = new THREE.BufferGeometry(), make = size => new Float32Array(N * size), bi = make(4), bw = make(4), fin = make(2), laid = make(3), far = make(1);
  for (let n = 0; n < N; n++) {
    const all = m.w[n], top = all.slice(0, 16).map((x, b) => [b, x]).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, x) => s + x[1], 0);
    top.forEach(([b, x], i) => { bi[n * 4 + i] = b; bw[n * 4 + i] = x / sum; }); laid.set(all.slice(16, 19), n * 3); far[n] = all[19];
    let best = 0, most = -1; for (let f = 0; f < 5; f++) { const s = all[1 + f * 3] + all[2 + f * 3] + all[3 + f * 3]; if (s > most) { most = s; best = f; } }
    fin.set([best, all[2 + best * 3] + all[3 + best * 3]], n * 2);
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(m.p.flat(), 3)); geo.setIndex(m.t); geo.computeVertexNormals();
  for (const [name, a, size] of [['bi', bi, 4], ['bw', bw, 4], ['fin', fin, 2], ['laid', laid, 3], ['far', far, 1]]) geo.setAttribute(name, new THREE.BufferAttribute(a, size));
  return geo;
}

// Turns a direction round an axis by an angle.
const turnAbout = (k, a) => { const c = Math.cos(a), s = Math.sin(a); return v => { const d = dot(k, v) * (1 - c); return [0, 1, 2].map(i => v[i] * c + (k[(i + 1) % 3] * v[(i + 2) % 3] - k[(i + 2) % 3] * v[(i + 1) % 3]) * s + k[i] * d); }; };
const toMatrix = (m, f, k = 1) => m.set(f.d[0] * k, f.v[0], f.s[0], f.o[0], f.d[1] * k, f.v[1], f.s[1], f.o[1], f.d[2] * k, f.v[2], f.s[2], f.o[2], 0, 0, 0, 1);

function make(left, fine) { // fine: smoother outlines, for a close look
  const u = {
    bones: { value: Array.from({ length: 16 }, () => new THREE.Matrix4()) }, cut: { value: new THREE.Vector2(44, 50) },
    color: { value: new THREE.Color() }, tone: { value: new THREE.Color('#eadaba') }, plain: { value: 0 }, glow: { value: new Float32Array(5) }, show: { value: 1 },
  };
  // Drawn twice when faded: depth first, so the far side of the hand never shows through the near side.
  const [depth, flesh, shadow] = Skin.materials(u), group = new THREE.Group();
  const meshes = [depth, flesh].map((m, i) => { const o = new THREE.Mesh(undefined, m); o.renderOrder = (left ? 10 : 20) + i; o.frustumCulled = false; group.add(o); return o; });
  meshes[1].castShadow = meshes[1].receiveShadow = true; meshes[1].customDepthMaterial = shadow;
  if (left) group.scale.x = -1;

  const m4 = new THREE.Matrix4(), palm = new THREE.Matrix4(); let H, inv, still;
  const bones = (f, j, poles) => { for (let i = 0; i < 3; i++) u.bones.value[1 + f * 3 + i].copy(toMatrix(m4, frame(j[i], j[i + 1], poles[i]), Math.hypot(...sub(j[i + 1], j[i])) / H[f].len[i])).multiply(inv[f * 3 + i]); };
  return {
    group, u, joints: [],
    setType(id) {
      const g = geometries[id + !!fine] ||= buildGeometry(id, fine); H = this.shape = shape(id); palm.makeTranslation(...H[2].base); still = joints(H);
      inv = still.flatMap((j, f) => [0, 1, 2].map(i => toMatrix(new THREE.Matrix4(), frame(j[i], j[i + 1], NAIL_UP[f])).invert()));
      for (const o of meshes) o.geometry = g;
    },
    fade(k) { const thin = k < 0.995; u.show.value = k; group.visible = k > 0.02; meshes[0].visible = thin; meshes.forEach((o, i) => { o.renderOrder = (thin ? 30 : 10) + (left ? 0 : 4) + i; }); }, // a faded hand is drawn last, over the letters and the other hand
    // tips: five targets in this hand's own space
    pose(tips) { u.bones.value[0].copy(palm); tips.forEach((t, f) => bones(f, this.joints[f] = solve(f, t, H), [H[f].pole, H[f].pole, H[f].pole])); },
    // An open hand, held flat. fan turns each finger sideways, bend curls it (radians, one number a joint); the middle knuckle is at 0.
    open(fan, bend) {
      u.bones.value[0].identity();
      still.forEach((j, f) => {
        const out = [j[0]], poles = [], turn = turnAbout([0, 1, 0], fan[f]); let roll = turn;
        for (let i = 0; i < 3; i++) { const fr = frame(j[i], j[i + 1], NAIL_UP[f]), curl = turnAbout(fr.s, bend[f][i]); const before = roll; roll = v => before(curl(v)); out.push(add(out[i], roll(fr.d), H[f].len[i])); poles.push(roll(fr.v)); }
        this.joints[f] = out; bones(f, out, poles);
      });
    },
  };
}
globalThis.Hand = { make, source, AREA, FAN, FROM };
}
