// Finds the staves in a picture of printed sheet music and cuts each one out, straightened, for the note reader.
// Pictures are { w, h, d } with d one grey byte per pixel.
{
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// Ink = clearly darker than its surroundings, so shadows and paper colour don't matter.
function ink(img) {
  const { w, h, d } = img, r = Math.max(8, Math.round(w / 50)), sum = new Float64Array((w + 1) * (h + 1)), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += d[y * w + x]; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + s; } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    const mean = (sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
    out[y * w + x] = d[y * w + x] < mean * 0.93 - 3 ? 1 : 0;
  }
  return out;
}
const at = (img, x, y) => { // smooth sample; white outside
  if (x < 0 || y < 0 || x > img.w - 1 || y > img.h - 1) return 255;
  const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(img.w - 1, x0 + 1), y1 = Math.min(img.h - 1, y0 + 1), fx = x - x0, fy = y - y0, { w, d } = img;
  return (d[y0 * w + x0] * (1 - fx) + d[y0 * w + x1] * fx) * (1 - fy) + (d[y1 * w + x0] * (1 - fx) + d[y1 * w + x1] * fx) * fy;
};
// fan: [slope in the middle, how much steeper from top to bottom]. A page photographed from an angle has lines that spread like a fan.
function turn(img, angle, fan = [0, 0]) {
  const { w, h } = img, d = new Uint8Array(w * h), c = Math.cos(angle), s = Math.sin(angle), cx = w / 2, cy = h / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = x - cx, dy = (y + dx * (fan[0] - fan[1] / 2)) / (1 - dx * fan[1] / h) - cy; d[y * w + x] = at(img, cx + dx * c - dy * s, cy + dx * s + dy * c); }
  return { w, h, d };
}
// Project narrow strips at trial slopes. Keep separate scores down the page:
// perspective changes the slope, but it changes it smoothly.
function straighten(img) {
  const { w, h, d } = img, count = Math.min(w, 48), zones = 12;
  const strips = [], step = Math.max(1, Math.round(w / 450));
  for (let i = 0; i < count; i++) {
    const row = new Float32Array(h), a = Math.round(i * w / count), b = Math.round((i + 1) * w / count);
    for (let y = 0; y < h; y++) {
      let sum = 0;
      for (let x = a; x < b; x++) sum += d[y * w + x];
      row[y] = sum / (b - a);
    }
    // Differences suppress shadows and large blocks of text.
    for (let y = 0; y < h - step; y++) row[y] -= row[y + step];
    row.fill(0, h - step);
    strips.push(row);
  }
  const limit = Math.ceil(w * 0.13 / step), scores = [], proj = new Float32Array(h);
  for (let i = -limit; i <= limit; i++) {
    proj.fill(0);
    for (let j = 0; j < count; j++) {
      const shift = Math.round(((j + 0.5) / count - 0.5) * i * step), r = strips[j];
      const end = Math.min(h, h - shift);
      for (let y = Math.max(0, -shift); y < end; y++) proj[y] += r[y + shift];
    }
    const score = new Float64Array(zones);
    for (let y = 0; y < h; y++) score[Math.floor(y * zones / h)] += proj[y] * proj[y];
    scores.push(score);
  }
  let best = 0, tilt = 0, fan = 0;
  for (let q = -limit; q <= limit; q++) for (let a = -limit; a <= limit; a++) {
    let sum = 0;
    for (let j = 0; j < zones; j++) {
      const i = Math.round(a + q * ((j + 0.5) / zones - 0.5));
      if (Math.abs(i) <= limit) sum += scores[i + limit][j];
    }
    if (!a && !q) sum *= 1.05;
    if (sum > best) { best = sum; tilt = a; fan = q; }
  }
  return tilt || Math.abs(fan) > 1 ? turn(img, Math.atan(tilt * step / w), [0, fan * step / w]) : img;
}

