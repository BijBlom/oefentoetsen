// Controleert alle toetsbestanden: node controleer.js
const fs = require('fs');
const lees = p => JSON.parse(fs.readFileSync(`${__dirname}/toetsen/${p}.json`, 'utf8'));
const index = lees('index'), fouten = [];
for (const f of fs.readdirSync(`${__dirname}/toetsen`)) {
  const id = f.replace('.json', '');
  if (id !== 'index' && !index.toetsen.includes(id)) fouten.push(`${id}: staat niet in index.json`);
}
for (const id of index.toetsen) {
  const t = lees(id), mis = m => fouten.push(`${id}: ${m}`);
  if (!t.vak || !t.titel) mis('vak of titel ontbreekt');
  if (!t.voor?.length || t.voor.some(k => !index.kinderen.some(x => x.id === k))) mis('voor klopt niet');
  if (t.datum && (!/^\d{4}-\d\d-\d\d$/.test(t.datum) || isNaN(new Date(t.datum)))) mis('datum moet JJJJ-MM-DD zijn');
  if ([t.woorden, t.vragen, t.tempo].filter(Boolean).length !== 1) mis('gebruik precies één van: woorden, vragen, tempo');
  if (t.tempo && !(t.tempo.tot > 1 && t.tempo.seconden > 0)) mis('tempo heeft tot en seconden nodig');
  if (t.woorden && t.woorden.length < 4) mis('minimaal 4 woorden nodig');
  for (const w of t.woorden || []) if (!w.en?.trim() || !w.nl?.trim()) mis(`leeg woord ${JSON.stringify(w)}`);
  for (const v of t.vragen || []) {
    if (!v.vraag || v.antwoord == null || v.antwoord === '') mis(`vraag of antwoord ontbreekt ${JSON.stringify(v)}`);
    const k = [v.antwoord, ...(v.fout || [])].map(String);
    if (new Set(k).size !== k.length) mis(`dubbele keuze bij "${v.vraag}"`);
  }
}
console.log(fouten.length ? fouten.join('\n') : `${index.toetsen.length} toetsen in orde`);
process.exitCode = fouten.length ? 1 : 0;
