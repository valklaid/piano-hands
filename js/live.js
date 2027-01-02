// Only on the public tester site (tools/site.js adds it): when a new version is out, fetch what changed and reload, but never while someone is busy.
// Looks once a minute. The address keeps the song and saved progress keeps the part, so the page opens where it was.
{
const mine = globalThis.BUILD; let touched = Date.now(), next = null;
for (const e of ['pointerdown', 'keydown', 'wheel', 'touchmove']) addEventListener(e, () => { touched = Date.now(); }, { capture: true, passive: true });
const tried = v => { try { return sessionStorage.getItem('piano-hands-update') === v; } catch { return true; } };
async function look() {
  if (document.hidden) return;
  try { const r = await fetch('version.json?' + Date.now(), { cache: 'no-store' }); if (r.ok) { const n = await r.json(); next = n.version !== mine.version && !tried(n.version) ? n : null; } } catch {} // offline: look again later
}
const busy = () => App.busy() || !document.hidden && Date.now() - touched < 15000;
async function step() {
  if (!next || busy()) return;
  const n = next; next = null;
  try { // the host lets browsers keep files for 10 minutes, so ask for fresh ones
    const got = await Promise.all(['./', ...Object.keys(n.files).filter(f => n.files[f] !== mine.files[f] && !(f.startsWith('reader/') && navigator.connection?.saveData))].map(f => fetch(f, { cache: 'reload' }))); if (!got.every(r => r.ok)) return;
    const [page] = await Promise.all(got.map((r, i) => i ? r.arrayBuffer() : r.text())); if (!page.includes(`"version":"${n.version}"`)) return; // the host still sends the old page: look again in a minute
    if (busy()) { next = n; return; }
    sessionStorage.setItem('piano-hands-update', n.version); Hello.quiet(); location.reload(); // remembered, so a slow host can't make the page reload for ever
  } catch {}
}
globalThis.Offline?.start(); look(); setInterval(look, 60000); setInterval(step, 2000);
document.addEventListener('visibilitychange', look);
}
