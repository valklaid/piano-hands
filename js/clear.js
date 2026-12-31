// Sharpens one staff before it is read: a small network, trained for this app on staffs that were made small, blurry and noisy on purpose (tools/clear/).
// It works on the canvas js/staves.js cuts (1280 by 256, 0 is black), and gives the same canvas back with clean black notes on white.
{
const W = 1280, H = 256;
// Paper becomes 0 and the darkest ink 1, so shadows and grey paper don't matter. The same as norm() in tools/clear/hurt.py.
function norm(data) {
  const all = new Uint32Array(256), page = new Uint32Array(256); let n = 0;
  for (const v of data) { const i = v < 0 ? 0 : v > 255 ? 255 : Math.round(v); all[i]++; if (v < 254.5) { page[i]++; n++; } }
  const at = (h, count, share) => { let left = (count - 1) * share; for (let i = 0; i < 256; i++) { left -= h[i]; if (left < 0) return i; } return 255; };
  const paper = Math.max(n > 100 ? at(page, n, 0.75) : 255, at(all, data.length, 0.6)), dark = at(all, data.length, 0.01), wide = Math.max(30, paper - dark), out = new Float32Array(data.length);
  for (let i = 0; i < out.length; i++) { const v = (paper - data[i]) / wide; out[i] = v < -0.2 ? -0.2 : v > 1.3 ? 1.3 : v; }
  return out;
}
function create(ort) {
  let net = null;
  return {
    async load(bytes) { net = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }); },
    async run(data) {
      const out = (await net.run({ x: new ort.Tensor('float32', norm(data), [1, 1, H, W]) })).y.data, clean = new Float32Array(out.length);
      for (let i = 0; i < clean.length; i++) { const v = 255 * (1 - out[i]); clean[i] = v < 0 ? 0 : v > 255 ? 255 : v; }
      return clean;
    },
  };
}
globalThis.Clear = { create, norm };
}