// A note or bar darkens only part of a row. Trim the darkest pixels and
// the lightest gaps so that even faint lines spanning a band stand out.
function profile({ w, h, d }, x0, x1, y0 = 0, y1 = h) {
  const r = new Float32Array(y1 - y0), hist = new Uint32Array(256);
  const skip = Math.floor((x1 - x0) * 0.25), need = Math.ceil((x1 - x0) * 0.7);
  for (let y = y0; y < y1; y++) {
    hist.fill(0);
    for (let x = x0; x < x1; x++) hist[d[y * w + x]]++;
    let sum = 0, n = 0;
    for (let value = 255; n < need; value--) {
      const end = n + hist[value];
      if (end > skip) sum += (Math.min(need, end) - Math.max(n, skip)) * (255 - value);
      n = end;
    }
    r[y - y0] = sum / (need - skip);
  }
  return r;
}

function peak(r, i) {
  const l = r[i] - r[i - 1], h = r[i] - r[i + 1];
  return i + (l + h > 0 ? (l - h) / (2 * (l + h)) : 0);
}

// Start at two outer lines, check the intervening peaks and valleys, then
// fit all five centres. This avoids rounding each gap to an integer.
function seeds(r, x, maxU) {
  const peaks = [], hits = [];
  for (let i = 1; i < r.length - 1; i++) {
    if (r[i] < 6 || r[i] <= r[i - 1] || r[i] < r[i + 1]) continue;
    // Ignore tiny fluctuations in paper brightness before pairing peaks.
    let l = i, h = i;
    while (l > 0 && r[l] > r[i] - 5 && r[l] <= r[i]) l--;
    while (h < r.length - 1 && r[h] > r[i] - 5 && r[h] <= r[i]) h++;
    if (r[l] <= r[i] - 5 && r[h] <= r[i] - 5) peaks.push(i);
  }
  // Allow up to two stray peaks per space. Don't enumerate every possible
  // pair in a patch of dense print or grain.
  for (let a = 0; a < peaks.length; a++) for (let b = a + 4; b < peaks.length && b <= a + 12; b++) {
    const first = peaks[a], last = peaks[b], u = (last - first) / 4;
    if (u > maxU) break;
    if (u < 3) continue;
    const lines = [first];
    for (let k = 1; k <= 3; k++) {
      const pos = first + k * u, radius = Math.max(1, u * 0.2);
      let p = Math.round(pos);
      for (let i = Math.ceil(pos - radius); i <= pos + radius; i++) if (r[i] > r[p]) p = i;
      if (r[p] < r[p - 1] || r[p] < r[p + 1]) break;
      lines.push(p);
    }
    if (lines.length < 4) continue;
    lines.push(last);
    let mid = 0, pitch = 0, low = 255, total = 0;
    for (let k = 0; k < 5; k++) {
      const p = lines[k], y = peak(r, p);
      mid += y / 5;
      pitch += (k - 2) * y / 10;
      if (k) {
        const prev = lines[k - 1];
        let gap = 255;
        for (let i = prev + 1; i < p; i++) gap = Math.min(gap, r[i]);
        const v = Math.min(r[prev], r[p]) - gap;
        low = Math.min(low, v);
        total += v;
      }
    }
    if (low < 5 || total < 56) continue;
    // Reject multiples of the real spacing spanning more than one staff.
    let error = 0, extra = 0;
    for (let k = 0; k < 5; k++) {
      error = Math.max(error, Math.abs(peak(r, lines[k]) - mid - (k - 2) * pitch));
      for (let j = Math.ceil(lines[k] + 0.3 * u); j <= lines[k] + 0.7 * u; j++) {
        if (r[j] > r[j - 1] && r[j] >= r[j + 1] && r[j] > total / 8) extra++;
      }
    }
    if (error <= Math.max(0.8, pitch * 0.12) && extra <= 1)
      hits.push({ x, mid, u: pitch, score: low + total / 4 });
  }
  return hits;
}

