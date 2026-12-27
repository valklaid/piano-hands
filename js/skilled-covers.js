// Drawings for the lessons in skilled-a.js, skilled-b.js and sight-line.js. Same style and helpers as js/lesson-covers.js, which reads this list.
globalThis.MoreCovers = h => { const { r, c, p, s, t, g, badge, keys, mid, hand, five, glyph, lines, note, big, pair, arrow, sheet, dark, K, Y, W, V, V2, PAPER } = h; return {
  'sk-keys': ['lilac', () => [
    ['G', 20, 13, h.B, [['sharp', 36, 11]]],
    ['D', 84, 13, h.B, [['sharp', 31, 11], ['sharp', 40, 18.5]]],
    ['F', 20, 63, h.RED, [['flat', 36, 21]]],
    ['B♭', 84, 63, h.RED, [['flat', 31, 21], ['flat', 40, 13.5]]],
  ].map(([name, x, y, col, signs]) =>
    r(x + 2, y + 3, 56, 44, '#00000020', 6) + r(x, y, 56, 44, PAPER, 6) +
    t(name, x + (name.length > 1 ? 15 : 14), y + 29, name.length > 1 ? 18 : 22, col) +
    lines(x + 27, y + 11, 23, '#b7afc4', 5) +
    signs.map(([kind, sx, sy]) => glyph(kind, x + sx, y + sy, col, 0.6)).join('')
  ).join('')],

  'sk-minor': ['rose', () =>
    keys(0, 54, 20, 68, 8, 'C', { '4#': Y, 5: h.B }) +
    c(46, 29, 13, PAPER) + t('G', 46, 35, 19, K) +
    arrow('M62 32Q72 24 80 23', [82, 23], -8, K, 3.5) +
    c(102, 28, 16, W) + c(102, 28, 14, Y) + t('G♯', 102, 33.5, 15.5, K) +
    c(100, 74, 3.5, K) + t('A', 110, 106, 13, W)],

  'sk-broken': ['sky', () => {
    const pts = [[1, 54, 1], [3, 45, 2], [5, 36, 3], [8, 25, 5]];
    return keys(-8, 74, 16, 52, 11, 'B', { 1: h.B, 3: h.B, 5: h.B, 8: h.B }) +
      s('M16 54Q74 46 128 25', W, 5) +
      arrow('M38 33Q74 21 106 16', [109, 15], -12, K, 3.6) +
      pts.map(([i, y, n]) => badge(mid(-8, 16, i), y, n, h.B, 7.5)).join('');
  }],

  'sk-inversions': ['mint', () =>
    sheet(20, 12, 120, 96) +
    lines(26, 26, 108, '#8d84a0', 12) +
    s('M35 86H57', K, 1.8) +
    [
      [46, [[86, h.B], [74, K], [62, h.RED]], 'C', h.B],
      [80, [[74, K], [62, h.RED], [44, h.B]], 'E', K],
      [114, [[62, h.RED], [44, h.B], [32, K]], 'G', h.RED],
    ].map(([x, stack, bass, col]) =>
      stack.map(([y, f]) => glyph('black', x - 7.1, y, f, 1.2)).join('') +
      t(bass, x, 102, 12, col)
    ).join('')],

  'sk-seventh': ['sun', () =>
    keys(-32.5, 58, 15, 64, 14, 'C', { 4: h.B, 6: h.B, 8: h.B, 10: h.R }) +
    t('G', 69, 43, 40, K) + t('7', 98, 35, 28, h.RED) +
    [[4, 'G'], [6, 'B'], [8, 'D'], [10, 'F']].map(([i, l]) => t(l, mid(-32.5, 15, i), 106, 12, W)).join('')],

  'sk-pedal': ['lilac', () =>
    r(20, 26, 26, 76, V, 5) + r(20, 26, 20, 76, V2, 5) + r(38, 36, 9, 56, K, 3) +
    s('M46 56L104 38', '#17151c55', 4, 'stroke-dasharray="5 6"') +
    s('M46 72L104 90', '#17151c55', 4, 'stroke-dasharray="5 6"') +
    s('M48 64H114', '#17151c40', 2, 'stroke-dasharray="4 4"') +
    p('M42 60H86Q98 60 106 57Q112 56 112 64Q112 72 106 71Q98 68 86 68H42Z', Y, `stroke="${K}" stroke-width="3.2" stroke-linejoin="round"`) +
    s('M88 63H105', W, 2.2) +
    arrow('M74 44V24', [74, 22], -90, h.RED, 3.6) +
    arrow('M92 20V40', [92, 42], 90, h.B, 3.6) +
    badge(127, 64, '½', h.B, 10.5)],

  'sk-voicing': ['sun', () =>
    sheet(20, 12, 120, 96) +
    lines(28, 30, 104, '#8d84a0', 11) +
    glyph('treble', 31, 63, K, 0.78) +
    s('M56 48V88', '#8d84a0', 2) +
    glyph('black', 56.4, 74, '#9a92ad', 0.95) +
    glyph('black', 56.4, 63, '#9a92ad', 0.95) +
    c(64, 46.5, 13, Y) +
    glyph('black', 54.6, 46.5, h.B, 1.6) +
    s('M84 37Q92 46.5 84 56', h.B, 3.8) +
    s('M95 30Q107 46.5 95 63', h.B, 3.8, 'opacity=".78"') +
    s('M106 23Q122 46.5 106 70', h.B, 3.8, 'opacity=".52"')],

  'sk-touch': ['paper', () =>
    sheet(14, 12, 132, 96) +
    lines(22, 28, 116, '#8d84a0', 10) +
    note(34, 68, K, 1) + note(56, 63, K, 1) +
    s('M32 79Q46 92 58 75', h.B, 4.2) +
    note(88, 68, K, 1) +
    c(88, 82, 4.4, h.RED) +
    note(120, 68, K, 1) +
    s('M110 78L130 84L110 90', V2, 4.2)],

  'sk-offbeat': ['rose', () =>
    s('M22 86H138', K, 3) +
    [48, 80, 112].map(x =>
      s(`M${x} 56V78`, h.B, 2.6, 'stroke-dasharray="3 4"') +
      big(x, 48, 0.85, h.B) +
      c(x, 86, 4.2, Y, `stroke="${K}" stroke-width="2"`)
    ).join('') +
    [32, 64, 96, 128].map((x, i) =>
      c(x, 86, 10.5, PAPER, `stroke="${K}" stroke-width="2.5"`) + t(i + 1, x, 91, 13.5, K)
    ).join('')],

  'sk-cross': ['sky', () =>
    badge(31, 38, 3, h.B, 8.8) +
    badge(31, 82, 2, h.RED, 8.8) +
    [0, 1, 2].map(i => { const x = 48 + i * 30; return r(x, 27, 27, 28, dark(h.B), 6) + r(x, 24, 27, 28, h.B, 6) + c(x + 9, 38, 3.2, W); }).join('') +
    [0, 1].map(i => { const x = 48 + i * 45; return r(x, 71, 42, 28, dark(h.R), 6) + r(x, 68, 42, 28, h.R, 6) + c(x + 9, 82, 3.2, W); }).join('') +
    s('M48 56V66', W, 3.5) +
    [78, 93, 108].map(x => s(`M${x} 57V65`, K, 2.2)).join('')],

  'sk-ornaments': ['lilac', () =>
    sheet(20, 12, 120, 96) +
    lines(26, 52, 108, '#8d84a0', 10) +
    s('M34 27Q40 17 46 27T58 27T70 27T82 27T94 27T106 27T118 27T130 27', h.B, 4.5) +
    [0, 1, 2, 3, 4, 5].map(i => {
      const x = 38 + i * 17, y = i % 2 ? 77 : 82, col = i % 2 ? h.RED : h.B;
      return glyph('black', x - 5.2, y, col, 0.88) + s(`M${x + 4.6} ${y - 1.2}V42`, K, 1.8);
    }).join('') +
    s('M42.6 42H127.6', K, 3.8) + s('M42.6 47.5H127.6', K, 3.8)],

  'sk-sight': ['mint', () =>
    p('M48 30Q78 10 108 30Q78 50 48 30Z', W, `stroke="${K}" stroke-width="3.5" stroke-linejoin="round"`) +
    c(83, 30, 9.5, h.B) + c(85, 30, 4.5, K) + c(81, 27, 2.2, W) +
    p('M124 14L127 21L134 24L127 27L124 34L121 27L114 24L121 21Z', Y, `stroke="${K}" stroke-width="2" stroke-linejoin="round"`) +
    sheet(20, 50, 120, 56) +
    lines(26, 60, 108, '#8d84a0', 7.5) +
    glyph('treble', 30, 82.5, K, 0.55) +
    [[58, 82.5, 1], [76, 78.75, 1], [94, 75, -1], [112, 71.25, -1]].map(([x, y, stem]) => g(x, y, 0.72, note(0, 0, h.B, stem))).join('') +
    s('M128 60V90', K, 1.6) + s('M132 60V90', K, 3.2)],

  'sk-practice': ['sun', () =>
    sheet(20, 14, 120, 92) +
    [24, 52, 80].map(y => lines(28, y, 104, '#c7bfd6', 3.5)).join('') +
    [[34, 34], [44, 31], [54, 34], [64, 36], [76, 31], [88, 29], [100, 31], [112, 34], [122, 36],
     [34, 62], [44, 59], [54, 62], [112, 62], [122, 59],
     [34, 90], [44, 87], [54, 90], [64, 92], [76, 87], [88, 90], [100, 92]].map(([x, y]) => g(x, y, 0.28, note(0, 0, '#a69db8'))).join('') +
    s('M99 73L122 96', K, 8.5) + s('M101 75L120 94', h.B, 3) +
    c(82, 56, 23, '#fff6d6', `stroke="${K}" stroke-width="4.5"`) +
    lines(66, 44, 32, '#8d84a0', 6) +
    glyph('sharp', 68, 62, h.RED, 0.7) +
    pair(87, 63, 0.44, h.RED) +
    s('M68 45Q72 39 79 38', W, 3)],
}; };
