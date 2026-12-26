'use strict';
const app = document.getElementById('app');
let data;          // inhoud van toetsen/index.json, met de toetsen erin geladen
let herkansing;    // vragen die na een toets opnieuw geoefend worden

/* ---------- hulpjes ---------- */
function el(tag, attrs = {}, ...kinderen) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kinderen.flat().filter(k => k != null && k !== false));
  return e;
}
const toon = (...k) => app.replaceChildren(...k.flat().filter(Boolean));
function schud(lijst) {
  const a = [...lijst];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function lees(sleutel) { try { return JSON.parse(localStorage.getItem(sleutel)); } catch { return null; } }
function bewaar(sleutel, w) { try { localStorage.setItem(sleutel, JSON.stringify(w)); } catch { /* privémodus */ } }

const kanSpreken = 'speechSynthesis' in window;
function spreek(tekst) {
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(tekst);
  u.lang = 'en-GB'; u.rate = 0.85;
  const stem = speechSynthesis.getVoices().find(v => v.lang.replace('_', '-') === 'en-GB');
  if (stem) u.voice = stem;
  speechSynthesis.speak(u);
}
const luister = tekst => kanSpreken &&
  el('button', { class: 'knop', type: 'button', onclick: () => spreek(tekst) }, 'Luister');

/* ---------- nakijken ---------- */
function kaal(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[’‘`´]/g, "'").replace(/[.!?,;:()]/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(the|a|an|to|de|het|een) (?=.)/, '');
}
function afstand(a, b) {
  let rij = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const nieuw = [i];
    for (let j = 1; j <= b.length; j++)
      nieuw[j] = Math.min(rij[j] + 1, nieuw[j - 1] + 1, rij[j - 1] + (a[i - 1] !== b[j - 1]));
    rij = nieuw;
  }
  return rij[b.length];
}
// Engels op z'n Nederlands geschreven: "sjiep" klinkt als "sheep", "dok" als "duck"
const klank = s => s.replace(/sch|sh|sj/g, 'S').replace(/ck|c|q/g, 'k').replace(/ph|v/g, 'f').replace(/ee|ea|ie/g, 'i')
  .replace(/oo|oe/g, 'u').replace(/ow|ou|au/g, 'W').replace(/(.)\1/g, '$1');
const verschil = (a, b) => Math.min(afstand(a, b), afstand(klank(a), klank(b)));
const hoofdletters = s => String(s).trim().replace(/^(the|a|an|to|de|het|een) (?=.)/i, '')
  .split(/\s+/).map(w => (w[0] !== w[0].toLowerCase() ? 'H' : 'k')).join('');
/* goed  = helemaal goed
   lijkt = Engels dat erop lijkt: telt als goed, met de juiste spelling erbij
   bijna = kleine spelfout in het Nederlands, of hoofdletter vergeten als die telt
   v.gezegd = uitgesproken: lijkt het evenveel op een ander woord uit de lijst, dan toch goed
   v.andere = antwoorden van andere vragen: "house" is geen spelfout van "horse" */
function kijkNa(gegeven, v) {
  if (v.keuzes) return gegeven === v.antwoord ? 'goed' : 'fout';
  const g = kaal(gegeven), ok = v.goede.map(kaal), andere = v.andere.map(kaal);
  let oordeel = 'fout', bij = ok.indexOf(g);
  if (bij >= 0) oordeel = 'goed';
  else if (andere.includes(g)) return 'fout';
  else if (v.taal === 'en') {
    const d = ok.map(o => verschil(g, o)), kleinste = Math.min(...d);
    bij = d.indexOf(kleinste);
    const lengte = ok[bij].length;
    if (lengte >= 3 && g.length >= 2 && kleinste <= Math.max(1, Math.round(lengte / 3)) &&
      andere.every(a => verschil(g, a) > kleinste - (v.gezegd ? 1 : 0))) oordeel = 'lijkt';
  } else if (!v.precies && ok.some(o => o.length >= 4 && !/\d/.test(o) && afstand(g, o) === 1)) return 'bijna';
  if (oordeel !== 'fout' && v.hoofdletters && hoofdletters(gegeven) !== hoofdletters(v.goede[bij])) return 'bijna';
  return oordeel;
}

/* ---------- vragen maken ---------- */
function woordVraag(toets, w, naar, typen) {
  const van = naar === 'en' ? 'nl' : 'en';
  const alle = x => [x[naar], ...(x['ook_' + naar] || [])];
  // zelfde woord met meerdere vertalingen: allemaal goed
  const goede = toets.woorden.filter(x => kaal(x[van]) === kaal(w[van])).flatMap(alle);
  const goedKaal = goede.map(kaal);
  const andere = [...new Map(toets.woorden.flatMap(alle)
    .filter(x => !goedKaal.includes(kaal(x))).map(x => [kaal(x), x])).values()];
  return {
    bron: w, kop: naar === 'en' ? 'Hoe zeg je dit in het Engels?' : 'Wat betekent dit in het Nederlands?',
    vraag: w[van], antwoord: w[naar], goede, andere, engels: w.en, vraagIsEngels: van === 'en',
    taal: naar, hoofdletters: w.hoofdletters ?? toets.hoofdletters, keuzes: typen ? null : schud([w[naar], ...schud(andere).slice(0, 3)])
  };
}
// vragen met een los stukje woord (d of t, ei of ij) hebben "heel": die knoppen staan altijd op dezelfde plek
const legNeer = (keuzes, vast) => (vast ? [...keuzes].sort() : schud(keuzes));
function stofVraag(v, toets) {
  return {
    bron: v, kop: toets.opdracht, precies: toets.precies, vraag: v.vraag, antwoord: String(v.antwoord), goede: [v.antwoord, ...(v.ook || [])].map(String),
    andere: [], uitleg: v.uitleg, taal: 'nl', hoofdletters: v.hoofdletters ?? toets.hoofdletters, heel: v.heel, keuzes: v.fout ? legNeer([v.antwoord, ...v.fout].map(String), v.heel) : null
  };
}
// 20 sommen, eerlijk verdeeld over de gekozen tafels (bij één tafel zijn het er 10)
function trekSommen(tafels) {
  const stapels = schud(tafels).map(t => schud(t.vragen)), sommen = [];
  for (let i = 0; sommen.length < Math.min(20, stapels.length * 10); i++) sommen.push(stapels[i % stapels.length].pop());
  return sommen;
}
function maakVragen(toets, stand, alleen) {
  if (toets.vragen) return schud(alleen || (toets.tafels ? trekSommen(toets.tafels) : toets.vragen)).map(v => stofVraag(v, toets));
  const woorden = alleen || toets.woorden, typen = toets.typen !== false;
  // Nederlands wordt getypt. Engels is om en om kiezen en typen.
  const naarEngels = schud(woorden).map((w, i) => woordVraag(toets, w, 'en', typen && i % 2 === 1));
  const naarNederlands = schud(woorden).map(w => woordVraag(toets, w, 'nl', typen));
  if (stand === 'toets') {
    const helft = new Set(naarEngels.slice(0, Math.ceil(woorden.length / 2)).map(v => v.bron));
    return schud([...naarEngels.filter(v => helft.has(v.bron)), ...naarNederlands.filter(v => !helft.has(v.bron))]);
  }
  return [...naarEngels.sort((a, b) => !a.keuzes - !b.keuzes), ...naarNederlands];
}

/* ---------- schermen ---------- */
const terug = (naar, tekst) => el('a', { class: 'terug', href: naar }, '← ' + tekst);
const sleutel = (kind, toets) => `oefentoets:${kind.id}:${toets.id}`;
function aantalSterren(kind, toets) {
  const b = lees(sleutel(kind, toets))?.beste ?? 0;
  return b >= 90 ? 3 : b >= 75 ? 2 : b >= 55 ? 1 : 0;
}
function sterren(n) {
  return el('span', { class: 'sterren', role: 'img', 'aria-label': `${n} van 3 sterren` }, '★'.repeat(n) + '☆'.repeat(3 - n));
}
function vandaag() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const datumTekst = d => new Date(d + 'T12:00').toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
const aantal = t => (t.tempo ? 'Zoveel mogelijk sommen op tijd' : t.woorden ? `${t.woorden.length} woorden` : `${t.vragen.length} vragen`);

function start() {
  toon(el('h1', {}, 'Wie gaat er oefenen?'),
    el('div', { class: 'schriften' }, data.kinderen.map(k =>
      el('a', { class: 'schrift', href: '#' + k.id, 'data-kleur': k.kleur }, el('span', {}, k.naam)))));
}
// hele dagen tot de toets, 0 = vandaag, onder 0 = geweest
const dagenTot = datum => Math.round((new Date(datum + 'T12:00') - new Date(vandaag() + 'T12:00')) / 864e5);
const VAKKEN = ['Nederlands', 'Engels', 'Rekenen'];
function toetsRegel(kind, t, metVak) {
  const over = t.datum ? dagenTot(t.datum) : -1;
  return el('a', { class: 'toets' + (over >= 0 ? ' gepland' : ''), href: `#${kind.id}/${t.id}` },
    over >= 0 && el('span', { class: 'aftellen' + (over <= 2 ? ' bijna' : '') }, over > 1
      ? ['nog ', el('b', {}, String(over)), ' dagen'] : el('b', { class: 'woord' }, over ? 'morgen' : 'vandaag')),
    el('span', { class: 'wat' }, el('strong', {}, metVak ? `${t.vak}: ${t.titel}` : t.titel),
      el('span', { class: 'stil' }, aantal(t) + (t.datum ? `, ${over >= 0 ? 'toets op' : 'was op'} ${datumTekst(t.datum)}` : ''))),
    !t.tempo && sterren(aantalSterren(kind, t)));
}
const toetsenVan = kind => data.toetsen.filter(t => t.voor.includes(kind.id));
const geweest = kind => toetsenVan(kind).filter(t => t.datum && dagenTot(t.datum) < 0).sort((a, b) => b.datum.localeCompare(a.datum));
function overzicht(kind) {
  const mijn = toetsenVan(kind), oud = geweest(kind);
  const gepland = mijn.filter(t => t.datum && dagenTot(t.datum) >= 0).sort((a, b) => a.datum.localeCompare(b.datum));
  const los = mijn.filter(t => !t.datum && !t.tafel), tafels = tafelsVan(kind).length > 0;
  const vakken = [...new Set([...VAKKEN, ...los.map(t => t.vak)])]
    .filter(v => los.some(t => t.vak === v) || (v === 'Rekenen' && tafels));
  toon(terug('#', 'Andere naam kiezen'), el('h1', {}, `Hoi ${kind.naam}, wat ga je oefenen?`),
    el('h2', {}, 'Toetsen die eraan komen'),
    gepland.length ? gepland.map(t => toetsRegel(kind, t, true)) : el('p', { class: 'stil' }, 'Er staat nu geen toets gepland.'),
    vakken.map(vak => [el('h2', {}, vak),
      los.filter(t => t.vak === vak).map(t => toetsRegel(kind, t)),
      vak === 'Rekenen' && tafels && el('a', { class: 'toets', href: `#${kind.id}/tafels` },
        el('span', {}, el('strong', {}, 'Tafels'), el('span', { class: 'stil' }, 'Eén tafel, of meer tafels door elkaar')))]).flat(2),
    oud.length > 0 && el('p', { class: 'onderaan' }, el('a', { class: 'knop', href: `#${kind.id}/geweest` }, `Toetsen die geweest zijn (${oud.length})`)));
}
function geweestScherm(kind) {
  const oud = geweest(kind);
  toon(terug('#' + kind.id, 'Terug'), el('h1', {}, 'Toetsen die geweest zijn'),
    oud.length ? oud.map(t => toetsRegel(kind, t, true)) : el('p', {}, 'Er is nog geen toets geweest.'));
}
const tafelsVan = kind => data.toetsen.filter(t => t.tafel && t.voor.includes(kind.id));
function tafelScherm(kind) {
  const tafels = tafelsVan(kind), opslag = `oefentoets:${kind.id}:gekozen-tafels`;
  const gekozen = new Set((lees(opslag) || []).filter(n => tafels.some(t => t.tafel === n)));
  const melding = el('p', { class: 'stil', role: 'status' });
  const start = stand => () => { location.hash = `#${kind.id}/mix-${[...gekozen].sort((a, b) => a - b).join('-')}/${stand}`; };
  const oefen = el('button', { class: 'knop vol', type: 'button', onclick: start('oefenen') }, 'Oefenen');
  const toets = el('button', { class: 'knop', type: 'button', onclick: start('toets') }, 'Toets');
  const knoppen = tafels.map(t => el('button', { class: 'kiesknop', type: 'button', 'aria-label': t.titel, onclick: () => {
    if (!gekozen.delete(t.tafel)) gekozen.add(t.tafel);
    werkBij();
  } }, String(t.tafel)));
  const alles = el('button', { class: 'knop', type: 'button', onclick: () => {
    if (gekozen.size === tafels.length) gekozen.clear(); else tafels.forEach(t => gekozen.add(t.tafel));
    werkBij();
  } });
  const werkBij = () => {
    bewaar(opslag, [...gekozen]);
    knoppen.forEach((k, i) => k.setAttribute('aria-pressed', gekozen.has(tafels[i].tafel)));
    oefen.disabled = toets.disabled = !gekozen.size;
    alles.textContent = gekozen.size === tafels.length ? 'Alles uit' : 'Alles aan';
    melding.textContent = gekozen.size ? `Je krijgt ${Math.min(20, gekozen.size * 10)} sommen.` : 'Kies eerst een of meer tafels.';
  };
  werkBij();
  toon(terug('#' + kind.id, 'Alle toetsen'), el('h1', {}, 'Tafels'),
    el('div', { class: 'tafels' }, tafels.map(t => el('a', { class: 'toets', href: `#${kind.id}/${t.id}` },
      el('strong', {}, t.titel), sterren(aantalSterren(kind, t))))),
    el('h2', {}, 'Tafels door elkaar oefenen'),
    el('section', { class: 'blad' }, el('p', {}, 'Tik aan welke tafels je wilt oefenen.'),
      el('div', { class: 'kiesrij' }, knoppen), melding, el('div', { class: 'rij' }, oefen, toets, alles)));
}
// "mix-2-5-7" is een toets die uit meerdere tafels bestaat
function maakMix(kind, id) {
  const nummers = id.split('-').slice(1).map(Number), tafels = tafelsVan(kind).filter(t => nummers.includes(t.tafel));
  return tafels.length ? { id, vak: 'Rekenen', titel: 'Tafels door elkaar', tafels, vragen: tafels.flatMap(t => t.vragen) } : null;
}
/* ---------- tempotoets: zoveel mogelijk plus- en minsommen binnen de tijd ---------- */
const TEMPO = { plus: 'Plus', min: 'Min', samen: 'Plus en min door elkaar' };
const tempoSleutel = (kind, t, soort) => `${sleutel(kind, t)}:${soort}-${t.tempo.seconden}`;
let tempoKlok;
const duur = sec => (sec % 60 ? `${sec} seconden` : sec === 60 ? '1 minuut' : `${sec / 60} minuten`);
function alleSommen(soort, tot) {
  const lijst = [];
  for (let a = 1; a <= tot; a++) for (let b = 1; b <= tot; b++) {
    if (soort === 'plus' && a + b <= tot) lijst.push({ som: `${a} + ${b}`, uit: a + b });
    if (soort === 'min' && b <= a) lijst.push({ som: `${a} − ${b}`, uit: a - b });
  }
  return lijst;
}
// geeft steeds een nieuwe som; pas als alles geweest is, begint de stapel opnieuw
function sommenmaker(soort, tot) {
  const stapels = {};
  const pak = s => { if (!stapels[s]?.length) stapels[s] = schud(alleSommen(s, tot)); return stapels[s].pop(); };
  return () => pak(soort === 'samen' ? (Math.random() < 0.5 ? 'plus' : 'min') : soort);
}
function tempoScherm(kind, t) {
  const { tot, seconden } = t.tempo;
  toon(terug('#' + kind.id, 'Alle toetsen'), el('h1', {}, t.titel),
    el('p', {}, `Maak zoveel mogelijk sommen in ${duur(seconden)}. Tik een knop aan en de tijd begint meteen.`),
    Object.entries(TEMPO).map(([soort, naam]) => {
      const beste = lees(tempoSleutel(kind, t, soort))?.beste;
      return el('a', { class: 'stand', href: `#${kind.id}/${t.id}/${soort}` }, el('strong', {}, naam),
        el('p', {}, beste ? `Jouw record: ${beste} goed` : `Sommen tot en met ${tot}`));
    }));
}
function tempoToets(kind, t, soort) {
  const { tot, seconden } = t.tempo, nieuwe = sommenmaker(soort, tot), fouten = [];
  const eind = Date.now() + seconden * 1000;
  let goed = 0, nu, mis = [], sinds = 0, klaar = false;
  const tijd = el('strong', { class: 'tijd', role: 'timer' }), stand = el('span', { class: 'stil' });
  const strook = el('i'), som = el('p', { class: 'som', 'aria-live': 'polite' }), hint = el('p', { class: 'hint', role: 'status' });
  const cijfers = [...Array(tot).keys()].map(n => n + 1);
  const knoppen = [...cijfers, 0].sort((a, b) => (a || 9.5) - (b || 9.5)).map(n => el('button', { class: 'cijferknop', type: 'button', onclick: () => tik(n) }, String(n)));
  const volgende = () => {
    if (klaar) return;
    let s; do s = nieuwe(); while (s.som === nu?.som);
    nu = s; mis = []; hint.textContent = ''; sinds = Date.now(); som.textContent = `${nu.som} =`;
    knoppen.forEach(k => { k.classList.remove('fout'); k.disabled = false; });
  };
  const tik = n => {
    // heel snel dubbel tikken telt niet als antwoord op de volgende som
    if (klaar || Date.now() - sinds < 200) return;
    if (n === nu.uit) { goed++; stand.textContent = `${goed} goed`; return volgende(); }
    // de som blijft staan tot hij goed is; het foute cijfer valt weg
    if (!mis.length) fouten.push({ ...nu, mis });
    mis.push(n);
    const k = knoppen.find(x => +x.textContent === n);
    k.classList.add('fout'); k.disabled = true;
    hint.textContent = 'Nog niet goed, probeer het nog eens.';
  };
  const loop = () => {
    const over = Math.max(0, Math.ceil((eind - Date.now()) / 1000));
    tijd.textContent = `${Math.floor(over / 60)}:${String(over % 60).padStart(2, '0')}`;
    tijd.classList.toggle('bijna', over <= 10);
    strook.style.width = `${100 * over / seconden}%`;
    if (!over && !klaar) { klaar = true; clearInterval(tempoKlok); tempoUitslag(kind, t, soort, goed, goed - fouten.filter(f => f.mis !== mis).length, fouten); }
  };
  clearInterval(tempoKlok);
  stand.textContent = '0 goed';
  toon(el('div', { class: 'tempokop' }, terug(`#${kind.id}/${t.id}`, 'Stoppen'), stand, tijd), el('div', { class: 'balk' }, strook),
    el('section', { class: 'blad' }, som, hint, el('div', { class: 'cijfers' + (tot > 10 ? ' veel' : '') }, knoppen)));
  volgende(); sinds = 0; loop();
  tempoKlok = setInterval(loop, 200);
}
function tempoUitslag(kind, t, soort, goed, inEenKeer, fouten) {
  const plek = tempoSleutel(kind, t, soort), oud = lees(plek)?.beste ?? 0, record = goed > oud;
  if (record) bewaar(plek, { beste: goed });
  toon(terug(`#${kind.id}/${t.id}`, 'Terug'), el('section', { class: 'blad' },
    el('h1', {}, record ? (oud ? 'Nieuw record!' : 'Goed gedaan!') : 'De tijd is om!'),
    el('p', { class: 'cijfer' }, goed === 1 ? '1 som goed' : `${goed} sommen goed`),
    goed > 0 && el('p', {}, inEenKeer === goed ? 'Allemaal in één keer goed!' : `${inEenKeer} daarvan in één keer goed.`),
    el('p', {}, record && oud ? `Je oude record was ${oud}.` : oud ? `Je record is ${Math.max(oud, goed)}.` : goed ? 'Dit is nu je record. Kun je het verbeteren?' : 'Probeer het nog een keer.'),
    fouten.length > 0 && [el('h2', {}, 'Deze waren nog lastig'), el('ul', { class: 'fouten' },
      fouten.map(f => el('li', {}, el('strong', {}, `${f.som} = ${f.uit}`), el('br'), 'Jij: ', el('s', {}, f.mis.join(', ')))))],
    // even wachten, zodat een laatste snelle tik niet per ongeluk opnieuw start
    el('div', { class: 'rij' }, el('button', { class: 'knop vol', type: 'button', disabled: true, id: 'opnieuw', onclick: () => tempoToets(kind, t, soort) }, 'Nog een keer'),
      el('a', { class: 'knop', href: `#${kind.id}/${t.id}` }, 'Andere sommen'))));
  const knop = document.getElementById('opnieuw');
  setTimeout(() => { knop.disabled = false; }, 1000);
  scrollTo(0, 0); app.focus();
}
function kies(kind, t) {
  const basis = `#${kind.id}/${t.id}/`, score = lees(sleutel(kind, t));
  const stand = (id, naam, uitleg) => el('a', { class: 'stand', href: basis + id }, el('strong', {}, naam), el('p', {}, uitleg));
  toon(t.tafel ? terug(`#${kind.id}/tafels`, 'Alle tafels') : terug('#' + kind.id, 'Alle toetsen'), el('h1', {}, `${t.vak}: ${t.titel}`),
    stand('leren', '1. Leren', 'Bekijk de kaartjes en draai ze om.'),
    stand('oefenen', '2. Oefenen', 'Je ziet meteen of het goed is. Foute vragen komen terug.'),
    stand('toets', '3. Toets', 'Alles door elkaar, net als op school. Je score zie je aan het eind.'),
    t.woorden && stand('zeggen', 'Zeggen', 'Je ziet een Nederlands woord en zegt het in het Engels.'),
    score && el('p', {}, `Je beste toets: ${score.beste}% goed `, sterren(aantalSterren(kind, t))));
}
function leren(kind, t) {
  const kaarten = t.woorden
    ? t.woorden.map(w => ({ voor: w.en, achter: w.nl, engels: w.en }))
    : [...(t.uitleg || []).map(u => ({ voor: u.titel, achter: u.tekst })),
       ...t.vragen.map(v => ({ voor: v.vraag, achter: String(v.heel || v.antwoord), extra: v.uitleg }))];
  let i = 0, om = false;
  const teken = focus => {
    const k = kaarten[i];
    const kaart = el('button', { class: 'kaart' + (om ? ' om' : ''), type: 'button', onclick: () => { om = !om; teken(true); } },
      el('strong', {}, om ? k.achter : k.voor), om && k.extra && el('span', {}, k.extra),
      el('span', { class: 'stil' }, om ? 'Tik om terug te draaien' : 'Tik om te draaien'));
    const ga = n => () => { i = n; om = false; teken(true); };
    toon(terug(`#${kind.id}/${t.id}`, 'Stoppen'), el('p', { class: 'stil' }, `Kaartje ${i + 1} van ${kaarten.length}`), kaart,
      el('div', { class: 'rij' }, k.engels && luister(k.engels),
        i > 0 && el('button', { class: 'knop', type: 'button', onclick: ga(i - 1) }, 'Vorige'),
        i < kaarten.length - 1
          ? el('button', { class: 'knop vol', type: 'button', onclick: ga(i + 1) }, 'Volgende')
          : el('a', { class: 'knop vol', href: `#${kind.id}/${t.id}/oefenen` }, 'Nu oefenen')));
    if (focus) kaart.focus();
  };
  teken();
}

const KRUL = 'M8 40C2 20 20 6 26 18S18 46 12 34 30 14 46 6';
const TEKENS = { goed: KRUL, lijkt: KRUL, fout: 'M10 10L42 42M42 10L10 42', bijna: 'M8 30C16 16 24 16 28 26S40 36 46 20' };
const telt = oordeel => oordeel === 'goed' || oordeel === 'lijkt';
function nakijk(oordeel, v) {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), pad = document.createElementNS(ns, 'path');
  svg.setAttribute('viewBox', '0 0 52 52'); svg.setAttribute('aria-hidden', 'true');
  pad.setAttribute('d', TEKENS[oordeel]); svg.append(pad);
  return el('div', { class: 'nakijk is-' + (oordeel === 'lijkt' ? 'goed' : oordeel), role: 'status' }, svg, el('div', {},
    el('b', {}, { goed: 'Goed!', lijkt: 'Goed!', bijna: v.hoofdletters ? 'Bijna goed, let op spelling en hoofdletters' : 'Bijna goed, let op de spelling', fout: 'Nog niet goed' }[oordeel]),
    oordeel !== 'goed' && el('p', {}, oordeel === 'lijkt' ? 'Je schrijft het zo: ' : 'Het goede antwoord is: ', el('strong', {}, v.heel || v.antwoord)),
    oordeel === 'goed' && v.heel && el('p', {}, 'Je schrijft: ', el('strong', {}, v.heel)),
    !telt(oordeel) && v.uitleg && el('p', {}, v.uitleg)));
}
// Eén vraag tekenen. klaar(gegeven) wordt één keer aangeroepen.
function vraagBlad(v, klaar) {
  let invoer;
  if (v.keuzes) {
    invoer = el('div', { class: 'keuzes' + (v.heel ? ' letters' : '') }, v.keuzes.map(k => el('button', {
      class: 'keuze', type: 'button', onclick: () => {
        for (const b of invoer.children) b.disabled = true;
        klaar(k, invoer);
      }
    }, k)));
  } else {
    const veld = el('input', { 'aria-label': 'Jouw antwoord', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off',
      spellcheck: 'false', lang: v.taal, inputmode: /^\d+$/.test(v.antwoord) ? 'numeric' : 'text' });
    const knop = el('button', { class: 'knop vol' }, 'Klaar');
    invoer = el('form', { onsubmit: e => {
      e.preventDefault();
      if (!veld.value.trim() || veld.disabled) return;
      veld.disabled = true; knop.remove(); klaar(veld.value.trim(), invoer);
    } }, veld, knop);
  }
  return el('section', { class: 'blad' }, v.kop && el('p', { class: 'stil' }, v.kop), el('p', { class: 'vraag' }, v.vraag),
    v.hoofdletters && !v.keuzes && el('p', { class: 'stil' }, 'Let op: hoofdletters tellen mee.'), invoer);
}
const balk = (n, van) => el('div', { class: 'balk', role: 'progressbar', 'aria-label': 'Voortgang', 'aria-valuemin': 0, 'aria-valuemax': van, 'aria-valuenow': n },
  el('i', { style: `width:${100 * n / van}%` }));
