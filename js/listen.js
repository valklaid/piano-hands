// Listens to a real piano through the microphone. The sound stays on this device: this file keeps and sends nothing. Recording is js/record.js.
{
const WORDS = {
  asking: 'Your browser may ask to use the microphone. Choose Allow.',
  loading: 'Listening. Hearing chords gets better in a moment…',
  listening: 'Listening. Play the notes on your piano.',
  simple: "Listening. The help for chords didn't load, so the app may say not sure more often.",
  blocked: "The microphone isn't allowed here. Allow it for this page in your browser, then press Listen again.",
  none: 'No microphone found. Connect one, then press Listen again.',
  unsupported: "This browser can't use a microphone here. Try an up-to-date Chrome, Edge, Safari or Firefox.",
  failed: "The microphone couldn't start. Close other apps that use it, then press Listen again.",
  paused: 'Listening stopped, because something else took over the microphone. Press Listen to start again.',
  stopped: 'The microphone is off.',
};
const ACCURACY = 'The microphone is less accurate than a cable. When it says not sure, that is never counted against you.', QUIET = 'The app is silent while the microphone listens. Wearing headphones? Then it can play too.';
const HEAR = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
let turn = 0, live = null, brain = null; // brain: the chord model's worker, kept for the next time
function chordBrain() {
  if (brain) return brain; const jobs = new Map(), b = { state: 'loading', onchange: null }; let id = 0;
  const end = () => { b.state = 'failed'; for (const r of jobs.values()) r(null); jobs.clear(); b.onchange?.(); w?.terminate(); if (brain === b) brain = null; };
  let w; try { w = new Worker('js/listen-worker.js'); } catch { b.state = 'failed'; return b; }
  w.onerror = end; w.onmessage = ({ data }) => { if (data.ready) { b.state = 'ready'; b.onchange?.(); } else if (data.failed) end(); else { jobs.get(data.id)?.(data.note ? data : null); jobs.delete(data.id); } };
  b.run = sound => b.state !== 'ready' || jobs.size > 1 ? null : new Promise(r => { jobs.set(++id, r); w.postMessage({ id, sound }, [sound.buffer]); }); // too far behind: do without
  return brain = b;
}
// onnote times and expected(time) are seconds on the performance.now() clock, like Midi. Call it from a click.
async function start({ expected, onnote, onlevel, onstate, headphones = false }) {
  stop(); const mine = ++turn, say = state => onstate?.({ state, words: WORDS[state], chords: state === 'listening' }), md = globalThis.navigator?.mediaDevices, AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!md?.getUserMedia || !AC) return say('unsupported');
  say('asking'); const ctx = new AC(), me = { ctx, say, tracks: [] }; live = me; ctx.resume().catch(() => {}); let stream; // made before asking, while the click still counts
  try { stream = await md.getUserMedia({ audio: { ...HEAR, channelCount: 1 } }); } catch (e) { if (mine !== turn) return; end(me); return say(/NotAllowed|Security/.test(e?.name) ? 'blocked' : /NotFound|Overconstrained/.test(e?.name) ? 'none' : 'failed'); }
  if (mine !== turn) { for (const t of stream.getTracks()) t.stop(); return; }
  me.tracks = stream.getTracks(); const gone = () => { if (live === me) { end(me); say('none'); } }; for (const t of me.tracks) t.onended = gone; // unplugged, or taken away in the browser
  const b = chordBrain(), tell = () => { if (live === me) say(b.state === 'ready' ? 'listening' : b.state === 'failed' ? 'simple' : 'loading'); };
  let had = 0, zero = 0; const slow = Pitch.resampler(ctx.sampleRate), when = at => zero + at / Pitch.RATE;
  const ear = Pitch.ear({ expected: at => live === me ? expected(when(at)) : [], chord: s => b.run?.(s) || null, emit: n => { if (live === me) onnote?.(n.midi, when(n.at), n.sure); } });
  const sound = x => {
    if (live !== me) return; const y = slow(x); had += y.length; const here = performance.now() / 1000 - had / Pitch.RATE; zero = zero && here - zero < 0.25 ? Math.min(zero + 2e-6 * y.length, here) : here; // the least delayed block tells the time best. After a gap in the sound, start over
    let q = 0; for (const v of y) q += v * v; onlevel?.(Math.max(0, Math.min(1, (20 * Math.log10(Math.sqrt(q / (y.length || 1)) + 1e-9) + 60) / 50))); ear.push(y);
  };
  try {
    const from = ctx.createMediaStreamSource(stream); let node; me.from = from; await ctx.resume();
    try { await ctx.audioWorklet.addModule('js/listen-worker.js'); node = new AudioWorkletNode(ctx, 'piano-ear', { numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' }); node.port.onmessage = e => sound(e.data); }
    catch { node = ctx.createScriptProcessor(1024, 1, 1); node.onaudioprocess = e => sound(e.inputBuffer.getChannelData(0).slice()); } // older browsers
    if (live !== me) return; me.node = node; from.connect(node); node.connect(ctx.destination); // its output is silent; without a destination it wouldn't run
  } catch { if (live === me) { end(me); say('failed'); } return; }
  const awake = () => { if (live === me && ctx.state && ctx.state !== 'running') { end(me); say('paused'); } }; // a call or Siri on an iPad
  ctx.onstatechange = awake; awake(); if (live !== me) return;
  globalThis.Sound?.hush(!headphones); b.onchange = tell; tell();
}
function end(me) { if (live === me) live = null; for (const t of me.tracks) { t.onended = null; t.stop(); } me.from?.disconnect(); me.node?.disconnect(); if (me.node?.port) me.node.port.onmessage = null; me.ctx.close().catch(() => {}); globalThis.Sound?.hush(false); }
function stop() { turn++; const me = live; if (me) { end(me); me.say('stopped'); } }
globalThis.Listen = { WORDS, ACCURACY, QUIET, start, stop, on: () => !!live, headphones: v => { if (live) globalThis.Sound?.hush(!v); } };
}
