/* De Platenbak: Zoeken in iTunes en MusicBrainz, het voorbeeld en een plaat toevoegen. */

// =====================================================================
// ZOEKEN & ALBUMDATA OPHALEN VIA ITUNES (NL + US) EN MUSICBRAINZ
// =====================================================================
function fetchItunesJsonp(url) {
    return new Promise((resolve, reject) => {
        const callbackName = 'itunes_cb_' + Math.round(1000000 * Math.random());
        const script = document.createElement('script');
        const timeoutId = setTimeout(() => {
            cleanup();
            reject(new Error('iTunes API timeout'));
        }, 8000);

        function cleanup() {
            clearTimeout(timeoutId);
            delete window[callbackName];
            if (script.parentNode) script.parentNode.removeChild(script);
        }

        window[callbackName] = (data) => {
            cleanup();
            resolve(data);
        };

        const separator = url.includes('?') ? '&' : '?';
        script.src = `${url}${separator}callback=${callbackName}`;
        script.onerror = () => {
            cleanup();
            reject(new Error('JSONP script fout'));
        };
        document.body.appendChild(script);
    });
}

async function fetchItunesData(url) {
    try {
        const res = await fetch(url);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return await res.json();
    } catch (err) {
        return await fetchItunesJsonp(url);
    }
}

