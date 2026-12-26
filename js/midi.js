// Reads the exact keys from a piano keyboard connected by cable (Web MIDI). Times are seconds on the performance.now() clock.
{
const WORDS = {
  ready: 'Your keyboard is connected. Play any key to try it.',
  none: 'No keyboard found. Connect it with a USB cable and switch it on. It shows up here by itself.',
  blocked: "This page isn't allowed to use a cable keyboard. Allow it if your browser asks. If it never asks, use the microphone instead.",
  unsupported: "This browser can't use a cable keyboard. Try Chrome or Edge on a computer, or use the microphone.",
  failed: "The keyboard couldn't be opened. Close other music programs, unplug it and plug it in again.",
  closed: 'The keyboard is off.',
};
let access = null, to = {}, turn = 0, held = new Map(), said = ''; // held: input id to the keys that are down
const say = (state, name = '') => { if (said === state + name) return; said = state + name; to.onstate?.({ state, name, words: WORDS[state] }); };
const letGo = id => { for (const m of held.get(id) || []) to.onrelease?.(m); held.delete(id); };
const message = id => e => {
  const [kind, midi, speed] = e.data, what = kind & 0xf0; if (kind >= 0xf0 || what !== 0x90 && what !== 0x80) return;
  if (!held.has(id)) held.set(id, new Set()); const down = held.get(id);
  if (what === 0x90 && speed) { down.add(midi); to.onnote?.(midi, speed, (e.timeStamp ?? performance.now()) / 1000); } else { down.delete(midi); to.onrelease?.(midi); }
};
function look() { // runs again whenever something is plugged in or out
  const ins = [...access.inputs.values()].filter(i => i.state !== 'disconnected' && !/through/i.test(i.name || ''));
  for (const id of [...held.keys()]) if (!ins.some(i => i.id === id)) letGo(id);
  for (const i of ins) i.onmidimessage ||= message(i.id);
  say(ins.length ? 'ready' : 'none', ins.map(i => i.name || 'Keyboard').join(', '));
}
globalThis.Midi = {
  WORDS, supported: () => !!globalThis.navigator?.requestMIDIAccess,
  // request is only for tests: a stand-in for the browser's own function.
  async connect({ onnote, onrelease, onstate, request = globalThis.navigator?.requestMIDIAccess?.bind(navigator) }) {
    Midi.close(); to = { onnote, onrelease, onstate }; said = ''; const mine = ++turn; if (!request) return say('unsupported');
    try { const a = await request(); if (mine !== turn) return; access = a; a.onstatechange = () => { if (access === a) look(); }; look(); }
    catch (e) { if (mine === turn) say(/Security|NotAllowed/.test(e?.name) ? 'blocked' : e?.name === 'NotSupportedError' ? 'unsupported' : 'failed'); }
  },
  close() {
    turn++; if (access) { for (const i of access.inputs.values()) { i.onmidimessage = null; i.close?.(); } access.onstatechange = null; access = null; }
    for (const id of [...held.keys()]) letGo(id); if (said) say('closed'); to = {}; said = '';
  },
};
}
