globalThis.SlipsView = {
  draw(box, rows, { onpick, reduced } = {}) {
    box.replaceChildren();
    if (!rows.length) return;

    const card = document.createElement('section');
    card.className = reduced ? 'slips' : 'slips slips-enter';
    const title = document.createElement('h2');
    title.textContent = 'Practise these bars';
    const list = document.createElement('div');
    list.className = 'slips-list';
    card.append(title, list);

    for (const { bar, hand, bad, checked } of rows) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.hand = hand;
      button.innerHTML = `
        <strong></strong>
        <span class="slips-hand">
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M3 14V8a1.4 1.4 0 0 1 2.8 0v4h1V4.5a1.4 1.4 0 0 1 2.8 0V11h1V2.8a1.4 1.4 0 0 1 2.8 0V11h1V5a1.4 1.4 0 0 1 2.8 0v9l2.5-2.7c1.5-1.5 3.6.3 2.4 2L18 19c-1.6 2.3-3.7 3.4-7 3.4-5 0-8-3.1-8-8.4Z"/>
          </svg>
        </span>
        <span class="slips-count"></span>
        <svg class="slips-loop" aria-hidden="true" viewBox="0 0 24 24">
          <path d="M3 11V9a4 4 0 0 1 4-4h13m-3-3 3 3-3 3m4 5v2a4 4 0 0 1-4 4H4m3 3-3-3 3-3"/>
        </svg>`;
      const name = hand === 'left' ? 'Left hand' : 'Right hand';
      const count = `${bad} of ${checked} to fix`;
      button.querySelector('strong').textContent = `Bar ${bar}`;
      button.querySelector('.slips-hand').append(name);
      button.querySelector('.slips-count').textContent = count;
      button.setAttribute('aria-label', `Loop bar ${bar}, ${name}, ${count}`);
      button.addEventListener('click', () => onpick(bar, hand));
      list.append(button);
    }
    box.append(card);
  }
};
