// Tap the finger numbers of a compiled lesson, one onset at a time.
{
const icon = path => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>';
const speaker = icon('M3 9h4l5-4v14l-5-4H3z M16 9q3 3 0 6 M19 6q6 6 0 12');
const muted = icon('M3 9h4l5-4v14l-5-4H3z M16 10l5 5m0-5-5 5');
const tap = icon('M9 12V5a2 2 0 0 1 4 0v5l5 1q3 1 2 5l-1 5H9l-6-8q0-3 3-2l3 3 M5 6q0-3 2-4 M15 2q2 1 2 4');
const beat = icon('M9 3h5l5 18H4z M11 15l9-11 M7 16h9');
const keys = { a: 5, s: 4, d: 3, f: 2, ' ': 1 };
const hands = ['left', 'right'], label = { left: 'Left hand', right: 'Right hand', both: 'Both hands' };
const id = n => n.hand + n.finger;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// Same coordinates for the drawing and the hit targets. Mirror the drawing, never the numbers.
const tips = [[48, 232], [120, 87], [205, 45], [288, 76], [358, 154]];
const palm = '<svg class="bus-palm" viewBox="0 0 400 390" preserveAspectRatio="none" aria-hidden="true">' +
  '<path d="M164 410C162 366 124 357 94 320L28 248C2 218 39 187 66 210L99 242Q106 248 105 236L89 93C84 51 143 47 149 83L166 183Q169 195 173 182L174 46C174 3 236 3 236 46L231 178Q231 189 236 181L258 72C267 32 325 44 318 84L296 203Q295 213 301 207L332 145C348 110 399 129 384 168L356 253C344 312 308 334 312 410"/>' +
  '<path d="M104 242Q158 247 172 303M147 214Q218 190 287 228M180 363Q233 380 286 363"/></svg>';

function open({ song, part, stage = 'right', sound, still, ondone, onclose, onsound }) {
  const dlg = document.createElement('dialog');
  dlg.className = 'bus';
  dlg.classList.toggle('bus-still', !!still);
  dlg.setAttribute('aria-label', 'Practise without a piano');
  dlg.innerHTML = `<div class="bus-wrap">
    <div class="bus-top">
      <button class="bus-x" aria-label="Close">${icon('M6 6l12 12M18 6 6 18')}</button>
      <div class="bus-name"><h2><bdi></bdi></h2><p></p></div>
      <div class="bus-modes" role="group" aria-label="Pace">
        <button>${tap}Tap in your own time</button><button>${beat}With the beat</button>
      </div>
      <button class="bus-sound" role="switch" aria-label="Sound"></button>
      <label class="bus-choice"><span></span>${icon('M7 10l5 5 5-5')}
        <select aria-label="Which hand"></select>
      </label>
    </div>
    <div class="bus-play">
      <div class="bus-score">
        <div class="bus-status"><b></b><div class="bus-progress"><i></i></div>
          <button aria-label="Start again" title="Start again">${icon('M4 10a8 8 0 1 1 2 8M4 4v6h6')}</button>
        </div>
        <div class="bus-window" dir="ltr" aria-hidden="true"><div class="bus-track"></div></div>
      </div>
      <div class="bus-guide">
        <div class="bus-clock"><i></i><i></i><i></i><i></i><span></span></div>
        <div role="status" aria-atomic="true"><strong></strong><p></p></div>
      </div>
      <div class="bus-hands" dir="ltr"></div>
    </div>
    <div class="bus-message" hidden>
      <h2 tabindex="-1"></h2>
      <div><button class="lead"></button><button></button><button>Close</button></div>
    </div>
  </div>`;
  const find = s => dlg.querySelector(s);
  const play = find('.bus-play'), message = find('.bus-message'), title = find('.bus-message h2');
  const [primary, secondary, exit] = message.querySelectorAll('button');
  const [free, timed] = dlg.querySelectorAll('.bus-modes button');
  const select = find('select'), volume = find('.bus-sound'), track = find('.bus-track');
  const board = find('.bus-hands'), cue = find('.bus-guide strong'), detail = find('.bus-guide p');
  const clock = find('.bus-clock'), narrow = matchMedia('(max-width:559px)');
  const listeners = new AbortController(), { signal } = listeners;
  const pads = new Map(), down = new Map();
  let audible = false, rhythm = false, finished = false, blocked = false;
  let steps, index, right, missed, timer, origin, pulse, pausedAt;
  const motion = () => !still && !reduced.matches;
  const nextPart = () => part.index >= 0 ? song.parts[part.index + 1] : undefined;
  const playing = () => dlg.open && !finished && !blocked && !document.hidden;

  function close() {
    if (signal.aborted) return;
    clearTimeout(timer);
    listeners.abort();
    dlg.close();
    dlg.remove();
    onclose?.();
  }
  function soundSwitch(on) {
    audible = on;
    volume.setAttribute('aria-checked', on);
    volume.title = on ? 'Sound on' : 'Sound off';
    volume.innerHTML = (on ? speaker : muted) + '<span></span>';
    volume.lastChild.textContent = volume.title;
  }
  volume.hidden = !sound;
  volume.onclick = e => { soundSwitch(!audible); onsound?.(audible); if (e.detail) play.focus({ preventScroll: true }); }; // or the space bar would switch it again
  soundSwitch(false);
  find('.bus-name bdi').textContent = song.title;
  find('.bus-x').onclick = exit.onclick = close;
  dlg.oncancel = e => { e.preventDefault(); close(); };
  dlg.onclose = close;
  select.onchange = () => start(select.value);
  free.onclick = () => { if (rhythm || finished) start(stage, false); };
  timed.onclick = () => { if (!rhythm || finished) start(stage, true); };
  find('.bus-status button').onclick = () => start(stage);

  function show(text, first, action, second, other) {
    play.hidden = true;
    message.hidden = false;
    title.textContent = text;
    primary.hidden = !first;
    primary.textContent = first || '';
    primary.onclick = action;
    secondary.hidden = !second;
    secondary.textContent = second || '';
    secondary.onclick = other;
    title.focus();
  }
  function finish() {
    finished = true;
    clearTimeout(timer);
    const of = steps.length;
    show(`You tapped ${right} of ${of} in order`, 'Again', () => start(stage),
      nextPart() && 'Next part', () => { part = nextPart(); start(stage); });
    ondone?.({ right, of });
  }
  function layout() {
    if (finished) return;
    const was = blocked;
    blocked = stage === 'both' && narrow.matches;
    if (blocked) {
      show('Turn your phone sideways for both hands, or choose one hand.',
        'Left hand', () => start('left'), 'Right hand', () => start('right'));
    } else {
      message.hidden = true;
      play.hidden = false;
      if (was) play.focus({ preventScroll: true });
    }
    pause();
  }
  function start(hand, withBeat = rhythm) {
    clearTimeout(timer);
    releaseAll();
    const available = Lesson.stagesIn(part);
    stage = available.includes(hand) ? hand : available[0];
    select.replaceChildren(...available.map(h => new Option(label[h], h)));
    select.value = stage;
    select.disabled = available.length === 1;
    find('.bus-choice span').textContent = label[stage];
    find('.bus-choice').dataset.hand = stage;
    const i = part.index;
    find('.bus-name p').textContent = i < 0 ? `From bar ${part.from}` :
      i >= song.parts.length ? 'Whole song' : `Part ${i + 1} of ${song.parts.length}`;
    rhythm = withBeat;
    clock.hidden = !rhythm;
    free.setAttribute('aria-pressed', !rhythm);
    timed.setAttribute('aria-pressed', rhythm);
    finished = blocked = missed = false;
    origin = pausedAt = null;
    index = right = 0;
    steps = Lesson.steps(part, stage);
    if (!steps.length || steps.some(s => s.notes.some(n => !Lesson.FINGERS[n.finger]))) {
      finished = true;
      show(steps.length ? 'Add finger numbers to practise this part.' : 'There are no notes in this part.',
        nextPart() && 'Next part', () => { part = nextPart(); start(stage); });
      return;
    }
    pulse = part.pulses?.[0] || 1;
    buildHands();
    render();
    layout();
    if (!blocked) play.focus({ preventScroll: true });
  }

  function buildHands() {
    board.replaceChildren();
    pads.clear();
    for (const hand of hands) {
      if (stage !== 'both' && stage !== hand) continue;
      const group = document.createElement('div');
      group.className = 'bus-hand';
      group.dataset.hand = hand;
      group.innerHTML = palm;
      for (const [i, [x, y]] of tips.entries()) {
        const finger = i + 1, pad = document.createElement('button');
        pad.className = 'bus-pad';
        pad.dataset.finger = finger;
        pad.style.left = (hand === 'right' ? x : 400 - x) / 4 + '%';
        pad.style.top = y / 3.9 + '%';
        pad.textContent = finger;
        pad.setAttribute('aria-label', `${label[hand]}, ${Lesson.FINGERS[finger]} (${finger})`);
        const shortcut = hand === 'left' ? ['', 'Space', 'F', 'D', 'S', 'A'][finger] : String(finger);
        pad.setAttribute('aria-keyshortcuts', shortcut);
        pad.dataset.key = shortcut;
        pads.set(hand + finger, pad);
        group.append(pad);
      }
      board.append(group);
    }
  }

  // Keep a small moving window even for long uploads. Chord members travel together.
  function strip(advance) {
    const shift = advance ? track.firstElementChild.offsetWidth + 8 : 0;
    track.replaceChildren();
    const visible = steps.slice(index, index + 18);
    // A sustained bass note can span several melody steps. Give both rows the same time axis.
    const widths = stage === 'both' && visible.map((s, i) => {
      const length = (visible[i + 1]?.t ?? s.t + Math.max(...s.notes.map(n => n.d))) - s.t;
      const count = Math.max(...hands.map(h => s.notes.filter(n => n.hand === h).length));
      return Math.max(count, .55 + .45 * Math.min(5, length / pulse));
    });
    for (const [i, step] of visible.entries()) {
      const column = document.createElement('div');
      column.className = 'bus-column';
      if (widths) column.style.setProperty('--units', widths[i]);
      for (const hand of hands) {
        if (stage !== 'both' && stage !== hand) continue;
        const row = document.createElement('div');
        row.dataset.hand = hand;
        const notes = step.notes.filter(n => n.hand === hand);
        if (stage === 'both' && notes.length) {
          let span = 1;
          const end = step.t + Math.max(...notes.map(n => n.d));
          while (visible[i + span]?.t < end - 1e-6 && !visible[i + span].notes.some(n => n.hand === hand)) span++;
          const size = widths.slice(i, i + span).reduce((a, b) => a + b);
          row.style.width = `calc(var(--unit) * ${size} + ${8 * (span - 1)}px)`;
        }
        for (const n of notes) {
          const note = document.createElement('div');
          note.className = 'bus-note';
          note.style.setProperty('--length', Math.min(notes.length > 1 ? 1.5 : 5, n.d / pulse));
          const letter = document.createElement('span');
          letter.textContent = Names.note(n.name);
          note.append(String(n.finger), letter);
          row.append(note);
        }
        column.append(row);
      }
      track.append(column);
    }
    if (shift && motion()) track.animate([{ transform: `translateX(${shift}px)` }, { transform: 'none' }], { duration: 155, easing: 'ease-out' });
  }
  function render(advance) {
    const step = steps[index], chord = step.notes.length > 1;
    find('.bus-status b').textContent = `Step ${index + 1} of ${steps.length}`;
    find('.bus-progress i').style.width = (index + 1) / steps.length * 100 + '%';
    dlg.dataset.stage = stage;
    strip(advance);
    for (const [key, pad] of pads) {
      const active = step.notes.some(n => id(n) === key);
      pad.toggleAttribute('data-next', active);
      pad.setAttribute('aria-current', active);
    }
    const n = step.notes[0];
    cue.textContent = chord ? 'Tap the marked pads together' : `Tap with your ${Lesson.FINGERS[n.finger]}`;
    detail.textContent = step.move || (chord ? Lesson.brief(step).filter(h => h.fingers.length)
      .map(h => `${label[h.hand]} ${h.fingers.join(' + ')}`).join(' · ') :
      `${label[n.hand]} · ${Names.note(n.name)}`);
    if (rhythm) updateClock();
  }
  // At 60 pulses per minute, the first correct tap starts the clock.
  // Give short notes their own window, up to a third of a second either side.
  const due = () => origin + (steps[index].t - steps[0].t) * 1000 / pulse;
  function windowMs(neighbour) {
    const gap = Math.abs((steps[neighbour]?.t ?? Infinity) - steps[index].t);
    return Math.min(330, gap * 500 / pulse);
  }
  function updateClock() {
    const now = performance.now(), count = origin == null ? -1 : Math.floor((now - origin) / 1000);
    for (let i = 0; i < 4; i++) clock.children[i].classList.toggle('lit', i === count % 4);
    const text = origin == null ? 'Tap to start the beat' :
      now < due() - windowMs(index - 1) ? 'Wait for the beat' : 'Tap now';
    if (clock.lastChild.textContent !== text) clock.lastChild.textContent = text;
  }
  function tick() {
    if (!playing() || origin == null) return;
    while (!finished && performance.now() > due() + windowMs(index + 1)) advance(false);
    if (finished) return;
    updateClock();
    timer = setTimeout(tick, 25);
  }
  function pause() {
    if (!playing()) {
      releaseAll();
      clearTimeout(timer);
      pausedAt ??= performance.now();
    } else if (pausedAt != null) {
      if (origin != null) origin += performance.now() - pausedAt;
      pausedAt = null;
      tick();
    }
  }
  function advance(hit) {
    if (hit && !missed) right++;
    missed = false;
    for (const s of [...down.keys()]) if (String(s).startsWith('click ')) release(s);
    if (++index === steps.length) finish();
    else render(true);
  }
  function nudge() {
    for (const pad of pads.values()) if (pad.hasAttribute('data-next') && motion())
      pad.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-7px)' }, { transform: 'translateY(0)' }], 230);
    cue.textContent = steps[index].notes.length > 1 ? 'Try the marked pads together' :
      `Try finger ${steps[index].notes[0].finger}`;
  }
  function press(source, pad) {
    if (!playing() || !pad || down.has(source)) return;
    const step = steps[index];
    if (origin != null && (performance.now() < due() - windowMs(index - 1) || performance.now() > due() + windowMs(index + 1))) return;
    down.set(source, { pad, step });
    pad.classList.add('pressed');
    if (!pad.hasAttribute('data-next')) {
      missed = true;
      nudge();
      return;
    }
    // A finger left down from the previous step cannot play a repeated note.
    const held = [...down.values()].filter(d => d.step === step).map(d => d.pad);
    if (!step.notes.every(n => held.includes(pads.get(id(n))))) return;
    if (rhythm && origin == null) {
      origin = performance.now();
      tick();
    }
    if (audible) for (const n of step.notes) {
      const seconds = rhythm ? n.d / pulse : Lesson.secondsAt(part, n.t + n.d) - Lesson.secondsAt(part, n.t);
      try { Promise.resolve(sound(n, seconds)).catch(() => soundSwitch(false)); }
      catch { soundSwitch(false); }
    }
    navigator.vibrate?.(12);
    advance(true);
  }
  function release(source) {
    const touch = down.get(source);
    if (!touch) return;
    down.delete(source);
    if (![...down.values()].some(d => d.pad === touch.pad)) touch.pad.classList.remove('pressed');
  }
  function releaseAll() { for (const source of down.keys()) release(source); }

  // Suppress the compatibility click, which can land on Next part after the last pad disappears.
  board.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  board.onpointerdown = e => {
    const pad = e.target.closest('.bus-pad');
    if (e.button || !pad) return;
    e.preventDefault();
    if (e.isTrusted) pad.setPointerCapture(e.pointerId);
    press(e.pointerId, pad);
  };
  board.onpointerup = board.onpointercancel = board.onlostpointercapture = e => release(e.pointerId);
  board.oncontextmenu = e => e.preventDefault();
  board.onclick = e => {
    if (e.detail || !e.target.closest('.bus-pad')) return;
    // Without a finger to hold down, each press of a chord stays until the chord is complete. A second press lets go.
    const pad = e.target.closest('.bus-pad'), source = 'click ' + pad.dataset.finger + pad.parentElement.dataset.hand, was = index;
    if (down.has(source)) return release(source);
    press(source, pad);
    if (index === was && !finished && !pad.hasAttribute('data-next')) release(source);
  };
  dlg.onkeydown = e => {
    e.stopPropagation();
    if (!playing() || e.altKey || e.ctrlKey || e.metaKey || e.target === select) return;
    if ((e.key === ' ' || e.key === 'Enter') && e.target.closest('button')) return; // the button itself was meant
    const key = e.key.toLowerCase();
    const pad = /^[1-5]$/.test(key) ? pads.get((stage === 'left' ? 'left' : 'right') + key) :
      pads.get('left' + keys[key]);
    if (!pad) return;
    e.preventDefault();
    if (!e.repeat) press(key, pad);
  };
  dlg.onkeyup = e => { e.stopPropagation(); release(e.key.toLowerCase()); };
  window.addEventListener('blur', releaseAll, { signal });
  document.addEventListener('visibilitychange', pause, { signal });
  narrow.addEventListener('change', layout, { signal });
  play.tabIndex = -1;
  document.body.append(dlg);
  dlg.showModal();
  play.focus();
  if (Number.isInteger(part)) part = song.parts[part] || song.whole;
  start(stage);
  return { close };
}
globalThis.Bus = { open };
}
