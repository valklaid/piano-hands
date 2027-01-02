// The doubtful bars of a sheet one by one: the original beside up to three readings (js/choices.js), to choose from, keep, or change by hand.
// js/editor.js owns the sheet and the original; js/check-view.js draws the cards. host: { box, doc(), did(result), undo(), look(doc, spot, signal, told) or null, focus(spot), hear(doc, bar, hand, done), hush(), hand(spot), leave() }
{
const key = s => s.bar + s.hand, NEXT = 550;
function create(host) {
  const v = CheckView.create(host.box), seen = new Map(), asked = new Map(); let spots = [], i = 0, done = new Map(), steps = [], choices = [], offers = new Map(), open = false, stop = null, timer = 0, slow = false, base = null, failed = false;
  const spot = () => spots[i], marked = (b, hand) => Reread.events(b, hand).some(x => x.n.unsure);
  const why = (b, hand) => { const q = ScoreEdit.check({ ...host.doc(), pickup: undefined, bars: [b] }).find(q => q.hand === hand); return q ? 'The beats don’t add up here.' : marked(b, hand) ? 'The reader was not sure here.' : ''; };
  // Every new reading of a bar, made once and kept. They are made one after the other, from the sheet as it was at the start: the learner may take bars out meanwhile.
  let line = Promise.resolve();
  function ask(s) {
    const k = key(s); if (!host.look || asked.has(k)) return asked.get(k); const mine = stop; const p = line.then(async () => { if (mine.signal.aborted) return; try { const l = await host.look(base, s, mine.signal, () => { if (!slow && open) { slow = true; show(); } }); if (!mine.signal.aborted) seen.set(k, [...(seen.get(k) || []), ...l]); slow = false; } catch (e) { if (e?.closed || mine.signal.aborted) return; console.error(e); failed = true; seen.set(k, seen.get(k) || []); } finally { if (open && !mine.signal.aborted && spot() && key(spot()) === k) show(); } });
    line = p; asked.set(k, p); return p;
  }
  function show() {
    const s = spot(); if (!s) return end(); const now = host.doc().bars[s.bar], k = key(s), busy = host.look && !seen.has(k);
    choices = done.has(k) && offers.get(k) || Choices.make(now, s.hand, seen.get(k) || [], { key: host.doc().key }); offers.set(k, choices);
    const cards = choices.map(c => `${c.kind}:${Reread.events(c.bar, s.hand).map(x => [x.t, x.n.midi, x.d]).join(' ')}`); // a card is drawn again only when its music is new
    if (v.sounding && !cards.includes(v.sounding)) { host.hush(); v.sounding = null; v.playing(null); }
    v.show({ n: i + 1, all: spots.length, bar: s.bar + 1, hand: s.hand, why: done.has(k) ? '' : failed && choices.length < 2 ? 'The note reader stopped, so there are no other readings. Change the notes by hand.' : why(now, s.hand), choices: choices.map((c, n) => ({ id: cards[n], kind: c.kind, label: n ? c.made ? 'Maybe' : 'Read again' : 'What the app read' })), picked: done.get(k) ?? null, busy: busy ? slow ? 'Getting the note reader ready. Only slow the first time…' : 'Looking for other readings…' : null, undo: steps.length > 0 });
    show.ids = cards;
  }
  const at = id => choices[show.ids.indexOf(id)];
  function go(n) { clearTimeout(timer); timer = 0; host.hush(); v.playing(null); i = n; const s = spot(); if (!s) return end(); host.focus(s); const was = asked.has(key(s)); if (!seen.has(key(s)) || !was) ask(s); show(); const next = spots[i + 1]; if (next && !seen.has(key(next))) Promise.resolve(asked.get(key(s))).then(() => { if (open && spots[i] === s) ask(next); }); }
  function end() {
    host.hush(); const left = spots.filter(s => !done.has(key(s))).length; v.done({ said: !spots.length ? 'Nothing is marked as unsure.' : !left ? 'Every doubtful bar is checked.' : left === 1 ? '1 bar was skipped. It keeps its mark.' : `${left} bars were skipped. They keep their marks.`, undo: steps.length > 0 });
  }
  function settle(doc, id) { const s = spot(); clearTimeout(timer); steps.push({ n: i, was: done.get(key(s)) }); done.set(key(s), id); host.did({ doc }); show(); timer = setTimeout(() => { if (open && spot() === s) go(i + 1); }, NEXT); }
  v.draw = async (el, id) => { const s = spot(), c = at(id); if (!c) return; const view = createScoreView(el, { only: s.hand, numbers: false, whole: true }), low = host.box.clientHeight < 300, { tempo, mid, pedal, ...bar } = c.bar; if (low) view.zoom(0.75); if (c.kind !== 'now') view.mark(Choices.differ(choices[0].bar, c.bar, s.hand).map(d => ({ ...d, bar: 0, hand: s.hand }))); await view.show({ ...host.doc(), pickup: undefined, bars: [bar] }); };
  // A bar that was checked already holds the reading picked then, so what the app read first has to be put back.
  v.onpick = id => { const s = spot(), c = at(id), was = s && done.get(key(s)); if (!s || !c || timer) return; if (was === id) return go(i + 1); settle(c.kind === 'now' && was === undefined ? Reread.keep(host.doc(), s.bar, s.hand) : Reread.take(host.doc(), s.bar, s.hand, c.bar), id); };
  v.onkeep = () => { if (timer || !show.ids?.length) return; done.has(key(spot())) ? go(i + 1) : v.onpick(show.ids[0]); };
  v.onplay = id => { const s = spot(), c = at(id); if (!c) return; if (v.sounding === id) { host.hush(); v.sounding = null; return v.playing(null); } v.sounding = id; v.playing(id); const d = host.doc(); host.hear({ ...d, bars: d.bars.map((b, n) => n === s.bar ? { ...b, [s.hand]: c.bar[s.hand] } : b) }, s.bar, () => { if (v.sounding === id) { v.sounding = null; v.playing(null); } }); };
  v.onhand = () => { clearTimeout(timer); timer = 0; host.hand(spot()); };
  v.onskip = () => go(i + 1); v.onback = () => i ? go(i - 1) : host.leave(); v.onclose = () => host.leave();
  v.onundo = () => { if (!steps.length) return; clearTimeout(timer); const { n, was } = steps.pop(), k = key(spots[n]); if (was === undefined) { done.delete(k); offers.delete(k); } else done.set(k, was); host.undo(); go(n); };
  const api = {
    // list: the bars to look at, [{ bar, hand }]. readings: what "Fix all" read already.
    start(list, readings) { stop?.abort(); stop = new AbortController(); asked.clear(); line = Promise.resolve(); if (readings) for (const [k, l] of readings) if (l) { seen.set(k, l); asked.set(k, Promise.resolve()); } spots = list; base = host.doc(); done = new Map(); steps = []; offers.clear(); open = true; failed = false; go(0); },
    // Back from changing by hand. from: the sheet when the learner went. That bar counts as checked when its own notes were changed and its beats add up. Another bar that was changed, or undone, is open again when it is in doubt.
    resume(from) {
      open = true; const s = spot(), doc = host.doc(); if (doc.bars.length !== from.bars.length) { seen.clear(); return api.start(Reread.unsure(doc)); } const doubts = new Set(Reread.unsure(doc).map(key)), changed = spots.filter(w => JSON.stringify(doc.bars[w.bar][w.hand]) !== JSON.stringify(from.bars[w.bar][w.hand])); if (!changed.length) return go(i);
      steps = []; for (const w of changed) { offers.delete(key(w)); if (w !== s && doubts.has(key(w))) done.delete(key(w)); } if (!changed.includes(s)) return go(i); const kept = Reread.keep(doc, s.bar, s.hand); if (Reread.unsure(kept).some(w => key(w) === key(s))) { done.delete(key(s)); return go(i); } done.set(key(s), 'hand'); if (doubts.has(key(s))) host.did({ doc: kept }); go(i + 1);
    },
    pause() { open = false; clearTimeout(timer); host.hush(); }, // the readings go on, for when the learner is back
    get on() { return spots.length > 0 && i < spots.length; }, get left() { return spots.length - done.size; },
    close() { open = false; clearTimeout(timer); stop?.abort(); seen.clear(); asked.clear(); offers.clear(); spots = []; done.clear(); steps = []; v.clear(); },
  }; return api;
}
globalThis.Checking = { create };
}
