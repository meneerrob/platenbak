// Zet in index.html achter elk eigen css- en js-bestand ?v= met een code die uit de inhoud is berekend.
// Draaien voor elke commit die iets in css/ of js/ wijzigt:  node scripts/versie.mjs
// Alleen controleren, zonder te wijzigen:                    node scripts/versie.mjs --controle
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const map = new URL('../', import.meta.url);
const index = new URL('index.html', map);
const html = readFileSync(index, 'utf8');
const gebruikt = new Set();

const nieuw = html.replace(/((?:src|href)=")((?:css|js)\/[^"?]+)(?:\?v=[0-9a-f]*)?"/g, (_, begin, bestand) => {
    gebruikt.add(bestand);
    const code = createHash('sha256').update(readFileSync(new URL(bestand, map))).digest('hex').slice(0, 10);
    return `${begin}${bestand}?v=${code}"`;
});

const vergeten = ['css', 'js']
    .flatMap((soort) => readdirSync(new URL(soort + '/', map)).map((naam) => `${soort}/${naam}`))
    .filter((bestand) => !gebruikt.has(bestand));
if (vergeten.length) {
    console.error('Staat niet in index.html: ' + vergeten.join(', '));
    process.exitCode = 1;
}

if (process.argv.includes('--controle')) {
    if (nieuw !== html) {
        console.error('De codes in index.html kloppen niet. Draai: node scripts/versie.mjs');
        process.exitCode = 1;
    }
} else if (nieuw !== html) {
    writeFileSync(index, nieuw);
    console.log('index.html bijgewerkt.');
} else {
    console.log('index.html klopte al.');
}
