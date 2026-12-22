/* De Platenbak: Het detailvenster, met de omdraaiende hoes en de winkels bij "Nu kopen". */

// Zoektekst voor winkels: haalt "(Remastered 2013)", "[Deluxe]" en " - ondertitel" weg
function cleanSearchText(text) {
    return String(text || '')
        .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
        .replace(/\s+-\s+.*$/, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function getSearchQuery(record) {
    const rawArtist = String(record && record.artist ? record.artist : '').trim();
    const rawAlbum = String(record && record.album ? record.album : '').trim();
    const artist = cleanSearchText(rawArtist) || rawArtist;
    const album = cleanSearchText(rawAlbum) || rawAlbum;
    return `${artist} ${album}`.trim();
}

function plusEncode(text) {
    return encodeURIComponent(text).replace(/%20/g, '+');
}

function buildVintedVinylUrl(record) {
    const query = getSearchQuery(record);
    const params = new URLSearchParams();
    params.append('catalog[]', '3041');
    if (query) {
        params.set('search_text', query);
    }
    return `https://www.vinted.nl/catalog?${params.toString()}`;
}

function buildSpotifyUrl(record) {
    return `https://open.spotify.com/search/${encodeURIComponent(getSearchQuery(record))}`;
}

// Winkels in het "Nu kopen"-menu. Alleen zoeklinks: er worden geen prijzen of voorraad opgehaald.
const BUY_SHOPS = [
    { name: 'Platomania', url: (q) => `https://www.platomania.nl/search/results/?q=${plusEncode(q)}` },
    { name: 'Vinted', url: (q, rec) => buildVintedVinylUrl(rec) },
    { name: 'Discogs', url: (q) => `https://www.discogs.com/search/?q=${plusEncode(q)}&type=release&format_exact=Vinyl` },
    { name: 'bol.com', url: (q) => `https://www.bol.com/nl/nl/s/?searchtext=${plusEncode(q + ' lp vinyl')}` },
    { name: 'Marktplaats', url: (q) => `https://www.marktplaats.nl/q/${plusEncode(q + ' lp')}/` }
];

function openDetailModal(recordId) {
    const record = state.records.find(r => r.id === recordId);
    if (!record) return;

    const modal = document.getElementById('detail-modal');
    const body = document.getElementById('detail-modal-body');
    const headerActions = document.getElementById('detail-header-actions');
    // Zelfde plaat opnieuw getekend (status, tracklist): de rij onderaan blijft op zijn plek staan.
    const oudeMeerRij = state.activeDetailRecordId === recordId ? body.querySelector('.meer-rij') : null;
    const meerScroll = oudeMeerRij ? oudeMeerRij.scrollLeft : 0;
    // Staat de hoes omgedraaid, dan blijft dat zo als dezelfde plaat opnieuw getekend wordt.
    const wasOm = state.activeDetailRecordId === recordId && !modal.classList.contains('hidden') && Boolean(body.querySelector('.hoes-om'));
    const oudeLijst = wasOm ? body.querySelector('.hoes-lijst') : null;
    const lijstScroll = oudeLijst ? oudeLijst.scrollTop : 0;
    state.activeDetailRecordId = recordId;

    const safeId = escapeHtml(record.id);
    const safeArtist = escapeHtml(record.artist);
    const safeAlbum = escapeHtml(record.album);
    const safeArtwork = escapeHtml(sanitizeImageUrl(record.artwork));
    const fullDate = formatFullReleaseDate(record.releaseDate, record.releaseYear);
    const genre = escapeHtml(record.genre || 'Onbekend genre');
    const copyright = escapeHtml(record.copyright || '');
    const note = escapeHtml(record.note || '');
    const isBorrowed = Boolean(record.borrowed);
    const borrowedFrom = escapeHtml(record.borrowedFrom || '');
    const cachedItunesTracks = itunesTrackCache.get(String(record.collectionId || ''));
    const storedTracks = Array.isArray(record.tracks) ? record.tracks : [];
    // Gedeelde bakken bevatten geen tracklist: gebruik dan de opgehaalde iTunes-tracklist.
    const tracks = storedTracks.length > 0 ? storedTracks : (cachedItunesTracks || []);
    const tracksFromCache = storedTracks.length === 0 && tracks.length > 0;
    const previewFor = (idx) => tracksFromCache
        ? sanitizeAudioUrl(tracks[idx].previewUrl || '')
        : sanitizeAudioUrl(findCachedPreviewUrl(record, idx));
    const totalDurationStr = formatTotalDuration(record.totalDurationMs, tracks);
    const lpFormat = estimateLpFormat(record.totalDurationMs, tracks.length);
    const hasAnyPreview = tracks.some((t, idx) => Boolean(previewFor(idx)));
    const isSharedView = Boolean(cloudState.sharedViewUid);
    const tracksLoading = isItunesCollectionId(record.collectionId) && !cachedItunesTracks;

    if (headerActions) {
        headerActions.classList.toggle('hidden', isSharedView);
    }

    const vintedUrl = escapeHtml(buildVintedVinylUrl(record));
    const spotifyUrl = escapeHtml(buildSpotifyUrl(record));
    const shopQuery = getSearchQuery(record);
    const showBuyMenu = !record.purchased;
    const showSellBtn = !isSharedView && Boolean(record.purchased);
    const shopLinksHtml = BUY_SHOPS.map(shop => `
                <a href="${escapeHtml(shop.url(shopQuery, record))}" target="_blank" rel="noopener noreferrer"
                   class="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-paper hover:bg-mustard/25 border border-walnut/15 text-xs font-bold text-ink transition">
                    <span>${shop.name}</span><span class="text-walnut/60" aria-hidden="true">&nearr;</span>
                </a>
            `).join('');

    const tracksHtml = tracks.length > 0
        ? tracks.map((t, idx) => {
            const safeTrackPreview = previewFor(idx);
            const isPlaying = state.playingRecordId === record.id && state.playingTrackIndex === idx && !previewAudio.paused;
            const hasPreview = Boolean(safeTrackPreview);

            return `
                        <div data-track-row data-track-scope="${safeId}" data-track-index="${idx}" class="flex items-center justify-between gap-3 py-2 px-3 rounded-xl hover:bg-cardboard/80 transition ${isPlaying ? 'bg-burnt/10' : ''}">
                            <div class="flex items-center gap-3 min-w-0">
                                <span class="font-mono text-xs text-walnut/60 w-5 text-right shrink-0">${idx + 1}.</span>
                                ${hasPreview ? `
                                    <button 
                                        data-track-btn
                                        type="button"
                                        data-action="toggle-track" data-scope="${safeId}" data-idx="${idx}" data-url="${escapeHtml(safeTrackPreview)}"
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
        : `<p class="text-sm text-walnut/75 italic py-4 text-center">${tracksLoading ? 'Tracklist ophalen...' : 'Geen tracklist beschikbaar voor deze uitgave.'}</p>`;

    const statusOptions = [
        { key: 'wanted', label: 'Gezocht', active: 'bg-wanted text-paper' },
        { key: 'purchased', label: 'Gekocht', active: 'bg-olive text-paper' },
        { key: 'borrowed', label: 'Geleend', active: 'bg-mustard text-onmustard' }
    ];
    const currentStatus = record.purchased ? 'purchased' : (record.borrowed ? 'borrowed' : 'wanted');
    const statusSwitchHtml = statusOptions.map(opt => {
        const isActive = opt.key === currentStatus;
        return `
                    <button type="button" data-action="set-status" data-id="${safeId}" data-status="${opt.key}" role="radio" aria-checked="${isActive}"
                        class="py-2 px-0.5 rounded-lg text-xs font-bold transition ${isActive ? opt.active + ' shadow-xs cursor-default' : 'text-walnut hover:bg-walnut/10 cursor-pointer'}">
                        ${opt.label}
                    </button>
                `;
    }).join('');

    body.innerHTML = `
                <div class="detail-layout ${wasOm ? 'hoes-groot hoes-om' : ''}">
                    <div class="detail-cover">
                        <div class="hoes-draai">
                            <div data-action="hoes-om" class="hoes-voor absolute inset-0 rounded-2xl overflow-hidden shadow-lg bg-vinyl cursor-pointer">
                                <img 
                                    src="${safeArtwork}" 
                                    alt="${safeAlbum}" 
                                    onerror="this.onerror=null;this.src=FALLBACK_COVER"
                                    class="w-full h-full object-contain"
                                >
                                <div class="sleeve-wear absolute inset-0"></div>
                            </div>
                            <div class="hoes-achter absolute inset-0 flex-col rounded-2xl overflow-hidden shadow-lg bg-cardboard border border-walnut/25">
                                <div data-action="hoes-om" class="shrink-0 px-3.5 py-2.5 border-b border-walnut/20 flex items-center justify-between gap-2 cursor-pointer">
                                    <span class="font-mono text-xs font-bold uppercase tracking-wider text-walnut">Tracklist${tracks.length ? ` (${tracks.length})` : ''}</span>
                                    ${hasAnyPreview ? '<span class="text-[11px] text-walnut">▶ 30 sec</span>' : ''}
                                </div>
                                <div class="hoes-lijst flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-walnut/10 p-1">
                                    ${tracksHtml}
                                </div>
                            </div>
                        </div>
                        <button type="button" data-action="hoes-om" aria-expanded="${wasOm}" class="hoes-knop mt-1 w-full min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold text-walnut hover:bg-walnut/10 transition cursor-pointer">
                            <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="M4 4v5h5M20 20v-5h-5M5.5 15a7 7 0 0012.3 2.5L20 15M4 9l2.2-2.5A7 7 0 0118.5 9"/></svg>
                            <span>${wasOm ? 'Terug naar de hoes' : 'Bekijk tracklist'}</span>
                        </button>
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
                            ${record.purchased && isSharedView ? `
                                <span class="font-mono text-xs uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-olive/20 text-olive font-bold">
                                    In bezit
                                </span>
                            ` : ''}
                            ${isBorrowed ? `
                                <span class="font-mono text-xs uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-burnt/15 text-burnt font-bold">
                                    Geleend${borrowedFrom ? ` • ${borrowedFrom}` : ''}
                                </span>
                            ` : ''}
                        </div>
                    </div>

                    <div class="detail-actions flex flex-col gap-2">
                        ${!isSharedView ? `
                            <div data-seg="plaat-status" data-seg-id="${safeId}" class="grid grid-cols-3 gap-1 p-1 bg-cardboard/70 border border-walnut/20 rounded-xl" role="radiogroup" aria-label="Status van deze plaat">
                                ${statusSwitchHtml}
                            </div>
                        ` : ''}
                        ${!isSharedView ? renderPlatoDetailOffer(record) : ''}
                        ${showBuyMenu ? `
                                <div>
                                    <button
                                        type="button"
                                        data-action="toggle-shop-menu"
                                        aria-expanded="false"
                                        aria-controls="shop-menu"
                                        class="w-full py-2.5 px-4 rounded-xl text-sm font-bold text-paper bg-burnt hover:bg-burnt-hover transition shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                                    >
                                        <span>Nu kopen</span>
                                        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M19 9l-7 7-7-7"/></svg>
                                    </button>
                                    <div id="shop-menu" class="hidden mt-1.5 rounded-xl bg-cardboard/70 border border-walnut/20 p-1.5 space-y-1">
                                        ${shopLinksHtml}
                                    </div>
                                </div>
                            ` : ''}
                        ${showSellBtn ? `
                                <a
                                    href="${vintedUrl}"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    class="w-full py-2.5 px-4 rounded-xl text-sm font-bold text-paper bg-burnt hover:bg-burnt-hover transition shadow-xs text-center block"
                                >
                                    Verkoop op Vinted
                                </a>
                            ` : ''}
                        <a
                                href="${spotifyUrl}"
                                target="_blank"
                                rel="noopener noreferrer"
                                class="w-full py-2 px-4 rounded-xl text-xs font-bold text-ink bg-paper hover:bg-mustard/25 border border-walnut/25 transition text-center block"
                            >
                                &#9835; Luister op Spotify
                            </a>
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
                            ${isBorrowed ? `
                                <div class="col-span-2 pt-1.5 border-t border-walnut/10">
                                    <span class="block font-mono text-[10px] uppercase tracking-wider text-walnut/70">Geleend van</span>
                                    <span class="font-semibold text-burnt text-xs break-words">${borrowedFrom || 'Geleend (naam niet ingevuld)'}</span>
                                </div>
                            ` : ''}
                            ${copyright ? `
                                <div class="col-span-2 pt-1.5 border-t border-walnut/10">
                                    <span class="block font-mono text-[10px] uppercase tracking-wider text-walnut/70">Label / Uitgave</span>
                                    <span class="font-medium text-walnut text-[11px]">${copyright}</span>
                                </div>
                            ` : ''}
                            ${note ? `
                                <div class="col-span-2 pt-1.5 border-t border-walnut/10">
                                    <span class="block font-mono text-[10px] uppercase tracking-wider text-walnut/70">Persing / Notitie</span>
                                    <span class="font-semibold text-ink text-xs break-words">${note}</span>
                                </div>
                            ` : ''}
                        </div>

                        <div id="meer-van-artiest" class="hidden mt-4 pt-3 border-t border-walnut/20"></div>
                    </div>
                </div>
            `;

    modal.classList.remove('hidden');
    maakHoesScherp(body.querySelector('.hoes-voor img'));
    if (tracksLoading) loadTracksForDetail(record);
    const lijst = body.querySelector('.hoes-lijst');
    if (lijst) lijst.scrollTop = lijstScroll;
    toonMeerVanArtiest(record);
    const meerRij = body.querySelector('.meer-rij');
    if (meerRij) meerRij.scrollLeft = meerScroll;
}

// De grote hoes in de details: haalt bij iTunes een scherpere versie op en wisselt pas als die binnen is.
// Lukt dat niet, dan blijft de gewone hoes (600x600) staan.
function maakHoesScherp(img) {
    if (!img || !/mzstatic\.com\/.*\/600x600bb\./.test(img.src)) return;
    const groot = new Image();
    groot.onload = () => { img.src = groot.src; };
    groot.src = img.src.replace('/600x600bb.', '/1200x1200bb.');
}

// Draait de hoes in de details om: hoes <-> tracklist.
function draaiHoesOm() {
    const layout = document.querySelector('#detail-modal-body .detail-layout');
    const hoes = layout && layout.querySelector('.hoes-draai');
    if (!hoes || hoes.dataset.draait) return;
    const naarAchter = !layout.classList.contains('hoes-om');
    const wissel = () => {
        layout.classList.toggle('hoes-om', naarAchter);
        const knop = layout.querySelector('.hoes-knop');
        knop.setAttribute('aria-expanded', String(naarAchter));
        knop.querySelector('span').textContent = naarAchter ? 'Terug naar de hoes' : 'Bekijk tracklist';
    };
    layout.classList.toggle('hoes-groot', naarAchter);
    document.getElementById('detail-modal-body').scrollTo({ top: 0, behavior: canAnimateCover() ? 'smooth' : 'auto' });
    if (!canAnimateCover()) { wissel(); return; }

    hoes.dataset.draait = '1';
    const kant = naarAchter ? 1 : -1;
    const stand = (graden) => `perspective(900px) rotateY(${graden * kant}deg)`;
    hoes.animate([{ transform: stand(0) }, { transform: stand(90) }], { duration: 230, easing: 'ease-in' })
        .finished.then(() => {
            wissel();
            return hoes.animate([{ transform: stand(-90) }, { transform: stand(0) }], { duration: 330, easing: 'cubic-bezier(.2, .8, .2, 1)' }).finished;
        })
        .catch(() => {})
        .then(() => { delete hoes.dataset.draait; });
}
