// Hand-rest rules based on 20-minute sessions, 10-minute quiet periods, and repeated-stretch load. No drawing in here.
{
const LIMIT = 100;       // stretch load threshold
const BREAK_SEC = 120;   // 2 minutes drains load to zero and resets the 20-minute play timer
const PLAY_SEC = 1200;   // 20 minutes of playing without a 2-minute break
const QUIET_SEC = 600;   // 10 minutes quiet after a rest prompt was handled
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
const num = (v, fb = 0) => Number.isFinite(v) ? v : fb;

function start(now = 0) {
  return {
    now: num(now, 0),
    play: 0,
    gap: 0,
    load: { right: 0, left: 0 },
    streak: { right: 0, left: 0 },
    over: false, // the load was reached: it stays said until the hands have rested half of it away
    quietUntil: -Infinity,
  };
}

function ensure(state) {
  if (!isObj(state) || !isObj(state.load) || !isObj(state.streak)) return start(0);
  state.now = num(state.now, 0);
  state.play = Math.max(0, num(state.play, 0));
  state.gap = Math.max(0, num(state.gap, 0));
  state.load.right = Math.max(0, num(state.load.right, 0));
  state.load.left = Math.max(0, num(state.load.left, 0));
  state.streak.right = Math.max(0, Math.floor(num(state.streak.right, 0)));
  state.streak.left = Math.max(0, Math.floor(num(state.streak.left, 0)));
  if (state.quietUntil !== -Infinity && !Number.isFinite(state.quietUntil)) state.quietUntil = -Infinity;
  return state;
}

function strainOf(notes, handId) {
  const valid = Array.isArray(notes) ? notes.filter(n => isObj(n) && Number.isFinite(n.midi) && n.midi >= 0 && n.midi <= 127) : [];
  if (!valid.length) return { hand: null, base: 0 };
  const hand = valid[0].hand === 'left' ? 'left' : 'right';
  const midis = valid.map(n => n.midi);
  const keys = new Set(midis).size;
  const octave = keys >= 2 && (Math.max(...midis) - Math.min(...midis)) >= 12;
  const fit = valid.length > 1 ? HandTypes.fit(valid, handId) : '';
  const fourPlus = keys >= 4;

  // Base load from any stretch/wide fit, octave, or 4+ simultaneous keys.
  let base = 0, extra = 0;
  if (fit === 'wide') { base = 0.5; extra++; }
  else if (fit === 'stretch') { base = 0.35; extra++; }
  if (octave) { base = Math.max(base, 0.3); extra++; }
  if (fourPlus) { base = Math.max(base, 0.25); extra++; }
  if (extra > 1) base += (extra - 1) * 0.1;
  return { hand, base };
}

function step(state, notes, handId, seconds) {
  const s = ensure(state);
  const dt = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  if (dt > 0) {
    s.now += dt;
    s.play += dt;
    s.gap = 0;
  }
  const { hand, base } = strainOf(notes, handId);
  if (!hand) return s;
  if (base > 0) {
    s.streak[hand]++;
    const mult = 1 + Math.min(s.streak[hand] - 1, 8) * 0.25; // repeating without a gap ramps load up to 3x
    const add = base * mult * (0.3 + 0.35 * Math.min(dt, 2));
    s.load[hand] = Math.min(LIMIT, s.load[hand] + add);
    if (s.load[hand] >= LIMIT) s.over = true;
  } else {
    s.streak[hand] = 0;
  }
  return s;
}

function pause(state, seconds) {
  const s = ensure(state);
  const dt = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  if (dt <= 0) return s;
  s.now += dt;
  s.gap += dt;
  s.streak.right = 0;
  s.streak.left = 0;
  const drain = LIMIT * (dt / BREAK_SEC);
  s.load.right = Math.max(0, s.load.right - drain);
  s.load.left = Math.max(0, s.load.left - drain);
  if (Math.max(s.load.right, s.load.left) <= LIMIT / 2) s.over = false;
  if (s.gap >= BREAK_SEC) {
    s.play = 0;
    s.load.right = 0;
    s.load.left = 0;
  }
  return s;
}

function due(state) {
  if (!isObj(state) || !isObj(state.load)) return null;
  const now = num(state.now, 0);
  if (Number.isFinite(state.quietUntil) && now < state.quietUntil) return null;
  if (state.over === true || Math.max(num(state.load.right, 0), num(state.load.left, 0)) >= LIMIT) return { why: 'stretch' };
  if (num(state.play, 0) >= PLAY_SEC) return { why: 'time' };
  return null;
}

function rested(state) {
  const s = ensure(state);
  s.load.right = 0;
  s.load.left = 0;
  s.streak.right = 0;
  s.streak.left = 0;
  s.over = false;
  s.play = 0;
  s.gap = 0;
  s.quietUntil = s.now + QUIET_SEC;
  return s;
}

globalThis.Rest = { start, step, pause, due, rested };
}
