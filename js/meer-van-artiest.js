/* De Platenbak: De rij "Meer van deze artiest" onderaan de details. */

// =====================================================================
// MEER VAN DEZE ARTIEST (RIJ ONDERAAN DE DETAILS, UIT ITUNES)
// =====================================================================
const meerCache = new Map(); // artiest -> albums; alleen in het geheugen
const MEER_MAX = 20;

// Gelijke uitgaven krijgen dezelfde sleutel: "Animals" = "Animals (2018 Remix)". Live blijft apart.
function albumSleutel(titel) {
    const live = /[([][^)\]]*\blive\b/i.test(String(titel || ''));
    const kaal = String(titel || '').replace(/\s+-\s+(EP|Single)$/i, '');
    return (normalizeForMatch(kaal) || kaal.toLowerCase().trim()) + (live ? '|live' : '');
}

async function fetchArtiestId(record) {
    const wil = normalizeForMatch(record.artist);
    if (isItunesCollectionId(record.collectionId)) {
        for (const land of ['&country=NL', '']) {
            const data = await fetchItunesData(`https://itunes.apple.com/lookup?id=${record.collectionId}${land}`);
            const hit = ((data && data.results) || []).find(r => r.artistId && normalizeForMatch(r.artistName) === wil);
            if (hit) return hit.artistId;
        }
    }
    const data = await fetchItunesData(`https://itunes.apple.com/search?term=${encodeURIComponent(record.artist)}&country=NL&entity=musicArtist&attribute=artistTerm&limit=10`);
    const hit = ((data && data.results) || []).find(r => r.artistId && normalizeForMatch(r.artistName) === wil);
    return hit ? hit.artistId : null;
}

async function fetchMeerVanArtiest(record) {
    const artistId = await fetchArtiestId(record);
    if (!artistId) return [];
    const data = await fetchItunesData(`https://itunes.apple.com/lookup?id=${artistId}&entity=album&country=NL&limit=200`);
    const perAlbum = new Map();
    ((data && data.results) || []).forEach(r => {
        if (r.wrapperType !== 'collection' || !r.collectionId || !r.collectionName) return;
        if (r.trackCount < 3 || / - Single$/i.test(r.collectionName)) return;
        const sleutel = albumSleutel(r.collectionName);
        const vorige = perAlbum.get(sleutel);
        // Van dubbele uitgaven blijft de kortste titel over: meestal de gewone plaat.
        if (!vorige || r.collectionName.length < vorige.collectionName.length) {
            perAlbum.set(sleutel, { ...r, source: 'itunes' });
        }
    });
    return [...perAlbum.values()];
}

function toonMeerVanArtiest(record) {
    const artiest = normalizeForMatch(record.artist);
    if (cloudState.sharedViewUid || !artiest || normalizeArtist(record.artist) === 'various') return;
    if (meerCache.has(artiest)) { renderMeerVanArtiest(record); return; }
    fetchMeerVanArtiest(record).then(albums => {
        meerCache.set(artiest, albums);
        if (state.activeDetailRecordId === record.id) renderMeerVanArtiest(record);
    }).catch(err => console.warn('Kon andere albums niet ophalen:', err));
}

function renderMeerVanArtiest(record) {
    const vak = document.getElementById('meer-van-artiest');
    if (!vak) return;
    const artiest = normalizeForMatch(record.artist);
    const dezeSleutel = albumSleutel(record.album);
    const inBak = new Map();
    state.records.forEach(r => {
        if (normalizeForMatch(r.artist) === artiest) inBak.set(albumSleutel(r.album), r);
    });
    const kaarten = (meerCache.get(artiest) || [])
        .map((item, idx) => ({ item, idx, sleutel: albumSleutel(item.collectionName) }))
        .filter(({ item, sleutel }) => sleutel !== dezeSleutel && String(item.collectionId) !== String(record.collectionId))
        .slice(0, MEER_MAX);
    vak.classList.toggle('hidden', kaarten.length === 0);
    if (kaarten.length === 0) return;

    const oudeRij = vak.querySelector('.meer-rij');
    const scrollLinks = oudeRij ? oudeRij.scrollLeft : 0;
    vak.innerHTML = `
                <h4 class="font-mono text-xs font-bold uppercase tracking-wider text-walnut mb-2">Meer van ${escapeHtml(record.artist)}</h4>
                <div class="meer-rij flex gap-3 overflow-x-auto pb-1">
                    ${kaarten.map(({ item, idx, sleutel }) => {
                const eigen = inBak.get(sleutel) || state.records.find(r => String(r.collectionId) === String(item.collectionId));
                const titel = escapeHtml(item.collectionName);
                const hoes = escapeHtml(sanitizeImageUrl(String(item.artworkUrl100 || '').replace('100x100bb', '300x300bb')));
                const data = `data-artiest="${escapeHtml(artiest)}" data-idx="${idx}" data-van="${escapeHtml(record.id)}"`;
                const open = eigen ? `data-action="meer-open" data-id="${escapeHtml(eigen.id)}"` : `data-action="meer-bekijk" ${data}`;
                return `
                            <div data-hoes-kaart class="w-28 shrink-0 flex flex-col">
                                <button type="button" ${open} aria-label="Bekijk ${titel}" class="block w-28 text-left cursor-pointer">
                                    <img src="${hoes}" alt="" loading="lazy" onerror="this.onerror=null;this.src=FALLBACK_COVER" class="w-28 h-28 rounded-xl object-cover bg-vinyl/10 shadow-sm">
                                    <span class="mt-1.5 text-xs font-bold text-ink leading-tight line-clamp-2">${titel}</span>
                                    <span class="block font-mono text-[11px] text-walnut mt-0.5">${escapeHtml(extractYear(item.releaseDate) || '')}</span>
                                </button>
                                <div class="mt-auto pt-1.5">
                                    ${eigen
                                ? `<button type="button" data-action="meer-open" data-id="${escapeHtml(eigen.id)}" class="w-full min-h-[44px] px-1 rounded-xl text-xs font-bold bg-olive/15 text-olive border border-olive/30 cursor-pointer">✓ ${getRecordStatusBadge(eigen).label}</button>`
                                : `<button type="button" data-action="meer-add" ${data} aria-label="${titel} op Gezocht zetten" class="w-full min-h-[44px] px-1 rounded-xl text-xs font-bold bg-burnt hover:bg-burnt-hover text-paper transition cursor-pointer">+ Gezocht</button>`}
                                </div>
                            </div>`;
            }).join('')}
                </div>`;
    vak.querySelector('.meer-rij').scrollLeft = scrollLinks;
}

// De zoekfuncties werken met een plek in lastApiSearchResults; zet het album daar achteraan bij.
function meerAlsZoekresultaat(el) {
    const item = (meerCache.get(el.dataset.artiest) || [])[Number(el.dataset.idx)];
    return item ? lastApiSearchResults.push(item) - 1 : -1;
}

async function voegMeerToe(el) {
    const plek = meerAlsZoekresultaat(el);
    const vanId = el.dataset.van;
    if (plek < 0) return;
    await addAlbumFromSearchIndex(plek, el, false);
    const record = state.records.find(r => r.id === vanId);
    if (record && state.activeDetailRecordId === vanId) renderMeerVanArtiest(record);
}

function openDetailBovenaan(recordId) {
    stopAudioPreview();
    openDetailModal(recordId);
    document.getElementById('detail-modal-body').scrollTop = 0;
}
