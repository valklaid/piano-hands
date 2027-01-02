{
const el = (tag, props, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};
const button = (textContent, onclick, className = '') => el('button', { type: 'button', textContent, onclick, className });
const encouragement = 'There is a lot left. Do what you can, or pick a later day.';
function card({ title, days, steps, ticks = [], state, done, of }, actions) { // ticks: which steps were done today
  const over = state === 'over', tight = state === 'tight';
  const heading = over ? 'How did it go?' : state === 'today' ? 'Today you play' :
    days === 1 ? '1 day until you play' : `${days} days until you play`;
  const name = tight ? (days === 1 ? `1 day · ${title}` : `${days} days · ${title}`) : `${heading} ${title}`;
  const h = el('h2', { title: name });
  if (tight) h.textContent = name;
  else h.append(el('span', { textContent: heading }), ' ', el('bdi', { textContent: title, translate: false }));
  const head = el('div', { className: 'ready-head' }, h);
  if (!over) {
    const change = button('', () => actions.change(), 'ready-change quiet');
    change.title = 'Change date';
    change.setAttribute('aria-label', 'Change date');
    change.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="4"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2"/></svg>';
    head.append(change);
    if (tight) head.append(el('p', { textContent: encouragement }));
  }
  const learned = `${done} of ${of} learned`;
  const bar = el('progress', { max: of || 1, value: done, ariaLabel: learned, title: learned });
  if (!tight) head.append(el('div', { className: 'ready-score' },
    el('span', { textContent: `${done} of ${of}`, ariaHidden: 'true' }), bar));
  const row = el('div', { className: 'ready-steps', role: 'group', ariaLabel: over ? heading : 'Today’s steps' });
  const panel = el('section', { className: 'card ready-card' }, head);
  if (tight) panel.append(bar);
  panel.append(row);
  panel.dataset.state = state;
  if (over) {
    // Hosts can clear the saved goal with done(). Without it, dismiss this view.
    row.append(button('Done', () => actions.done ? actions.done() : panel.remove(), 'lead'),
      button('New date', () => actions.change()));
  } else {
    // Three at a time: when one is done the next takes its place.
    const all = steps.map((_, i) => i), open = all.filter(i => !ticks[i]), show = all.length <= 3 ? all : open.length >= 3 ? open.slice(0, 3) : [...all.filter(i => ticks[i]).slice(open.length - 3), ...open];
    show.forEach(i => {
      const text = steps[i];
      const step = button('', () => actions.open(i));
      step.append(el('span', { textContent: text }));
      if (ticks[i]) { step.classList.add('ticked'); step.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>'); step.append(el('small', { className: 'unseen', textContent: 'Done' })); step.lastChild.prepend(', '); }
      step.title = text;
      row.append(step);
    });
  }
  return panel;
}

const pad = n => String(n).padStart(2, '0');
const local = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function ask({ id, title, date, min, max }, actions) {
  const heading = `When will you play ${title}?`;
  const d = el('dialog', { className: 'practice-dialog', ariaLabel: heading }, el('h2', { textContent: heading }),
    el('p', { textContent: 'Get small steps to practise each day.' }));
  const input = el('input', { type: 'date', required: true, min: min || '', max: max || '', value: date || '' });
  const picks = el('div', { className: 'practice-actions ready-picks' });
  const today = new Date(), y = today.getFullYear(), m = today.getMonth(), day = today.getDate();
  // Use local noon across clock changes. A month from Jan 31 ends in February.
  const weeks = n => new Date(y, m, day + n * 7, 12);
  const month = new Date(y, m + 1, Math.min(day, new Date(y, m + 2, 0).getDate()), 12);
  for (const [label, target] of [['1 week', weeks(1)], ['2 weeks', weeks(2)], ['1 month', month]]) {
    const value = local(target);
    const pick = button(label, () => { input.value = value; highlight(); });
    pick.value = value;
    pick.disabled = !!((min && value < min) || (max && value > max));
    picks.append(pick);
  }
  function highlight() {
    for (const b of picks.children) b.setAttribute('aria-pressed', b.value === input.value);
  }
  input.oninput = highlight;
  highlight();
  const form = el('form', {}, el('label', {}, 'Play on', input), picks,
    el('div', { className: 'practice-actions' }, button('Cancel', () => d.close(), 'quiet'),
      el('button', { type: 'submit', className: 'lead', textContent: 'Save date' })));
  form.onsubmit = e => {
    e.preventDefault();
    d.close();
    actions.ok(input.value);
  };
  if (date) form.append(button('Remove date', () => { d.close(); actions.drop(); }, 'quiet'));
  d.append(form);
  const from = document.activeElement;
  d.onclose = () => { d.remove(); setTimeout(() => { if (document.activeElement && document.activeElement !== document.body) return; (from?.isConnected && from !== document.body ? from : document.querySelector('.ready-change') || document.querySelector(`.song[value="${id}"]`))?.focus({ preventScroll: true }); }); };
  document.body.append(d);
  d.showModal();
  return d;
}
globalThis.ReadyView = { card, ask };
}
