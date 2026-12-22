/* De Platenbak: Filteren, sorteren en de kaarten van je bak tekenen, plus het filterpaneel. */

// =====================================================================
// RENDERING VAN FILTERING, HOEZEN-GRID & DETAIL MODAL
// =====================================================================
function isWantedRecord(rec) {
    return Boolean(rec && !rec.purchased && !rec.borrowed);
}

function parseReleaseYearNum(rec) {
    const raw = rec ? (rec.releaseYear || extractYear(rec.releaseDate) || '') : '';
    const num = parseInt(String(raw).trim(), 10);
    return Number.isFinite(num) && num > 0 ? num : null;
}

// ===== Filters op categorie, formaat en jaar =====
// Elke lijst (eigen bak of gevolgde bak, per tab Alles/Gezocht/Gekocht/Geleend) heeft zijn eigen keuze.
// Alleen in het geheugen: na herladen is alles weer leeg. Binnen een filter "of", tussen filters "en".
const FACET_SOORTEN = [
    { key: 'genre', titel: 'Categorie', leeg: 'Geen categorieën bekend in deze lijst.' },
    { key: 'format', titel: 'Formaat', leeg: 'Geen formaten bekend in deze lijst.' },
    { key: 'decade', titel: 'Jaar', leeg: 'Geen jaren bekend in deze lijst.' }
];
const FORMAT_VOLGORDE = ['1LP', '2LP', '3LP+'];
const facetKeuzes = new Map();

function facetLijstSleutel() {
    return `${cloudState.sharedViewUid || 'eigen'}|${state.statusFilter}`;
}
function huidigeFacetKeuze() {
    const sleutel = facetLijstSleutel();
    if (!facetKeuzes.has(sleutel)) facetKeuzes.set(sleutel, { genre: new Set(), format: new Set(), decade: new Set() });
    return facetKeuzes.get(sleutel);
}
function recordFacetWaarde(rec, soort) {
    if (soort === 'genre') return String(rec.genre || '').trim();
    if (soort === 'format') {
        const lp = estimateLpFormat(rec.totalDurationMs, Array.isArray(rec.tracks) ? rec.tracks.length : 0);
        return lp === '3LP' ? '3LP+' : lp;
    }
    const jaar = parseInt(rec.releaseYear || extractYear(rec.releaseDate), 10);
    if (!jaar || jaar < 1900) return '';
    return String(Math.floor(jaar / 10) * 10);
}
function decadeLabel(waarde) {
    return String(waarde).slice(2) + 's';
}
function inStatusLijst(rec) {
    if (state.statusFilter === 'wanted' && !isWantedRecord(rec)) return false;
    if (state.statusFilter === 'purchased' && !rec.purchased) return false;
    if (state.statusFilter === 'borrowed' && !rec.borrowed) return false;
    return true;
}
// Opties uit de platen die echt in de huidige lijst staan, met aantal
function facetOpties(lijst) {
    const opties = { genre: new Map(), format: new Map(), decade: new Map() };
    lijst.forEach(rec => {
        FACET_SOORTEN.forEach(({ key }) => {
            const w = recordFacetWaarde(rec, key);
            if (w) opties[key].set(w, (opties[key].get(w) || 0) + 1);
        });
    });
    return opties;
}
// Gekozen waarden die in deze lijst niet (meer) voorkomen tellen niet mee
function actieveFacetten(lijst) {
    const keuze = huidigeFacetKeuze();
    const opties = facetOpties(lijst);
    const actief = {};
    FACET_SOORTEN.forEach(({ key }) => {
        actief[key] = [...keuze[key]].filter(w => opties[key].has(w));
    });
    return actief;
}
function aantalActieveFacetten(actief) {
    return FACET_SOORTEN.reduce((n, { key }) => n + actief[key].length, 0);
}
function voldoetAanFacetten(rec, actief) {
    return FACET_SOORTEN.every(({ key }) => actief[key].length === 0 || actief[key].includes(recordFacetWaarde(rec, key)));
}

