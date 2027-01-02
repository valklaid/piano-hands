// Target-date practice plan worked out fresh each day from what is really done. No drawing in here.
{
const DAY_MS = 86400000, MAX_AHEAD = 365;
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
const songIdOf = song => typeof song === 'string' ? song : isObj(song) && typeof song.id === 'string' ? song.id : '';

// UTC day index so summer-time clock shifts can never alter day counts.
function dayNum(s) {
  if (typeof s !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3], ms = Date.UTC(y, mo - 1, d), dt = new Date(ms);
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return Math.floor(ms / DAY_MS);
}

const safeProgress = saved => ({ songs: isObj(saved.songs) ? saved.songs : {}, stars: isObj(saved.stars) ? saved.stars : {} });

function buildSteps(song) {
  if (!isObj(song) || !Array.isArray(song.parts) || !song.parts.length) return null;
  const partSteps = [];
  for (let i = 0; i < song.parts.length; i++) {
    const q = song.parts[i];
    if (!Lesson.handsIn(q).length) continue;
    for (const stage of Lesson.stagesIn(q)) {
      partSteps.push({ part: i, stage, mode: 'step' }, { part: i, stage, mode: 'loop' });
    }
  }
  if (!partSteps.length) return null;
  const multi = song.parts.length > 1;
  const wholeStep = multi ? { part: song.parts.length, stage: Lesson.stagesIn(song.whole || song.parts[0]).at(-1), mode: 'loop' } : partSteps[partSteps.length - 1];
  const allSteps = multi ? [...partSteps, wholeStep] : partSteps;
  const learnSteps = multi ? partSteps : partSteps.slice(0, -1);
  return { allSteps, learnSteps, wholeStep };
}

function pickRepeat(doneParts, song, safe, todayNum) {
  const doneLoops = [];
  for (let i = 0; i < song.parts.length; i++) {
    const q = song.parts[i];
    if (Lesson.handsIn(q).length && Lesson.partDone(safe, song, i)) {
      doneLoops.push({ part: i, stage: Lesson.stagesIn(q).at(-1), mode: 'loop' });
    }
  }
  const pool = doneLoops.length ? doneLoops : doneParts.filter(s => s.mode === 'loop');
  const list = pool.length ? pool : doneParts;
  return list[((todayNum % list.length) + list.length) % list.length];
}

// Optional 4th argument `day` validates 1..365 days ahead and stores `from` without reading the clock.
function set(saved, song, date, day) {
  const id = songIdOf(song), targetNum = dayNum(date);
  if (!isObj(saved) || !id || targetNum === null) return false;
  let from = '';
  if (day !== undefined) {
    const fromNum = dayNum(day);
    if (fromNum === null) return false;
    const span = targetNum - fromNum;
    if (span < 1 || span > MAX_AHEAD) return false;
    from = day;
  }
  if (!isObj(saved.ready)) saved.ready = {};
  saved.ready[id] = { date, from };
  return true;
}

function drop(saved, songId) {
  const id = songIdOf(songId);
  if (!isObj(saved) || !isObj(saved.ready) || !id) return;
  delete saved.ready[id];
}

function today(saved, song, day) {
  const todayNum = dayNum(day);
  if (!isObj(saved) || !isObj(song) || typeof song.id !== 'string' || !song.id || todayNum === null) return null;
  const entry = isObj(saved.ready) && isObj(saved.ready[song.id]) ? saved.ready[song.id] : null;
  if (!entry) return null;
  const targetNum = dayNum(entry.date);
  if (targetNum === null) return null;
  const hasFrom = entry.from !== undefined && entry.from !== '';
  const fromNum = hasFrom ? dayNum(entry.from) : null;
  if (hasFrom && (fromNum === null || targetNum - fromNum < 1 || targetNum - fromNum > MAX_AHEAD)) return null;

  const days = targetNum - todayNum;
  if (!hasFrom && days > MAX_AHEAD) return null;

  const built = buildSteps(song);
  if (!built) return null;
  const { allSteps, learnSteps, wholeStep } = built;
  const safe = safeProgress(saved);
  const stepDone = st => Lesson.isDone(safe, song.id, st) || (song.parts.length === 1 && st === wholeStep && Lesson.isDone(safe, song.id, { ...st, part: 1 }));
  const done = allSteps.filter(stepDone).length, of = allSteps.length;

  if (days < 0) return { days, steps: [], state: 'over', done, of };
  if (days === 0) return { days, steps: [wholeStep], state: 'today', done, of };

  const todo = allSteps.filter(st => !stepDone(st));
  if (!todo.length) return { days, steps: [wholeStep], state: 'early', done, of };

  const todoParts = learnSteps.filter(st => !stepDone(st));
  if (!todoParts.length) return { days, steps: [wholeStep], state: 'fine', done, of };

  const totalDays = hasFrom ? targetNum - fromNum : Math.max(1, days);
  const reserve = Math.max(1, Math.min(7, Math.round(totalDays / 5))); // last fifth (1 to 7 days) for whole-song runs
  const learnDays = days - reserve;

  if (learnDays <= 0) {
    const need = Math.ceil(todo.length / days);
    return { days, steps: todo.slice(0, need), state: need > 6 ? 'tight' : 'fine', done, of };
  }

  const doneParts = learnSteps.filter(stepDone);
  if (learnDays > todoParts.length && doneParts.length) {
    let repeat;
    if (hasFrom) {
      const totalLearnDays = Math.max(1, totalDays - reserve);
      const elapsed = Math.max(0, todayNum - fromNum);
      repeat = doneParts.length >= Math.ceil((elapsed + 1) * learnSteps.length / totalLearnDays);
    } else {
      const stride = Math.ceil(learnDays / todoParts.length);
      repeat = (((todayNum % stride) + stride) % stride) !== 0;
    }
    if (repeat) return { days, steps: [pickRepeat(doneParts, song, safe, todayNum)], state: 'fine', done, of };
  }

  const need = Math.ceil(todoParts.length / learnDays);
  return { days, steps: todoParts.slice(0, need), state: need > 6 ? 'tight' : 'fine', done, of };
}

const RANK = { tight: 0, today: 1, fine: 2, early: 3 };
function soonest(saved, songs, day) {
  if (!isObj(saved) || !Array.isArray(songs) || dayNum(day) === null) return null;
  let best = null;
  for (const song of songs) {
    if (!isObj(song) || typeof song.id !== 'string' || !song.id) continue;
    if (song.hidden || song.deleted || (isObj(saved.hidden) && saved.hidden[song.id]) || (isObj(saved.deleted) && saved.deleted[song.id])) continue;
    const plan = today(saved, song, day);
    if (!plan || plan.days < 0) continue;
    if (!best || plan.days < best.days || (plan.days === best.days && ((RANK[plan.state] ?? 9) < (RANK[best.state] ?? 9) || (plan.of - plan.done) > (best.of - best.done)))) {
      best = { id: song.id, ...plan };
    }
  }
  return best;
}

globalThis.Ready = { set, drop, today, soonest };
}
