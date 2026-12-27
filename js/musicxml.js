// Turns a MusicXML file (.musicxml, .xml or compressed .mxl) into a song the lesson can compile.
// Repeats are played once, and small grace notes are left out; both are reported in "warnings", never silently.
{
const { midi: toMidi } = Lesson;
const say = { not: 'This is not a MusicXML file. Export the song as MusicXML from your notation app, then try again.', empty: 'This MusicXML file has no notes in it.' };

// A small XML reader: enough for MusicXML, and the same in the browser and in tests.
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const text = s => s.replace(/&(#x?[\da-f]+|\w+);/gi, (m, e) => { if (e[0] !== '#') return ENT[e] ?? m; const c = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1); return c <= 0x10ffff ? String.fromCodePoint(c) : m; });
function xml(src) {
  const root = { name: '', at: {}, kids: [], text: '' }, stack = [root];
  src = src.replace(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>/g, (m, s) => s === undefined ? '' : s.replace(/&/g, '&amp;').replace(/</g, '&lt;')).replace(/<!DOCTYPE[^>[]*(\[[\s\S]*?\])?[^>]*>/i, '');
  for (const m of src.matchAll(/<(\/?)([\w:.-]+)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)/g)) {
    const top = stack[stack.length - 1];
    if (m[5]) { top.text += text(m[5]); continue; }
    if (m[1]) { if (stack.length > 1) stack.pop(); continue; }
    const e = { name: m[2], at: {}, kids: [], text: '' }; for (const a of m[3].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) e.at[a[1]] = text(a[2] ?? a[3]);
    top.kids.push(e); if (!m[4]) stack.push(e);
  }
  root.cut = stack.length > 1; return root; // cut: the end of the file is missing
}
const one = (e, name) => e?.kids.find(k => k.name === name), all = (e, name) => e ? e.kids.filter(k => k.name === name) : [];
const val = (e, ...names) => { for (const n of names) e = one(e, n); return e?.text.trim() || ''; };
const deep = (e, name) => e.kids.flatMap(k => k.name === name ? [k] : deep(k, name));
const grid = t => Math.round(t * 960) / 960; // the same moment in both hands must be the same number

// Which staves the two hands read: a piano part if there is one, otherwise the first one or two parts.
function pick(score, warnings) {
  const names = Object.fromEntries(all(one(score, 'part-list'), 'score-part').map(p => [p.at.id, val(p, 'part-name')]));
  const parts = all(score, 'part').map(p => ({ p, name: names[p.at.id] || '', staves: Math.max(1, ...deep(p, 'staves').map(s => +s.text || 1)) }));
  if (!parts.length) throw new Error(say.not);
  const tuned = parts.filter(x => deep(x.p, 'pitch').length); if (!tuned.length) throw new Error(say.empty); // drums have no pitches
  const piano = tuned.find(p => p.staves > 1 && /piano|klavier|keyboard/i.test(p.name)) || tuned.find(p => p.staves > 1);
  if (piano) { if (parts.length > 1) warnings.push(`Only the piano part is used. Left out: ${parts.filter(p => p !== piano).map(p => p.name || 'another part').join(', ')}.`); return [{ part: piano.p }]; }
  const keys = tuned.filter(p => /piano|klavier|keyboard/i.test(p.name)), two = keys.length === 2 ? keys : tuned.slice(-2); // in songs with a singer, the piano is at the bottom
  if (parts.length > two.length) warnings.push(`This file has ${parts.length} separate parts. ${two.length === 1 ? 'Only the one with notes for a piano is' : `Only ${keys.length === 2 ? 'the two piano parts' : 'the bottom two with notes for a piano'} are`} used.`);
  return two.map((p, i) => ({ part: p.p, hand: i ? 'left' : 'right' }));
}

function parse(src) {
  const doc = xml(String(src)), score = one(doc, 'score-partwise'), warnings = [];
  if (!score) throw new Error(one(doc, 'score-timewise') ? 'This is a less common kind of MusicXML (timewise). Export it again as "partwise" MusicXML.' : say.not);
  if (doc.cut) throw new Error('This file is damaged or was not saved fully: its end is missing. Export it again, then add it once more.');
  const title = val(score, 'work', 'work-title') || val(score, 'movement-title') || all(score, 'credit').map(c => val(c, 'credit-words')).find(Boolean) || 'Untitled song';
  const by = all(one(score, 'identification'), 'creator').sort((a, b) => (b.at.type === 'composer') - (a.at.type === 'composer'))[0]?.text.trim() || '';
  const staves = pick(score, warnings), notes = [], pedalMarks = [], tempos = [], keys = new Set(); let first = 4, pickup = false, full = false; let graces = 0, repeats = 0, skipped = new Set(), bars = [], pulse = [];
  staves.forEach(({ part, hand: fixed }, pi) => {
    let div = 1, size = 4, open = {}, ending = null, bar = 0, written = 4, shift = 0;
    const measures = all(part, 'measure'), endings = measures.map(m => { // which ending each measure is in; only the last one is played
      const start = deep(m, 'ending').find(e => e.at.type === 'start'), stop = deep(m, 'ending').find(e => e.at.type !== 'start'); if (start) ending = start.at.number; const now = ending; if (stop) ending = null; return now; });
    const drop = endings.map((e, i) => { if (!e) return false; let j = i; while (j < endings.length && endings[j] === e) j++; return parseInt(endings[j], 10) > parseInt(e, 10); }); // a new first ending after a second one belongs to the next repeat
    measures.forEach((m, mi) => {
      if (deep(m, 'repeat').some(r => r.at.direction === 'backward') && !pi) repeats++;
      let t = 0, last = 0, far = 0; const drops = drop[mi]; if (!drops) bar++;
      for (const e of m.kids) {
        if (e.name === 'attributes') {
          div = +val(e, 'divisions') || div;
          const tr = one(e, 'transpose'), fifths = parseInt(val(e, 'key', 'fifths'), 10); if (tr) shift = Math.round(+val(tr, 'chromatic') || 0) + 12 * (+val(tr, 'octave-change') || 0); // written for a clarinet, say: play what it sounds like
          if (fifths >= -7 && fifths <= 7) keys.add(((fifths + shift * 7) % 12 + 17) % 12 - 5);
          const time = one(e, 'time'), long = time ? val(time, 'beats').split('+').reduce((a, b) => a + +b, 0) * 4 / +val(time, 'beat-type') : 0; if (long > 0 && long < Infinity) { size = written = long; if (!pi) pulse.push([Math.max(1, bar), beatOf(size, +val(time, 'beat-type'))]); }
        } else if (e.name === 'backup') t -= +val(e, 'duration') / div;
        else if (e.name === 'forward') { t += +val(e, 'duration') / div; far = Math.max(far, t); }
        else if ((e.name === 'direction' || e.name === 'sound') && !drops && !pi) {
          const sound = e.name === 'sound' ? e : one(e, 'sound'), met = deep(e, 'metronome')[0];
          const unit = met && { whole: 4, half: 2, quarter: 1, eighth: 0.5, '16th': 0.25 }[val(met, 'beat-unit')] * (one(met, 'beat-unit-dot') ? 1.5 : 1), per = met && parseFloat(val(met, 'per-minute'));
          const bpm = +sound?.at.tempo || (unit && per ? unit * per : 0); if (bpm >= 10 && bpm <= 400) tempos.push([bar, Math.round(bpm)]);
          for (const p of deep(e, 'pedal')) pedalMarks.push([p.at.type, bar, Math.max(0, t)]);
        } else if (e.name === 'note') {
          const d = (+val(e, 'duration') || 0) / div, chord = one(e, 'chord'), at = chord ? last : t;
          if (one(e, 'grace')) { if (!drops) graces++; continue; }
          if (!chord) { last = t; t += d; far = Math.max(far, t); }
          const p = one(e, 'pitch'); if (!p || drops || one(e, 'cue')) continue;
          const midi = toMidi(val(p, 'step') + '4') + (+val(p, 'octave') - 4) * 12 + Math.round(+val(p, 'alter') || 0) + shift, hand = fixed || (+val(e, 'staff') > 1 ? 'left' : 'right');
          const ties = all(e, 'tie').map(x => x.at.type), voice = val(e, 'voice'), tied = ties.includes('stop') && [voice, ...Object.keys(open)].map(v => open[v]?.[hand + midi]).find(Boolean), finger = parseInt(deep(e, 'fingering')[0]?.text, 10);
          let n = tied; if (n) n.d += d;
          else { n = { hand, midi, bar, t: grid(at), d, ...(shift % 12 ? {} : { typed: { step: val(p, 'step'), alter: Math.round(+val(p, 'alter') || 0), octave: +val(p, 'octave') + shift / 12 } }) }; const how = deep(e, 'articulations')[0]?.kids.map(k => k.name) || []; if (how.includes('staccato') || how.includes('staccatissimo')) n.stac = true; if (how.includes('accent') || how.includes('strong-accent')) n.acc = true; if (finger >= 1 && finger <= 5) { n.finger = finger; n.marked = true; } notes.push(n); }
          for (const v in open) if (open[v][hand + midi] === n) delete open[v][hand + midi]; if (ties.includes('start')) (open[voice] ||= {})[hand + midi] = n;
        }
      }
      if (drops) { skipped.add(mi); return; }
      if (mi === 0) { first = size; if (far > 0 && far < size - 1e-6) pickup = true; else if (far >= size - 1e-6) full = true; }
      const real = far > 0 && (far < size - 1e-6 && (mi === 0 || m.at.implicit === 'yes') || far > size + 1e-6) ? far : mi || far ? size : 0; // an empty first bar takes its length from the other part
      bars[bar - 1] = Math.max(bars[bar - 1] || 0, grid(real));
    });
  });
  if (!notes.some(n => n.midi >= 21 && n.midi <= 108 && n.d > 0)) throw new Error(say.empty);
  if (!bars[0]) bars[0] = first;
  if (graces) warnings.push(`${graces} small grace ${graces === 1 ? 'note was' : 'notes were'} left out to keep it simple.`);
  if (repeats) warnings.push('Repeats are played once.');
  if (!tempos.length) warnings.push('The file gives no speed, so it plays at 100 BPM.');
  const pedal = []; let down = null; // pedal marks become [bar, beat, bar, beat] spans
  for (const [type, b, t] of pedalMarks) { if ((type === 'stop' || type === 'change') && down) { pedal.push([...down, b, t]); down = null; } if (type === 'start' || type === 'change') down ||= [b, t]; }
  return build({ title, by, notes, bars, ...(keys.size === 1 ? { key: [...keys][0] } : {}), pickup: pickup && !full, tempo: tempos, pedal, pulse, warnings });
}

// Shared with the picture reader: tidies notes and bar lengths into a song.
// What the metronome clicks, in quarter notes: 6/8 is felt in twos, not in quarters.
const beatOf = (size, unit) => unit >= 8 ? (Math.abs(size / 1.5 % 1) < 1e-6 && size > 1.5 ? 1.5 : 0.5) : 1;
function build({ title, by, notes, bars, key, pickup, tempo, pedal, pulse = [], warnings }) {
  const meter = []; bars.forEach((b, i) => { if (!meter.length || meter[meter.length - 1][1] !== b) meter.push([i + 1, b]); });
  const start = [0]; for (const b of bars) start.push(start[start.length - 1] + b); const abs = n => start[n.bar - 1] + n.t;
  const sorted = notes.filter(n => n.midi >= 21 && n.midi <= 108 && n.d > 0).sort((a, b) => abs(a) - abs(b) || a.midi - b.midi || b.d - a.d), keep = [], latest = new Map();
  for (const n of sorted) { // one key can only be pressed once at a time
    const o = latest.get(n.midi);
    if (o && Math.abs(abs(o) - abs(n)) < 1e-6) { o.d = Math.max(o.d, n.d); o.finger ||= n.finger; if (n.unsure) o.unsure = true; continue; }
    if (o && abs(o) + o.d > abs(n)) o.d = abs(n) - abs(o);
    n.d = grid(n.d) || n.d; latest.set(n.midi, n); keep.push(n);
  }
  const speeds = []; for (const [b, v] of tempo) { if (speeds.at(-1)?.[0] === b) continue; if (speeds.at(-1)?.[1] !== v) speeds.push([b, v]); }
  if (!speeds.length || speeds[0][0] > 1) speeds.unshift([1, speeds[0]?.[1] || 100]);
  return { title: title.replace(/\s+/g, ' ').slice(0, 80), by: by.replace(/\s+/g, ' ').slice(0, 60), imported: true, ...(key === undefined ? {} : { key }), ...(pickup === undefined ? {} : { pickup }), meter, pulse: [[1, 1], ...pulse], tempo: speeds, bars: bars.length, notes: keep, ...(pedal?.length ? { pedal } : {}), warnings };
}

// .mxl is a zip; find the score inside it without a library.
async function unzip(buf) {
  try { return await inside(buf); } catch (e) { throw e.message === say.not ? e : new Error('This file is damaged or was not saved fully. Export it again, then try once more.'); }
}
async function inside(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf), files = {}; let end = buf.byteLength - 22; while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error(say.not);
  let p = v.getUint32(end + 16, true);
  for (let i = v.getUint16(end + 10, true); i > 0; i--) {
    const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl)), at = v.getUint32(p + 42, true);
    const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true); files[name] = { how, data: u8.slice(from, from + size) };
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  const get = async f => { const bytes = f.how ? await new Response(new Blob([f.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer() : f.data; return decode(bytes); };
  const box = files['META-INF/container.xml'] && deep(xml(await get(files['META-INF/container.xml'])), 'rootfile')[0]?.at['full-path'];
  const name = files[box] ? box : Object.keys(files).find(n => /\.(musicxml|xml)$/i.test(n) && !n.startsWith('META-INF')); if (!name) throw new Error(say.not);
  return get(files[name]);
}
function decode(bytes) { const b = new Uint8Array(bytes), le = b[0] === 0xff && b[1] === 0xfe, be = b[0] === 0xfe && b[1] === 0xff; return new TextDecoder(le ? 'utf-16le' : be ? 'utf-16be' : 'utf-8').decode(b); }
async function read(buf) { const b = new Uint8Array(buf); return parse(b[0] === 0x50 && b[1] === 0x4b ? await unzip(buf) : decode(buf)); }
globalThis.MusicXML = { parse, read, build, beatOf };
}
