// Runs the note reader away from the page, so the lesson stays smooth while a picture is read.
importScripts('../reader/ort.wasm.min.js', 'reader.js');
let reader = null;
const HOME = new URL('../reader/', self.location.href).href, PARTS = { encoder: ['encoder-0.wasm'], decoder: ['decoder-0.wasm', 'decoder-1.wasm'], engine: ['ort-wasm-simd-threaded.wasm'] };
const SIZE = 85684485; // bytes in all of PARTS, for the progress bar
let got = 0;
async function bytes(name) {
  const r = await fetch(HOME + name); if (!r.ok) throw new Error(`${name}: ${r.status}`);
  if (!r.body) { const b = new Uint8Array(await r.arrayBuffer()); got += b.length; return b; }
  const chunks = [], from = r.body.getReader(); let n = 0;
  for (;;) { const { done, value } = await from.read(); if (done) break; chunks.push(value); n += value.length; got += value.length; postMessage({ type: 'loading', part: Math.min(1, got / SIZE) }); }
  const out = new Uint8Array(n); let at = 0; for (const c of chunks) { out.set(c, at); at += c.length; } return out;
}
const whole = async names => { const all = await Promise.all(names.map(bytes)), out = new Uint8Array(all.reduce((n, b) => n + b.length, 0)); let at = 0; for (const b of all) { out.set(b, at); at += b.length; } return out; };
async function load() {
  const [encoder, decoder, engine, vocab] = await Promise.all([whole(PARTS.encoder), whole(PARTS.decoder), whole(PARTS.engine), fetch(HOME + 'vocab.json').then(r => r.json())]);
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = engine.buffer; ort.env.wasm.wasmPaths = HOME;
  const r = Reader.create(ort, vocab); await r.load(encoder, decoder); return r;
}
onmessage = async e => {
  const { id, image } = e.data;
  try { reader ||= load(); const r = await reader; if (!image) return postMessage({ type: 'ready', id }); postMessage({ type: 'read', id, tokens: await r.read(image) }); }
  catch (err) { reader = null; got = 0; postMessage({ type: 'failed', id, message: String(err?.message || err) }); }
};