// Zoektekst gelijk maken: streepjes en vreemde tekens worden spaties ("Wu-Tang" = "Wu Tang").
function normalizeSearchTerm(text) {
    return String(text || '')
        .replace(/\s+[-–—]\s+/g, ' ')
        .replace(/[‐-―\-_/.,:;!?"“”()[\]{}]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}
function searchTokens(text) {
    return normalizeSearchTerm(text).toLowerCase().split(' ').filter(Boolean);
}
// Tekens die in een MusicBrainz-zoekopdracht (Lucene) iets betekenen, onschadelijk maken
function mbEscape(text) {
    return String(text).replace(/([+\-&|!(){}[\]^"~*?:\\/])/g, '\\$1');
}

async function searchMusicBrainzAlbums(query, nogActueel) {
    try {
        // Je weet niet waar de artiest ophoudt en de titel begint ("wu tang clan legendary weapons"),
        // dus we proberen alle splitsingen in één zoekopdracht, plus de hele tekst als titel.
        let mbQuery;
        if (query.includes(' - ')) {
            const [artPart, albPart] = query.split(' - ');
            mbQuery = `artist:(${mbEscape(normalizeSearchTerm(artPart))}) AND releasegroup:(${mbEscape(normalizeSearchTerm(albPart))})`;
        } else {
            const words = normalizeSearchTerm(query).split(' ').filter(Boolean).map(mbEscape);
            const delen = [`releasegroup:(${words.join(' ')})`];
            for (let k = 1; k < words.length && k <= 4; k++) {
                // Eerst artiest, dan titel ("wu tang chamber music")
                delen.push(`(artist:(${words.slice(0, k).join(' ')}) AND releasegroup:(${words.slice(k).join(' ')}))`);
                // Eerst titel, dan artiest ("chamber music wu tang")
                const n = words.length - k;
                delen.push(`(releasegroup:(${words.slice(0, n).join(' ')}) AND artist:(${words.slice(n).join(' ')}))`);
            }
            mbQuery = delen.join(' OR ');
        }
        const encoded = encodeURIComponent(mbQuery);
        const url = `https://musicbrainz.org/ws/2/release-group/?query=${encoded}&type=album&fmt=json&limit=25`;
        // MusicBrainz weigert zoekopdrachten vaak even met "503 busy" als het druk is.
        // Dan na een korte pauze nog een paar keer proberen (samen hooguit ~15 seconden; de iTunes-
        // resultaten staan dan al in beeld), anders vallen albums als Legendary Weapons weg.
        const PAUZES = [0, 1000, 1500, 2000, 3000, 3500, 4000];
        let res = null;
        for (let poging = 0; poging < PAUZES.length; poging++) {
            if (PAUZES[poging]) await new Promise(r => setTimeout(r, PAUZES[poging]));
            if (nogActueel && !nogActueel()) return [];
            res = await fetch(url, { headers: { 'Accept': 'application/json' } });
            if (res.ok || (res.status !== 503 && res.status !== 429)) break;
        }
        if (!res || !res.ok) { const leeg = []; leeg.mbDruk = true; return leeg; }
        const data = await res.json();
        const groups = Array.isArray(data['release-groups']) ? data['release-groups'] : [];

        return groups
            // Verzamelalbums, soundtracks en live-platen mogen erin (zoals Wu-Tang "Chamber Music");
            // alleen gesproken woord en interviews vallen weg.
            .filter(rg => !(rg['secondary-types'] || []).some(t => ['Interview', 'Audiobook', 'Audio drama', 'Spokenword'].includes(t)))
            .map(rg => {
                const artistCredit = Array.isArray(rg['artist-credit'])
                    ? rg['artist-credit'].map(ac => ac.name || (ac.artist && ac.artist.name) || '').join(', ')
                    : 'Onbekende artiest';
                const primaryTag = Array.isArray(rg.tags) && rg.tags.length > 0
                    ? rg.tags.sort((a, b) => (b.count || 0) - (a.count || 0))[0].name
                    : '';
                const formattedGenre = primaryTag
                    ? primaryTag.charAt(0).toUpperCase() + primaryTag.slice(1)
                    : '';

                return {
                    source: 'musicbrainz',
                    mbid: rg.id,
                    collectionId: 'mb-' + rg.id,
                    artistName: artistCredit || 'Onbekende artiest',
                    collectionName: rg.title || 'Onbekend album',
                    artworkUrl100: `https://coverartarchive.org/release-group/${rg.id}/front-500`,
                    releaseDate: rg['first-release-date'] || '',
                    primaryGenreName: formattedGenre,
                    trackCount: 0,
                    collectionExplicitness: 'notExplicit',
                    relevanceScore: rg.score || 50
                };
            });
    } catch (err) {
        console.warn('MusicBrainz zoekopdracht overgeslagen:', err);
        const leeg = []; leeg.mbDruk = true; return leeg;
    }
}

document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-zoek-opnieuw]')) return;
    const body = document.getElementById('search-results-body');
    if (body && body.dataset.zoekterm) searchAlbums(body.dataset.zoekterm);
});

let huidigeZoekId = 0;

// Toevoegscherm zonder zoekopdracht: korte uitleg in plaats van resultaten
function toonToevoegUitleg() {
    huidigeZoekId++;
    lastApiSearchResults = [];
    const body = document.getElementById('search-results-body');
    document.getElementById('search-query-label').textContent = 'Nieuwe plaat voor je bak of verlanglijst';
    body.dataset.zoekterm = '';
    body.dataset.lijstLeeg = '';
    body.innerHTML = `
                <div class="text-center py-10 px-4">
                    <p class="font-serif text-lg font-bold text-ink mb-1">Welke plaat wil je toevoegen?</p>
                    <p class="text-sm text-walnut">Typ een artiest of album. De resultaten verschijnen tijdens het typen.</p>
                </div>`;
}

// opties.live: zoeken tijdens het typen. iTunes meteen, MusicBrainz pas als je even niet typt
// (MusicBrainz staat maar één vraag per seconde toe). De vorige resultaten blijven staan tot de nieuwe er zijn.
async function searchAlbums(query, opties = {}) {
    const modal = document.getElementById('search-modal');
    const label = document.getElementById('search-query-label');
    const body = document.getElementById('search-results-body');
    const toevoegVeld = document.getElementById('add-search-input');
    const live = Boolean(opties.live);

    modal.classList.remove('hidden');
    if (toevoegVeld && !live && toevoegVeld.value.trim() !== query) {
        toevoegVeld.value = query;
        const wis = document.getElementById('clear-add-search-btn');
        if (wis) wis.classList.toggle('hidden', !query);
    }
    label.textContent = `Resultaten voor "${query}" uit iTunes en MusicBrainz`;
    if (!(live && body.querySelector('[data-action="preview-result"]'))) body.innerHTML = `
                <div class="py-12 flex flex-col items-center justify-center text-walnut">
                    <div class="w-12 h-12 rounded-full bg-vinyl flex items-center justify-center animate-spin-slow mb-3 border-2 border-mustard">
                        <div class="w-3.5 h-3.5 rounded-full bg-burnt"></div>
                    </div>
                    <p class="text-sm font-medium">Even graven in iTunes &amp; de MusicBrainz vinyl-archieven...</p>
                </div>
            `;

    try {
        const normalizedSearch = normalizeSearchTerm(query);
        const encodedQuery = encodeURIComponent(normalizedSearch);

        // MusicBrainz is vaak traag of druk. Daarom niet erop wachten: eerst de iTunes-resultaten tonen,
        // MusicBrainz komt erbij zodra het antwoordt (de app probeert het daar een paar keer).
        const zoekId = ++huidigeZoekId;
        const nogActueel = () => zoekId === huidigeZoekId && !modal.classList.contains('hidden');
        const mbPromise = live
            ? new Promise(r => setTimeout(r, 900)).then(() => nogActueel() ? searchMusicBrainzAlbums(query, nogActueel) : [])
            : searchMusicBrainzAlbums(query, nogActueel);
        const [itunesAlbumNL, itunesSongNL, itunesAlbumUS] = await Promise.all([
            fetchItunesData(`https://itunes.apple.com/search?term=${encodedQuery}&country=NL&entity=album&limit=20`).catch(() => ({ results: [] })),
            fetchItunesData(`https://itunes.apple.com/search?term=${encodedQuery}&country=NL&entity=song&limit=20`).catch(() => ({ results: [] })),
            fetchItunesData(`https://itunes.apple.com/search?term=${encodedQuery}&country=US&entity=album&limit=15`).catch(() => ({ results: [] }))
        ]);
        if (zoekId !== huidigeZoekId) return;

        const albumsFromSongs = [];
        const seenSongColIds = new Set();
        (Array.isArray(itunesSongNL.results) ? itunesSongNL.results : []).forEach(song => {
            if (song.collectionId && song.collectionName && !seenSongColIds.has(song.collectionId)) {
                seenSongColIds.add(song.collectionId);
                albumsFromSongs.push({
                    wrapperType: 'collection',
                    collectionId: song.collectionId,
                    artistName: song.artistName,
                    collectionName: song.collectionName,
                    artworkUrl100: song.artworkUrl100,
                    releaseDate: song.releaseDate,
                    primaryGenreName: song.primaryGenreName,
                    trackCount: song.trackCount || 0,
                    collectionExplicitness: song.collectionExplicitness || 'notExplicit',
                    source: 'itunes'
                });
            }
        });

        let itunesItems = [
            ...(Array.isArray(itunesAlbumNL.results) ? itunesAlbumNL.results : []),
            ...albumsFromSongs,
            ...(Array.isArray(itunesAlbumUS.results) ? itunesAlbumUS.results : [])
        ].map(item => ({ ...item, source: 'itunes' }));

        // iTunes vindt alleen albums waar ELK woord in voorkomt. Staat de artiest er anders in
        // (bijv. "Wu-Tang" in plaats van "Wu-Tang Clan"), dan vindt "wu tang clan chamber music" niets.
        // Geen enkel resultaat met alle woorden? Probeer dan nog eens met telkens één woord minder.
        const alleWoorden = searchTokens(normalizedSearch);
        const heeftAlles = (item) => {
            const hooiberg = searchTokens(`${item.artistName} ${item.collectionName}`).join(' ');
            return alleWoorden.every(w => hooiberg.includes(w));
        };
        if (alleWoorden.length >= 3 && !itunesItems.some(heeftAlles)) {
            const varianten = alleWoorden
                .map((_, i) => alleWoorden.filter((__, j) => j !== i).join(' '))
                .slice(0, 5);
            const extra = await Promise.all(varianten.map(v =>
                fetchItunesData(`https://itunes.apple.com/search?term=${encodeURIComponent(v)}&country=NL&entity=album&limit=10`).catch(() => ({ results: [] }))
            ));
            extra.forEach(data => {
                (Array.isArray(data.results) ? data.results : []).forEach(item => itunesItems.push({ ...item, source: 'itunes' }));
            });
        }

        const toon = (mbResults, mbBezig) => {
        const combinedRaw = [...itunesItems, ...mbResults];

        const dedupedMap = new Map();
        combinedRaw.forEach(item => {
            const normArtist = (item.artistName || '').toLowerCase().trim();
            const normAlbum = (item.collectionName || '').toLowerCase().trim();
            if (!normArtist || !normAlbum) return;

            const key = item.source === 'itunes'
                ? `itunes|${normArtist}|${normAlbum}|${item.trackCount || 0}`
                : `mb|${normArtist}|${normAlbum}`;

            const generalKey = `any|${normArtist}|${normAlbum}`;
            if (item.source === 'musicbrainz' && dedupedMap.has(generalKey)) {
                return;
            }

            const existing = dedupedMap.get(key);
            const isExplicit = item.collectionExplicitness === 'explicit' || item.contentAdvisoryRating === 'Explicit';
            if (!existing) {
                dedupedMap.set(key, item);
                dedupedMap.set(generalKey, item);
            } else if (isExplicit && !(existing.collectionExplicitness === 'explicit' || existing.contentAdvisoryRating === 'Explicit')) {
                dedupedMap.set(key, item);
            }
        });

        const queryTokens = searchTokens(normalizedSearch);
        const uniqueResults = [];
        const seenRefs = new Set();
        dedupedMap.forEach((val, k) => {
            if (!k.startsWith('any|') && !seenRefs.has(val)) {
                seenRefs.add(val);
                uniqueResults.push(val);
            }
        });

        uniqueResults.sort((a, b) => {
            const hayA = searchTokens(`${a.artistName} ${a.collectionName}`).join(' ');
            const hayB = searchTokens(`${b.artistName} ${b.collectionName}`).join(' ');
            // Bijzaken (instrumentaal, karaoke, tribute) zakken, tenzij je erom vroeg
            const bijzaak = (hay) => /\b(instrumental|instrumentals|karaoke|tribute|acapella|a cappella)\b/.test(hay) && !/\b(instrumental|karaoke|tribute|acapella|cappella)\b/.test(queryTokens.join(' '));
            if (bijzaak(hayA) !== bijzaak(hayB)) return bijzaak(hayA) ? 1 : -1;
            const matchesA = queryTokens.filter(t => hayA.includes(t)).length;
            const matchesB = queryTokens.filter(t => hayB.includes(t)).length;
            if (matchesB !== matchesA) return matchesB - matchesA;
            // Gelijkspel: een album waarvan de titel precies in je zoektekst staat gaat voor
            const zoek = queryTokens.join(' ');
            const titelA = searchTokens(a.collectionName).join(' ');
            const titelB = searchTokens(b.collectionName).join(' ');
            const titelInA = titelA && zoek.includes(titelA);
            const titelInB = titelB && zoek.includes(titelB);
            if (titelInA !== titelInB) return titelInA ? -1 : 1;
            return (a.collectionName || '').length - (b.collectionName || '').length;
        });

        lastApiSearchResults = uniqueResults.slice(0, 25);

        const mbNotitie = mbBezig ? `
                    <div class="mt-3 p-3 rounded-xl bg-cardboard/60 border border-walnut/15 text-sm text-walnut flex items-center gap-2.5" aria-live="polite">
                        <span class="w-4 h-4 rounded-full border-2 border-walnut/30 border-t-burnt animate-spin shrink-0" aria-hidden="true"></span>
                        <span>Nog aan het zoeken in MusicBrainz (verzamelalbums, oudere platen)…</span>
                    </div>` : mbResults.mbDruk ? `
                    <div class="mt-3 p-3 rounded-xl bg-cardboard border border-walnut/20 text-sm text-ink flex flex-wrap items-center justify-between gap-2">
                        <span>MusicBrainz was even te druk, dus sommige platen (zoals verzamelalbums) ontbreken misschien.</span>
                        <button type="button" data-zoek-opnieuw class="min-h-[44px] px-3 rounded-xl bg-walnut hover:bg-ink text-paper text-sm font-semibold transition cursor-pointer">Opnieuw zoeken</button>
                    </div>` : '';

        body.dataset.lijstLeeg = lastApiSearchResults.length === 0 ? '1' : '';
        if (lastApiSearchResults.length === 0 && mbBezig) {
            body.innerHTML = `
                        <div class="py-12 flex flex-col items-center justify-center text-walnut">
                            <div class="w-12 h-12 rounded-full bg-vinyl flex items-center justify-center animate-spin-slow mb-3 border-2 border-mustard">
                                <div class="w-3.5 h-3.5 rounded-full bg-burnt"></div>
                            </div>
                            <p class="text-sm font-medium">Niets in iTunes, nu nog zoeken in MusicBrainz…</p>
                        </div>`;
            return;
        }
        if (lastApiSearchResults.length === 0) {
            body.innerHTML = `
                        <div class="text-center py-10 px-4">
                            <p class="font-serif text-lg font-bold text-ink mb-1">Geen albums gevonden</p>
                            <p class="text-sm text-walnut">Probeer een andere zoekterm of voeg de LP handmatig toe via de knop hieronder.</p>
                        </div>
                        ${mbNotitie}
                    `;
            body.dataset.zoekterm = query;
            return;
        }

        body.innerHTML = lastApiSearchResults.map((item, idx) => {
            const rawArt = item.source === 'musicbrainz'
                ? item.artworkUrl100
                : (item.artworkUrl100 ? item.artworkUrl100.replace('100x100bb', '600x600bb') : FALLBACK_COVER);
            const safeArt = escapeHtml(sanitizeImageUrl(rawArt));
            const alreadyInList = state.records.some(r => String(r.collectionId) === String(item.collectionId));
            const safeArtist = escapeHtml(item.artistName || 'Onbekende artiest');
            const safeAlbum = escapeHtml(item.collectionName || 'Onbekend album');
            const releaseYear = extractYear(item.releaseDate);
            const genre = escapeHtml(item.primaryGenreName || '');
            const isExplicit = item.collectionExplicitness === 'explicit' || item.contentAdvisoryRating === 'Explicit';
            const sourceBadge = item.source === 'musicbrainz' ? 'MusicBrainz' : 'iTunes';

            return `
                        <div data-action="preview-result" data-idx="${idx}" role="button" tabindex="0" title="Klik om albumdetails &amp; tracklist te bekijken" class="w-full shrink-0 flex items-center gap-2.5 sm:gap-3.5 p-2.5 sm:p-3 bg-cardboard/60 hover:bg-cardboard border border-walnut/20 rounded-2xl transition min-w-0 focus:outline-none focus:ring-2 focus:ring-burnt">
                            <div class="relative w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden shadow-sm shrink-0 bg-vinyl/10">
                                <img 
                                    src="${safeArt}" 
                                    alt="${safeAlbum}" 
                                    onerror="this.onerror=null;this.src=FALLBACK_COVER"
                                    class="w-full h-full object-contain"
                                >
                                ${isExplicit ? `
                                    <span class="absolute bottom-1 right-1 bg-vinyl/90 text-cream font-mono text-[9px] font-bold px-1 rounded">E</span>
                                ` : ''}
                            </div>
                            <div class="flex-1 min-w-0">
                                <p class="text-xs sm:text-sm font-bold text-walnut truncate">${safeArtist}</p>
                                <h4 class="font-serif font-normal text-ink text-sm sm:text-base leading-snug break-words mt-0.5 hover:text-burnt transition">${safeAlbum}</h4>
                                <div class="flex flex-wrap items-center gap-1.5 mt-1.5 text-[11px] font-mono text-walnut/85">
                                    ${releaseYear ? `<span class="bg-paper px-1.5 py-0.5 rounded border border-walnut/15 font-bold">${escapeHtml(releaseYear)}</span>` : ''}
                                    ${genre ? `<span class="bg-paper px-1.5 py-0.5 rounded border border-walnut/15 truncate max-w-[110px]">${genre}</span>` : ''}
                                    <span>${item.trackCount ? item.trackCount + ' nummers' : sourceBadge}</span>
                                    <span class="text-burnt font-semibold underline decoration-burnt/40">Bekijk</span>
                                </div>
                            </div>
                            <button 
                                type="button"
                                data-action="add-result" data-idx="${idx}"
                                ${alreadyInList ? 'disabled' : ''}
                                class="px-2.5 sm:px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 transition cursor-pointer ${
                            alreadyInList
                                ? 'bg-olive/20 text-olive border border-olive/30 cursor-default'
                                : 'bg-burnt hover:bg-burnt-hover text-paper shadow-sm'
                        }"
                            >
                                ${alreadyInList ? '✓ In bak' : '+ Toevoegen'}
                            </button>
                        </div>
                    `;
        }).join('') + mbNotitie;
        body.dataset.zoekterm = query;
        };

        toon([], true);
        const mbResults = await mbPromise;
        // Alleen bijwerken als je nog naar dezelfde lijst kijkt (niet na een nieuwe zoekopdracht of in een voorbeeld)
        if (zoekId !== huidigeZoekId || modal.classList.contains('hidden')) return;
        if (body.querySelector('[data-action="preview-result"]') || body.dataset.lijstLeeg === '1') toon(mbResults, false);
    } catch (error) {
        console.error('Zoekfout:', error);
        if (live && body.querySelector('[data-action="preview-result"]')) return;
        body.innerHTML = `
                    <div class="text-center py-10 px-4">
                        <p class="font-serif text-lg font-bold text-burnt mb-1">Verbinding met database mislukt</p>
                        <p class="text-sm text-walnut mb-3">Controleer je internetverbinding of voeg het album handmatig toe.</p>
                    </div>
                `;
    }
}

async function fetchSearchResultDetails(item) {
    let tracks = [];
    let totalDurationMs = 0;
    let copyright = item.copyright || '';
    let releaseDate = item.releaseDate || '';
    let genre = item.primaryGenreName || '';

    if (item.source === 'musicbrainz' && item.mbid) {
        try {
            const rgRes = await fetch(`https://musicbrainz.org/ws/2/release-group/${item.mbid}?inc=releases&fmt=json`, {
                headers: { 'Accept': 'application/json' }
            });
            if (rgRes.ok) {
                const rgData = await rgRes.json();
                if (!releaseDate && rgData['first-release-date']) {
                    releaseDate = rgData['first-release-date'];
                }
                const releases = Array.isArray(rgData.releases) ? rgData.releases : [];
                const official = releases.find(r => r.status === 'Official') || releases[0];
                if (official && official.id) {
                    const relRes = await fetch(`https://musicbrainz.org/ws/2/release/${official.id}?inc=recordings+labels&fmt=json`, {
                        headers: { 'Accept': 'application/json' }
                    });
                    if (relRes.ok) {
                        const relData = await relRes.json();
                        if (Array.isArray(relData['label-info']) && relData['label-info'][0]?.label?.name) {
                            copyright = relData['label-info'][0].label.name;
                        }
                        const mediaList = Array.isArray(relData.media) ? relData.media : [];
                        mediaList.forEach(m => {
                            (m.tracks || []).forEach(t => {
                                const ms = Number(t.length) || 0;
                                totalDurationMs += ms;
                                tracks.push({
                                    title: t.title || 'Onbekend nummer',
                                    duration: formatDuration(ms),
                                    durationMs: ms,
                                    previewUrl: ''
                                });
                            });
                        });
                    }
                }
            }
        } catch (mbErr) {
            console.warn('Kon MusicBrainz tracklist niet ophalen:', mbErr);
        }
    } else if (item.collectionId) {
        try {
            const lookupUrl = `https://itunes.apple.com/lookup?id=${item.collectionId}&entity=song`;
            const data = await fetchItunesData(lookupUrl);
            if (Array.isArray(data.results)) {
                const collectionInfo = data.results.find(entry => entry.wrapperType === 'collection');
                if (collectionInfo) {
                    if (collectionInfo.copyright) copyright = collectionInfo.copyright;
                    if (!releaseDate && collectionInfo.releaseDate) releaseDate = collectionInfo.releaseDate;
                    if (!genre && collectionInfo.primaryGenreName) genre = collectionInfo.primaryGenreName;
                }

                const songEntries = data.results
                    .filter(entry => entry.wrapperType === 'track' && entry.trackName)
                    .sort((a, b) => (a.discNumber - b.discNumber) || (a.trackNumber - b.trackNumber));

                tracks = songEntries.map(t => {
                    const ms = Number(t.trackTimeMillis) || 0;
                    totalDurationMs += ms;
                    return {
                        title: t.trackName,
                        duration: formatDuration(ms),
                        durationMs: ms,
                        previewUrl: sanitizeAudioUrl(t.previewUrl || '')
                    };
                });
            }
        } catch (err) {
            console.warn('Kon tracklist niet ophalen:', err);
        }
    }

    const rawArt = item.source === 'musicbrainz'
        ? item.artworkUrl100
        : (item.artworkUrl100 ? item.artworkUrl100.replace('100x100bb', '600x600bb') : FALLBACK_COVER);
    const safeArtwork = sanitizeImageUrl(rawArt);

    const isExplicit = item.collectionExplicitness === 'explicit' || item.contentAdvisoryRating === 'Explicit';
    if (item.source !== 'musicbrainz') rememberItunesTracks(item.collectionId, tracks);

    return {
        collectionId: item.collectionId,
        artist: item.artistName || 'Onbekende artiest',
        album: item.collectionName || 'Onbekend album',
        artwork: safeArtwork,
        releaseDate: releaseDate,
        releaseYear: extractYear(releaseDate),
        genre: genre,
        copyright: copyright,
        note: '',
        totalDurationMs: totalDurationMs,
        explicit: isExplicit,
        tracks: tracks
    };
}

let voorbeeldVanuit = null; // record-id als het voorbeeld uit "Meer van deze artiest" komt

async function previewSearchResult(resultIndex, vanuitId = null) {
    voorbeeldVanuit = vanuitId;
    const item = lastApiSearchResults[resultIndex];
    if (!item) return;

    const existing = state.records.find(r => String(r.collectionId) === String(item.collectionId));
    if (existing) {
        document.getElementById('search-modal').classList.add('hidden');
        openDetailModal(existing.id);
        return;
    }

    const modal = document.getElementById('detail-modal');
    const body = document.getElementById('detail-modal-body');
    const headerActions = document.getElementById('detail-header-actions');
    state.activeDetailRecordId = null;
    if (headerActions) headerActions.classList.add('hidden');

    body.innerHTML = `
                <div class="py-12 flex flex-col items-center justify-center text-walnut">
                    <div class="w-12 h-12 rounded-full bg-vinyl flex items-center justify-center animate-spin-slow mb-3 border-2 border-mustard">
                        <div class="w-3.5 h-3.5 rounded-full bg-burnt"></div>
                    </div>
                    <p class="text-sm font-medium">Albumgegevens &amp; tracklist ophalen...</p>
                </div>
            `;
    modal.classList.remove('hidden');
    body.scrollTop = 0;

    const details = await fetchSearchResultDetails(item);
    item._cachedDetails = details;

    const safeArtist = escapeHtml(details.artist);
    const safeAlbum = escapeHtml(details.album);
    const safeArtwork = escapeHtml(sanitizeImageUrl(details.artwork));
    const fullDate = formatFullReleaseDate(details.releaseDate, details.releaseYear);
    const genre = escapeHtml(details.genre || 'Onbekend genre');
    const copyright = escapeHtml(details.copyright || '');
    const tracks = Array.isArray(details.tracks) ? details.tracks : [];
    const totalDurationStr = formatTotalDuration(details.totalDurationMs, tracks);
    const lpFormat = estimateLpFormat(details.totalDurationMs, tracks.length);
    const previewScopeId = `search-preview-${resultIndex}`;
    const hasAnyPreview = tracks.some(t => Boolean(sanitizeAudioUrl(t.previewUrl || '')));

    const tracksHtml = tracks.length > 0
        ? tracks.map((t, idx) => {
            const safeTrackPreview = sanitizeAudioUrl(t.previewUrl || '');
            const hasPreview = Boolean(safeTrackPreview);
            const isPlaying = state.playingRecordId === previewScopeId && state.playingTrackIndex === idx && !previewAudio.paused;

            return `
                        <div data-track-row data-track-scope="${previewScopeId}" data-track-index="${idx}" class="flex items-center justify-between gap-3 py-2 px-3 rounded-xl hover:bg-cardboard/80 transition ${isPlaying ? 'bg-burnt/10' : ''}">
                            <div class="flex items-center gap-3 min-w-0">
                                <span class="font-mono text-xs text-walnut/60 w-5 text-right shrink-0">${idx + 1}.</span>
                                ${hasPreview ? `
                                    <button 
                                        data-track-btn
                                        type="button"
                                        data-action="toggle-track" data-scope="${previewScopeId}" data-idx="${idx}" data-url="${escapeHtml(safeTrackPreview)}"
                                        title="${isPlaying ? 'Pauzeer preview' : 'Beluister 30-sec preview'}"
                                        class="w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer ${
                                    isPlaying
                                        ? 'bg-burnt text-paper animate-pulse'
                                        : 'bg-paper border border-walnut/25 text-walnut hover:bg-burnt hover:text-paper'
                                }"
                                    >
                                        ${isPlaying
                                    ? '<svg class="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>'
                                    : '<svg class="w-3.5 h-3.5 ml-0.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>'
                                }
                                    </button>
                                ` : ''}
                                <span data-track-title class="text-sm truncate ${isPlaying ? 'font-bold text-burnt' : 'text-ink'}">${escapeHtml(t.title)}</span>
                            </div>
                            <span class="font-mono text-xs text-walnut/70 shrink-0">${escapeHtml(t.duration || formatDuration(t.durationMs))}</span>
                        </div>
                    `;
        }).join('')
        : `<p class="text-sm text-walnut/75 italic py-4 text-center">Geen tracklist beschikbaar voor deze uitgave.</p>`;

    body.innerHTML = `
                <div class="detail-layout">
                    <div class="detail-cover">
                        <div class="relative aspect-square rounded-2xl overflow-hidden shadow-lg bg-vinyl">
                            <img 
                                src="${safeArtwork}" 
                                alt="${safeAlbum}" 
                                onerror="this.onerror=null;this.src=FALLBACK_COVER"
                                class="w-full h-full object-contain"
                            >
                            <div class="sleeve-wear absolute inset-0"></div>
                        </div>
                    </div>

                    <div class="detail-head">
                        <p class="text-base sm:text-lg font-bold text-ink">${safeArtist}</p>
                        <h3 class="font-serif text-xl sm:text-2xl font-normal text-walnut leading-tight">${safeAlbum}</h3>
                        <div class="detail-badges flex flex-wrap items-center gap-2 mt-2">
                            <span class="font-mono text-xs uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-mustard/25 text-ink font-bold">
                                ${genre}
                            </span>
                            ${lpFormat ? `
                                <span class="font-mono text-xs uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-vinyl text-cream font-bold">
                                    ${escapeHtml(lpFormat)}
                                </span>
                            ` : ''}
                            <span class="font-mono text-xs uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-cardboard border border-walnut/20 text-walnut font-bold">
                                Voorbeeld
                            </span>
                        </div>
                    </div>

                    <div class="detail-actions flex flex-col gap-2">
                            ${!cloudState.sharedViewUid ? `
                                <button 
                                    type="button"
                                    data-action="confirm-add-preview" data-idx="${resultIndex}"
                                    class="w-full py-2.5 px-4 rounded-xl text-sm font-bold bg-burnt text-paper hover:bg-burnt-hover transition shadow-sm cursor-pointer"
                                >
                                    + Toevoegen aan platenbak
                                </button>
                            ` : ''}
                            <button 
                                type="button"
                                data-action="back-to-results"
                                class="w-full py-2 px-4 rounded-xl text-xs font-semibold text-walnut hover:bg-walnut/10 border border-walnut/25 transition cursor-pointer"
                            >
                                &larr; ${vanuitId ? 'Terug' : 'Terug naar zoekresultaten'}
                            </button>
                        </div>

                    <div class="detail-info">
                        <div class="p-3 rounded-2xl bg-cardboard/70 border border-walnut/15 grid grid-cols-2 gap-2.5 text-xs">
                            <div>
                                <span class="block font-mono text-[10px] uppercase tracking-wider text-walnut/70">Release</span>
                                <span class="font-semibold text-ink">${escapeHtml(fullDate || 'Onbekend')}</span>
                            </div>
                            <div>
                                <span class="block font-mono text-[10px] uppercase tracking-wider text-walnut/70">Speelduur</span>
                                <span class="font-semibold text-ink">${escapeHtml(totalDurationStr || 'Onbekend')}</span>
                            </div>
                            ${copyright ? `
                                <div class="col-span-2 pt-1.5 border-t border-walnut/10">
                                    <span class="block font-mono text-[10px] uppercase tracking-wider text-walnut/70">Label / Uitgave</span>
                                    <span class="font-medium text-walnut text-[11px]">${copyright}</span>
                                </div>
                            ` : ''}
                        </div>

                        <div class="mt-4 pt-3 border-t border-walnut/20">
                            <div class="flex items-center justify-between mb-2">
                                <span class="font-mono text-xs font-bold uppercase tracking-wider text-walnut">
                                    Tracklist (${tracks.length})
                                </span>
                                ${hasAnyPreview ? `
                                    <span class="text-[11px] text-walnut/70">Klik op ▶ voor 30s preview</span>
                                ` : ''}
                            </div>
                            <div class="divide-y divide-walnut/10 bg-cardboard/40 rounded-2xl p-1.5">
                                ${tracksHtml}
                            </div>
                        </div>
                    </div>
                </div>
            `;
    maakHoesScherp(body.querySelector('.detail-cover img'));
}

function backToSearchResults() {
    if (voorbeeldVanuit && state.records.some(r => r.id === voorbeeldVanuit)) {
        openDetailBovenaan(voorbeeldVanuit);
        return;
    }
    stopAudioPreview();
    document.getElementById('detail-modal').classList.add('hidden');
    document.getElementById('search-modal').classList.remove('hidden');
}

async function confirmAddFromPreview(resultIndex, btnElement) {
    await addAlbumFromSearchIndex(resultIndex, btnElement, true);
}

// De hoes die hoort bij een toevoegknop: in de zoekresultaten, het voorbeeld, Plato of "Meer van deze artiest".
function hoesBijKnop(knop) {
    if (!knop) return null;
    const kaart = knop.closest('[data-hoes-kaart], [data-action="preview-result"]');
    return kaart ? kaart.querySelector('img') : document.querySelector('#detail-modal-body .detail-cover img');
}

// Zet een nieuwe plaat bij Gezocht. De hoes vliegt naar de tab en bij de landing gaat de teller omhoog.
// `sluit` maakt de vensters dicht, nadat de beginplek van de hoes is gemeten.
async function zetInBakMetVlucht(record, hoesImg, sluit) {
    const van = hoesImg && isElementVisible(hoesImg) ? hoesImg.getBoundingClientRect() : null;
    const src = hoesImg ? (hoesImg.currentSrc || hoesImg.src) : '';
    const uitMeerRij = Boolean(hoesImg && hoesImg.closest('#meer-van-artiest'));
    const actief = document.activeElement;
    if (actief && /^(INPUT|TEXTAREA)$/.test(actief.tagName)) actief.blur();
    if (sluit) sluit();

    state.records.unshift(record);
    const opslaan = saveRecords();
    render();
    vliegNaarGezocht(src, van);
    const open = state.records.find(r => r.id === state.activeDetailRecordId);
    if (open) renderMeerVanArtiest(open);
    // In "Meer van deze artiest" zie je het vinkje al; een melding zou daar over de knoppen vallen.
    if (!uitMeerRij) showToast(`"${record.album}" staat bij Gezocht.`, 'success', {
        actionLabel: 'Bekijk',
        undoCallback: () => {
            closePlatoModal();
            document.getElementById('search-modal').classList.add('hidden');
            openDetailModal(record.id);
        }
    });
    await opslaan;
}

function vliegNaarGezocht(src, van) {
    const tab = document.querySelector('.status-tab[data-status="wanted"]');
    if (!src || !van || !tab || !canAnimateCover()) return;
    // Tijdens typen is de tabbalk op de telefoon weggeschoven: zet hem direct terug, anders meten we de verkeerde plek.
    const balk = tab.parentElement;
    if (document.body.classList.contains('typt')) {
        balk.style.transition = 'none';
        document.body.classList.remove('typt');
        void balk.offsetWidth;
        balk.style.transition = '';
    }
    const doel = tab.getBoundingClientRect();
    const eind = 26; // grootte van de hoes bij de landing
    const dx = doel.left + doel.width / 2 - eind / 2 - van.left;
    // Op de computer kan de tab boven beeld staan: dan vliegt de hoes net het scherm uit.
    const dy = Math.max(-80, doel.top + doel.height / 2 - eind / 2) - van.top;
    const schaal = eind / van.width;

    const kopie = document.createElement('img');
    kopie.src = src;
    kopie.alt = '';
    kopie.setAttribute('aria-hidden', 'true');
    kopie.className = 'cover-flight';
    kopie.style.cssText = `position:fixed;z-index:60;margin:0;max-width:none;object-fit:cover;border-radius:12px;box-shadow:0 12px 30px rgba(0,0,0,.35);left:${van.left}px;top:${van.top}px;width:${van.width}px;height:${van.height}px`;
    document.body.appendChild(kopie);

    // De teller telt pas bij de landing op.
    const teller = document.getElementById('count-wanted');
    const aantal = () => state.records.filter(isWantedRecord).length;
    teller.textContent = Math.max(0, aantal() - 1);

    const vlucht = kopie.animate([
        { transform: 'translate(0, 0) scale(1)', opacity: 1, easing: 'cubic-bezier(.3, 0, .6, 1)' },
        { transform: `translate(${dx * 0.12}px, ${dy * 0.12 - 18}px) scale(${1 - (1 - schaal) * 0.15})`, opacity: 1, offset: 0.25, easing: 'cubic-bezier(.45, 0, .3, 1)' },
        { transform: `translate(${dx}px, ${dy}px) scale(${schaal})`, opacity: 1, offset: 0.93 },
        { transform: `translate(${dx}px, ${dy}px) scale(${schaal * 0.6})`, opacity: 0 }
    ], { duration: 750, fill: 'forwards' });
    const geland = () => {
        kopie.remove();
        teller.textContent = aantal();
        tab.animate(
            [{ transform: 'scale(1)' }, { transform: 'scale(1.14)' }, { transform: 'scale(1)' }],
            { duration: 320, easing: 'ease-out' }
        );
    };
    vlucht.finished.then(geland, geland);
}

async function addAlbumFromSearchIndex(resultIndex, btnElement, sluitVensters = true) {
    if (cloudState.sharedViewUid) { showToast('Dit is een alleen-lezen weergave.', 'info'); return; }
    const item = lastApiSearchResults[resultIndex];
    if (!item) return;

    const collectionId = item.collectionId;
    const alreadyExisting = state.records.find(r => String(r.collectionId) === String(collectionId));
    if (alreadyExisting) {
        showToast('Deze LP staat al in je platenbak.', 'info');
        if (sluitVensters) {
            stopAudioPreview();
            document.getElementById('search-modal').classList.add('hidden');
            openDetailModal(alreadyExisting.id);
        }
        return;
    }

    if (btnElement) {
        btnElement.disabled = true;
        btnElement.textContent = 'Laden...';
    }

    const details = item._cachedDetails || await fetchSearchResultDetails(item);

    const newRecord = {
        id: 'lp-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
        collectionId: collectionId,
        artist: details.artist,
        album: details.album,
        artwork: sanitizeImageUrl(details.artwork),
        releaseDate: details.releaseDate,
        releaseYear: details.releaseYear,
        genre: details.genre,
        copyright: details.copyright,
        note: '',
        totalDurationMs: details.totalDurationMs,
        explicit: details.explicit,
        tracks: stripTracksForStorage(details.tracks),
        purchased: false,
        borrowed: false,
        borrowedFrom: '',
        addedAt: Date.now()
    };

    await zetInBakMetVlucht(newRecord, hoesBijKnop(btnElement), () => {
        if (!sluitVensters) return;
        stopAudioPreview();
        document.getElementById('search-modal').classList.add('hidden');
        document.getElementById('detail-modal').classList.add('hidden');
    });
}