// Evenly spaced rows of text can look like peaks in a projection. Check
// that several thin lines actually coincide in the same columns.
function supported({ w, d }, { x, mid, u }) {
  const a = Math.max(0, Math.round(x - w / 16)), b = Math.min(w, Math.round(x + w / 16));
  const gap = Math.max(2, Math.round(0.3 * u)), counts = new Uint8Array(b - a);
  let good = 0;
  for (let k = -2; k <= 2; k++) {
    const pos = mid + k * u, row = Math.floor(pos), frac = pos - row;
    const value = i => d[i] * (1 - frac) + d[i + w] * frac;
    for (let i = a; i < b; i++) {
      const p = row * w + i;
      if (value(p) + 5 < Math.min(value(p - gap * w), value(p + gap * w)) && ++counts[i - a] === 3) good++;
    }
  }
  return good >= (b - a) / 2;
}

function find(img) {
  img = straighten(img);
  const { w, h } = img, b = ink(img), staves = [], hits = [], maxU = Math.min(60, w / 12);
  // Overlapping bands also cover indented and short final systems.
  for (let i = 0; i <= 14; i++) {
    const x0 = Math.round(w * i / 16), x1 = Math.round(w * (i + 2) / 16);
    for (const hit of seeds(profile(img, x0, x1), (x0 + x1) / 2, maxU))
      if (supported(img, hit)) hits.push(hit);
  }
  if (!hits.length) return { img, staves, b };
  // Vote within 10% of the measured pitch, in quarter-pixel bins.
  const votes = new Float64Array(Math.ceil(4 * (maxU + 1)));
  for (const { u, score } of hits) {
    const centre = 4 * u, radius = centre * 0.1;
    for (let j = Math.ceil(centre - radius); j <= centre + radius && j < votes.length; j++)
      votes[j] += score * (1 - Math.abs(j - centre) / radius);
  }
  const unit = votes.indexOf(Math.max(...votes)) / 4;
  // A ledger line can mimic an outer staff line in one band. Prefer the
  // alignment that agrees across several bands.
  const candidates = hits.filter(s => Math.abs(s.u - unit) < unit * 0.25);
  for (const hit of candidates) {
    hit.weight = hit.score;
    for (const s of candidates) if (Math.abs(hit.mid - s.mid) < hit.u * 0.45) hit.weight += s.score;
  }
  for (const hit of candidates.sort((a, b) => b.weight - a.weight)) {
    if (staves.some(s => Math.abs(s.y(hit.x) - hit.mid) < 5.5 * s.u)) continue;
    const s = trace(img, hit);
    if (s && s.x1 - s.x0 > 12 * s.u) staves.push(s);
  }
  if (staves.length) {
    const u = median(staves.map(s => s.u));
    // Pixel rounding is most visible at small sizes. Pool nearby estimates
    // without forcing a different print size to match the rest of the page.
    for (const s of staves) {
      if (Math.abs(s.u - u) < Math.min(0.5, u * 0.1)) s.u = (s.u + u) / 2;
      if (s.x1 - s.x0 < 32 * s.u) s.u = localSpacing(img, s);
    }
    recover(img, b, staves, u);
    staves.sort((a, b) => a.y(w / 2) - b.y(w / 2));
  }
  return { img, staves, b };
}

// A short system can have just a few unobstructed windows. Measure the
// repeating pattern directly in its columns, including partly visible lines.
// Subtract each column's mean so the vertical bars don't dominate the fit.
function localSpacing({ w, h, d }, { x0, x1, y, u }) {
  const lag = Math.round(u), corr = new Float64Array(5);
  for (let x = x0; x <= x1; x++) {
    const mid = y(x), a = Math.round(mid - 2.25 * u), b = Math.round(mid + 2.25 * u);
    if (a < 0 || b >= h) continue;
    let mean = 0;
    for (let j = a; j <= b; j++) mean += d[j * w + x];
    mean /= b - a + 1;
    for (let k = -2; k <= 2; k++) {
      const offset = lag + k;
      for (let j = a; j <= b - offset; j++)
        corr[k + 2] += (d[j * w + x] - mean) * (d[(j + offset) * w + x] - mean);
    }
  }
  const i = corr.indexOf(Math.max(...corr));
  if (!i || i === 4 || corr[i] <= 0) return u;
  const estimate = lag + peak(corr, i) - 2;
  // Keep the outer lines within a tenth of a space of the traced peaks.
  return clamp(estimate, 0.95 * u, 1.05 * u);
}

