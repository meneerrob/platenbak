/* De Platenbak: offline werken.
   - De app is index.html plus de bestanden in css/ en js/. In index.html staat achter elk bestand ?v= met een code
     die uit de inhoud is berekend (scripts/versie.mjs). Zo hoort bij elke index.html precies één set bestanden.
   - Een nieuwe versie wordt pas gebruikt als alle bestanden binnen zijn en kloppen. Tot die tijd blijft de bewaarde
     versie in gebruik, zodat oude en nieuwe bestanden nooit door elkaar lopen.
   - Letters, Tailwind en Firebase worden bewaard zodat de app ook zonder internet opent.
   - Hoezen worden bewaard zodra je ze een keer gezien hebt (maximaal 600).
   - Je platen zelf bewaart Firebase op het apparaat; zoeken (iTunes, MusicBrainz) en Firestore gaan hier niet langs. */
const VERSIE = 'platenbak-2'; // sw 2026-12-22e: app in losse bestanden
const APP = VERSIE + '-app';
const HOEZEN = 'platenbak-hoezen';
const MAX_HOEZEN = 600;
const VASTE_BESTANDEN = ['./manifest.webmanifest', './icon-192.png', './icon-512.png'];
const BIBLIOTHEKEN = ['cdn.tailwindcss.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'www.gstatic.com'];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(APP)
            .then((cache) => Promise.all(VASTE_BESTANDEN.map((u) => cache.add(u).catch(() => null))))
            // Lukt het bewaren van de app niet, dan blijft de vorige service worker met zijn bewaarde versie actief.
            .then(() => haalNieuwste())
            .then((nieuwste) => { if (!nieuwste.compleet) throw new Error('app niet compleet'); })
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((namen) => Promise.all(namen.filter((n) => n !== APP && n !== HOEZEN).map((n) => caches.delete(n))))
            .then(() => self.clients.claim())
    );
});

function appSleutel() {
    // Eén plek voor de app, wat er ook achter het adres staat (?deel=..., ?volg=...)
    return new Request(self.registration.scope);
}

async function meldNieuweVersie() {
    const ramen = await self.clients.matchAll({ type: 'window' });
    ramen.forEach((r) => r.postMessage({ type: 'nieuwe-versie' }));
}

// Adressen van de eigen css- en js-bestanden die in een index.html staan.
function onderdelenVan(html) {
    return [...html.matchAll(/(?:src|href)="((?:css|js)\/[^"?]+\?v=[0-9a-f]+)"/g)]
        .map((m) => new URL(m[1], self.registration.scope).href);
}

// Hoort deze inhoud bij de code in het adres? Vlak na een update kan GitHub nog even een oud bestand geven.
async function klopt(adres, antwoord) {
    const som = await crypto.subtle.digest('SHA-256', await antwoord.clone().arrayBuffer());
    const code = [...new Uint8Array(som)].map((b) => b.toString(16).padStart(2, '0')).join('');
    return code.startsWith(new URL(adres).searchParams.get('v'));
}

async function bewaarOnderdeel(cache, adres) {
    if (await cache.match(adres)) return;
    const antwoord = await fetch(adres, { cache: 'no-store' });
    if (!antwoord.ok || !(await klopt(adres, antwoord))) throw new Error('onderdeel klopt niet: ' + adres);
    await cache.put(adres, antwoord);
}

// Haalt de nieuwste index.html op (met ?nc=, zodat GitHub en Safari geen oude kopie geven) en daarna alles wat erbij hoort.
// Pas als dat compleet is, vervangt hij de bewaarde versie.
async function haalNieuwste() {
    const cache = await caches.open(APP);
    const antwoord = await fetch(self.registration.scope + '?nc=' + Date.now(), { cache: 'no-store' });
    if (!antwoord.ok || antwoord.type !== 'basic') throw new Error('geen goed antwoord');
    const html = await antwoord.clone().text();
    const bewaard = await cache.match(appSleutel());
    const oud = bewaard ? await bewaard.text() : null;
    const nodig = onderdelenVan(html);
    try {
        await Promise.all(nodig.map((adres) => bewaarOnderdeel(cache, adres)));
        if (oud !== html) {
            await cache.put(appSleutel(), antwoord.clone());
            // Opruimen, maar de vorige set nog laten staan: misschien is een venster die net aan het laden.
            const houden = new Set([...nodig, ...onderdelenVan(oud || '')]);
            const sleutels = await cache.keys();
            await Promise.all(sleutels
                .filter((k) => k.url.startsWith(self.registration.scope) && new URL(k.url).searchParams.has('v') && !houden.has(k.url))
                .map((k) => cache.delete(k)));
        }
        return { antwoord, compleet: true, nieuw: oud !== null && oud !== html };
    } catch (e) {
        return { antwoord, compleet: false, nieuw: false };
    }
}

