// Stars for a run through a song, practice time, and streaks counted in weeks. The rules at the top don't draw anything.
{
const SURE = 8, DAY = 60; // the fewest checked notes that are fair to judge, and the seconds that make a practice day
const NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/* ---------- stars ---------- */
// r: Judge.result(). Notes the app wasn't sure about are left out. A wrong key counts against you, but doesn't make more of the song checked.
const known = r => r ? r.right + r.missed + r.skipped : 0, all = r => known(r) + (r?.unsure || 0);
const fair = (r, whole) => whole && known(r) >= SURE && known(r) >= all(r) / 2;
function stars(r, whole) { if (!fair(r, whole)) return null; const share = r.right / (known(r) + r.wrong); return share >= 0.95 ? 3 : share >= 0.8 ? 2 : share >= 0.5 ? 1 : 0; }
function why(r, whole) {
  if (!r || !all(r) && !r.wrong) return 'Connect a keyboard or turn on the microphone to earn stars.';
  if (!whole) return 'Play the song from the first note to the last to earn stars.';
  if (known(r) < all(r) / 2) return `Only ${known(r)} of ${all(r)} notes could be heard clearly, so there are no stars this time.`;
  if (!fair(r, whole)) return 'Too few notes were checked to give stars.';
  return `${r.right} of ${known(r) + r.wrong} checked notes were right.`;
}

/* ---------- practice time and weeks ---------- */
const pad = n => String(n).padStart(2, '0'), key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const move = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12); // noon, so clock changes can't skip a day
const monday = d => move(d, -((d.getDay() + 6) % 7));
function practise(saved, seconds, now = new Date()) { if (seconds > 0 && Number.isFinite(seconds)) { const k = key(now); (saved.days ||= {})[k] = (saved.days[k] || 0) + seconds; } }
// saved.goals: { Monday the goal began: days }. Each week is held to the goal it had then; without a history, to the goal now.
const goalIn = (saved, week) => saved.goals?.[Object.keys(saved.goals).filter(k => k <= week).sort().pop()] ?? saved.goal ?? 3;
function setGoal(saved, n, now = new Date()) { saved.goals = { ...(saved.goals && Object.keys(saved.goals).length ? saved.goals : { '0000-00-00': saved.goal ?? 3 }), [key(monday(now))]: n }; saved.goal = n; }
function weeks(saved, now = new Date()) {
  const days = saved.days || {}, sec = d => days[key(d)] || 0, week = m => NAMES.map((_, i) => sec(move(m, i))), met = m => week(m).filter(s => s >= DAY).length, first = monday(now), done = m => met(m) >= goalIn(saved, key(m));
  let streak = done(first) ? 1 : 0; for (let m = move(first, -7); done(m); m = move(m, -7)) streak++;
  return { thisWeek: met(first), goal: goalIn(saved, key(first)), streak, seconds: week(first).reduce((a, b) => a + b), total: Object.values(days).reduce((a, b) => a + b, 0),
    days: week(first).map((seconds, i) => ({ name: NAMES[i], seconds, done: seconds >= DAY, today: key(move(first, i)) === key(now) })) };
}
function time(s) { const m = Math.floor(s / 60), h = Math.floor(m / 60); return !s ? '0 minutes' : !m ? 'under a minute' : [h && many(h, 'hour'), m % 60 && many(m % 60, 'minute')].filter(Boolean).join(' '); }

/* ---------- drawing ---------- */
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const icon = (path, name) => { const s = el('span', { className: name }); s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`; return s.firstChild; };
const TICK = 'M5 12.500l4.500 4.500L19 7.500', STAR = 'M12 3l2.700 5.900 6.300.7-4.700 4.300 1.300 6.300L12 17l-5.600 3.200 1.300-6.300L3 9.600l6.300-.7z';
// info: { saved, now }. go: { to(place) }. On Home, under the big button.
function draw(box, info, go) {
  const w = weeks(info.saved, info.now), left = w.goal - w.thisWeek;
  const line = !Object.values(info.saved.days || {}).some(s => s >= DAY) ? 'Play any song for a minute and your first day appears here.' : !left || left < 0 ? 'You reached your goal this week.' : w.thisWeek ? `${w.thisWeek} of ${many(w.goal, 'day')} done.` : `A new week. Your goal is ${many(w.goal, 'day')}.`;
  const keys = el('ol', { className: 'week' }, ...w.days.map(d => { const li = el('li', { className: (d.done ? 'y' : '') + (d.today ? ' today' : '') }, el('span', { textContent: d.name.slice(0, 3), ariaHidden: 'true' }), d.done && icon(TICK)); li.append(el('span', { className: 'unseen', textContent: `${d.name}${d.today ? ', today' : ''}${d.done ? `: practised ${time(d.seconds)}` : ''}` })); return li; }));
  const facts = w.total && el('p', { className: 'facts' }, el('span', {}, el('b', { textContent: time(w.seconds) }), ' this week'), w.streak && el('span', {}, el('b', { textContent: many(w.streak, 'week') }), w.streak === 1 ? ' at your goal' : ' in a row at your goal'), el('span', {}, el('b', { textContent: time(w.total) }), ' in all'));
  box.replaceChildren(el('section', { className: 'practised' }, el('div', { className: 'words' }, el('h2', { textContent: 'This week' }), el('p', { textContent: line }), facts || null), keys, el('button', { id: 'gogoal', textContent: 'Change goal', onclick: () => go.to('options') })));
}
// In Settings. go: { goal(days) }, where the app calls Rewards.setGoal, saves and draws again.
function settings(box, info, go) {
  const now = weeks(info.saved, info.now).goal, pick = el('div', { className: 'pick', role: 'group', ariaLabel: 'Days of practice a week' }, ...NAMES.map((_, i) => { const b = el('button', { id: `goal-${i + 1}`, textContent: i + 1, ariaLabel: `${many(i + 1, 'day')} a week`, onclick: () => go.goal(i + 1) }); b.setAttribute('aria-pressed', i + 1 === now); return b; }));
  box.replaceChildren(el('section', { className: 'group' }, el('h3', {}, 'Practice goal', el('small', { textContent: 'Days a week. Any days you like' })), pick, el('p', { className: 'hint', textContent: 'One minute is enough for a day to count. A new goal starts this week. Weeks you already finished stay finished.' })));
}
// stars: 0 to 3, or null to show only the progress text.
function badge(n, text) {
  const e = el('span', { className: 'badge' }); if (n !== null && n !== undefined) { const s = el('span', { className: 'stars', role: 'img', ariaLabel: `${n} of 3 stars` }); for (let i = 0; i < 3; i++) { const x = icon(STAR); if (i < n) x.classList.add('y'); s.append(x); } e.append(s); }
  if (text) e.append(el('span', { textContent: text })); return e;
}
globalThis.Rewards = { stars, why, practise, weeks, setGoal, time, draw, settings, badge };
}
