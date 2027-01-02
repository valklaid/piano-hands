// The welcome screen: a greeting over two hands on the piano, every time the app opens, before Home. It lies over the page and is gone after one press.
// Not shown when a link goes straight to a song or a lesson, or when the app only loads itself again (Hello.quiet).
{
const KEY = 'piano-hands-quiet', HOUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10 12 2.800 21 10v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/></svg>';
const SKY = '<svg class="sky" viewBox="0 0 320 80" aria-hidden="true" fill="currentColor"><defs><path id="hellostar" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10"/></defs>';
const MOON = `${SKY}<path d="M167 10a31 31 0 1 0 22 46A34 34 0 0 1 167 10Z"/><use href="#hellostar" x="183" y="30"/><use href="#hellostar" x="71" y="34"/><use href="#hellostar" x="231" y="55"/><use href="#hellostar" x="280" y="18"/><g fill="#fff2c0"><circle cx="30" cy="54" r="2.500"/><circle cx="102" cy="65" r="3"/><circle cx="114" cy="16" r="2"/><circle cx="225" cy="21" r="2.500"/><circle cx="302" cy="47" r="2"/></g></svg>`;
const SUN = `<svg class="sky sun" viewBox="122 2 76 76" aria-hidden="true"><circle cx="160" cy="40" r="22"/><g fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"><path d="M160 11V5M160 75v-6M131 40h-6M195 40h-6M139.500 19.500l-4-4M184.500 64.500l-4-4M139.500 60.500l-4 4M184.500 15.500l-4 4"/></g></svg>`;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const part = hour => hour >= 5 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 18 ? 'Good afternoon' : 'Good evening';
// A page that loads itself again calls this first: nobody has opened the app.
const quiet = () => { try { sessionStorage.setItem(KEY, '1'); } catch {} };
const asked = () => { try { const q = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); return !!q; } catch { return false; } };
// Only an opening at Home gets it.
const fits = hash => { const again = asked(); return /^#?(home)?$/.test(hash) && !again; };
let box = null, fit = null, shut = null;
// o: { isNew, names: 'abc' or 'do', now, language(code), go() }. go runs when the button is pressed, before the screen leaves.
function open(o) {
  if (box) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, others = [...document.body.children].filter(e => !e.inert && !/^(SCRIPT|TEMPLATE|STYLE)$/.test(e.tagName)), pic = size => `img/hands-${size}-${o.names}.webp`;
  const title = el('h1', { textContent: part(o.now.getHours()) }), words = el('span', { textContent: o.isNew ? 'Get started' : 'Go to Home' }), go = el('button', { id: 'hellogo' }); if (!o.isNew) go.innerHTML = HOUSE; go.append(words);
  const hands = el('picture', {}, el('source', { media: '(max-aspect-ratio:4/5)', srcset: pic('phone') }), el('img', { src: pic('wide'), alt: 'Two hands resting on the piano', fetchPriority: 'high' })), head = el('div', { className: 'hellohead' }); hands.dir = 'ltr'; head.innerHTML = o.now.getHours() >= 5 && o.now.getHours() < 18 ? SUN : MOON; head.append(title);
  box = el('main', { id: 'hello', tabIndex: -1, onkeydown: e => { if (e.target === box && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go.click(); } } }, o.isNew && el('label', { className: 'hellolang' }, el('span', { textContent: 'Language' }), Languages.menu(Tongue.now, async code => { const ok = await o.language(code); fit?.(); return ok; })), hands, head, go);
  fit = () => { title.style.fontSize = ''; for (let k = 0, size = parseFloat(getComputedStyle(title).fontSize); k < 14 && (title.scrollWidth > title.clientWidth + 1 || head.scrollHeight > head.clientHeight + 1); k++) title.style.fontSize = `${size *= 0.93}px`; }; // long greetings get smaller letters
  go.onclick = () => shut?.(true);
  shut = pressed => { const old = box; box = shut = null; removeEventListener('resize', fit); fit = null; for (const e of others) e.inert = false; document.body.classList.remove('greeting'); if (pressed) o.go(); const gone = () => old.remove(); if (still) return gone(); old.inert = true; old.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.98)' }], { duration: 260, easing: 'ease-in', fill: 'forwards' }).finished.then(gone, gone); };
  for (const e of others) e.inert = true; document.body.classList.add('greeting'); document.body.append(box); addEventListener('resize', fit); fit(); document.fonts?.ready.then(() => fit?.()); box.focus({ preventScroll: true });
}
// close: the learner went to another place, for example with the browser's Back button.
globalThis.Hello = { part, fits, quiet, open, close: () => shut?.(false), get on() { return !!box; } };
}