// De app zelf: eerst van internet, zodat een nieuwe versie meteen zichtbaar is. Geen internet, niet compleet of
// trager dan 4 seconden: de bewaarde versie. Komt de nieuwe daarna alsnog binnen, dan krijgt de app een seintje.
async function haalApp() {
    const cache = await caches.open(APP);
    const bewaard = await cache.match(appSleutel());
    const nieuwste = haalNieuwste();
    if (!bewaard) return (await nieuwste).antwoord;
    let geleverd = false;
    const vers = nieuwste.then((n) => {
        if (geleverd && n.nieuw) meldNieuweVersie();
        return n.compleet ? n.antwoord : null;
    }).catch(() => null);
    const wacht = new Promise((klaar) => setTimeout(() => klaar(null), 4000));
    const eerst = await Promise.race([vers, wacht]);
    if (eerst) return eerst;
    geleverd = true;
    return bewaard;
}

// Een css- of js-bestand van de app: uit de opslag, anders van internet (en alleen bewaren als het klopt).
async function geefOnderdeel(request) {
    const cache = await caches.open(APP);
    const bewaard = await cache.match(request.url);
    if (bewaard) return bewaard;
    const antwoord = await fetch(request.url, { cache: 'no-store' });
    if (antwoord.ok && await klopt(request.url, antwoord)) await cache.put(request.url, antwoord.clone()).catch(() => null);
    return antwoord;
}

async function bewaarEnGeef(cacheNaam, request, snelUitOpslag) {
    const cache = await caches.open(cacheNaam);
    const bewaard = await cache.match(request);
    const vers = fetch(request).then((antwoord) => {
        if (antwoord && (antwoord.ok || antwoord.type === 'opaque')) cache.put(request, antwoord.clone()).catch(() => null);
        return antwoord;
    });
    if (bewaard) {
        if (!snelUitOpslag) vers.catch(() => null); // op de achtergrond bijwerken
        return bewaard;
    }
    return vers;
}

async function bewaarHoes(request) {
    const cache = await caches.open(HOEZEN);
    const bewaard = await cache.match(request);
    if (bewaard) return bewaard;
    const antwoord = await fetch(request);
    if (antwoord && (antwoord.ok || antwoord.type === 'opaque')) {
        await cache.put(request, antwoord.clone()).catch(() => null);
        const sleutels = await cache.keys();
        if (sleutels.length > MAX_HOEZEN) {
            await Promise.all(sleutels.slice(0, sleutels.length - MAX_HOEZEN).map((k) => cache.delete(k)));
        }
    }
    return antwoord;
}

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    const eigenSite = url.origin === self.location.origin;

    if (request.mode === 'navigate' && eigenSite) {
        event.respondWith(haalApp().catch(() => caches.match(appSleutel())));
        return;
    }
    if (eigenSite) {
        if (url.pathname.endsWith('/sw.js')) return;
        if (/\/(css|js)\//.test(url.pathname) && url.searchParams.has('v')) {
            event.respondWith(geefOnderdeel(request));
            return;
        }
        event.respondWith(bewaarEnGeef(APP, request, false));
        return;
    }
    if (BIBLIOTHEKEN.includes(url.hostname)) {
        // Firebase-bestanden hebben een vast versienummer in het adres: die hoeven nooit opnieuw.
        const vast = url.hostname === 'www.gstatic.com' || url.hostname === 'fonts.gstatic.com';
        event.respondWith(bewaarEnGeef(APP, request, vast));
        return;
    }
    if (request.destination === 'image') {
        event.respondWith(bewaarHoes(request).catch(() => caches.match(request)));
    }
    // Al het andere (Firestore, inloggen, zoeken) gaat gewoon naar internet.
});
