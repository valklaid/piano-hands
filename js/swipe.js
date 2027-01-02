// Dragging the sheet music sideways. The paper stays under the finger, the song goes to the note that reaches the yellow marker, and on release it stops on a note.
// Swipe.add(box, { view(), still(), start(), move(k), end(k), cancel(), edge(side, far), turn(side) }) gives { on, reset() }.
// After start() comes exactly one of end, turn or cancel. cancel: something else took over in the middle, such as Play or a new size.
// While it moves, the paper is shifted, never scrolled: an iPhone does not show a new scrollLeft while a finger is down (WebKit bug 310358). It is scrolled there once, at rest. The box must have nothing the browser can scroll (app.css).
// rest(): the paper has come to rest on its note.
// view(): null, or { root, xs: where each note is on the paper, k: the note on now }. edge: pulled past the first (-1) or last (1) note; it answers whether there is a part there. turn: let go far past it.
{
const { project, spring, soft } = Pull, SLOP = 8, FAR = 64;
const nearest = (xs, x) => { let l = 0, r = xs.length - 1; while (l < r) { const m = (l + r) >> 1; if (xs[m] < x) l = m + 1; else r = m; } return l && x - xs[l - 1] <= xs[l] - x ? l - 1 : l; };
// A flick goes as far as it would have rolled, but a push that was meant for the next note never stays on this one.
const land = (xs, x, v) => nearest(xs, x + project(v) * 0.7);
// Past the first or last note the paper gives less and less.
const held = (x, lo, hi, size) => x < lo ? lo + soft(x - lo, size) : x > hi ? hi - soft(hi - x, size) : x;

function add(box, go) {
  let press = null, run = null, frame = 0, idle = 0, dragged = false; const api = { on: false, reset };
  // run: one swipe. hold: where the marker is in the box. x: the place on the paper under the marker. raw: the same without the give at the ends.
  const room = () => Math.max(0, box.scrollWidth - box.clientWidth);
  const put = x => { run.x = x; pull(run.root, run.left - (x - run.hold)); };
  const pull = (root, px) => { root.classList.toggle('pulled', !!px); root.style.setProperty('--pull', `${px}px`); }; // the parts of the page move, not the page, or the room to scroll would shrink
  function reset() { cancelAnimationFrame(frame); clearTimeout(idle); frame = idle = 0; const was = run, id = press?.live && press.id; if (press?.live) dragged = true; run = press = null; api.on = false; box.classList.remove('dragging'); if (was) { box.scrollLeft = was.open ? Math.max(0, Math.min(was.room, was.x - was.hold)) : rest(was); pull(was.root, 0); go.edge(0); } if (id !== undefined && id !== false && box.hasPointerCapture(id)) box.releasePointerCapture(id); if (was?.open) go.cancel(); }
  const rest = r => Math.max(0, Math.min(r.room, r.xs[r.k] - r.hold)); // where the paper stops for the note it goes to
  function begin() {
    if (frame) { cancelAnimationFrame(frame); frame = 0; run.raw = run.x; return again(); } // caught while it was still moving
    else { const v = go.view(); if (!v?.xs.length) return false; const w = box.clientWidth, at = v.xs[v.k] - box.scrollLeft, hold = at > 0 && at < w ? at : w / 4; box.scrollTo({ left: box.scrollLeft, behavior: 'instant' }); const left = box.scrollLeft; run = { ...v, hold, left, room: room(), x: left + hold, raw: left + hold, k: v.k }; }
    api.on = run.open = true; go.start(); return !!run;
  }
  const again = () => { if (!run.open) { run.open = true; go.start(); } return !!run; };
  function drag(raw) {
    const { xs } = run, lo = xs[0], hi = xs.at(-1); run.raw = raw; put(held(raw, lo, hi, box.clientWidth));
    const k = nearest(xs, run.x); if (k !== run.k) { run.k = k; go.move(k); if (!run) return; }
    const over = raw < lo ? raw - lo : raw > hi ? raw - hi : 0; run.turn = go.edge(Math.sign(over), Math.abs(over) >= FAR) && Math.abs(over) >= FAR ? Math.sign(over) : 0;
  }
  function release(v) {
    const { xs, turn } = run; run.open = false; if (turn) { reset(); return go.turn(turn); }
    go.edge(0); const k = land(xs, run.x, v); run.k = k; go.end(k); if (run) settle(v);
  }
  // Rolls on at the finger's speed until the note is at the marker, and the paper is back where it can rest.
  function settle(v) {
    const to = rest(run) + run.hold, stop = () => { put(to); reset(); go.rest?.(); }; if (go.still()) return stop();
    let last = performance.now(); const step = now => { const dt = Math.min(0.032, Math.max(0, (now - last) / 1000)), [x, s] = spring(run.x, v, to, dt, 0.4); last = now; v = s; put(x); if (Math.abs(x - to) < 0.5 && Math.abs(v) < 20) return stop(); frame = requestAnimationFrame(step); }; frame = requestAnimationFrame(step);
  }
  box.addEventListener('pointerdown', e => {
    if (press && e.pointerId !== press.id && e.pointerType === 'touch') return up({ pointerId: press.id, type: 'pointercancel' }); // a second finger: this is a pinch, not a swipe
    if (press || e.button || !e.isPrimary) return; dragged = false; if (!go.view()) return; clearTimeout(idle); idle = 0;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, live: false, trail: [] }; if (frame) { cancelAnimationFrame(frame); frame = 0; run.raw = run.x; }
  });
  box.addEventListener('pointermove', e => {
    if (press?.id !== e.pointerId) return; const dx = e.clientX - press.x, dy = e.clientY - press.y;
    if (!press.live) {
      if (press.top !== undefined) { const to = press.top - dy; box.scrollTop = to; if (Math.abs(box.scrollTop - to) > 1) press.top = box.scrollTop + dy; return; } // at the top or bottom it turns back at once
      const far = Math.hypot(dx, dy); if (far < SLOP) return;
      if (Math.abs(dx) <= Math.abs(dy)) { // up and down: only where the music is taller than its place. A crooked start can still become a swipe, so the newest direction counts
        if (box.scrollHeight - box.clientHeight > 1) { press.top = box.scrollTop; dragged = true; box.scrollTop -= dy; } else if (far > 3 * SLOP) { press.x = e.clientX; press.y = e.clientY; } return;
      }
      if (Math.abs(dx) < SLOP) return;
      if (run ? !again() : !begin()) { press = null; return; }
      press.live = dragged = true; press.from = e.clientX + run.raw; try { box.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ } box.classList.add('dragging');
    }
    press.trail.push([e.timeStamp, e.clientX]); while (press.trail.length > 2 && e.timeStamp - press.trail[0][0] > 80) press.trail.shift(); drag(press.from - e.clientX);
  });
  function up(e) {
    if (press?.id !== e.pointerId) return; const p = press; press = null; box.classList.remove('dragging'); if (!p.live) { if (run) run.open ? release(0) : settle(0); return; } if (e.type === 'pointercancel') run.turn = 0;
    if (!p.trail.length) return release(0); const [t0, a] = p.trail[0], [t1, b] = p.trail.at(-1); release(e.type === 'pointercancel' || t1 <= t0 || e.timeStamp - t1 > 80 ? 0 : -(b - a) / (t1 - t0) * 1000);
  }
  box.addEventListener('touchmove', e => { if (press?.live && e.cancelable && e.touches.length === 1) e.preventDefault(); }, { passive: false }); // the browser keeps its own gestures out of it
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, up, true); // a mouse may let go outside the sheet
  addEventListener('blur', () => { if (press) up({ pointerId: press.id, type: 'pointercancel' }); });
  box.addEventListener('click', e => { if (dragged) { dragged = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true); // the end of a drag is not a tap on a note
  box.addEventListener('wheel', e => { // a trackpad, or a mouse wheel with Shift
    const d = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX; if (e.ctrlKey || press || !run && !go.view()) return;
    if (!e.shiftKey && Math.abs(d) <= Math.abs(e.deltaY)) { const was = box.scrollTop; box.scrollTop += e.deltaY * (e.deltaMode === 1 ? 16 : 1); if (box.scrollTop !== was) e.preventDefault(); return; } if (!d) return; e.preventDefault(); if ((!run || frame) && !begin()) return;
    drag(Math.max(run.xs[0], Math.min(run.xs.at(-1), run.raw + d * (e.deltaMode === 1 ? 16 : 1)))); clearTimeout(idle); idle = setTimeout(() => { idle = 0; if (run) release(0); }, 140);
  }, { passive: false });
  return api;
}
globalThis.Swipe = { add, nearest, land, held };
}
