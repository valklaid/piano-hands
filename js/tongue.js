// The app in another language. Every file keeps its English text: this script swaps it where it appears on the page. Tables are lang/<code>.json, { English: translated }; js/languages.js chooses one and loads it.
// {0} {1} in a table are changing parts, and can stand in another order in the translation. {C} {F♯} are note names, shown the way the learner chose (js/names.js).
{
const tables = {}, NOTE = /\{([A-G])([♯♭b#]*)\}/g, HOLE = /\{(\d+)\}/g, ATTRS = ['title', 'aria-label', 'alt', 'placeholder', 'aria-valuetext', 'aria-roledescription'];
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'NOSCRIPT']), SPLITS = [/(\s\([^)]*\)$)/, /((?<=[.?!…|])\s+|\s*[|·•]\s*)/, /((?<=[:;])\s+)/, /(, )/], MOST = 5000;
let now = 'en', cache = new Map(), style = '', roots = [];
const missed = new Set(), letters = t => /\p{L}{2}/u.test(t), wordsOf = t => t.match(/\p{L}[\p{L}’']*/gu) || [];
const names = () => globalThis.Names, plain = t => t.replace(NOTE, '$1$2');
// The same text as it stands on the page when the learner reads Do Re Mi.
function inDo(t) { const n = names(); if (!n) return t; const was = n.style; n.set('do'); try { return n.say(t); } finally { n.set(was); } }
function load(code, table) {
  const whole = new Map(), found = new Map(); // found: a fixed word -> the texts with holes that have it
  for (const en of Object.keys(table || {})) {
    let to; try { to = table[en]; } catch { continue; } if (typeof to !== 'string' || !to.trim() || !en || (to.match(HOLE) || []).some(h => !en.includes(h))) continue;
    const abc = plain(en).trim(), keys = [abc]; const other = inDo(abc); if (other !== abc) keys.push(other);
    for (const key of keys) {
      if (!key.match(HOLE)) { if (!whole.has(key)) whole.set(key, to); continue; }
      const fixed = wordsOf(key.replace(HOLE, ' ')); if (!fixed.length) continue;
      const order = [], parts = key.split(HOLE).map((x, i) => i % 2 ? (order.push(+x), '([^]*?)') : x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      let re; try { re = new RegExp(`^${parts.join('')}$`, 'u'); } catch { re = new RegExp(`^${parts.join('')}$`); }
      // The longest word that stands free: one that touches a hole can be longer on the page.
      const free = wordsOf(key.replace(/[\p{L}’']*\{\d+\}[\p{L}’']*/gu, ' ')), word = free.sort((a, b) => b.length - a.length)[0] || '';
      if (!found.has(word)) found.set(word, []); found.get(word).push({ re, order, to, open: /^\{\d/.test(key), size: key.replace(HOLE, '').length, fixed: fixed.length });
    }
  }
  for (const l of found.values()) l.sort((a, b) => b.size - a.size);
  tables[code] = { whole, found }; if (code === now) again();
}
const noted = v => v.split(/[\s,]+/).every(w => /^(?:[A-G]|Do|Re|Mi|Fa|Sol|La|Si)[♯♭]*\d?$|^\P{L}*$/u.test(w)); // only note names and numbers
const fill = (to, values) => { const n = names(); return to.replace(NOTE, (_, l, sign) => (n ? n.note(l) : l) + sign).replace(HOLE, (_, i) => values?.[i] ?? ''); };
function look(t, deep) { const to = find(t, deep); if (to !== null || !/^\p{L}/u.test(t)) return to; // "easy" for "Easy"
  const up = t[0].toUpperCase(), other = (up === t[0] ? t[0].toLowerCase() : up) + t.slice(1), s = find(other, deep); if (s === null) return null; return up === t[0] ? s[0].toUpperCase() + s.slice(1) : now === 'de' ? s : s[0].toLowerCase() + s.slice(1);
}
function find(t, deep) { // the translation of one text without outer spaces, or null
  const table = tables[now]; const to = table.whole.get(t); if (to !== undefined) return fill(to);
  const seen = new Set(['']), l = [...(table.found.get('') || [])]; for (const w of wordsOf(t)) if (!seen.has(w)) { seen.add(w); const more = table.found.get(w); if (more) l.push(...more); }
  if (seen.size > 2) l.sort((a, b) => b.size - a.size);
  const holes = strict => { for (const p of l) {
    const m = p.re.exec(t); if (!m) continue; const values = {}; let good = true;
    p.order.forEach((k, i) => { const v = m[i + 1]; values[k] = v; if (strict && /[.?!:]\s+\S| · |[^.][.?!:]$/.test(v)) good = false; if (!letters(v) || !good) return; const to = deep < 3 ? part(v, deep + 1) : null; if (to !== null) values[k] = to; else if (noted(v)) return; else if (strict && v.includes(', ') || p.fixed < 2 && (p.open || wordsOf(v).length > 4)) good = false; });
    if (good) return fill(p.to, values);
  } return null; };
  const first = holes(true); if (first !== null) return first; // a changing part never runs over the end of a sentence, unless nothing else fits
  const end = /^([^]*[^.])([.:!?])$/.exec(t);
  if (!end && deep < 1) { const to = tables[now].whole.get(t + '.'); if (to !== undefined) return fill(to).replace(/[.。।۔]$/, ''); } // the same words are also used without their full stop
  if (deep < 3) for (const cut of SPLITS) { // several texts joined into one
    const parts = t.split(cut); if (parts.length < 3) continue; let known = 0, lost = 0;
    const out = parts.map((x, i) => { if (i % 2 || !letters(x)) return x; const to = part(x, deep + 1); if (to === null) { lost++; return x; } known++; return to; }); if (known && known >= lost) return out.join('');
  }
  if (end && deep < 3) { const to = look(end[1], deep + 1); if (to !== null) return to + end[2]; }
  return holes(false);
}
function part(v, deep) { const m = /^(\s*)([^]*?)(\s*)$/.exec(v); const to = look(m[2], deep); return to === null ? null : m[1] + to + m[3]; }
function say(text) {
  if (now === 'en' || typeof text !== 'string' || !text || !tables[now]) return text;
  const s = names()?.style || ''; if (s !== style) { style = s; cache.clear(); }
  const had = cache.get(text); if (had !== undefined) return had;
  let out = text; try { if (letters(text) || tables[now].whole.has(text.trim())) { const flat = text.replace(/(\S)\s+(?=\S)/g, '$1 '), to = part(flat, 0); if (to !== null) out = to; else if (letters(text)) missed.add(text.trim()); } } catch { out = text; }
  if (cache.size >= MOST) cache.clear(); cache.set(text, out); return out;
}
/* ---------- the page ---------- */
const kept = new WeakMap(); // node -> { what: { en, out } }
function put(node, what, value, write) {
  if (value === null || value === undefined) return; let k = kept.get(node); if (!k) kept.set(node, k = {});
  const r = k[what]; if (!r) k[what] = { en: value, out: value }; else if (value !== r.out) r.en = value;
  const it = k[what], to = say(it.en); it.out = to; if (to !== value) write(to);
}
const off = e => SKIP.has(e.tagName?.toUpperCase?.()) || e.getAttribute?.('translate') === 'no' || (e.getAttribute?.('contenteditable') ?? 'false') !== 'false';
const outside = e => { for (; e && e.nodeType !== 9; e = e.parentNode) if (e.nodeType === 1 && (off(e) || e.hasAttribute?.('data-say'))) return true; return false; };
const text = n => put(n, 'data', n.data, t => { n.data = t; });
const attr = (e, a) => put(e, a, e.getAttribute(a), t => e.setAttribute(a, t));
function tree(n) {
  if (n.nodeType === 3) return text(n); if (n.nodeType !== 1 && n.nodeType !== 9 && n.nodeType !== 11) return;
  if (n.nodeType === 1) { if (off(n)) return; if (n.hasAttribute?.('data-say')) return sentence(n); for (const a of ATTRS) if (n.hasAttribute ? n.hasAttribute(a) : n.getAttribute(a) !== null) attr(n, a); if (n.tagName.toUpperCase() === 'INPUT' && /^(button|submit|reset)$/.test(n.type || n.getAttribute('type'))) put(n, 'value', n.value, t => { n.value = t; }); }
  for (const c of n.childNodes) tree(c);
}
// A sentence with bold words or links in it, marked data-say in index.html, is one text: "Press <0>Start</0>." The marked parts can stand in another order in the translation.
const whole = new WeakMap();
function sentence(e) {
  let w = whole.get(e); if (!w) { const kids = [], en = [...e.childNodes].map(c => c.nodeType === 3 ? c.data : `<${kids.push(c) - 1}>${c.textContent}</${kids.length - 1}>`).join(''); whole.set(e, w = { en, kids }); }
  const flat = w.en.replace(/\s+/g, ' ').trim(), n = names(), to = now === 'en' ? flat : say(flat), text = to === flat && n ? n.say(flat) : to; if (w.shown === text) return; w.shown = text;
  const rest = new Set(w.kids.keys()), out = []; let at = 0;
  for (const m of text.matchAll(/<(\d+)>([^]*?)<\/\1>/g)) { const k = w.kids[+m[1]]; out.push(text.slice(at, m.index)); if (k && rest.delete(+m[1])) { k.textContent = m[2]; out.push(k); } else out.push(m[2]); at = m.index + m[0].length; } out.push(text.slice(at));
  e.replaceChildren(...out.filter(x => x !== ''));
}
function watch(root) {
  if (!outside(root)) tree(root);
  const seen = l => { if (now === 'en' && !busy.has(root)) return; for (const m of l) { const n = m.target; if (m.type === 'childList') { if (m.addedNodes.length && !outside(n)) for (const c of m.addedNodes) tree(c); } else if (outside(m.type === 'attributes' ? n : n.parentNode)) continue; else if (m.type === 'attributes') attr(n, m.attributeName); else text(n); } };
  const eye = new MutationObserver(seen); eye.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS }); roots.push(root);
  return () => { eye.disconnect(); roots = roots.filter(r => r !== root); };
}
const busy = new WeakSet(); // pages that have been in another language: their English must be kept up to date
function again() { cache.clear(); for (const r of roots) { if (now !== 'en') busy.add(r); if (!outside(r)) tree(r); } }
globalThis.Tongue = { load, say, watch, missed, has: code => code === 'en' || !!tables[code], set: code => { now = code === 'en' || tables[code] ? code : 'en'; again(); return now; }, get now() { return now; }, get rtl() { return now === 'ar' || now === 'ur'; } };
}
