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
// andere = antwoorden van andere vragen: "horse" is geen typefout van "house"
function kijkNa(gegeven, goede, andere = []) {
  const g = kaal(gegeven), ok = goede.map(kaal);
  if (ok.includes(g)) return 'goed';
  if (andere.map(kaal).includes(g)) return 'fout';
  return ok.some(o => o.length >= 5 && !/\d/.test(o) && afstand(g, o) === 1) ? 'bijna' : 'fout';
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
    taal: naar, keuzes: typen ? null : schud([w[naar], ...schud(andere).slice(0, 3)])
  };
}
function stofVraag(v) {
  return {
    bron: v, vraag: v.vraag, antwoord: String(v.antwoord), goede: [v.antwoord, ...(v.ook || [])].map(String),
    andere: [], uitleg: v.uitleg, taal: 'nl', keuzes: v.fout ? schud([v.antwoord, ...v.fout].map(String)) : null
  };
}
const richting = () => (Math.random() < 0.5 ? 'en' : 'nl');
function maakVragen(toets, stand, alleen) {
  if (toets.vragen) return schud(alleen || toets.vragen).map(stofVraag);
  const woorden = alleen || toets.woorden, typen = toets.typen !== false;
  if (stand === 'toets') return schud(woorden).map(w => woordVraag(toets, w, richting(), typen));
  return [
    ...schud(woorden).map(w => woordVraag(toets, w, 'nl', false)),
    ...schud(woorden).map(w => woordVraag(toets, w, 'en', typen))
  ];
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
const aantal = t => (t.woorden ? `${t.woorden.length} woorden` : `${t.vragen.length} vragen`);

function start() {
  toon(el('h1', {}, 'Wie gaat er oefenen?'),
    el('div', { class: 'schriften' }, data.kinderen.map(k =>
      el('a', { class: 'schrift', href: '#' + k.id, 'data-kleur': k.kleur }, el('span', {}, k.naam)))));
}
function overzicht(kind) {
  const nu = vandaag();
  const mijn = data.toetsen.filter(t => t.voor.includes(kind.id));
  const straks = mijn.filter(t => !t.datum || t.datum >= nu)
    .sort((a, b) => (a.datum || '9').localeCompare(b.datum || '9'));
  const eerder = mijn.filter(t => t.datum && t.datum < nu).sort((a, b) => b.datum.localeCompare(a.datum));
  const regel = t => el('a', { class: 'toets', href: `#${kind.id}/${t.id}` },
    el('span', {}, el('strong', {}, `${t.vak}: ${t.titel}`),
      el('span', { class: 'stil' }, aantal(t) + (t.datum ? `, toets op ${datumTekst(t.datum)}` : ''))),
    sterren(aantalSterren(kind, t)));
  toon(terug('#', 'Andere naam kiezen'), el('h1', {}, `Hoi ${kind.naam}, wat ga je oefenen?`),
    straks.length ? straks.map(regel) : el('p', {}, 'Er staat nu geen toets klaar.'),
    eerder.length > 0 && [el('h2', {}, 'Al geweest'), ...eerder.map(regel)]);
}
function kies(kind, t) {
  const basis = `#${kind.id}/${t.id}/`, score = lees(sleutel(kind, t));
  const stand = (id, naam, uitleg) => el('a', { class: 'stand', href: basis + id }, el('strong', {}, naam), el('p', {}, uitleg));
  toon(terug('#' + kind.id, 'Alle toetsen'), el('h1', {}, `${t.vak}: ${t.titel}`),
    stand('leren', '1. Leren', 'Bekijk de kaartjes en draai ze om.'),
    stand('oefenen', '2. Oefenen', 'Je ziet meteen of het goed is. Foute vragen komen terug.'),
    stand('toets', '3. Toets', 'Alles door elkaar, net als op school. Je score zie je aan het eind.'),
    score && el('p', {}, `Je beste toets: ${score.beste}% goed `, sterren(aantalSterren(kind, t))));
}
function leren(kind, t) {
  const kaarten = t.woorden
    ? t.woorden.map(w => ({ voor: w.en, achter: w.nl, engels: w.en }))
    : [...(t.uitleg || []).map(u => ({ voor: u.titel, achter: u.tekst })),
       ...t.vragen.map(v => ({ voor: v.vraag, achter: String(v.antwoord), extra: v.uitleg }))];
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

const TEKENS = { goed: 'M8 40C2 20 20 6 26 18S18 46 12 34 30 14 46 6', fout: 'M10 10L42 42M42 10L10 42', bijna: 'M8 30C16 16 24 16 28 26S40 36 46 20' };
function nakijk(oordeel, v) {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), pad = document.createElementNS(ns, 'path');
  svg.setAttribute('viewBox', '0 0 52 52'); svg.setAttribute('aria-hidden', 'true');
  pad.setAttribute('d', TEKENS[oordeel]); svg.append(pad);
  return el('div', { class: 'nakijk is-' + oordeel, role: 'status' }, svg, el('div', {},
    el('b', {}, { goed: 'Goed!', bijna: 'Bijna goed, let op de spelling', fout: 'Nog niet goed' }[oordeel]),
    oordeel !== 'goed' && el('p', {}, 'Het goede antwoord is: ', el('strong', {}, v.antwoord)),
    oordeel !== 'goed' && v.uitleg && el('p', {}, v.uitleg)));
}
// Eén vraag tekenen. klaar(gegeven) wordt één keer aangeroepen.
function vraagBlad(v, klaar) {
  let invoer;
  if (v.keuzes) {
    invoer = el('div', { class: 'keuzes' }, v.keuzes.map(k => el('button', {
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
  return el('section', { class: 'blad' }, v.kop && el('p', { class: 'stil' }, v.kop), el('p', { class: 'vraag' }, v.vraag), invoer);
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
      const oordeel = v.keuzes ? (gegeven === v.antwoord ? 'goed' : 'fout') : kijkNa(gegeven, v.goede, v.andere);
      if (oordeel !== 'goed') rij.splice(Math.min(3, rij.length), 0, v.keuzes ? { ...v, keuzes: schud(v.keuzes) } : v);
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
function doeToets(kind, t) {
  const vragen = maakVragen(t, 'toets'), uitslag = [];
  const volgende = () => {
    const n = uitslag.length;
    if (n === vragen.length) return resultaat(kind, t, uitslag);
    const v = vragen[n];
    toon(terug(`#${kind.id}/${t.id}`, 'Stoppen'), el('p', { class: 'stil' }, `Vraag ${n + 1} van ${vragen.length}`), balk(n, vragen.length),
      vraagBlad(v, gegeven => {
        uitslag.push({ v, gegeven, oordeel: v.keuzes ? (gegeven === v.antwoord ? 'goed' : 'fout') : kijkNa(gegeven, v.goede, v.andere) });
        volgende();
      }));
    focusVeld();
  };
  volgende();
}
function resultaat(kind, t, uitslag) {
  const punten = uitslag.reduce((s, u) => s + { goed: 1, bijna: 0.5, fout: 0 }[u.oordeel], 0);
  const procent = Math.round(100 * punten / uitslag.length);
  const mis = uitslag.filter(u => u.oordeel !== 'goed');
  bewaar(sleutel(kind, t), { beste: Math.max(procent, lees(sleutel(kind, t))?.beste ?? 0) });
  toon(terug(`#${kind.id}/${t.id}`, 'Terug'), el('section', { class: 'blad' },
    el('h1', {}, procent >= 90 ? 'Supergoed gedaan!' : procent >= 55 ? 'Goed bezig!' : 'Nog even oefenen, dan lukt het!'),
    el('p', { class: 'cijfer' }, `${punten.toLocaleString('nl-NL')} van ${uitslag.length}`),
    mis.length > 0 && [el('h2', {}, 'Kijk hier nog eens naar'), el('ul', { class: 'fouten' }, mis.map(u => el('li', {},
      el('strong', {}, u.v.vraag), el('br'), 'Jij: ', el('s', {}, u.gegeven), el('br'), 'Goed: ', el('strong', {}, u.v.antwoord),
      u.oordeel === 'bijna' && ' (bijna, half punt)', u.v.uitleg && el('p', { class: 'stil' }, u.v.uitleg))))],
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
  const [k, id, stand] = location.hash.slice(1).split('/');
  const kind = data.kinderen.find(x => x.id === k);
  document.body.dataset.kleur = kind?.kleur || '';
  if (stand !== 'oefenen') herkansing = null;
  scrollTo(0, 0);
  if (!kind) return start();
  const t = data.toetsen.find(x => x.id === id && x.voor.includes(k));
  if (!t) return overzicht(kind);
  ({ leren, oefenen, toets: doeToets }[stand] || kies)(kind, t);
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
  } catch (e) {
    console.error(e);
    return toon(el('h1', {}, 'Laden lukt niet'), el('p', {}, 'Kijk of je internet hebt en probeer het opnieuw.'),
      el('button', { class: 'knop vol', type: 'button', onclick: () => location.reload() }, 'Opnieuw proberen'));
  }
  addEventListener('hashchange', route);
  route();
})();
