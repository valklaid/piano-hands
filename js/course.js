// The Learn place: a beginner course, reading lessons and chord lessons. app.js calls Course.draw(box, info, go) for the list and Course.show(box, id, info, go) for one lesson.
// info: { saved, songs, warmups }. go: { open(songId, { part, stage, mode, pedal, sheet }), to(place), help(), lesson(id), learn(), done(id), skip(id) }.
// A step: { title, text, pic } and maybe something to do: hear [[label, tune, { pedal }]], tap [{ say, keys, all, any }], fingers { hand, ask }, pick { ask, options, answer, hint }, beat { bar, on, bpm }, quiz { clef, notes }.
// pic: { keys: [first, last], marks: { C4: 'R1' }, letters } or { hands, nums } or { staff } or { blocks: [[word, beats]] } or { pedals }. The last step, "Now play", is made from the lesson's `play`, and ends with its `note`.
// teacher: advice that our own finger rules or a named source don't cover (all listed in COURSE-CHECK.md).
{
const L = Lesson, el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z" fill="currentColor"/></svg>';
const R5 = { C4: 'R1', D4: 'R2', E4: 'R3', F4: 'R4', G4: 'R5' }, L5 = { C3: 'L5', D3: 'L4', E3: 'L3', F3: 'L2', G3: 'L1' }, five = ['C4', 'G4'], fiveLow = ['C3', 'G3'];
const play = (song, stage = 'right', mode = 'step', part = 0, more = {}) => ({ song, part, stage, mode, ...more });
const staff = (clef, notes, time) => ({ staff: { clef, notes, time } });

const LESSONS = [
  /* ---------- the course ---------- */
  { id: 'keys', list: 'course', title: 'Find your way on the keys', about: 'Letters of the keys, and middle C', minutes: 5, play: play('course-first-keys'), note: 'The numbers are fingers: 1 is your thumb, 2 and 3 are the next two. The next lesson shows them all.', steps: [
    { title: 'Black keys come in twos and threes', text: 'Look for the pattern: two black keys, then three, then two again. It is the same all the way along the piano.', pic: { keys: ['F3', 'E5'], letters: false } },
    { title: 'Find a pair', text: 'Tap the two black keys that stand together as a pair.', pic: { keys: ['C4', 'B4'], letters: false }, tap: [{ say: 'Tap both keys of the pair.', keys: ['C#4', 'D#4'], all: true }] },
    { title: 'C is just left of a pair', text: 'Every C is the white key that touches the left side of a pair of black keys.', pic: { keys: ['C4', 'B4'], letters: ['C4'] }, tap: [{ say: 'Tap C.', keys: ['C4'] }] },
    { title: 'Seven letters, again and again', text: 'White keys are called A, B, C, D, E, F and G. After G comes A again. Going right, the sound gets higher.', pic: { keys: ['C4', 'C5'], letters: true }, hear: [['Hear the keys go up', 'C4 D4 E4 F4 G4 A4 B4 C5']], tap: [{ say: 'Tap E.', keys: ['E4'] }, { say: 'Tap G.', keys: ['G4'] }, { say: 'Tap A.', keys: ['A4'] }] },
    { title: 'Middle C', text: 'Middle C is the C nearest the middle of your piano. Sit facing it, and find it on your own piano now.', pic: { keys: ['F3', 'G4'], letters: false }, tap: [{ say: 'Tap middle C: the white key just left of the pair.', keys: ['C4'] }] },
  ], teacher: 'whether sitting facing middle C is right for these first lessons' },
  { id: 'fingers', list: 'course', title: 'Finger numbers', about: 'Every finger has a number from 1 to 5', minutes: 4, play: play('finger-numbers'), steps: [
    { title: 'Thumbs are 1', text: 'Count outwards from each thumb: thumb 1, then 2, 3, 4, and the little finger is 5.', pic: { hands: ['left', 'right'], nums: true } },
    { title: 'Your right hand', text: 'Hold up your right hand, wiggle the finger, then tap it here.', pic: { hands: ['right'] }, fingers: { hand: 'right', ask: [1, 5, 3, 2, 4] } },
    { title: 'Your left hand', text: 'The left hand counts from its own thumb, so it is a mirror of the right.', pic: { hands: ['left'] }, fingers: { hand: 'left', ask: [1, 5, 2, 4, 3] } },
    { title: 'Five fingers, five keys', text: 'Rest your right thumb on middle C and give each finger the next white key. Keep the hand relaxed. This is your home place.', pic: { keys: five, marks: R5, letters: true }, tap: [{ say: 'Tap the key under finger 1.', keys: ['C4'] }, { say: 'Tap the key under finger 3.', keys: ['E4'] }, { say: 'Tap the key under finger 5.', keys: ['G4'] }] },
  ] },
  { id: 'beats', list: 'course', title: 'Counting beats', about: 'Keep a steady beat, and hold notes long or short', minutes: 6, play: play('course-long-short', 'right', 'loop'), steps: [
    { title: 'Music has a steady beat', text: 'A beat is like a clock ticking. We count beats in groups of four: 1, 2, 3, 4, and start again. Each group is called a bar.', pic: { blocks: [['1', 1], ['2', 1], ['3', 1], ['4', 1]] } },
    { title: 'Tap every beat', text: 'You hear four clicks first. Then tap along with every click.', beat: { bar: 4, on: [1, 2, 3, 4], bpm: 72 } },
    { title: 'Tap only on 1', text: 'Count 1, 2, 3, 4 out loud, and tap only when you say 1.', beat: { bar: 4, on: [1], bpm: 80 } },
    { title: 'Long and short notes', text: 'A longer block means: hold the key down longer. Count the beats while you hold it.', pic: { blocks: [['1 beat', 1], ['1 beat', 1], ['2 beats', 2]] }, hear: [['Hear short, short, long', 'C4:1 D4:1 E4:2']], pick: { ask: 'A note fills the whole bar of four. How long do you hold it?', options: ['1 beat', '2 beats', '4 beats'], answer: '4 beats', hint: 'Count to the end of the bar: 1, 2, 3, 4.' } },
  ], teacher: 'counting out loud from the first week, and whether 72 beats a minute is a good first speed' },
  { id: 'first-tune', list: 'course', title: 'Your first tune', about: 'Three keys, right hand', minutes: 5, play: play('hot-cross-buns'), steps: [
    { title: 'Three keys, three fingers', text: 'Put your right thumb on middle C. The whole tune uses only C, D and E, with fingers 1, 2 and 3.', pic: { keys: five, marks: { C4: 'R1', D4: 'R2', E4: 'R3' }, letters: true }, hear: [['Hear the tune', 'E4 D4 C4:2 E4 D4 C4:2 C4:.5 C4:.5 C4:.5 C4:.5 D4:.5 D4:.5 D4:.5 D4:.5 E4 D4 C4:2']] },
    { title: 'It starts by walking down', text: 'The tune begins on E, with your middle finger, and walks down to C.', pic: { keys: five, marks: { C4: 'R1', D4: 'R2', E4: 'R3' }, letters: true }, tap: [{ say: 'Tap E.', keys: ['E4'] }, { say: 'Tap D.', keys: ['D4'] }, { say: 'Tap C.', keys: ['C4'] }] },
    { title: 'Two quick notes in one beat', text: 'In the middle, C and D are quick. Two of them fit in one beat. Say "1 and 2 and".', pic: { blocks: [['1', .5], ['and', .5], ['2', .5], ['and', .5]] }, hear: [['Hear the quick notes', 'C4:.5 C4:.5 C4:.5 C4:.5 D4:.5 D4:.5 D4:.5 D4:.5']], pick: { ask: 'How many quick notes fit in one beat?', options: ['1', '2', '4'], answer: '2', hint: 'Say "1 and". That is one beat with two sounds.' } },
  ] },
  { id: 'left-tune', list: 'course', title: 'A tune for your left hand', about: 'The same idea, lower on the piano', minutes: 5, play: play('course-left-walk', 'left'), steps: [
    { title: 'The left hand sits lower', text: 'Find the next C to the left of middle C. Your left little finger, 5, goes there. Your thumb lands on G.', pic: { keys: ['C3', 'C4'], marks: L5, letters: true } },
    { title: 'Little finger to thumb', text: 'Going right, your left hand counts down: 5, 4, 3, 2, 1.', pic: { keys: fiveLow, marks: L5, letters: true }, hear: [['Hear the five keys', 'C3 D3 E3 F3 G3:2']], tap: [{ say: 'Tap the key for finger 5.', keys: ['C3'] }, { say: 'Tap the key for finger 3.', keys: ['E3'] }, { say: 'Tap the key for finger 1.', keys: ['G3'] }] },
    { title: 'Take it slowly', text: 'If you write with your right hand, the left may feel clumsy at first. That is normal. Go slowly and let each finger press by itself.', pic: { hands: ['left'], nums: true }, hear: [['Hear the tune', 'C3 D3 E3:2 C3 D3 E3:2 E3 F3 G3 F3 E3 D3 C3:2']] },
  ], teacher: 'whether the left hand should begin with this tune starting on the little finger' },
  { id: 'longer-tune', list: 'course', title: 'A longer tune', about: 'Ode to Joy with all five fingers', minutes: 6, play: play('ode-to-joy'), steps: [
    { title: 'Your hand stays still', text: 'Right thumb on middle C, one finger on each key. The first line never leaves these five keys.', pic: { keys: five, marks: R5, letters: true }, hear: [['Hear the first line', 'E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4:1.5 D4:.5 D4:2']] },
    { title: 'Steps and repeats', text: 'The tune mostly moves to the key next door, or plays the same key again.', pic: { keys: five, marks: R5, letters: true }, tap: [{ say: 'It starts on E. Tap E.', keys: ['E4'] }, { say: 'Up one key. Tap F.', keys: ['F4'] }, { say: 'Up one more. Tap G.', keys: ['G4'] }] },
    { title: 'A long note, then a quick one', text: 'Near the end of the line, E is held for one and a half beats, then D is quick. It sounds like: looong, short, long.', pic: { blocks: [['E', 1.5], ['D', .5], ['D', 2]] }, hear: [['Hear long, short, long', 'E4:1.5 D4:.5 D4:2']], pick: { ask: 'Which note is the quick one?', options: ['The first', 'The second', 'The third'], answer: 'The second', hint: 'Look for the shortest block.' } },
  ] },
  { id: 'together', list: 'course', title: 'Both hands together', about: 'Two hands press at the same moment', minutes: 5, play: play('course-together', 'both'), steps: [
    { title: 'Two home places', text: 'Right thumb on middle C. Left thumb on the G to its left. Each hand rests on five white keys.', pic: { keys: ['C3', 'G4'], marks: { ...L5, ...R5 }, letters: true } },
    { title: 'Start like a mirror', text: 'In this exercise both hands use the same finger numbers, moving away from each other and back.', pic: { hands: ['left', 'right'], nums: true }, hear: [['Hear both hands', 'G3+C4:2 F3+D4:2 E3+E4:4']], pick: { ask: 'Your right hand uses finger 2. Which finger does your left hand use?', options: ['2', '4', '5'], answer: '2', hint: 'Same number in both hands, like a mirror.' } },
    { title: 'Press at the same moment', text: 'Get both fingers ready first, then press both together. Slow is fine. If it falls apart, play each hand alone once more.', pic: { keys: ['C3', 'G4'], marks: { G3: 'L1', C4: 'R1' }, letters: true }, tap: [{ say: 'Tap the two thumb keys, one after the other.', keys: ['G3', 'C4'], all: true }] },
  ], teacher: 'whether mirror movement is the best first step for two hands' },
  { id: 'both-tune', list: 'course', title: 'A real tune with both hands', about: 'Mary Had a Little Lamb', minutes: 7, play: play('mary-lamb', 'both'), steps: [
    { title: 'The right hand has the tune', text: 'It uses the same five keys as before and starts on E, with your middle finger.', pic: { keys: five, marks: R5, letters: true }, hear: [['Hear the tune', 'E4 D4 C4 D4 E4 E4 E4:2 D4 D4 D4:2 E4 G4 G4:2']] },
    { title: 'The left hand holds long notes', text: 'Your left hand plays only two keys, C and G, and holds each for four beats.', pic: { keys: fiveLow, marks: { C3: 'L5', G3: 'L1' }, letters: true }, tap: [{ say: 'Little finger: tap C.', keys: ['C3'] }, { say: 'Thumb: tap G.', keys: ['G3'] }] },
    { title: 'Meet on beat 1', text: 'The left hand presses on beat 1, together with the tune. Then it holds while the right hand goes on.', pic: { blocks: [['both', 1], ['right', 1], ['right', 1], ['right', 1]] }, hear: [['Hear both hands', 'C3~4+E4 D4 C4 D4']], pick: { ask: 'What does the left hand do on beats 2, 3 and 4?', options: ['Press again', 'Hold the key down', 'Lift off'], answer: 'Hold the key down', hint: 'It plays one long note of four beats.' } },
  ] },
  { id: 'scale-right', list: 'course', title: 'The C scale, right hand', about: 'Eight keys with only five fingers', minutes: 6, play: play('c-scale', 'right'), steps: [
    { title: 'All the white keys from C to C', text: 'A scale is a row of notes, like stairs. This one goes from middle C up to the next C. It has eight notes, but you have five fingers.', pic: { keys: ['C4', 'C5'], letters: true }, hear: [['Hear the C scale', 'C4 D4 E4 F4 G4 A4 B4 C5:2']] },
    { title: 'Tuck the thumb under', text: 'Play 1, 2, 3. Then your thumb slips under your hand to F, and you have five fresh fingers.', pic: { keys: ['C4', 'C5'], marks: { C4: 'R1', D4: 'R2', E4: 'R3', F4: 'R1', G4: 'R2', A4: 'R3', B4: 'R4', C5: 'R5' }, letters: true }, tap: [{ say: 'Tap the key where the thumb tucks under.', keys: ['F4'] }] },
    { title: 'Coming back down', text: 'Go down 5, 4, 3, 2, 1. Now your middle finger, 3, goes over your thumb to E.', pic: { keys: ['C4', 'C5'], marks: { E4: 'R3', F4: 'R1' }, letters: true }, pick: { ask: 'Coming down, which finger crosses over the thumb?', options: ['Finger 2', 'Finger 3', 'Finger 5'], answer: 'Finger 3', hint: 'It is the longest one, in the middle.' } },
  ] },
  { id: 'scale-left', list: 'course', title: 'The C scale, left hand', about: 'The same trick, in a mirror', minutes: 5, play: play('c-scale', 'left'), steps: [
    { title: 'Start on the thumb and go left', text: 'Your left thumb starts on the C below middle C. Going left, your left hand uses the same numbers as your right hand going right.', pic: { keys: ['C2', 'C3'], marks: { C3: 'L1', B2: 'L2', A2: 'L3', G2: 'L1', F2: 'L2', E2: 'L3', D2: 'L4', C2: 'L5' }, letters: true }, hear: [['Hear the scale go down', 'C3 B2 A2 G2 F2 E2 D2 C2:2']] },
    { title: 'Thumb under, going left', text: 'Play 1, 2, 3, then tuck your thumb under to G.', pic: { keys: ['C2', 'C3'], marks: { C3: 'L1', B2: 'L2', A2: 'L3' }, letters: true }, tap: [{ say: 'Tap the key where the thumb goes next.', keys: ['G2'] }] },
    { title: 'And back up', text: 'Coming back, play 5, 4, 3, 2, 1. Then finger 3 goes over your thumb to A.', pic: { keys: ['C2', 'C3'], marks: { G2: 'L1', A2: 'L3' }, letters: true }, tap: [{ say: 'Tap the key where finger 3 lands.', keys: ['A2'] }] },
  ] },
  { id: 'first-chord', list: 'course', title: 'Your first chord', about: 'Three keys at once: the C chord', minutes: 5, play: play('course-chord-c'), steps: [
    { title: 'A chord is notes played together', text: 'Press three keys at the same time and you have a chord. This is the C chord: C, E and G.', pic: { keys: five, marks: { C4: 'R1', E4: 'R3', G4: 'R5' }, letters: true }, hear: [['One by one, then together', 'C4 E4 G4 C4+E4+G4:3']] },
    { title: 'Press one, skip one', text: 'Start on C, skip D, press E, skip F, press G. Use fingers 1, 3 and 5.', pic: { keys: five, letters: true }, tap: [{ say: 'Tap all three keys of the C chord.', keys: ['C4', 'E4', 'G4'], all: true }] },
    { title: 'Make it one sound', text: 'Put the three fingers on their keys first. Then press all at once, and listen for all three notes.', pic: { hands: ['right'], nums: true }, pick: { ask: 'Which fingers play the C chord in your right hand?', options: ['1, 2, 3', '1, 3, 5', '2, 3, 4'], answer: '1, 3, 5', hint: 'Skip a key each time, so skip a finger too.' } },
  ] },
  { id: 'pedal', list: 'course', title: 'The pedal', about: 'Let notes ring after you lift your hands', minutes: 5, play: play('course-pedal', 'right', 'loop', 0, { pedal: true }), steps: [
    { title: 'Use the pedal on the right', text: 'The right pedal keeps notes ringing after you let go of the keys. Keep your heel on the floor and press with the front of your right foot.', pic: { pedals: true } },
    { title: 'Hear the difference', text: 'Here are the same three notes, first without the pedal, then with it.', pic: { keys: five, marks: { C4: 'R1', E4: 'R3', G4: 'R5' }, letters: true }, hear: [['Without the pedal', 'C4 E4 G4 r:2'], ['With the pedal', 'C4 E4 G4 r:2', { pedal: true }]], pick: { ask: 'What does the pedal do?', options: ['Makes notes louder', 'Makes notes ring on', 'Makes notes higher'], answer: 'Makes notes ring on', hint: 'Listen to what happens after the last note.' } },
    { title: 'One new chord: F', text: 'Keep your thumb on C. The other two fingers move up to F and A. Now you can change between two chords.', pic: { keys: ['C4', 'C5'], marks: { C4: 'R1', F4: 'R3', A4: 'R5' }, letters: true }, hear: [['C chord, then F chord', 'C4+E4+G4:2 C4+F4+A4:3']], tap: [{ say: 'Tap the three keys of the F chord.', keys: ['C4', 'F4', 'A4'], all: true }] },
    { title: 'Change it with each new chord', text: 'Old notes muddy a new chord. So when you play the new chord, let the pedal up, then press it again straight away.', pic: { blocks: [['C chord', 4], ['F chord', 4]] }, hear: [['Pedal changed for each chord', 'C4+E4+G4:3 C4+F4+A4:3', { pedal: 'each' }], ['Pedal never changed', 'C4+E4+G4:3 C4+F4+A4:3', { pedal: true }]], pick: { ask: 'When do you lift the pedal?', options: ['With each new chord', 'Never', 'Before every single note'], answer: 'With each new chord', hint: 'A new chord needs a clean start.' } },
    { title: 'No pedal? No problem', text: 'If your keyboard has no pedal, play along anyway and hold each chord for its full four beats. The app shows when to press and when to lift.', pic: { pedals: true } },
  ], teacher: 'the heel and foot position, lifting the pedal just as the new chord sounds, and whether the pedal should come this early' },

  /* ---------- reading music ---------- */
  { id: 'read-c', list: 'reading', title: 'The staff and middle C', about: 'Five lines, two signs and one note', minutes: 4, play: play('course-read-c', 'both', 'step', 0, { sheet: 'with' }), steps: [
    { title: 'Notes live on five lines', text: 'These five lines are called a staff. A note higher on the staff sounds higher. Notes sit on a line or in the space between two lines.', pic: staff('treble', 'E4=line F4=space G4=line A4=space') },
    { title: 'Two staves, two signs', text: 'The curly sign on top is the treble clef, for higher notes, mostly your right hand. The lower one is the bass clef, mostly your left hand.', pic: staff('both', ''), pick: { ask: 'Which staff is mostly for the right hand?', options: ['The top one', 'The bottom one'], answer: 'The top one', hint: 'The right side of the piano sounds higher, so it is on top.' } },
    { title: 'Middle C sits between them', text: 'Middle C has a short line of its own. It hangs just below the top staff, or floats just above the bottom one. Both are the same key.', pic: staff('both', 'C4:1=right_hand _C4:1=left_hand'), hear: [['Hear middle C', 'C4:2']] },
    { title: 'Find it on the keys', text: 'Now find the note with its own short line on the piano. Middle C is just left of the two black keys that stand together.', pic: { keys: ['F3', 'G4'], letters: false }, tap: [{ say: 'Tap middle C.', keys: ['C4'] }] },
  ], teacher: 'saying that the top staff is mostly for the right hand and the bottom one mostly for the left' },
  { id: 'read-db', list: 'reading', title: 'One step out: D and B', about: 'The neighbours of middle C', minutes: 4, play: play('course-read-db', 'both', 'step', 0, { sheet: 'with' }), steps: [
    { title: 'D is one step up', text: 'D hangs just below the top staff, with no short line. On the piano it is the next white key to the right of middle C.', pic: staff('treble', 'C4=C D4=D'), hear: [['Hear C, then D', 'C4 D4:2']] },
    { title: 'B is one step down', text: 'B sits on top of the lower staff. On the piano it is the next white key to the left of middle C.', pic: staff('bass', 'C4=C B3=B'), hear: [['Hear C, then B', 'C4 B3:2']] },
    { title: 'Which note is it?', text: 'Look for the short line first. Then: hanging under the top staff, or sitting on the bottom one?', quiz: { clef: 'both', notes: ['C4', 'D4', '_B3', '_C4'] } },
  ], teacher: 'teaching notes outwards from middle C with both thumbs on it, as in all the reading exercises here' },
  { id: 'read-ea', list: 'reading', title: 'Two steps out: E and A', about: 'The first notes on a line', minutes: 4, play: play('course-read-ea', 'both', 'step', 0, { sheet: 'with' }), steps: [
    { title: 'E is on the bottom line', text: 'Each step on the staff goes from a line to a space, or from a space to a line. C, D, E: now you are on the bottom line of the top staff.', pic: staff('treble', 'C4=C D4=D E4=E'), hear: [['Hear C, D, E', 'C4 D4 E4:2']] },
    { title: 'A is on the top line', text: 'Going down from middle C: C, B, A. A is on the top line of the lower staff.', pic: staff('bass', 'C4=C B3=B A3=A'), hear: [['Hear C, B, A', 'C4 B3 A3:2']] },
    { title: 'Which note is it?', text: 'Start from middle C and count the steps.', quiz: { clef: 'both', notes: ['C4', 'D4', 'E4', '_B3', '_A3'] } },
  ] },
  { id: 'read-fg', list: 'reading', title: 'Five notes each way', about: 'F and G, up and down', minutes: 5, play: play('course-read-fg', 'both', 'step', 0, { sheet: 'with' }), steps: [
    { title: 'Up to G', text: 'F is in the first space and G is on the second line. The treble clef curls around that G line, so you can always find it.', pic: staff('treble', 'C4=C D4=D E4=E F4=F G4=G'), hear: [['Hear C up to G', 'C4 D4 E4 F4 G4:2']] },
    { title: 'Down to F', text: 'Going down: C, B, A, G, F. The two dots of the bass clef sit on both sides of that F line.', pic: staff('bass', 'C4=C B3=B A3=A G3=G F3=F'), hear: [['Hear C down to F', 'C4 B3 A3 G3 F3:2']] },
    { title: 'Top staff', text: 'The note on the line inside the curl is G. Count from there or from middle C.', quiz: { clef: 'treble', notes: ['C4', 'D4', 'E4', 'F4', 'G4'], rounds: 7 } },
    { title: 'Bottom staff', text: 'The line between the two dots is F.', quiz: { clef: 'bass', notes: ['C4', 'B3', 'A3', 'G3', 'F3'], rounds: 7 } },
  ] },
  { id: 'read-lengths', list: 'reading', title: 'How long is a note?', about: 'The shape tells you how many beats', minutes: 5, play: play('course-lengths', 'right', 'step', 0, { sheet: 'with' }), steps: [
    { title: 'Black, white, and white without a stem', text: 'In the music here, a black note lasts 1 beat. A hollow note with a stem lasts 2. A hollow note with no stem lasts 4.', pic: staff('treble', 'G4:1=1_beat | G4:2=2_beats | G4:4=4_beats'), hear: [['Hear 1, 2, then 4 beats', 'G4:1 G4:2 G4:4']] },
    { title: 'Quick notes have a tail', text: 'A black note with a tail lasts half a beat. Two in a row are often joined by a thick bar.', pic: staff('treble', 'G4:0.5=half_a_beat | G4:0.5=1 G4:0.5=and G4:0.5=2 G4:0.5=and'), hear: [['Hear quick notes', 'G4:.5 G4:.5 G4:.5 G4:.5 G4:2']] },
    { title: 'Your turn', text: 'Look at the shape of this note.', pic: staff('treble', 'A4:2'), pick: { ask: 'How many beats?', options: ['1', '2', '4'], answer: '2', hint: 'Hollow, and it has a stem.' } },
    { title: 'One more', text: 'Look at the shape of this one.', pic: staff('treble', 'F4:4'), pick: { ask: 'How many beats?', options: ['1', '2', '4'], answer: '4', hint: 'Hollow, with no stem: the longest one here.' } },
  ] },
  { id: 'read-bars', list: 'reading', title: 'Bars, counting and rests', about: 'What the two numbers at the start mean', minutes: 6, play: play('course-three', 'right', 'loop', 0, { sheet: 'with' }), steps: [
    { title: 'Bar lines make groups', text: 'Lines from top to bottom cut the music into bars. The top number at the start says how many beats are in each bar. Here it is four.', pic: staff('treble', 'C4 D4 E4 F4 | G4:2 E4:2', 4), hear: [['Hear two bars', 'C4 D4 E4 F4 G4:2 E4:2']] },
    { title: 'Some music counts in threes', text: 'With a 3 on top, count 1, 2, 3. Waltzes are like this. A dot after a hollow note makes it last 3 beats.', pic: staff('treble', 'C4 E4 G4 | G4:3', 3), hear: [['Hear a bar of three', 'C4 E4 G4 G4:3']] },
    { title: 'Tap on 1, in threes', text: 'You hear three clicks first. Count 1, 2, 3 and tap only on 1.', beat: { bar: 3, on: [1], bpm: 90 } },
    { title: 'Rests are silent beats', text: 'These signs mean: play nothing, but keep counting. The first lasts 1 beat, the second 2 and the third 4.', pic: staff('treble', 'r:1=1_beat r:2=2_beats r:4=4_beats'), pick: { ask: 'What do you do at a rest?', options: ['Stop counting', 'Stay silent and keep counting', 'Hold the last note'], answer: 'Stay silent and keep counting', hint: 'The beat never stops, even when you do.' } },
  ] },
  { id: 'read-outer', list: 'reading', title: 'Further out', about: 'Up to high C and down to low C', minutes: 5, play: play('course-read-outer', 'both', 'step', 0, { sheet: 'with' }), steps: [
    { title: 'From G up to C', text: 'Keep stepping: G, A, B, C. This C is in the third space from the bottom. Your thumb moves to G for these.', pic: staff('treble', 'G4=G A4=A B4=B C5=C'), hear: [['Hear G up to C', 'G4 A4 B4 C5:2']] },
    { title: 'From F down to C', text: 'Keep stepping down: F, E, D, C. This C is in the second space from the bottom. Your left thumb moves to F for these.', pic: staff('bass', 'F3=F E3=E D3=D C3=C'), hear: [['Hear F down to C', 'F3 E3 D3 C3:2']] },
    { title: 'Top staff', text: 'Count up from the G line.', quiz: { clef: 'treble', notes: ['G4', 'A4', 'B4', 'C5'], rounds: 6, from: 'G4' } },
    { title: 'Bottom staff', text: 'Count down from the F line.', quiz: { clef: 'bass', notes: ['F3', 'E3', 'D3', 'C3'], rounds: 6, from: 'F3' } },
  ] },
  { id: 'read-sharps', list: 'reading', title: 'Sharps and flats', about: 'How black keys are written', minutes: 5, play: play('course-sharps', 'right', 'step', 0, { sheet: 'with' }), steps: [
    { title: 'A sharp goes one key up', text: 'This sign is a sharp. Play the very next key to the right, black or white. F sharp is the black key just right of F.', pic: staff('treble', 'F4=F F#4=F_sharp'), hear: [['Hear F, then F sharp', 'F4 F#4:2']] },
    { title: 'A flat goes one key down', text: 'This sign is a flat. Play the very next key to the left. B flat is the black key just left of B.', pic: staff('treble', 'B4=B Bb4=B_flat'), hear: [['Hear B, then B flat', 'B4 Bb4:2']] },
    { title: 'Find them', text: 'Start from the white key, then move one key right for sharp or one key left for flat.', pic: { keys: ['C4', 'B4'], letters: true }, tap: [{ say: 'Tap F sharp.', keys: ['F#4'] }, { say: 'Tap B flat.', keys: ['Bb4'] }, { say: 'Tap C sharp.', keys: ['C#4'] }] },
    { title: 'How long do they count?', text: 'A sharp or flat counts until the end of its bar. Signs at the very start of the line count for the whole line. This third sign, a natural, cancels them before the bar ends.', pic: staff('treble', 'F#4=sharp F4=no_sign Fn4=natural'), pick: { ask: 'The second note has no sign. What do you play?', options: ['F', 'F sharp'], answer: 'F sharp', hint: 'It is still in the same bar as the sharp.' } },
  ], teacher: 'the rule that a sharp or flat counts until the end of its bar, and that a natural cancels it' },
  { id: 'read-tune', list: 'reading', title: 'Read a real tune', about: 'Ode to Joy from the page', minutes: 6, play: play('ode-to-joy', 'right', 'step', 0, { sheet: 'with' }), steps: [
    { title: 'Look before you play', text: 'Three questions first. Which clef? How many beats in a bar? Which note does it start on?', pic: staff('treble', 'E4 E4 F4 G4 | G4 F4 E4 D4', 4), pick: { ask: 'Which note does it start on?', options: ['C', 'E', 'G'], answer: 'E', hint: 'It sits on the bottom line of the top staff.' } },
    { title: 'Same, step or skip', text: 'You don\'t need to name every note. See if the next one stays the same, steps to its neighbour, or skips over one.', pic: staff('treble', 'E4 E4 F4 G4', 4), pick: { ask: 'What does the tune do from the second note to the third?', options: ['Stays the same', 'Steps up', 'Steps down'], answer: 'Steps up', hint: 'It goes from the bottom line to the space above it.' } },
    { title: 'Warm up your eyes', text: 'These are all the notes in the first line of the tune.', quiz: { clef: 'treble', notes: ['C4', 'D4', 'E4', 'F4', 'G4'], rounds: 6 } },
  ], teacher: 'reading by "same, step or skip" as the main habit for a new reader' },

  /* ---------- chords ---------- */
  { id: 'chord-c', list: 'chords', title: 'The C chord in each hand', about: 'C, E and G', minutes: 4, play: play('course-chord-c', 'left'), steps: [
    { title: 'Right hand: 1, 3, 5', text: 'Thumb on middle C, middle finger on E, little finger on G.', pic: { keys: five, marks: { C4: 'R1', E4: 'R3', G4: 'R5' }, letters: true }, hear: [['Hear it', 'C4+E4+G4:3']] },
    { title: 'Left hand: 5, 3, 1', text: 'The same three letters, lower down. Now the little finger is on C and the thumb on G.', pic: { keys: fiveLow, marks: { C3: 'L5', E3: 'L3', G3: 'L1' }, letters: true }, hear: [['Hear it', 'C3+E3+G3:3']] },
    { title: 'Build it yourself', text: 'Press one, skip one, press one, skip one, press one.', pic: { keys: ['C3', 'C4'], letters: true }, tap: [{ say: 'Tap C, E and G, starting on the lowest C.', keys: ['C3', 'E3', 'G3'], all: true }] },
  ] },
  { id: 'chord-f', list: 'chords', title: 'The F chord', about: 'F, A and C, close to the C chord', minutes: 4, play: play('course-chord-f'), steps: [
    { title: 'F, A and C', text: 'The F chord uses F, A and C. You can put them in any order, so we keep C at the bottom and your hand hardly moves.', pic: { keys: ['C4', 'C5'], marks: { C4: 'R1', F4: 'R3', A4: 'R5' }, letters: true }, hear: [['C chord, then F chord', 'C4+E4+G4:2 C4+F4+A4:3']] },
    { title: 'From C to F', text: 'Your thumb stays on C. The other two fingers move up: E to F, and G to A.', pic: { keys: ['C4', 'C5'], letters: true }, tap: [{ say: 'Tap the three keys of the F chord.', keys: ['C4', 'F4', 'A4'], all: true }] },
    { title: 'Left hand: 5, 2, 1', text: 'Little finger stays on C, finger 2 takes F and the thumb takes A.', pic: { keys: ['C3', 'C4'], marks: { C3: 'L5', F3: 'L2', A3: 'L1' }, letters: true }, pick: { ask: 'Which note do the C and F chords share?', options: ['C', 'F', 'G'], answer: 'C', hint: 'It is the one that never moves.' } },
  ] },
  { id: 'chord-g', list: 'chords', title: 'The G chord', about: 'G, B and D', minutes: 4, play: play('course-chord-g'), steps: [
    { title: 'B, D and G', text: 'The G chord uses G, B and D. We put B at the bottom, so your hand stays near the C chord.', pic: { keys: ['A3', 'A4'], marks: { B3: 'R1', D4: 'R2', G4: 'R5' }, letters: true }, hear: [['C chord, then G chord', 'C4+E4+G4:2 B3+D4+G4:3']] },
    { title: 'From C to G', text: 'Your little finger stays on G. The thumb moves down to B, and finger 2 plays D.', pic: { keys: ['A3', 'A4'], letters: true }, tap: [{ say: 'Tap the three keys of the G chord.', keys: ['B3', 'D4', 'G4'], all: true }] },
    { title: 'Left hand: 5, 3, 1', text: 'Little finger on B, middle finger on D, thumb on G.', pic: { keys: ['A2', 'A3'], marks: { B2: 'L5', D3: 'L3', G3: 'L1' }, letters: true }, pick: { ask: 'Which note do the C and G chords share?', options: ['C', 'E', 'G'], answer: 'G', hint: 'In the right hand it is under your little finger.' } },
  ] },
  { id: 'chord-change', list: 'chords', title: 'C, F and G with one hand', about: 'Move between the three chords', minutes: 5, play: play('three-chords', 'right', 'step', 2), steps: [
    { title: 'Move as little as you can', text: 'C to F: the thumb stays. C to G: the little finger stays. Let the finger that stays guide the others.', pic: { keys: ['A3', 'C5'], marks: { C4: 'R1', E4: 'R3', G4: 'R5' }, letters: true }, hear: [['C, F, G, C', 'C4+E4+G4:2 C4+F4+A4:2 B3+D4+G4:2 C4+E4+G4:3']] },
    { title: 'Which chord is it?', text: 'Look at the keys with finger numbers.', pic: { keys: ['A3', 'C5'], marks: { C4: 'R1', F4: 'R3', A4: 'R5' }, letters: true }, pick: { ask: 'Name this chord.', options: ['C', 'F', 'G'], answer: 'F', hint: 'It has C, F and A.' } },
    { title: 'Get ready early', text: 'While a chord is ringing, look at the next one and move just above its keys. Then press on the beat.', pic: { keys: ['A3', 'C5'], letters: true }, tap: [{ say: 'Tap the C chord.', keys: ['C4', 'E4', 'G4'], all: true }, { say: 'Tap the F chord.', keys: ['C4', 'F4', 'A4'], all: true }, { say: 'Tap the G chord.', keys: ['B3', 'D4', 'G4'], all: true }] },
  ] },
  { id: 'chord-both', list: 'chords', title: 'Three chords with both hands', about: 'The same chords in two places', minutes: 6, play: play('three-chords', 'both', 'step', 2), steps: [
    { title: 'Same letters, two hands', text: 'Both hands play the same three letters. The left hand is one set of keys lower.', pic: { keys: ['C3', 'G4'], marks: { C3: 'L5', E3: 'L3', G3: 'L1', C4: 'R1', E4: 'R3', G4: 'R5' }, letters: true }, hear: [['Hear both hands', 'C3+E3+G3+C4+E4+G4:3']] },
    { title: 'What stays, what moves', text: 'From C to F, the left little finger and the right thumb both stay on C.', pic: { keys: ['C3', 'A4'], marks: { C3: 'L5', F3: 'L2', A3: 'L1', C4: 'R1', F4: 'R3', A4: 'R5' }, letters: true }, pick: { ask: 'From C to F, which finger stays in your left hand?', options: ['Finger 1', 'Finger 3', 'Finger 5'], answer: 'Finger 5', hint: 'It is on the lowest C.' } },
    { title: 'Learn each hand first', text: 'Play the right hand alone, then the left hand alone. Put them together only when each one feels easy.', pic: { hands: ['left', 'right'], nums: true }, hear: [['Hear the changes', 'C3+E3+G3+C4+E4+G4:2 C3+F3+A3+C4+F4+A4:2 B2+D3+G3+B3+D4+G4:2 C3+E3+G3+C4+E4+G4:3']] },
  ] },
  { id: 'chord-song', list: 'chords', title: 'Chords in a real song', about: 'Twinkle Twinkle with C, F and G', minutes: 7, play: play('course-twinkle-chords', 'both'), steps: [
    { title: 'You already know every chord', text: 'The right hand plays the tune. The left hand plays C, F and G, the same shapes you have learned.', pic: { keys: ['A2', 'A3'], marks: { C3: 'L5', E3: 'L3', G3: 'L1' }, letters: true }, hear: [['Hear the first line', 'C3~2+E3~2+G3~2+C4 C4 C3~2+E3~2+G3~2+G4 G4 C3~2+F3~2+A3~2+A4 A4 C3+E3+G3+G4:2']] },
    { title: 'Listen for the change', text: 'The chord often changes when the tune moves. The second chord comes on the high A, the word "little".', pic: { keys: ['C3', 'C4'], letters: true }, tap: [{ say: 'Tap the left hand F chord.', keys: ['C3', 'F3', 'A3'], all: true }] },
    { title: 'Why it fits', text: 'The high tune note is A. The F chord has an A in it too, so they sound good together.', pic: { blocks: [['C chord', 2], ['C chord', 2], ['F chord', 2], ['C chord', 2]] }, pick: { ask: 'The tune plays a D. Which chord has a D in it?', options: ['C', 'F', 'G'], answer: 'G', hint: 'C has C, E, G. F has F, A, C. G has G, B, D.' } },
  ], teacher: 'whether full left hand chords under a tune are comfortable for a beginner at this point' },
];

/* ---------- our own short exercises ---------- */
const rests = n => Array(n).fill('r::4').join(' | '), C3 = 'C3+E3+G3:5+3+1', F3 = 'C3+F3+A3:5+2+1', G3 = 'B2+D3+G3:5+3+1', C4 = 'C4+E4+G4:1+3+5', F4 = 'C4+F4+A4:1+3+5', G4 = 'B3+D4+G4:1+2+5';
const own = (id, title, about, right, left, more = {}) => ({ id: `course-${id}`, title, about, type: 'Warm-up', warmup: true, course: true, key: 0, bpm: 80, right, left, ...more });
const SONGS = [
  own('first-keys', 'First three keys', 'C, D and E, with fingers 1, 2 and 3.', 'C4:1 C4:1 D4:2 D4:2 | E4:3 E4:3 D4:2:2 | C4:1 D4:2 E4:3 D4:2 | C4:1:4', rests(4)),
  own('long-short', 'Long and short notes', 'Notes of 1, 2 and 4 beats.', 'C4:1 D4:2 E4:3 F4:4 | G4:5:2 E4:3:2 | D4:2 E4:3 F4:4 D4:2 | C4:1:4', rests(4)),
  own('left-walk', 'Left hand walk', 'Five keys for the left hand alone.', rests(4), 'C3:5 D3:4 E3:3:2 | C3:5 D3:4 E3:3:2 | E3:3 F3:2 G3:1 F3:2 | E3:3 D3:4 C3:5:2'),
  own('together', 'Hands like a mirror', 'Both hands use the same finger numbers.', 'C4:1:2 D4:2:2 | E4:3:4 | E4:3:2 D4:2:2 | C4:1:4', 'G3:1:2 F3:2:2 | E3:3:4 | E3:3:2 F3:2:2 | G3:1:4'),
  own('chord-c', 'The C chord', 'One note at a time, then all together.', `C4:1 E4:3 G4:5 E4:3 | ${C4}:4 | C4:1 E4:3 G4:5 E4:3 | ${C4}:2 ${C4}:2`, `C3:5 E3:3 G3:1 E3:3 | ${C3}:4 | C3:5 E3:3 G3:1 E3:3 | ${C3}:2 ${C3}:2`),
  own('chord-f', 'C and F chords', 'One finger stays on C.', `${C4}:4 | ${F4}:4 | ${C4}:2 ${F4}:2 | ${C4}:4`, `${C3}:4 | ${F3}:4 | ${C3}:2 ${F3}:2 | ${C3}:4`),
  own('chord-g', 'C and G chords', 'One finger stays on G.', `${C4}:4 | ${G4}:4 | ${C4}:2 ${G4}:2 | ${C4}:4`, `${C3}:4 | ${G3}:4 | ${C3}:2 ${G3}:2 | ${C3}:4`),
  own('pedal', 'Chords with the pedal', 'A fresh pedal for every chord.', `${C4}:4 | ${F4}:4 | ${F4}:4 | ${C4}:4`, rests(4), { pedal: 'bar', bpm: 72 }),
  own('read-c', 'Middle C', 'The two thumbs take turns on one key.', 'C4:1 C4:1 C4:1:2 | r::4 | C4:1:2 C4:1:2 | r::4', 'r::4 | C4:1 C4:1 C4:1:2 | r::4 | C4:1:4'),
  own('read-db', 'C, D and B', 'Three keys around the middle.', 'C4:1 D4:2 C4:1:2 | r::4 | D4:2 D4:2 C4:1:2 | r::4', 'r::4 | C4:1 B3:2 C4:1:2 | r::4 | B3:2 B3:2 C4:1:2'),
  own('read-ea', 'C, D, E and B, A', 'Three keys each way from the middle.', 'C4:1 D4:2 E4:3:2 | r::4 | E4:3 D4:2 C4:1:2 | r::4', 'r::4 | C4:1 B3:2 A3:3:2 | r::4 | A3:3 B3:2 C4:1:2'),
  own('read-fg', 'Five notes each way', 'From middle C up to G and down to F.', 'C4:1 D4:2 E4:3 F4:4 | G4:5:2 E4:3:2 | r::4 | r::4', 'r::4 | r::4 | C4:1 B3:2 A3:3 G3:4 | F3:5:2 C4:1:2'),
  own('lengths', 'Four note lengths', 'Notes of 4, 2, 1 and half a beat.', 'C4:1:4 | D4:2:2 E4:3:2 | F4:4 E4:3 D4:2 E4:3 | C4:1:0.5 D4:2:0.5 E4:3:0.5 D4:2:0.5 C4:1:2', rests(4)),
  own('three', 'Counting in threes', 'Three beats in every bar.', 'C4:1 E4:3 G4:5 | G4:5:2 E4:3 | F4:4 E4:3 D4:2 | C4:1:3', 'C3:5:3 | C3:5:3 | G3:1:3 | C3:5:3', { meter: [[1, 3]] }),
  own('read-outer', 'Further out', 'Up to high C and down to low C.', 'G4:1 A4:2 B4:3 C5:4 | B4:3:2 G4:1:2 | r::4 | r::4', 'r::4 | r::4 | F3:1 E3:2 D3:3 C3:4 | D3:3:2 C3:4:2'),
  own('sharps', 'F sharp and B flat', 'One black key in each half.', 'D4:1 E4:2 F#4:3 G4:4 | A4:5 F#4:3 D4:1:2 | F4:1 G4:2 A4:3 Bb4:4 | A4:3 G4:2 F4:1:2', rests(4), { noBacking: true }),
  // The tune is read from the built-in Twinkle, so there is only one copy of it.
  own('twinkle-chords', 'Twinkle with chords', 'The tune in one hand; C, F and G chords in the other.', globalThis.SONGS.find(s => s.id === 'twinkle').right,
    `${C3}:2 ${C3}:2 | ${F3}:2 ${C3}:2 | ${F3}:2 ${C3}:2 | ${G3}:2 ${C3}:2 | ${C3}:2 ${F3}:2 | ${C3}:2 ${G3}:2 | ${C3}:2 ${F3}:2 | ${C3}:2 ${G3}:2 | ${C3}:2 ${C3}:2 | ${F3}:2 ${C3}:2 | ${F3}:2 ${C3}:2 | ${G3}:2 ${C3}:2`, { by: 'Traditional French tune', bpm: 84 }),
];

/* ---------- small rules, tested on their own ---------- */
const byId = id => LESSONS.find(l => l.id === id), LISTS = ['course', 'reading', 'chords'];
const next = done => { const l = LISTS.flatMap(k => LESSONS.filter(x => x.list === k)); return l.find(x => !done[x.id]) || l.find(x => done[x.id] === 'skipped') || null; };
const keysIn = ([a, b]) => { const from = L.midi(a), to = L.midi(b); return Array.from({ length: to - from + 1 }, (_, i) => from + i); };
// "C4:2 C4+E4 r" as [{ t, d, ms, ds }], in beats. "C3~4+E4" holds C3 for 4 beats while the tune moves on. ds: how long each key is held.
const tune = text => { let t = 0; return text.split(' ').map(tok => { const [p, d = 1] = tok.split(':'), keys = p === 'r' ? [] : p.split('+').map(k => k.split('~')), n = { t, d: +d, ms: keys.map(([k]) => L.midi(k)), ds: keys.map(([, hold]) => +(hold || d)) }; t += n.d; return n; }); };
const word = m => m % 12 === 10 ? 'A sharp or B flat' : L.letter(m).replace('♯', ' sharp'); // B flat is the one flat the lessons teach
const hint = (got, want) => `That was ${word(got)}. Try further to the ${got > want ? 'left' : 'right'}.`;
// taps and beats are in beats. A tap within a quarter of a beat counts; many extra taps are not "in time".
function timing(taps, beats) {
  if (!taps.length) return { good: false, text: 'No taps this time. Press Start again, listen to the clicks, then join in.' };
  const near = beats.map(b => taps.map(t => t - b).sort((x, y) => Math.abs(x) - Math.abs(y))[0]).filter(d => Math.abs(d) <= 0.25), extra = taps.length > beats.length * 1.5;
  const good = !extra && near.length >= beats.length * 0.75, lean = near.reduce((s, d) => s + d, 0) / (near.length || 1), side = Math.abs(lean) > 0.12 ? ` You were a little ${lean < 0 ? 'early' : 'late'}.` : '';
  return { good, text: `${near.length} of ${beats.length} on the beat.${side} ${good ? 'Nice and steady.' : extra ? 'Tap only once for each beat you are asked for.' : 'Try again: listen to a few clicks before you join in.'}` };
}

/* ---------- pictures ---------- */
function keyboard(pic, press) {
  const all = keysIn(pic.keys), white = all.filter(m => !L.isBlack(m)), w = 100 / white.length, marks = Object.fromEntries(Object.entries(pic.marks || {}).map(([k, v]) => [L.midi(k), v])), lettered = m => pic.letters === true || Array.isArray(pic.letters) && pic.letters.some(k => L.midi(k) === m);
  const bed = el('div', { className: 'keybed', role: 'group', ariaLabel: 'Piano keys. Use the arrow keys to move along them.' }), btn = new Map();
  for (const m of [...white, ...all.filter(L.isBlack)]) {
    const v = marks[m], b = el('button', { className: L.isBlack(m) ? 'black' : 'white', value: m, tabIndex: m === L.midi(pic.keys[0]) ? 0 : -1, ariaLabel: `${m === 60 ? 'Middle C' : word(m)}${v ? `, ${v[0] === 'R' ? 'right' : 'left'} hand finger ${v[1]}` : ''}`, onclick: () => press(m, b) },
      v && el('b', { className: v[0] === 'R' ? 'r' : 'l', textContent: v[1] }, el('small', { textContent: v[0] })), !L.isBlack(m) && el('span', { textContent: lettered(m) ? L.letter(m) : '' }));
    b.style.left = `${L.isBlack(m) ? white.indexOf(m - 1) * w + w * 0.69 : white.indexOf(m) * w}%`; b.style.width = `${L.isBlack(m) ? w * 0.62 : w}%`; btn.set(m, b);
  }
  bed.append(...all.map(m => btn.get(m))); // in playing order, for screen readers
  bed.onkeydown = e => { const m = +document.activeElement.value, d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const b = btn.get(m + d); if (b) { btn.get(m).tabIndex = -1; b.tabIndex = 0; b.focus(); } };
  return { bed, btn };
}
const TIPS = [[14, 74], [40, 26], [63, 14], [86, 24], [108, 46]]; // thumb to little finger of a right hand, seen from above
function handPic(hand, nums, press) {
  const at = x => hand === 'right' ? x : 126 - x, box = el('figure', { className: `handpic ${hand}` }), pic = el('div');
  pic.innerHTML = `<svg viewBox="0 0 126 122" aria-hidden="true"><rect x="${at(63) - 37}" y="72" width="74" height="46" rx="16"/>${TIPS.map(([x, y], k) => `<path d="M${at(x)} ${y}L${at(k ? 34 + (k - 1) * 19 : 34)} ${k ? 86 : 102}"/>`).join('')}</svg>`;
  TIPS.forEach(([x, y], k) => { const name = `${L.FINGERS[k + 1]}`, b = press ? el('button', { ariaLabel: `${hand} ${name}`, value: k + 1, onclick: () => press(k + 1, b) }) : el('b', { textContent: nums ? k + 1 : '', ariaHidden: 'true' }); b.style.left = `${at(x) / 1.26}%`; b.style.top = `${y / 1.22}%`; pic.append(b); });
  box.append(pic, el('figcaption', { textContent: `${hand === 'right' ? 'Right' : 'Left'} hand` })); return box;
}
const blocks = list => { const total = list.reduce((s, [, d]) => s + d, 0), box = el('div', { className: 'blocks', role: 'img', ariaLabel: list.map(([w]) => w).join(', ') }, ...list.map(([w, d]) => { const i = el('i', { textContent: w }); i.style.flexGrow = d; return i; })); box.style.setProperty('--beats', total); return box; };
const PEDALS = '<svg viewBox="0 0 240 130" role="img" aria-label="Three pedals under a piano. The one on the right is marked."><path class="wood" d="M20 8h200v26H20z"/><path class="brass" d="M54 34h12v34q10 6 10 26t-16 20q-16 0-16-20t10-26zM114 34h12v34q10 6 10 26t-16 20q-16 0-16-20t10-26z"/><path class="brass on" d="M174 34h12v34q10 6 10 26t-16 20q-16 0-16-20t10-26z"/><path class="arrow" d="M224 92h-20M212 84l-9 8 9 8"/></svg>';

/* ---------- sound ---------- */
let set = [], timers = [];
const quiet = () => { timers.forEach(clearTimeout); timers = []; globalThis.Sound?.stop(); };
const later = (fn, ms) => timers.push(setTimeout(fn, ms));
const ready = () => { Sound.start(); return Sound.load(set).then(() => new Promise(ok => { let n = 0; const wait = () => Sound.now() !== null || n++ > 10 ? ok() : setTimeout(wait, 40); wait(); })); };
const note = m => { Sound.start(); if (set.includes(m)) Sound.load(set).then(() => Sound.play(m, null, { key: 0.8, ring: 0.8 })); };
function hear(text, { pedal, bpm = 88 } = {}, light) {
  quiet(); const list = tune(text), beat = 60 / bpm, end = list.at(-1).t + list.at(-1).d, mine = timers;
  return ready().then(() => { if (mine !== timers) return; const at = (Sound.now() ?? 0) + 0.08;
    for (const n of list) { n.ms.forEach((m, k) => { const key = n.ds[k] * beat * 0.95, ring = pedal === true ? (end + 1.5 - n.t) * beat : pedal === 'each' ? n.d * beat : key; Sound.play(m, at + n.t * beat, { key: pedal ? key * 0.6 : key, ring }); }); later(() => light?.(list.flatMap(x => x.ms.filter((_, k) => x.t <= n.t && x.t + x.ds[k] > n.t + 1e-6))), n.t * beat * 1000 + 80); }
    later(() => light?.([]), end * beat * 1000 + 80); });
}

/* ---------- one lesson ---------- */
const at = {}; // the step each lesson is on, while the page is open
let shown = null;
function show(box, id, info, go) {
  const l = byId(id); if (!l) return go.learn(); const n = l.steps.length + 1, state = info.saved?.course?.[id]; at[id] ??= 0;
  const leave = fn => { quiet(); delete at[id]; shown = null; fn(); }, move = k => { quiet(); at[id] = k; paint(true); };
  function paint(moved) {
    const i = at[id], last = i === n - 1, step = last ? null : l.steps[i], head = el('h3', { id: 'stephead', tabIndex: -1, textContent: last ? 'Now play' : step.title });
    const pic = el('div', { className: 'steppic' }), body = el('div', { className: 'stepdo' }), song = last && info.songs.find(s => s.id === l.play.song);
    const words = last ? `You are ready for ${song?.title || 'the exercise'}. The app shows each key and finger. ${l.play.mode === 'loop' ? `It counts first, then plays at ${song && info.saved?.speeds ? L.percent(L.speedOf(info.saved, song)) : 'half'} speed, so you can join in.` : 'Take one note at a time, on your own piano.'}${l.play.pedal ? ' Switch on Pedal to see when to press it.' : ''}${l.note ? ` ${l.note}` : ''}` : step.text;
    const btn = (id, text, fn, lead) => el('button', { id, className: lead ? 'lead' : '', textContent: text, onclick: fn });
    const main = last ? btn('lessonplay', `Play ${song?.title || 'the exercise'}`, () => leave(() => { go.done(id); const { song, ...where } = l.play; go.open(song, where); }), true) : btn('lessonnext', 'Next', () => move(i + 1), true); if (last) main.insertAdjacentHTML('afterbegin', PLAY);
    box.replaceChildren(el('article', { className: 'lesson' },
      el('div', { className: 'lessontop' }, btn('lessonall', 'All lessons', () => { quiet(); go.learn(); }), el('h2', { textContent: l.title }), el('p', { id: 'stepcount', textContent: `Step ${i + 1} of ${n}` })),
      el('div', { className: 'stepbar', ariaHidden: 'true' }, ...Array.from({ length: n }, (_, k) => el('i', { className: k <= i ? 'y' : '' }))), pic, head, el('p', { className: 'steptext', textContent: words }), body,
      el('div', { className: 'stepnav' }, btn('lessonback', 'Back', () => i ? move(i - 1) : (quiet(), go.learn())), btn('lessonskip', state === 'done' ? 'Leave this lesson' : 'Skip this lesson', () => leave(() => { if (state !== 'done') go.skip(id); go.learn(); })), main),
      l.teacher && i === 0 && el('p', { className: 'teacher', textContent: `A piano teacher should check: ${l.teacher}.` })));
    if (last) pic.append(el('div', { className: 'bignote' }, '♪')); else fill(pic, body, step);
    if (moved) { box.scrollIntoView?.({ block: 'start' }); head.focus({ preventScroll: true }); }
  }
  const same = shown?.id === id && shown.box === box && box.querySelector('.lesson'); shown = { id, box }; if (!same) { quiet(); paint(box.contains(document.activeElement)); }
}
function fill(pic, body, s) {
  const say = el('p', { className: 'answer', role: 'status' }), tell = (ok, text) => { say.className = `answer ${ok ? 'yes' : 'no'}`; say.textContent = text; }, sum = new Set(); let btn = new Map(), onkey = () => {};
  const light = ms => { for (const [m, b] of btn) b.classList.toggle('on', ms.includes(m)); };
  if (s.pic?.keys) { const k = keyboard(s.pic, (m, b) => { note(m); onkey(m, b); }); btn = k.btn; pic.append(k.bed); keysIn(s.pic.keys).forEach(m => sum.add(m)); }
  else if (s.pic?.hands) pic.append(el('div', { className: 'handpics' }, ...s.pic.hands.map(h => handPic(h, s.pic.nums, s.fingers && ((f, b) => onkey(f, b))))));
  else if (s.pic?.staff) pic.innerHTML = Reading.staff(s.pic.staff);
  else if (s.pic?.blocks) pic.append(blocks(s.pic.blocks)); else if (s.pic?.pedals) pic.innerHTML = PEDALS;
  for (const [, t] of s.hear || []) tune(t).forEach(n => n.ms.forEach(m => sum.add(m))); for (const p of s.quiz?.notes || []) sum.add(L.midi(p.replace('_', '')));
  if (s.beat) sum.add(60);
  set = [...sum]; if (set.length) globalThis.Sound?.load(set);
  if (s.hear) body.append(el('div', { className: 'choices' }, ...s.hear.map(([text, t, o]) => { const b = el('button', { className: 'hear', onclick: () => hear(t, o, light) }); b.innerHTML = PLAY; b.append(text); return b; })));
  if (s.tap) {
    let k = 0, got = new Set(), wipe = null; const ask = el('p', { className: 'ask', textContent: s.tap[0].say }); body.append(ask, say);
    onkey = (m, b) => {
      const q = s.tap[k]; wipe?.(); if (!q) return; const want = q.keys.map(L.midi), twin = want.find(w => w !== m && (w - m) % 12 === 0); // the same letter somewhere else on this keyboard
      if (!want.includes(m) && twin) return tell(false, `That is ${word(m)} too, but this time use the ${twin < m ? 'lower' : 'higher'} one, further to the ${twin < m ? 'left' : 'right'}.`);
      if (!want.includes(m)) return tell(false, q.all ? `That was ${word(m)}, which is not one of them. ${got.size ? `You have ${got.size} of ${want.length}. Keep going.` : 'Have another look.'}` : hint(m, want[0]));
      if (q.all) { got.add(m); b.classList.add('ok'); if (got.size < want.length) return tell(true, `Yes, that is ${got.size} of ${want.length}.`); if (want.length > 2) { const now = k + 1; later(() => { if (k === now && !got.size) for (const x of want) note(x); }, 700); } }
      const old = [...btn.values()].filter(x => x.classList.contains('ok')); b.classList.add('ok'); const clear = wipe = () => { if (wipe !== clear) return; wipe = null; old.forEach(x => x.classList.remove('ok')); b.classList.remove('ok'); }; later(clear, 900); // or at the next tap, so it can't wipe that one's tick
      got = new Set(); k++;
      const more = s.tap[k]; ask.textContent = more ? more.say : 'All done.'; tell(true, more ? `Yes. ${more.say}` : 'Yes, well done. Press Next when you are ready.');
    };
  }
  if (s.fingers) {
    let k = 0; const { hand, ask: list } = s.fingers, line = f => `Tap finger ${f} of your ${hand} hand.`, ask = el('p', { className: 'ask', textContent: line(list[0]) }); body.append(ask, say);
    onkey = (f, b) => {
      const want = list[k]; if (!want) return; if (f !== want) return tell(false, `That is finger ${f}, the ${L.FINGERS[f]}. Count from the thumb: ${[1, 2, 3, 4, 5].slice(0, want).join(', ')}.`);
      b.textContent = f; b.classList.add('ok'); b.ariaLabel += `, finger ${f}`; k++; const more = list[k]; ask.textContent = more ? line(more) : 'All done.'; tell(true, more ? `Yes, the ${L.FINGERS[f]} is ${f}. ${line(more)}` : 'Yes. You know all five numbers.');
    };
  }
  if (s.pick) {
    const { ask, options, answer, hint } = s.pick, bs = options.map(o => el('button', { className: 'choice', textContent: o, onclick: () => { const ok = o === answer; bs.forEach(b => b.setAttribute('aria-pressed', false)); if (ok) bs[options.indexOf(o)].setAttribute('aria-pressed', true); tell(ok, ok ? `Yes: ${answer}.` : `Not quite. ${hint}`); } }));
    body.append(el('p', { className: 'ask', textContent: ask }), el('div', { className: 'choices', role: 'group', ariaLabel: ask }, ...bs), say);
  }
  if (s.beat) beatStep(pic, body, say, tell, s.beat);
  if (s.quiz) Reading.quiz(pic, body, s.quiz, { play: p => note(L.midi(p)) });
}
// Clicks and lights count one bar, then two or more bars to tap along with. Works without sound too, from the lights.
function beatStep(pic, body, say, tell, { bar, on, bpm }) {
  const dots = Array.from({ length: bar }, (_, i) => el('i', { textContent: i + 1, className: on.includes(i + 1) ? 'tap' : '' })), count = el('p', { className: 'ask', textContent: 'Press Start, then tap the big button.' }); pic.append(el('div', { className: 'beats', ariaHidden: 'true' }, ...dots));
  const ms = 60000 / bpm, total = Math.max(8, bar * 4), want = Array.from({ length: total }, (_, i) => i).filter(i => on.includes(i % bar + 1)); let zero = 0, taps = [], running = false, pressed = false;
  const tap = e => { if (e.type === 'keydown') { if (e.repeat || e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); } else if (e.type === 'click' && pressed) { pressed = false; return; } else pressed = e.type === 'pointerdown'; // the click that ends a press is not a second tap
    const now = performance.now(); pad.classList.add('hit'); setTimeout(() => pad.classList.remove('hit'), 90); const b = (now - zero) / ms; if (running && b > -0.5 && b < total) taps.push(b); };
  const pad = el('button', { id: 'beatpad', textContent: 'Tap here', onpointerdown: tap, onkeydown: tap, onclick: tap }), start = el('button', { id: 'beatstart', textContent: 'Start', onclick: async () => {
    quiet(); const mine = timers; running = false; taps = []; tell(true, ''); count.textContent = 'Get ready...'; pad.focus({ preventScroll: true }); await ready(); if (mine !== timers) return;
    const a = Sound.now(), lead = 150; zero = performance.now() + lead + bar * ms; running = true;
    for (let i = -bar; i < total; i++) { const k = (i + bar) % bar, t = lead + (i + bar) * ms; if (a !== null) Sound.click(!k, a + t / 1000); later(() => { dots.forEach((d, j) => d.classList.toggle('on', j === k)); if (i === -bar) count.textContent = 'Listen...'; if (i === 0) count.textContent = on.length === bar ? 'Now tap every beat.' : 'Now tap on 1.'; }, t); }
    later(() => { running = false; dots.forEach(d => d.classList.remove('on')); const r = timing(taps, want); count.textContent = 'Finished.'; tell(r.good, r.text); start.textContent = 'Start again'; }, lead + (bar + total) * ms);
  } });
  body.append(el('div', { className: 'choices' }, start), pad, count, say);
}

/* ---------- the list ---------- */
const HEADS = { course: ['The course', 'Start at the top and go in order, or skip what you know'], reading: ['Reading music', 'Start any time beside the course'], chords: ['Chords', 'Best after "Your first chord"'] };
function draw(box, info, go) {
  shown = null; quiet(); const done = info.saved?.course || {}, now = globalThis.Welcome && info.saved?.about ? Welcome.lesson(info.saved) : next(done), count = LESSONS.filter(l => l.list === 'course' && done[l.id] === 'done').length, all = LESSONS.filter(l => l.list === 'course').length, focus = box.contains(document.activeElement) && document.activeElement.id;
  const main = el('button', { id: 'learnnext', className: 'nextlesson', onclick: () => now ? go.lesson(now.id) : go.to('songs') }, el('span', { className: 'words' }, el('span', { textContent: !now ? 'You finished every lesson' : done[now.id] ? 'You skipped this one' : Object.keys(done).length ? 'Next lesson' : 'Start here' }), el('strong', { textContent: now ? now.title : 'Choose a song' }), el('span', { textContent: now ? `${now.about}. About ${now.minutes} minutes.` : 'Every lesson below stays open.' })), el('span', { className: 'disc' })); main.lastChild.innerHTML = PLAY;
  const row = (l, i) => { const s = done[l.id] === 'done' ? 'Done' : done[l.id] === 'skipped' ? 'Skipped' : l === now ? 'Next' : ''; return el('li', {}, el('button', { id: `row-${l.id}`, className: `lessonrow${l === now ? ' is-next' : ''}`, value: l.id, onclick: () => go.lesson(l.id) }, el('b', { className: 'n', textContent: i + 1 }), el('span', { className: 'words' }, el('strong', { textContent: l.title }), el('span', { textContent: l.about })), el('span', { className: 'side' }, s && el('b', { textContent: (s === 'Done' ? '✓ ' : '') + s }), el('small', { textContent: `${l.minutes} min` })))); };
  const list = k => el('section', { className: 'group' }, el('h2', {}, HEADS[k][0], el('small', { textContent: HEADS[k][1] })), el('ol', { className: 'lessons' }, ...LESSONS.filter(l => l.list === k).map(row)));
  const warm = (info.warmups || []).filter(s => !s.course);
  box.replaceChildren(main, el('div', { className: 'learnbar' }, el('p', { textContent: `${count} of ${all} course lessons done` }), now && !done[now.id] && el('button', { id: 'learnskip', textContent: 'Skip this one', ariaLabel: `Skip ${now.title}`, onclick: () => go.skip(now.id) })), ...LISTS.map(list),
    el('section', { className: 'group' }, el('h2', {}, 'Warm-ups', el('small', { textContent: 'Fingers, a scale and chords' })), el('div', { className: 'cards' }, ...warm.map(s => el('button', { className: 'song', value: s.id, onclick: () => go.open(s.id) }, el('strong', { textContent: s.title }), el('span', { textContent: s.about }))))),
    el('section', { className: 'group' }, el('h2', {}, 'How the app works', el('small', { textContent: 'What each button does' })), el('button', { id: 'gohelp', textContent: 'Open the guide', onclick: go.help })));
  if (focus) (document.getElementById(focus) || main).focus({ preventScroll: true });
}
globalThis.Course = { LESSONS, SONGS, draw, show, stop: quiet, next, keysIn, tune, hint, timing };
}