// Downsampling can erase entire horizontal lines. Look for repeated vertical
// bars with matching ends, then verify surviving rulings across their span.
function recover(img, b, staves, u) {
  const { w, h } = img, groups = [], near = new Map(), cell = top => Math.floor(2 * top / u);
  for (let x = 0; x < w; x++) {
    let start = 0;
    for (let y = 0; y <= h; y++) {
      if (y < h && b[y * w + x]) continue;
      const length = (y - start) / u;
      if (length > 10 && length < 30) {
        const c = cell(start), match = [c - 1, c, c + 1].flatMap(k => near.get(k) || []).find(g => Math.abs(g.top - start) < u / 2 && Math.abs(g.bottom - y + 1) < u / 2);
        if (match) match.x1 = x;
        else { const g = { top: start, bottom: y - 1, x0: x, x1: x }; groups.push(g); if (!near.has(c)) near.set(c, []); near.get(c).push(g); }
      }
      start = y + 1;
    }
  }
  const end = median(staves.map(s => s.x1));
  for (const { top, bottom, x0, x1 } of groups) {
    if (x1 - x0 < 12 * u) continue;
    for (const mid of [top + 2 * u, bottom - 2 * u]) {
      const staff = staves.find(s => Math.abs(s.y(x0) - mid) < 5.5 * u);
      if (staff) {
        // A bar reaching the outer rule is also evidence for a hidden end.
        if (Math.abs(staff.y(x0) - mid) < u && x0 < staff.x1 && x1 > staff.x0) {
          staff.x0 = Math.min(x0, staff.x0);
          staff.x1 = Math.max(x1, staff.x1);
        }
        continue;
      }
      const y0 = Math.floor(mid - 2.6 * u), y1 = Math.ceil(mid + 2.6 * u);
      if (y0 < 0 || y1 > h) continue;
      const r = profile(img, x0, x1, y0, y1);
      let lines = 0;
      for (let k = -2; k <= 2; k++) {
        const p = Math.round(mid - y0 + k * u), gap = Math.round(u / 2);
        if (Math.max(r[p - 1], r[p], r[p + 1]) - Math.max(r[p - gap], r[p + gap]) > 8) lines++;
      }
      if (lines >= 2) staves.push({ u, y: () => mid, x0, x1: end > x1 && end - x1 < 4 * u ? end : x1 });
    }
  }
}

