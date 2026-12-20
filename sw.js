/* De Platenbak: offline werken.
   - De app zelf (index.html) komt meteen uit de opslag op je telefoon; op de achtergrond wordt de nieuwste versie opgehaald.
     Is die anders, dan krijgt de app een seintje en toont hij "Er is een nieuwe versie" met een knop Verversen.
   - Letters, Tailwind en Firebase worden bewaard zodat de app ook zonder internet opent.
   - Hoezen worden bewaard zodra je ze een keer gezien hebt (maximaal 600).
   - Je platen zelf bewaart Firebase op het apparaat; zoeken (iTunes, MusicBrainz) en Firestore gaan hier niet langs. */
const VERSIE = 'platenbak-1';
const APP = VERSIE + '-app';
const HOEZEN = 'platenbak-hoezen';
const MAX_HOEZEN = 600;
const VASTE_BESTANDEN = ['./', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
const BIBLIOTHEKEN = ['cdn.tailwindcss.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'www.gstatic.com'];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(APP)
            .then((cache) => Promise.all(VASTE_BESTANDEN.map((u) => cache.add(u).catch(() => null))))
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

async function haalApp(request) {
    const cache = await caches.open(APP);
    const bewaard = await cache.match(appSleutel());
    const vers = fetch(request, { cache: 'no-cache' }).then(async (antwoord) => {
        if (antwoord && antwoord.ok && antwoord.type === 'basic') {
            const nieuweTekst = await antwoord.clone().text();
            const oudeTekst = bewaard ? await bewaard.clone().text() : null;
            if (oudeTekst !== nieuweTekst) {
                await cache.put(appSleutel(), antwoord.clone());
                if (oudeTekst !== null) meldNieuweVersie();
            }
        }
        return antwoord;
    });
    if (bewaard) {
        vers.catch(() => null);
        return bewaard;
    }
    return vers;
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
        event.respondWith(haalApp(request).catch(() => caches.match(appSleutel())));
        return;
    }
    if (eigenSite) {
        if (url.pathname.endsWith('/sw.js')) return;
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
