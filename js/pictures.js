// The small flat pictures on the welcome's answers, drawn as SVG in the app's colours. Pictures.of(question, answer).
{
// r rectangle, c circle, p filled shape, s line
const K='#17151c',Y='#ffc92e',B='#2f62f0',R='#ff5a45',W='#fff',V='#8b6bff',G='#23a565',D='#c9921a';
const r=(x,y,w,h,f,q=3)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${q}" fill="${f}"/>`,c=(x,y,q,f)=>`<circle cx="${x}" cy="${y}" r="${q}" fill="${f}"/>`,p=(d,f)=>`<path d="${d}" fill="${f}"/>`,s=(d,f,w=5)=>`<path d="${d}" fill="none" stroke="${f}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const note=(x,y,k,f)=>`<g transform="translate(${x} ${y}) scale(${k})"><ellipse rx="10" ry="7.500" transform="rotate(-20)" fill="${f}"/>${s('M8.500-3V-36',f,4)}</g>`;
const pair=(x,y,k,f)=>`<g transform="translate(${x} ${y}) scale(${k})"><ellipse cx="-17" cy="4" rx="10" ry="7.500" transform="rotate(-20 -17 4)" fill="${f}"/><ellipse cx="16" cy="-2" rx="10" ry="7.500" transform="rotate(-20 16 -2)" fill="${f}"/>${s('M-8.500 1V-32L24.500-38V-5',f,4)}${p('M-10.500-33L26.500-40V-29L-10.500-22Z',f)}</g>`;
const heart=(x,y,k,f)=>`<path transform="translate(${x} ${y}) scale(${k})" d="M0 26C-34 4-32-24-14-24-6-24-1-19 0-13 1-19 6-24 14-24 32-24 34 4 0 26Z" fill="${f}"/>`;
const board=(on,top='')=>{const n=5,w=16;let o=r(8,30,84,52,K,7);for(let i=0;i<n;i++)o+=r(10+i*w+.7,33,w-1.400,45,on[i]||W,3);for(const i of[1,2,4])o+=r(10+i*w-4.500,32,9,26,K,2);return o+top;};
const dots=(list)=>list.map(([i,f])=>c(18+i*16,68,4.500,f)).join('');
const cake=n=>{let o=r(16,56,68,28,R,7)+p('M16 63C16 54 20 50 27 50H73C80 50 84 54 84 63 78 70 73 62 67 66S56 70 50 66 39 62 33 66 22 70 16 63Z',W)+r(10,84,80,5,K,2.500);const g=n>1?Math.min(17,48/(n-1)):0;for(let i=0;i<n;i++){const x=50+(i-(n-1)/2)*g;o+=r(x-2.500,30,5,21,B,2)+p(`M${x} 15C${x+6} 22 ${x+5} 28 ${x} 28S${x-6} 22 ${x} 15Z`,Y);}return o;};
const staff=(letters)=>{let o='';for(let i=0;i<5;i++)o+=s(`M8 ${30+i*11}H92`,'#17151c66',2);[[27,63],[52,52],[77,41]].forEach(([x,y],i)=>{o+=s(`M${x+10} ${y-2}V${y-32}`,K,3.500)+`<ellipse cx="${x}" cy="${y}" rx="12.500" ry="10" transform="rotate(-15 ${x} ${y})" fill="${K}"/>`+(letters>i?`<text x="${x}" y="${y+5}" text-anchor="middle" font-weight="800" font-size="14" fill="${W}">${'GBD'[i]}</text>`:'');});return o;};
const PICS={
 age:{7:['#fff0bf',cake(1)],12:['#dfe8ff',cake(2)],17:['#ffe0da',cake(3)],59:['#ddf3e5',cake(4)]},
 level:{none:['#e6e6ec',board([])],little:['#dfe8ff',board([,,'#8fb0ff'],dots([[2,B]]))],some:['#fff0bf',board(['#8fb0ff',,'#8fb0ff',,'#8fb0ff'],dots([[0,B],[2,B],[4,B]])+note(72,20,.45,K))],sure:['#ffe0da',board(['#ff9d90','#ff9d90',,'#8fb0ff','#8fb0ff'],dots([[0,'#d02f1c'],[1,'#d02f1c'],[3,B],[4,B]])+pair(30,20,.42,K)+note(70,21,.42,K))]},
 reads:{no:['#fff0bf',staff(3)],little:['#dfe8ff',staff(1)],yes:['#ddf3e5',staff(0)]},
 why:{songs:['#ffe0da',heart(50,52,1.25,R)+pair(48,60,.62,W)],zero:['#ddf3e5',s('M50 62V38',G,5)+p('M50 46C30 48 22 36 22 24 40 22 50 32 50 46Z',G)+p('M50 38C50 24 60 14 78 15 79 32 68 40 50 38Z','#5fcf92')+p('M28 60H72L67 86H33Z',R)+r(25,56,50,10,'#d02f1c',3)],back:['#dfe8ff',s('M26 34A31 31 0 1 1 20 56',B,7)+p('M14 20L32 22 28 42Z'.replace('M14 20','M12 32'),B)+pair(50,60,.6,K)],lessons:['#e8e2ff',p('M50 32C40 24 26 23 12 26V76C26 73 40 74 50 82Z',W)+p('M50 32C60 24 74 23 88 26V76C74 73 60 74 50 82Z',W)+s('M50 32C40 24 26 23 12 26V76C26 73 40 74 50 82 60 74 74 73 88 76V26C74 23 60 24 50 32V82',K,4)+note(28,60,.62,V)+note(66,60,.62,V)]},
 music:{Classical:['#e8e2ff',p('M14 50C14 30 34 24 48 30 60 35 64 44 84 44 90 44 92 48 92 54V60H14Z',K)+r(12,56,80,9,K,3)+r(16,58,36,5,W,1)+s('M22 65V84M84 65V84M56 65V84',K,5)+s('M44 30L82 14',K,4)+p('M30 28C44 8 66 10 84 14L62 42Z',V)],'Folk and hymns':['#fff0bf',`<g transform="rotate(38 50 50)">${r(46,2,8,44,'#7a3b12',2)}${r(43,0,14,12,K,3)}${p('M50 38C62 38 68 46 64 56 76 62 76 92 50 92S24 62 36 56C32 46 38 38 50 38Z','#e58a2b')}${c(50,60,7.500,K)}${r(40,76,20,4.500,K,2)}${s('M50 12V76','#fff9',1.500)}</g>`],'Nursery rhyme':['#dfe8ff',p('M50 12L61 37 88 40 68 58 74 85 50 71 26 85 32 58 12 40 39 37Z',Y)+c(42,50,3.500,K)+c(58,50,3.500,K)+s('M42 59C46 64 54 64 58 59',K,3.500)],Carol:['#ddf3e5',r(45,76,10,13,'#7a3b12',2)+p('M50 14L68 38H60L74 58H65L82 79H18L35 58H26L40 38H32Z',G)+c(46,44,4,R)+c(58,56,4,Y)+c(40,66,4,Y)+c(62,71,4,R)+p('M50 5L53 12 60 13 55 18 56 25 50 21 44 25 45 18 40 13 47 12Z',Y)],pop:['#ffe0da',`<g transform="rotate(35 50 50)">${p('M42 42H58L55 92H45Z',K)}${r(37,36,26,9,R,3)}${c(50,24,17,'#8a8794')}${s('M36 17H64M33.500 25H66.500M37 33H63M43 9V38M50 7V38M57 9V38','#fff6',2)}</g>`+note(80,78,.5,B)],all:['#e6e6ec',s('M20 60V50A30 30 0 0 1 80 50V60',K,7)+r(12,54,17,28,R,8)+r(71,54,17,28,B,8)+pair(48,64,.62,V)]},
};
// A hand seen from above, drawn from the measured bones of each hand type, so the sizes compare truly. It is drawn twice: a wider dark copy behind makes the outline.
const CM = 5.7, SKIN = '#ffd9b8', HAND_TINT = { large: '#dfe8ff', small: '#fff0bf', older: '#ffe0da', young: '#ddf3e5' };
function hand(id) {
  const t = HandTypes.typeOf(id), joints = HandTypes.joints(HandTypes.shape(id)).map(j => j.map(p => [p[0] * CM, p[2] * CM])), at = v => v.map(n => n.toFixed(1)).join(' ');
  const [thumb, first, middle, ring, little] = joints.map(j => j[0]), top = joints[2][3][1], wrist = top + (t.length + 1.2) * CM, x = middle[0] + 0.1 * CM, half = t.breadth * 0.33 * CM, m = t.breadth * 0.09 * CM;
  const palm = `M${at([first[0] - m, first[1]])}L${at(middle)}L${at(ring)}L${at([little[0] + m * 0.7, little[1]])}C${at([little[0] + m * 1.6, little[1] + 4 * CM])} ${at([x + half * 1.15, wrist - 3 * CM])} ${at([x + half, wrist])}L${at([x - half, wrist])}C${at([x - half * 1.1, wrist - 2 * CM])} ${at([thumb[0] - m * 2, thumb[1] + 0.6 * CM])} ${at([thumb[0] - m, thumb[1] - CM])}Z`;
  // Each finger is a row of short round strokes that gets thinner towards the tip.
  const fingers = joints.flatMap((j, f) => {
    const a = t.mid[f][0] * CM, wide = [a * (f ? 1.08 : 1.3), a * 1.02, a * 0.97, t.end[f][0] * CM], N = 15, spot = n => { const k = Math.min(2, Math.floor(n * 3 / N)), u = n * 3 / N - k; return [0, 1].map(c => j[k][c] + (j[k + 1][c] - j[k][c]) * u).concat(wide[k] + (wide[k + 1] - wide[k]) * u); };
    return Array.from({ length: N }, (_, n) => { const p = spot(n), q = spot(n + 1); return [`M${at(p.slice(0, 2))}L${at(q.slice(0, 2))}`, (p[2] + q[2]) / 2]; });
  });
  const layer = (colour, more) => `<path d="${palm}" fill="${colour}" stroke="${colour}" stroke-width="${0.9 * CM + more}" stroke-linejoin="round"/>` + fingers.map(([d, w]) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${(w + more).toFixed(1)}" stroke-linecap="round"/>`).join('');
  return `<g transform="translate(0 ${(120 - top - t.length * CM).toFixed(1)})">${layer(K, 4)}${layer(SKIN, 0)}</g>`;
}
// The picture for one answer: { tint, svg }.
function of(k, v) { const p = PICS[k]?.[v]; return k === 'hand' ? { tint: HAND_TINT[v], svg: `<svg viewBox="-72 0 144 124" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${hand(v)}</svg>` } : p && { tint: p[0], svg: `<svg viewBox="0 0 100 100" aria-hidden="true">${p[1]}</svg>` }; }
globalThis.Pictures = { of };
}
