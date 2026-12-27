// The piano itself: the shapes of keys and body, and how they are painted. It is drawn like the app's buttons: flat colours, a darker lip under each key, and shadows with clean edges. js/scene.js puts it in the room and moves the keys.
{
const L = Lesson, { KEY } = Pose, LOW = 21, HIGH = 108, xOf = m => (L.keyPos(m) - L.keyPos(60)) * KEY;

/* ---------- shapes ---------- */
// Smooth where the surface bends gently, sharp where it turns a corner.
function creased(tris, angle = 0.75) {
  const n = tris.length / 9, face = [], at = new Map(), out = new Float32Array(tris.length), key = i => `${Math.round(tris[i] * 2e3)},${Math.round(tris[i + 1] * 2e3)},${Math.round(tris[i + 2] * 2e3)}`;
  for (let t = 0; t < n; t++) {
    const p = tris.slice(t * 9, t * 9 + 9), u = [p[3] - p[0], p[4] - p[1], p[5] - p[2]], v = [p[6] - p[0], p[7] - p[1], p[8] - p[2]], c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    face.push([...c, Math.hypot(...c) || 1e-9]); for (let k = 0; k < 3; k++) { const s = key(t * 9 + k * 3); (at.get(s) || at.set(s, []).get(s)).push(t); }
  }
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) {
    const f = face[t], s = [0, 0, 0]; for (const o of at.get(key(t * 9 + k * 3))) { const g = face[o]; if ((f[0] * g[0] + f[1] * g[1] + f[2] * g[2]) / (f[3] * g[3]) > Math.cos(angle)) for (let c = 0; c < 3; c++) s[c] += g[c]; }
    const l = Math.hypot(...s) || 1; for (let c = 0; c < 3; c++) out[t * 9 + k * 3 + c] = s[c] / l;
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return geo;
}
// A flat outline [[x, y, radius of the corner]…] as points, with the way out of the shape at each one.
function round(corners, seg = 5) {
  const out = [], n = corners.length;
  corners.forEach(([x, y, r = 0], i) => {
    const a = corners[(i + n - 1) % n], b = corners[(i + 1) % n], da = [a[0] - x, a[1] - y], db = [b[0] - x, b[1] - y], la = Math.hypot(...da), lb = Math.hypot(...db); r = Math.min(r, la / 2, lb / 2);
    if (!r) return out.push([x, y]); const p = da.map((v, c) => [x, y][c] + v / la * r), q = db.map((v, c) => [x, y][c] + v / lb * r);
    for (let k = 0; k <= seg; k++) { const t = k / seg, u = 1 - t; out.push([u * u * p[0] + 2 * u * t * x + t * t * q[0], u * u * p[1] + 2 * u * t * y + t * t * q[1]]); }
  });
  const area = out.reduce((s, p, i) => { const q = out[(i + 1) % out.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0); if (area < 0) out.reverse();
  return out.map((p, i) => { const a = out[(i + out.length - 1) % out.length], b = out[(i + 1) % out.length], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d) || 1; return { p, n: [d[1] / l, -d[0] / l] }; });
}
// Stacks an outline (seen from above) at several heights: at(point, way out, level) says where each point goes.
function stack(outline, levels, at) {
  const rows = levels.map(l => outline.map(o => at(o.p, o.n, l))), t = [], put = (...ps) => ps.forEach(p => t.push(...p)), n = outline.length;
  for (let r = 0; r + 1 < rows.length; r++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = rows[r][i], b = rows[r][j], c = rows[r + 1][i], d = rows[r + 1][j]; put(a, c, b, b, c, d); }
  const top = rows.at(-1); for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(top.map(p => new THREE.Vector2(p[0], p[2])), [])) put(top[a], top[c], top[b]);
  for (let i = 0; i < t.length; i += 9) { // every side faces outwards, whichever way the outline ran
    const a = t.slice(i, i + 3), b = t.slice(i + 3, i + 6), c = t.slice(i + 6, i + 9), y = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]); if (i >= (rows.length - 1) * n * 18 && y < 0) t.splice(i + 3, 6, ...c, ...b);
  }
  return creased(t);
}
const bevel = (y, r, inset = 0, k = 5) => Array.from({ length: k + 1 }, (_, i) => { const a = i / k * Math.PI / 2; return { y: y - r + Math.sin(a) * r, inset: inset + (1 - Math.cos(a)) * r }; });
const GAP = 0.1, FRONT = 15, BLACK = 8.6, SLIT = 0.17; // cm: between two keys, length of a white key, of a black key, and beside a black key
function whiteKey(m) {
  const w = (KEY - GAP) / 2, cut = s => { const b = m + s; return L.isBlack(b) && b >= LOW && b <= HIGH ? s * (xOf(b) - xOf(m)) - 0.69 - SLIT : 0; }, l = cut(-1), r = cut(1), z = BLACK + 0.2;
  const shape = [...(l ? [[-l, 0], [-l, z, 0.12], [-w, z, 0.1]] : [[-w, 0]]), [-w, FRONT, 0.2], [w, FRONT, 0.2], ...(r ? [[w, z, 0.1], [r, z, 0.12], [r, 0]] : [[w, 0]])];
  // The top hangs a little over the front, like the plate glued on a real key.
  const levels = [{ y: -2.1, inset: 0, back: 0.16 }, { y: -0.36, inset: 0, back: 0.16 }, { y: -0.34, inset: 0.01, back: 0.02 }, ...bevel(0, 0.11)];
  return stack(round(shape), levels, ([x, z], n, v) => [x - n[0] * v.inset, v.y, z - n[1] * v.inset - (z > FRONT - 0.3 ? v.back || 0 : 0)]);
}
function blackKey() {
  const base = 0.69, top = 0.5, H = 1.2, low = -0.9, shape = round([[-1, 0], [-1, 1, 0.22], [1, 1, 0.22], [1, 0]].map(([x, z, r]) => [x * base, z * BLACK, r]), 5);
  return stack(shape, [{ y: low, inset: 0 }, { y: 0, inset: 0 }, { y: H * 0.5, inset: 0 }, ...bevel(H, 0.2, 0, 7)], ([x, z], n, v) => {
    const up = Math.max(0, v.y) / H, k = 1 - (1 - top / base) * up * 0.72; // sides lean in, and the front slopes back
    return [(x - n[0] * v.inset) * k, v.y - (z > BLACK - 0.6 ? 0.03 : 0), (z - n[1] * v.inset) - Math.max(0, (z - BLACK * 0.7) / (BLACK * 0.3)) * up * 0.95];
  });
}
// A long beam with this outline (z, y), from one end of the piano to the other.
function beam(corners, x0, x1) {
  const o = round(corners, 7).map(o => o.p), t = [], n = o.length; for (let i = 0; i < n; i++) { const a = o[i], b = o[(i + 1) % n]; t.push(x0, a[1], a[0], x1, a[1], a[0], x0, b[1], b[0], x1, a[1], a[0], x1, b[1], b[0], x0, b[1], b[0]); }
  const geo = creased(t); return geo;
}

