// Song and lesson rules. No drawing or sound in here, so it can be tested on its own.
{
const BAR = 4, PART_BARS = 4;
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const POS = [0, 0.5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6]; // in white-key widths
const FINGERS = ['', 'thumb', 'index finger', 'middle finger', 'ring finger', 'little finger'];
const STAGES = ['right', 'left', 'both'], MODES = ['step', 'loop'];
const HANDS = ['right', 'left'];

const midi = s => {
  const m = /^([A-G])(#{0,2}|b)(-?\d)$/.exec(s);
  if (!m) throw new Error(`Unknown pitch "${s}"`);
  return 12 * (+m[3] + 1) + SEMI[m[1]] + (m[2] === 'b' ? -1 : m[2].length);
};
const isBlack = m => POS[m % 12] % 1 !== 0;
const keyPos = m => 7 * Math.floor(m / 12) + POS[m % 12];
const letter = m => Names.note(NAMES[m % 12]); // as the learner calls it

/* ---------- key and note names ---------- */
const WHITES = [0, 2, 4, 5, 7, 9, 11], ORDER = [5, 0, 7, 2, 9, 4, 11], LETTERS = { 0: 'C', 2: 'D', 4: 'E', 5: 'F', 7: 'G', 9: 'A', 11: 'B' }, mod = n => ((n % 12) + 12) % 12;
const scale = f => new Map(WHITES.map(w => { const i = ORDER.indexOf(w), alter = f > 0 ? +(i < f) : f < 0 ? -(6 - i < -f) : 0; return [mod(w + alter), [LETTERS[w], alter]]; }));
// The key signature with the fewest odd notes; a close call goes to the key whose home note ends the song, then to fewer signs.
function keyOf(notes) {
  if (!notes.length) return 0; const count = Array(12).fill(0); for (const n of notes) count[n.midi % 12]++;
  const end = Math.max(...notes.map(n => n.t)), lefts = notes.filter(n => n.t > end - 4 && n.hand === 'left'), final = Math.max(...lefts.map(n => n.t)), low = lefts.length ? lefts.filter(n => n.t === final).reduce((a, b) => b.midi < a.midi ? b : a) : notes.at(-1); // the bass note of the last chord
  let best = 0, least = Infinity;
  for (const f of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) { const s = scale(f), home = mod(f * 7), odd = count.reduce((t, c, pc) => t + (s.has(pc) ? 0 : c), 0) / notes.length + Math.abs(f) * 0.004 - (low.midi % 12 === home || low.midi % 12 === mod(home + 9) ? 0.03 : 0); if (odd < least - 1e-6) { least = odd; best = f; } }
  return best;
}
function spell(midi, f, names) {
  const pc = midi % 12, lead = mod(f * 7 + 8); // the raised note just below the home note of the minor key
  const [step, alter] = names.get(pc) || (LETTERS[pc] ? [LETTERS[pc], 0] : f >= 0 || pc === lead ? [LETTERS[pc - 1], 1] : [LETTERS[pc + 1], -1]);
  const natural = midi - alter; return { step, alter, octave: Math.floor(natural / 12) - 1 };
}
const SIGNS = { '-2': '♭♭', '-1': '♭', 0: '', 1: '♯', 2: '♯♯' };
// Gives every note its written name: from the key, or as typed when the song names its key itself (an exercise about sharps and flats).
function nameNotes(notes, key, typed) {
  const names = scale(key); for (const n of notes) { n.spell = typed && n.typed || spell(n.midi, key, names); n.name = n.spell.step + SIGNS[n.spell.alter]; }
}

// Settings that change at a bar are written [[bar, value], …], counting bars from 1.
const valueAt = (list, bar) => list.filter(x => x[0] <= bar).pop()[1];

// Notes are pitch:fingers:beats, with + inside a chord. "2~6" fills 2 beats of the bar but sounds for 6 (a tie).
// "r::2" is a rest. "&" starts a second line of notes in the same bar and hand.
function parseHand(text, hand, song, starts) {
  const notes = [];
  text.split('|').forEach((bar, b) => {
    const size = valueAt(song.meter, b + 1);
    for (const line of bar.split('&')) {
      let t = 0;
      for (const tok of line.trim().split(/\s+/)) {
        const [pitches, fingers = '', beats = '1'] = tok.split(':'), [d, sounds = d] = beats.split('~').map(Number), fs = fingers.split('+');
        if (pitches !== 'r') pitches.split('+').forEach((p, i) => notes.push({ hand, midi: midi(p), typed: { step: p[0], alter: p[1] === 'b' ? -1 : p.split('#').length - 1, octave: +/-?\d$/.exec(p)[0] }, finger: +fs[i], t: starts[b] + t, d: sounds, bar: b + 1 }));
        t += d;
      }
      if (Math.abs(t - size) > 1e-6) throw new Error(`${song.title}: ${hand} hand, bar ${b + 1} has ${t} beats, not ${size}`);
    }
  });
  return notes.sort((a, b) => a.t - b.t);
}

function compile(raw) {
  const song = { meter: [[1, BAR]], tempo: [[1, raw.bpm]], ...raw };
  const bars = raw.notes ? raw.bars : Math.max(song.right.split('|').length, song.left.split('|').length); // imported songs bring a list of notes instead of text
  const starts = [0]; for (let b = 1; b <= bars; b++) starts.push(starts[b - 1] + valueAt(song.meter, b)); // beat where each bar begins
  // both ends on one grid, so a note never seems held when its key is played again
  const mine = hand => raw.notes ? raw.notes.map((n, id) => { const t = Math.round((starts[n.bar - 1] + n.t) * 960) / 960; return { ...n, id: n.id ?? id, t, d: n.d > 1 / 480 ? Math.round((starts[n.bar - 1] + n.t + n.d) * 960) / 960 - t : n.d }; }).filter(n => n.hand === hand).sort((a, b) => a.t - b.t) : parseHand(song[hand], hand, song, starts);
  const right = mine('right'), left = mine('left'), all = [...right, ...left].sort((a, b) => a.t - b.t);
  all.forEach((n, i) => { n.id ??= i; }); // so the sheet music and the note checker mean the same note
  const key = raw.key ?? keyOf(all); nameNotes(all, key, raw.key !== undefined || raw.imported);
  // Pedal: as marked, or once a bar, or (with no marks) a fresh pedal whenever the left hand plays, which is where harmony changes.
  // For uploads that is only a suggestion, so it changes at most once a beat, and once a bar when there is no left hand.
  const marked = Array.isArray(song.pedal) && (song.pedal.length > 0 || !song.imported) || song.dry && song.pedal !== 'bar', guessed = !!song.imported && !marked, everyBar = starts.slice(0, -1).map((t, i) => [t, starts[i + 1]]);
  const lefts = [...new Set(left.map(n => n.t))].reduce((l, t) => { if (!guessed || !l.length || t - l.at(-1) > 1 - 1e-6) l.push(t); return l; }, []);
  const pedal = marked ? (song.pedal || []).map(([b0, t0, b1, t1]) => [starts[b0 - 1] + t0, starts[b1 - 1] + t1])
    : song.pedal === 'bar' || guessed && !lefts.length ? everyBar : lefts.map((t, i) => [t, lefts[i + 1] ?? starts[bars]]);
  for (const n of all) { const p = pedal.find(([a, b]) => n.t >= a && n.t < b); n.ring = Math.max(n.d, p ? p[1] - n.t : 0); }
  const cut = (index, b0, b1) => { // bars b0 up to, not including, b1
    const t0 = starts[b0 - 1], when = ([b, , t = 0]) => starts[b - 1] + t, tempo = song.tempo.filter((s, i, l) => when(s) < starts[b1 - 1] && (l[i + 1] ? when(l[i + 1]) : Infinity) > t0).map(s => [Math.max(0, when(s) - t0), 60 / s[1]]);
    const end = starts[b1 - 1] - t0;
    return { index, from: b0, tempo, beats: end, pulses: starts.slice(b0 - 1, b1 - 1).map((_, i) => song.pulse ? valueAt(song.pulse, b0 + i) : 1), pickup: b0 === 1 && bars > 1 && raw.pickup !== false && starts[1] < starts[2] - starts[1], pedal: pedal.map(([a, b]) => [Math.max(0, a - t0), Math.min(end, b - t0)]).filter(([a, b]) => a < b), bars: starts.slice(b0 - 1, b1 - 1).map(t => t - t0), notes: all.filter(n => n.bar >= b0 && n.bar < b1).map(n => ({ ...n, t: n.t - t0 })) };
  };
  const from = song.starts || Array.from({ length: Math.ceil(bars / PART_BARS) }, (_, i) => 1 + i * PART_BARS);
  for (const n of all) n.part = from.findLastIndex(b => b <= n.bar);
  const parts = from.map((b, i) => cut(i, b, from[i + 1] || bars + 1));
  const made = { ...song, key, guessed, right: { bars }, left: { bars }, count: bars, parts, whole: cut(parts.length, 1, bars + 1), cut: (b0, b1) => cut(-1, b0, b1) }; // cut: bars b0 up to, not including, b1
  // The title and the words about it follow the learner's note names, but never a title they typed. named: the title as written.
  if (!raw.own && (!raw.imported || raw.copied)) Object.defineProperties(made, { title: { enumerable: true, configurable: true, get: () => Names.say(song.title) }, about: { enumerable: true, get: () => Names.say(song.about) } }); made.named = song.title;
  made.level = level(made); return made;
}

// The tempo can change inside a part, so beats and seconds are converted piece by piece. Beat 0 is second 0.
function secondsAt(part, beat) {
  let s = 0; const q = part.tempo;
  for (let i = 0; i < q.length; i++) { const end = q[i + 1]?.[0] ?? Infinity; if (beat <= end) return s + (beat - q[i][0]) * q[i][1]; s += (end - q[i][0]) * q[i][1]; }
}
function beatAt(part, sec) {
  let s = 0; const q = part.tempo;
  for (let i = 0; i < q.length; i++) { const len = ((q[i + 1]?.[0] ?? Infinity) - q[i][0]) * q[i][1]; if (sec <= s + len) return q[i][0] + (sec - s) / q[i][1]; s += len; }
}

// BPM is what the learner sees; speed is how many times the written tempo that is.
const written = (part, beat) => 60 / part.tempo.filter(([b]) => b <= Math.max(0, beat) + 1e-6).pop()[1];
const percent = speed => `${Math.round(speed * 100)}%`;
function lengthText(song) { const s = Math.round(secondsAt(song.whole, song.whole.beats)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
const bpmAt = (part, beat, speed) => Math.round(written(part, beat) * speed);
const speedFor = (part, beat, bpm) => Number.isFinite(bpm) ? Math.max(20, Math.min(300, bpm)) / written(part, beat) : 1;

const pedalSpan = (part, t) => part.pedal.find(([a, b]) => t >= a - 1e-6 && t < b - 1e-6);
function pedalText(part, t) {
  const s = pedalSpan(part, t); if (!s) return 'Pedal: up.';
  if (t > s[0] + 1e-6) return 'Pedal: keep it down.';
  return part.pedal.some(([, b]) => Math.abs(b - s[0]) < 1e-6) ? 'Pedal: lift, then press again.' : 'Pedal: press down.';
}

// Metronome clicks: a count of one bar (two short ones), then every beat, with a stronger first beat in each bar.
const inBar = part => { const i = part.pickup && part.bars.length > 1 ? 1 : 0; return Math.max(1, Math.round(((part.bars[i + 1] ?? part.beats) - part.bars[i]) / part.pulses[i])); };
const counts = part => { const n = inBar(part); return n < 3 ? (n === 1 ? 4 : n * 2) : n; };
const countIn = part => counts(part) * part.pulses[0];
function clicks(part) {
  const p = part.pulses[0], n = counts(part), out = Array.from({ length: n }, (_, k) => ({ t: (k - n) * p, strong: !k }));
  part.bars.forEach((b, i) => { const end = part.bars[i + 1] ?? part.beats, step = part.pulses[i]; for (let k = 0; b + k * step < end - 1e-6; k++) out.push({ t: b + k * step, strong: !k && !(part.pickup && !i) }); });
  return out;
}

const inStage = (n, stage) => stage === 'both' || n.hand === stage;
function steps(part, stage) {
  const ns = stage === 'both' ? part.notes : part.notes.filter(n => n.hand === stage);
  const out = [], last = {}, active = [];
  for (let i = 0; i < ns.length; ) {
    const t = ns[i].t, notes = [];
    while (i < ns.length && ns[i].t === t) notes.push(ns[i++]);
    let w = 0;
    for (let j = 0; j < active.length; j++) if (active[j].t + active[j].d > t + 1e-6) active[w++] = active[j];
    active.length = w;
    const held = active.slice(), moves = [];
    let cross = false;
    for (const hand of HANDS) {
      if (stage !== 'both' && stage !== hand) continue;
      const mine = stage === 'both' ? notes.filter(n => n.hand === hand) : notes; if (!mine.length) continue;
      const m = last[hand] ? moveBetween(last[hand], mine) : null; last[hand] = mine;
      if (m) { moves.push(m.text); cross ||= m.cross; }
    }
    out.push({ t, notes, held, move: moves.length === 2 && moves.every(m => m.startsWith('Open')) ? 'Open both hands a little wider.' : moves.join(' '), cross });
    for (const n of notes) if (n.d > 1e-6) active.push(n);
  }
  return out;
}
// The step sounding at a moment: the last one that has started, or -1 before the first.
const stepAt = (steps, t) => steps.findLastIndex(s => s.t <= t + 1e-6);

// Easy, Medium or Hard, worked out from the notes: how fast it gets, how full the chords are, how often a hand jumps, black keys, and how many different keys.
function level(song) {
  const w = song.whole, at = steps(w, 'both').map(s => secondsAt(w, s.t)); if (!at.length) return 'Easy';
  let busy = 0, moves = 0, jumps = 0, chords = 0; for (let i = 0, j = 0; i < at.length; i++) { while (j < at.length && at[j] < at[i] + 4) j++; busy = Math.max(busy, (j - i) / 4); }
  for (const h of HANDS) { const s = steps(w, h); chords += s.length; for (let i = 1; i < s.length; i++) { moves++; if (Math.abs(anchor(s[i].notes) - anchor(s[i - 1].notes)) > 2) jumps++; } }
  const score = busy / 2 + (w.notes.length / chords - 1) * 2.5 + (moves ? jumps / moves : 0) * 5 + w.notes.filter(n => isBlack(n.midi)).length / w.notes.length * 2 + new Set(w.notes.map(n => n.midi)).size / 25;
  return score < 3 ? 'Easy' : score < 6.5 ? 'Medium' : 'Hard';
}
const LEVELS = ['Easy', 'Medium', 'Hard'];

/* ---------- finger rules (see fingering/FINGERING.md) ---------- */
const side = hand => hand === 'right' ? 1 : -1; // the left hand is the mirror image
// Outward = towards the little finger. A turn is when keys go one way and fingers the other.
function turn(a, b) {
  const keys = (b.midi - a.midi) * side(b.hand), fingers = b.finger - a.finger;
  if (keys > 0 && fingers < 0) return b.finger === 1 ? 'under' : 'over';   // thumb passes under, or (never) one finger climbs over another
  if (keys < 0 && fingers > 0) return a.finger === 1 ? 'cross' : 'back';   // a finger passes over the thumb, or (never) under another
  return '';
}
function moveBetween(prev, notes) {
  const hand = notes[0].hand;
  if (prev.length === 1 && notes.length === 1) {
    const [a] = prev, [b] = notes, near = Math.abs(keyPos(b.midi) - keyPos(a.midi)) <= 4 && a.finger !== 5 && b.finger !== 5, t = turn(a, b), go = Math.round(anchor([b]) - anchor([a])), far = Math.abs(go); // go: how many keys the hand itself moves; a turn further than that is a move of the hand
    if (t === 'under' && near) return { cross: true, text: `Tuck your ${hand} thumb under.` };
    if (t === 'cross' && near) return { cross: true, text: `Cross ${hand} finger ${b.finger} over your thumb.` };
    const keys = Math.round(keyPos(b.midi) - keyPos(a.midi)), gap = Math.abs(keys), f = Math.abs(b.finger - a.finger);
    if (gap && t && far || gap - f > 3) return { text: `Move your ${hand} hand ${far === 1 ? 'one key' : far + ' keys'} to the ${go > 0 ? 'right' : 'left'}.` };
    if (!f && gap) return { text: `Slide your ${hand} hand ${gap === 1 ? 'one key' : gap + ' keys'} to the ${keys > 0 ? 'right' : 'left'}.` };
    if (gap > f) return { text: `Open your ${hand} hand a little wider.` };
    return null;
  }
  const reach = ns => Math.max(...ns.map(n => keyPos(n.midi))) - Math.min(...ns.map(n => keyPos(n.midi)));
  return notes.length > 1 && reach(notes) > Math.max(4, reach(prev)) ? { text: `Open your ${hand} hand a little wider.` } : null;
}
// Problems a teacher would mark. A long note or the end of a part counts as a pause, where the hand may move freely.
function check(song) {
  const out = [];
  for (const hand of HANDS) {
    const all = song.whole.notes.filter(n => n.hand === hand), chords = [...new Set(all.map(n => n.t))].map(t => all.filter(n => n.t === t));
    chords.forEach((c, i) => {
      const at = `${hand} hand, bar ${c[0].bar}`, ms = c.map(n => n.midi);
      if (Math.max(...ms) - Math.min(...ms) > 12) out.push(`${at}: wider than an octave`);
      if (new Set(c.map(n => n.finger)).size < c.length) out.push(`${at}: one finger on two keys`);
      if (c.length === 1 && c[0].finger === 1 && isBlack(c[0].midi)) out.push(`${at}: thumb on a black key`);
      const p = chords[i - 1]; if (!p || p.length > 1 || c.length > 1) return;
      const [a] = p, [b] = c, pause = a.d >= 2 || a.part !== b.part, t = turn(a, b);
      if (pause) return;
      if (t === 'under' && a.finger === 5) out.push(`${at}: thumb under 5`);
      else if (t === 'over' || t === 'back') out.push(`${at}: ${b.finger} crosses ${a.finger}`);
      else if (t === 'cross' && b.finger === 5) out.push(`${at}: 5 crosses the thumb`);
      if (a.finger === b.finger && a.midi !== b.midi) out.push(`${at}: same finger on two notes in a row`);
    });
  }
  return out;
}

// Where finger 3 sits (in white keys) so that these notes fall under their fingers.
function anchor(notes) {
  const sum = notes.reduce((s, n) => s + keyPos(n.midi) - (n.finger - 3) * (n.hand === 'right' ? 1 : -1), 0);
  return sum / notes.length;
}

const keyName = (m, name = letter(m)) => (name = Names.note(name), m === 60) ? `middle ${letter(60)}` : m < 36 ? `deepest ${name}` : m < 48 ? `very low ${name}` : m < 60 ? `low ${name}` : m < 72 ? name : m < 84 ? `high ${name}` : `very high ${name}`;
// A length in plain words. Anything else is its nearest everyday fraction, so groups of three read ⅓, never 0.3333.
const PARTS = [[0, ''], [1 / 8, '⅛'], [1 / 6, '⅙'], [1 / 5, '⅕'], [1 / 4, '¼'], [1 / 3, '⅓'], [3 / 8, '⅜'], [2 / 5, '⅖'], [1 / 2, '½'], [3 / 5, '⅗'], [5 / 8, '⅝'], [2 / 3, '⅔'], [3 / 4, '¾'], [4 / 5, '⅘'], [5 / 6, '⅚'], [7 / 8, '⅞'], [1, '']];
const WORDS = { '¼': 'a quarter of a beat', '½': 'half a beat', '¾': 'three quarters of a beat', '1½': 'one and a half beats' };
function shortBeats(d) {
  if (d < 0.15) return 'just a moment';
  const whole = Math.floor(d + 1e-6), rest = d - whole, [part, sign] = PARTS.reduce((a, b) => Math.abs(b[0] - rest) < Math.abs(a[0] - rest) ? b : a), n = whole + (part === 1 ? 1 : 0);
  return `${n || ''}${sign} ${d <= 1 || n === 1 && !sign ? 'beat' : 'beats'}`;
}
const beats = d => { const s = shortBeats(d); return WORDS[s.replace(/ beats?$/, '')] || s; };
const cap = s => s[0].toUpperCase() + s.slice(1);

function describe(step) {
  const groups = HANDS.map(h => step.notes.filter(n => n.hand === h)).filter(g => g.length);
  const say = g => g.length > 2 ? `${g[0].hand} fingers ${g.map(n => n.finger).join(', ')} on ${g.map(n => keyName(n.midi, n.name)).join(', ')}` : `${g[0].hand} ` + g.map(n => `${FINGERS[n.finger]} (${n.finger}) on ${keyName(n.midi, n.name)}`).join(' with ');
  let s = (step.move ? step.move + ' ' : '') + cap(groups.map(say).join(' and ')) + '. ';
  s += groups.length > 1 && beats(groups[0][0].d) !== beats(groups[1][0].d)
    ? `Hold right for ${beats(groups[0][0].d)}, left for ${beats(groups[1][0].d).replace(/^(\d+) beats?$/, '$1')}.`
    : `Hold for ${beats(groups[0][0].d)}.`;
  if (step.held.length) s += ` Keep the ${step.held[0].hand} hand down.`;
  return s;
}

// The same in a few words, for a phone: one entry for each hand, left first, as the hands lie. { hand, fingers, hold }, or { hand, fingers: [], hold: '' } to keep it down.
function brief(step) {
  return ['left', 'right'].flatMap(hand => { const ns = step.notes.filter(n => n.hand === hand); return ns.length ? [{ hand, fingers: ns.map(n => n.finger), hold: shortBeats(ns[0].d) }] : step.held.some(n => n.hand === hand) ? [{ hand, fingers: [], hold: '' }] : []; });
}

const whiteAt = pos => 12 * Math.floor(pos / 7) + [0, 2, 4, 5, 7, 9, 11][((pos % 7) + 7) % 7];
function placeText(part, stage) {
  const there = handsIn(part); if (!there.length) return 'Nothing to play here. Rest your hands.'; if (stage === 'both' && there.length === 1 || stage !== 'both' && !there.includes(stage)) stage = there[0];
  const one = hand => {
    const a = Math.round(anchor([part.notes.find(n => n.hand === hand)]));
    const lo = whiteAt(a - 2), hi = whiteAt(a + 2);
    const nm = m => m < 60 && m > 52 && m !== 59 ? `the ${letter(m)} below middle ${letter(60)}` : keyName(m);
    return hand === 'right' ? `thumb (1) on ${nm(lo)}, little finger (5) on ${nm(hi)}` : `little finger (5) on ${nm(lo)}, thumb (1) on ${nm(hi)}`;
  };
  const first = HANDS.filter(h => stage === 'both' || h === stage).map(h => steps(part, h)[0].notes);
  if (first.flat().some(n => isBlack(n.midi)) || first.some(ns => ns.length > 1)) // the hand can't start on five white keys
    return `Get your ${stage === 'both' ? 'hands' : stage + ' hand'} ready: ${first.map(ns => (stage === 'both' ? ns[0].hand + ' ' : '') + (ns.length > 2 ? `fingers ${ns.map(n => n.finger).join(', ')} on ${ns.map(n => keyName(n.midi)).join(', ')}` : ns.map(n => `${FINGERS[n.finger]} (${n.finger}) on ${keyName(n.midi)}`).join(', '))).join(', and ')}.`;
  if (stage === 'both') return `Rest both hands on the keys. Right: ${one('right')}. Left: ${one('left')}.`;
  return `Rest your ${stage} hand on five white keys in a row: ${one(stage)}.`;
}

// The hands that play in a part, and so the stages worth offering.
const handsIn = part => HANDS.filter(h => part.notes.some(n => n.hand === h));
const stagesIn = part => { const h = handsIn(part); return h.length === 2 ? STAGES : h.length ? h : ['both']; };
function next({ part, stage, mode }, song) {
  const count = song.parts.length, here = song.parts[part] || song.whole, now = stagesIn(here); if (mode === 'step' && handsIn(here).length) return { part, stage, mode: 'loop' };
  const later = now[now.indexOf(stage) + 1];
  if (part < count && later) return { part, stage: later, mode: 'step' };
  if (part + 1 < count) return { part: part + 1, stage: stagesIn(song.parts[part + 1])[0], mode: 'step' };
  return part < count && count > 1 ? { part: count, stage: stagesIn(song.whole).at(-1), mode: 'loop' } : null; // finish with the whole song, unless its one part was already all of it
}

// Progress: { songs: { id: { "0:right:step": 1, … } }, at: { id: {part, stage, mode} }, mute, hand, pedal, speeds: { id: times the written tempo }, speed (the default) }
// wait: stay on a note until it is played right. phones: headphones on, so the app may sound while the microphone listens.
// sheet: sheet music in a lesson, 'off', 'with' the hands or 'only'.
// paint: the colour of the hands (js/colours.js), and before: what it was before colour-blind mode. look: 'device', 'light' or 'dark'. safe: colour-blind mode. vol: how loud each kind of sound is, 0 to 1. at[id].bars: a run of bars being looped.
const HANDTYPES = ['large', 'small', 'older', 'young', ...['female', 'male'].flatMap(s => ['small', 'large', 'extra-large'].map(z => `${s}-${z}`))]; // js/hand-types.js
const VOLUMES = { piano: 1, click: 0.6, music: 0.5 };
// titles: the learner's own names for songs that come with the app, by song id. hidden: songs they deleted from the list. likes: hearts by song id. wait: pause until the right notes are played. stars: 1 to 3 by song id. days: seconds practised by date. goal: practice days a week.
// remind: weekdays (0 is Sunday) and a time for the calendar event. course: 'done' or 'skipped' by lesson id.
const some = (o, fits) => Object.fromEntries(Object.entries(obj(o)).filter(([k, v]) => fits(v, k)));
const obj = o => o && typeof o === 'object' && !Array.isArray(o) ? o : {};
const safeKeys = (k, v) => k in Object.prototype ? undefined : v; // names such as __proto__ from a damaged file would change every object
function loadProgress(text) {
  let p; try { p = JSON.parse(text, safeKeys); } catch { p = null; }
  p = obj(p);
  const songs = {};
  for (const [id, v] of Object.entries(obj(p.songs))) songs[id] = obj(v);
  const at = obj(p.at), last = typeof p.last === 'string' ? p.last : p.last ? '' : Object.keys(at).pop() || '';
  return { songs, at, last, click: p.click === true, mute: p.mute === true, words: p.words !== false, names: p.names === 'do' ? 'do' : 'abc', lang: typeof p.lang === 'string' ? p.lang : '', welcome: p.welcome === true, about: some(p.about, v => typeof v === 'string' || Array.isArray(v) && v.every(x => typeof x === 'string')), hand: HANDTYPES.includes(p.hand) ? p.hand : 'large', pedal: p.pedal === true, speed: [0.25, 0.5, 0.75, 1].includes(p.speed) ? p.speed : 0.5,
    paint: typeof p.paint === 'string' ? p.paint : 'tone-4', before: typeof p.before === 'string' ? p.before : 'tone-4',
    titles: some(p.titles, v => typeof v === 'string' && v.trim() && v.length <= 80), hidden: some(p.hidden, v => v === 1),
    likes: some(p.likes, v => v === 1), backing: p.backing === true, goals: some(p.goals, (v, k) => /^\d{4}-\d\d-\d\d$/.test(k) && Number.isInteger(v) && v >= 1 && v <= 7), wait: p.wait !== false, stars: some(p.stars, v => [1, 2, 3].includes(v)), days: some(p.days, (v, k) => /^\d{4}-\d\d-\d\d$/.test(k) && Number.isFinite(v) && v > 0), goal: Number.isInteger(p.goal) && p.goal >= 1 && p.goal <= 7 ? p.goal : 3,
    remind: { days: Array.isArray(p.remind?.days) ? p.remind.days.filter(d => Number.isInteger(d) && d >= 0 && d <= 6) : [], time: /^([01]\d|2[0-3]):[0-5]\d$/.test(p.remind?.time) ? p.remind.time : '18:00' }, course: some(p.course, v => v === 'done' || v === 'skipped'),
    phones: p.phones === true, rest: p.rest !== false, slips: some(p.slips, v => v === obj(v)), recall: some(p.recall, v => v === obj(v)), ready: some(p.ready, v => v === obj(v)), ear: { ...obj(p.ear) }, fit: some(p.fit, v => v === 1), climb: Number.isFinite(p.climb) && p.climb >= 0.05 && p.climb <= 0.75 ? p.climb : 0, fade: p.fade === true, known: some(p.known, v => v === obj(v)), sheet: p.sheet === 'only' ? 'only' : 'with', letters: p.letters !== false, look: ['light', 'dark'].includes(p.look) ? p.look : 'device', safe: p.safe === true, vol: Object.fromEntries(Object.entries(VOLUMES).map(([k, v]) => { const x = obj(p.vol)[k]; return [k, Number.isFinite(x) && x >= 0 && x <= 1 ? x : v]; })),
    speeds: Object.fromEntries(Object.entries(obj(p.speeds)).filter(([, v]) => Number.isFinite(v) && v > 0 && v < 20)) };
}
// Where the learner stopped in a song, or its beginning if that place no longer exists.
function placeIn(p, song) {
  const a = obj(p.at[song.id]), n = song.parts.length; if (!(Number.isInteger(a.part) && a.part >= 0 && a.part <= n && STAGES.includes(a.stage) && MODES.includes(a.mode))) return song.demo ? { part: n > 1 ? n : 0, stage: 'both', mode: 'step' } : { part: 0, stage: stagesIn(song.parts[0])[0], mode: 'step' };
  const at = { part: n > 1 ? a.part : 0, stage: a.stage, mode: a.mode }, [b0, b1] = Array.isArray(a.bars) ? a.bars : []; return Number.isInteger(b0) && Number.isInteger(b1) && b0 >= 1 && b1 >= b0 && b1 <= song.count ? { ...at, bars: [b0, b1] } : at;
}
const speedOf = (p, song) => p.speeds[song.id] ?? (song.demo ? 1 : p.speed);
function resumeText(p, song) {
  const at = placeIn(p, song), n = song.parts.length, part = at.bars ? song.cut(at.bars[0], at.bars[1] + 1) : song.parts[at.part] || song.whole;
  const where = at.bars ? at.bars[0] === at.bars[1] ? `Bar ${at.bars[0]}` : `Bars ${at.bars[0]} to ${at.bars[1]}` : at.part >= n ? 'Whole song' : `Part ${at.part + 1} of ${n}`;
  return `${where}, ${at.stage === 'both' ? 'both hands' : at.stage + ' hand'}, ${bpmAt(part, 0, speedOf(p, song))} BPM`;
}
const code = at => `${at.part}:${at.stage}:${at.mode}`;
const mark = (p, id, at) => { (p.songs[id] ||= {})[code(at)] = 1; };
const isDone = (p, id, at) => !!p.songs[id]?.[code(at)];
// A part is learned once its last stage has been looped: both hands, or the only hand that plays. A silent part has nothing to learn.
// Stars also prove it: they are only for the whole song, checked while the app listened. Just letting the whole song play proves nothing.
const partDone = (p, song, part) => { const q = song.parts[part] || song.whole; return !handsIn(q).length || !!p.stars?.[song.id] || isDone(p, song.id, { part, stage: stagesIn(q).at(-1), mode: 'loop' }) || song.parts.length === 1 && isDone(p, song.id, { part: 1, stage: stagesIn(q).at(-1), mode: 'loop' }); };
const partsDone = (p, song) => { const done = song.parts.filter((_, i) => partDone(p, song, i)); return done.some(q => handsIn(q).length) ? done.length : 0; }; // silent parts alone are not a start

globalThis.Lesson = { clicks, countIn, counts, keyOf, spell, scale, LEVELS, level, midi, isBlack, keyPos, letter, compile, secondsAt, beatAt, bpmAt, speedFor, percent, lengthText, pedalSpan, pedalText, steps, stepAt, handsIn, stagesIn, check, inStage, anchor, whiteAt, describe, brief, placeText, next, loadProgress, placeIn, speedOf, resumeText, mark, isDone, partDone, partsDone, STAGES, MODES, HANDS, FINGERS };
}
