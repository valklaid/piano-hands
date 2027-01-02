// Use without internet: keeps the app's files on this device, and the lines about it in Settings. Works only on the public tester site, where tools/site.js adds sw.js and the list of files (globalThis.BUILD).
// Offline.start() begins; Offline.settings(box) draws the lines, or nothing where it can't work.
{
const STORE = `piano-hands-files ${new URL('./', globalThis.location?.href.split(/[?#]/)[0] || 'http://x/').pathname}`, AT = 6, RETRY = 5 * 60000;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const can = () => !!globalThis.BUILD && globalThis.isSecureContext && 'serviceWorker' in navigator && 'caches' in globalThis && !!crypto.subtle, home = () => new URL('./', location.href.split(/[?#]/)[0]).href;
// The picture reader is 86 MB, so it is kept only once it has been used. Its engine also hears the microphone, so that part comes along.
const wanted = files => Object.keys(files).filter(f => !f.startsWith('reader/') || /^reader\/ort[.-]/.test(f));
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let state = '', done = 0, box = null, busy = false;
const tell = (s, n = done) => { state = s; done = n; if (box?.isConnected) show(); };
const hashed = async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 10);
async function keep(store, file, mark) {
  const key = `${home()}${file}?${mark}`; if (await store.match(key)) return;
  const r = await fetch(key, { priority: 'low' }); if (!r.ok) throw new Error(`${file}: ${r.status}`);
  const bytes = await r.clone().arrayBuffer(); if (await hashed(bytes) !== mark) { await store.delete(key); throw new Error(`${file}: another version`); } // the host may still send an old file for some minutes
  await store.put(key, r);
}
// One tab at a time, or one could throw away what another has just saved.
const alone = job => navigator.locks ? navigator.locks.request(STORE, job) : job();
async function save() {
  if (busy) return; if (navigator.connection?.saveData) return; busy = true; const me = globalThis.BUILD;
  try { await alone(async () => {
    const out = await fetch(`version.json?${Date.now()}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : null, () => null); if (out && out.version !== me.version) throw new Error('a newer version is out'); // js/live.js brings it, and that page saves itself
    const store = await caches.open(STORE), page = `${home()}index.html?${me.version}`, have = new Set((await store.keys()).map(k => k.url)), list = wanted(me.files), todo = list.filter(f => !have.has(`${home()}${f}?${me.files[f]}`)), mark = home() + 'saved-build';
    const had = await store.match(mark).then(r => r && r.json()).catch(() => null); if (had?.version === me.version && !todo.length && have.has(page)) { tell('ready'); return; }
    let n = list.length - todo.length, bad = null; tell('saving', 0);
    await Promise.all(Array.from({ length: AT }, async () => { for (let f; !bad && (f = todo.shift());) { try { await keep(store, f, me.files[f]); } catch (e) { bad ||= e; return; } tell('saving', Math.floor(++n / (list.length + 1) * 100)); } })); if (bad) throw bad;
    const r = await fetch(home(), { cache: 'reload' }); if (!r.ok) throw new Error(`page: ${r.status}`); if (!(await r.clone().text()).includes(`"version":"${me.version}"`)) throw new Error('a newer page is out');
    await store.put(page, r); await store.put(mark, new Response(JSON.stringify(me), { headers: { 'content-type': 'application/json' } }));
    const good = new Set([page, mark, ...Object.entries(me.files).map(([f, h]) => `${home()}${f}?${h}`)]); for (const k of await store.keys()) if (!good.has(k.url)) await store.delete(k); // old versions go only when the new one is whole
    tell('ready');
  }); } catch (e) { console.warn('not saved for use without internet:', e.message); tell('later'); if (e.name !== 'QuotaExceededError') setTimeout(save, RETRY); } finally { busy = false; }
}
async function start() {
  if (!can()) return; tell('later');
  try { const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); setInterval(() => reg.update().catch(() => {}), 3600000); } catch (e) { console.warn('no use without internet:', e.message); return; }
  if (installed()) navigator.storage?.persist?.().catch(() => {}); // asks the device not to clear saved progress
  addEventListener('online', () => { tell(state); save(); }); addEventListener('offline', () => tell(state));
  if (!navigator.connection?.saveData) setTimeout(save, 6000); // the first song comes first
}
function show() {
  const p = el('p', { id: 'offlinestate', className: 'hint', role: 'status', textContent: state === 'ready' ? 'Ready to use without internet.' : state === 'saving' ? `Saving the app on this device: ${done}%` : 'Not saved on this device yet. Open the app once with internet.' });
  const how = !installed() && el('details', { id: 'homescreen', className: 'about', open: !!box.querySelector('#homescreen')?.open }, el('summary', { textContent: 'Put it on your Home Screen' }),
    el('p', { textContent: 'On iPhone or iPad: open it in Safari, press Share, then Add to Home Screen.' }), el('p', { textContent: 'On iPhone or iPad the app on your Home Screen keeps its own progress. First save your progress to a file here, then bring it back there.' }), el('p', { textContent: 'On Android: open the browser menu, then press Add to Home screen or Install.' }));
  if (box.querySelector('#offlinestate') && how && box.querySelector('#homescreen')) { const old = box.querySelector('#offlinestate'); if (old.textContent !== p.textContent) old.replaceWith(p); const off = box.querySelector('#offlinenow'); if (off) off.hidden = navigator.onLine !== false; return; } // keeps the open lines and the keyboard's place
  box.replaceChildren(el('div', { className: 'group offline' }, el('h3', {}, 'Use it without internet', el('small', { textContent: 'After the first visit, songs and lessons open without internet.' })), p, el('p', { id: 'offlinenow', className: 'hint', hidden: navigator.onLine !== false, textContent: 'You are offline. Songs and lessons still work.' }), el('p', { className: 'hint', textContent: 'The picture reader needs internet the first time you use it.' }), how));
}
const settings = b => { if (!can()) return; box = b; show(); };
globalThis.Offline = { start, settings, wanted, save, name: STORE, get state() { return state; } };
}
