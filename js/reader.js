// Reads the notes on one straightened staff with the homr model (https://github.com/liebharc/homr), and turns staves into bars of notes.
// Uses homr, licensed under AGPL-3.0; this file ports its decoding loop, so it is under AGPL-3.0 too. Model weights: CC BY-SA 4.0.
{
const LAYERS = 32, LONGEST = 600;
function create(ort, vocab) {
  let enc, dec;
  const best = t => { // the likeliest token and how sure the model is of it
    const d = t.data; let k = 0; for (let i = 1; i < d.length; i++) if (d[i] > d[k]) k = i; let s = 0; for (let i = 0; i < d.length; i++) s += Math.exp(d[i] - d[k]); return [k, 1 / s];
  };
  const others = (t, k, sure) => { // what else the length could be, with how likely it is: used when a bar doesn't add up
    if (sure > 0.9995) return; const d = t.data, list = []; for (let i = 0; i < d.length; i++) if (i !== k && /^(note|rest)_\d+\.*$/.test(vocab.rhythm[i])) { const p = Math.exp(d[i] - d[k]) * sure; if (p > 0.0005) list.push([vocab.rhythm[i], +p.toFixed(4)]); }
    return list.length ? list.sort((a, b) => b[1] - a[1]).slice(0, 4) : undefined;
  };
  return {
    async load(encoder, decoder) { const o = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }; enc = await ort.InferenceSession.create(encoder, o); dec = await ort.InferenceSession.create(decoder, o); },
    async read(image, tick) {
      const x = new Float32Array(image.data.length); for (let i = 0; i < x.length; i++) x[i] = (image.data[i] / 255 - 0.7931) / 0.1738;
      const context = (await enc.run({ input: new ort.Tensor('float32', x, [1, 1, 256, 1280]) })).output, short = new ort.Tensor('float32', context.data.slice(0, 512), [1, 1, 512]);
      const id = v => new ort.Tensor('int64', BigInt64Array.of(BigInt(v)), [1, 1]); let last = { rhythms: 1, pitchs: 0, lifts: 0, articulations: 0, slurs: 0 };
      let cache = Array.from({ length: LAYERS }, () => new ort.Tensor('float32', new Float32Array(0), [1, 8, 0, 64])); const out = [];
      for (let step = 0; step < LONGEST; step++) {
        const feed = { context: step ? short : context, cache_len: new ort.Tensor('int64', BigInt64Array.of(BigInt(step)), [1]) };
        for (const k in last) feed[k] = id(last[k]); cache.forEach((c, i) => { feed[`cache_in${i}`] = c; });
        const r = await dec.run(feed); cache = cache.map((_, i) => r[`cache_out${i}`]);
        const [rh, pr] = best(r.out_rhythms), [pi, pp] = best(r.out_pitchs), [li, pl] = best(r.out_lifts), [po] = best(r.out_positions), [ar] = best(r.out_articulations), [sl, ps] = best(r.out_slurs);
        if (rh === 2) break;
        out.push({ r: vocab.rhythm[rh], p: vocab.pitch[pi], l: vocab.lift[li], pos: vocab.position[po], s: vocab.slur[sl], sure: [pr, pp, pl, ps].map(v => +v.toFixed(3)), alt: /^(note|rest)/.test(vocab.rhythm[rh]) ? others(r.out_rhythms, rh, pr) : undefined, at: [...r.attention.data] });
        last = { rhythms: rh, pitchs: pi, lifts: li, articulations: ar, slurs: sl }; tick?.(step);
      }
      return out;
    },
  };
}
globalThis.Reader = { create };
}
