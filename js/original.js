(() => {
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  const zoomLevel = n => clamp(n, 1, 4);

  function create(box) {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const events = new AbortController();
    const pointers = new Map();
    const ring = document.createElement('span');
    ring.className = 'original-ring';
    ring.hidden = true;
    const saved = ['role', 'tabindex', 'aria-label'].map(key => [key, box.getAttribute(key)]);
    box.classList.add('original-view');
    box.setAttribute('role', 'region');
    box.tabIndex = 0;
    box.setAttribute('aria-label', 'Your original sheet');
    box.replaceChildren(ring);

    let images = [], image, region, width = 0, height = 0;
    let fit = 1, k = 1, view, glide, frame = 0, moved = false, zoomed = false;
    let gesture, tap, lastTap, origin, vx, vy, dragged;
    const api = { pages, focus, zoom, clear, destroy, get scale() { return k; } };

    // The camera centre is in page pixels. Only the projection uses screen pixels.
    function paint() {
      const { x, y, s } = view;
      const tx = width / 2 - x * s, ty = height / 2 - y * s;
      image.style.transform = `translate3d(${tx}px,${ty}px,0) scale(${s})`;
      const m = region.mark;
      if (m) ring.style.transform = `translate3d(${tx + m.x * s}px,${ty + m.y * s}px,0) translate(-50%,-50%)`;
    }

    // Leave at most 7.5% on either axis, even when pulling past a corner.
    function edge(pos, size, span, soft) {
      const lo = Math.min(span / 2, size / 2), hi = size - lo;
      const end = clamp(pos, lo, hi);
      const give = Math.max(0, lo - span * .425);
      return soft && give ? end + give * Math.tanh((pos - end) / give) : end;
    }

    function bounded(x, y, s, soft = false) {
      return { x: edge(x, image.naturalWidth, width / s, soft),
               y: edge(y, image.naturalHeight, height / s, soft), s };
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(tick);
    }

    function tick(now) {
      frame = 0;
      // A pinch can arrive as two pointer moves in the same frame. Only
      // compare their combined midpoint before announcing a pan.
      if (gesture?.panned) dragged = moved = true;
      if (glide) {
        const { from, to, start, duration, report } = glide;
        const t = reduced.matches ? 1 : clamp((now - start) / duration, 0, 1);
        const f = 1 - (1 - t) ** 3;
        // Interpolate the on-screen translation, including during a change of scale.
        const s = from.s + (to.s - from.s) * f;
        const mix = key => from[key] + (to[key] - from[key]) * f * to.s / s;
        view = t === 1 ? to : { x: mix('x'), y: mix('y'), s };
        if (report) moved = true;
        if (t === 1) glide = null;
        else schedule();
      }
      if (view) paint();
      if (zoomed) {
        zoomed = false;
        api.onzoom?.(k);
      }
      if (moved && view) {
        moved = false;
        api.onmove?.({ page: region.page, x: view.x, y: view.y });
      }
    }

    function travel(to, instant, report = false, duration = 260) {
      glide = null;
      if (!view || instant || reduced.matches) {
        view = to;
        paint();
        if (report) moved = true;
      } else {
        glide = { from: view, to, start: performance.now(), duration, report };
      }
      if (glide || moved || zoomed) schedule();
    }

    function interrupt() {
      glide = null;
      moved = zoomed = false;
      clearTimeout(lastTap?.timer);
      lastTap = tap = gesture = null;
      for (const id of pointers.keys()) {
        if (box.hasPointerCapture(id)) box.releasePointerCapture(id);
      }
      pointers.clear();
    }

    function refit(instant = true) {
      if (!width || !height || !image?.naturalWidth) return;
      const { x0, x1, y0, y1, mark } = region;
      // A very wide or tall viewport can otherwise expose mostly empty space.
      fit = Math.max(.925 * width / image.naturalWidth, .925 * height / image.naturalHeight,
                     Math.min(width / (x1 - x0), height / (y1 - y0)));
      const s = fit * k;
      const follow = mark && (x1 - x0) * s > width + .001;
      const x = follow ? mark.x : (x0 + x1) / 2;
      const y = follow ? mark.y : (y0 + y1) / 2;
      image.hidden = false;
      ring.hidden = !mark;
      if (mark) ring.dataset.hand = mark.hand;
      travel(bounded(x, y, s), instant);
    }

    const resize = new ResizeObserver(([entry]) => {
      const rect = entry.contentRect;
      if (width === rect.width && height === rect.height) return;
      width = rect.width;
      height = rect.height;
      interrupt();
      refit();
    });
    resize.observe(box);

    function focus(next, { instant = false } = {}) {
      interrupt();
      if (image !== images[next.page]) {
        if (image) image.hidden = true;
        ring.hidden = true;
        view = null;
        image = images[next.page];
      }
      region = next;
      refit(instant);
    }

    function zoom(value, { instant = false } = {}) {
      interrupt();
      k = zoomLevel(value);
      if (view) travel(bounded(view.x, view.y, fit * k), instant);
    }

    function clear() {
      interrupt();
      cancelAnimationFrame(frame);
      frame = 0;
      image = region = view = null;
      k = 1;
      ring.hidden = true;
      // Input URLs belong to the caller and may also be used by the editor.
      for (const img of images) {
        img.onload = null;
        img.removeAttribute('src');
        img.remove();
      }
      images = [];
    }

    function pages(urls, alt) {
      clear();
      images = urls.map((url, i) => {
        const img = new Image();
        img.hidden = true;
        img.draggable = false;
        img.alt = alt(i);
        img.onload = () => { if (image === img && !view) refit(); };
        img.src = url;
        box.insertBefore(img, ring);
        return img;
      });
    }

    function destroy() {
      clear();
      events.abort();
      resize.disconnect();
      ring.remove();
      box.classList.remove('original-view');
      for (const [key, value] of saved) {
        if (value == null) box.removeAttribute(key);
        else box.setAttribute(key, value);
      }
    }

    function point(e) {
      return { x: e.clientX - origin.x, y: e.clientY - origin.y };
    }

    function fingers() {
      const [a, b] = pointers.values();
      return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.max(1, distance(a, b)) }
               : { ...a, gap: 0 };
    }

    function begin(e) {
      const start = fingers();
      gesture = { start, prev: start, time: e.timeStamp, base: view };
      vx = vy = 0;
    }

    function down(e) {
      if (!view || e.button !== 0 || pointers.size >= 2) return;
      if (!pointers.size) {
        const rect = box.getBoundingClientRect();
        origin = { x: rect.left + box.clientLeft + width / 2, y: rect.top + box.clientTop + height / 2 };
        glide = null;
        k = zoomLevel(view.s / fit);
        dragged = false;
        tap = point(e);
      } else {
        tap = null;
        clearTimeout(lastTap?.timer);
        lastTap = null;
      }
      box.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, point(e));
      begin(e);
    }

    // Keep the page point under the initial midpoint under the current midpoint.
    function anchored(base, start, end, s, soft) {
      return bounded(base.x + start.x / base.s - end.x / s,
                     base.y + start.y / base.s - end.y / s, s, soft);
    }

    function move(e) {
      if (!pointers.has(e.pointerId)) return;
      const p = point(e);
      if (tap && distance(tap, p) < 4) return;
      tap = null;
      pointers.set(e.pointerId, p);
      const { start, prev, time, base } = gesture;
      const end = fingers();
      if (start.gap) {
        k = zoomLevel(base.s / fit * end.gap / start.gap);
        zoomed = true;
      }
      gesture.panned = distance(start, end) >= 1;
      const dt = Math.max(8, e.timeStamp - time);
      vx = .35 * vx + .65 * (end.x - prev.x) / dt;
      vy = .35 * vy + .65 * (end.y - prev.y) / dt;
      gesture.time = e.timeStamp;
      gesture.prev = end;
      view = anchored(base, start, end, start.gap ? fit * k : base.s, true);
      moved = dragged;
      schedule();
    }

    function userZoom(value, anchor = { x: 0, y: 0 }, instant = false) {
      glide = null;
      k = zoomLevel(value);
      zoomed = true;
      travel(anchored(view, anchor, anchor, fit * k), instant);
    }

    function tapped(p) {
      if (lastTap && distance(lastTap, p) < 32) {
        clearTimeout(lastTap.timer);
        lastTap = null;
        userZoom(k > 1 ? 1 : 2, p);
      } else {
        if (lastTap) {
          clearTimeout(lastTap.timer);
          api.onopen?.();
        }
        lastTap = { ...p, timer: setTimeout(() => {
          lastTap = null;
          api.onopen?.();
        }, 300) };
      }
    }

    function up(e) {
      if (!pointers.delete(e.pointerId)) return;
      const cancelled = e.type !== 'pointerup';
      if (cancelled) tap = null;
      if (gesture.panned) dragged = moved = true;
      if (pointers.size) return begin(e);
      const elapsed = e.timeStamp - gesture.time;
      gesture = null;
      if (tap) return tapped(tap);
      const { x, y, s } = view;
      const coast = !cancelled && !reduced.matches && elapsed < 90;
      const dx = coast ? clamp(vx * 140, -width, width) : 0;
      const dy = coast ? clamp(vy * 140, -height, height) : 0;
      const to = bounded(x - dx / s, y - dy / s, s);
      const pixels = distance(view, to) * s;
      travel(to, pixels < .5, dragged, clamp(pixels * 2, 180, 420));
    }

    function wheel(e) {
      if (!view || !e.ctrlKey || pointers.size) return;
      e.preventDefault();
      const anchor = { x: e.offsetX - width / 2, y: e.offsetY - height / 2 };
      userZoom(k * Math.exp(-e.deltaY * (e.deltaMode ? .1 : .005)), anchor, true);
    }

    function key(e) {
      if (!view || pointers.size || e.ctrlKey || e.altKey || e.metaKey) return;
      const arrows = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
      if (Object.hasOwn(arrows, e.key)) {
        const [dx, dy] = arrows[e.key];
        const { x, y, s } = view;
        travel(bounded(x + dx * 48 / s, y + dy * 48 / s, s), true, true);
      } else if (['+', '=', '-'].includes(e.key)) userZoom(k + (e.key === '-' ? -.25 : .25));
      else if (e.key === 'Enter' || e.key === ' ') api.onopen?.();
      else return;
      e.preventDefault();
    }

    const handlers = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up,
                       lostpointercapture: up, wheel, keydown: key };
    for (const [type, handler] of Object.entries(handlers)) {
      box.addEventListener(type, handler, { signal: events.signal, passive: false });
    }
    return api;
  }
  globalThis.Original = { create };
})();
