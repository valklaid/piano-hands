// Speed that climbs by itself: each clean round of a loop goes a little faster, until the song's own speed. Two rounds with slips take it one step back. No drawing in the rules.
{
const STEP = 0.1, CLEAN = 0.95, LOW = 0.25, near = v => Math.round(v * 100) / 100;
// s: { key, from, now, goal, slips }. key: what is being looped. A new loop begins at the slow speed again.
const start = (key, from) => ({ key, from, now: from, goal: Math.max(1, from), slips: 0 });
// The learner chose another speed: climb on from there.
const move = (s, v) => ({ ...s, now: v, from: Math.min(s.from, v), goal: Math.max(1, v), slips: 0 });
// result: Judge.result(), or null when nobody listens: then every round counts as clean. Rounds in which nothing could be heard change nothing.
function next(s, result) {
  const sure = result ? result.right + result.missed + result.wrong : 0; if (result && !sure) return s;
  if (result && result.right / sure < CLEAN) { const slips = s.slips + 1; return slips > 1 ? { ...s, now: near(Math.max(Math.min(s.now, LOW), s.now - STEP)), slips: 0 } : { ...s, slips }; }
  return { ...s, now: near(Math.min(s.goal, s.now + STEP)), slips: 0 };
}
const ladder = s => { const out = []; for (let v = s.from; v < s.goal - 1e-6; v = near(v + STEP)) out.push(v); if (s.now < s.goal && !out.some(v => Math.abs(v - s.now) < 0.005)) out.push(s.now); return [...out.sort((a, b) => a - b), s.goal]; };
// The steps around the speed now, and the goal. On a narrow screen menus.css leaves out the ones marked edge.
function draw(box, s) {
  const key = JSON.stringify(s); if (box.now === key) return; box.now = key; const all = ladder(s), at = all.findIndex(v => Math.abs(v - s.now) < 0.005);
  box.replaceChildren(...all.map((v, k) => { const e = document.createElement('span'); e.textContent = Lesson.percent(v); e.className = [k === at ? 'now' : k < at ? 'did' : '', Math.abs(k - at) > 1 && k < all.length - 1 ? 'edge' : ''].join(' ').trim(); return e; }));
  box.setAttribute('aria-label', `Speed now ${Lesson.percent(s.now)}, going up to ${Lesson.percent(s.goal)}`);
}
globalThis.Climb = { start, move, next, ladder, draw };
}