function getFilteredAndSortedRecords() {
    const q = state.localQuery.trim().toLowerCase();
    const actief = actieveFacetten(state.records.filter(inStatusLijst));

    const filtered = state.records.filter(rec => {
        if (!inStatusLijst(rec)) return false;
        if (!voldoetAanFacetten(rec, actief)) return false;

        if (q) {
            const inArtist = (rec.artist || '').toLowerCase().includes(q);
            const inAlbum = (rec.album || '').toLowerCase().includes(q);
            const inGenre = (rec.genre || '').toLowerCase().includes(q);
            const inNote = (rec.note || '').toLowerCase().includes(q);
            const inBorrowedFrom = (rec.borrowedFrom || '').toLowerCase().includes(q);
            const inBorrowedTag = rec.borrowed && ('geleend'.includes(q) || 'leen'.includes(q));
            const inYear = String(rec.releaseYear || extractYear(rec.releaseDate) || '').includes(q);
            const inTracks = Array.isArray(rec.tracks) && rec.tracks.some(t => String((t && t.title) || '').toLowerCase().includes(q));
            if (!inArtist && !inAlbum && !inGenre && !inNote && !inBorrowedFrom && !inBorrowedTag && !inYear && !inTracks) return false;
        }

        return true;
    });

    return filtered.sort((a, b) => {
        if (state.sortBy === 'artist') {
            return a.artist.localeCompare(b.artist, 'nl');
        }
        if (state.sortBy === 'album') {
            return a.album.localeCompare(b.album, 'nl');
        }
        if (state.sortBy === 'year_desc') {
            const yA = parseReleaseYearNum(a);
            const yB = parseReleaseYearNum(b);
            if (yA === null && yB === null) return (b.addedAt || 0) - (a.addedAt || 0);
            if (yA === null) return 1;
            if (yB === null) return -1;
            if (yB !== yA) return yB - yA;
            return (b.addedAt || 0) - (a.addedAt || 0);
        }
        if (state.sortBy === 'year_asc') {
            const yA = parseReleaseYearNum(a);
            const yB = parseReleaseYearNum(b);
            if (yA === null && yB === null) return (b.addedAt || 0) - (a.addedAt || 0);
            if (yA === null) return 1;
            if (yB === null) return -1;
            if (yA !== yB) return yA - yB;
            return (b.addedAt || 0) - (a.addedAt || 0);
        }
        return (b.addedAt || 0) - (a.addedAt || 0);
    });
}

function getRecordStatusBadge(record) {
    if (record && record.purchased) {
        return { label: 'Gekocht', stampClass: 'purchased-stamp' };
    }
    if (record && record.borrowed) {
        return { label: 'Geleend', stampClass: 'borrowed-stamp' };
    }
    return { label: 'Gezocht', stampClass: 'wanted-stamp' };
}

// =====================================================================
// KLIK- & TOETSENBORD-DELEGATIE (GEEN INLINE onclick MET GEBRUIKERSDATA)
// =====================================================================
const UI_ACTIONS = {
    'open-detail': (el) => openDetailAnimated(el.dataset.id, el),
    'toggle-purchased': (el) => togglePurchased(el.dataset.id, true),
    'set-status': (el) => setRecordStatus(el.dataset.id, el.dataset.status),
    'edit-record': (el) => openEditRecordModal(el.dataset.id),
    'delete-record': (el) => deleteRecord(el.dataset.id, true),
    'toggle-track': (el) => toggleTrackPreview(el.dataset.scope, Number(el.dataset.idx), el.dataset.url || ''),
    'preview-result': (el) => previewSearchResult(Number(el.dataset.idx)),
    'add-result': (el) => addAlbumFromSearchIndex(Number(el.dataset.idx), el, true),
    'confirm-add-preview': (el) => confirmAddFromPreview(Number(el.dataset.idx), el),
    'back-to-results': () => backToSearchResults(),
    'hoes-om': () => draaiHoesOm(),
    'meer-add': (el) => voegMeerToe(el),
    'meer-open': (el) => openDetailBovenaan(el.dataset.id),
    'meer-bekijk': (el) => {
        const plek = meerAlsZoekresultaat(el);
        if (plek >= 0) { stopAudioPreview(); previewSearchResult(plek, el.dataset.van); }
    },
    'feedback-toggle-read': (el) => toggleFeedbackRead(el.dataset.id, el.dataset.read === 'true'),
    'feedback-delete': (el) => deleteFeedbackItem(el.dataset.id),
    'toggle-shop-menu': (el) => {
        const menu = document.getElementById('shop-menu');
        if (!menu) return;
        const isOpen = menu.classList.toggle('hidden') === false;
        el.setAttribute('aria-expanded', String(isOpen));
    },
    'compare-open': (el) => openCompareModal(el.dataset.uid),
    'plato-filter': (el) => { platoState.filter = el.dataset.filter; renderPlatoModal(); },
    'plato-add': (el) => addPlatoOffer(el.dataset.id, el),
    'plato-search': (el) => searchPlatoOffer(el.dataset.id),
    'plato-open-record': (el) => { closePlatoModal(); openDetailModal(el.dataset.id); }
};

