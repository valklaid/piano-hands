// Reads one staff, and reads it a second time, sharpened, when the first reading leaves any doubt. The two readings are then compared (js/agree.js).
{
// Every bar of this staff is as long as the others, its bar lines were seen, and the reader was sure of each note.
function steady(tokens) {
  const bars = PictureSong.bars(tokens), long = new Set(bars.filter(b => !b.groups.every(g => g.whole)).map(b => b.beats));
  return bars.length > 0 && long.size < 2 && bars.every(b => !b.lost && b.end != null && b.groups.every(g => g.p > 0.8 && g.notes.every(n => !n.unsure)));
}
// What was read is held against the ink: missing notes, wrong heights and wrong signs are put right or marked (js/heads.js).
function against(tokens, strip) { if (strip) try { const { img, staff, from, toPage } = Staves.unpack(strip); Heads.check(img, staff, tokens, toPage); for (const t of tokens) if (t.xy) t.xy = [t.xy[0], t.xy[1] + from, ...t.xy.slice(2)]; } catch (e) { console.error(e); } return tokens; }
// reader: js/reader.js, clear: js/clear.js or null, image: { data, strip }
async function read(reader, clear, image) {
  const first = against(await reader.read(image), image.strip); if (!clear || steady(first)) return first;
  try { const again = against(await reader.read({ data: await clear.run(image.data) }), image.strip); return Agree.merge([first, again]); } catch (e) { console.error(e); return first; }
}
globalThis.ReadStaff = { read, steady };
}