const focusVeld = () => (app.querySelector('input') || app).focus({ preventScroll: true });

function oefenen(kind, t) {
  const rij = maakVragen(t, 'oefenen', herkansing);
  herkansing = null;
  const totaal = rij.length;
  const volgende = () => {
    if (!rij.length) {
      toon(terug(`#${kind.id}/${t.id}`, 'Terug'), el('section', { class: 'blad' }, el('h1', {}, 'Alles goed geoefend!'),
        el('p', {}, 'Je hebt elke vraag goed beantwoord. Klaar voor de toets?'),
        el('div', { class: 'rij' }, el('a', { class: 'knop vol', href: `#${kind.id}/${t.id}/toets` }, 'Doe de toets'),
          el('button', { class: 'knop', type: 'button', onclick: () => oefenen(kind, t) }, 'Nog een keer oefenen'))));
      return app.focus();
    }
    const v = rij.shift();
    const blad = vraagBlad(v, (gegeven, invoer) => {
      const oordeel = kijkNa(gegeven, v);
      if (!telt(oordeel)) rij.splice(Math.min(3, rij.length), 0, v.keuzes ? { ...v, keuzes: legNeer(v.keuzes, v.heel) } : v);
      if (v.keuzes) for (const b of invoer.children) {
        if (b.textContent === v.antwoord) b.classList.add('goed');
        else if (b.textContent === gegeven) b.classList.add('fout');
      }
      const knop = el('button', { class: 'knop vol', type: 'button', onclick: volgende }, 'Volgende');
      blad.append(nakijk(oordeel, v), el('div', { class: 'rij' }, knop, v.engels && luister(v.engels)));
      app.querySelector('.balk').replaceWith(balk(totaal - rij.length, totaal));
      knop.focus();
    });
    toon(terug(`#${kind.id}/${t.id}`, 'Stoppen'), balk(totaal - rij.length - 1, totaal), blad);
    focusVeld();
  };
  volgende();
}
/* ---------- zeggen: spraakherkenning van de browser, telt niet mee voor de sterren ---------- */
const Herkenning = window.SpeechRecognition || window.webkitSpeechRecognition;
let luisteraar;
const GETALLEN = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
/* gehoord = wat de browser denkt te horen, beste gok eerst. "it's a carrot" mag ook.
   lijkt = klinkt erop ("ship" bij "sheep"): telt als goed, behalve als het een ander woord uit de lijst is */