function bindActionDelegation() {
    document.addEventListener('click', (e) => {
        const el = e.target.closest ? e.target.closest('[data-action]') : null;
        if (!el) return;
        const handler = UI_ACTIONS[el.dataset.action];
        if (handler) handler(el, e);
    });
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const el = e.target;
        if (!el || !el.dataset || !el.dataset.action) return;
        if (el.tagName === 'BUTTON' || el.tagName === 'A') return;
        const handler = UI_ACTIONS[el.dataset.action];
        if (handler) {
            e.preventDefault();
            handler(el, e);
        }
    });
}

// Knop, regel boven het overzicht en (als het open is) het paneel bijwerken. Geeft terug of er gefilterd wordt.
function updateFacetUI(zichtbaar) {
    const lijst = state.records.filter(inStatusLijst);
    const actief = actieveFacetten(lijst);
    const aantal = aantalActieveFacetten(actief);
    const btn = document.getElementById('facet-filter-btn');
    const label = document.getElementById('facet-filter-label');
    if (btn && label) {
        label.textContent = aantal > 0 ? `Filter · ${aantal}` : 'Filter';
        btn.setAttribute('aria-label', aantal > 0 ? `Filter, ${aantal} actief` : 'Filter');
        btn.className = aantal > 0
            ? 'tik-44 shrink-0 h-9 px-2.5 sm:px-3 flex items-center gap-1.5 bg-burnt hover:bg-burnt-hover border border-burnt text-paper font-bold text-xs sm:text-sm rounded-xl shadow-xs transition cursor-pointer'
            : 'tik-44 shrink-0 h-9 px-2.5 sm:px-3 flex items-center gap-1.5 bg-paper border border-walnut/25 hover:bg-mustard/20 text-walnut font-semibold text-xs sm:text-sm rounded-xl transition cursor-pointer';
    }
    const regel = document.getElementById('facet-summary');
    if (regel) {
        regel.classList.toggle('hidden', aantal === 0);
        document.getElementById('facet-summary-text').textContent =
            `${zichtbaar} van ${lijst.length} ${lijst.length === 1 ? 'plaat' : 'platen'}`;
    }
    const modal = document.getElementById('facet-modal');
    if (modal && !modal.classList.contains('hidden')) renderFacetPanel(zichtbaar);
    return aantal > 0;
}

function renderFacetPanel(zichtbaar) {
    const body = document.getElementById('facet-body');
    if (!body) return;
    const lijst = state.records.filter(inStatusLijst);
    const opties = facetOpties(lijst);
    const keuze = huidigeFacetKeuze();
    const actief = actieveFacetten(lijst);
    body.innerHTML = FACET_SOORTEN.map(({ key, titel, leeg }) => {
        let waarden = [...opties[key].keys()];
        if (key === 'genre') waarden.sort((a, b) => a.localeCompare(b, 'nl'));
        if (key === 'format') waarden.sort((a, b) => FORMAT_VOLGORDE.indexOf(a) - FORMAT_VOLGORDE.indexOf(b));
        if (key === 'decade') waarden.sort((a, b) => Number(a) - Number(b));
        const knoppen = waarden.map(w => {
            const aan = keuze[key].has(w);
            const tekst = key === 'decade' ? decadeLabel(w) : w;
            return `<button type="button" class="facet-chip min-h-[44px] px-3.5 rounded-xl border border-walnut/25 bg-cardboard hover:bg-mustard/25 text-sm font-semibold text-ink transition cursor-pointer flex items-center gap-1.5"
                        data-facet-soort="${key}" data-facet-waarde="${escapeHtml(w)}" aria-pressed="${aan}">
                        <span>${escapeHtml(tekst)}</span><span class="facet-count font-mono text-[11px] text-walnut/80">${opties[key].get(w)}</span>
                    </button>`;
        }).join('');
        return `
                    <section>
                        <h3 class="mb-2 font-mono text-[11px] uppercase tracking-wider text-walnut font-bold">${titel}${actief[key].length ? ` · ${actief[key].length}` : ''}</h3>
                        ${waarden.length ? `<div class="flex flex-wrap gap-2">${knoppen}</div>` : `<p class="text-sm text-walnut/85">${leeg}</p>`}
                    </section>`;
    }).join('');
    const aantal = aantalActieveFacetten(actief);
    document.getElementById('facet-clear-top').classList.toggle('invisible', aantal === 0);
    const n = typeof zichtbaar === 'number' ? zichtbaar : getFilteredAndSortedRecords().length;
    document.getElementById('facet-apply-btn').textContent = `Toon ${n} ${n === 1 ? 'plaat' : 'platen'}`;
}

