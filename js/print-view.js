// The window that turns a song into a PDF for paper. PrintView.open(song, save): save(filename, blob) -> Promise(false when it wasn't saved).
{
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const US = /-(US|CA|MX|PH|CO|CL|VE|GT|CR|PA|DO|SV|NI|PR)\b/i; // where paper is US Letter
const fileName = title => `${String(title).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Piano hands'}.pdf`;
function open(song, save, letters = false) {
  const from = document.activeElement, d = el('dialog', { id: 'printbox', className: 'askbox' }); d.setAttribute('aria-labelledby', 'printtitle'); let busy = false;
  const paper = el('select', { id: 'printpaper' }, new Option('A4', 'a4'), new Option('US Letter', 'letter')); paper.value = US.test(navigator.language || '') ? 'letter' : 'a4';
  const tick = (id, text, on) => { const i = el('input', { type: 'checkbox', id, checked: on }); return [i, el('label', {}, el('span', { textContent: text }), i)]; };
  const [fingers, l1] = tick('printfingers', 'Finger numbers', true), [inside, l2] = tick('printletters', 'Letters inside the notes', letters), [big, l3] = tick('printbig', 'Bigger notes', false);
  const say = el('p', { className: 'hint', role: 'status' }), bar = el('progress', { max: 1, value: 0, hidden: true, ariaLabel: 'Making the PDF' }), yes = el('button', { id: 'printyes', className: 'lead', textContent: 'Make the PDF' });
  const form = [paper, fingers, inside, big, yes];
  yes.onclick = async () => {
    busy = true; for (const f of form) f.disabled = true; bar.hidden = false; say.textContent = 'Making the PDF…'; let ok = true;
    try { const blob = await PrintSheet.pdf(song, { paper: paper.value, fingers: fingers.checked, letters: inside.checked, big: big.checked, progress: v => { bar.value = v; } }); if (!d.open) return; ok = await save(fileName(song.title), blob); say.textContent = ok === false ? 'The PDF was not saved. Press the button to try again.' : 'Saved. Open the PDF and print it.'; }
    catch (e) { console.error(e); say.textContent = 'The PDF could not be made. Check your connection and try again.'; }
    busy = false; bar.hidden = true; for (const f of form) f.disabled = false; yes.focus();
  };
  const name = el('p', { textContent: song.title }); name.setAttribute('translate', 'no');
  d.append(el('div', { className: 'top' }, el('h2', { id: 'printtitle', textContent: 'Print the sheet' }), name),
    el('div', { className: 'rows' }, el('label', {}, el('span', { textContent: 'Paper' }), paper), l1, l2, l3), say, bar, el('div', { className: 'act' }, el('button', { textContent: 'Close', onclick: () => d.close() }), yes));
  d.onclose = () => { d.remove(); from?.isConnected && from.focus?.({ preventScroll: true }); }; document.body.append(d); d.showModal(); yes.focus();
}
globalThis.PrintView = { open, fileName };
}