function hoorNa(gehoord, v) {
  const zinnen = gehoord.map(z => kaal(z).replace(/\b\d+\b/g, n => GETALLEN[n] || n));
  if (zinnen.some(z => v.goede.some(g => ` ${z} `.includes(` ${kaal(g)} `)))) return 'goed';
  if (!zinnen.length || v.andere.some(a => kaal(a) === zinnen[0])) return 'fout';
  return zinnen.some(z => telt(kijkNa(z, { ...v, hoofdletters: false, gezegd: true }))) ? 'lijkt' : 'fout';
}
// wat betekent het verkeerde woord? Eerst de eigen lijsten, dan het woordenboek. Onbekend: niets.
let woordenboek = {};
function betekenis(gehoord) {
  const tekst = kaal(gehoord).replace(/^\d+$/, n => GETALLEN[n] || n);
  const eigen = data.toetsen.flatMap(t => t.woorden || []).find(w => kaal(w.en) === tekst);
  if (eigen) return eigen.nl;
  const zoek = w => (Object.hasOwn(woordenboek, w) ? woordenboek[w] : null);
  // meervoud: "bananas" en "boxes" opzoeken als "banana" en "box"
  return zoek(tekst) || (/[^s]s$/.test(tekst) && tekst.length > 3 && (zoek(tekst.slice(0, -1)) || zoek(tekst.replace(/es$/, '')))) || null;
}
const SPRAAKFOUT = {
  'not-allowed': 'De microfoon staat uit. Vraag papa of mama om hem aan te zetten.',
  'service-not-allowed': 'Deze app of browser kan niet meeluisteren. In Chrome of Safari kan het vaak wel.',
  'audio-capture': 'Ik kan geen microfoon vinden.',
  network: 'Het meeluisteren kan geen verbinding maken.',
  'language-not-supported': 'Dit apparaat kan geen Engels verstaan.'
};
function zeggen(kind, t) {
  const uit = terug(`#${kind.id}/${t.id}`, 'Stoppen');
  if (!t.woorden) return kies(kind, t);
  const rij = schud(t.woorden).map(w => woordVraag(t, w, 'en', true)), totaal = rij.length;
  let klaar = 0, gelukt = 0, stil = 0;
  // zonder werkende microfoon: hardop zeggen, luisteren en zelf nakijken
  let zelf = !Herkenning, reden = zelf ? SPRAAKFOUT['service-not-allowed'] : '';
  const volgende = () => {
    if (!rij.length) {
      toon(uit, el('section', { class: 'blad' }, el('h1', {}, 'Goed gepraat!'),
        el('p', {}, `Je hebt ${gelukt} van de ${totaal} woorden goed gezegd.`),
        el('div', { class: 'rij' }, el('button', { class: 'knop vol', type: 'button', onclick: () => zeggen(kind, t) }, 'Nog een keer'),
          el('a', { class: 'knop', href: `#${kind.id}/${t.id}` }, 'Iets anders doen'))));
      return app.focus();
    }
    const v = rij.shift();
    let pogingen = 0;
    const melding = el('div', { role: 'status' });
    const af = (goed, gemist) => {
      if (goed) gelukt++;
      // één keer terug laten komen, want de browser verstaat ook wel eens iets verkeerd
      if (!goed && !v.terug) rij.splice(Math.min(3, rij.length), 0, { ...v, terug: true }); else klaar++;
      const verder = el('button', { class: 'knop vol', type: 'button', onclick: volgende }, 'Volgende');
      melding.replaceChildren(...[gemist && el('p', {}, gemist), goed && nakijk('goed', v)].filter(Boolean),
        goed ? (gemist ? el('p', {}, 'Het lijkt er al goed op. Zo zeg je het precies:') : '') : el('p', {}, `${v.vraag} is in het Engels:`), el('p', { class: 'vraag', lang: 'en' }, v.antwoord));
      knoppen.replaceChildren(...[verder, luister(v.engels)].filter(Boolean));
      app.querySelector('.balk').replaceWith(balk(klaar, totaal));
      verder.focus();
    };
    const kijkZelf = () => {
      const knop = (tekst, goed, soort) => el('button', { class: 'knop' + soort, type: 'button', onclick: () => af(goed) }, tekst);
      melding.replaceChildren(el('p', {}, 'Zo zeg je het:'), el('p', { class: 'vraag', lang: 'en' }, v.antwoord), el('p', {}, 'Zei jij het ook zo?'));
      knoppen.replaceChildren(...[knop('Ja', true, ' vol'), knop('Nee', false, ''), luister(v.engels)].filter(Boolean));
      if (kanSpreken) spreek(v.engels);
    };
    const luisterMee = () => {
      if (kanSpreken) speechSynthesis.cancel();
      const h = luisteraar = new Herkenning();
      h.lang = 'en-GB'; h.maxAlternatives = 5; h.interimResults = true;
      let gehoord = [], klok;
      const bezig = () => luisteraar === h;
      const stop = (tekst, gemist) => {
        if (!bezig()) return;
        clearTimeout(klok); luisteraar = null;
        try { h.abort(); } catch { /* was al gestopt */ }
        praat.disabled = false; praat.textContent = 'Zeg het nog eens';
        if (gemist) { stil = 0; if (++pogingen >= 3) return af(false, tekst); }
        melding.replaceChildren(el('p', {}, tekst), gemist ? el('p', {}, 'Probeer het nog eens.') : '');
      };
      const raak = tekst => {
        clearTimeout(klok); luisteraar = null; stil = 0;
        try { h.abort(); } catch { /* al klaar */ }
        af(true, tekst);
      };
      const naarZelf = tekst => { stop(tekst, false); zelf = true; reden = tekst; rij.unshift(v); volgende(); };
      const einde = () => {
        if (!bezig()) return;
        if (gehoord.length) {
          const woord = gehoord[0].trim(), nl = betekenis(woord);
          const tekst = `Ik hoorde "${woord}".` + (nl ? ` Dat betekent "${nl}".` : '');
          return hoorNa(gehoord, v) === 'lijkt' ? raak(tekst) : stop(tekst, true);
        }
        if (++stil >= 2) return naarZelf('Ik kan je niet horen.');
        stop('Ik hoorde niks. Praat iets harder.', false);
      };
      h.onresult = e => {
        if (!bezig()) return;
        const laatste = e.results[e.results.length - 1];
        const nu = [...laatste].map(a => a.transcript).filter(x => x.trim());
        if (nu.length) gehoord = nu;
        if (hoorNa(nu, v) === 'goed') raak();
        else if (laatste.isFinal && nu.length) einde();
      };
      h.onerror = e => {
        if (!bezig()) return;
        if (SPRAAKFOUT[e.error]) naarZelf(SPRAAKFOUT[e.error]); else einde();
      };
      h.onend = einde;
      // sommige browsers (vooral op iPad en iPhone) stoppen niet uit zichzelf
      // 1 woord: 4 seconden, elk extra woord 1 seconde erbij. Telt pas als de microfoon echt open is,
      // zodat de vraag om toestemming geen tijd kost.
      const luistertijd = 3000 + 1000 * kaal(v.antwoord).split(' ').length;
      klok = setTimeout(einde, 20000);
      h.onstart = () => { clearTimeout(klok); if (bezig()) klok = setTimeout(einde, luistertijd); };
      praat.disabled = true; praat.textContent = 'Zeg het nu…'; melding.replaceChildren();
      try { h.start(); } catch { naarZelf(SPRAAKFOUT['service-not-allowed']); }
    };
    const praat = el('button', { class: 'knop vol', type: 'button', onclick: () => (zelf ? kijkZelf() : luisterMee()) },
      zelf ? 'Ik heb het gezegd' : 'Zeg het');
    const knoppen = el('div', { class: 'rij' }, praat,
      el('button', { class: 'knop', type: 'button', onclick: () => { stopLuisteren(); af(false); } }, 'Weet ik niet'));
    toon(uit, balk(klaar, totaal), el('section', { class: 'blad' },
      el('p', { class: 'stil' }, 'Zeg dit in het Engels'), el('p', { class: 'vraag' }, v.vraag),
      zelf && el('p', {}, 'Zeg het hardop en kijk daarna zelf na.'), zelf && el('p', { class: 'stil' }, reden), melding, knoppen));
    praat.focus({ preventScroll: true });
  };
  volgende();
}
function stopLuisteren() { const h = luisteraar; luisteraar = null; try { h?.abort(); } catch { /* al gestopt */ } }