function openFacetPanel() {
    const modal = document.getElementById('facet-modal');
    modal.classList.remove('hidden');
    renderFacetPanel();
    document.getElementById('facet-close-btn').focus({ preventScroll: true });
}
function closeFacetPanel() {
    const modal = document.getElementById('facet-modal');
    if (modal.classList.contains('hidden')) return;
    modal.classList.add('hidden');
    const btn = document.getElementById('facet-filter-btn');
    if (btn) btn.focus({ preventScroll: true });
}
function clearFacets() {
    const keuze = huidigeFacetKeuze();
    FACET_SOORTEN.forEach(({ key }) => keuze[key].clear());
    render();
}

function render() {
    refreshPlatoMatches();
    const total = state.records.length;
    const purchasedCount = state.records.filter(r => r.purchased).length;
    const borrowedCount = state.records.filter(r => Boolean(r.borrowed)).length;
    const wantedCount = state.records.filter(isWantedRecord).length;

    document.getElementById('count-all').textContent = total;
    document.getElementById('count-wanted').textContent = wantedCount;
    document.getElementById('count-purchased').textContent = purchasedCount;
    document.getElementById('count-borrowed').textContent = borrowedCount;

    document.querySelectorAll('.status-tab').forEach(btn => {
        const isActive = btn.getAttribute('data-status') === state.statusFilter;
        btn.className = isActive
            ? 'status-tab min-w-0 px-1 py-1.5 rounded-lg text-xs sm:text-sm font-bold text-center bg-walnut text-paper shadow-xs transition cursor-pointer'
            : 'status-tab min-w-0 px-1 py-1.5 rounded-lg text-xs sm:text-sm font-semibold text-center text-walnut hover:bg-walnut/10 transition cursor-pointer';
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', String(isActive));
        const countEl = btn.querySelector('.status-count');
        if (countEl) countEl.classList.toggle('opacity-75', isActive);
        if (countEl) countEl.classList.toggle('text-walnut/70', !isActive);
    });
    const sortDot = document.getElementById('sort-active-dot');
    if (sortDot) sortDot.classList.toggle('hidden', state.sortBy === 'newest');

    ['grid', 'list', 'bak'].forEach(modus => {
        const knop = document.getElementById(`view-${modus}-btn`);
        if (!knop) return;
        const aan = state.viewMode === modus;
        knop.className = aan
            ? 'p-1.5 rounded-lg bg-walnut text-paper transition cursor-pointer'
            : 'p-1.5 rounded-lg text-walnut hover:bg-walnut/10 transition cursor-pointer';
        knop.setAttribute('aria-pressed', String(aan));
    });

    const grid = document.getElementById('vinyl-grid');
    const emptyState = document.getElementById('empty-state');
    const visibleRecords = getFilteredAndSortedRecords();
    const facetsActief = updateFacetUI(visibleRecords.length);
    document.getElementById('empty-state-title').textContent = facetsActief ? 'Geen platen gevonden met deze filters' : 'Geen platen gevonden in deze bak';
    document.getElementById('empty-state-text').classList.toggle('hidden', facetsActief);
    document.getElementById('reset-filters-btn').classList.toggle('hidden', facetsActief);
    document.getElementById('empty-facet-clear').classList.toggle('hidden', !facetsActief);

    if (visibleRecords.length === 0) {
        grid.innerHTML = '';
        grid.classList.add('hidden');
        emptyState.classList.remove('hidden');
        return;
    }

    emptyState.classList.add('hidden');
    grid.classList.remove('hidden');

    if (state.viewMode === 'bak') {
        toonBakWeergave(grid, visibleRecords);
        return;
    }

    if (state.viewMode === 'list') {
        grid.className = 'flex flex-col gap-2.5';
        grid.innerHTML = visibleRecords.map(record => {
            const safeId = escapeHtml(record.id);
            const safeArtist = escapeHtml(record.artist);
            const safeAlbum = escapeHtml(record.album);
            const safeArtwork = escapeHtml(sanitizeImageUrl(record.artwork));
            const platoTag = renderPlatoRecordTag(record, 'list');
            const statusBadge = getRecordStatusBadge(record);

            return `
                        <article data-action="open-detail" data-id="${safeId}" role="button" tabindex="0" aria-label="${safeArtist} - ${safeAlbum} (${statusBadge.label})" class="group flex items-center gap-3 p-2.5 sm:p-3 bg-cardboard/75 hover:bg-cardboard border border-walnut/20 rounded-2xl transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-burnt">
                            <div class="relative w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-vinyl shrink-0 shadow-xs">
                                <img 
                                    src="${safeArtwork}" 
                                    alt="${safeAlbum}"
                                    onerror="this.onerror=null;this.src=FALLBACK_COVER"
                                    class="w-full h-full object-contain"
                                >
                            </div>

                            <div class="flex-1 min-w-0">
                                <p class="text-xs sm:text-sm font-bold text-ink truncate group-hover:text-burnt transition">${safeArtist}</p>
                                <h3 class="font-serif font-normal text-sm sm:text-base text-walnut truncate">${safeAlbum}</h3>
                                ${platoTag ? `<div class="flex flex-wrap items-center gap-1.5 mt-1">${platoTag}</div>` : ''}
                            </div>

                            <div class="shrink-0">
                                <span class="inline-block px-2.5 py-1 rounded-lg font-mono font-bold text-[10px] sm:text-xs uppercase ${statusBadge.stampClass}">
                                    ${statusBadge.label}
                                </span>
                            </div>
                        </article>
                    `;
        }).join('');
        return;
    }

    grid.className = 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-6';
    grid.innerHTML = visibleRecords.map(record => {
        const safeId = escapeHtml(record.id);
        const safeArtist = escapeHtml(record.artist);
        const safeAlbum = escapeHtml(record.album);
        const safeArtwork = escapeHtml(sanitizeImageUrl(record.artwork));
        const statusBadge = getRecordStatusBadge(record);

        return `
                    <article data-action="open-detail" data-id="${safeId}" role="button" tabindex="0" aria-label="${safeArtist} - ${safeAlbum} (${statusBadge.label})" class="vinyl-card group flex flex-col min-w-0 max-w-full cursor-pointer focus:outline-none focus:ring-2 focus:ring-burnt rounded-xl">
                        <!-- Platenhoes + uitschuivend vinyl -->
                        <div 
                            class="vinyl-card-wrapper relative w-full max-w-full overflow-hidden rounded-xl mb-2.5 sm:mb-3 select-none"
                            title="Klik voor tracklist & details"
                        >
                            <!-- Vinylplaat op de achtergrond -->
                            <div class="vinyl-disc absolute top-2 bottom-2 right-1.5 aspect-square rounded-full z-0"></div>

                            <!-- Albumhoes -->
                            <div class="album-sleeve sleeve-square relative rounded-xl overflow-hidden bg-vinyl z-10">
                                <img 
                                    src="${safeArtwork}" 
                                    alt="${safeAlbum} - ${safeArtist}"
                                    onerror="this.onerror=null;this.src=FALLBACK_COVER"
                                    class="w-full h-full object-contain"
                                >
                                <div class="sleeve-wear absolute inset-0"></div>

                                <!-- Status stempel (Gekocht groen / Geleend oker-oranje / Gezocht rood) -->
                                <div class="absolute top-2.5 left-2.5 ${statusBadge.stampClass} px-2 py-0.5 rounded-md font-mono font-bold text-[10px] sm:text-xs uppercase">
                                    ${statusBadge.label}
                                </div>
                                ${renderPlatoRecordTag(record, 'grid')}

                            </div>
                        </div>

                        <!-- Alleen artiest en titel; jaar, formaat en categorie staan op de detailpagina (en in het filterpaneel) -->
                        <div class="flex-1 flex flex-col px-0.5">
                            <p class="text-xs sm:text-sm font-bold text-ink line-clamp-1 group-hover:text-burnt transition">
                                ${safeArtist}
                            </p>
                            <h3 class="font-serif font-normal text-sm sm:text-base text-walnut leading-snug line-clamp-1 mt-0.5">
                                ${safeAlbum}
                            </h3>
                        </div>
                    </article>
                `;
    }).join('');
}
