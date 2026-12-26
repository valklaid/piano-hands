// How buttons answer a finger, a mouse or a key. app.css draws it.
// A pressed button gets data-down at once and keeps it for at least 90 ms, so a quick tap on a phone still shows. Sliding off lets it up again.
// In a row of choices (.pick) one highlight slides to the new choice. It is put in place with --x, --y, --w and --h.
{
const BUTTONS = 'button,.btn,#places a', SHOW = 90, SLOP = 12;
let down = null, since = 0;
const press = b => { up(); if (!b || b.disabled) return; down = b; since = performance.now(); b.dataset.down = ''; };
function up(now) { const b = down; if (!b) return; down = null; const rest = now ? 0 : SHOW - (performance.now() - since); rest > 0 ? setTimeout(() => { if (down !== b) delete b.dataset.down; }, rest) : delete b.dataset.down; }
addEventListener('pointerdown', e => { if (e.isPrimary && !e.button) press(e.target.closest?.(BUTTONS)); }, true);
addEventListener('pointermove', e => { if (!down || !e.isPrimary) return; const r = down.getBoundingClientRect(), on = e.clientX > r.left - SLOP && e.clientX < r.right + SLOP && e.clientY > r.top - SLOP && e.clientY < r.bottom + SLOP; if (on !== 'down' in down.dataset) on ? down.dataset.down = '' : delete down.dataset.down; }, { capture: true, passive: true });
addEventListener('pointerup', () => up(), true); addEventListener('pointercancel', () => up(true), true); addEventListener('blur', () => up(true));
addEventListener('keydown', e => { if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) press(e.target.closest?.(BUTTONS)); }, true); addEventListener('keyup', () => up(), true);

const were = new Map(); // where the highlight of a row last was, by the row's name: a row drawn afresh slides from there
function place(row, slide) {
  const on = [...row.children].filter(b => b.getAttribute('aria-pressed') === 'true'), b = on[0];
  if (on.length !== 1 || !b.offsetWidth || row.matches('.weekdays')) { row.classList.remove('glides'); row.spot = ''; return; }
  const spot = [b.offsetLeft, b.offsetTop, b.offsetWidth, b.offsetHeight], key = spot.join(); if (row.spot === key) return;
  const put = (s, ms) => { row.style.setProperty('--glide', ms); ['--x', '--y', '--w', '--h'].forEach((v, i) => row.style.setProperty(v, s[i] + 'px')); }, name = row.ariaLabel || row.id, was = were.get(name);
  if (!row.classList.contains('glides')) { const from = slide && !row.known && was?.width === row.offsetWidth ? was.spot : spot; put(from, '0s'); row.classList.add('glides'); getComputedStyle(row, '::before').translate; }
  put(spot, slide ? '.26s' : '0s'); row.spot = key; row.known = true; were.set(name, { spot, width: row.offsetWidth });
}
const sizes = new ResizeObserver(list => { for (const row of new Set(list.map(e => e.target.closest('.pick')))) if (row) place(row, false); });
const meet = row => { sizes.observe(row); for (const b of row.children) sizes.observe(b); place(row, true); };
new MutationObserver(list => {
  const fresh = new Set(), changed = new Set();
  for (const m of list) if (m.type === 'attributes') { const row = m.target.parentElement; if (row?.matches('.pick') && m.oldValue !== m.target.getAttribute('aria-pressed')) changed.add(row); }
    else for (const n of [m.target, ...m.addedNodes]) if (n.nodeType === 1) { if (n.matches('.pick')) fresh.add(n); else if (n !== m.target) for (const row of n.querySelectorAll('.pick')) fresh.add(row); }
  for (const row of fresh) if (row.isConnected) meet(row); for (const row of changed) if (!fresh.has(row)) place(row, true);
}).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed'], attributeOldValue: true });
document.querySelectorAll('.pick').forEach(meet);
}
