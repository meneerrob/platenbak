# De Platenbak

Statische site op GitHub Pages: wat op `main` staat, is live. Er is geen bouwstap.

## Opbouw

- `index.html`: de HTML, het versienummer (`#app-version`) en het script dat het thema toepast voordat er iets te zien is.
- `css/` en `js/`: gewone bestanden, geen modules. Alle scripts delen één globale ruimte en `index.html` laadt ze op volgorde. Bovenaan elk bestand staat waar het voor is.
- `sw.js`: offline werken en bijwerken.
- `scripts/plato/`: de nachtelijke taak die de Plato-aanbiedingen ophaalt.

## Een nieuwe versie uitbrengen

1. Verhoog het versienummer in `#app-version` in `index.html`. De namen moeten oplopen (`2026-12-22e` < `2026-12-22f`), want de app vergelijkt ze om zichzelf te verversen.
2. Zet een blok bovenaan `RELEASES` in `js/releases.js`: de versie en één of twee korte regels.
3. Draai `node scripts/versie.mjs`. Dat zet achter elk css- en js-bestand een code die bij de inhoud hoort.

**Sla stap 3 nooit over.** Kloppen de codes niet, dan ziet `sw.js` de nieuwe versie als onvolledig en blijven telefoons op de oude versie staan. `node scripts/versie.mjs --controle` kijkt of alles klopt.

Een nieuw bestand in `css/` of `js/` moet ook in `index.html` staan. Een `const` of `let` op het hoogste niveau mag maar in één bestand voorkomen.

## Wrapped 2026 weghalen (31-12-2026)

Verwijder `css/wrapped-2026.css`, `js/wrapped-2026.js`, het blok `WRAPPED 2026` onderaan `index.html` en de twee regels met `WRAPPED 2026` in `js/account.js`. Breng daarna een nieuwe versie uit.

## Vuurwerk bij het openen weghalen (vanaf 02-01-2027)

Het openingsscherm "Fijne feestdagen" stopt vanzelf na 1 januari 2027. Verwijder daarna `css/feestdagen.css`, `js/feestdagen.js` en de twee regels met `FEESTDAGEN 2026` in `index.html`. Breng daarna een nieuwe versie uit.
