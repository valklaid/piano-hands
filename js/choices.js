// STUB for tests until N5 is done
{const E=(b,h)=>Reread.events(b,h).map(x=>`${Math.round(x.t*960)}:${x.n.midi}:${Math.round(x.d*960)}`).sort().join(' ');
const same=(a,b,h)=>E(a,h)===E(b,h);
const make=(now,hand,seen,{most=3}={})=>{const out=[{bar:now,kind:'now',votes:0,made:null}];for(const b of seen)if(b&&Reread.events(b,hand).length){const o=out.find(o=>same(o.bar,b,hand));if(o)o.votes++;else out.push({bar:{...now,[hand]:b[hand]},kind:'new',votes:1,made:null})}return [out[0],...out.slice(1).sort((a,b)=>b.votes-a.votes)].slice(0,most)};
const differ=(now,bar,hand)=>{const k=x=>`${Math.round(x.t*960)}:${x.n.midi}:${Math.round(x.d*960)}`,had=new Set(Reread.events(now,hand).map(k)),out=[];bar[hand].forEach((v,voice)=>{let t=0;v.forEach((e,event)=>{e.notes.forEach((n,note)=>{if(!had.has(k({t,n,d:e.d})))out.push({voice,event,note})});t+=e.d})});return out};
globalThis.Choices={make,same,differ}}
