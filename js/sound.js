// Real grand piano recordings (see sound/CREDITS.txt). Every third key was recorded, softly and firmly;
// the keys between borrow a neighbour's recording, moved by one semitone.
{
const LOWEST = 21, HIGHEST = 108, LAST_DAMPER = 88; // above this the strings are so short that real pianos leave them undamped
const FULL = 1, SOFT = 0.62, KEY_UP = 0.018, PEDAL = 0.05;
let ctx, out, muted = false, hushed = false, wanted = 0;
// Each kind of sound has its own volume. The slider is squared, because ears hear loudness that way; the metronome's usual place is 60%.
const volume = { piano: 1, click: 0.6, music: 0.5 }, bus = {}, gainFor = k => k === 'click' ? volume.click ** 2 / 0.36 : volume[k] ** 2;
const buffers = new Map(), live = new Set();

const sampleFor = m => { const from = Math.max(LOWEST, Math.min(HIGHEST, LOWEST + 3 * Math.round((m - LOWEST) / 3))); return { from, rate: 2 ** ((m - from) / 12) }; };
const hasDamper = m => m <= LAST_DAMPER;
const filesFor = ms => [...new Set([...ms.flatMap(m => [`full-${sampleFor(m).from}`, `soft-${sampleFor(m).from}`, `up-${m}`]), 'pedal-down', 'pedal-up', 'click'])];
// Seconds of near-silence before the hammer strikes, so that every note starts exactly on time.
function onset(data, rate) {
  let peak = 0; for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  let i = 0; while (i < data.length && Math.abs(data[i]) < peak * 0.03) i++;
  return Math.max(0, i / rate - 0.002);
}

const loud = () => { if (out) out.gain.setTargetAtTime(muted || hushed ? 0 : 1, ctx.currentTime, 0.01); };
function start() {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return;
  if (!ctx || ctx.state === 'closed') {
    live.clear(); ctx = new AC(); out = ctx.createGain(); out.gain.value = muted || hushed ? 0 : 1;
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -6; limit.knee.value = 6; limit.ratio.value = 10; limit.attack.value = 0.002; limit.release.value = 0.2;
    out.connect(limit); limit.connect(ctx.destination);
    for (const k in volume) { bus[k] = ctx.createGain(); bus[k].gain.value = gainFor(k); bus[k].connect(out); }
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}

let decoder = null; // one for every recording
async function fetchOne(name) {
  const r = await fetch(`sound/${name}.mp3`); if (!r.ok) throw new Error(`${name}: ${r.status}`);
  const bytes = await r.arrayBuffer(), b = await (decoder ||= new OfflineAudioContext(2, 1, 44100)).decodeAudioData(bytes);
  const n = b.length, tail = Math.min(n, Math.floor(b.sampleRate * 0.8)); // ease out the shortened end
  if (/^(full|soft)/.test(name)) for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < tail; i++) d[n - 1 - i] *= i / tail; }
  buffers.set(name, { b, from: onset(b.getChannelData(0), b.sampleRate) });
}
// Loads what one song needs and lets go of the rest. Resolves to the number of recordings that failed, or null if another song took over.
async function load(ms, progress) {
  const names = filesFor(ms), mine = ++wanted; let done = 0, failed = 0;
  for (const k of buffers.keys()) if (!names.includes(k)) buffers.delete(k);
  const todo = names.filter(n => !buffers.has(n)), total = todo.length;
  const worker = async () => { while (todo.length && mine === wanted) { const n = todo.shift(); try { await fetchOne(n); } catch (e) { failed++; } if (mine === wanted) progress?.(++done / total); } };
  await Promise.all(Array.from({ length: 6 }, worker));
  return mine === wanted ? failed : null;
}

