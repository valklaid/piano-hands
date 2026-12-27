// The picture on each lesson of the Learn page, one for each lesson, in the flat style of the drawn piano. LessonCovers.of(id, saved) is an SVG of 160 by 120; what matters stays inside the middle, so it can be cut to other shapes. The pictures teach too: keep every key, note, finger and staff line in them right. Black keys must show as whole twos and threes (add keys that run off the edge if needed), because that is how a learner finds C.
{
let B, R, RED; // the colours of the right and the left hand, and the left one dark enough for words
const HANDS = { red: ['#2f62f0', '#ff5a45', '#d8321f'], orange: ['#2f62f0', '#ff8c1a', '#b45000'], green: ['#7a3df0', '#1fae5e', '#13803f'] };
const K = '#17151c', Y = '#ffc92e', W = '#fff', V = '#4a3580', V2 = '#6a4fb3', PAPER = '#fffaf0';
const GROUND = { sun: '#ffd65c', sky: '#a9c1ff', rose: '#ffb1a6', lilac: '#c6b5ff', mint: '#a5e3c0', paper: '#f4ead6' };
const f1 = n => +(+n).toFixed(2);
const r = (x, y, w, h, f, q = 3) => `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" rx="${q}" fill="${f}"/>`, c = (x, y, q, f, more = '') => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${q}" fill="${f}" ${more}/>`, p = (d, f, more = '') => `<path d="${d}" fill="${f}" ${more}/>`, s = (d, f, w = 4, more = '') => `<path d="${d}" fill="none" stroke="${f}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const t = (text, x, y, size, f = K, more = '') => `<text x="${f1(x)}" y="${f1(y)}" text-anchor="middle" font-weight="800" font-size="${size}" fill="${f}" ${more}>${Names.note(text)}</text>`;
const g = (x, y, k, inside, turn = 0) => `<g transform="translate(${f1(x)} ${f1(y)}) scale(${k})${turn ? ` rotate(${turn})` : ''}">${inside}</g>`;
const badge = (x, y, n, f = B, q = 7.5) => c(x, y, q + 1.6, W) + c(x, y, q, f) + t(n, x, y + q * 0.48, q * 1.35, W);
const dark = hex => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.84).toString(16).padStart(2, '0')).join('');

