// Only on the public tester site (tools/site.js copies it): lets the app open without internet. js/offline.js fills the store; this file only answers from it.
// A file is kept as "path?hash", so an old page never gets a new file by mistake. "saved-build" says which hashes belong together.
const HOME = new URL('./', self.location).href, STORE = `piano-hands-files ${new URL(HOME).pathname}`, FONTS = 'piano-hands-fonts', WAIT = 4000;
// Files that hardly ever change: taken from the store first. The rest comes from the internet first when its exact version isn't known.
const STEADY = /^(sound|music|reader|listen|vendor|img)\//;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
const build = async store => { const r = await find(store, HOME + 'saved-build'); return r ? r.json().catch(() => null) : null; };
const late = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('slow')), ms))]);
const hashed = async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 10);
// The store may be full, shut or broken (a private window): then the internet answers, as if this file weren't here.
const open = name => caches.open(name).catch(() => null), find = (store, key) => store ? store.match(key).catch(() => undefined) : undefined, put = (store, key, r) => store?.put(key, r).catch(() => {});
// A file with a hash must be that very file: for some minutes after an update the host may still send the old one. So ask once more, past every store, and never keep a wrong one.
async function sure(e, store, key, req, mark) {
  let r = await fetch(req); for (let again = 0; r.ok && r.status === 200; again++) { const bytes = await r.clone().arrayBuffer(); if (await hashed(bytes) === mark) { e.waitUntil(Promise.resolve(put(store, key, r.clone()))); break; } if (again) break; r = await fetch(req.url, { cache: 'reload' }).catch(() => r); }
  return r;
}
async function page(req) {
  const live = fetch(req); live.catch(() => {});
  try { const r = await late(live, WAIT); if (r.ok) return r; } catch {}
  const store = await open(STORE), b = await build(store), old = b && await find(store, `${HOME}index.html?${b.version}`); return old || live;
}
async function file(e, req, path, mark) {
  const store = await open(STORE);
  if (mark) { const key = `${HOME}${path}?${mark}`; return await find(store, key) || sure(e, store, key, req, mark); }
  const b = await build(store), hash = b?.files[path], key = hash && `${HOME}${path}?${hash}`, hit = key && await find(store, key);
  if (STEADY.test(path)) return hit || (key ? sure(e, store, key, req, hash) : fetch(req));
  if (!hit) return fetch(req);
  const live = fetch(req); live.catch(() => {}); try { const r = await late(live, WAIT); return r.ok ? r : hit; } catch { return hit; }
}
async function font(e, req) { const store = await open(FONTS), hit = await find(store, req.url); if (hit) return hit; const r = await fetch(req); if (r.ok && r.status === 200) e.waitUntil(Promise.resolve(put(store, req.url, r.clone()))); return r; }
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || r.headers.has('range')) return;
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) { if (r.mode === 'cors' || u.hostname === 'fonts.gstatic.com') e.respondWith(font(e, r)); return; }
  if (!u.href.startsWith(HOME) || r.cache === 'reload' || r.cache === 'no-store') return; // an update asks for fresh files
  const path = decodeURIComponent(u.href.slice(HOME.length).split(/[?#]/)[0]);
  if (r.mode === 'navigate') { if (!path || path === 'index.html') e.respondWith(page(r)); return; }
  if (path && path !== 'version.json' && path !== 'sw.js') e.respondWith(file(e, r, path, /^\?[0-9a-f]{10}$/.test(u.search) ? u.search.slice(1) : ''));
});