// Follow the peaks in short overlapping windows. A window hidden by notes
// doesn't end the staff, and doesn't get a vote on its spacing.
function trace(img, seed) {
  const { w, h } = img, { u } = seed, step = clamp(Math.round(u * 1.5), 4, 12);
  const start = Math.floor(seed.x / step), count = Math.ceil(w / step);
  const curve = new Float64Array(count), pitches = [], strengths = [];
  let left = count, right = -1;
  for (const dir of [-1, 1]) {
    let mid = seed.mid;
    for (let j = dir < 0 ? start - 1 : start; j >= 0 && j < count; j += dir) {
      const x = Math.round((j + 0.5) * step);
      const y0 = Math.max(0, Math.floor(mid - 3 * u)), y1 = Math.min(h, Math.ceil(mid + 3 * u));
      const r = profile(img, Math.max(0, x - step), Math.min(w, x + step), y0, y1);
      let sum = 0, pitch = 0, n = 0, strength = 0;
      for (let k = -2; k <= 2; k++) {
        const target = mid - y0 + k * u;
        let p = Math.round(target);
        for (let i = Math.ceil(target - 0.38 * u); i <= target + 0.38 * u; i++) if (r[i] > r[p]) p = i;
        const gap = Math.round(u / 2), v = r[p] - (r[p - gap] + r[p + gap]) / 2;
        if (v >= 6 && r[p] >= r[p - 1] && r[p] >= r[p + 1]) {
          const off = peak(r, p) - target;
          sum += off;
          pitch += k * off;
          strength += v;
          n++;
        }
      }
      if (n >= 4 && strength > 60) {
        mid += sum / n;
        if (n === 5) pitches.push(u + pitch / 10);
        strengths.push(strength / n);
        left = Math.min(left, j);
        right = Math.max(right, j);
      }
      curve[j] = mid;
    }
  }
  if (strengths.length < 5 || strengths.length < (right - left) * 0.45) return null;
  const y = x => {
    const f = clamp(x / step - 0.5, left, right), i = Math.floor(f);
    return curve[i] + ((curve[i + 1] ?? curve[i]) - curve[i]) * (f - i);
  };
  const space = pitches.length ? median(pitches) : u;
  const threshold = median(strengths) * 0.25;
  function lined(x) {
    let n = 0;
    for (let k = -2; k <= 2; k++) {
      const p = Math.round(y(x) + k * space) * w + x, g = Math.round(space / 2) * w;
      if ((img.d[p - g] + img.d[p + g]) / 2 - Math.min(img.d[p], img.d[p - w], img.d[p + w]) > threshold) n++;
    }
    return n >= 3;
  }
  let x0 = Math.max(0, (left - 1) * step), x1 = Math.min(w - 1, (right + 2) * step);
  while (x0 < x1 && !lined(x0)) x0++;
  while (x1 > x0 && !lined(x1)) x1--;
  return { u: space, y, x0, x1 };
}

