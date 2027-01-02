// The keyboard, the two hands and the camera.
{
const { KEY, restTip, PRESS, glide, still, follow, air, landing, trail } = Pose, L = Lesson;
const LOW = 21, HIGH = 108, MID = L.keyPos(60);
const xOf = pos => (pos - MID) * KEY;
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const GOLD = new THREE.Color('#ffc92e'), arc = (speed, most) => most * Math.tanh(Math.abs(speed) / 60); // cm a key goes down; cm to rise while moving sideways, more when faster

// A slow phone gets a simpler picture: 1 is fewer dots, 2 also has shadows that move at half speed. A step that doesn't make it faster is taken back, as in Low Power Mode, where every phone draws 30 pictures a second.
globalThis.createPace = function (change) {
  let level = 0, good = 0, before = 0, usual = 0.03, gaps = [];
  const go = n => { level = n; change(n); };
  return dt => {
    gaps.push(dt); if (gaps.length < 90) return;
    const gap = gaps.sort((a, b) => a - b)[45]; gaps = []; // the middle one, so that a hitch now and then doesn't count
    if (before && gap < before * 0.8) { good = level; before = 0; }
    if (before && level === 2) { usual = gap * 1.3; before = 0; go(good); }
    else if (level < 2 && (before || gap > usual)) { before ||= gap; go(level + 1); }
  };
};

globalThis.createStage = function (canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(8, 1, 5, 900);
  const piano = Piano.build(scene, renderer), { keys } = piano;

  const labelGeo = new THREE.PlaneGeometry(1.6, 2.0).rotateX(-Math.PI / 2);
  const labelTex = (ch, middle, on, up) => {
    const c = document.createElement('canvas'), dot = middle && !on, x = ch.length > 2 ? 96 : 64; c.width = 2 * x; c.height = 128; const g = c.getContext('2d'), font = px => { g.font = `800 ${px}px "Be Vietnam Pro", system-ui, sans-serif`; }; // a long name, as Sol, gets a wider label (wear)
    if (dot) { g.fillStyle = '#17151c'; g.beginPath(); g.arc(64, 64, 56, 0, 7); g.fill(); }
    g.fillStyle = middle || on ? '#fff' : '#3d3944'; font(84); const px = Math.min(84, Math.floor(84 * (dot ? 88 : 2 * x - (on || up ? 18 : 6)) / g.measureText(ch).width)), y = 64 + px * 0.357; font(px); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; if (on || up && !dot) { g.lineWidth = 13; g.lineJoin = 'round'; g.strokeStyle = on ? '#17151c' : '#dfe2ff'; g.strokeText(ch, x, y); } g.fillText(ch, x, y);
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const texes = {}, tex = (name, mid, on, up) => { const ch = Names.note(name); return texes[ch + mid + on + up] ||= labelTex(ch, mid, on, up); }; // up: a long name moved up between the black keys has a light edge, so it can be read where it reaches over them
  const wear = (k, name) => { k.label.material.map = tex(name, k.dot, k.on, !!k.up); const long = Names.note(name).length; k.wide = long > 2 ? 1.5 : 1; k.narrow = [0.8, 0.76, 0.72][long - 1] || 0.72; }, labelSize = (k, s) => k.label.scale.set(s * k.wide, s, s);
  const REST = -5.1;
  for (const k of keys.values()) {
    const { m, black, pivot } = k; Object.assign(k, { at: REST, down: 0, tint: 0, out: 0, color: new THREE.Color(), on: false, dot: m === 60 });
    k.label = new THREE.Mesh(labelGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
    k.label.position.set(0, black ? 1.26 : 0.03, 15 + REST); k.label.visible = !black; wear(k, L.letter(m)); labelSize(k, black ? 0.72 : 1); k.label.renderOrder = 1; pivot.add(k.label);
  }
  let lastColors = null;
  document.fonts?.load('800 84px "Be Vietnam Pro"').then(() => {
    for (const k of Object.keys(texes)) { texes[k].dispose(); delete texes[k]; }
    for (const k of keys.values()) k.style = null; // the next frame writes every name again
    if (lastColors) setColors(lastColors); // the badges too, if they were drawn with the stand-in font
  }).catch(() => {});
  // Hands
  const badgeTex = (n, bg, fg, ring) => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.beginPath(); g.arc(64, 64, 54, 0, 7); g.fillStyle = bg; g.fill(); g.lineWidth = 9; g.strokeStyle = ring; g.stroke();
    g.fillStyle = fg; g.font = '800 76px "Be Vietnam Pro", system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(n, 64, 91);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const letterTex = (ch, bg) => { // L or R on the back of the hand, so colour is never the only sign
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.beginPath(); g.roundRect(10, 10, 108, 108, 30); g.fillStyle = bg; g.fill(); g.lineWidth = 8; g.strokeStyle = '#fff'; g.stroke();
    g.fillStyle = '#fff'; g.font = '800 80px "Be Vietnam Pro", system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(ch, 64, 93);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const hands = {};
  for (const name of L.HANDS) {
    const h = hands[name] = Hand.make(name === 'left'); h.setType('large'); h.name = name; h.sign = name === 'left' ? -1 : 1;
    h.show = 1; h.at = { x: still(xOf(MID + (name === 'left' ? -5 : 2))), y: still(0), z: still(0), turn: still(0) };
    h.tips = [0, 1, 2, 3, 4].map(f => { const r = restTip(f); return [h.at.x.x + h.sign * r[0], r[1], r[2]]; }); h.paths = h.tips.map(t => t.map(still)); h.keys = [0, 0, 0, 0, 0]; h.on = []; h.tops = []; // where each fingertip is, in the room, and the key it is on
    h.press = [0, 0, 0, 0, 0]; h.heads = [0, 0, 0, 0, 0]; h.off = 0; h.up = still(0); h.trail = still(0); h.lands = [0, 1, 2, 3, 4].map(() => ({ x: 0, v: 0 })); // lands: how much a finger has let go of the hand to meet its key // heads: the key a finger is still on its way to
    h.badges = h.tips.map((_, f) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true })); s.renderOrder = 40 + f; s.center.set(0.5, 0.5); scene.add(s); return s; });
    h.letter = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true })); h.letter.renderOrder = 39; scene.add(h.letter);
    scene.add(h.group);
  }
  const colors = { right: new THREE.Color(), left: new THREE.Color() };
  function setColors(c) {
    lastColors = c;
    for (const h of Object.values(hands)) {
      const base = c[h.name]; colors[h.name].set(base);
      h.u.color.value.set(base);
      h.letter.material.map?.dispose(); h.letter.material.map = letterTex(h.name === 'left' ? 'L' : 'R', c[h.name + 'Chip']); h.letter.material.needsUpdate = true;
      h.badges.forEach((s, f) => { h.maps ||= []; h.maps[f]?.forEach(t => t.dispose()); h.maps[f] = [badgeTex(f + 1, '#ffffff', c[h.name + 'Chip'], c[h.name + 'Chip']), badgeTex(f + 1, c[h.name + 'Chip'], '#ffffff', '#ffffff'), badgeTex(f + 1, '#0000', faint, '#0000')]; s.look = -1; });
    }
  }

  let faint = '#2b1d18'; // a number straight on the skin: dark on light skin, light on dark skin
  function setSkin(paint) { const n = parseInt((paint.skin || '#4060ff').slice(1), 16), ink = (n >> 16) * 0.3 + (n >> 8 & 255) * 0.59 + (n & 255) * 0.11 > 120 ? '#2b1d18' : '#ffffff'; if (ink !== faint) { faint = ink; if (lastColors) setColors(lastColors); } for (const h of Object.values(hands)) { h.u.tone.value.set(paint.skin || paint[h.name]); h.u.plain.value = paint.skin ? 0 : 1; } }

  // What to show. set by the app: notes down, notes coming next, which hands matter, where the hands sit.
  // eye: { to, from } looks from the side instead, in cm from middle C, with no numbers on the hand. names: the keys that show their letter, or null for all of them.
  // shine: keys lit in yellow because the lesson is about them. hush: keys whose letter is hidden, because a label beside them already says it. plain: middle C looks like the other keys, with no dark dot. bare: no hand is shown. under: pixels at the bottom that buttons cover.
  const want = { shine: [], hush: [], plain: false, bare: false, under: 0, eye: null, names: null, down: [], soon: [], ready: [], wait: [], time: {}, free: true, anchors: { right: MID + 2, left: MID - 5 }, stage: 'both', range: [MID - 8, MID + 6] };
  const inv = new THREE.Matrix4(), inv1 = new THREE.Matrix4(), calm = matchMedia('(prefers-reduced-motion: reduce)');
  let size = [0, 0], view = null, goal = null, snap = true, sized = true;
  const v3 = new THREE.Vector3(), tip = new THREE.Vector3();
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return false;
    const dpr = Math.min(devicePixelRatio || 1, [2, 1.5, 1][slow]);
    if (size[0] === w && size[1] === h && size[2] === dpr) return true;
    sized ||= size[0] !== w; size = [w, h, dpr]; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    goal = null; return true; // only the camera may jump to a new size, never the hands
  }
  // Closest camera that still shows the wanted keys and the working part of the hands.
  const TILT = 1; // steep enough to see key names past the fingertips
  // The lens is long (nearly flat) so a raised finger never seems to be over the neighbouring key.
  const HALF = Math.tan(camera.fov * Math.PI / 360);
  function place(x, z, d) { camera.near = Math.max(5, d - 60); camera.far = d + 80; camera.updateProjectionMatrix(); camera.position.set(x, Math.sin(TILT) * d, z + Math.cos(TILT) * d); camera.lookAt(x, 0, z); camera.updateMatrixWorld(); }
  function fit(back = -15.9) { // back: how far in the first note screen shows the keys
    const wide = camera.aspect > 1.9, z0 = want.close ? back : wide && want.bare ? -14 : wide ? (want.deep ? -13.5 : -9) : -15.5, z1 = want.close ? (wide ? 1.6 : 5) : want.bare ? 1.6 : wide ? 6.5 : 11, lift = want.under / size[1]; // lift: the middle of what the buttons leave free
    const x0 = xOf(want.range[0] - 0.7), x1 = xOf(want.range[1] + 0.7), x = (x0 + x1) / 2; let z = -2, lo = 60, hi = 700;
    for (let i = 0; i < 24; i++) {
      const d = (lo + hi) / 2; let a, b, wx;
      for (let k = 0; k < 4; k++) {
        place(x, z, d); a = v3.set(x, 0, z0).project(camera).y; b = v3.set(x, 1, z1).project(camera).y; wx = Math.abs(v3.set(x1, 0, 0).project(camera).x);
        z -= ((a + b) / 2 - lift) * d * HALF * 1.17;
      }
      (a < 0.97 && b > -0.97 + 2 * lift && wx < 0.98) ? hi = d : lo = d;
    }
    if (want.close && back < -9.5 && hi * HALF * camera.aspect > KEY * 4.1) return fit(back + 0.8); // closer, so that every key is wide enough for a finger
    return { x, z, d: hi };
  }

  let slow = 0; const watch = createPace(n => { if (!n !== !slow) piano.simpler(!!n); slow = n; renderer.shadowMap.autoUpdate = n < 2; });
  function pace(dt) { if (!snap && !want.rests && !document.querySelector('dialog[open]')) watch(dt); if (slow > 1) renderer.shadowMap.needsUpdate = snap || (odd = !odd); }
  let odd = false;
  // Places the hands apart. Worked out again only when a hand gets another place or other fingers to play with.
  let apart = null; const known = new Map();
  // Preview the same glides as the frame, without advancing the real hands or the keys.
  function preview(h) {
    const copy = x => ({ ...x }), p = { ...h, group: new THREE.Object3D(), now: copy(h.now), at: {} };
    for (const k in h.at) p.at[k] = copy(h.at[k]);
    for (const k of ['up', 'trail']) p[k] = copy(h[k]);
    p.lands = h.lands.map(copy);
    for (const k of ['press', 'keys', 'tops', 'heads', 'on', 'hold']) p[k] = h[k].slice();
    p.tips = h.tips.map(t => t.slice()); p.paths = h.paths.map(t => t.map(copy));
    return p;
  }
  const pin = (h, f) => Math.max(Math.min(1, h.press[f] * 4), h.lands[f].x);
  const MAX_ASIDE = 5;
  function movingHand(h) {
    const matrix = h.group.matrixWorld, at = q => v3.fromArray(q).applyMatrix4(matrix).toArray();
    inv1.copy(matrix).invert();
    // One cm away from the other hand, expressed in the turned hand's coordinates.
    const axis = Pose.sub(v3.set(h.sign, 0, 0).applyMatrix4(inv1).toArray(), v3.set(0, 0, 0).applyMatrix4(inv1).toArray());
    const scale = Pose.dot(axis, axis);
    let room = MAX_ASIDE;
    h.targets.forEach((q, f) => {
      const fixed = h.hold[f];
      if (!fixed) return;
      // Stop the wrist where the finger would straighten: |tip - base - axis * distance| = length.
      const { base, len } = h.shape[f], v = Pose.sub(q, base), along = Pose.dot(v, axis);
      const spare = Math.max(0, (len.reduce((a, b) => a + b) * 0.995) ** 2 - Pose.dot(v, v));
      room = Math.min(room, (along + Math.sqrt(along * along + scale * spare)) / (scale * fixed));
    });
    function targets(d) {
      if (!d) return h.targets;
      const out = Math.min(room, d), tips = h.targets.map((q, f) => Pose.add(q, axis, -out * h.hold[f]));
      const gap = (q, f) => Pose.dot(Pose.sub(q[f + 1], q[f]), axis) / scale;
      // A loose finger goes back with the held finger beside it, so it never passes through it.
      for (let f = 3; f >= 0; f--) {
        const short = Math.min(1.5, gap(h.targets, f)) - gap(tips, f);
        if (short > 0) tips[f] = Pose.add(tips[f], axis, -short * (1 - h.hold[f]));
      }
      // If the wrist can't go any farther, close the gaps between loose
      // fingers, starting at the little finger. The thumb can fold underneath.
      for (let f = 3; f >= 0 && d > out; f--) {
        const tuck = Math.min(d - out, Math.max(0, gap(tips, f) - (f ? 1.5 : 0.6)));
        tips[f] = Pose.add(tips[f], axis, tuck * (1 - h.hold[f]));
      }
      return tips.map((q, f) => { // no loose finger grows longer than its bones
        const { base, len } = h.shape[f], v = Pose.sub(q, base), far = Math.hypot(...v), most = Math.max(len.reduce((a, b) => a + b) * 0.985, Math.hypot(...Pose.sub(h.targets[f], base)));
        return far > most && h.hold[f] < 1 ? Pose.add(base, v, most / far) : q;
      });
    }
    return {
      bones(d) {
        const dx = h.sign * Math.min(d, room), shift = q => { const p = at(q); p[0] += dx; return p; };
        const joints = targets(d).map((q, f) => Pose.solve(f, q, h.shape, 12).map(shift)), b = h.shape[1].base;
        return Apart.bonesOf(joints, h.shape, shift([b[0] + 0.6, b[1], b[2] + 6]));
      },
      apply(d) {
        h.targets = targets(d); h.group.position.x += h.sign * Math.min(d, room); h.group.updateMatrixWorld();
        h.targets.forEach((q, f) => v3.fromArray(q).applyMatrix4(matrix).toArray(h.tips[f]));
      }
    };
  }
  const aside = { x: 0, v: 0 };
  function dodge(left, right, dt, move) {
    let goal = 0;
    const near = Math.min(right.x - left.x, right.at.x.goal - left.at.x.goal) < 30 && right.x > left.x; // crossed hands would only be pushed into each other
    if (!apart || !near) {
      if (snap || aside.x < 0.001) { aside.x = aside.v = 0; return; }
    }
    const l = movingHand(left), r = movingHand(right);
    if (apart && near) {
      // Measure the uncorrected paths, so a successful dodge doesn't cancel
      // itself on the next frame. Check again after bending the planted fingers.
      const check = (a, b, air) => {
        for (let i = 0; i < 5 && goal < MAX_ASIDE; i++) {
          const { deep } = Apart.clash(a.bones(goal), b.bones(goal), air);
          if (deep < 0.01) break;
          goal = Math.min(MAX_ASIDE, goal + deep * 0.65);
        }
      };
      check(l, r, 0.15);
      const moving = h => Object.values(h.at).some(g => g.left) || h.paths.some(t => t.some(g => g.left));
      if (!snap && dt && (moving(left) || moving(right))) {
        const a = preview(left), b = preview(right), step = 0.03; // look 120 ms ahead
        for (let i = 0; i < 4; i++) {
          for (const h of [a, b]) {
            if (h.now.now) h.now.due = Math.max(0, h.now.due - step);
            move(h, step);
          }
          check(movingHand(a), movingHand(b), 0.55); // Apart's full clearance while the fingers are in flight
        }
      }
    }
    const d = Math.min(MAX_ASIDE, follow(aside, goal, snap ? 0 : goal > aside.x ? 0.15 : 0.32, dt));
    if (d > 0.001) { l.apply(d); r.apply(d); }
  }
  function settle() {
    const { left, right } = hands; if (want.stage !== 'both' || want.bare) { apart = null; return; }
    const two = [left, right].map(h => { const { plan, goalX, mine, due, turn } = h.now, ready = h.now.ready.filter(n => n.t === turn && (want.free || due < 1)); /* a hand with time to spare can still move aside */ return { at: goalX, sign: h.sign, plan, H: h.shape, on: [...mine, ...ready].map(n => n.finger - 1), soon: ready.map(n => n.finger - 1) }; });
    const top = apart ? Math.sign(Math.round(apart.change.map(c => c.in + c.over + c.up).reduce((a, b) => a - b))) : 0; /* which hand is over the other now: it stays so */ const key = JSON.stringify([two.map(h => [h.H.id, h.at, h.plan, h.on, h.soon])]), id = key + top; if (apart?.key !== key) { const old = known.get(id); apart = old || { key, ...Apart.settle(...two, snap ? null : apart) }; if (!old) { if (known.size > 600) known.clear(); known.set(id, apart); } } // music repeats: a place that was worked out once is kept
    [left, right].forEach((h, k) => { h.now.plan = apart.plans[k]; }); apart.close = !!apart.two;
  }
  function frame(dt) {
    if (!resize()) return; pace(dt);
    const key = [want.range, want.deep, want.close, want.bare, want.under].join(); if (!goal || goal.key !== key) goal = { ...fit(), key };
    view ||= { ...goal, paths: { x: still(goal.x), z: still(goal.z), d: still(goal.d) } };
    for (const p of ['x', 'z', 'd']) view[p] = glide(view.paths[p], goal[p], snap || sized ? 0 : 0.7, dt); sized = false;
    place(view.x, view.z, view.d); if (want.eye) { const { to, from } = want.eye, far = Math.max(1, 1 / camera.aspect); camera.position.set(...to.map((v, i) => v + from[i] * far)); camera.lookAt(...to); camera.near = 5; camera.far = 600; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); }

    const quick = snap ? 1 : ease(26, dt);
    const small = size[1] < 250 || size[0] < 640, px = small ? Math.max(12, Math.min(18, Math.max(14, size[1] * 0.075), KEY * size[1] / (2 * HALF * view.d))) : /* never wider than a key, so the fingers stay in sight */ Math.max(20, Math.min(36, size[1] * 0.07)), world = px * 2 * HALF / size[1], past = 2.1 + world * view.d * 0.75; // cm from a fingertip to a letter that clears its number badge
    for (const h of Object.values(hands)) {
      // When the hand is already leaving for a far-off note, its fingers let go of keys they can no longer reach.
      const near = n => n.hand === h.name && Math.abs(xOf(L.keyPos(n.midi)) - xOf(want.anchors[h.name]) - h.sign * restTip(n.finger - 1)[0]) < (n.finger === 1 || n.finger === 5 ? 9 : 6.5); // the outer fingers reach furthest, as in a tenth
      const { due = 9, gap = 0.4, t: turn, take, leave, first } = want.time[h.name] || {}, next = f => !want.free && want.ready.find(n => n.hand === h.name && n.finger === f);
      // A finger that plays again soon lets go in time to lift and get there, further ahead the further it goes.
      const crossed = n => !want.free && n.finger > 1 && due < Math.min(gap * 0.6, 0.3) && want.ready.some(m => m.hand === h.name && m.t > n.t && m.finger > 1 && (m.finger - n.finger) * h.sign * (L.keyPos(m.midi) - L.keyPos(n.midi)) < 0); // the next finger goes past this one: it makes room
      const leaves = n => { const m = next(n.finger); return leave && !want.ready.includes(n) || crossed(n) || m && m.t > n.t && due < Math.min(gap * 0.6, 0.36 + Math.abs(L.keyPos(m.midi) - L.keyPos(n.midi)) * 0.035); };
      const other = want.time[h.name === 'left' ? 'right' : 'left'], taken = n => !want.free && want.stage === 'both' && [...want.down, ...(other && other.due < due - 1e-3 ? want.ready : [])].some(m => m.hand !== h.name && m.midi === n.midi); // a key the other hand still needs first: don't wait over it
      const mine = want.down.filter(n => near(n) && !leaves(n)), ready = want.ready.filter(n => near(n) && !mine.some(m => m.finger === n.finger) && !(due > 0.4 && taken(n)));
      const busy = [...mine, ...ready], reach = n => h.sign * L.keyPos(n.midi), wait = []; // idle fingers wait over the keys they play from this place, unless that would cross a finger
      for (const n of want.wait) if (near(n) && !busy.some(m => m.finger === n.finger) && [...busy, ...wait].every(m => m.finger !== n.finger && (reach(n) - reach(m)) * (n.finger - m.finger) > 0)) wait.push(n);
      const goalX = xOf(want.anchors[h.name]), now = !want.free && !snap;
      const same = now && h.now.turn === turn && Math.abs(h.now.gap - gap) < 0.01 && h.now.ready.some(n => n.t === turn) && due <= h.now.due;
      const timing = same ? h.now.timing : Pose.stroke(gap, Math.max(dt, due + dt));
      const use = [...busy, ...wait].map(n => ({ f: n.finger - 1, x: h.sign * (xOf(L.keyPos(n.midi)) - goalX), black: L.isBlack(n.midi) }));
      h.position = Pose.position(h.sign * goalX, use, h.shape, snap ? null : h.position);
      h.now = { due, gap, take, turn, first, mine, ready, goalX, timing, now, plan: h.position.plan };
    }
    settle(); // both hands together, so that they never pass through each other
    function move(h, dt) {
      const active = L.inStage({ hand: h.name }, want.stage);
      const { due, gap, take, turn, first, mine, ready, goalX, timing, now, plan } = h.now;
      const { at } = h, x = goalX + h.sign * plan.x, pressure = Math.max(...h.press);
      const idle = now && !first && want.time[h.name] && !mine.length && !pressure && due > timing.hit;
      h.off = idle ? h.off + dt : 0;
      const rest = h.off + due;
      const lift = idle && !calm.matches ? air(rest, Math.max(gap, rest)) : 0;
      const land = lift * landing(due, timing.peak, rest) * (apart?.close ? 0.15 : 1);
      const high = follow(h.up, land, snap || calm.matches ? 0 : land > h.up.x ? 0.55 : 0.3, dt);
      const size = Math.min(1, h.shape[2].len.reduce((a, b) => a + b) / Pose.lengths(2).reduce((a, b) => a + b));
      h.rise = high * 1.8 * size;

      // One clock for the whole shift. Only the anchor and reach determine
      // the resting wrist. The small travel arc and trail vanish on landing.
      const time = snap ? 0 : Pose.shift(Math.hypot(x - at.x.x, plan.z - at.z.x), due, take, lift, now && ready.length);
      const going = Math.abs(x - at.x.x) > KEY * 0.8; // on a real move every finger goes with the hand
      h.x = glide(at.x, x, time, dt, true);
      h.z = glide(at.z, plan.z, time, dt, true);
      h.y = glide(at.y, plan.up || 0, snap ? 0 : Math.max(time, 0.18), dt, true);
      const turned = glide(at.turn, -plan.turn * h.sign, time, dt, true);
      h.show += ((!active ? 0 : (h.hides > 0.25 ? 0.6 : 1) * (want.faint?.[h.name] ?? 1)) - h.show) * (snap ? 1 : ease(8, dt));
      h.group.scale.set(h.sign, 1, 1);
      h.group.position.set(h.x, h.y, h.z);
      h.group.rotation.set(0, turned, 0);
      h.group.updateMatrix();
      inv.copy(h.group.matrix).invert();
      const loose = 1 - pressure;
      const trails = follow(h.trail, now ? trail(at.x.v, gap) : 0, snap || calm.matches ? 0 : 0.12, dt);
      h.y += loose * (h.rise + (calm.matches ? 0 : (1 - high) * arc(at.x.v, 0.4)));
      h.group.position.y = h.y;
      h.group.rotation.y += calm.matches ? 0 : loose * trails;
      h.group.updateMatrixWorld(); inv1.copy(h.group.matrixWorld).invert();

      h.tips.forEach((t, f) => {
        const n = mine.find(n => n.finger === f + 1), r = !n && ready.find(n => n.finger === f + 1);
        const rt = plan.tips[f], [gx, gy, gz] = h.paths[f], x = goalX + h.sign * rt[0];
        const away = n && want.free && !snap && (Math.abs(gx.x - x) > KEY * 0.2 || h.keys[f] !== n.midi && (h.press[f] > 0 || gy.x < rt[1])); // over the key and above it, before it goes down
        const until = r && now && r.t === turn ? Math.max(0, due) : Infinity;
        const down = away ? null : n || until <= timing.hit && r;
        // Only a finger that plays next has to be there on time. The others go over to their next keys without a dash.
        for (const g of [gx, gz]) if (g.left > until) g.left = until;
        const tight = [...mine, ...ready].some(m => { const g = m.finger - 1; return f && g && g !== f && (goalX + h.sign * plan.tips[g][0] - gx.x) * h.sign * (g - f) < KEY * 0.4; }); // in the way of a finger that plays
        const slide = n && !want.free && h.press[f] < 1 ? 0 : !n && !r && now && !going && !tight && time < 0.3 ? 0.3 : time;
        t[0] = glide(gx, x, slide, dt, true);
        t[2] = glide(gz, rt[2], slide, dt, true);
        const releasing = !snap && !down && h.press[f] > 0;
        const top = releasing ? Math.max(h.tops[f], rt[1]) : rt[1]; // clear of the old key first
        t[1] = Pose.press(gy, top, n && !away, until, timing, dt, snap || n && !want.free,
          !n && !r && !releasing ? slide : undefined);
        follow(h.lands[f], down || until <= timing.start ? 1 : 0, snap ? 0 : 0.15, dt);
        if (down) { h.keys[f] = down.midi; h.tops[f] = rt[1]; }
        else if (!releasing) h.keys[f] = 0; // report the final zero to the key before forgetting it
        h.press[f] = down || releasing && gy.left ? Math.max(0, Math.min(down ? 1 : h.press[f], (h.tops[f] - t[1]) / PRESS)) : 0;
        h.on[f] = !!down && h.press[f] > 0.4;
        h.heads[f] = away ? n.midi : 0;
      });
      h.over = plan.far > 1 ? snap ? 1 : Math.min(1, (h.over || 0) + dt * 12) : Math.max(0, (h.over || 0) - dt * 4); // over: even from its best place the hand is too small for these keys (marked ! in the lesson), so it shows the right keys anyway. In any other case no finger is pulled long
      h.targets = h.tips.map((t, f) => {
        // Loose fingers ride with the palm. A planted tip stays on the key.
        const { base, len } = h.shape[f], fixed = pin(h, f);
        const q = v3.fromArray(t).applyMatrix4(inv).toArray();
        if (fixed) {
          const on = tip.fromArray(t).applyMatrix4(inv1).toArray();
          for (let i = 0; i < 3; i++) q[i] += (on[i] - q[i]) * fixed;
        }
        const v = Pose.sub(q, base), far = Math.hypot(...v), most = (len[0] + len[1] + len[2]) * (1 + fixed * h.over);
        const target = far > most ? Pose.add(base, v, most / far) : q;
        tip.fromArray(target).applyMatrix4(h.group.matrixWorld).toArray(t);
        return target;
      });
      // How much each finger holds its place while the wrist moves aside. It fades after the finger lets go, so that nothing springs away.
      h.hold = h.tips.map((_, f) => Math.max(pin(h, f), snap || !h.hold ? 0 : h.hold[f] * Math.exp(-dt / 0.1)));
    }
    for (const h of Object.values(hands)) move(h, dt);
    dodge(hands.left, hands.right, dt, move);
    // Read finger travel from this frame before drawing the keys.
    const under = {}; for (const h of Object.values(hands)) if (L.inStage({ hand: h.name }, want.stage)) h.keys.forEach((m, f) => { if (m) under[m] = Math.max(under[m] || 0, h.press[f]); if (h.heads[f]) under[h.heads[f]] ??= 0; }); // a key goes down and up with the finger on it
    for (const k of keys.values()) {
      const n = want.down.find(n => n.midi === k.m), s = !n && want.soon.find(n => n.midi === k.m);
      if (k.m in under) k.played = n; // once its finger has left, a key stays up, though the pedal holds the sound
      k.down = under[k.m] ?? k.down + ((n && k.played !== n ? 1 : 0) - k.down) * quick; const shine = !n && !s && want.shine.includes(k.m); k.tint += ((n || shine ? 1 : s ? 0.3 * (want.faint?.[s.hand] ?? 1) : 0) - k.tint) * quick;
      if (n || s) k.color.copy((n || s).shine ? GOLD : colors[(n || s).hand]); else if (shine) k.color.copy(GOLD);
      const pos = L.keyPos(k.m), out = pos < want.range[0] - 0.4 || pos > want.range[1] + 0.4 ? 1 : 0; k.out += (out - k.out) * quick; k.dim(k.out);
      k.pivot.rotation.x = k.down * (k.black ? 0.075 : 0.062);
      k.paint(k.color, k.tint);
      if (k.label) { // the letter moves along the key, just past the fingertip that is on it
        const by = n || s, over = by ? hands[by.hand].tips : want.free && !k.black && !want.names ? Object.values(hands).filter(h => L.inStage({ hand: h.name }, want.stage)).flatMap(h => h.tips) : [], on = over.filter(t => Math.abs(t[0] - k.pivot.position.x) < KEY * (by ? 0.6 : 0.5)) /* while the lesson waits, the letters under resting fingers move too */, far = k.far = Math.max(-12.9, Math.min(k.black ? -8 : REST, ...on.map(t => t[2] - past)));
        k.at += (far - k.at) * (snap ? 1 : ease(12, dt)); k.label.position.z = 15 + k.at;
        const name = n?.name || L.letter(k.m), dot = k.m === 60 && !want.plain, up = !k.black && Names.note(name).length > 1 && REST - k.at > 0.4; if (!!n !== k.on || dot !== k.dot || k.style !== Names.style || up !== k.up) { k.up = up; k.on = !!n; k.dot = dot; k.style = Names.style; wear(k, name); if (k.black) labelSize(k, k.wide > 1 ? 0.58 : 0.72); }
        if (k.black) k.label.visible = !!n && !want.names && !want.hush.includes(k.m); else k.label.visible = (!want.names || want.names.includes(k.m)) && !want.hush.includes(k.m), labelSize(k, k.narrow < 0.8 ? 1 - (1 - k.narrow) * Math.min(1, (REST - k.at) / 1.2) : k.at < -7 ? 0.8 : 1); // between the black keys a white key is narrow
      }
    }
    piano.light(view.x, Math.max(view.d * HALF * camera.aspect, (want.range[1] - want.range[0]) * KEY * 0.5), [...keys.values()].filter(k => k.tint > 0.35 && !k.color.equals(GOLD)).map(k => ({ x: k.pivot.position.x, much: (k.tint - 0.3) / 0.7, color: k.color })));
    const toPlay = [...want.down, ...want.ready, ...want.soon].map(n => { const k = keys.get(n.midi); return { hand: n.hand, spot: [k.pivot.position.x, k.black ? 1.2 : 0, k.far] }; });
    for (const h of Object.values(hands)) {
      const active = L.inStage({ hand: h.name }, want.stage), { due } = h.now;
      h.fade(h.show); h.press.forEach((p, f) => h.u.glow.value[f] = p);
      h.pose(h.targets);
      const fingers = h.joints.map(j => j.map(q => v3.fromArray(q).applyMatrix4(h.group.matrixWorld).toArray())); h.hides = active && toPlay.some(n => !(n.hand === h.name && h.rise > 0.5 && due > 0.5) && Pose.covers(fingers, n.spot)) /* in the air it may pass over its own next letters */ ? (snap ? 1 : (h.hides || 0) + dt) : 0; // seconds a letter to play has been hidden: a finger just passing over doesn't count
      h.letter.position.set(h.shape[2].base[0] + 0.6, h.shape[2].base[1] + 1.2, h.shape[2].base[2] + (small ? 1.2 : camera.aspect > 1.9 ? 1.2 : 2.6)).applyMatrix4(h.group.matrixWorld); { const sc = world * 1.15 * h.letter.position.distanceTo(camera.position); h.letter.scale.set(sc, sc, 1); h.letter.material.opacity = active ? want.faint ? h.show : 1 : 0; h.letter.visible = active && !want.eye; }
      h.badges.forEach((s, f) => {
        const j = h.joints[f], a = small ? j.at(-2) : j[1], b = small ? j.at(-1) : j[2], k = small ? 0.8 : f ? 0.12 : 0.85, on = !!h.on[f], look = on ? 1 : small ? 2 : 0; // on a small screen the numbers sit on the fingertips, and a finger that rests has only a faint one
        s.position.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + 0.7, a[2] + (b[2] - a[2]) * k).applyMatrix4(h.group.matrixWorld);
        const sc = world * s.position.distanceTo(camera.position) * (small ? on ? 1 : 0.85 : 1 + 0.28 * h.press[f]); s.scale.set(sc, sc, 1);
        s.visible = active && !want.eye; if (look !== s.look) { s.look = look; s.material.map = h.maps[f][look]; s.material.opacity = look === 2 ? 0.6 : 1; } if (want.faint || s.faded) { s.material.opacity = (want.faint ? h.show : 1) * (look === 2 ? 0.6 : 1); s.faded = !!want.faint; }
      });
    }
    snap = false; renderer.render(scene, camera);
  }
  // Where a key is in the picture, in pixels: for the first note screen.
  const spot = m => { const x = xOf(L.keyPos(m)), black = L.isBlack(m), side = black ? 0.69 : KEY / 2, front = black ? -6.4 : 0.2, at = (x, z) => { v3.set(x, 0, z).project(camera); return [(v3.x + 1) / 2 * size[0], (1 - v3.y) / 2 * size[1]]; }, a = at(x - side, front), b = at(x + side, front), top = Math.max(0, at(x, -15)[1]); return [a[0], top, b[0] - a[0], a[1] - top]; }; // as wide as its front
  // Where a point in the room is in the picture, in pixels.
  const see = p => { v3.set(...p).project(camera); return [(v3.x + 1) / 2 * size[0], (1 - v3.y) / 2 * size[1]]; };
  // The key under a point on the screen: a black key first, since it lies over two white ones.
  function keyAt(left, up) {
    const r = canvas.getBoundingClientRect(), x = left - r.left, y = up - r.top, all = [...keys.keys()].sort((a, b) => L.isBlack(b) - L.isBlack(a));
    return all.find(m => { const [l, t, w, h] = spot(m); return x >= l && x < l + w && y >= t && y <= t + h; });
  }
  return { want, frame, spot, see, keyAt, setColors, setSkin, setHand(id) { for (const h of Object.values(hands)) h.setType(id); }, snap() { snap = true; } };
};
}
