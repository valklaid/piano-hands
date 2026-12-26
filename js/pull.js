// Pulling a panel shut on a phone. The panel follows the finger exactly, can be caught again at any moment, and on release carries on at the finger's speed.
// Pull.add(box, handle, { on(), sideways(), still(), close() }): down when upright, to the right when the phone is sideways. Pull.reset(box) puts it back at once.
{
const boxes = new WeakMap();
// How much further a push of this speed (px a second) would carry the panel: a gentle flick, about 450 px a second after a short pull, is enough to shut it.
const project = v => v / 1000 * 0.996 / (1 - 0.996);
// Against the pull there is nothing to reach, so it gives less and less.
const soft = (d, size) => d >= 0 ? d : d * size * 0.55 / (size - 0.55 * d);
// One small step of a spring without bounce. It takes about `response` seconds to arrive.
function spring(x, v, to, dt, response = 0.3) { const w = 2 * Math.PI / response, d = x - to, c = v + w * d, e = Math.exp(-w * dt); return [to + (d + c * dt) * e, (v - w * c * dt) * e]; }
const shuts = (at, v, size) => at + project(v) > size / 2;

function add(box, handle, { on, sideways, still, close }) {
  let x = 0, v = 0, frame = 0, grab = null, side = false, trail = [];
  const size = () => side ? box.offsetWidth : box.offsetHeight;
  const put = n => { x = n; box.style.transition = 'none'; box.style.translate = side ? `${n}px 0` : `0 ${n}px`; };
  const reset = () => { cancelAnimationFrame(frame); frame = 0; grab = null; x = v = 0; box.style.transition = box.style.translate = ''; };
  const finish = shut => { if (shut) { close(); requestAnimationFrame(() => requestAnimationFrame(() => { if (box.hidden) reset(); })); } else reset(); };
  function run(to, shut) {
    if (still()) return finish(shut);
    let last = performance.now(); const step = now => { const dt = Math.min(0.032, Math.max(0, (now - last) / 1000)); last = now; const [a, b] = spring(x, v, to, dt); v = b; put(a); if (shut ? x >= size() : Math.abs(x - to) < 0.5 && Math.abs(v) < 20) return finish(shut); frame = requestAnimationFrame(step); }; frame = requestAnimationFrame(step);
  }
  handle.addEventListener('pointerdown', e => {
    if (!on() || box.hidden || grab || e.button || e.target.closest('button')) return;
    cancelAnimationFrame(frame); side = sideways(); const r = box.getBoundingClientRect(), now = side ? r.right - innerWidth : r.bottom - innerHeight; put(now); // from where it is on screen, even halfway through opening
    const p = side ? e.clientX : e.clientY; grab = { id: e.pointerId, from: p - now }; trail = [[e.timeStamp, p]]; handle.setPointerCapture(e.pointerId);
  });
  handle.addEventListener('pointermove', e => { if (grab?.id !== e.pointerId) return; const p = side ? e.clientX : e.clientY; put(soft(p - grab.from, size())); trail.push([e.timeStamp, p]); while (trail.length > 2 && e.timeStamp - trail[0][0] > 80) trail.shift(); });
  const drop = e => {
    if (grab?.id !== e.pointerId) return; grab = null; const [t0, a] = trail[0], [t1, b] = trail.at(-1);
    v = e.type === 'pointercancel' || t1 <= t0 || e.timeStamp - t1 > 80 ? 0 : (b - a) / (t1 - t0) * 1000; const shut = e.type !== 'pointercancel' && shuts(x, v, size()); run(shut ? size() + 60 : 0, shut);
  };
  handle.addEventListener('pointerup', drop); handle.addEventListener('pointercancel', drop); boxes.set(box, reset);
}
globalThis.Pull = { add, reset: box => boxes.get(box)?.(), project, soft, spring, shuts };
}
