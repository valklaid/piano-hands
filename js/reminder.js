// A practice reminder: a repeating event for the learner's own calendar app, which does the reminding.
{
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], CODES = DAYS.map(d => d.slice(0, 2).toUpperCase()), WEEK = [1, 2, 3, 4, 5, 6, 0], FILE = 'piano-practice.ics', MINUTES = 10;
const pad = n => String(n).padStart(2, '0'), local = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
// Lines may be 75 bytes long at most; the rest goes on a new line that starts with a space.
const fold = line => { const out = ['']; let n = 0; for (const c of line) { const b = new TextEncoder().encode(c).length; if (n + b > 75) { out.push(' '); n = 1; } out[out.length - 1] += c; n += b; } return out.join('\r\n'); };
const shown = t => globalThis.Tongue?.say(t) ?? t;
const text = s => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
// days: 0 is Sunday. time: 'HH:MM'. No time zone is written, so 18:00 means 18:00 wherever the learner is. null when no day is chosen.
function ics({ days, time }, now = new Date()) {
  if (!days.length) return null; const [h, m] = time.split(':').map(Number);
  let at; for (let k = 0; k <= 7; k++) { at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k, h, m); if (at > now && days.includes(at.getDay())) break; }
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, ''), id = `${stamp}-${Math.random().toString(36).slice(2, 12)}@piano-hands`, end = new Date(at.getFullYear(), at.getMonth(), at.getDate(), h, m + MINUTES);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Piano hands//Practice reminder//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT', `UID:${id}`, `DTSTAMP:${stamp}`, `DTSTART:${local(at)}`, `DTEND:${local(end)}`, `RRULE:FREQ=WEEKLY;BYDAY=${WEEK.filter(d => days.includes(d)).map(d => CODES[d])}`,
    `SUMMARY:${text(shown('Piano practice'))}`, `DESCRIPTION:${text(shown('Ten minutes with Piano hands, or as long as you like.'))}`, 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${text(shown('Time for some piano'))}`, 'TRIGGER:PT0S', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].map(l => fold(l) + '\r\n').join('');
}

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
// info: { saved, now }. go: { remind({ days, time }), download(filename, text) }. It keeps itself up to date, so the app only saves in go.remind and need not draw again.
function draw(box, info, go) {
  const set = { days: [...info.saved.remind.days], time: info.saved.remind.time }, note = el('p', { className: 'hint', role: 'status' }), changed = () => { note.textContent = ''; go.remind({ days: [...set.days], time: set.time }); };
  const days = el('div', { className: 'pick weekdays', role: 'group', ariaLabel: 'Days to be reminded' }, ...WEEK.map(d => { const b = el('button', { id: `remind-${d}`, ariaLabel: DAYS[d], textContent: DAYS[d].slice(0, 3) }); b.setAttribute('aria-pressed', set.days.includes(d)); b.onclick = () => { const on = !set.days.includes(d); set.days = on ? [...set.days, d].sort() : set.days.filter(x => x !== d); b.setAttribute('aria-pressed', on); changed(); }; return b; }));
  const time = el('input', { id: 'remindtime', type: 'time', value: set.time, onchange: () => { if (/^\d\d:\d\d/.test(time.value)) { set.time = time.value.slice(0, 5); changed(); } else time.value = set.time; } });
  const get = el('button', { id: 'remindget', textContent: 'Download calendar event', onclick: () => { const s = ics(set, info.now); if (!s) { note.textContent = 'Choose at least one day first.'; return; } Promise.resolve(go.download(FILE, s)).then(ok => { note.textContent = ok === false ? 'The file was not saved. Press the button to try again.' : 'Open the downloaded file to add it to your calendar.'; }); } });
  box.replaceChildren(el('section', { className: 'group reminder' }, el('h3', {}, 'Reminders', el('small', { textContent: 'Your calendar app reminds you, not this page' })), days, el('div', { className: 'when' }, el('label', {}, 'Time ', time), get), note, el('p', { className: 'hint', textContent: 'The event repeats every week. If you change the days or time later, delete the old event from your calendar and download a new one.' })));
}
globalThis.Reminder = { ics, draw };
}
