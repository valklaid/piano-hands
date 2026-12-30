// A page of sheet music, large, over the list "Put the pages in order". It grows out of its small picture; tapping it again puts it back.
// PageView.open({ files, at, small, from }): small(file) gives the little picture's address if it is there, from(i) the little picture's element.
{
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const still = matchMedia('(prefers-reduced-motion: reduce)'), icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
let box = null, now = null, turn = 0, made = '';
const drop = () => { if (made) URL.revokeObjectURL(made); made = ''; };
function build() {
  const img = el('img', { id: 'pageimg', draggable: false }), paper = el('button', { id: 'pagepaper', ariaLabel: 'Back to the list', onclick: close }, img), room = el('div', { id: 'pageroom' }, paper);
  const step = (id, d, name, path) => { const b = el('button', { id, ariaLabel: name, title: name, onclick: () => show(now.at + d) }); b.innerHTML = icon(path); return b; };
  const zoom = el('button', { id: 'pagezoom', onclick: () => closer(!box.classList.contains('closer')) });
  box = el('dialog', { id: 'pagebox' }, el('div', { className: 'pagetop' }, el('h2', { id: 'pagename' }), zoom, el('button', { id: 'pageclose', ariaLabel: 'Close', onclick: close, textContent: '✕' })), room, el('div', { className: 'pagefoot' }, step('pageprev', -1, 'Page before', 'M15 5l-7 7 7 7'), el('p', { textContent: 'Tap the page to go back to the list' }), step('pagenext', 1, 'Next page', 'M9 5l7 7-7 7')));
  box.setAttribute('aria-labelledby', 'pagename'); box.addEventListener('cancel', e => { e.preventDefault(); close(); }); box.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d && !box.classList.contains('closer') && now.files[now.at + d]) { e.preventDefault(); show(now.at + d); } });
  document.body.append(box);
}
// Twice as big, starting from the middle of what was in sight.
function closer(on) {
  const room = document.getElementById('pageroom'), k = room.scrollHeight ? (room.scrollTop + room.clientHeight / 2) / room.scrollHeight : 0; box.classList.toggle('closer', on);
  const z = document.getElementById('pagezoom'); z.textContent = on ? 'Whole page' : 'Zoom in'; z.setAttribute('aria-pressed', on); if (on) room.scrollTo(0, Math.max(0, k * room.scrollHeight - room.clientHeight / 2)); else room.scrollTo(0, 0);
}
async function show(i) {
  const f = now?.files[i]; if (!f) return; const me = ++turn, img = document.getElementById('pageimg'), n = now.files.length; now.at = i; closer(false); drop();
  document.getElementById('pagename').textContent = `Page ${i + 1} of ${n}`; img.alt = `Page ${i + 1}`; document.getElementById('pageprev').disabled = !i; document.getElementById('pagenext').disabled = i === n - 1; if (box.open && document.activeElement.disabled || document.activeElement === document.body) document.getElementById('pagepaper').focus({ preventScroll: true });
  const first = now.small(f); if (first) img.src = first; else img.removeAttribute('src');
  try { const blob = f.file || await f.draw(2000).then(c => new Promise(ok => c.toBlob(b => { c.width = 0; ok(b); }, 'image/jpeg', 0.9))); if (me !== turn) return; made = URL.createObjectURL(blob); img.src = made; } // the small picture stays until the sharp one is ready
  catch (e) { if (me === turn && box.open) { console.error(e); document.getElementById('pagename').textContent = `Page ${i + 1} can’t be shown larger`; } }
}
// Moves between the little picture and the large one, from wherever it is now.
function fly(out) {
  const img = document.getElementById('pageimg'), e = now.from(now.at), a = e?.getBoundingClientRect(), b = img.getBoundingClientRect(); if (still.matches || !a?.width || !b.width) return box.animate([{ opacity: out ? 1 : 0 }, { opacity: out ? 0 : 1 }], { duration: 120, fill: out ? 'forwards' : 'none' });
  const k = a.width / b.width, at = `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${k})`, cut = `inset(0 0 ${Math.max(0, 100 - a.height / k / b.height * 100)}% 0)`, small = { transform: at, clipPath: cut }, large = { transform: 'none', clipPath: 'inset(0)' };
  return img.animate(out ? [large, small] : [small, large], { duration: out ? 220 : 300, easing: 'cubic-bezier(.2,.85,.25,1)', fill: out ? 'forwards' : 'none' });
}
async function open({ files, at, small, from }) {
  if (!box) build(); if (box.open) return; now = { files, at, small, from }; box.classList.remove('leaving'); show(at); box.showModal(); document.getElementById('pagepaper').focus({ preventScroll: true });
  const img = document.getElementById('pageimg'); if (img.getAttribute('src')) await img.decode().catch(() => {}); if (box.open && !box.classList.contains('leaving')) fly(false);
}
async function close() {
  if (!box?.open || box.classList.contains('leaving')) return; closer(false); now.from(now.at)?.scrollIntoView({ block: 'nearest' }); box.classList.add('leaving'); turn++;
  const a = fly(true); await a.finished.catch(() => {}); box.close(); a.cancel(); box.classList.remove('leaving'); now.from(now.at)?.closest('button')?.focus({ preventScroll: true }); document.getElementById('pageimg').removeAttribute('src'); drop(); now = null;
}
globalThis.PageView = { open };
}
