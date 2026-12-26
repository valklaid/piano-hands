// The two drawings on the help page.
{
const rect = (x, y, w, h, r, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" ${more}/>`;
const text = (x, y, s, size, more = '') => `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" ${more}>${s}</text>`;
const whites = 'FGABCDEFGA', w = 28; let keys = '';
for (let i = 0; i < 10; i++) keys += rect(i * w + 0.75, 0.75, w - 1.5, 90, 4, 'class="white"') + (i === 4 ? `<circle cx="${i * w + 14}" cy="70" r="10" class="dot"/>` : '') + text(i * w + 14, 75, whites[i], 13, i === 4 ? 'class="ondot"' : '');
for (const i of [1, 2, 3, 5, 6, 8, 9]) keys += rect(i * w - 8, 0, 16, 52, 3, `class="black${i === 5 || i === 6 ? ' pair' : ''}"`);
document.querySelector('.keys').innerHTML = keys;
const tips = [[14, 74], [40, 26], [63, 14], [86, 24], [108, 46]]; // thumb to little finger, right hand
const hand = (kind, at) => `<g class="${kind}">` + rect(at(63) - 37, 72, 74, 44, 16) + tips.map(([x, y], k) => `<path d="M${at(x)} ${y}L${at(k ? 34 + (k - 1) * 19 : 34)} ${k ? 86 : 102}" stroke-width="19"/>`).join('') + '</g>' + tips.map(([x, y], k) => `<circle cx="${at(x)}" cy="${y}" r="9" class="num"/>` + text(at(x), y + 4.5, k + 1, 13)).join('');
document.querySelector('.fingers').innerHTML = hand('lefty', x => 126 - x) + hand('righty', x => 154 + x);
}
