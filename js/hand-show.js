// Two open hands, held up like a high five, for choosing a hand type and a colour. Every type is drawn at the same scale.
{
const WIDE = 40, TALL = 25; // cm shown, enough for the largest hands
const FAN = [-0.16, 0.19, 0.03, -0.08, -0.08], BEND = [[-0.1, 0.05, 0.1], [0.1, 0.1, 0.05], [0.12, 0.1, 0.06], [0.13, 0.12, 0.06], [0.1, 0.14, 0.08]];
globalThis.createHandShow = function (canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(10, 1, 50, 900), tan = Math.tan(camera.fov * Math.PI / 360);
  const sun = new THREE.DirectionalLight(0xffffff, 1.7); sun.position.set(-14, 26, 30); scene.add(sun, sun.target);
  sun.castShadow = true; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 4; sun.shadow.bias = -0.002; sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 20, bottom: -20, near: 1, far: 90 });
  const hands = [-1, 1].map(side => { const h = Hand.make(side < 0, true), holder = new THREE.Group(); h.side = side; h.holder = holder; h.u.cut.value.set(36, 46); h.group.rotation.x = Math.PI / 2; holder.add(h.group); scene.add(holder); h.setType('large'); return h; });
  const still = matchMedia('(prefers-reduced-motion: reduce)'); let clock = 0, turned = 0, goal = 0, size = '';
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return false; const dpr = Math.min(devicePixelRatio || 1, 2), now = [w, h, dpr].join(); if (now === size) return true;
    size = now; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); camera.aspect = w / h; const d = Math.max(TALL, WIDE / camera.aspect) / 2 / tan; camera.position.set(0, 0, d); camera.near = d - 40; camera.far = d + 40; camera.updateProjectionMatrix(); return true;
  }
  return {
    frame(dt) {
      if (!resize()) return; clock += dt; const calm = still.matches; turned = calm ? goal : turned + (goal - turned) * (1 - Math.exp(-7 * dt)); if (Math.abs(goal - turned) < 1e-3) turned = goal;
      for (const h of hands) {
        const t = clock * 1.1 + (h.side > 0 ? 0 : 1.3), sway = calm ? 0 : 1;
        h.open(FAN.map((a, f) => a * (1 + 0.1 * sway * Math.sin(t * 0.7 + f * 0.4))), BEND.map((b, f) => b.map((a, i) => a + 0.035 * sway * Math.sin(t + f * 0.7 + i * 0.3))));
        h.holder.position.set(h.side * (9.6 - 0.9 * turned), -1.6 + 0.12 * sway * Math.sin(t * 0.8), 0); h.holder.rotation.set(-0.1, h.side * (Math.PI * turned - 0.06) + 0.03 * sway * Math.sin(t * 0.6), h.side * -0.05);
      }
      renderer.render(scene, camera);
    },
    setHand(id) { for (const h of hands) h.setType(id); },
    setSkin(paint) { for (const h of hands) { h.u.tone.value.set(paint.skin || paint[h.side < 0 ? 'left' : 'right']); h.u.plain.value = paint.skin ? 0 : 1; } },
    turn(palms) { goal = palms ? 1 : 0; },
  };
};
}
