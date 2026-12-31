// The learner's note names: C D E, or Do Re Mi (Do is always C). Everything stays written in letters, in lessons, songs and saved progress; only what is shown or read aloud goes through here.
// Names.note('F♯') for one note, Names.say(text) for words with notes in them. Both leave text alone for C D E, and doing them twice changes nothing more.
{
const DO = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
let style = 'abc';
const note = n => style === 'do' ? String(n).replace(/^[A-G](?=[♯♭]*-?\d?$)/, l => DO[l]) : n;
// "A" is also a word. In the middle of a sentence a capital A is always the note; at the start it is the note only before one of these.
const STARTS = /(?:^|[.?!|:;"“(]\s*)$/, NOTE_A = /^(?:$|[.,;:!?)/–-]| (?:to|and|or|is|(?:major|minor)(?! (?:chord|scale|key|third|sixth|triad))|natural (?:minor|and)|harmonic|melodic|sharp or B|flat or G)(?!\p{L}))/u;
const FOUND = /(?<![\p{L}\p{N}♯♭])(an? |An )?([A-G])(♯♯|♭♭|[♯♭])?(7|s)?(?![\p{L}\p{N}♯♭])/gu;
function say(text) {
  if (style !== 'do' || !text) return text;
  return text.replace(FOUND, (all, an = '', l, sign = '', more = '', at) => {
    const before = text.slice(0, at); if (/\bStart $/.test(before) && /^[AB]$/.test(all)) return all; // Start A and Start B are places in a piece
    if (l === 'A' && !an && !sign && STARTS.test(before) && (more === 's' || !more && !NOTE_A.test(text.slice(at + 1)))) return all;
    return `${an && `${an[0]} `}${DO[l]}${sign}${more === 's' ? ' keys' : more}`;
  }).replace(/\b(l)etter(s?)\b/gi, (_, l, s) => `${l === 'L' ? 'N' : 'n'}ame${s}`);
}
// The words that are already in the page (index.html), marked with data-names: written again from the original each time the names change.
const first = new WeakMap();
function page(root = document) {
  const put = (node, now, set) => { if (!first.has(node)) first.set(node, now); set(say(first.get(node))); };
  for (const box of root.querySelectorAll('[data-names]')) {
    const walk = document.createTreeWalker(box, 4); while (walk.nextNode()) if (!walk.currentNode.parentElement.closest('[data-say]')) put(walk.currentNode, walk.currentNode.data, t => { if (walk.currentNode.data !== t) walk.currentNode.data = t; });
    for (const e of box.querySelectorAll('[aria-label]')) put(e, e.getAttribute('aria-label'), t => e.setAttribute('aria-label', t));
  }
}
globalThis.Names = { note, say, page, set: s => { style = s === 'do' ? 'do' : 'abc'; }, get style() { return style; } };
}
