// Draait elke nacht via GitHub Actions (zie .github/workflows/plato-aanbiedingen.yml).
// 1. Leest alle pagina's van https://www.platomania.nl/vinyl-aanbiedingen
// 2. Onthoudt per plaat sinds wanneer hij in de aanbieding staat (fs = "first seen")
// 3. Schrijft het resultaat naar Firestore: plato_offers/meta + plato_offers/part0, part1, ...
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { parseOffersPage } from './parse.mjs';

const LIST_URL = 'https://www.platomania.nl/vinyl-aanbiedingen';
const ITEMS_PER_PART = 2000;   // ruim onder de 1 MB per document
const MAX_PAGES = 60;

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function fetchPage(page) {
    const url = page === 1 ? LIST_URL : `${LIST_URL}?page=${page}`;
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            const res = await fetch(url, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (compatible; DePlatenbak/1.0; dagelijkse aanbiedingen-check)',
                    'Accept-Language': 'nl-NL,nl;q=0.9'
                }
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return await res.text();
        } catch (err) {
            console.warn(`Pagina ${page}, poging ${attempt} mislukt: ${err.message}`);
            if (attempt === 3) throw err;
            await sleep(3000 * attempt);
        }
    }
}

function todayInAmsterdam() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date());
}

async function scrapeAll() {
    const all = new Map();
    let lastPage = 1;
    let total = null;
    for (let page = 1; page <= Math.min(lastPage, MAX_PAGES); page++) {
        const html = await fetchPage(page);
        const result = parseOffersPage(html);
        if (page === 1) { total = result.total; }
        lastPage = Math.max(lastPage, result.lastPage);
        let added = 0;
        for (const o of result.offers) {
            if (!all.has(o.id)) { all.set(o.id, o); added++; }
        }
        console.log(`Pagina ${page}: ${result.offers.length} gevonden, ${added} nieuw in deze run`);
        if (result.offers.length === 0) break;
        await sleep(1500); // vriendelijk voor de server van Plato
    }
    return { offers: [...all.values()], total };
}

async function main() {
    const { offers, total } = await scrapeAll();
    console.log(`Totaal uitgelezen: ${offers.length} (Plato meldt ${total ?? 'onbekend'})`);

    if (total && offers.length < total * 0.9) {
        console.warn(`Let op: ${offers.length} van de ${total} aanbiedingen uitgelezen.`);
    }
    if (offers.length === 0) {
        throw new Error('Geen aanbiedingen gevonden. Is de opbouw van de Plato-pagina veranderd?');
    }

    if (process.argv.includes('--dry-run')) {
        console.log('Proefrun, niets opgeslagen. Eerste vijf:', offers.slice(0, 5));
        return;
    }

    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}');
    if (!serviceAccount.project_id) throw new Error('Secret FIREBASE_SERVICE_ACCOUNT ontbreekt of is ongeldig.');
    initializeApp({ credential: cert(serviceAccount) });
    const db = getFirestore();
    const col = db.collection('plato_offers');

    // Vorige stand ophalen om "sinds wanneer" te bewaren.
    const metaSnap = await col.doc('meta').get();
    const prevMeta = metaSnap.exists ? metaSnap.data() : null;
    const prevFirstSeen = new Map();
    if (prevMeta) {
        const prevParts = await Promise.all(
            Array.from({ length: prevMeta.parts || 0 }, (_, i) => col.doc(`part${i}`).get())
        );
        prevParts.forEach(s => (s.exists ? s.data().items || [] : []).forEach(it => prevFirstSeen.set(it.id, it.fs || '')));

        // Veiligheidsrem: als we ineens veel minder vinden, liever niets overschrijven.
        if (prevMeta.count >= 50 && offers.length < prevMeta.count * 0.4) {
            throw new Error(`Maar ${offers.length} aanbiedingen gevonden (gisteren ${prevMeta.count}). Niets overschreven.`);
        }
    }

    const today = todayInAmsterdam();
    const isFirstRun = !prevMeta;
    let newCount = 0;
    for (const o of offers) {
        if (prevFirstSeen.has(o.id)) {
            o.fs = prevFirstSeen.get(o.id);
        } else {
            // Bij de allereerste run is niets "nieuw": dat is het startpunt.
            o.fs = isFirstRun ? '' : today;
            if (!isFirstRun) newCount++;
        }
    }
    // Nieuwste eerst, daarna in de volgorde van Plato.
    offers.sort((x, y) => (y.fs || '').localeCompare(x.fs || ''));

    const parts = [];
    for (let i = 0; i < offers.length; i += ITEMS_PER_PART) parts.push(offers.slice(i, i + ITEMS_PER_PART));

    const batch = db.batch();
    parts.forEach((items, i) => batch.set(col.doc(`part${i}`), { items }));
    for (let i = parts.length; i < (prevMeta?.parts || 0); i++) batch.delete(col.doc(`part${i}`));
    batch.set(col.doc('meta'), {
        runDate: today,
        // Datum van de vorige run: de app toont nieuwe gebruikers alleen de platen van de laatste nacht.
        prevRunDate: !prevMeta ? today : (prevMeta.runDate === today ? (prevMeta.prevRunDate || today) : prevMeta.runDate),
        updatedAt: Date.now(),
        count: offers.length,
        newCount,
        parts: parts.length,
        source: LIST_URL
    });
    await batch.commit();
    console.log(`Opgeslagen: ${offers.length} aanbiedingen in ${parts.length} deel/delen, ${newCount} nieuw vandaag (${today}).`);
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
