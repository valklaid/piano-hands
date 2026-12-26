// Two jobs in one file. As an audio worklet it passes on the microphone's sound; as a worker it runs the chord model, away from the page.
if (globalThis.registerProcessor) {
  registerProcessor('piano-ear', class extends AudioWorkletProcessor {
    constructor() { super(); this.box = new Float32Array(1024); this.n = 0; }
    process([input]) { const x = input[0]; if (x) { this.box.set(x, this.n); this.n += x.length; if (this.n >= 1024) { this.port.postMessage(this.box, [this.box.buffer]); this.box = new Float32Array(1024); this.n = 0; } } return true; }
  });
} else {
  importScripts('../reader/ort.wasm.min.js', 'pitch.js');
  const at = p => new URL('../' + p, self.location.href).href, get = async p => { const r = await fetch(at(p)); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.arrayBuffer(); };
  const ready = Promise.all([get('listen/basic-pitch.wasm'), get('reader/ort-wasm-simd-threaded.wasm')]).then(async ([model, engine]) => {
    ort.env.logLevel = 'error'; ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = engine; ort.env.wasm.wasmPaths = at('reader/');
    const run = await Pitch.chordModel(ort, new Uint8Array(model)); await run(new Float32Array(Pitch.MODEL)); postMessage({ ready: true }); return run; // the first run is the slowest
  });
  ready.catch(e => postMessage({ failed: String(e?.message || e) }));
  let last = ready; // one at a time, in order
  onmessage = ({ data: { id, sound } }) => { last = last.then(() => ready).then(run => run(sound)).then(r => { const note = r.note.slice(), onset = r.onset.slice(); postMessage({ id, note, onset }, [note.buffer, onset.buffer]); }).catch(() => postMessage({ id })); };
}