// Keys from above, with the darker front edge of the 3D piano. from: letter of the first white key. lit: { 'C': colour, 'F#': colour } by place, or by number for white keys.
const LET = 'CDEFGAB';
function keys(x, y, w, h, n, from = 'C', lit = {}, wood = true) {
  let o = wood ? r(x - 200, y - 9, n * w + 400, 9.5, V, 0) + r(x - 200, y - 2.5, n * w + 400, 3, V2, 0) : '', at = LET.indexOf(from);
  for (let i = 0; i < n; i++) { const f = lit[i], down = f ? 1.5 : 0; o += r(x + i * w + 0.6, y, w - 1.2, h, f ? dark(f) : '#b3a6e0', 3) + r(x + i * w + 0.6, y - 2, w - 1.2, h + 2 - (f ? 2.5 : 6), f || '#fbfaff', 2.5); }
  for (let i = 0; i < n; i++) if ([0, 1, 3, 4, 5].includes((at + i) % 7) && i < n - 1) { const f = lit[`${i}#`], bw = w * 0.58, bx = x + (i + 1) * w - bw / 2, bh = h * 0.58; o += r(bx, y - 1, bw, bh, f ? dark(f) : V2, 2) + r(bx, y - 1, bw, bh - 4.5, f || '#2a1c56', 1.5); }
  return o;
}
const mid = (x, w, i) => x + (i + 0.5) * w;
// A hand from above whose finger tips are where they are asked to be. tips: thumb to little finger. left: the thumb is on the right.
function hand(tips, saved, { left, wide = 9, nums, rest = [] } = {}) {
  const skin = LessonPictures.skin(saved), shade = dark(skin), d = left ? -1 : 1, mx = tips[2][0] + d * wide * 0.15, base = Math.max(...tips.slice(1).map(q => q[1])) + wide * 3.4;
  const knuckle = [[mx - d * wide * 1.55, base + wide * 2.2], ...[-1.55, -0.5, 0.55, 1.5].map((k, i) => [mx + d * k * wide * 1.02, base + [0.15, 0, 0.1, 0.55][i] * wide])];
  const palm = `M${knuckle[1]}L${knuckle[2]}L${knuckle[3]}L${knuckle[4]}L${mx + d * wide * 1.35} ${base + wide * 4}L${mx + d * wide * 1.0} ${base + wide * 14}H${mx - d * wide * 1.0}L${mx - d * wide * 1.2} ${base + wide * 4.4}Z`;
  const bones = tips.map((q, i) => i ? `M${knuckle[i]}L${f1(q[0] + (knuckle[i][0] - q[0]) * 0.35)} ${f1(q[1] + (knuckle[i][1] - q[1]) * 0.42)}L${q}` : `M${mx - d * wide * 0.5} ${base + wide * 4.2}Q${knuckle[0]} ${f1(q[0] - d * wide * 0.1)} ${f1(q[1] + wide * 1.4)}L${q}`), W0 = [1.12, 1, 1.04, 1, 0.88];
  const layer = (f, more) => p(palm, f, `stroke="${f}" stroke-width="${wide * 1.1 + more}" stroke-linejoin="round"`) + bones.map((b, i) => s(b, f, f1(W0[i] * wide + more))).join('');
  return `<g transform="translate(${d * 2.5} 3)" opacity=".16">${layer(K, 1)}</g>` + layer(K, 3.4) + s(bones[0], shade, f1(W0[0] * wide)) + p(palm, skin, `stroke="${skin}" stroke-width="${wide * 1.1}" stroke-linejoin="round"`) + bones.map((b, i) => i ? s(b, skin, f1(W0[i] * wide)) : '').join('') + [1, 2, 3].map(i => s(`M${f1((knuckle[i][0] + knuckle[i + 1][0]) / 2)} ${f1(base - wide * 0.9)}V${f1(base + wide * 0.35)}`, shade, 1.6)).join('') +
    tips.map((q, i) => nums ? badge(q[0], q[1] + 1, i + 1, left ? RED : B, wide * 0.62) : p(`M${f1(q[0] - wide * 0.24)} ${f1(q[1] - wide * 0.2)}h${f1(wide * 0.48)}v${f1(wide * 0.3)}q${f1(-wide * 0.24)} ${f1(wide * 0.3)} ${f1(-wide * 0.48)} 0z`, '#ffffff8c')).join('');
}
const five = (x, w, y, left) => { const xs = [0, 1, 2, 3, 4].map(i => mid(x, w, i)), ys = [9, 3, 0, 2, 7]; return (left ? xs.reverse() : xs).map((q, i) => [q, y + ys[i]]); };
// Notes on paper: one staff space is 10, as in js/reading.js.
const glyph = (k, x, y, f = K, z = 1) => g(x, y, z, p(Reading.INK[k], f));
const lines = (x, y, w, f = '#8d84a0', gap = 10) => [0, 1, 2, 3, 4].map(i => `<path d="M${x} ${y + i * gap}H${x + w}" stroke="${f}" stroke-width="1.3"/>`).join('');
const note = (x, y, f = K, stem = 1, kind = 'black') => glyph(kind, x - 5.9, y, f) + (stem ? s(stem > 0 ? `M${x + 5.2} ${y - 1.5}V${y - 32}` : `M${x - 5.2} ${y + 1.5}V${y + 32}`, f, 1.8) : '');
const big = (x, y, k, f) => g(x, y, k, `<ellipse rx="10" ry="7.5" transform="rotate(-20)" fill="${f}"/>` + s('M8.5 -3V-34', f, 3.6));
const pair = (x, y, k, f) => g(x, y, k, `<ellipse cx="-17" cy="4" rx="10" ry="7.5" transform="rotate(-20 -17 4)" fill="${f}"/><ellipse cx="16" cy="-2" rx="10" ry="7.5" transform="rotate(-20 16 -2)" fill="${f}"/>` + s('M-8.5 1V-32L24.5 -38V-5', f, 4) + p('M-10.5 -33L26.5 -40V-29L-10.5 -22Z', f));
const arrow = (d, tip, turn, f, w = 4) => s(d, f, w) + g(...tip, 1, p('M9 0L-4 -8V8Z', f, `stroke="${f}" stroke-width="2" stroke-linejoin="round"`), turn);
const sheet = (x, y, w, h) => r(x + 2, y + 3, w, h, '#0000001f', 5) + r(x, y, w, h, PAPER, 5);

