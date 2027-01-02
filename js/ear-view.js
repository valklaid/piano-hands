// Play by ear. Keep the pitches we are playing out of the accessibility tree.
{
const icon = d => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${d}"/></svg>`;
const tick = icon('M4 12l5 5L20 6');
const speaker = icon('M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 5q7 7 0 14');
const home = icon('M3 11l9-8 9 8 M5 10v10h5v-6h4v6h5V10');
const go = icon('M9 5l7 7-7 7');
const expression = happy => `<circle cx="24" cy="24" r="21" fill="${happy ? '#ffd65c' : '#a9c1ff'}"/>
  <path d="M16 18v3m16-3v3M15 ${happy ? '28q9 12 18 0' : '34q9-12 18 0'}" fill="none" stroke-width="3"/>`;
const face = happy => `<svg aria-hidden="true" viewBox="0 0 48 48">${expression(happy)}</svg>`;
const note = (x,y,k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><ellipse rx="8" ry="5.8" transform="rotate(-20)"/><path d="M4 -2v-26h3.6V0Z"/></g>`;
// Flat piano with a pair of headphones. The little sound waves only show while listening.
const picture = `<svg class="ear-picture" aria-hidden="true" viewBox="0 0 320 172" stroke="none">
  <ellipse cx="160" cy="158" rx="87" ry="7" fill="#17151c" opacity=".13"/>
  <g fill="var(--ink)"><g transform="rotate(-15 39 80)">${note(39,80)}${note(65,76)}<path d="M43 52l29-5v8l-29 5z"/></g>
    <g transform="rotate(16 261 58)">${note(261,58,1.12)}</g>
    <path d="M97 19q2 11 11 12-9 1-11 12-1-11-11-12 10-1 11-12M289 84q2 13 12 14-10 2-12 14-2-12-12-14 10-1 12-14"/>
  </g>
  <path d="M81 103C81-20 239-20 239 103" fill="none" stroke="#17151c" stroke-width="17"/>
  <path d="M82 86C94-11 226-11 238 86" fill="none" stroke="#7161c6" stroke-width="5"/>
  <rect x="90" y="57" width="140" height="94" rx="12" fill="#17151c"/>
  <rect x="90" y="53" width="140" height="87" rx="12" fill="#523993"/>
  <rect x="95" y="58" width="130" height="81" rx="9" fill="#8669da"/>
  <path d="M146 73v3m28-3v3m-19 1q5 7 10 0" stroke="#17151c" stroke-width="4"/>
  <path d="M131 78h6m46 0h6" stroke="#ffb1a6" stroke-width="6"/>
  <rect x="96" y="90" width="128" height="55" rx="4" fill="#17151c"/>
  ${Array.from({length:7},(_,i)=>`<rect x="${98+i*18}" y="92" width="16" height="50" rx="2" fill="#d8cfee"/><rect x="${98+i*18}" y="92" width="16" height="45" rx="2" fill="white"/>`).join('')}
  ${[1,2,4,5,6].map(i=>`<rect x="${92+i*18}" y="90" width="10" height="29" rx="2" fill="#17151c"/>`).join('')}
  ${[1,-1].map(k=>`<g transform="translate(160 0) scale(${k} 1)">
    <rect x="69" y="82" width="26" height="48" rx="13" fill="#2f62f0"/>
    <rect x="62" y="75" width="18" height="61" rx="9" fill="#17151c"/>
    <path d="M69 86v21" stroke="#605a73" stroke-width="4"/>
    <path class="ear-wave" d="M106 94q6 11 0 22m10-28q10 17 0 34" stroke="var(--ink)" stroke-width="4" fill="none"/>
  </g>`).join('')}
</svg>`;

function cover(id) {
  const bg = ['#c6b5ff','#ffd65c','#a9c1ff','#a5e3c0','#ffb1a6','#c6b5ff','#ffd65c','#a9c1ff'][id-1];
  let art;
  if (id === 1) art = '<path d="M22 46V15l-10 10m10-10 10 10m17-10v31l-10-10m10 10 10-10" stroke="#17151c" stroke-width="5" fill="none"/>';
  if (id === 2 || id === 3) {
    const count = id === 2 ? 3 : 5, w = 60 / count;
    art = '<rect x="5" y="11" width="62" height="42" rx="4" fill="#4a3580"/>' +
      Array.from({length: count}, (_,i) => `<rect x="${6+i*w}" y="16" width="${w-1}" height="35" rx="2" fill="${i===1 ? '#2f62f0':'white'}"/>`).join('') +
      (id === 2 ? [1,2] : [1,2,4]).map(i => `<rect x="${6+i*w-w*.28}" y="16" width="${w*.56}" height="20" rx="1"/>`).join('');
  }
  if (id === 4) art = Array.from({length:8},(_,i) => `<rect x="${5+8*i}" y="${42-4.8*i}" width="6.5" height="${10+4.8*i}" rx="2" fill="${i%7 ? '#4a3580':'#17151c'}"/>`).join('');
  if (id === 5 || id === 6) art = (id === 5 ? [47,40,33] : [45,31,38,24]).map((y,i)=>note(12+i*(id===5?22:15),y,.75)).join('');
  if (id === 7) art = note(13,46,.75)+note(31,41,.75)+'<path d="M16 24l21-6v6l-21 6z"/><text x="43" y="40" font-size="32" font-weight="800">?</text>';
  if (id === 8) art = [true,false].map((h,i)=>`<g stroke="#17151c" transform="translate(${4+i*27} ${5+i*13}) scale(.77)">${expression(h)}</g>`).join('');
  return `<svg class="ear-cover" viewBox="0 0 72 60" aria-hidden="true" style="background:${bg}"><g fill="#17151c">${art}</g></svg>`;
}

function button(label, cls, action) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.innerHTML = label;
  b.onclick = action;
  return b;
}

function piano(box, {from, to, onkey}) {
  const whites = [];
  const row = document.createElement('div');
  row.className = 'ear-piano';
  row.dir = 'ltr';
  for (let m = from; m <= to; m++) {
    if (Lesson.isBlack(m)) {
      // A tap on the black key should never submit the white key underneath.
      const black = document.createElement('span');
      black.className = 'ear-sharp';
      black.style.setProperty('--after', whites.length);
      black.setAttribute('aria-hidden', 'true');
      row.append(black);
      continue;
    }
    const name = Lesson.letter(m);
    const b = button(`<span aria-hidden="true" class="ear-mark"></span>${name}`, 'ear-white', () => onkey(m));
    b.dataset.midi = m;
    b.setAttribute('aria-label', m === 72 ? `High ${name}` : name);
    b.tabIndex = whites.length ? -1 : 0;
    b.onfocus = () => whites.forEach(key => key.tabIndex = key === b ? 0 : -1);
    whites.push(b);
    row.append(b);
  }
  row.onkeydown = e => {
    const dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!dir) return;
    e.preventDefault();
    whites[whites.indexOf(e.target) + dir]?.focus();
  };
  row.style.setProperty('--count', whites.length);
  box.replaceChildren(row);
  return (root, lit, clue, hit) => {
    for (const b of whites) {
      const m = +b.dataset.midi;
      b.classList.toggle('ear-lit', m === lit);
      b.querySelector('span').innerHTML = m === clue ? icon('M12 3v17m-7-7 7 7 7-7') : m === hit ? tick :
        m === lit ? speaker : m === root ? home : '';
    }
  };
}

// Spread the draws across all eight questions, especially the eight different songs.
function round(id) {
  const slots = Array.from({length:8}, (_,i) => (i + Math.random()) / 8);
  return Array.from({length:8}, () => {
    let first = slots.splice(Math.floor(Math.random() * slots.length), 1)[0];
    return Ear.ask(id, () => { const n = first ?? Math.random(); first = null; return n; });
  });
}

// ready: a promise for the recordings. The first question waits for it, but not for ever.
function open({level, saved = {}, sound, keys, still, ready, onchange, onclose}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'ear' + (still ? ' ear-still' : '');
  dialog.setAttribute('aria-label', 'Play by ear');
  document.body.append(dialog);
  let timer, current, input, closed = false;
  function stop() {
    clearTimeout(timer);
    dialog.classList.remove('ear-playing');
  }
  function close() {
    if (closed) return;
    closed = true;
    stop();
    input = null;
    dialog.close();
    dialog.remove();
    onclose?.();
  }
  dialog.oncancel = e => { e.preventDefault(); close(); };
  dialog.onclose = close;
  dialog.onkeydown = e => {
    if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
  };
  const key = midi => {
    if (Number.isInteger(midi) && midi >= 0 && midi <= 127) input?.(midi);
  };
  function screen(cls, content) {
    stop();
    input = null;
    dialog.innerHTML = `<div class="ear-shell ${cls}">${content}</div>`;
    const exit = button(icon('M6 6l12 12M18 6 6 18'), 'ear-exit', close);
    exit.setAttribute('aria-label', 'Close');
    dialog.querySelector('.ear-head').append(exit);
    if (!dialog.open) dialog.showModal();
    const title = dialog.querySelector('h2');
    title.tabIndex = -1;
    title.focus({preventScroll:true});
  }
  const find = selector => dialog.querySelector('.ear-' + selector);

  function menu() {
    screen('ear-menu', `<div class="ear-head">
      <div><h2>Play by ear</h2><p>Each level has 8 questions and takes about 2 minutes.</p></div>
      ${picture}</div><div class="ear-list"></div>`);
    for (const {id, title, about} of Ear.LEVELS) {
      const best = saved.ear?.[id];
      const b = button(`<span class="ear-number">${id}</span>${cover(id)}
        <span class="ear-label"><strong>${Names.say(title)}</strong><small>${Names.say(about)}</small></span>
        ${best == null ? go : `<span class="ear-best" aria-label="Best score, ${best} of 8">${best}/8</span>`}`,
        'ear-level', () => start(id));
      find('list').append(b);
      if (current === id) b.focus({preventScroll:true});
    }
  }

  function start(id) {
    current = id;
    const questions = round(id);
    let score = 0;
    function finish() {
      const last = id === Ear.LEVELS.length;
      saved.ear = {...saved.ear, [id]:Math.max(score, saved.ear?.[id] || 0)};
      screen('ear-end', `<div class="ear-head"></div>${picture}
        <h2>You found ${score} of 8 on the first try</h2>
        <p>Level ${id} complete</p><div class="ear-actions"></div>`);
      find('head').prepend(button(go+'Levels', 'ear-back', menu));
      find('actions').append(button('Again','',()=>start(id)),
        button(last ? 'All levels' : 'Next level','lead',last ? menu : ()=>start(id+1)));
      onchange?.(saved.ear);
    }

    function show(at) {
      if (at === questions.length) return finish();
      const q = questions[at], review = at >= 8, choice = id === 1 || id === 8, copy = id === 5 || id === 6;
      const count = review ? `Review ${at - 7} of ${questions.length - 8}` : `Question ${at + 1} of 8`;
      const root = Lesson.letter(q.home);
      const title = copy ? `Copy ${q.answer.length} notes` : Names.say(Ear.LEVELS[id-1].title);
      const about = id === 1 ? 'Is the second note higher or lower?' : id === 8 ? 'How does the chord sound?' :
        q.song ? `What comes next in “${q.song}”?` : copy ? `Hear ${root} first, then copy the tune.` : `Hear ${root} first, then find the second note.`;
      screen('ear-game', `<div class="ear-head">
          <div class="ear-progress">${count}<div aria-hidden="true">${Array.from({length:8},(_,i)=>`<i class="${i<at?'ear-done':i===at?'ear-now':''}"></i>`).join('')}</div></div>
        </div>
        <div class="ear-prompt"><h2>${title}</h2><p></p><div class="ear-listen">${picture}</div></div>
        <div class="ear-response"><div class="ear-status" role="status" aria-atomic="true"></div>
        <div class="ear-box" role="group" aria-label="${choice ? 'Choose an answer' : 'Piano keys'}"></div>
        <div class="ear-actions"></div></div>`);
      find('head').prepend(button(go+'Levels', 'ear-back', menu));
      find('prompt p').textContent = about;
      const box = find('box'), status = find('status');
      const heard = [], buttons = [];
      let paint, complete = false, misses = 0, tries = 0, listening = false;
      const again = button(speaker+'Hear again', 'ear-again lead', play);
      find('listen').append(again);
      function draw(lit) {
        const clue = tries >= 3 && !listening ? q.answer[heard.length] : null;
        const hit = complete && !choice ? heard.at(-1) : null;
        if (choice) {
          buttons.forEach((b,i) => {
            b.classList.toggle('ear-lit', (complete || tries >= 3) && i === correct);
            b.classList.contains('ear-lit') ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current');
            b.querySelector('.ear-mark').innerHTML = b.classList.contains('ear-lit') ? tick : '';
          });
        } else if (keys) {
          keys(box, {from:q.from, to:q.to, lit:[clue ?? lit ?? hit].filter(m=>m != null), onkey:key});
        } else paint(q.home, clue ?? lit ?? hit, clue, hit);
      }
      const correct = id === 1 ? +(q.answer[0] > q.home) : +(q.answer[1] === 63);
      if (choice) {
        box.classList.add('ear-options');
        const labels = id === 1 ?
          [icon('M12 3v18m-8-8 8 8 8-8')+'Lower', icon('M12 21V3m-8 8 8-8 8 8')+'Higher'] :
          [face(true)+'Happy <small>Major</small>', face(false)+'Sad <small>Minor</small>'];
        labels.forEach((label,i) => {
          const b = button(label+'<span class="ear-mark" aria-hidden="true"></span>', 'ear-option', () => {
            const notes = id === 1 ? [i === correct ? q.answer[0] : 2*q.home-q.answer[0]] : [60,i?63:64,67];
            submit(notes);
          });
          buttons.push(b);
          box.append(b);
        });
      } else if (!keys) paint = piano(box, {from:q.from, to:q.to, onkey:key});

      const next = button('Next'+go, 'lead', () => show(at+1));
      next.hidden = true;
      find('actions').append(next);
      function message(hint) {
        status.textContent = hint || (copy ? `Play note ${heard.length+1} of ${q.answer.length}` : choice ? 'Choose an answer' : 'Play a key');
      }
      function play() {
        stop();
        listening = true;
        dialog.classList.add('ear-playing');
        status.textContent = 'Listen';
        draw(q.home);
        sound(q.home, .48);
        let i = 0;
        function phrase() {
          if (i >= q.prompt.length) {
            stop();
            listening = false;
            draw();
            message(complete ? 'That’s right' : '');
            return;
          }
          if (!i) draw();
          if (id === 8) {
            q.prompt.forEach(m => sound(m, .95));
            i = q.prompt.length;
            timer = setTimeout(phrase, 1050);
          } else {
            const seconds = q.beats ? q.beats[i] * .42 : copy ? .52 : .72;
            sound(q.prompt[i++], seconds * .87);
            timer = setTimeout(phrase, seconds * 1000);
          }
        }
        timer = setTimeout(phrase, 700);
      }

      function submit(notes) {
        if (complete || listening || !dialog.open || !box.isConnected) return;
        notes.forEach(m => sound(m, .55));
        const played = [...heard, ...notes];
        const result = Ear.check(q, played);
        if (!result.ok && (choice || notes[0] !== q.answer[heard.length])) {
          misses++;
          tries++;
          message(tries >= 3 && !choice ? `Play ${Names.note(Lesson.letter(q.answer[heard.length]))}.` : result.hint);
          draw(notes[0]);
          return;
        }
        heard.push(...notes);
        tries = 0;
        complete = result.ok;
        draw(notes[0]);
        if (!complete) return message();
        if (!review) {
          if (misses) questions.push(q);
          else score++;
        }
        message('That’s right');
        next.hidden = false;
        again.classList.remove('lead');
        find('actions').prepend(again);
        next.focus({preventScroll:true});
      }
      input = m => {
        if (id === 8) {
          if (m === 63 || m === 64) submit([60,m,67]);
        } else submit([m]);
      };
      if (!ready) return play();
      listening = true; status.textContent = 'Listen'; draw();
      const begin = () => { ready = null; if (!closed && box.isConnected && listening) play(); };
      Promise.race([ready, new Promise(r => setTimeout(r, 6000))]).then(begin, begin);
    }
    show(0);
  }
  const requested = Number(level?.id ?? level);
  if (Ear.LEVELS.some(l => l.id === requested)) start(requested);
  else menu();
  return { close, key };
}

globalThis.EarView = { open, cover };
}
