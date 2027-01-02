(() => {
  function element(tag, name, text) {
    const node = document.createElement(tag);
    node.className = name;
    if (text != null) node.textContent = text;
    return node;
  }

  function button(name, text, action) {
    const node = element('button', name, text);
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  }

  function create(box) {
    const api = { show, playing, done, clear };
    const cards = new Map();
    let spot, observer, active = null;
    const scroll = element('div', 'check-scroll');
    scroll.tabIndex = 0;
    const heading = element('h2', 'check-heading');
    heading.setAttribute('aria-live', 'polite');
    heading.setAttribute('aria-atomic', 'true');
    const count = element('bdi', 'check-count');
    const title = element('bdi', 'check-title');
    const why = element('p', 'check-why');
    const row = element('div', 'check-cards');
    const busy = element('p', 'check-busy');
    busy.setAttribute('role', 'status');
    const actions = element('div', 'check-actions');
    const keep = button('lead', 'It’s correct', () => api.onkeep?.());
    const hand = button('check-hand', 'Change by hand', () => api.onhand?.());
    const close = button('lead', 'Done', () => api.onclose?.());
    const nav = element('div', 'check-nav');
    const undo = button('check-undo', 'Undo', () => api.onundo?.());
    nav.append(button('check-back', 'Back', () => api.onback?.()), undo,
               button('check-skip', 'Skip', () => api.onskip?.()));
    box.classList.add('check-view');

    async function draw(card) {
      try {
        await api.draw?.(card.music, card.id);
      } catch {
        card.music.textContent = 'This bar could not be shown.';
      }
    }

    function watch() {
      observer = new IntersectionObserver((entries, source) => {
        if (source !== observer) return;
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const card = [...cards.values()].find(c => c.node === entry.target);
          if (!card || card.started) continue;
          card.started = true;
          source.unobserve(card.node);
          draw(card);
        }
      }, { root: row, rootMargin: '0px 64px' });
    }

    function makeCard(id) {
      const node = element('div', 'check-card');
      const pick = button('check-pick', null, () => api.onpick?.(id));
      const label = element('span', 'check-label');
      const music = element('span', 'check-music');
      music.setAttribute('aria-hidden', 'true');
      music.dir = 'ltr';
      pick.append(label, music);
      const play = button('check-play', null, () => api.onplay?.(id));
      node.append(pick, play);
      const card = { node, pick, label, music, play, id };
      cards.set(id, card);
      observer.observe(node);
      return card;
    }

    function syncPlay(card) {
      const on = card.id === active;
      card.play.classList.toggle('is-playing', on);
      card.play.setAttribute('aria-label', (on ? 'Stop ' : 'Play ') + card.label.textContent);
    }

    function playing(id) {
      if (active === id) return;
      active = id;
      for (const card of cards.values()) syncPlay(card);
    }

    function updateCards(choices, picked) {
      for (const [id, card] of cards) {
        if (choices.some(choice => choice.id === id)) continue;
        observer.unobserve(card.node);
        card.node.remove();
        cards.delete(id);
      }
      choices.forEach(({ id, label, kind }, i) => {
        const card = cards.get(id) || makeCard(id);
        if (card.kind !== kind) card.node.dataset.kind = card.kind = kind;
        if (card.text !== label) {
          card.label.textContent = card.text = label;
          syncPlay(card);
        }
        const pressed = id === picked;
        if (card.pressed !== pressed) {
          card.pressed = pressed;
          card.pick.setAttribute('aria-pressed', pressed);
        }
        if (row.children[i] !== card.node) row.insertBefore(card.node, row.children[i] || null);
      });
    }

    function reset() {
      observer?.disconnect();
      observer = null;
      cards.clear();
      row.replaceChildren();
      spot = active = null;
    }

    function show({ n, all, bar, hand: side, why: reason, choices, picked, busy: status, undo: canUndo }) {
      const same = spot && spot.n === n && spot.bar === bar && spot.side === side;
      const focused = document.activeElement, mine = box.contains(focused);
      // Keep the live region and navigation controls mounted between spots.
      if (!spot) {
        heading.replaceChildren(count, title);
        scroll.replaceChildren(heading, why, row, busy, nav);
        nav.insertBefore(undo, nav.lastChild);
        actions.replaceChildren(keep, hand);
        box.replaceChildren(scroll, actions);
      }
      if (!same) {
        reset();
        title.textContent = `Bar ${bar}, ${side} hand`;
        watch();
      }
      if (!same || spot.all !== all) count.textContent = `${n} of ${all}`;
      if (!same || spot.reason !== reason) {
        why.textContent = reason || '';
        why.hidden = !reason;
      }
      if (!same || spot.status !== status) {
        busy.textContent = status || '';
        busy.hidden = !status;
      }
      if (!same || spot.canUndo !== canUndo) undo.hidden = !canUndo;
      spot = { n, all, bar, side, reason, status, canUndo };
      updateCards(choices, picked);
      if (!same) {
        scroll.scrollTop = row.scrollLeft = 0;
        // The pressed card is gone, or the button that opened this screen: start at the top of the new bar.
        if (!box.contains(document.activeElement) || !mine) scroll.focus({ preventScroll: true });
      } else if (row.contains(focused) && document.activeElement !== focused) {
        focused.focus({ preventScroll: true });
      }
    }

    function done({ said, undo: canUndo }) {
      const mine = box.contains(document.activeElement) || document.activeElement === document.body;
      reset();
      heading.textContent = said;
      scroll.replaceChildren(heading);
      actions.replaceChildren(close);
      if (canUndo) {
        undo.hidden = false;
        actions.append(undo);
      }
      box.replaceChildren(scroll, actions);
      scroll.scrollTop = 0;
      if (mine) close.focus({ preventScroll: true });
    }

    function clear() {
      reset();
      box.replaceChildren();
    }
    return api;
  }
  globalThis.CheckView = { create };
})();
