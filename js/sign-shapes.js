// Knows a music sign by how it is drawn. Many PDFs don't say what a sign is, or use a name of their own (older MuseScore, Dorico, LilyPond, "Print to PDF"),
// but every file holds the outline. The outline is laid on a small grid and compared with the same signs from ten music fonts (js/sign-table.js).
{
const N = 20; let table = null;
// Corners of an outline: ops is PDF.js's list (0 move, 1 line, 2 curve with two handles, 3 curve with one, 4 close). map changes each point.
function rings(ops, map = (x, y) => [x, y]) {
  const out = []; let p = null, x = 0, y = 0; const to = (a, b) => { p?.push(map(a, b)); x = a; y = b; };
  for (let i = 0; i < ops.length;) {
    const c = ops[i++]; if (c === 0) { x = ops[i]; y = ops[i + 1]; p = [map(x, y)]; out.push(p); i += 2; } else if (c === 1) { to(ops[i], ops[i + 1]); i += 2; }
    else if (c === 2) { const [a, b, d, e, f, g] = ops.slice(i, i + 6), x0 = x, y0 = y; for (let k = 1; k <= 6; k++) { const t = k / 6, s = 1 - t; to(s * s * s * x0 + 3 * s * s * t * a + 3 * s * t * t * d + t * t * t * f, s * s * s * y0 + 3 * s * s * t * b + 3 * s * t * t * e + t * t * t * g); } i += 6; }
    else if (c === 3) { const [a, b, f, g] = ops.slice(i, i + 4), x0 = x, y0 = y; for (let k = 1; k <= 5; k++) { const t = k / 5, s = 1 - t; to(s * s * x0 + 2 * s * t * a + t * t * f, s * s * y0 + 2 * s * t * b + t * t * g); } i += 4; } else if (c !== 4) break;
  }
  return out.filter(r => r.length > 2);
}
const box = rs => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const r of rs) for (const [x, y] of r) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 }; };
// How much of each square of the grid is inked, 0 to 1. odd: the even-odd rule.
function grid(rs, b, odd) {
  const g = new Float32Array(N * N), S = 4, ink = []; if (!(b.w > 0 && b.h > 0)) return g;
  for (let r = 0; r < N * S; r++) {
    const y = b.y0 + (r + 0.5) / (N * S) * b.h, hits = [];
    for (const p of rs) for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xa, ya] = p[j], [xb, yb] = p[i]; if (ya <= y !== yb <= y) hits.push([((y - ya) / (yb - ya) * (xb - xa) + xa - b.x0) / b.w * N, ya < yb ? 1 : -1]); }
    hits.sort((a, c) => a[0] - c[0]); let n = 0; const row = (r / S | 0) * N;
    for (let i = 0; i + 1 < hits.length; i++) { n += hits[i][1]; if (odd ? i % 2 : !n) continue; const a = Math.max(0, hits[i][0]), z = Math.min(N, hits[i + 1][0]); for (let c = a | 0; c < z; c++) g[row + c] += (Math.min(z, c + 1) - Math.max(a, c)) / S; }
  }
  return g;
}
const load = () => table ||= SIGN_TABLE.split('\n').map(l => { const [n, w, h, x, y, adv, bits] = l.split(' '), raw = atob(bits), g = new Float32Array(N * N); for (let i = 0; i < N * N; i++) g[i] = (raw.charCodeAt(i >> 2) >> (i % 4) * 2 & 3) / 3; return { n, w: +w, h: +h, x: +x, y: +y, adv: +adv, g }; });
const far = (a, b, stop) => { let s = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; if (s > stop) return s; } return s; };
// The sign an outline looks like. Gives { n, off, k, x, y, adv }: off 0 is the same drawing, k its size against one staff space, x and y its starting point. y goes up here.
function match(rs, odd, most = 0.16) {
  const b = box(rs); if (!(b.w > 0 && b.h > 0)) return null; const g = grid(rs, b, odd); let best = null, stop = most * N * N;
  for (const r of load()) { const turn = Math.log(b.w / b.h * r.h / r.w), add = turn * turn * (r.n === 'brace' ? 6 : 90); if (add > stop) continue; const s = far(g, r.g, stop - add) + add; if (s < stop) { stop = s; best = r; } }
  if (!best) return null; if (best.n === 'brace') return { n: 'brace', off: stop / (N * N), k: b.h / 4, x: b.x0, y: b.y0, adv: b.w }; // as tall as the staves it joins
  const k = Math.sqrt(b.w / best.w * (b.h / best.h)); return { n: best.n, off: stop / (N * N), k, x: b.x0 - best.x * k, y: best.n === 'restBlock' ? b.y0 : /^digit/.test(best.n) ? (b.y0 + b.y1) / 2 : b.y0 - best.y * k, // a whole and a half rest are one block: y is its lower edge. Big numbers are held by their middle
    adv: /^head/.test(best.n) ? b.w : best.adv * k };
}
const pack = g => { let s = ''; for (let i = 0; i < N * N; i += 4) { let v = 0; for (let j = 0; j < 4; j++) v |= Math.round(Math.max(0, Math.min(1, g[i + j])) * 3) << j * 2; s += String.fromCharCode(v); } return btoa(s); };
globalThis.SignShapes = { rings, box, grid, match, pack, far, N };
}
