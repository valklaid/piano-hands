// Built-in songs: traditional or public-domain tunes in our own simple arrangements.
// Each note is pitch:finger:beats (beats default to 1). Bars are separated by "|". lesson.js explains the rest.
// type is one of: Nursery rhyme, Folk and hymns, Classical, Carol, Warm-up, or Your music. SONG-SOURCES.md lists where each tune comes from.
globalThis.SONGS = [
  {
    id: 'finger-numbers', title: 'Finger numbers', type: 'Warm-up', warmup: true, bpm: 84,
    about: 'Thumbs are 1, little fingers are 5.',
    right: 'C4:1 D4:2 E4:3 F4:4 | G4:5 F4:4 E4:3 D4:2 | C4:1 E4:3 G4:5 E4:3 | D4:2 F4:4 D4:2 C4:1',
    left: 'G3:1 F3:2 E3:3 D3:4 | C3:5 D3:4 E3:3 F3:2 | G3:1 E3:3 C3:5 E3:3 | F3:2 D3:4 F3:2 G3:1',
  },
  {
    id: 'c-scale', title: 'C major scale', type: 'Warm-up', warmup: true, bpm: 76,
    about: 'Eight notes with five fingers: tuck the thumb under.',
    right: 'C4:1 D4:2 E4:3 F4:1 | G4:2 A4:3 B4:4 C5:5 | C5:5 B4:4 A4:3 G4:2 | F4:1 E4:3 D4:2 C4:1',
    left: 'C3:1 B2:2 A2:3 G2:1 | F2:2 E2:3 D2:4 C2:5 | C2:5 D2:4 E2:3 F2:2 | G2:1 A2:3 B2:2 C3:1',
  },
  {
    id: 'three-chords', title: 'Three chords', type: 'Warm-up', warmup: true, pedal: 'bar', bpm: 84,
    about: 'C, F and G: one note at a time, then all together.',
    right: `C4:1 E4:3 G4:5 E4:3 | C4+E4+G4:1+3+5:4 | C4:1 F4:3 A4:5 F4:3 | C4+F4+A4:1+3+5:4 |
            B3:1 D4:2 G4:5 D4:2 | B3+D4+G4:1+2+5:4 | C4:1 E4:3 G4:5 E4:3 | C4+E4+G4:1+3+5:4`,
    left: `C3:5 E3:3 G3:1 E3:3 | C3+E3+G3:5+3+1:4 | C3:5 F3:2 A3:1 F3:2 | C3+F3+A3:5+2+1:4 |
           B2:5 D3:3 G3:1 D3:3 | B2+D3+G3:5+3+1:4 | C3:5 E3:3 G3:1 E3:3 | C3+E3+G3:5+3+1:4`,
  },
  {
    id: 'ode-to-joy', title: 'Ode to Joy', type: 'Classical', by: 'Ludwig van Beethoven', bpm: 104,
    about: 'Your hands never leave their starting keys.',
    right: `E4:3 E4:3 F4:4 G4:5 | G4:5 F4:4 E4:3 D4:2 | C4:1 C4:1 D4:2 E4:3 | E4:3:1.5 D4:2:0.5 D4:2:2 |
            E4:3 E4:3 F4:4 G4:5 | G4:5 F4:4 E4:3 D4:2 | C4:1 C4:1 D4:2 E4:3 | D4:2:1.5 C4:1:0.5 C4:1:2 |
            D4:2 D4:2 E4:3 C4:1 | D4:2 E4:3:0.5 F4:4:0.5 E4:3 C4:1 | D4:2 E4:3:0.5 F4:4:0.5 E4:3 D4:2 | C4:1 D4:2 G4:5:2 |
            E4:3 E4:3 F4:4 G4:5 | G4:5 F4:4 E4:3 D4:2 | C4:1 C4:1 D4:2 E4:3 | D4:2:1.5 C4:1:0.5 C4:1:2`,
    left: `C3:5:4 | G3:1:4 | C3:5:4 | G3:1:4 |
           C3:5:4 | G3:1:4 | C3:5:4 | G3:1:2 C3:5:2 |
           G3:1:2 C3:5:2 | G3:1:2 C3:5:2 | G3:1:4 | C3:5:2 G3:1:2 |
           C3:5:4 | G3:1:4 | C3:5:4 | G3:1:2 C3:5:2`,
  },
  {
    id: 'twinkle', title: 'Twinkle Twinkle Little Star', type: 'Nursery rhyme', by: 'Traditional French tune', bpm: 96,
    about: 'The right hand slides one key to reach the high note.',
    right: `C4:1 C4:1 G4:4 G4:4 | A4:5 A4:5 G4:4:2 | F4:4 F4:4 E4:3 E4:3 | D4:2 D4:2 C4:1:2 |
            G4:5 G4:5 F4:4 F4:4 | E4:3 E4:3 D4:2:2 | G4:5 G4:5 F4:4 F4:4 | E4:3 E4:3 D4:2:2 |
            C4:1 C4:1 G4:4 G4:4 | A4:5 A4:5 G4:4:2 | F4:4 F4:4 E4:3 E4:3 | D4:2 D4:2 C4:1:2`,
    left: `C3:5:4 | F3:2:2 C3:5:2 | F3:2:2 C3:5:2 | G3:1:2 C3:5:2 |
           C3:5:2 G3:1:2 | C3:5:2 G3:1:2 | C3:5:2 G3:1:2 | C3:5:2 G3:1:2 |
           C3:5:4 | F3:2:2 C3:5:2 | F3:2:2 C3:5:2 | G3:1:2 C3:5:2`,
  },
  {
    id: 'jingle-bells', title: 'Jingle Bells', type: 'Carol', pedal: 'bar', by: 'James Lord Pierpont', bpm: 120,
    about: 'The chorus. A little quicker, with some short notes.',
    right: `E4:3 E4:3 E4:3:2 | E4:3 E4:3 E4:3:2 | E4:3 G4:5 C4:1:1.5 D4:2:0.5 | E4:3:4 |
            F4:4 F4:4 F4:4:1.5 F4:4:0.5 | F4:4 E4:3 E4:3 E4:3:0.5 E4:3:0.5 | E4:3 D4:2 D4:2 E4:3 | D4:2:2 G4:5:2 |
            E4:3 E4:3 E4:3:2 | E4:3 E4:3 E4:3:2 | E4:3 G4:5 C4:1:1.5 D4:2:0.5 | E4:3:4 |
            F4:4 F4:4 F4:4:1.5 F4:4:0.5 | F4:4 E4:3 E4:3 E4:3:0.5 E4:3:0.5 | G4:5 G4:5 F4:4 D4:2 | C4:1:4`,
    left: `C3:5:2 G3:1:2 | C3:5:2 G3:1:2 | C3:5:4 | C3:5:2 G3:1:2 |
           F3:2:4 | C3:5:4 | G3:1:4 | G3:1:4 |
           C3:5:2 G3:1:2 | C3:5:2 G3:1:2 | C3:5:4 | C3:5:2 G3:1:2 |
           F3:2:4 | C3:5:4 | G3:1:4 | C3:5:4`,
  },
  {
    id: 'hot-cross-buns', title: 'Hot Cross Buns', type: 'Nursery rhyme', by: 'Traditional', bpm: 92,
    about: 'Only three keys in the right hand. The tune comes twice.',
    right: `E4:3 D4:2 C4:1:2 | E4:3 D4:2 C4:1:2 | C4:1:0.5 C4:1:0.5 C4:1:0.5 C4:1:0.5 D4:2:0.5 D4:2:0.5 D4:2:0.5 D4:2:0.5 | E4:3 D4:2 C4:1:2 |
            E4:3 D4:2 C4:1:2 | E4:3 D4:2 C4:1:2 | C4:1:0.5 C4:1:0.5 C4:1:0.5 C4:1:0.5 D4:2:0.5 D4:2:0.5 D4:2:0.5 D4:2:0.5 | E4:3 D4:2 C4:1:2`,
    left: `C3:5:4 | C3:5:4 | C3:5:2 G3:1:2 | C3:5:4 |
           C3:5 G3:1 C3:5:2 | C3:5 G3:1 C3:5:2 | C3:5:2 G3:1:2 | C3:5 G3:1 C3:5:2`,
  },
  {
    id: 'mary-lamb', title: 'Mary Had a Little Lamb', type: 'Nursery rhyme', by: 'Traditional American tune', bpm: 104,
    about: 'Five keys, and your hands stay still.',
    right: `E4:3 D4:2 C4:1 D4:2 | E4:3 E4:3 E4:3:2 | D4:2 D4:2 D4:2:2 | E4:3 G4:5 G4:5:2 |
            E4:3 D4:2 C4:1 D4:2 | E4:3 E4:3 E4:3 E4:3 | D4:2 D4:2 E4:3 D4:2 | C4:1:4`,
    left: 'C3:5:4 | C3:5:4 | G3:1:4 | C3:5:4 | C3:5:4 | C3:5:4 | G3:1:4 | C3:5:4',
  },
  {
    id: 'au-clair', title: 'Au Clair de la Lune', type: 'Nursery rhyme', by: 'Traditional French', bpm: 100,
    about: 'The hand moves down once, in the middle.',
    right: `G4:3 G4:3 G4:3 A4:4 | B4:5:2 A4:4:2 | G4:3 B4:5 A4:4 A4:4 | G4:3:4 |
            G4:3 G4:3 G4:3 A4:4 | B4:5:2 A4:4:2 | G4:3 B4:5 A4:4 A4:4 | G4:3:4 |
            A4:5 A4:5 A4:5 A4:5 | E4:2:2 E4:2:2 | A4:5 G4:4 F#4:3 E4:2 | D4:1:4 |
            G4:3 G4:3 G4:3 A4:4 | B4:5:2 A4:4:2 | G4:3 B4:5 A4:4 A4:4 | G4:3:4`,
    left: `G2:5:4 | G2:5:2 D3:1:2 | G2:5:2 D3:1:2 | G2:5:4 |
           G2:5:4 | G2:5:2 D3:1:2 | G2:5:2 D3:1:2 | G2:5:4 |
           D3:1:4 | A2:4:4 | A2:4:4 | D3:1:4 |
           G2:5:4 | G2:5:2 D3:1:2 | G2:5:2 D3:1:2 | G2:5:4`,
  },
  {
    id: 'frere-jacques', title: 'Frère Jacques', type: 'Nursery rhyme', by: 'Traditional French', bpm: 100,
    about: 'Every bar comes twice, so you only learn four.',
    right: `G4:1 A4:2 B4:3 G4:1 | G4:1 A4:2 B4:3 G4:1 | B4:3 C5:4 D5:5:2 | B4:3 C5:4 D5:5:2 |
            D5:4:0.5 E5:5:0.5 D5:4:0.5 C5:3:0.5 B4:2 G4:1 | D5:4:0.5 E5:5:0.5 D5:4:0.5 C5:3:0.5 B4:2 G4:1 | G4:4 D4:1 G4:4:2 | G4:4 D4:1 G4:4:2`,
    left: `G2:5:4 | G2:5:4 | G2:5:2 D3:1:2 | G2:5:2 D3:1:2 |
           G2:5:4 | G2:5:4 | G2:5 D3:1 G2:5:2 | G2:5 D3:1 G2:5:2`,
  },
  {
    id: 'london-bridge', title: 'London Bridge', type: 'Nursery rhyme', by: 'Traditional', bpm: 108,
    about: 'Six keys next to each other in the right hand.',
    right: `G4:4:1.5 A4:5:0.5 G4:4 F4:3 | E4:2 F4:3 G4:4:2 | D4:1 E4:2 F4:3:2 | E4:2 F4:3 G4:4:2 |
            G4:4:1.5 A4:5:0.5 G4:4 F4:3 | E4:2 F4:3 G4:4:2 | D4:1:2 G4:4:2 | E4:2 C4:1:3`,
    left: 'C3:5:4 | C3:5:4 | G3:1:4 | C3:5:4 | C3:5:4 | C3:5:4 | G3:1:4 | C3:5:4',
  },
  {
    id: 'saints', title: 'When the Saints Go Marching In', type: 'Folk and hymns', by: 'African American spiritual', bpm: 132,
    about: 'Starts with three short notes before the first full bar.',
    meter: [[1, 3], [2, 4]],
    right: `C4:1 E4:3 F4:4 | G4:5:4~5 | r C4:1 E4:3 F4:4 | G4:5:4~5 |
            r C4:1 E4:3 F4:4 | G4:5:2 E4:3:2 | C4:1:2 E4:3:2 | D4:2:4~5 |
            r E4:3 E4:3 D4:2 | C4:1:3 C4:1 | E4:3:2 G4:5 G4:5 | G4:5 F4:4:3~4 |
            r::2 E4:3 F4:4 | G4:5:2 E4:3:2 | C4:1:2 D4:2:2 | C4:1:4`,
    left: `r::3 | C3:5:4 | C3:5:4 | C3:5:4 |
           C3:5:4 | C3:5:4 | C3:5:4 | G3:1:4 |
           G3:1:4 | C3:5:4 | C3:5:4 | F3:2:4 |
           F3:2:4 | C3:5:4 | G3:1:4 | C3:5:4`,
  },
  {
    id: 'amazing-grace', title: 'Amazing Grace', type: 'Folk and hymns', by: 'Traditional American hymn', bpm: 84, pedal: 'bar',
    about: 'Three beats in a bar, with one note before the first bar.',
    meter: [[1, 1], [2, 3]],
    right: `D4:1 | G4:3:2 B4:5:0.5 G4:3:0.5 | B4:5:2 A4:4 | G4:3:2 E4:2 |
            D4:1:2 D4:1 | G4:3:2 B4:5:0.5 G4:3:0.5 | B4:5:2 A4:4 | D5:5:3~5 |
            r::2 B4:3 | D5:5:1.5 B4:3:0.5 D5:5:0.5 B4:3:0.5 | G4:2:2 D4:1 | E4:2:1.5 G4:3:0.5 G4:3:0.5 E4:2:0.5 |
            D4:1:2 D4:1 | G4:3:2 B4:5:0.5 G4:3:0.5 | B4:5:2 A4:4 | G4:3:3`,
    left: `r | G2:5:3 | G2:5:2 D3:1 | C3:2:3 |
           G2:5:3 | G2:5:3 | G2:5:2 D3:1 | D3:1:3 |
           D3:1:3 | G2:5:3 | G2:5:3 | C3:2:3 |
           G2:5:3 | G2:5:3 | D3:1:3 | G2:5:3`,
  },
  {
    id: 'silent-night', title: 'Silent Night', type: 'Carol', by: 'Franz Xaver Gruber', bpm: 92,
    about: 'Slow and gentle, three beats in a bar.',
    meter: [[1, 3]],
    right: `G4:2:1.5 A4:3:0.5 G4:2 | E4:1:3 | G4:2:1.5 A4:3:0.5 G4:2 | E4:1:3 |
            D5:3:2 D5:3 | B4:1:3 | C5:2:2 C5:2 | G4:1:3 |
            A4:3:2 A4:3 | C5:5:1.5 B4:4:0.5 A4:3 | G4:2:1.5 A4:3:0.5 G4:2 | E4:1:3 |
            A4:3:2 A4:3 | C5:5:1.5 B4:4:0.5 A4:3 | G4:2:1.5 A4:3:0.5 G4:2 | E4:1:3 |
            D5:3:2 D5:3 | F5:5:1.5 D5:3:0.5 B4:1 | C5:2:3 | E5:4:3 |
            C5:5:1.5 G4:2:0.5 E4:1 | G4:5:1.5 F4:4:0.5 D4:2 | C4:1:3~6 | r::3`,
    left: `C3:5:3 | C3:5 E3:3 G3:1 | C3:5:3 | C3:5 E3:3 G3:1 |
           G3:1:3 | G3:1 F3:2 D3:4 | C3:5:3 | C3:5 E3:3 G3:1 |
           F3:2:3 | F3:2:3 | C3:5:3 | C3:5 E3:3 G3:1 |
           F3:2:3 | F3:2:3 | C3:5:3 | C3:5 E3:3 G3:1 |
           G3:1:3 | G3:1 F3:2 D3:4 | C3:5:3 | C3:5 E3:3 G3:1 |
           C3:5:3 | G3:1:3 | C3:5 E3:3 G3:1 | C3:5:3`,
  },
  {
    id: 'minuet-in-g', title: 'Minuet in G', type: 'Classical', by: 'Christian Petzold', bpm: 108,
    about: 'The first 16 bars. Bach\'s family notebook made it famous.',
    meter: [[1, 3]],
    right: `D5:5 G4:1:0.5 A4:2:0.5 B4:3:0.5 C5:4:0.5 | D5:5 G4:1 G4:1 | E5:3 C5:1:0.5 D5:2:0.5 E5:3:0.5 F#5:4:0.5 | G5:5 G4:1 G4:1 |
            C5:4 D5:5:0.5 C5:4:0.5 B4:3:0.5 A4:2:0.5 | B4:3 C5:4:0.5 B4:3:0.5 A4:2:0.5 G4:1:0.5 | F#4:2 G4:1:0.5 A4:2:0.5 B4:3:0.5 G4:1:0.5 | A4:2:3 |
            D5:5 G4:1:0.5 A4:2:0.5 B4:3:0.5 C5:4:0.5 | D5:5 G4:1 G4:1 | E5:3 C5:1:0.5 D5:2:0.5 E5:3:0.5 F#5:4:0.5 | G5:5 G4:1 G4:1 |
            C5:4 D5:5:0.5 C5:4:0.5 B4:3:0.5 A4:2:0.5 | B4:3 C5:4:0.5 B4:3:0.5 A4:2:0.5 G4:1:0.5 | A4:2 B4:3:0.5 A4:2:0.5 G4:1:0.5 F#4:2:0.5 | G4:1:3`,
    left: `G3:5:2 A3:4 | B3:3:3 | C4:2:3 | B3:3:3 |
           A3:4:3 | G3:5:3 | D4:1 B3:3 G3:5 | D4:1 D3:5:2 |
           B3:3:2 A3:4 | G3:5 B3:3 G3:5 | C4:2:3 | B3:3:2 G3:5 |
           A3:4:2 F#3:5 | G3:4:2 B3:3 | C4:2 D4:1 D3:5 | G3:1:2 G2:5`,
  },
  {
    id: 'fur-elise', title: 'Für Elise (opening)', type: 'Classical', by: 'Ludwig van Beethoven', bpm: 60,
    about: 'The famous first tune. The hands take turns.',
    meter: [[1, 0.5], [2, 1.5]], pulse: [[1, 0.5]], starts: [1, 6],
    right: `E5:5:0.25 D#5:4:0.25 | E5:5:0.25 D#5:4:0.25 E5:5:0.25 B4:2:0.25 D5:4:0.25 C5:3:0.25 | A4:2:0.5 r::0.25 C4:1:0.25 E4:2:0.25 A4:4:0.25 | B4:5:0.5 r::0.25 E4:1:0.25 G#4:3:0.25 B4:4:0.25 | C5:5:0.5 r::0.25 E4:1:0.25 E5:5:0.25 D#5:4:0.25 |
            E5:5:0.25 D#5:4:0.25 E5:5:0.25 B4:2:0.25 D5:4:0.25 C5:3:0.25 | A4:2:0.5 r::0.25 C4:1:0.25 E4:2:0.25 A4:4:0.25 | B4:5:0.5 r::0.25 E4:1:0.25 C5:5:0.25 B4:4:0.25 | A4:3:1.5`,
    left: `r::0.5 | r::1.5 | A2:5:0.25 E3:2:0.25 A3:1:0.25 r::0.75 | E3:4:0.25 G#3:2:0.25 B3:1:0.25 r::0.75 | A2:5:0.25 E3:2:0.25 A3:1:0.25 r::0.75 |
           r::1.5 | A2:5:0.25 E3:2:0.25 A3:1:0.25 r::0.75 | E3:4:0.25 G#3:2:0.25 B3:1:0.25 r::0.75 | A2:5:0.25 E3:2:0.25 A3:1:1`,
  },
];
