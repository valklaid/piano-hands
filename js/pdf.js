// Opens a PDF on this device and draws its pages, so they can be read like pictures. The library (vendor/pdf) is only fetched when a PDF is chosen.
{
const BASE = 'vendor/pdf/'; let lib = null;
const table = () => globalThis.SIGN_TABLE ? null : new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src: 'js/sign-table.js', onload: ok, onerror: () => no(new Error('sign-table.js')) }))); // how signs look in ten music fonts
const load = () => lib ||= Promise.all([import(new URL(BASE + 'pdf.min.mjs', document.baseURI).href), table()]).then(([m]) => { m.GlobalWorkerOptions.workerSrc = new URL(BASE + 'pdf.worker.min.mjs', document.baseURI).href; return m; }).catch(e => { lib = null; console.error(e); throw new Error('The PDF reader could not be loaded. Check your connection, then try again.'); });
const WHY = { PasswordException: 'This PDF is locked with a password. Save a copy without the password, or add pictures of its pages.', InvalidPDFException: 'This PDF is damaged or was not saved fully. Download or export it again, then try once more.' };

// Gives { pages: [{ name, draw(longest), marks(), of: [file, page] }], close }. draw gives a canvas whose longer side is that many pixels.
async function open(file) {
  const m = await load(), url = new URL(BASE, document.baseURI).href; let doc, task;
  try { task = m.getDocument({ data: new Uint8Array(await file.arrayBuffer()), wasmUrl: url, iccUrl: url, isEvalSupported: false, enableXfa: false, fontExtraProperties: true, disableFontFace: true, useSystemFonts: true }); doc = await task.promise; }
  catch (e) { console.error(e); task?.destroy(); throw new Error(WHY[e.name] || 'This PDF can’t be opened. Add pictures of its pages instead.'); }
  const draw = n => async longest => {
    const page = await doc.getPage(n), one = page.getViewport({ scale: 1 }), v = page.getViewport({ scale: longest / Math.max(one.width, one.height) }), c = Object.assign(document.createElement('canvas'), { width: Math.round(v.width), height: Math.round(v.height) });
    await page.render({ canvas: c, viewport: v, background: '#fff' }).promise; page.cleanup(); return c;
  };
  const marks = n => async () => { // what the file says is on the page: see js/pdf-marks.js
    const page = await doc.getPage(n), v = page.getViewport({ scale: 1 }), ops = await page.getOperatorList(), fonts = new Map(); for (let i = 0; i < ops.fnArray.length; i++) if (ops.fnArray[i] === m.OPS.setFont) fonts.set(ops.argsArray[i][0], null);
    await Promise.all([...fonts.keys()].map(id => Promise.race([new Promise(ok => page.commonObjs.get(id, f => { fonts.set(id, f); ok(); })), new Promise(ok => setTimeout(ok, 3000))])));
    const out = PdfMarks.collect(ops, { OPS: m.OPS, view: v.transform, w: v.width, h: v.height, fontOf: id => fonts.get(id), outline: (f, g) => { try { return page.commonObjs.get(f.loadedName + '_path_' + g.fontChar)?.path; } catch { return null; } } }); page.cleanup(); return out;
  };
  return { pages: Array.from({ length: doc.numPages }, (_, i) => ({ name: `Page ${i + 1}`, draw: draw(i + 1), marks: marks(i + 1), of: [file, i] })), close: () => task.destroy() };
}
globalThis.Pdf = { open };
}
