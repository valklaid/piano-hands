// The app in another language. Every file keeps its English text: this script swaps it where it appears on the page. Tables are lang/<code>.json, { English: translated }; js/languages.js chooses one and loads it.
// {0} {1} in a table are changing parts, and can stand in another order in the translation. {C} {F♯} are note names, shown the way the learner chose (js/names.js).
{
const tables = {}, NOTE = /\{([A-G])([♯♭b#]*)\}/g, HOLE = /\{(\d+)\}/g, ATTRS = ['title', 'aria-label', 'alt', 'placeholder', 'aria-valuetext', 'aria-roledescription'];
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'NOSCRIPT']), SPLITS = [/(?<=^[A-G][♯♭]*(?: (?:sharp|flat|natural))?)(\s)(?=(?:on|in|just|\(treble\)|\(bass\)) )/, /(, )(?=(?:[\d¼-¾⅐-⅞]|half |one |three |a )[^,;]*beats?$)/, /(\s\([^)]*\)$)/, /((?<=[.?!…|])\s+|\s*[|·•]\s*)/, /((?<=[:;])\s+)/, /(, )/], MOST = 5000;
let now = 'en', rough = 0, known = new Map(), cache = new Map(), style = '', roots = [];
const missed = new Set(), NUMBER = { no: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 },
  letters = t => /\p{L}{2}/u.test(t), wordsOf = t => t.match(/\p{L}[\p{L}’']*/gu) || [];
const STOP = { ja: '。', zh: '。', th: ' ' };
const names = () => globalThis.Names, plain = t => t.replace(NOTE, '$1$2');
// The same text as it stands on the page when the learner reads Do Re Mi.
function inDo(t) { const n = names(); if (!n) return t; const was = n.style; n.set('do'); try { return n.say(t); } finally { n.set(was); } }
function load(code, table) {
  const whole = new Map(), found = new Map(); // found: a fixed word -> the texts with holes that have it
  // Two kinds of text also stand without their ends: the start of "Treble staff{0}{1}." and "{0}, tied to the next one".
  const all = {}; for (const en of Object.keys(table || {})) { let to; try { to = table[en]; } catch { continue; } if (typeof to !== 'string') continue; all[en] = to; const cut = en.replace(/\{\d\}\{\d\}\.$|^, (?=\{0\})/, ''); if (cut !== en) { const own = cut[0] === '{' ? to.replace(/^[,،、，]\s*/, '') : to.replace(/\{\d\}\{\d\}[.。।۔]?$/, ''); if (own !== to) all[cut] ??= own; } }
  for (const en of Object.keys(all)) {
    let to; try { to = all[en]; } catch { continue; } if (typeof to !== 'string' || !to.trim() || !en || (to.match(HOLE) || []).some(h => !en.includes(h))) continue;
    const abc = plain(en).trim(), keys = [abc]; const other = inDo(abc); if (other !== abc) keys.push(other);
    for (const key of keys) {
      if (!key.match(HOLE)) { if (!whole.has(key)) whole.set(key, to); continue; }
      if (/^\{0\} \p{Lu}[^{]*[.!?]$/u.test(key)) { const own = key.slice(4); if (!whole.has(own)) whole.set(own, to.replace('{0}', '').trim()); } // a sentence that sometimes follows another one
      const fixed = wordsOf(key.replace(HOLE, ' ')); if (!fixed.length) continue;
      const order = [], parts = key.split(HOLE).map((x, i) => i % 2 ? (order.push(+x), '([^]*?)') : x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      let re; try { re = new RegExp(`^${parts.join('')}$`, 'u'); } catch { re = new RegExp(`^${parts.join('')}$`); }
      // The longest word that stands free: one that touches a hole can be longer on the page.
      const free = wordsOf(key.replace(/[\p{L}’']*\{\d+\}[\p{L}’']*/gu, ' ')), word = free.sort((a, b) => b.length - a.length)[0] || '';
      if (!found.has(word)) found.set(word, []); found.get(word).push({ re, order, to, open: /^\{\d/.test(key), size: key.replace(HOLE, '').length, fixed: fixed.length, place: key === 'on {0}', tail: /[.!?] \{\d+\}$/.test(key), note: /^(very low|very high|low|high|deepest) \{0\}$/.test(key) });
    }
  }
  for (const l of found.values()) l.sort((a, b) => b.size - a.size);
  tables[code] = { whole, found }; if (code === now) again();
}
const noted = v => v.split(/[\s,]+/).every(w => /^(?:[A-G]|Do|Re|Mi|Fa|Sol|La|Si)[♯♭♮]*\d?$|^\P{L}*$/u.test(w)); // only note names and numbers
const fill = (to, values) => { const n = names(); return to.replace(NOTE, (_, l, sign) => (n ? n.note(l) : l) + sign).replace(HOLE, (_, i) => values?.[i] ?? ''); };
function look(t, deep) { if (/^[:;,] \p{L}/u.test(t)) { const whole = tables[now].whole.get(t), rest = whole === undefined && !/^, \{?(?:then|and|finger|tied)/.test(t) ? part(t.slice(2), deep + 1) : null; if (rest !== null) return t.slice(0, 2) + rest; }
  const to = find(t, deep); if (to !== null || !/^\p{L}/u.test(t)) return to; // "easy" for "Easy"
  const up = t[0].toUpperCase(), other = (up === t[0] ? t[0].toLowerCase() : up) + t.slice(1), s = find(other, deep); if (s === null) return null; return up === t[0] ? s[0].toLocaleUpperCase(now) + s.slice(1) : now === 'de' ? s : s[0].toLocaleLowerCase(now) + s.slice(1);
}
function find(t, deep) { // the translation of one text without outer spaces, or null
  const table = tables[now]; const to = table.whole.get(t); if (to !== undefined) return fill(to);
  const black = /^([A-G]|Do|Re|Mi|Fa|Sol|La|Si) (sharp|flat|natural)$/.exec(t); if (black) return black[1] + { sharp: '♯', flat: '♭', natural: '♮' }[black[2]]; // "3 sharps" is a count, "G sharp" is a note
  const seen = new Set(['']), l = [...(table.found.get('') || [])]; for (const w of wordsOf(t)) if (!seen.has(w)) { seen.add(w); const more = table.found.get(w); if (more) l.push(...more); }
  if (seen.size > 2) l.sort((a, b) => b.size - a.size);
  // Each way of reading the text: one that leaves no English inside wins, else the first that fits.
  const start = rough; let spare = null, cost = 0; const clean = to => { if (to === null) return false; if (rough === start) return true; if (spare === null || rough < cost) { spare = to; cost = rough; } rough = start; return false; };
  if (/[.!?] \S/.test(t)) { // a known piece of several sentences, with something after or before it
    const parts = t.split(/(?<=[.!?]) /); for (let k = parts.length - 1; k > 1; k--) for (const i of [0, parts.length - k]) { const known = table.whole.get(parts.slice(i, i + k).join(' ')); if (known === undefined) continue; const rest = (i ? parts.slice(0, i) : parts.slice(k)).join(' '), other = part(rest, deep + 1) ?? (rough++, rest), to = i ? `${other} ${fill(known)}` : `${fill(known)} ${other}`; if (clean(to)) return to; } }
  if (/ with finger \d.*(?:, then | and )/.test(t) && !/[.:?!] ./.test(t) && /^[A-GDRMFSL]\S* /.test(t)) { // C with finger 1 and E with finger 3, then ...
    const to = t.split(/(, then | and )/).map((x, i) => i % 2 ? (x[0] === ',' ? part(', then', deep + 1) || x.trimEnd() : ' ' + (part('and', deep + 1) || 'and')) + ' ' : part(x, deep + 1) ?? (rough++, x)).join(''); if (clean(to)) return to; }
  const holes = strict => { for (const p of l) {
    const m = p.re.exec(t); if (!m) continue; const values = {}; let good = true;
    p.order.forEach((k, i) => { const v = m[i + 1]; values[k] = v; if (strict && !(p.tail && i === p.order.length - 1) && /[.?!:]\s+\S| · |[^.][.;?!:]$/.test(v)) good = false; if (p.note && !noted(v) || p.place && v.includes(',')) good = false; if (!letters(v) || !good) return; if (Object.hasOwn(NUMBER, v)) { values[k] = NUMBER[v]; return; } const to = deep < 10 ? part(v, deep + 1) : null; if (to !== null) values[k] = to; else if (noted(v)) return; else if (rough++, strict && v.includes(', ') || p.fixed < 2 && (p.open || wordsOf(v).length > 4)) good = false; });
    const to = good ? fill(p.to, values) : null; if (clean(to)) return to; if (!good) rough = start;
  } return null; };
  const first = holes(true); if (first !== null) return first; // a changing part never runs over the end of a sentence, unless nothing else fits
  const end = /^([^]*[^.])([.:;!?])$/.exec(t);
  if (!end && deep < 1) { const to = tables[now].whole.get(t + '.'); if (to !== undefined) return fill(to).replace(/[.。।۔]$/, ''); } // the same words are also used without their full stop
  if (deep < 10) for (const cut of SPLITS) { // several texts joined into one
    const parts = t.split(cut); if (parts.length < 3) continue; let known = 0, lost = 0;
    const out = parts.map((x, i) => { if (i % 2 || !letters(x)) return x; const to = part(x, deep + 1); if (to === null) { if (!noted(x)) rough++; lost++; return x; } known++; return to; }).join(''); if (known && known >= lost) { if (clean(out)) return out; } else rough = start;
  }
  if (end && deep < 10) { const to = look(end[1], deep + 1); if (to !== null) { const out = to + (end[2] === '.' && STOP[now] || end[2]); if (clean(out)) return out; } else rough = start; }
  if (spare === null) { const last = holes(false); if (last !== null) return last; }
  if (spare !== null) rough = cost; return spare;
}
function part(v, deep) { const m = /^(\s*)([^]*?)(\s*)$/.exec(v), was = rough, had = deep && known.get(m[2]); if (had) rough += had.rough; const to = had ? had.to : look(m[2], deep); if (deep && !had) known.set(m[2], { to, rough: rough - was }); return to === null ? null : m[1] + to + m[3]; }
function say(text) {
  if (now === 'en' || typeof text !== 'string' || !text || !tables[now]) return text;
  const s = names()?.style || ''; if (s !== style) { style = s; cache.clear(); }
  const had = cache.get(text); if (had !== undefined) return had;
  let out = text; try { if (letters(text) || tables[now].whole.has(text.trim())) { const flat = text.replace(/(\S)\s+(?=\S)/g, '$1 '), to = (known.clear(), rough = 0, part(flat, 0)); if (to !== null) out = to.replace(/([^.])\.\.(?!\.)/g, '$1.'); else if (letters(text)) missed.add(text.trim()); } } catch { out = text; }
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
globalThis.Tongue = { load, say, watch, missed, get said() { return [...cache]; }, has: code => code === 'en' || !!tables[code], set: code => { now = code === 'en' || tables[code] ? code : 'en'; again(); return now; }, get now() { return now; }, get rtl() { return now === 'ar'; } };
}
