// Draws a few notes on a staff as SVG, and the "which note is this?" quiz. Always dark ink on light paper.
// Notes are "pitch:beats=words", as in "C4:1=C D4:2 | E4:4". "|" is a bar line, "r:1" a rest, "G4:2~" is tied to the next note, "_C4" goes on the lower (bass) staff when clef is 'both'.
{
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
// Outlines from the music font Bravura, (c) 2015 Steinberg Media Technologies GmbH, SIL Open Font License 1.1. One staff space is 10 units.
const INK = {
  treble: 'M15 -16.6C15 -17.1 15 -17.1 15.3 -17.4C15.9 -18 16.8 -18.8 17.5 -19.6C20.9 -23.3 22.9 -28.1 22.9 -32.6C22.9 -36.1 21.9 -39.5 20.3 -41.9C19.7 -42.8 18.6 -43.9 18.2 -43.9C17.6 -43.9 16.4 -42.9 15.6 -42C12.6 -38.7 11.7 -33.7 11.7 -29.6C11.7 -27.2 12 -24.6 12.2 -23C12.3 -22.5 12.4 -22.4 11.9 -22C9.3 -19.9 6.6 -17.5 4.5 -14.9C1.7 -11.5 0 -7.8 0 -3.5C0 3.5 4.8 10.1 14.6 10.1C15.5 10.1 16.5 10 17.3 9.8C17.8 9.8 17.8 9.7 17.9 10.2C18.4 12.9 19 16.4 19 18.2C19 24.2 15 24.9 12.6 24.9C10.5 24.9 9.4 24.2 9.4 23.7C9.4 23.4 9.8 23.3 10.7 23C12 22.7 13.4 21.6 13.4 19.3C13.4 17.1 12 15.2 9.6 15.2C6.9 15.2 5.3 17.3 5.3 19.8C5.3 22.4 6.8 26.3 12.9 26.3C15.6 26.3 20.8 25.1 20.8 18.3C20.8 16 20 12.2 19.6 9.8C19.5 9.3 19.6 9.3 20.1 9.1C24.2 7.5 26.8 4.1 26.8 -0.4C26.8 -5.6 23.1 -10.1 17.2 -10.1C16.2 -10.1 16.2 -10.1 16 -10.8ZM18.8 -37.7C20.1 -37.7 21.2 -36.6 21.2 -34.4C21.2 -31.7 19.9 -29.1 16.8 -26C16.1 -25.4 15.2 -24.4 14.2 -23.6C14 -23.4 13.8 -23.4 13.7 -24C13.6 -25 13.5 -26.4 13.5 -27.6C13.5 -33.9 16.4 -37.7 18.8 -37.7ZM14.4 -10.5C14.6 -9.7 14.6 -9.8 13.8 -9.5C10.3 -8.3 8 -5.2 8 -1.8C8 1.8 9.9 4.4 12.6 5.3C13 5.4 13.4 5.6 13.7 5.6C14 5.6 14.2 5.4 14.2 5.1C14.2 4.8 13.9 4.7 13.6 4.6C11.9 3.9 10.7 2.2 10.7 0.3C10.7 -2 12.3 -3.7 14.7 -4.4C15.4 -4.5 15.4 -4.5 15.5 -4L17.5 7.9C17.6 8.3 17.6 8.3 17 8.4C16.3 8.6 15.5 8.6 14.7 8.6C7.7 8.6 3.2 4.8 3.2 -0.8C3.2 -3.2 3.6 -6.3 6.9 -10.1C9.3 -12.8 11.2 -14.2 13 -15.8C13.4 -16.1 13.5 -16 13.6 -15.6ZM17.2 -4.1C17.1 -4.6 17.2 -4.7 17.6 -4.7C20.9 -4.4 23.6 -1.7 23.6 1.8C23.6 4.4 22 6.4 19.8 7.5C19.3 7.8 19.2 7.8 19.2 7.3Z',
  bass: 'M10.1 -10.5C3.1 -10.5 0 -5.4 0 -1.6C0 1.6 1.7 4.4 4.9 4.4C7.4 4.4 9.2 2.6 9.2 0.2C9.2 -2.4 7.3 -4 5.3 -4C4.2 -4 3.8 -3.7 3.3 -3.7C2.8 -3.7 2.7 -4 2.7 -4.4C2.7 -6 5.1 -9 9.2 -9C13.4 -9 15.2 -4.8 15.2 1.5C15.2 5.6 14.4 10.4 11.9 14.2C9.5 18 5.4 21.4 0.4 24.2C0 24.4 -0.2 24.6 -0.2 24.9C-0.2 25.2 -0 25.4 0.3 25.4C0.5 25.4 0.8 25.3 1 25.2C6.3 22.6 11.4 19.6 15.7 15C19.2 11.2 21.2 6.4 21.2 1.1C21.2 -5.8 17 -10.5 10.1 -10.5ZM25.2 -7.2C23.9 -7.2 23 -6.2 23 -5C23 -3.8 23.9 -2.8 25.2 -2.8C26.4 -2.8 27.4 -3.8 27.4 -5C27.4 -6.2 26.4 -7.2 25.2 -7.2ZM25.2 2.8C24 2.8 23 3.8 23 5C23 6.2 24 7.2 25.2 7.2C26.4 7.2 27.4 6.2 27.4 5C27.4 3.8 26.4 2.8 25.2 2.8Z',
  sharp: 'M9.5 -4.7C9.8 -4.8 10 -5.2 10 -5.4V-8.2C10 -8.4 9.8 -8.6 9.7 -8.6C9.6 -8.6 9.6 -8.6 9.5 -8.5C9.5 -8.5 8.7 -8.2 8.5 -8.2C8.2 -8.2 7.9 -8.4 7.9 -8.7V-13.6C7.9 -13.8 7.7 -14 7.4 -14C7 -14 6.7 -13.8 6.7 -13.6V-8.4C6.7 -8 6.6 -7.4 6.2 -7.2C5.7 -6.9 4.4 -6.4 3.7 -6.2C3.3 -6.2 3.2 -6.7 3.2 -7V-11.8C3.2 -12 2.9 -12.2 2.6 -12.2C2.2 -12.2 2 -12 2 -11.8V-6.4C2 -5.8 1.8 -5.4 1.5 -5.3C1.3 -5.2 0.5 -4.9 0.5 -4.9C0.2 -4.8 0 -4.5 0 -4.2V-1.4C0 -1.2 0.1 -1 0.3 -1C0.4 -1 0.4 -1.1 0.5 -1.1C0.5 -1.1 1.1 -1.3 1.4 -1.5C1.4 -1.5 1.4 -1.5 1.5 -1.5C1.8 -1.5 2 -1.1 2 -0.8V3.2C2 3.6 1.8 4 1.6 4.1C1.3 4.2 0.5 4.5 0.5 4.5C0.2 4.6 0 4.9 0 5.2V8C0 8.2 0.1 8.4 0.3 8.4C0.4 8.4 0.4 8.3 0.5 8.3C0.5 8.3 1 8.1 1.4 8C1.4 7.9 1.5 7.9 1.5 7.9C1.8 7.9 2 8.4 2 8.6V13.5C2 13.7 2.2 13.9 2.5 13.9C2.9 13.9 3.2 13.7 3.2 13.5V7.9C3.2 7.4 3.4 7.1 3.6 7L6 6C6.1 6 6.2 6 6.2 6C6.5 6 6.7 6.5 6.7 6.7V11.7C6.7 12 7 12.2 7.2 12.2C7.7 12.2 7.9 12 7.9 11.7V6C7.9 5.7 8.1 5.2 8.4 5.1C8.6 5 9.5 4.7 9.5 4.7C9.8 4.6 10 4.2 10 4V1.2C10 1 9.8 0.8 9.7 0.8C9.6 0.8 9.6 0.8 9.5 0.9L8.4 1.3C8.2 1.3 7.9 1 7.9 0.6V-3.2C7.9 -3.4 8.1 -4.2 8.4 -4.3ZM6.7 1.8C6.5 2.6 4.6 3.4 3.7 3.4C3.4 3.4 3.2 3.3 3.2 3.2C3.1 3 3.1 2.2 3.1 1.2C3.1 -0 3.1 -1.4 3.2 -1.8C3.3 -2.4 5.1 -3.3 6.1 -3.3C6.4 -3.3 6.6 -3.2 6.7 -3C6.8 -2.8 6.9 -1.8 6.9 -0.8C6.9 0.3 6.8 1.4 6.7 1.8Z',
  flat: 'M0.5 6.8C0.6 7 0.7 7 0.8 7C1 7 1.1 6.9 1.1 6.9C2.3 6.2 3.2 5.2 4.2 4.5C7.8 2 9 -0.4 9 -2.3C9 -4.6 7.3 -6 5.4 -6.1C5.2 -6.1 4.9 -6.1 4.6 -6C4.2 -5.9 3.7 -5.7 3.2 -5.4C3 -5.2 2.6 -4.9 2.4 -4.9C2.3 -4.9 2.2 -4.9 2.2 -4.9C1.9 -5 1.7 -5.3 1.7 -5.6C1.8 -6.5 2 -16.1 2 -16.9C2 -17.3 1.6 -17.6 1.2 -17.6C0.7 -17.6 0 -17.2 0 -16.4C0 -16.4 0.2 6.4 0.5 6.8ZM1.9 3.2C1.9 3.2 1.8 0.8 1.8 -0.8C1.8 -1.4 1.8 -1.9 1.8 -2C2 -2.5 3 -3.4 3.6 -3.7C4 -3.9 4.3 -4 4.6 -4C5 -4 5.4 -3.8 5.6 -3.6C6 -3.1 6.3 -2.4 6.3 -1.7C6.3 -1 6.1 -0.1 5.6 0.7C5.1 1.7 3.9 3 2.7 3.7C2.6 3.8 2.4 3.8 2.3 3.8C2 3.8 1.9 3.4 1.9 3.2Z',
  natural: 'M5.6 -7.2C5.6 -7.2 5.5 -7.2 5.5 -7.2C5.5 -7.2 2.9 -6.3 1.9 -6.3C1.6 -6.3 1.5 -6.3 1.5 -6.5V-13.2C1.5 -13.4 1.2 -13.6 1 -13.6H0.5C0.2 -13.6 0 -13.4 0 -13.2V7.4C0 7.7 0.1 7.8 0.3 7.8C0.4 7.8 0.4 7.8 0.5 7.8C0.5 7.8 0.6 7.8 0.6 7.7C1.2 7.5 3.4 6.5 4.6 6.5C5 6.5 5.2 6.6 5.2 7V12.9C5.2 13.2 5.4 13.4 5.7 13.4H6.2C6.5 13.4 6.7 13.2 6.7 12.9V-7.2C6.7 -7.4 6.6 -7.5 6.4 -7.5C6.4 -7.5 6.3 -7.5 6.2 -7.4ZM1.5 -1.6C1.5 -2.1 3.9 -3.2 4.9 -3.2C5.1 -3.2 5.2 -3.1 5.2 -3V1.2C5.2 1.9 3 2.8 2 2.8C1.7 2.8 1.5 2.7 1.5 2.6Z',
  whole: 'M8.6 -5C3.3 -5 0 -2.8 0 -0.1C0 2.6 2.3 5 8.2 5C14.8 5 16.9 2.7 16.9 -0.1C16.9 -2.9 12.4 -5 8.6 -5ZM4.4 -2.5C4.9 -3.9 6.4 -4.1 7.6 -4.1C10.4 -4.1 12.6 -1.2 12.6 1.2C12.6 1.5 12.5 1.8 12.5 2C12.3 3 11.7 3.7 10.7 3.9C10.3 4 9.9 4.1 9.5 4.1C9.1 4.1 8.8 4 8.4 3.9C7.8 3.7 7.1 3.4 6.6 2.9C6.2 2.6 6 2.3 5.7 2C4.9 1.1 4.3 -0.3 4.3 -1.6C4.3 -1.9 4.4 -2.2 4.4 -2.5Z',
  half: 'M3.9 5C10.5 5 11.8 -0.4 11.8 -1.7C11.8 -3.7 10.2 -5 7.8 -5C1.9 -5 0 -0.4 0 1.7C0 3.8 1.7 5 3.9 5ZM6.9 1.8C5.1 3 3.9 3.5 3 3.5C2.2 3.5 1.7 3 1.4 2.6C1.3 2.3 1.2 2 1.2 1.8C1.2 0.9 2 -0.2 4.8 -1.8C6.8 -3 8 -3.4 8.8 -3.4C9.6 -3.4 10 -3 10.3 -2.5C10.4 -2.3 10.6 -2 10.6 -1.8C10.6 -1 9.7 0 6.9 1.8Z',
  black: 'M3.9 5C7.4 5 11.8 1.7 11.8 -1.7C11.8 -3.7 10.2 -5 7.9 -5C3.5 -5 0 -1.8 0 1.7C0 3.8 1.7 5 3.9 5Z',
  tail: 'M9.5 31.6C9.5 31.6 10.6 27.8 10.6 24.7C10.6 19.7 8.5 15 6 11C3.9 7.8 2.2 4.4 1.6 0.5C1.5 -0.1 1.2 -0.4 0.8 -0.4C0.3 -0.4 0 -0.2 0 0.2V9.8C2.6 10.3 6.4 15.7 7.9 19.1C8.5 20.5 8.8 22.8 8.8 25.1C8.8 26.9 8.6 28.8 7.9 30.6C7.8 30.8 7.8 31 7.8 31.2C7.8 31.8 8.2 32.2 8.4 32.4C8.4 32.4 8.5 32.4 8.6 32.4C8.9 32.4 9.4 32.2 9.5 31.6Z',
  rest4: 'M11.3 4.4V0.7C11.3 0.1 10.8 -0.4 10.2 -0.4H1C0.4 -0.4 0 0.1 0 0.7V4.4C0 4.9 0.4 5.4 1 5.4H10.2C10.8 5.4 11.3 4.9 11.3 4.4Z',
  rest2: 'M11.3 -1V-4.6C11.3 -5.2 10.8 -5.7 10.2 -5.7H1C0.4 -5.7 0 -5.2 0 -4.6V-1C0 -0.4 0.4 0.1 1 0.1H10.2C10.8 0.1 11.3 -0.4 11.3 -1Z',
  rest1: 'M3.1 1.5C3.8 2.3 4.3 3.1 4.8 3.9C4.9 4.1 5.1 4.4 5.1 4.5C5.1 4.5 5.1 4.6 5 4.6C5 4.8 4.8 4.8 4.6 4.8C4.4 4.8 4.1 4.8 4 4.7C3.8 4.7 3.5 4.6 3.3 4.6C1.6 4.6 0 6.3 0 8.4C0 10.4 1.8 12.4 4.7 14.6C5 14.9 5.4 15 5.7 15C6 15 6.3 14.9 6.3 14.8C6.4 14.6 6.4 14.6 6.4 14.5C6.4 14.1 6.1 13.8 5.8 13.5C5.2 13.5 4.8 12.4 4.7 12.1C4.6 11.8 4.6 11.4 4.6 11C4.6 9.8 5.2 8.4 6.4 8.2C6.6 8.1 6.8 8.1 7.1 8.1C8.2 8.1 9.6 8.6 10.2 8.8C10.2 8.8 10.3 8.8 10.3 8.8C10.4 8.9 10.5 8.9 10.6 8.9C10.7 8.9 10.8 8.8 10.8 8.7C10.8 8.2 9.8 6.9 9.3 6.4C7.8 4.6 6.6 3.1 6.6 0.9C6.6 0.7 6.6 0.5 6.6 0.4C6.8 -2 8.2 -3.9 9.2 -5.5C9.4 -5.7 9.4 -5.9 9.4 -6.1C9.4 -6.5 9.2 -6.9 9.2 -6.9C9.2 -6.9 3.3 -13.9 2.6 -14.6C2.4 -14.8 2.2 -14.9 1.9 -14.9C1.5 -14.9 1.1 -14.6 1.1 -14.1C1.1 -13.9 1.2 -13.7 1.3 -13.4C1.4 -13 3.7 -11 3.7 -8.1C3.7 -6.6 3.1 -4.9 1.3 -3C0.9 -2.6 0.8 -2.2 0.8 -1.8C0.8 -1.3 1.2 -0.9 1.2 -0.9Z',
  t2: 'M16.8 3.6C16.8 3.2 16.6 3.1 16.4 3.1C16 3.1 15.9 3.2 15.8 3.5C15.8 3.5 15.8 3.6 15.8 3.6C15.4 4.6 15.1 5.3 14.2 5.3C14 5.3 13.8 5.3 13.6 5.2C13 5 12.8 5 12.4 4.8C11.6 4.4 9.7 3.8 8 3.8C7.5 3.8 7 3.9 6.6 4C7.4 2.6 10.8 1.4 11.7 1.2C12.3 1 14 0.7 15.3 -0.4C16.3 -1.2 17 -2.3 17 -4.1C17 -6 16.2 -7.3 15.2 -8.2C13.2 -9.9 10 -10.2 9.2 -10.2C8.1 -10.2 6.7 -10.1 5.7 -9.9C4.3 -9.6 2.9 -8.8 1.9 -7.6C1.2 -6.8 0.8 -5.8 0.8 -4.7C0.8 -4.2 0.9 -3.6 1.2 -3C1.8 -1.8 3 -0.8 4.4 -0.8C6.9 -0.8 7.2 -3.3 7.2 -4.3C7.2 -6.7 4.5 -6.8 4.5 -7.6C4.6 -8.2 5.3 -9.2 7.6 -9.2C11.2 -9.2 11.2 -6.5 11.2 -5.3C11.2 -3.8 10.8 -2.4 9.9 -1.2C8.4 0.7 7.3 1.6 5.4 2.8C3.2 4.2 1.6 6.2 0.9 8.7C0.9 8.8 0.9 8.9 0.9 9C0.9 9.4 1.2 9.9 1.6 10.2C1.7 10.3 1.8 10.3 1.9 10.3C2.8 10.3 3.3 7.8 5.6 7.8C7.2 7.8 7.8 10 11.4 10C13.1 10 16.2 9.8 16.8 3.6Z',
  t3: 'M8.5 -9.9C8.3 -9.9 8.1 -10 7.9 -10C4.5 -10 1 -7.7 1 -5.6C1 -4.2 1.8 -2.5 4.3 -2.3H4.5C6.2 -2.3 7.1 -3.6 7.1 -4.9V-5.2C7 -6.7 6 -6.8 5.8 -6.9C5.6 -7 5 -6.9 5 -7.4V-7.6C5.1 -8.3 6.3 -8.6 6.7 -8.6C10.1 -8.6 10.4 -6.5 10.4 -5.5V-5.2C10.4 -2.3 8 -1.1 5.5 -1C5.1 -1 4.6 -0.8 4.6 -0.3C4.6 0.2 5.2 0.2 5.6 0.2C10.2 0.2 10.5 3.3 10.5 3.8C10.5 8 8.4 8.5 7.5 8.5C7.3 8.5 7.2 8.5 7.1 8.5C6.8 8.4 6 8.4 6 7.8V7.6C6 6.8 6.9 6.2 6.9 5C6.9 4.6 6.9 4.2 6.7 3.8C6.3 2.8 5.1 2.1 4 2.1C3.9 2.1 3.8 2.1 3.6 2.2C2.9 2.3 2.2 2.7 1.7 3.2C1 3.8 0.8 4.8 0.8 5.6C0.9 8.8 3.7 10 7.6 10H8C12 10 16 8 16 4.5V4.2C16 3.6 15.9 3.1 15.7 2.6C15.5 2.2 15.2 1.8 14.9 1.4C14.7 1.1 14.4 0.8 14 0.6L13.1 0.1L11.8 -0.3C11.6 -0.3 11.5 -0.3 11.4 -0.5C11.4 -0.6 11.4 -0.6 11.4 -0.7C11.4 -0.8 11.4 -1 11.5 -1C12 -1.2 12.4 -1.2 12.8 -1.4C13.4 -1.7 13.9 -2 14.3 -2.5C15 -3.2 15.2 -4.1 15.2 -5C15.2 -8.7 10.2 -9.8 8.5 -9.9Z',
  t4: 'M14.5 3V-5.6C14.5 -5.9 14.4 -6.3 14 -6.3C13.6 -6.3 13.4 -6.2 13.2 -5.9L9.4 -1.3C9.2 -1.1 9 -0.9 9 -0.4V3H3.6C6.8 0.2 13.2 -8.8 13.4 -9.3C13.4 -9.4 13.4 -9.4 13.4 -9.5C13.4 -9.8 13.1 -10 12.8 -10C12.4 -10 10.8 -10 10.1 -10C9.4 -10 7.6 -10 7.2 -10C6.9 -10 6.3 -9.9 6.3 -9.3C6.3 -4.3 2.4 1.2 1.2 2.9L1 3.2C1 3.3 0.9 3.3 0.9 3.4C0.8 3.5 0.8 3.7 0.8 3.8C0.8 4.2 1.1 4.5 1.6 4.5H9V7C9 8.1 8.2 8.4 7.4 8.4C6.8 8.4 6.5 8.8 6.5 9.2C6.5 9.6 6.7 10 7.3 10H15.8C16.2 10 16.6 9.7 16.6 9.2C16.6 8.6 16.1 8.4 15.7 8.4C15.3 8.4 14.5 8.1 14.5 6.8V4.5H17.4C17.8 4.5 18 4.2 18 3.7C18 3.2 17.8 3 17.4 3Z',
};
const GAP = 80, TOP = -24, LETTERS = 'CDEFGAB', COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const step = p => { const m = /^([A-G])(#|b|n)?(\d)$/.exec(p); if (!m) throw new Error(`Unknown note "${p}"`); return 7 * m[3] + LETTERS.indexOf(m[1]); };
const BOTTOM = { treble: step('E4'), bass: step('G2') }, C4 = step('C4');
// The top line of a staff is 0, the bottom line 40, and each letter is 5 apart.
const yOf = (p, clef) => 40 - (step(p) - BOTTOM[clef]) * 5;
// Where a note sits, in words. It never says the letter, so it is also what a screen reader hears in the quiz.
function where(p, clef) {
  const n = step(p) - BOTTOM[clef];
  if (n < -2 || n > 10) return `${n < 0 ? 'below' : 'above'} the staff, past the first short line`;
  if (n === -2 || n === 10) return `on its own short line ${n < 0 ? 'below' : 'above'} the staff`;
  if (n === -1 || n === 9) return n < 0 ? 'just below the bottom line' : 'just above the top line';
  return n % 2 ? `in space ${(n + 1) / 2}, counting from the bottom` : n === 0 ? 'on the bottom line' : n === 8 ? 'on the top line' : `on line ${n / 2 + 1}, counting from the bottom`;
}
const LONG = { 0.5: 'half a beat', 1: '1 beat', 2: '2 beats', 3: '3 beats', 4: '4 beats' }, SIGN = { '#': 'sharp', b: 'flat', n: 'natural' };
function read(text, clef) {
  return text.trim().split(/\s+/).map(tok => {
    if (tok === '|') return { bar: true };
    const [note, says = ''] = tok.split('='), [name, long = '1'] = note.split(':'), tie = long.endsWith('~'), d = long.replace('~', ''), low = name[0] === '_', p = low ? name.slice(1) : name;
    return { p, rest: p === 'r', d: +d, tie, says, clef: clef === 'both' ? (low ? 'bass' : 'treble') : clef };
  });
}
// { clef: 'treble', 'bass' or 'both', notes, time: beats in a bar, sig: a sign at the start as in 'F#5', names: false to keep the letters out of the description }
function staff({ clef, notes, time, sig, names = true }) {
  const list = notes ? read(notes, clef) : [], clefs = clef === 'both' ? ['treble', 'bass'] : [clef], off = c => clef === 'both' && c === 'bass' ? GAP : 0, foot = clef === 'both' ? 120 : 40;
  let x = (time ? 64 : 40) + (sig ? 14 : 0), i = 0, tie = null, edgeOf = 0, out = '', prev = null; const g = (name, x, y, cls, n) => `<path class="${cls}"${n === undefined ? '' : ` data-n="${n}"`} d="${INK[name]}" transform="translate(${x} ${y})"/>`, line = (cls, x1, y1, x2, y2, w) => `<path class="${cls}" d="M${x1} ${y1}L${x2} ${y2}" stroke="#17151c" stroke-width="${w}"/>`;
  for (const n of list) {
    if (n.bar) { out += line('bar', x - 3, 0, x - 3, foot, 1.3); x += 10; prev = null; continue; }
    const o = off(n.clef), wide = n.says.length * 2.7; if (n.says) { x = Math.max(x, edgeOf + wide); edgeOf = x + 6 + wide; } // words never overlap
    if (n.rest) { out += n.d >= 4 ? g('rest4', x, 10 + o, 'rest', i++) : n.d >= 2 ? g('rest2', x, 20 + o, 'rest', i++) : g('rest1', x, 20 + o, 'rest', i++); prev = null; }
    else {
      const y = yOf(n.p, n.clef), sign = SIGN[n.p[1]]; if (sign) { x += 6; out += g(sign, x - 13, y + o, 'sign'); }
      for (let k = 50; k <= y; k += 10) out += line('short', x - 5, k + o, x + 17, k + o, 1.3); for (let k = -10; k >= y; k -= 10) out += line('short', x - 5, k + o, x + 17, k + o, 1.3);
      out += g(n.d >= 4 ? 'whole' : n.d >= 2 ? 'half' : 'black', x, y + o, 'note', i++); if (tie) { const low = y <= 20 ? -1 : 1, a = y + o + low * 8; out += `<path class="tie" d="M${tie + 7} ${a}Q${(tie + x) / 2 + 6} ${a + low * 11} ${x + 5} ${a}Q${(tie + x) / 2 + 6} ${a + low * 7.500} ${tie + 7} ${a}Z"/>`; } tie = n.tie ? x : null; if (n.d === 3) out += `<circle class="dot" cx="${x + 18}" cy="${y + o - (y % 10 ? 0 : 5)}" r="2"/>`;
      if (n.d < 4) {
        const joins = prev && prev.d === 0.5 && n.d === 0.5 && prev.clef === n.clef, up = joins ? prev.up : y > 20, sx = up ? x + 11.2 : x + 0.6, tip = y + (up ? -35 : 35);
        out += line('stem', sx, y + o + (up ? -1.500 : 1.500), sx, tip + o, 1.2);
        if (joins) { out += line('join', prev.sx - 0.6, prev.tip + o, sx + 0.6, tip + o, 5); prev = null; } else { if (n.d === 0.5) prev = { d: n.d, clef: n.clef, up, sx, tip, x }; else prev = null; if (n.d === 0.5) { const next = list[list.indexOf(n) + 1]; if (!(next && next.d === 0.5 && next.clef === n.clef && !next.rest)) { out += up ? g('tail', sx - 0.6, tip + o, 'tail') : `<path class="tail" d="${INK.tail}" transform="translate(${sx - 0.6} ${tip + o}) scale(1 -1)"/>`; prev = null; } } }
      } else prev = null;
    }
    if (n.says) out += `<text class="says" x="${x + 6}" y="${foot + 30}" text-anchor="middle">${n.says.replace(/_/g, ' ')}</text>`;
    x += n.d >= 4 ? 40 : n.d === 0.5 ? 25 : n.d >= 2 ? 36 : 32;
  }
  const w = Math.max(x + 4, edgeOf + 4, 120), lines = clefs.map(c => [0, 10, 20, 30, 40].map(k => line('line', 2, k + off(c), w - 2, k + off(c), 1.1)).join('') + g(c, 6, (c === 'treble' ? 30 : 10) + off(c), 'clef') + (time ? g(`t${time}`, 38 + (sig ? 14 : 0), 10 + off(c), 'time') + g('t4', 38 + (sig ? 14 : 0), 30 + off(c), 'time') : '') + (sig ? g(SIGN[sig[1]], 36, yOf(clef === 'both' && c === 'bass' ? sig.replace(/\d$/, d => d - 2) : sig, c) + off(c), 'sign') : '')).join('');
  const edge = clef === 'both' ? line('edge', 2, 0, 2, foot, 2) : '', h = foot + (list.some(n => n.says) ? 36 : 16) - TOP;
  const says = `${clef === 'both' ? 'Two staves, treble above and bass below' : clef === 'treble' ? 'Treble staff' : 'Bass staff'}${sig ? `, with a ${SIGN[sig[1]]} on the ${sig[0]} line at the start` : ''}${time ? `, ${time} beats in a bar` : ''}${list.length ? ': ' : ''}` + list.map(n => n.bar ? 'bar line' : n.rest ? `rest for ${LONG[n.d]}` : `${names ? `${n.p[0]}${sign2(n.p)} ` : `a ${n.d >= 2 ? 'hollow' : 'black'} note ${n.d >= 4 ? 'with no stem' : n.d < 1 ? 'with a stem and a tail' : 'with a stem'}, `}${clef === 'both' ? `(${n.clef}) ` : ''}${where(n.p, n.clef)}${names ? `, ${LONG[n.d]}${n.tie ? ', tied to the next one' : ''}` : ''}`).join('; ') + '.';
  return `<svg class="staffpic" viewBox="0 ${TOP} ${Math.round(w)} ${h}" style="--w:${Math.round(w)}" role="img" aria-label="${says}">${lines}${edge}${out}</svg>`;
}
const sign2 = p => SIGN[p[1]] ? ' ' + SIGN[p[1]] : '';

/* ---------- the quiz ---------- */
// Every note once in a mixed order, then again, never the same note twice running.
function order(notes, n) {
  const out = []; while (out.length < n) { const bag = [...notes]; for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; } if (bag.length > 1 && bag[0] === out.at(-1)) bag.push(bag.shift()); out.push(...bag); }
  return out.slice(0, n);
}
// on: 'the top staff' when there are two. from: the line a lesson counts from; otherwise middle C.
const seat = (p, clef, on) => `${on ? `on ${on}, ` : ''}${where(p, clef)}`;
function hintFor(p, clef, on = '', from = 'C4') { const n = step(p) - step(from), base = from === 'C4' ? 'middle C' : `the ${from[0]} line`, k = Math.abs(n); return `It is ${seat(p, clef, on)}. ${n ? `Count ${COUNT[k] || k} ${k === 1 ? 'letter' : 'letters'} ${n > 0 ? 'up' : 'down'} from ${base}.` : `That is ${from === 'C4' ? 'the line for middle C' : base}.`}`; }
// pic and body: two empty boxes for the staff and for the buttons. q: { clef, notes, rounds, from: the line to count from }. on: { play(pitch), done() }. A wrong answer only brings a hint.
function quiz(pic, body, q, on = {}) {
  const strip = p => p.replace('_', ''), list = order(q.notes, q.rounds || Math.max(6, q.notes.length)), letters = [...new Set(q.notes.map(p => strip(p)[0]))].sort(); let i = 0;
  const say = el('p', { className: 'answer', role: 'status' }), ask = el('p', { className: 'ask' }), clefOf = p => q.clef === 'both' ? (p[0] === '_' ? 'bass' : 'treble') : q.clef, on2 = p => q.clef === 'both' ? `the ${clefOf(p) === 'treble' ? 'top' : 'bottom'} staff` : '';
  const keys = letters.map(l => el('button', { className: 'letter', textContent: l, ariaLabel: `The note is ${l}`, onclick: () => press(l) })), box = el('div', { className: 'choices', role: 'group', ariaLabel: 'Which note is it?' }, ...keys);
  function show() { pic.innerHTML = staff({ clef: q.clef, notes: list[i], names: false }); ask.textContent = `Note ${i + 1} of ${list.length}. What is its letter?`; }
  function press(l) {
    if (i >= list.length) return; const p = strip(list[i]); if (l !== p[0]) { say.className = 'answer no'; say.textContent = `Not ${l}. ${hintFor(p, clefOf(list[i]), on2(list[i]), q.from)}`; return; }
    on.play?.(p); i++; say.className = 'answer yes';
    if (i === list.length) { say.textContent = `Yes, ${l}. You read all ${list.length} notes.`; ask.textContent = 'All done.'; on.done?.(); } else { show(); say.textContent = `Yes, that was ${l}. Next note: ${seat(strip(list[i]), clefOf(list[i]), on2(list[i]))}.`; }
  }
  show(); body.append(ask, box, say);
}
globalThis.Reading = { INK, staff, where, yOf, order, quiz, hintFor };
}
