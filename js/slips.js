// Tracks repeated slips by bar and hand so the learner knows which bars to practise. No drawing in here.
{
const KEEP = 5; // runs stored per bar:hand
const STATES = new Set(['right', 'wrong', 'missed']);
const KEY = /^([1-9]\d*):(right|left)$/;
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
const validRun = r => Array.isArray(r) && r.length >= 2 && Number.isInteger(r[0]) && Number.isInteger(r[1]) && r[0] >= 0 && r[1] > 0 && r[0] <= r[1];

// Read clean history for one song without touching other songs.
function readSong(saved, songId) {
  const raw = isObj(saved) && isObj(saved.slips) && isObj(saved.slips[songId]) ? saved.slips[songId] : null;
  const out = {};
  if (!raw) return out;
  for (const [k, list] of Object.entries(raw)) {
    if (!KEY.test(k) || !Array.isArray(list)) continue;
    const clean = list.filter(validRun).slice(-KEEP).map(r => [r[0], r[1]]);
    if (clean.length) out[k] = clean;
  }
  return out;
}

// One call = one run. Results with 'unsure' or 'skipped' (or invalid shapes) are ignored.
function add(saved, songId, results, day) {
  void day;
  if (!isObj(saved) || typeof songId !== 'string' || !songId || !Array.isArray(results)) return;
  const grouped = {};
  for (const r of results) {
    if (!isObj(r) || !STATES.has(r.state)) continue;
    if (!Number.isInteger(r.bar) || r.bar < 1 || (r.hand !== 'right' && r.hand !== 'left')) continue;
    const k = `${r.bar}:${r.hand}`;
    const g = grouped[k] ||= [0, 0];
    if (r.state !== 'right') g[0]++;
    g[1]++;
  }
  const keys = Object.keys(grouped);
  if (!keys.length) return;
  if (!isObj(saved.slips)) saved.slips = {};
  const song = readSong(saved, songId);
  for (const k of keys) {
    const list = song[k] ||= [];
    list.push(grouped[k]);
    if (list.length > KEEP) list.splice(0, list.length - KEEP);
  }
  saved.slips[songId] = song;
}

// Weak bars, worst first: 2+ of last 3 runs had a slip, or 30%+ wrong with 4+ checked; two clean runs in a row clear it.
function weak(saved, songId, max = 3) {
  if (!isObj(saved) || typeof songId !== 'string' || !songId) return [];
  const limit = max === undefined ? 3 : Number.isFinite(max) ? Math.floor(max) : 0;
  if (limit <= 0) return [];
  const song = readSong(saved, songId), out = [];
  for (const [k, runs] of Object.entries(song)) {
    if (runs.length >= 2 && runs[runs.length - 1][0] === 0 && runs[runs.length - 2][0] === 0) continue;
    const recent = runs.slice(-3);
    const slipRuns = recent.filter(r => r[0] > 0).length;
    let bad = 0, checked = 0;
    for (const [b, c] of runs) { bad += b; checked += c; }
    if (slipRuns >= 2 || (checked >= 4 && bad * 10 >= checked * 3)) {
      const m = KEY.exec(k);
      out.push({ bar: +m[1], hand: m[2], bad, checked });
    }
  }
  out.sort((a, b) => (b.bad / b.checked) - (a.bad / a.checked) || b.bad - a.bad || a.bar - b.bar || (a.hand < b.hand ? -1 : a.hand > b.hand ? 1 : 0));
  return out.slice(0, limit);
}

function clear(saved, songId) {
  if (!isObj(saved) || !isObj(saved.slips) || typeof songId !== 'string' || !songId) return;
  delete saved.slips[songId];
}

globalThis.Slips = { add, weak, clear };
}
