// Opens a PDF on this device and draws its pages, so they can be read like pictures. The library (vendor/pdf) is only fetched when a PDF is chosen.
{
const BASE = 'vendor/pdf/'; let lib = null;
const load = () => lib ||= import(new URL(BASE + 'pdf.min.mjs', document.baseURI).href).then(m => { m.GlobalWorkerOptions.workerSrc = new URL(BASE + 'pdf.worker.min.mjs', document.baseURI).href; return m; }).catch(e => { lib = null; console.error(e); throw new Error('The PDF reader could not be loaded. Check your connection, then try again.'); });
const WHY = { PasswordException: 'This PDF is locked with a password. Save a copy without the password, or add pictures of its pages.', InvalidPDFException: 'This PDF is damaged or was not saved fully. Download or export it again, then try once more.' };

// Gives { pages: [{ name, draw(longest) }], close }. draw gives a canvas whose longer side is that many pixels.
async function open(file) {
  const m = await load(), url = new URL(BASE, document.baseURI).href; let doc, task;
  try { task = m.getDocument({ data: new Uint8Array(await file.arrayBuffer()), wasmUrl: url, iccUrl: url, isEvalSupported: false, enableXfa: false }); doc = await task.promise; }
  catch (e) { console.error(e); task?.destroy(); throw new Error(WHY[e.name] || 'This PDF can’t be opened. Add pictures of its pages instead.'); }
  const draw = n => async longest => {
    const page = await doc.getPage(n), one = page.getViewport({ scale: 1 }), v = page.getViewport({ scale: longest / Math.max(one.width, one.height) }), c = Object.assign(document.createElement('canvas'), { width: Math.round(v.width), height: Math.round(v.height) });
    await page.render({ canvas: c, viewport: v, background: '#fff' }).promise; page.cleanup(); return c;
  };
  return { pages: Array.from({ length: doc.numPages }, (_, i) => ({ name: `Page ${i + 1}`, draw: draw(i + 1) })), close: () => task.destroy() };
}
globalThis.Pdf = { open };
}
