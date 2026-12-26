# Oefentoetsen

Statische GitHub-pagina zonder bouwstap. Elke toets is één bestand in `toetsen/`.

## Nieuwe toets toevoegen
1. Lees de foto of tekst en laat de gelezen stof controleren door de ouder. Twijfel over een woord altijd noemen.
2. Maak `toetsen/<id>.json` en zet het id in `toetsen/index.json`.
3. Draai `node controleer.js`.

## Formaat
- Altijd: `voor` (lijst met kind-id's), `vak`, `titel`. `vak` is het kopje op de startpagina (Nederlands, Engels, Rekenen, of een ander vak). `datum` (JJJJ-MM-DD) bij elke echte schooltoets: die staat dan bovenaan met aftellen, en gaat vanzelf een dag na de toets naar "Toetsen die geweest zijn". Zonder datum is het vrije oefenstof onder het vak.
- Woordjes: `woorden` met `en`, `nl` en optioneel `ook_en` / `ook_nl` (lijst met andere goede antwoorden). `"typen": false` maakt alles meerkeuze.
- Andere stof: `vragen` met `vraag`, `antwoord`, en optioneel `ook`, `fout` (maakt er meerkeuze van) en `uitleg`. Optioneel `uitleg` op toetsniveau: lijst met `titel` en `tekst`. Optioneel `opdracht`: zin die boven elke vraag staat.
- Spelling is helemaal aanklikbaar: geef elke vraag `fout`. Bij een stukje woord (d of t, ei of ij) zijn `antwoord` en `fout` losse letters en is `heel` het hele woord. Laat een kind nooit een heel woord typen als de vraag om één letter gaat.
- Tempotoets: `"tempo": { "tot": 10, "seconden": 60 }` in plaats van vragen. Bij een fout blijft de som staan tot hij goed is. De pagina maakt zelf plus- en minsommen tot en met dat getal.
- Tafels: `"tafel": 6` zet de toets onder de knop Tafels, waar het kind ook meer tafels door elkaar kan kiezen (20 sommen).

## Nakijken
- Engels hoeven de kinderen niet altijd te schrijven: om en om kiezen en typen. Wat er een beetje op lijkt telt als goed, met de juiste spelling erbij.
- Nederlandse vertalingen van Engelse woorden typen ze wel, en dat moet goed gespeld zijn. Een kleine spelfout is een half punt, behalve met `"precies": true` op de toets (voor spelling): dan is het fout.
- Zeggen (Engelse woorden uitspreken) gebruikt de spraakherkenning van de browser en telt niet mee voor de sterren. Lukt meeluisteren niet, dan kijkt het kind zelf na. De uitspraak hoeft er in deze fase alleen op te lijken ("ship" bij sheep is goed). Zegt het kind een ander Engels woord, dan staat de betekenis erbij: uit de eigen lijsten of uit `woordenboek.json` (vul gerust aan).
- Hoofdletters tellen niet mee, behalve met `"hoofdletters": true` op de toets of op één woord of vraag.

## Afspraken
- De pagina is openbaar: alleen voornamen, geen achternaam, school of groep. Geen foto's van lesmateriaal in de repo.
- Neem opgaven uit lesmethodes niet letterlijk over. Maak nieuwe vragen over dezelfde stof.
- Korte zinnen en taal op het niveau van het kind.