function median(values) {
  values.sort((a, b) => a - b);
  return values[values.length >> 1];
}
// How many bar lines run on from one staff into the next. Piano hands share them all; a singer shares only the first.
function shared(b, w, s, t) {
  let n = 0, last = -99; const from = Math.max(s.x0, t.x0) - Math.round(s.u), to = Math.min(s.x1, t.x1) + Math.round(s.u);
  for (let x = Math.max(1, from); x < Math.min(w - 1, to); x++) {
    const y0 = Math.round(s.y(x) + s.u * 2.4), y1 = Math.round(t.y(x) - t.u * 2.4); let hit = 0, c = x; if (!b[y0 * w + x]) continue;
    for (let y = y0; y < y1; y++) { const o = y * w + c; if (b[o]) hit++; else if (b[o - 1]) { c--; hit++; } else if (b[o + 1]) { c++; hit++; } } // follow the line down, even if it leans
    if (y1 > y0 && hit >= (y1 - y0) * 0.96) { if (x - last > s.u) n++; last = x; }
  }
  return n;
}
// Lines of music, top to bottom: [{ right: staff, left: staff or null, extra: staves not used }]
function systems({ staves, b, img }) {
  const links = staves.slice(1).map((t, i) => t.y(t.x0) - staves[i].y(staves[i].x0) < t.u * 28 ? shared(b, img.w, staves[i], t) : 0), out = [];
  // Usually every line of music has the same number of staves; trust that over a smudge or a broken bar line.
  let size = 0, top = 0.55; for (let n = 1; n <= 5; n++) if (staves.length % n === 0) {
    let join = 0, cut = 0, j = 0, c = 0; links.forEach((l, i) => { if ((i + 1) % n) { j++; join += l > 0; } else { c++; cut += l > 0; } });
    const v = (j ? join / j : 0.75) - (c ? cut / c : 0) * 0.6; if (v > top + 1e-6) { top = v; size = n; }
  }
  for (let i = 0; i < staves.length;) {
    let e = i; if (size) e = i + size - 1; else while (links[e] > 0) e++;
    if (e === i) out.push({ right: staves[i], left: null, extra: 0 });
    else { let k = e - 1; for (let j = i; j < e; j++) if (links[j] > links[k]) k = j; out.push({ right: staves[k], left: staves[k + 1], extra: e - i - 1 }); }
    i = e + 1;
  }
  return out;
}
// One staff, straightened, on the 1280 by 256 canvas the note reader expects.
function cut(img, staves, s, spare = 0) {
  const i = staves.indexOf(s), up = staves[i - 1], down = staves[i + 1], x = (s.x0 + s.x1) / 2, W = 1280, H = 256, out = new Float32Array(W * H).fill(255);
  const top = Math.min(6, up ? (s.y(x) - up.y(x) - 2 * up.u) / s.u : 6), low = Math.min(6, down ? (down.y(x) - s.y(x) - 2 * down.u) / s.u : 6), left = s.x0 - 2 * s.u, wide = Math.max(spare, s.x1 - s.x0 + 4 * s.u), tall = (top + low) * s.u;
  const k = Math.min(W / wide, H / tall), w = Math.floor(wide * k), h = Math.floor(tall * k), oy = (H - h) >> 1, n = Math.max(1, Math.ceil(1 / k));
  for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
    let v = 0; for (let a = 0; a < n; a++) for (let c = 0; c < n; c++) { const sx = left + (xx + (c + 0.5) / n) / k - 0.5, sy = s.y(sx) - top * s.u + (yy + (a + 0.5) / n) / k - 0.5; v += sx < s.x0 - s.u * 0.6 || sx > s.x1 + s.u * 0.8 ? 255 : at(img, sx, sy); }
    out[(yy + oy) * W + xx] = v / (n * n);
  }
  return { data: out, w: W, h: H, place: { left, top: top * s.u, k, oy }, toPage: (px, py) => { const sx = left + px / k; return [sx, s.y(sx) - top * s.u + (py - oy) / k]; } };
}
// The part of the page around one staff as plain numbers, so the note reader's worker can look at the ink itself (js/heads.js). unpack() makes it usable again.
function strip(img, s, { place }, tall = 12) {
  const n = Math.ceil(s.x1) + 40, ys = Float32Array.from({ length: n + 1 }, (_, x) => s.y(x)); let a = Infinity, b = -Infinity; for (let x = Math.max(0, Math.floor(s.x0)); x <= n; x++) { if (ys[x] < a) a = ys[x]; if (ys[x] > b) b = ys[x]; }
  const from = Math.max(0, Math.floor(a - tall * s.u)), to = Math.min(img.h, Math.ceil(b + tall * s.u)); for (let i = 0; i <= n; i++) ys[i] -= from;
  return { w: img.w, h: to - from, d: img.d.slice(from * img.w, to * img.w), from, u: s.u, x0: s.x0, x1: s.x1, ys, place };
}
function unpack({ w, h, d, from, u, x0, x1, ys, place: { left, top, k, oy } }) {
  const y = x => { const v = Math.max(0, Math.min(ys.length - 1.001, x)), i = Math.floor(v); return ys[i] + (ys[i + 1] - ys[i]) * (v - i); };
  return { img: { w, h, d }, staff: { u, x0, x1, y }, from, toPage: (px, py) => { const sx = left + px / k; return [sx, y(sx) - top + (py - oy) / k]; } };
}
// Grey picture with dark ink on a light page, from RGBA pixels.
function grey(rgba, w, h) {
  const d = new Uint8Array(w * h); let sum = 0; for (let i = 0; i < d.length; i++) { const a = rgba[i * 4 + 3] / 255, v = (0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]) * a + 255 * (1 - a); d[i] = v; sum += v; }
  if (sum / d.length < 105) for (let i = 0; i < d.length; i++) d[i] = 255 - d[i]; // white on black
  return { w, h, d };
}
globalThis.Staves = { find, systems, cut, strip, unpack, grey, turn };
}
