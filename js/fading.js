// Fading hands: the hands get fainter where the learner plays right by themselves, and come back where they slip. Kept for each note, so only the hard places show hands.
{
const SEEN = [1, 0.6, 0.3, 0.12, 0], MOST = SEEN.length - 1;
// known: { note id: 0 to 4 }. right: one step fainter. A slip brings the hand back there, and a little on the notes around it.
const hit = (known, id) => { known[id] = Math.min(MOST, (known[id] || 0) + 1); };
const slip = (known, notes, id) => { const i = notes.findIndex(n => n.id === id); known[id] = 0; for (const n of [notes[i - 1], notes[i + 1]]) if (n) known[n.id] = Math.min(known[n.id] || 0, 1); };
// How much of a hand shows for these notes: as much as the least known one needs.
const seen = (known, notes) => notes.length ? Math.max(...notes.map(n => SEEN[known[n.id] || 0])) : 1;
globalThis.Fading = { hit, slip, seen };
}
