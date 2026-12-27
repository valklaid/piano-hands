// Daily 8-bar sight-reading line for people who already play. Pure rules, no drawing, no Math.random.
{
const KEYS = {
  C: { right: ['C4', 'D4', 'E4', 'F4', 'G4'], left: ['C3', 'D3', 'E3', 'F3', 'G3'] },
  G: { right: ['G4', 'A4', 'B4', 'C5', 'D5'], left: ['G3', 'A3', 'B3', 'C4', 'D4'] },
  F: { right: ['F4', 'G4', 'A4', 'Bb4', 'C5'], left: ['F3', 'G3', 'A3', 'Bb3', 'C4'] },
  D: { right: ['D4', 'E4', 'F#4', 'G4', 'A4'], left: ['D3', 'E3', 'F#3', 'G3', 'A3'] },
};
const CHORD = { I: [0, 2, 4], IV: [0, 3], V: [1, 4] };
const ROOT = { I: 0, IV: 3, V: 4 };
// Parallel 8-bar periods: bars 5-6 match bars 1-2 in harmony, bar 4 half-cadences on V, bar 8 resolves to I.
const PROGS = [
  ['I', 'I',  'IV', 'V', 'I', 'I',  'V',  'I'],
  ['I', 'IV', 'I',  'V', 'I', 'IV', 'V',  'I'],
  ['I', 'V',  'IV', 'V', 'I', 'V',  'V',  'I'],
  ['I', 'IV', 'V',  'V', 'I', 'IV', 'V',  'I'],
  ['I', 'I',  'V',  'V', 'I', 'I',  'V',  'I'],
  ['I', 'V',  'I',  'V', 'I', 'V',  'IV', 'I'],
];

// Right-hand rhythm patterns; negative values are rests of |d| beats. Never rests on beat 1.
const L1_4 = [[1, 1, 1, 1], [1, 1, 2], [2, 1, 1], [2, 2]];
const L1_4_END = [[1, 1, 2], [2, 2]];

const L2_4_PLAIN = [[1, 1, 1, 1], [1, 1, 2], [2, 1, 1], [2, 2]];
const L2_4_EIGHTH = [
  [0.5, 0.5, 1, 1, 1],
  [1, 0.5, 0.5, 1, 1],
  [1, 1, 0.5, 0.5, 1],
  [0.5, 0.5, 1, 2],
  [1, 0.5, 0.5, 2],
  [2, 0.5, 0.5, 1],
  [0.5, 0.5, 0.5, 0.5, 2],
];
const L2_4_CAD = [[1, 1, 2], [0.5, 0.5, 1, 2], [1, 0.5, 0.5, 2]];
const L2_4_END = [[1, 1, 2], [0.5, 0.5, 1, 2], [1, 0.5, 0.5, 2], [2, 2]];

const L3_4 = [
  [1, 0.5, 0.5, 1, 1],
  [0.5, 0.5, 1, 1, 1],
  [1, 1, 0.5, 0.5, 1],
  [0.5, 0.5, 1, 2],
  [2, 0.5, 0.5, 1],
  [1, 1, 1, -1],
  [0.5, 0.5, 1, 1, -1],
  [1, 0.5, 0.5, 1, -1],
  [2, 1, -1],
];
const L3_4_CAD = [[1, 2, -1], [0.5, 0.5, 2, -1], [1, 0.5, 0.5, 2], [1, 1, 2]];
const L3_4_END = [[1, 1, 2], [0.5, 0.5, 1, 2], [1, 0.5, 0.5, 2], [2, 2]];

const L3_3 = [
  [1, 1, 1],
  [2, 1],
  [1, 0.5, 0.5, 1],
  [0.5, 0.5, 1, 1],
  [1, 1, 0.5, 0.5],
  [0.5, 0.5, 2],
  [1, 1, -1],
  [0.5, 0.5, 1, -1],
];
const L3_3_CAD = [[2, -1], [1, 2], [0.5, 0.5, 2]];
const L3_3_END = [[1, 2], [0.5, 0.5, 2], [3]];

// Left-hand patterns by chord, level and meter. null deg is a rest.
const LH2_4 = {
  I: [[0, 4], [0, 2], [0, 0]],
  IV: [[3, 0], [3, 3]],
  V: [[4, 1], [4, 4]],
};
const LH3_4 = {
  I: [
    [[0, 1], [2, 1], [4, 1], [2, 1]],
    [[0, 2], [2, 1], [4, 1]],
    [[0, 1], [4, 1], [2, 2]],
    [[0, 1], [2, 1], [4, 1], [null, 1]],
    [[0, 1], [null, 1], [4, 2]],
  ],
  IV: [
    [[3, 1], [0, 1], [3, 1], [0, 1]],
    [[3, 2], [0, 1], [3, 1]],
    [[3, 1], [0, 1], [3, 2]],
    [[3, 1], [0, 1], [3, 1], [null, 1]],
    [[3, 1], [null, 1], [0, 2]],
  ],
  V: [
    [[4, 1], [1, 1], [4, 1], [1, 1]],
    [[4, 2], [1, 1], [4, 1]],
    [[4, 1], [1, 1], [4, 2]],
    [[4, 1], [1, 1], [4, 1], [null, 1]],
    [[4, 1], [null, 1], [1, 2]],
  ],
};
const LH3_4_END = [[[0, 1], [2, 1], [0, 2]], [[0, 1], [4, 1], [0, 2]], [[0, 2], [0, 2]], [[0, 4]]];

const LH3_3 = {
  I: [
    [[0, 1], [2, 1], [4, 1]],
    [[0, 1], [4, 1], [2, 1]],
    [[0, 2], [4, 1]],
    [[0, 1], [4, 1], [null, 1]],
    [[0, 1], [null, 1], [2, 1]],
  ],
  IV: [
    [[3, 1], [0, 1], [3, 1]],
    [[3, 2], [0, 1]],
    [[3, 1], [0, 1], [null, 1]],
    [[3, 1], [null, 1], [0, 1]],
  ],
  V: [
    [[4, 1], [1, 1], [4, 1]],
    [[4, 2], [1, 1]],
    [[4, 1], [1, 1], [null, 1]],
    [[4, 1], [null, 1], [1, 1]],
  ],
};
const LH3_3_END = [[[0, 1], [0, 2]], [[0, 3]]];

function hash(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (r, list) => list[Math.floor(r() * list.length)];

function pickWeighted(r, items, weightFn) {
  const ws = items.map(weightFn);
  let total = 0;
  for (const w of ws) total += w;
  let x = r() * total;
  for (let i = 0; i < items.length; i++) {
    x -= ws[i];
    if (x <= 0) return items[i];
  }
  return items[items.length - 1];
}

function lastDegOf(bar) {
  for (let i = bar.length - 1; i >= 0; i--) if (!bar[i].rest) return bar[i].deg;
  return 0;
}

function fillBar(rhythm, chord, prevDeg, fixedStart, fixedEnd, maxStep, r) {
  const k = rhythm.filter(d => d > 0).length;
  const tones = CHORD[chord];
  const degs = [];
  let cur = prevDeg;

  let start;
  if (fixedStart !== null) {
    start = fixedStart;
  } else if (k === 1 && fixedEnd !== null) {
    start = fixedEnd;
  } else {
    let cands = tones.filter(d =>
      (cur === null || Math.abs(d - cur) <= maxStep) &&
      (fixedEnd === null || Math.abs(d - fixedEnd) <= (k - 1) * maxStep)
    );
    if (!cands.length) cands = tones.filter(d => fixedEnd === null || Math.abs(d - fixedEnd) <= (k - 1) * maxStep);
    start = pickWeighted(r, cands, d => {
      if (cur === null) return 1;
      const diff = Math.abs(d - cur);
      return diff === 1 ? 5 : diff === 2 ? 3 : diff === 0 ? 1.5 : 1;
    });
  }
  degs.push(start);
  cur = start;
  let sameRun = 0;

  for (let i = 1; i < k; i++) {
    if (i === k - 1 && fixedEnd !== null) {
      degs.push(fixedEnd);
      cur = fixedEnd;
      break;
    }
    const rem = (k - 1) - i;
    const cands = [0, 1, 2, 3, 4].filter(d =>
      Math.abs(d - cur) <= maxStep &&
      (fixedEnd === null || Math.abs(d - fixedEnd) <= rem * maxStep)
    );
    const next = pickWeighted(r, cands, d => {
      const diff = Math.abs(d - cur);
      let w = diff === 1 ? 5 : diff === 2 ? 3 : diff === 0 ? (sameRun >= 1 ? 0.15 : 1.2) : diff === 3 ? 1.4 : 0.8;
      if (tones.includes(d)) w *= 1.35;
      if (fixedEnd !== null && rem === 1) {
        const toEnd = Math.abs(d - fixedEnd);
        if (toEnd === 1) w *= 3;
        else if (toEnd === 0) w *= 0.25;
      }
      return w;
    });
    sameRun = next === cur ? sameRun + 1 : 0;
    degs.push(next);
    cur = next;
  }

  let ni = 0;
  return rhythm.map(d => d < 0 ? { rest: true, dur: -d } : { rest: false, deg: degs[ni++], dur: d });
}

function toEvents(pairs) {
  return pairs.map(([deg, dur]) => deg === null ? { rest: true, dur } : { rest: false, deg, dur });
}

function formatHand(bars, notes, fingerOf) {
  return bars.map(bar => bar.map(e => {
    if (e.rest) return `r::${e.dur}`;
    const pitch = notes[e.deg], f = fingerOf(e.deg);
    return e.dur === 1 ? `${pitch}:${f}` : `${pitch}:${f}:${e.dur}`;
  }).join(' ')).join(' | ');
}

function make(day, level = 1) {
  const lv = level === 2 || level === 3 ? level : 1;
  const tag = String(day);
  const r = makeRng(hash(`${tag}:${lv}`));

  const keyName = lv === 1 ? 'C' : lv === 2 ? (hash(`${tag}:key2`) % 2 === 0 ? 'G' : 'F') : ['G', 'F', 'D'][hash(`${tag}:key3`) % 3];
  const place = KEYS[keyName];
  const beats = lv === 3 && (hash(`${tag}:meter`) & 1) ? 3 : 4;
  const maxStep = lv === 1 ? 2 : 4;
  const prog = pick(r, PROGS);

  // Pick right-hand rhythms for bars 1-8. Bars 5-6 share rhythm with bars 1-2.
  const rhythms = Array(8);
  if (lv === 1) {
    rhythms[0] = pick(r, L1_4);
    rhythms[1] = pick(r, L1_4);
    rhythms[2] = pick(r, L1_4);
    rhythms[3] = [1, 1, 2]; // may switch to [2, 2] below when smooth
    rhythms[4] = rhythms[0];
    rhythms[5] = rhythms[1];
    rhythms[6] = pick(r, L1_4);
    rhythms[7] = pick(r, L1_4_END);
  } else if (lv === 2) {
    const l2All = [...L2_4_PLAIN, ...L2_4_EIGHTH];
    const forceBar = r() < 0.5 ? 0 : 1;
    rhythms[0] = forceBar === 0 ? pick(r, L2_4_EIGHTH) : pick(r, l2All);
    rhythms[1] = forceBar === 1 ? pick(r, L2_4_EIGHTH) : pick(r, l2All);
    rhythms[2] = pick(r, l2All);
    rhythms[3] = pick(r, L2_4_CAD);
    rhythms[4] = rhythms[0];
    rhythms[5] = rhythms[1];
    rhythms[6] = pick(r, l2All);
    rhythms[7] = pick(r, L2_4_END);
  } else {
    const reg = beats === 3 ? L3_3 : L3_4;
    const cad = beats === 3 ? L3_3_CAD : L3_4_CAD;
    const end = beats === 3 ? L3_3_END : L3_4_END;
    rhythms[0] = pick(r, reg);
    rhythms[1] = pick(r, reg);
    rhythms[2] = pick(r, reg);
    rhythms[3] = pick(r, cad);
    rhythms[4] = rhythms[0];
    rhythms[5] = rhythms[1];
    rhythms[6] = pick(r, reg);
    rhythms[7] = pick(r, end);
  }

  // Generate right-hand melody bar by bar.
  const rightBars = Array(8);
  rightBars[0] = fillBar(rhythms[0], prog[0], null, null, null, maxStep, r);
  const startDeg = rightBars[0][0].deg;
  rightBars[1] = fillBar(rhythms[1], prog[1], lastDegOf(rightBars[0]), null, null, maxStep, r);
  rightBars[2] = fillBar(rhythms[2], prog[2], lastDegOf(rightBars[1]), null, null, maxStep, r);

  // Bar 4 half cadence on degree 2 (1) or 5 (4), reachable smoothly into bar 5's start.
  const cadChoices = [1, 4].filter(d => Math.abs(d - startDeg) <= maxStep);
  const bar4End = pick(r, cadChoices);
  const b3Last = lastDegOf(rightBars[2]);
  if (lv === 1 && r() < 0.4 && CHORD.V.some(s => Math.abs(s - b3Last) <= 2 && Math.abs(s - bar4End) <= 2)) {
    rhythms[3] = [2, 2];
  }
  rightBars[3] = fillBar(rhythms[3], prog[3], b3Last, null, bar4End, maxStep, r);

  // Bars 5-6 relate to bars 1-2: exact bar 1 + varied bar 2, exact bars 1-2, or parallel rhythm & opening.
  const varKind = pick(r, [0, 1, 2]);
  if (varKind === 0) {
    rightBars[4] = rightBars[0].map(e => ({ ...e }));
    rightBars[5] = fillBar(rhythms[5], prog[5], lastDegOf(rightBars[4]), null, null, maxStep, r);
  } else if (varKind === 1) {
    rightBars[4] = rightBars[0].map(e => ({ ...e }));
    rightBars[5] = rightBars[1].map(e => ({ ...e }));
  } else {
    rightBars[4] = fillBar(rhythms[4], prog[4], bar4End, startDeg, null, maxStep, r);
    rightBars[5] = fillBar(rhythms[5], prog[5], lastDegOf(rightBars[4]), null, null, maxStep, r);
  }

  rightBars[6] = fillBar(rhythms[6], prog[6], lastDegOf(rightBars[5]), null, null, maxStep, r);
  rightBars[7] = fillBar(rhythms[7], prog[7], lastDegOf(rightBars[6]), null, 0, maxStep, r);

  // Generate left-hand accompaniment.
  const leftBars = Array(8);
  if (lv === 1) {
    for (let b = 0; b < 8; b++) leftBars[b] = [{ rest: false, deg: ROOT[prog[b]], dur: beats }];
  } else if (lv === 2) {
    for (let b = 0; b < 7; b++) {
      const pair = pick(r, LH2_4[prog[b]]);
      leftBars[b] = [{ rest: false, deg: pair[0], dur: 2 }, { rest: false, deg: pair[1], dur: 2 }];
    }
    leftBars[7] = [{ rest: false, deg: 0, dur: 2 }, { rest: false, deg: 0, dur: 2 }];
  } else {
    const bank = beats === 3 ? LH3_3 : LH3_4;
    const endBank = beats === 3 ? LH3_3_END : LH3_4_END;
    for (let b = 0; b < 7; b++) leftBars[b] = toEvents(pick(r, bank[prog[b]]));
    if (varKind !== 2) leftBars[4] = leftBars[0].map(e => ({ ...e }));
    leftBars[7] = toEvents(pick(r, endBank));

    // Ensure D major always contains F# (degree 2) so key detection is unambiguous.
    const hasDeg2 = [...rightBars, ...leftBars].some(bar => bar.some(e => !e.rest && e.deg === 2));
    if (!hasDeg2) leftBars[0] = toEvents(bank.I[0]);

    // Ensure Level 3 always includes at least one rest.
    const hasRest = [...rightBars, ...leftBars].some(bar => bar.some(e => e.rest));
    if (!hasRest) leftBars[3] = toEvents(beats === 3 ? [[4, 1], [1, 1], [null, 1]] : [[4, 1], [1, 1], [4, 1], [null, 1]]);
  }

  return {
    right: formatHand(rightBars, place.right, d => d + 1),
    left: formatHand(leftBars, place.left, d => 5 - d),
    meter: [[1, beats]],
    bars: 8,
  };
}

globalThis.SightLine = { make };
}
