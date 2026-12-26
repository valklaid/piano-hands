// The colours of the hands, and the pair of colours that tells left from right on keys and notes (values in app.css, under [data-pair]).
{
const PAIRS = { red: { right: 'Blue', left: 'red' }, orange: { right: 'Blue', left: 'orange' }, green: { right: 'Purple', left: 'green' } };
// Skin: every second step of the Monk Skin Tone Scale by Ellis Monk (CC BY 4.0).
const HANDS = [
  { id: 'tone-2', name: 'Very light skin', skin: '#f3e7db' }, { id: 'tone-4', name: 'Light skin', skin: '#eadaba' }, { id: 'tone-6', name: 'Medium skin', skin: '#a07e56' }, { id: 'tone-8', name: 'Dark skin', skin: '#604134' }, { id: 'tone-10', name: 'Very dark skin', skin: '#292420' },
  { id: 'blue-red', name: 'Blue and red', pair: 'red', right: '#3f7bff', left: '#f4503c' }, { id: 'blue-orange', name: 'Blue and orange', pair: 'orange', right: '#3f7bff', left: '#ff9430' }, { id: 'purple-green', name: 'Purple and green', pair: 'green', right: '#9a62ff', left: '#35bd72' },
];
const USUAL = 'tone-4', of = id => HANDS.find(h => h.id === id) || HANDS.find(h => h.id === USUAL);
const step = (id, d, safe) => { const list = HANDS.filter(h => !safe || !h.pair || h.pair === 'orange'), i = list.indexOf(of(id)); return list[(i < 0 ? 0 : i + d + list.length) % list.length].id; }; // colour-blind mode leaves out the two pairs that are hard to tell apart
const pairFor = saved => saved.safe ? 'orange' : of(saved.paint).pair || 'red'; // colour-blind mode wins on the keys, because blue and orange stay different for nearly everyone
function setSafe(saved, on) { if (on && !saved.safe) { saved.before = saved.paint; saved.paint = 'blue-orange'; } else if (!on && saved.safe && saved.paint === 'blue-orange') saved.paint = of(saved.before).id; saved.safe = on; }
function choose(saved, id) { saved.paint = of(id).id; }
globalThis.Colours = { PAIRS, HANDS, USUAL, of, step, pairFor, setSafe, choose };
}
