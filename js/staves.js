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
// The tilt at which rows of ink line up best: staff lines are the longest straight things on the page.
function tilt(b, w, h) {
  const pts = []; const step = Math.max(1, Math.round(w * h / 1.5e6)); for (let i = 0, n = 0; i < b.length; i++) if (b[i] && n++ % step === 0) pts.push(i);
  const score = a => { const t = Math.tan(a), row = new Float64Array(h * 2); for (const i of pts) row[Math.round((i / w | 0) - (i % w - w / 2) * t + h / 2)]++; let s = 0; for (const v of row) s += v * v; return s; };
  let best = 0, top = score(0) * 1.01;
  for (const [range, unit] of [[0.12, 0.006], [0.006, 0.001], [0.001, 0.0003]]) { const mid = best; for (let a = mid - range; a <= mid + range; a += unit) { const s = score(a); if (s > top) { top = s; best = a; } } }
  return best;
}
// How the tilt changes from the top of the page to the bottom, after it was turned straight.
function spread(b, w, h) {
  const pts = []; let all = 0; for (let i = 0; i < b.length; i++) all += b[i]; const step = Math.max(1, Math.round(all / 1.5e5)); for (let i = 0, n = 0; i < b.length; i++) if (b[i] && n++ % step === 0) pts.push(i % w - w / 2, i / w | 0);
  const score = (a, q) => { const row = new Float64Array(h * 2); for (let i = 0; i < pts.length; i += 2) row[Math.round(pts[i + 1] - pts[i] * (a + q * (pts[i + 1] / h - 0.5)) + h / 2)]++; let s = 0; for (let y = 1; y < row.length; y++) s += (row[y] + row[y - 1]) ** 2; return s; };
  let best = [0, 0], top = score(0, 0) * 1.05; for (const [ra, rq, ua, uq] of [[0.024, 0.09, 0.004, 0.01], [0.004, 0.01, 0.001, 0.0025], [0.001, 0.0025, 0.0005, 0.0008]]) { const [ma, mq] = best; for (let a = ma - ra; a <= ma + ra + 1e-9; a += ua) for (let q = mq - rq; q <= mq + rq + 1e-9; q += uq) { const s = score(a, q); if (s > top) { top = s; best = [a, q]; } } }
  return best;
}
// Rows in columns x0 to x1 that hold a long horizontal line.
function rows(b, w, h, x0, x1) {
  const out = new Float64Array(h), need = Math.max(12, (x1 - x0) * 0.12);
  for (let y = 0; y < h; y++) { let run = 0, gap = 0; for (let x = x0; x <= x1; x++) { if (x < x1 && b[y * w + x]) { run += gap + 1; gap = 0; } else if (x < x1 && gap < 2 && run) gap++; else { if (run >= need) out[y] += run; run = gap = 0; } } }
  return out;
}
function find(img) {
  let b = ink(img); const a = tilt(b, img.w, img.h); const flat = img; if (Math.abs(a) > 0.0008) { img = turn(img, a); b = ink(img); }
  const fan = spread(b, img.w, img.h); if (Math.abs(fan[1]) > 0.004) { img = turn(flat, a, fan); b = ink(img); }
  const { w, h } = img, seen = [];
  // Look for five evenly spaced lines in several upright bands, because pages curve and last lines can be short.
  const bands = Array.from({ length: 7 }, (_, k) => { const x0 = Math.round(w * (0.05 + k * 0.11)), x1 = Math.round(x0 + w * 0.2), r = rows(b, w, h, x0, x1).map(v => v / (x1 - x0)); return { x: (x0 + x1) / 2, r, near: r.map((v, y) => Math.max(v, r[y - 1] || 0, r[y + 1] || 0)) }; });
  const comb = ({ r, near }, mid, u) => { // five lines there, clear gaps between them, and no sixth line
    let on = 0, low = 1, gap = 0; for (let l = -2; l <= 2; l++) { const v = near[Math.round(mid + l * u)] || 0; on += v; low = Math.min(low, v); if (l < 2) gap += r[Math.round(mid + (l + 0.5) * u)] || 0; }
    return low < 0.4 ? 0 : on / 5 - gap / 4 - 0.25 * Math.max(near[Math.round(mid - 3 * u)] || 0, near[Math.round(mid + 3 * u)] || 0);
  };
  let unit = 0, top = 0; // the line spacing that explains the page best
  for (let u = 4; u < Math.min(60, h / 6); u += u < 12 ? 0.2 : 0.4) { let sum = 0; for (const bd of bands) for (let y = Math.ceil(u * 2); y < h - u * 2; y++) if (bd.near[y] > 0.4) { const v = comb(bd, y, u); if (v > 0.45) sum += v; } sum *= u ** 0.25; if (sum > top) { top = sum; unit = u; } }
  if (unit) for (const bd of bands) {
    const hits = []; for (let y = Math.ceil(unit * 2); y < h - unit * 2; y++) { let v = 0, u = 0, n = 0; for (let q = 0.93; q <= 1.07; q += 0.01) { const c = comb(bd, y, unit * q); if (c > v + 0.01) { v = c; u = n = 0; } if (c > v - 0.01) { u += unit * q; n++; } } u /= n; if (v > 0.45) hits.push({ v, y, u }); }
    hits.sort((p, q) => q.v - p.v); const taken = [];
    for (const { v, y, u } of hits) { if (taken.some(t => Math.abs(t - y) < unit * 4.5)) continue; taken.push(y); const old = seen.find(s => Math.abs(s.mid - y) < unit * 2.5); if (!old) seen.push({ x: bd.x, mid: y, u, v }); else if (v > old.v) Object.assign(old, { x: bd.x, mid: y, u, v }); }
  }
  if (!seen.length) return { img, staves: [], b };
  const us = seen.map(s => s.u).sort((p, q) => p - q), mu = us[us.length >> 1];
  const staves = seen.filter(s => Math.abs(s.u / mu - 1) < 0.25).sort((p, q) => p.mid - q.mid).map(s => trace(b, w, h, s)).filter(s => s.x1 - s.x0 > mu * 12);
  return { img, staves, b };
}
// Follow the five lines left and right from where they were found, allowing for gentle curves.
function trace(b, w, h, s) {
  const u = s.u, col = Math.max(4, Math.round(u * 1.5)), curve = new Map();
  const fit = (x, mid) => { let best = -1, y = mid; for (let o = -u * 0.45; o <= u * 0.45; o += 0.25) { let n = 0; for (let l = -2; l <= 2; l++) { const yy = Math.round(mid + o + l * u); if (yy >= 0 && yy < h) for (let i = x; i < Math.min(w, x + col); i++) n += b[yy * w + i]; } n -= Math.abs(o) * 0.05 * col; if (n > best) { best = n; y = mid + o; } } return [y, best / (5 * col)]; };
  const start = Math.round(s.x / col); curve.set(start, s.mid); let ends = [start, start];
  for (const dir of [-1, 1]) { let mid = s.mid, miss = 0; for (let c = start + (dir > 0 ? 0 : -1); c * col >= 0 && c * col < w; c += dir) { const [y, q] = fit(c * col, mid); if (q > 0.55) { mid += (y - mid) * 0.6; miss = 0; ends[dir > 0 ? 1 : 0] = c; } else if (++miss * col > u * 5) break; curve.set(c, mid); } }
  const y = x => { const f = clamp(x / col - 0.5, ends[0], ends[1]), i = Math.floor(f), p = curve.get(i) ?? s.mid, q = curve.get(i + 1) ?? p; return p + (q - p) * (f - i); };
  // exact ends, by single columns
  const lined = x => { let n = 0; for (let l = -2; l <= 2; l++) { const yy = Math.round(y(x) + l * u); for (let o = -1; o <= 1; o++) if (b[(yy + o) * w + x]) { n++; break; } } return n >= 4; };
  let x0 = Math.max(0, ends[0] * col), x1 = Math.min(w - 1, (ends[1] + 1) * col); while (x0 > 0 && lined(x0 - 1)) x0--; while (x0 < x1 && !lined(x0)) x0++; while (x1 < w - 1 && lined(x1 + 1)) x1++; while (x1 > x0 && !lined(x1)) x1--;
  return { u, y, x0, x1 };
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
function cut(img, staves, s) {
  const i = staves.indexOf(s), up = staves[i - 1], down = staves[i + 1], x = (s.x0 + s.x1) / 2, W = 1280, H = 256, out = new Float32Array(W * H).fill(255);
  const top = Math.min(6, up ? (s.y(x) - up.y(x) - 2 * up.u) / s.u : 6), low = Math.min(6, down ? (down.y(x) - s.y(x) - 2 * down.u) / s.u : 6), left = s.x0 - 2 * s.u, wide = s.x1 - s.x0 + 4 * s.u, tall = (top + low) * s.u;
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