function voice(name, t, gain, rate = 1, kind = 'piano') {
  const s = buffers.get(name); if (!s) return null;
  const src = ctx.createBufferSource(), g = ctx.createGain(), v = { src, g, t };
  src.buffer = s.b; src.playbackRate.value = rate; g.gain.setValueAtTime(gain, t); src.connect(g); g.connect(bus[kind]); src.start(t, s.from);
  live.add(v); src.onended = () => { live.delete(v); g.disconnect(); }; return v;
}
// key: seconds the key is held. ring: seconds until the damper falls, which is later when the pedal is down.
function play(m, when, { key, ring = key, soft = false, gain = 1 }) {
  if (!ctx) return;
  const t = Math.max(ctx.currentTime, when ?? 0), { from, rate } = sampleFor(m), v = voice(`${soft ? 'soft' : 'full'}-${from}`, t, gain * (soft ? SOFT : FULL), rate);
  if (v && hasDamper(m)) { const end = t + Math.max(key, ring), fall = 0.11 * 2 ** ((48 - m) / 30); v.g.gain.setTargetAtTime(0, end, fall / 2); v.src.stop(end + fall * 5); } // heavy low strings take longer to stop
  voice(`up-${m}`, t + key, KEY_UP * gain);
}
// Backing music: any recording, looped between two moments if it must last longer than it is. attack and release are how quickly it swells and dies away.
function music(b, when, { seconds, gain = 1, rate = 1, from = 0, loop = null, attack = 0.002, release = 0.1 }) {
  if (!ctx) return; const t = Math.max(ctx.currentTime, when ?? 0), src = ctx.createBufferSource(), g = ctx.createGain(), v = { src, g, t, kind: 'music' };
  src.buffer = b; src.playbackRate.value = rate; if (loop) { src.loop = true; [src.loopStart, src.loopEnd] = loop; }
  g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(gain, t, attack); g.gain.setTargetAtTime(0, t + seconds, release);
  src.connect(g); g.connect(bus.music); src.start(t, from); src.stop(t + seconds + release * 6); live.add(v); src.onended = () => { live.delete(v); g.disconnect(); };
}
globalThis.Sound = {
  start, load, play, music, sampleFor, filesFor, hasDamper, onset,
  // Metronome: one woodblock recording, higher and louder on the first beat of a bar.
  click: (strong, when) => { if (ctx) voice('click', Math.max(ctx.currentTime, when ?? 0), strong ? 0.5 : 0.3, strong ? 1.15 : 0.85, 'click'); },
  volume(kind, v) { volume[kind] = Math.max(0, Math.min(1, v)); if (ctx) bus[kind].gain.setTargetAtTime(gainFor(kind), ctx.currentTime, 0.02); }, gainFor,
  pedal: (down, when) => { if (ctx) voice(down ? 'pedal-down' : 'pedal-up', Math.max(ctx.currentTime, when ?? 0), PEDAL); },
  stop() { if (!ctx) return; const t = ctx.currentTime; for (const v of live) { v.g.gain.cancelScheduledValues(t); if (v.t > t) v.g.gain.value = 0; else v.g.gain.setTargetAtTime(0, t, 0.04); try { v.src.stop(v.t > t ? t : t + 0.25); } catch {} } live.clear(); },
  // Drop notes that are queued but have not sounded yet.
  unqueue() { if (!ctx) return; for (const v of live) if (v.t > ctx.currentTime) { v.g.gain.cancelScheduledValues(0); v.g.gain.value = 0; try { v.src.stop(); } catch {} live.delete(v); } },
  // The backing music dies away at once; the piano rings on.
  fadeMusic() { if (!ctx) return; const t = ctx.currentTime; for (const v of live) if (v.kind === 'music') { v.g.gain.cancelScheduledValues(t); if (v.t > t) v.g.gain.value = 0; else v.g.gain.setTargetAtTime(0, t, 0.05); try { v.src.stop(v.t > t ? t : t + 0.3); } catch {} live.delete(v); } },
  mute(v) { muted = v; loud(); },
  // No sound at all while the microphone listens, whatever the sound button says.
  hush(v) { hushed = v; loud(); }, hushed: () => hushed,
  // One clock for picture and sound; null until sound is running.
  now: () => ctx && ctx.state === 'running' ? ctx.currentTime : null,
};
}