function doeToets(kind, t) {
  const vragen = maakVragen(t, 'toets'), uitslag = [];
  const volgende = () => {
    const n = uitslag.length;
    if (n === vragen.length) return resultaat(kind, t, uitslag);
    const v = vragen[n];
    toon(terug(`#${kind.id}/${t.id}`, 'Stoppen'), el('p', { class: 'stil' }, `Vraag ${n + 1} van ${vragen.length}`), balk(n, vragen.length),
      vraagBlad(v, gegeven => {
        uitslag.push({ v, gegeven, oordeel: kijkNa(gegeven, v) });
        volgende();
      }));
    focusVeld();
  };
  volgende();
}
function resultaat(kind, t, uitslag) {
  const punten = uitslag.reduce((s, u) => s + { goed: 1, lijkt: 1, bijna: 0.5, fout: 0 }[u.oordeel], 0);
  const procent = Math.round(100 * punten / uitslag.length);
  const mis = uitslag.filter(u => !telt(u.oordeel)), lijkt = uitslag.filter(u => u.oordeel === 'lijkt');
  bewaar(sleutel(kind, t), { beste: Math.max(procent, lees(sleutel(kind, t))?.beste ?? 0) });
  toon(terug(`#${kind.id}/${t.id}`, 'Terug'), el('section', { class: 'blad' },
    el('h1', {}, procent >= 90 ? 'Supergoed gedaan!' : procent >= 55 ? 'Goed bezig!' : 'Nog even oefenen, dan lukt het!'),
    el('p', { class: 'cijfer' }, `${punten.toLocaleString('nl-NL')} van ${uitslag.length}`),
    mis.length > 0 && [el('h2', {}, 'Kijk hier nog eens naar'), el('ul', { class: 'fouten' }, mis.map(u => el('li', {},
      el('strong', {}, u.v.vraag), el('br'), 'Jij: ', el('s', {}, u.gegeven), el('br'), 'Goed: ', el('strong', {}, u.v.heel || u.v.antwoord),
      u.oordeel === 'bijna' && ' (bijna, half punt)', u.v.uitleg && el('p', { class: 'stil' }, u.v.uitleg))))],
    lijkt.length > 0 && [el('h2', {}, 'Goed gerekend, zo schrijf je het'), el('ul', { class: 'fouten' }, lijkt.map(u => el('li', {},
      `Jij: ${u.gegeven}`, el('br'), 'Zo: ', el('strong', {}, u.v.antwoord))))],
    el('div', { class: 'rij' },
      mis.length > 0 && el('button', { class: 'knop vol', type: 'button', onclick: () => {
        herkansing = [...new Set(mis.map(u => u.v.bron))];
        location.hash = `#${kind.id}/${t.id}/oefenen`;
      } }, 'Oefen je fouten'),
      el('button', { class: 'knop', type: 'button', onclick: () => doeToets(kind, t) }, 'Toets opnieuw'))));
  scrollTo(0, 0); app.focus();
}

