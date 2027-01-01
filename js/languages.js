// Which language the app speaks. The words are in lang/<code>.json; js/tongue.js puts them on the page. To add one: a line here, a table made from lang/en.json, and node --test test/lang.test.js.
{
// Each language by its own name, so everyone finds theirs whatever the app speaks now.
const LIST = [['en', 'English'], ['ar', 'العربية'], ['de', 'Deutsch'], ['es', 'Español'], ['tl', 'Filipino'], ['fr', 'Français'], ['id', 'Bahasa Indonesia'], ['it', 'Italiano'], ['ja', '日本語'], ['ko', '한국어'], ['pt', 'Português'], ['ru', 'Русский'], ['th', 'ไทย'], ['tr', 'Türkçe'], ['vi', 'Tiếng Việt'], ['zh', '中文']];
const known = code => LIST.some(([c]) => c === code);
// The first language of the device that the app speaks.
const device = () => { for (const l of navigator.languages || [navigator.language || 'en']) { const c = String(l).toLowerCase().split('-')[0].replace(/^in$/, 'id').replace(/^fil$/, 'tl'); if (known(c)) return c; } return 'en'; };
let wish = 0;
// Fetches the words and shows them. Gives the language now shown: the old one when the words can't be fetched.
async function use(code) {
  const mine = ++wish; code = known(code) ? code : 'en';
  if (!Tongue.has(code)) try { const r = await fetch(`lang/${code}.json`); if (!r.ok) throw new Error(r.status); Tongue.load(code, await r.json()); } catch (e) { console.warn('language', code, e); }
  if (mine !== wish) return Tongue.now; if (code !== 'en' && !Tongue.has(code)) code = Tongue.now; const now = Tongue.set(code), html = document.documentElement; html.lang = now; html.dir = Tongue.rtl ? 'rtl' : 'ltr'; for (const [k, w] of [['--on', 'On'], ['--off', 'Off']]) html.style.setProperty(k, JSON.stringify(Tongue.say(w))); return now; // the words on the switches are drawn by app.css
}
// A menu of all languages. put(code) is called with the new choice, and gives false when its words couldn't be fetched.
function menu(now, put) {
  const s = document.createElement('select'); s.className = 'langs'; s.id = 'language'; s.setAttribute('aria-label', 'Language'); s.setAttribute('translate', 'no');
  for (const [c, name] of LIST) { const o = new Option(name, c, false, c === now); o.lang = c; s.add(o); } const was = s.value;
  s.onchange = async () => { if (await put(s.value) !== false) return; s.value = was; const p = s.parentElement; p.querySelector('[role=status]')?.remove(); const say = document.createElement('small'); say.setAttribute('role', 'status'); say.textContent = 'That language could not be loaded. Check your connection and try again.'; p.append(say); }; return s;
}
globalThis.Languages = { LIST, known, device, use, menu };
}