const ART = {
  /* the course */
  keys: ['sun', () => keys(-1, 52, 22, 74, 8, 'B', { 1: Y }) + p('M32 62C32 62 15 40 15 27A17 17 0 0 1 49 27C49 40 32 62 32 62Z', RED, `stroke="${W}" stroke-width="3"`) + t('C', 32, 34, 20, W)],
  fingers: ['sky', v => hand([[42, 58], [62, 24], [80, 17], [98, 23], [114, 38]], v, { wide: 15, nums: true })],
  beats: ['rose', () => p('M58 14H102L120 106H40Z', K) + p('M62 19H98L113 98H47Z', V) + r(76.5, 28, 7, 52, '#ffffff30', 3) + [0, 1, 2, 3].map(i => r(72, 32 + i * 12, 16, 2.4, '#ffffff80', 1)).join('') + s('M80 92L104 24', Y, 5) + g(97, 44, 1, r(-9, -7, 18, 14, R, 4), 19) + r(42, 92, 76, 15, K, 4) + s('M126 34Q133 44 134 56', K, 4) + s('M34 34Q27 44 26 56', K, 4) + s('M138 24Q149 40 150 58', '#17151c80', 4) + s('M22 24Q11 40 10 58', '#17151c80', 4)],
  'first-tune': ['sky', () => keys(8, 68, 29, 62, 7, 'C', { 0: B, 1: B, 2: B }) + big(21, 38, 0.95, K) + big(50, 47, 0.95, K) + big(80, 56, 0.95, K) + pair(126, 48, 0.66, '#17151c55')],
  'left-tune': ['rose', v => keys(7, 22, 29, 62, 7, 'C', { 0: R, 1: R, 2: R, 3: R, 4: R }) + hand(five(7, 29, 60, true), v, { left: true, wide: 15, nums: true })],
  'longer-tune': ['sun', () => c(80, 82, 44, '#ff9d3c') + [...Array(9)].map((_, i) => { const a = Math.PI * (i / 8); return s(`M${f1(80 - 52 * Math.cos(a))} ${f1(82 - 52 * Math.sin(a))}L${f1(80 - 62 * Math.cos(a))} ${f1(82 - 62 * Math.sin(a))}`, '#ff9d3c', 5); }).join('') + [2, 2, 3, 4, 4, 3, 2, 1].map((n, i) => big(20 + i * 16.5, 72 - n * 7.5, 0.72, K)).join('') + keys(-4, 88, 21, 44, 8, 'B', { 1: B, 2: B, 3: B, 4: B, 5: B })],
  together: ['lilac', v => keys(0.5, 24, 13.25, 50, 14, 'C', { 4: R, 7: B }) + hand([4, 3, 2, 1, 0].map((i, k) => [mid(0.5, 13.25, i), 56 + [6, 2, 0, 1, 5][k]]), v, { left: true, wide: 8.4 }) + hand([7, 8, 9, 10, 11].map((i, k) => [mid(0.5, 13.25, i), 56 + [6, 2, 0, 1, 5][k]]), v, { wide: 8.4 })],
  'both-tune': ['mint', () => keys(1, 84, 13.5, 48, 14, 'C', { 0: R, 9: B }) + r(62, 62, 6, 22, K, 2) + r(74, 62, 6, 22, K, 2) + r(92, 62, 6, 22, K, 2) + r(103, 62, 6, 22, K, 2) + [[62, 48, 15], [74, 38, 16], [92, 37, 16], [106, 46, 15], [100, 58, 14], [82, 60, 15], [66, 58, 13]].map(q => c(...q, W)).join('') + c(84, 50, 20, W) + g(49, 36, 1, `<ellipse rx="13" ry="15.5" fill="${K}"/>` + p('M-10 -8Q-24 -8 -24 2 -14 4 -9 -1Z', K) + p('M10 -8Q22 -10 23 0 14 4 9 -1Z', K) + c(-5, -2, 2.4, W) + c(5, -2, 2.4, W) + s('M-3 7Q0 9.500 3 7', W, 1.8), -6) + [[43, 21, 7], [53, 19, 7.5], [48, 15, 6]].map(q => c(...q, W)).join('') + pair(134, 40, 0.62, K)],
  'scale-right': ['lilac', () => [1, 2, 3, 1, 2, 3, 4, 5].map((n, i) => { const h = 21 + i * 9.5, x = 8 + i * 18; return r(x, 98 - h, 17, h, '#b3a6e0', 3) + r(x, 98 - h, 17, h - 4, i === 3 ? Y : W, 3) + badge(x + 8.5, 98 - h + 10, n, B, 6); }).join('') + arrow('M17 104Q22 114 44 114Q66 114 69 108', [70, 106], -75, K, 3.6)],
  'scale-left': ['rose', () => keys(0, 24, 20, 74, 8, 'C', { 4: Y }) + [5, 4, 3, 2, 1, 3, 2, 1].map((n, i) => badge(mid(0, 20, i), 83, n, RED, 6.2)).join('') + arrow('M150 104Q145 114 122 114Q96 114 92 109', [91, 107], -105, K, 3.6)],
  'first-chord': ['sun', v => keys(-13, 30, 26.6, 60, 8, 'B', { 1: B, 3: B, 5: B }) + [1, 3, 5].map(i => s(`M${mid(-13, 26.6, i)} 14V7`, K, 4) + s(`M${mid(-13, 26.6, i) - 10} 16L${mid(-13, 26.6, i) - 13} 11`, K, 3.4) + s(`M${mid(-13, 26.6, i) + 10} 16L${mid(-13, 26.6, i) + 13} 11`, K, 3.4)).join('') + hand([[1, 78], [2, 78], [3, 66], [4, 77], [5, 73]].map(([i, y]) => [mid(-13, 26.6, i), y]), v, { wide: 14 })],
  pedal: ['sky', v => r(-200, 97, 560, 60, V, 0) + LessonPictures.of('foot', v, true).replaceAll('#1f1639', V).replace('<svg ', '<svg x="9" y="31" width="142" height="67.5" overflow="visible" ').replace(/role="img" aria-label="[^"]*"/, '') + [0, 1, 2].map(i => s(`M${106 + i * 8} ${50 - i * 9}Q${118 + i * 9} ${53 - i * 8} ${121 + i * 10} ${64 - i * 7}`, W, 3.4, `opacity="${1 - i * 0.28}"`)).join('')],
  /* reading music */
  'read-c': ['paper', () => sheet(18, 8, 124, 104) + lines(28, 22, 104, '#8d84a0', 7) + lines(28, 72, 104, '#8d84a0', 7) + g(34, 43, 0.7, p(Reading.INK.treble, K)) + g(34, 79, 0.7, p(Reading.INK.bass, K)) + s('M88 57H112', K, 2) + glyph('black', 91, 57, B, 1.5)],
  'read-db': ['paper', () => sheet(14, 10, 132, 100) + s('M22 40H138', '#8d84a0', 1.6) + s('M22 80H138', '#8d84a0', 1.6) + s('M65 60H95', K, 2) + glyph('black', 70, 60, K, 1.7) + glyph('black', 104, 48.5, B, 1.7) + glyph('black', 36, 71.5, R, 1.7) + t('C', 80, 99, 16) + t('D', 114, 32, 16, B) + t('B', 46, 99, 16, RED)],
  'read-ea': ['paper', () => sheet(14, 10, 132, 100) + [0, 1, 2].map(i => s(`M22 ${20 + i * 12}H138`, '#8d84a0', 1.6)).join('') + [0, 1, 2].map(i => s(`M22 ${76 + i * 12}H138`, '#8d84a0', 1.6)).join('') + r(98, 28, 28, 32, PAPER, 4) + r(98, 62, 28, 32, PAPER, 4) + glyph('black', 50, 44, B, 1.7) + glyph('black', 50, 76, R, 1.7) + t('E', 112, 52, 24, B) + t('A', 112, 86, 24, RED)],
  'read-fg': ['paper', () => sheet(14, 10, 132, 100) + [0, 1, 2, 3, 4].map(i => s(`M20 ${29 + i * 16}H140`, i === 3 ? B : '#8d84a0', i === 3 ? 3.4 : 1.6)).join('') + g(34, 77, 1.55, p(Reading.INK.treble, K)) + glyph('black', 102, 77, B, 1.8) + r(98, 30, 30, 28, PAPER, 4) + t('G', 113, 53, 25, B)],
  'read-lengths': ['paper', () => sheet(8, 12, 144, 96) + glyph('whole', 17, 66, K, 1.4) + g(63, 66, 1.4, note(5, 0, K, 1, 'half')) + g(95, 66, 1.4, note(5, 0)) + g(123, 66, 1.4, note(5, 0) + glyph('tail', 10, -32)) + t('4', 29, 95, 15, B) + t('2', 70, 95, 15, B) + t('1', 102, 95, 15, B) + t('½', 130, 95, 15, B)],
  'read-bars': ['paper', () => sheet(12, 12, 136, 96) + [0, 1, 2, 3, 4].map(i => s(`M20 ${28 + i * 16}H140`, '#8d84a0', 1.6)).join('') + g(28, 44, 1.6, p(Reading.INK.t3, B)) + g(28, 76, 1.6, p(Reading.INK.t4, K)) + [76, 97, 118].map((x, i) => g(x, 76 - i * 8, 1.35, note(0, 0))).join('') + s('M136 28V92', K, 3)],
  'read-outer': ['paper', () => sheet(14, 6, 132, 108) + lines(22, 17, 116, '#8d84a0', 7) + lines(22, 75, 116, '#8d84a0', 7) + s('M43 60H61', '#17151c70', 1.6) + glyph('black', 46.5, 60, '#17151c70', 0.95) + arrow('M62 52L84 35', [87, 33], -37, B, 3.4) + arrow('M62 68L84 85', [87, 87], 37, RED, 3.4) + glyph('black', 98, 27.5, B, 1.05) + glyph('black', 98, 92.5, R, 1.05)],
  'read-sharps': ['paper', () => keys(20, 56, 30, 70, 4, 'F', { '0#': B, '2#': R }) + g(40, 28, 1.7, p(Reading.INK.sharp, B)) + g(102, 34, 1.7, p(Reading.INK.flat, RED))],
  'read-tune': ['paper', () => p('M80 24C62 12 36 10 14 16V100C36 94 62 96 80 108Z', PAPER, `stroke="${K}" stroke-width="3" stroke-linejoin="round"`) + p('M80 24C98 12 124 10 146 16V100C124 94 98 96 80 108Z', PAPER, `stroke="${K}" stroke-width="3" stroke-linejoin="round"`) + [[22, 36], [22, 70], [90, 36], [90, 70]].map(([x, y]) => lines(x, y, 48, '#b7afc4', 4)).join('') + [[28, 44], [38, 44], [48, 42], [60, 40], [96, 40], [107, 42], [118, 44], [130, 46], [28, 82], [38, 82], [48, 80], [60, 78], [96, 78], [108, 80], [122, 80]].map(([x, y], i) => g(x, y, 0.46, note(0, 0, i < 8 ? B : K))).join('')],
  /* chords */
  'chord-c': ['mint', () => chord('C', [1, 3, 5], R)], 'chord-f': ['mint', () => chord('F', [1, 4, 6])], 'chord-g': ['mint', () => chord('G', [0, 2, 5])],
  'chord-change': ['mint', () => [['C', 40, 40, B], ['F', 120, 40, Y], ['G', 80, 90, RED]].map(([k, x, y, f]) => c(x, y + 3, 21, '#00000026') + c(x, y, 21, f) + t(k, x, y + 9, 25, f === Y ? K : W)).join('') + arrow('M68 34H86', [90, 34], 0, K) + arrow('M117 68Q114 78 109 82', [107, 84], 130, K) + arrow('M53 88Q44 82 42 74', [41, 70], -100, K)],
  'chord-both': ['mint', () => keys(2, 26, 13, 62, 14, 'C', { 0: R, 2: R, 4: R, 7: B, 9: B, 11: B }) + r(3, 97, 63, 7, R, 3.5) + r(94, 97, 63, 7, B, 3.5)],
  'chord-song': ['mint', () => p('M80 6L93 34 124 37 101 57 108 87 80 71 52 87 59 57 36 37 67 34Z', Y, `stroke="${K}" stroke-width="3.500" stroke-linejoin="round"`) + c(72, 46, 3, K) + c(88, 46, 3, K) + s('M73 55Q80 61 87 55', K, 3) + ['C', 'F', 'C', 'G'].map((k, i) => r(17 + i * 33, 91, 27, 23, '#1a7a49', 6) + r(17 + i * 33, 89, 27, 22, W, 6) + t(k, 30.5 + i * 33, 105.500, 15)).join('')],
};
// The drawings for skilled players are in js/skilled-covers.js. They get the same helpers; the hand colours are read while drawing.
const more = () => globalThis.MoreCovers?.({ r, c, p, s, t, g, badge, keys, mid, hand, five, glyph, lines, note, big, pair, arrow, sheet, dark, K, Y, W, V, V2, PAPER, get B() { return B; }, get R() { return R; }, get RED() { return RED; } });
const chord = (k, on, f = B) => keys(0, 54, 20, 74, 8, 'B', Object.fromEntries(on.map(i => [i, f]))) + t(k, 80, 42, 46) + on.map(i => c(mid(0, 20, i), 112, 4.5, W)).join('');
Object.assign(ART, more());
// whole: never cut anything off; the ground fills what is left at the sides.
globalThis.LessonCovers = { ids: Object.keys(ART), of(id, saved, whole) { [B, R, RED] = HANDS[Colours.pairFor(saved || {})]; const [ground, draw] = ART[id]; return `<svg viewBox="0 0 160 120" preserveAspectRatio="xMidYMid ${whole ? 'meet' : 'slice'}" aria-hidden="true" font-family="'Be Vietnam Pro',system-ui,sans-serif">${r(-200, -200, 560, 520, GROUND[ground], 0)}${draw(saved)}</svg>`; } };
}