/* ---------- paint ---------- */
// Every side of a part has one flat colour, picked by the way it faces. A spotlight and shadows change that colour in clear steps, never in soft fades.
const NIGHT = { sun: [15, 24, -15], // the purples and the yellow of the app's dark look
  white: ['#fbfaff', '#a197cf', '#7d70b4', '#ffffff'], black: ['#3a2c63', '#5d4a94', '#150e28', '#6f5bab'], body: ['#43356e', '#2e2250', '#211738', '#6a57a6'], board: ['#34285a', '#34285a', '#211738', '#34285a'], felt: ['#ffc92e', '#d29a12', '#d29a12', '#ffe08a'] }; // top, front, sides, edge
const VERTEX = `
  #include <common>
  #include <shadowmap_pars_vertex>
  varying vec3 vN, vHere, vRoom;
  void main() {
    vec3 transformedNormal = normalize(normalMatrix * normal); vec4 worldPosition = modelMatrix * vec4(position, 1.); vN = normal; vHere = position; vRoom = worldPosition.xyz;
    #include <shadowmap_vertex>
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }`;
const FRAGMENT = `
  #include <common>
  #include <packing>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  uniform vec3 top, front, side, edge, color, glow; uniform float mix_, near, key, dim; varying vec3 vN, vHere, vRoom;
  float cut(float at, float x) { float w = fwidth(x) * .75 + 1e-5; return smoothstep(at - w, at + w, x); } // a clean edge at any size
  void main() {
    vec3 n = normalize(vN); float up = cut(.93, n.y), rim = cut(.25, n.y) * (1. - up), face = step(abs(n.x), n.z);
    vec3 t = top, f = front, s = side, e = edge; // a played key keeps its four tones, in the colour of the hand
    t = mix(t, color, mix_); f = mix(f, color * .50, mix_); s = mix(s, color * .36, mix_); e = mix(e, mix(color, vec3(1.), .42), mix_);
    if (key > 1.5) { rim *= face; s = mix(s, f, .35 * step(.5, n.x)); } // a black key catches the light on its front and a little on its right
    vec3 paint = mix(mix(s, f, face), e, rim); paint = mix(paint, t, up);
    paint = mix(paint, paint * mix(glow, vec3(1.), .12), near); // light from a played key falls on whole keys beside it
    float shade = cut(.5, getShadowMask()); if (key > 1.5) shade = 1.; if (key > .5) shade *= cut(-14.2, vRoom.z); // the board's shadow on the backs of the keys
    paint *= mix(vec3(1.), vec3(.70, .65, .86), (1. - shade) * max(up, rim));
    paint *= mix(vec3(1.), vec3(.64, .60, .76), dim * (1. - mix_)); // out of the light: a whole key or a whole part, so no edge ever runs across a key
    gl_FragColor = vec4(paint, 1.);
    #include <colorspace_fragment>
  }`;