/* ---------- navigatie ---------- */
function route() {
  if (kanSpreken) speechSynthesis.cancel();
  stopLuisteren();
  clearInterval(tempoKlok);
  const [k, id, stand] = location.hash.slice(1).split('/');
  const kind = data.kinderen.find(x => x.id === k);
  document.body.dataset.kleur = kind?.kleur || '';
  if (stand !== 'oefenen') herkansing = null;
  scrollTo(0, 0);
  if (!kind) return start();
  const mix = id?.startsWith('mix-');
  if (id === 'geweest') return geweestScherm(kind);
  if (id === 'tafels' || (mix && !['oefenen', 'toets'].includes(stand))) return tafelScherm(kind);
  const t = mix ? maakMix(kind, id) : data.toetsen.find(x => x.id === id && x.voor.includes(k));
  if (!t) return overzicht(kind);
  if (t.tempo) return Object.hasOwn(TEMPO, stand || '') ? tempoToets(kind, t, stand) : tempoScherm(kind, t);
  ({ leren, oefenen, zeggen, toets: doeToets }[stand] || kies)(kind, t);
}
async function haal(pad) {
  const r = await fetch(pad, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${pad}: ${r.status}`);
  return r.json();
}
(async () => {
  try {
    data = await haal('toetsen/index.json');
    data.toetsen = await Promise.all(data.toetsen.map(async id => ({ ...await haal(`toetsen/${id}.json`), id })));
    haal('woordenboek.json').then(w => { woordenboek = w; }).catch(() => { /* kan zonder */ });
  } catch (e) {
    console.error(e);
    return toon(el('h1', {}, 'Laden lukt niet'), el('p', {}, 'Kijk of je internet hebt en probeer het opnieuw.'),
      el('button', { class: 'knop vol', type: 'button', onclick: () => location.reload() }, 'Opnieuw proberen'));
  }
  addEventListener('hashchange', route);
  route();
})();
