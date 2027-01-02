// Spaced-recall schedule for learned songs. No drawing in here; day is always passed in.
{
const GAPS = [3, 7, 14, 30, 60, 90];
const MIN_PLAY = 60, SPREAD = 12, DAY_MS = 86400000; // 12 offsets put legacy songs on days 3..14 (first 2 weeks)
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);

// UTC day index so summer-time clock shifts can never alter day counts.
function dayNum(s) {
  if (typeof s !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3], ms = Date.UTC(y, mo - 1, d), dt = new Date(ms);
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return Math.floor(ms / DAY_MS);
}
function addDays(s, n) {
  const k = dayNum(s);
  if (k === null || !Number.isFinite(n)) return null;
  const d = new Date((k + Math.trunc(n)) * DAY_MS);
  return `${String(d.getUTCFullYear()).padStart(4, '0')}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
const diffDays = (a, b) => { const x = dayNum(a), y = dayNum(b); return x === null || y === null ? null : y - x; };

// Safe view for Lesson.partDone when saved.songs or saved.stars is missing or rubbish.
const safeProgress = saved => ({ songs: isObj(saved.songs) ? saved.songs : {}, stars: isObj(saved.stars) ? saved.stars : {} });
function learned(saved, song) {
  if (!isObj(saved) || !isObj(song) || typeof song.id !== 'string' || !song.id) return false;
  if (song.warmup || song.demo || song.hidden || song.deleted) return false;
  if (isObj(saved.hidden) && saved.hidden[song.id]) return false;
  if (isObj(saved.deleted) && saved.deleted[song.id]) return false;
  if (!Array.isArray(song.parts) || !song.parts.length || !song.parts.some(p => Lesson.handsIn(p).length)) return false;
  const p = safeProgress(saved);
  return song.parts.every((_, i) => Lesson.partDone(p, song, i));
}
const validEntry = e => isObj(e) && Number.isInteger(e.n) && e.n >= 0 && e.n < GAPS.length && dayNum(e.on) !== null;

function played(saved, song, seconds, day) {
  if (!Number.isFinite(seconds) || seconds < MIN_PLAY || dayNum(day) === null || !learned(saved, song)) return;
  if (!isObj(saved.recall)) saved.recall = {};
  const cur = saved.recall[song.id];
  if (!validEntry(cur)) {
    saved.recall[song.id] = { n: 0, on: day };
    return;
  }
  const elapsed = diffDays(cur.on, day);
  if (elapsed >= GAPS[cur.n]) {
    saved.recall[song.id] = { n: Math.min(cur.n + 1, GAPS.length - 1), on: day };
  } else if (elapsed !== 0) {
    // Played early, or the clock was put back: keep the same gap so early runs never jump ahead.
    saved.recall[song.id] = { n: cur.n, on: day };
  }
}

function due(songs, saved, day) {
  if (!Array.isArray(songs) || !isObj(saved) || dayNum(day) === null) return [];
  const seen = new Set(), eligible = [];
  for (const song of songs) {
    if (!learned(saved, song) || seen.has(song.id)) continue;
    seen.add(song.id);
    eligible.push(song);
  }
  if (!eligible.length) return [];
  const rec = isObj(saved.recall) ? saved.recall : (saved.recall = {});
  // Seed songs learned before this feature (or with rubbish entries) spread across the first 2 weeks.
  const unseeded = eligible.filter(s => !validEntry(rec[s.id]));
  if (unseeded.length) {
    for (let i = 0; i < unseeded.length; i++) {
      const offset = unseeded.length === 1 ? 0 : Math.floor(i * SPREAD / unseeded.length);
      rec[unseeded[i].id] = { n: 0, on: addDays(day, offset) };
    }
  }
  const out = [];
  for (const song of eligible) {
    const e = rec[song.id];
    const over = diffDays(e.on, day) - GAPS[e.n];
    if (over >= 0) out.push({ id: song.id, days: over });
  }
  out.sort((a, b) => b.days - a.days || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return out;
}

globalThis.Recall = { played, due };
}