function paint(tones, key = 0) {
  const u = Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.lights), { color: { value: new THREE.Color() }, mix_: { value: 0 }, near: { value: 0 }, glow: { value: new THREE.Color() }, key: { value: key }, dim: { value: key ? 0 : 1 } }); ['top', 'front', 'side', 'edge'].forEach((k, i) => { u[k] = { value: new THREE.Color(tones[i]) }; });
  return new THREE.ShaderMaterial({ uniforms: u, lights: true, vertexShader: VERTEX, fragmentShader: FRAGMENT, extensions: { derivatives: true } });
}

// Everything but the hands. Returns the keys, and light(…) for each picture.
function build(scene, renderer) {
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; // smooth between its dots, so that the clean edge cut from it has no steps
  const sun = new THREE.DirectionalLight('#fff6ec', 3.5); scene.add(sun, sun.target); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 1.6; sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 90 });
  const keys = new Map(), shapes = {}, dark = blackKey();
  for (let m = LOW; m <= HIGH; m++) {
    const black = L.isBlack(m), geo = black ? dark : shapes[`${m % 12}${m === LOW || m === HIGH ? m : ''}`] ||= whiteKey(m), pivot = new THREE.Group(), mat = paint(black ? NIGHT.black : NIGHT.white, black ? 2 : 1), mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = mesh.receiveShadow = true; pivot.position.set(xOf(m), 0, -15); pivot.add(mesh); scene.add(pivot); keys.set(m, { m, black, pivot, paint(color, much) { mat.uniforms.color.value.copy(color); mat.uniforms.mix_.value = much ** (black ? 0.5 : 0.8); } /* a key that comes next has 0.3 of the colour, which is too little to see on a dark key */, dim(much) { mat.uniforms.dim.value = much; }, glow(color, much) { if (much) mat.uniforms.glow.value.copy(color); mat.uniforms.near.value = much; } });
  }
  const x0 = xOf(LOW) - KEY / 2 - 0.1, x1 = xOf(HIGH) + KEY / 2 + 0.1, end = 9, part = (geo, tones) => { const m = new THREE.Mesh(geo, paint(tones)); m.castShadow = m.receiveShadow = true; scene.add(m); };
  part(beam([[-15.7, -1.6], [-15.7, 0.62, 0.3], [-14.85, 0.62, 0.3], [-14.85, -1.6]], x0, x1), NIGHT.felt);
  part(beam([[-15.5, 0.9, 0.5], [-16.3, 7, 2.5], [-24, 11, 1], [-24, -4]], x0 - end, x1 + end), NIGHT.board); // the board behind the keys, quiet, so that the keys stand out
  part(beam([[0.42, -3], [0.42, -0.5, 0.3], [2.2, -0.5, 0.45], [2.2, -3, 0.3]], x0 - end, x1 + end), NIGHT.body); // the rail in front of them
  part(new THREE.BoxGeometry(x1 - x0, 1, 16).translate((x0 + x1) / 2, -3.2, -7.6), Array(4).fill('#0d0d18'));
  for (const [a, b] of [[x0 - end, x0 - 0.15], [x1 + 0.15, x1 + end]]) part(beam([[-16, -4], [-16, 1.4, 0.4], [0.6, 1.0, 0.8], [0.6, -4]], a, b), NIGHT.body);
  return { keys, simpler(on) { sun.shadow.mapSize.setScalar(on ? 1024 : 2048); sun.shadow.map?.dispose(); sun.shadow.map = null; }, light(x, wide, played) { // x, wide: the middle and half the width of what the camera sees, in cm
    sun.position.set(x + NIGHT.sun[0], NIGHT.sun[1], NIGHT.sun[2]); sun.target.position.set(x, 0, -4);
    const near = Math.max(13, Math.ceil(wide / 3) * 3 + 6), cam = sun.shadow.camera; if (cam.right !== near) { Object.assign(cam, { left: -near, right: near, top: near, bottom: -near }); cam.updateProjectionMatrix(); } // all its dots go to what is seen
    for (const k of keys.values()) {
      let best = 0, by = null; for (const p of played) { const d = Math.abs(p.x - k.pivot.position.x) / KEY, much = d < 0.1 ? 0 : p.much * (d < 1.1 ? 0.42 : d < 2.1 ? 0.18 : 0); if (much > best) { best = much; by = p; } }
      k.glow(by?.color, best);
    }
  } };
}
globalThis.Piano = { build };
}
