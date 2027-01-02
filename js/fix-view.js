// Review the bars that were read again. The caller owns the score and the edits.
(() => {
  const TEXT = {
    title: 'Check the changes',
    close: 'Close',
    stop: 'Stop',
    done: 'Done',
    rest: 'Check the rest',
    page: 'Your sheet',
    before: 'Before',
    now: 'Now',
    keep: 'Keep the new one',
    undo: 'Undo',
    keepAll: 'Keep all',
    undoAll: 'Undo all',
    whole: 'Read the whole sheet again',
    claude: 'Ask Claude to look at these',
    left: n => n === 1 ? '1 bar still needs checking.' : `${n} bars still need checking.`,
    bar: n => `Bar ${n}, `,
    hand: { right: 'right hand', left: 'left hand', both: 'both hands' },
    failed: 'This bar could not be shown.'
  };

  function element(tag, name, text) {
    const node = document.createElement(tag);
    if (name) node.className = name;
    if (text != null) {
      // Keep sentence punctuation with the text inside a right-to-left layout.
      if (tag === 'p' || tag === 'h2') node.append(element('bdi', '', text));
      else node.textContent = text;
    }
    return node;
  }

  function button(label, action, name) {
    const node = element('button', name, label);
    node.type = 'button';
    node.addEventListener('click', () => action?.());
    return node;
  }

  function picture(label) {
    const figure = element('figure', 'fix-paper');
    const box = element('div', 'fix-staff');
    box.dir = 'ltr';
    figure.append(element('figcaption', '', label), box);
    return { figure, box };
  }

  function comparison(row, onkeep) {
    const item = element('li', 'fix-row');
    const words = element('div', 'fix-words');
    const heading = element('h3', '', TEXT.bar(row.bar));
    heading.append(element('span', 'fix-' + row.hand, TEXT.hand[row.hand]));
    words.append(heading);
    if (row.why) words.append(element('p', '', row.why));

    const before = picture(TEXT.before);
    const now = picture(TEXT.now);
    const pair = element('div', 'fix-pair');
    const page = row.page ? picture(TEXT.page) : null;
    if (page) { page.figure.classList.add('fix-page'); pair.append(page.figure); }
    pair.append(before.figure, now.figure);

    const choices = element('div', 'fix-choices');
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-label', heading.textContent);
    const keep = button(TEXT.keep, () => choose(true));
    const undo = button(TEXT.undo, () => choose(false));
    choices.append(keep, undo);
    item.append(words, pair, choices);

    function choose(value) {
      if (keep.getAttribute('aria-pressed') === String(value)) return;
      paint(value);
      onkeep?.(row.id, value);
    }
    function paint(value) {
      keep.setAttribute('aria-pressed', value);
      undo.setAttribute('aria-pressed', !value);
      item.classList.toggle('fix-undone', !value); // a low screen shows only the reading that is kept
    }
    paint(row.keep);
    return { item, choose, id: row.id, old: before.box, new: now.box, page: page?.box };
  }

  async function render(draw, box, id, version) {
    try {
      await draw(box, id, version);
    } catch {
      if (box.isConnected) box.textContent = TEXT.failed;
    }
  }

  function open({ title = TEXT.title, whole, draw, onstop, onkeep, onwhole, onclaude, onrest, onclose } = {}) {
    const opener = document.activeElement;
    const dialog = element('dialog', 'fix-view');
    dialog.setAttribute('aria-label', title);
    const top = element('div', 'fix-top');
    const words = element('div', 'fix-words');
    const heading = element('h2', '', title);
    const status = element('p');
    status.setAttribute('role', 'status');
    const message = element('bdi');
    status.append(message);
    words.append(heading, status);
    const cross = button(null, close, 'x fix-close');
    cross.setAttribute('aria-label', TEXT.close);
    const bulk = element('div', 'fix-bulk');
    top.append(words, cross, bulk);

    const content = element('div', 'fix-content');
    const actions = element('div', 'fix-actions');
    const progress = element('progress');
    progress.max = 1;
    const stop = button(TEXT.stop, onstop);
    const done = button(TEXT.done, close, 'lead fix-done');
    const rest = button(TEXT.rest, onrest, 'lead fix-rest');
    const again = button(TEXT.whole, onwhole, 'quiet fix-again');
    const ask = button(TEXT.claude, onclaude, 'fix-ask');
    dialog.append(top, content, actions);

    let observer;
    let closed = false;
    function close() {
      if (closed) return;
      closed = true;
      observer?.disconnect();
      dialog.close();
      dialog.remove();
      if (opener?.isConnected && document.activeElement !== opener) opener.focus({ preventScroll: true });
      onclose?.();
    }

    // Keep Tab in the dialog even in browsers that tab out to the address bar.
    dialog.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const first = cross;
      const last = actions.lastElementChild;
      if (document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    });
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      close();
    });
    dialog.addEventListener('close', close);

    // Browser tabbing only reveals the button. Show its music too when it fits.
    function revealChoice(item) {
      const focus = document.activeElement;
      if (!item?.contains(focus) || !focus.matches(':focus-visible')) return;
      const target = item.offsetHeight <= content.clientHeight ? item : focus;
      target.scrollIntoView({ block: 'nearest' });
    }
    content.addEventListener('focusin', event => revealChoice(event.target.closest('.fix-row')));

    function reset() {
      observer?.disconnect();
      observer = null;
      if (document.activeElement !== cross) cross.focus({ preventScroll: true });
      bulk.replaceChildren();
      content.replaceChildren();
      content.removeAttribute('tabindex');
      actions.replaceChildren();
      dialog.classList.remove('fix-many');
    }

    function busy(text, part) {
      if (closed) return;
      if (!content.contains(progress)) {
        reset();
        content.append(progress);
        actions.append(stop);
      }
      if (message.textContent !== text) message.textContent = text;
      progress.setAttribute('aria-label', text);
      progress.value = Math.max(0, Math.min(1, part));
    }

    function show({ said, rows = [], left, claude, rest: more }) {
      if (closed) return;
      reset();
      message.textContent = said;
      if (rows.length) {
        dialog.classList.add('fix-many');
        const list = element('ul', 'fix-list');
        const bars = rows.map(row => comparison(row, onkeep));
        if (bars.length > 3) {
          bulk.append(button(TEXT.keepAll, () => bars.forEach(bar => bar.choose(true))),
                      button(TEXT.undoAll, () => bars.forEach(bar => bar.choose(false))));
        }
        content.tabIndex = 0;
        content.append(list);
        // Observe whole rows so both versions arrive together, including on phones.
        const pending = new Map(bars.map(bar => [bar.item, bar]));
        observer = new IntersectionObserver((entries, source) => {
          if (closed || observer !== source) return;
          for (const entry of entries) {
            const bar = pending.get(entry.target);
            if (!entry.isIntersecting || !bar) continue;
            source.unobserve(bar.item);
            pending.delete(bar.item);
            // A taller staff can push a focused choice below the scroll area.
            Promise.all([
              render(draw, bar.old, bar.id, 'old'),
              render(draw, bar.new, bar.id, 'new'),
              ...(bar.page ? [render(draw, bar.page, bar.id, 'page')] : [])
            ]).then(() => revealChoice(bar.item));
          }
        }, { root: content, rootMargin: '180px 0px' });
        for (const bar of bars) {
          list.append(bar.item);
          observer.observe(bar.item);
        }
        content.scrollTop = 0;
      }
      if (rows.length && left > 0) {
        actions.append(element('p', 'fix-doubt', TEXT.left(left)));
      }
      if (claude) actions.append(ask);
      if (whole) actions.append(again);
      done.classList.toggle('lead', !more);
      actions.append(done);
      if (more) actions.append(rest);
    }

    document.body.append(dialog);
    actions.append(done);
    dialog.showModal();
    return { busy, show, close, get isOpen() { return dialog.open; } };
  }

  globalThis.FixView = { open };
})();
