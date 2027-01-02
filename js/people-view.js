{
const el = (tag, props, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};
const button = (className, onclick, ...kids) => el('button', { type: 'button', className, onclick }, ...kids);
const icon = path => {
  const wrap = el('span', { ariaHidden: 'true' });
  wrap.innerHTML = `<svg viewBox="0 0 24 24"><path d="${path}"/></svg>`;
  return wrap;
};
const pencil = 'M4 20l1-4L16 5a2.1 2.1 0 0 1 3 3L8 19zM14 7l3 3';
const bin = 'M4 7h16M10 4h4M6 7l1 13h10l1-13M10 11v5M14 11v5';
const tick = 'M5 12l5 5 9-10';
const shapes = [
  'M12 1l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z', 'M12 1l11 11-11 11L1 12z',
  'M12 22C-9 8 6-3 12 6c6-9 21 2 0 16Z', 'M12 2l11 19H1z',
  'M3 3h18v18H3z', 'M9 1h6v8h8v6h-8v8H9v-8H1V9h8z'
];
// Keep accents and joined letters together, both on the mark and at the name limit.
const segmenter = Intl.Segmenter && new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const letters = text => segmenter ? Array.from(segmenter.segment(text), x => x.segment) : Array.from(text);
function mark({ name, colour }) {
  return el('span', { className: `person-mark tone-${colour}`, ariaHidden: 'true' },
    el('bdi', { translate: false, textContent: letters(name.trim())[0] }), icon(shapes[colour]));
}
function choice(person, now, use) {
  const current = person.id === now;
  const b = button('person-choice card', () => use(person.id), mark(person), el('bdi', { translate: false, textContent: person.name }));
  if (current) {
    b.setAttribute('aria-current', 'true');
    b.append(icon(tick));
  }
  return b;
}
function dialog(title) {
  const d = el('dialog', { className: 'practice-dialog', ariaLabel: title }, el('h2', { textContent: title }));
  const from = document.activeElement, label = from?.getAttribute?.('aria-label') || from?.textContent; // the page may be drawn again behind the window: then the same button in the new one
  d.onclose = () => { d.remove(); setTimeout(() => { if (document.activeElement && document.activeElement !== document.body) return; (from?.isConnected ? from : [...document.querySelectorAll('.people-group button, .person-chip')].find(b => (b.getAttribute('aria-label') || b.textContent) === label) || document.querySelector('.person-add, .person-chip'))?.focus({ preventScroll: true }); }); };
  document.body.append(d);
  return d;
}
const cancel = d => button('quiet', () => d.close(), 'Cancel');
function edit(actions, person) {
  const d = dialog(person ? 'Rename learner' : 'Add a learner');
  const input = el('input', { type: 'text', dir: 'auto', value: person?.name || '', required: true,
    autocomplete: 'off', autocapitalize: 'words', oninput: () => input.setCustomValidity('') });
  const save = el('button', { type: 'submit', className: 'lead', textContent: person ? 'Save name' : 'Add' });
  const form = el('form', {}, el('label', {}, 'Name', input), el('p', { textContent: 'Up to 20 letters.' }),
    el('div', { className: 'practice-actions' }, cancel(d), save));
  form.onsubmit = e => {
    e.preventDefault();
    const name = input.value.trim();
    if (!name || letters(name).length > 20) {
      input.setCustomValidity(name ? 'Use up to 20 letters.' : 'Enter a name.');
      input.reportValidity();
      return;
    }
    d.close();
    const ok = !person ? actions.add(name) : name === person.name || actions.rename(person.id, name);
    if (ok === false) full();
  };
  d.append(form);
  d.showModal();
  input.select();
}
function full() {
  const d = dialog('That didn’t work');
  d.append(el('p', { textContent: 'This browser can’t keep your progress right now. It may be a private window, or its storage is full.' }), el('div', { className: 'practice-actions' }, button('lead', () => d.close(), 'Close')));
  d.showModal();
}
function confirmRemoval(person, actions) {
  const d = dialog(`Remove ${person.name} and their progress?`);
  d.append(el('p', { textContent: 'Songs you added stay.' }), el('div', { className: 'practice-actions' },
    cancel(d), button('person-remove', async () => { d.close(); if (await actions.remove(person.id) === false) full(); }, 'Remove')));
  d.showModal();
}
function settings(box, { people, now }, actions) {
  const group = el('section', { className: 'group people-group' }, el('h3', {}, 'Everyone has their own progress and settings'));
  for (const person of people) {
    const tool = (label, path, run) => {
      const b = button('person-tool quiet', run, icon(path));
      b.title = label;
      b.setAttribute('aria-label', label);
      return b;
    };
    const row = el('div', { className: 'person-row' }, choice(person, now, id => { if (id !== now) actions.use(id); }),
      tool(`Rename ${person.name}`, pencil, () => edit(actions, person)));
    if (people.length > 1) row.append(tool(`Remove ${person.name}`, bin, () => confirmRemoval(person, actions)));
    group.append(row);
  }
  if (people.length < 6) group.append(button('person-add', () => edit(actions), icon('M5 12h14M12 5v14'), 'Add a learner'));
  box.replaceChildren(group);
}
function chip(people, now, onclick) {
  const person = people.find(p => p.id === now) || people[0];
  const b = button('person-chip card', () => {
    const d = dialog('Who is learning?');
    const pick = id => { d.close(); if (id !== now) onclick(id); };
    d.append(...people.map(p => choice(p, now, pick)), cancel(d));
    d.showModal();
  });
  b.hidden = people.length < 2;
  if (!b.hidden) {
    b.setAttribute('aria-haspopup', 'dialog');
    b.setAttribute('aria-label', `${person.name}. Switch learner.`);
    b.append(mark(person), el('bdi', { translate: false, textContent: person.name }), icon('M6 9l6 6 6-6'));
  }
  return b;
}
globalThis.PeopleView = { settings, chip };
}
