/* De Platenbak: Aanbiedingen bij Plato en de vergelijking met je verlanglijst. */

// =====================================================================
// AANBIEDINGEN BIJ PLATO
// Een GitHub Actions-taak leest elke nacht platomania.nl/vinyl-aanbiedingen uit
// en zet het resultaat in Firestore: plato_offers/meta en plato_offers/part0, part1, ...
// Per plaat staat in "fs" de datum waarop hij voor het eerst in de aanbieding stond.
// Welke datum je al hebt gezien, onthoudt dit apparaat in localStorage.
// =====================================================================
const PLATO_SEEN_KEY = 'de_platenbak_plato_gezien_tot';
// Aanbiedingen die al als "van je verlanglijst" zijn gezien (lijst met Plato-nummers).
const PLATO_WISH_SEEN_KEY = 'de_platenbak_plato_verlanglijst_gezien';
const PLATO_BASE = 'https://www.platomania.nl';

let platoState = {
    loaded: false,
    meta: null,
    items: [],
    byId: new Map(),
    filter: 'new',
    query: '',
    newIdsAtOpen: null,
    wishMatches: new Map()   // record-id -> aanbieding, alleen voor platen met status Gezocht
};

function getSeenWishOfferIds() {
    try {
        const list = JSON.parse(localStorage.getItem(PLATO_WISH_SEEN_KEY) || '[]');
        return new Set(Array.isArray(list) ? list.map(String) : []);
    } catch (e) {
        return new Set();
    }
}

function markWishMatchesSeen() {
    const ids = new Set([...platoState.wishMatches.values()].map(it => String(it.id)));
    // Alleen huidige matches bewaren, zodat de lijst niet blijft groeien.
    localStorage.setItem(PLATO_WISH_SEEN_KEY, JSON.stringify([...ids]));
}

function getUnseenWishCount() {
    const seen = getSeenWishOfferIds();
    let count = 0;
    platoState.wishMatches.forEach(it => { if (!seen.has(String(it.id))) count++; });
    return count;
}

// Kruiscontrole: welke platen met status Gezocht staan nu in de aanbieding?
function refreshPlatoMatches() {
    const map = new Map();
    if (platoState.loaded && !cloudState.sharedViewUid) {
        const index = buildRecordMatchIndex(state.records.filter(isWantedRecord));
        platoState.items.forEach(it => {
            const rec = findRecordForOffer(it, index);
            if (rec && !map.has(rec.id)) map.set(rec.id, it);
        });
    }
    platoState.wishMatches = map;
    updatePlatoIndicators();
}

function getPlatoOfferUrl(it) {
    return sanitizeAudioUrl(PLATO_BASE + String(it.u || `/article/${it.id}`));
}

// Label op de kaart in je bak.
function renderPlatoRecordTag(record, variant) {
    const it = platoState.wishMatches.get(record.id);
    if (!it) return '';
    const label = `Plato ${it.p ? formatEuro(it.p) : 'aanbieding'}`;
    if (variant === 'list') {
        return `<span class="px-1.5 py-0.2 rounded bg-mustard text-onmustard font-bold" title="In de aanbieding bij Plato">${escapeHtml(label)}</span>`;
    }
    return `<div class="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-md bg-mustard text-onmustard font-mono font-bold text-[10px] sm:text-xs shadow" title="In de aanbieding bij Plato">${escapeHtml(label)}</div>`;
}

// Knop in de details van een plaat.
function renderPlatoDetailOffer(record) {
    const it = platoState.wishMatches.get(record.id);
    if (!it) return '';
    return `
                <a href="${escapeHtml(getPlatoOfferUrl(it))}" target="_blank" rel="noopener noreferrer"
                    class="w-full py-2.5 px-4 rounded-xl text-sm font-bold text-onmustard bg-mustard hover:bg-mustard-hover transition shadow-xs flex items-center justify-between gap-2">
                    <span class="min-w-0 truncate">Aanbieding bij Plato${it.f ? ` • ${escapeHtml(it.f)}` : ''}</span>
                    <span class="font-mono shrink-0">${escapeHtml(it.p ? formatEuro(it.p) : '')} ↗</span>
                </a>`;
}

function getPlatoSeenDate() {
    const stored = localStorage.getItem(PLATO_SEEN_KEY);
    if (stored) return stored;
    // Nog nooit gekeken: toon alleen wat er de laatste nacht bij kwam.
    return (platoState.meta && platoState.meta.prevRunDate) || '';
}

function getNewPlatoItems() {
    const seen = getPlatoSeenDate();
    return platoState.items.filter(it => it.fs && it.fs > seen);
}

function normalizeForMatch(text) {
    return String(text || '')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
        .replace(/^the\s+/, '')
        .replace(/&/g, 'and')
        .replace(/[^a-z0-9]+/g, '');
}

// Plato schrijft "Various", iTunes "Various Artists" of "Verschillende artiesten": voor het vergelijken hetzelfde.
function normalizeArtist(naam) {
    const kaal = normalizeForMatch(naam);
    return /^(variousartists?|verschillendeartiesten|diverseartiesten|diversen)$/.test(kaal) ? 'various' : kaal;
}

// Zoekt een plaat uit je eigen bak die bij een aanbieding past.
// De index wordt per weergave één keer opgebouwd, zodat honderden kaarten snel blijven.
function buildRecordMatchIndex(records = state.records) {
    const index = new Map();
    records.forEach(r => {
        const artist = normalizeArtist(r.artist);
        if (!artist) return;
        if (!index.has(artist)) index.set(artist, []);
        index.get(artist).push({ album: normalizeForMatch(r.album), record: r });
    });
    return index;
}

function findRecordForOffer(offer, index = buildRecordMatchIndex()) {
    const title = normalizeForMatch(offer.t);
    const candidates = index.get(normalizeArtist(offer.a));
    if (!title || !candidates) return null;
    const hit = candidates.find(({ album }) =>
        album === title || (album.length >= 4 && title.length >= 4 && (album.startsWith(title) || title.startsWith(album))));
    return hit ? hit.record : null;
}

async function loadPlatoOffers() {
    if (!cloudState.db || !cloudState.firestoreApi) return;
    const { doc, getDoc } = cloudState.firestoreApi;
    try {
        const metaSnap = await getDoc(doc(cloudState.db, 'plato_offers', 'meta'));
        if (!metaSnap.exists()) return;
        const meta = metaSnap.data();
        const partCount = Math.max(0, Math.min(Number(meta.parts) || 0, 10));
        const parts = await Promise.all(
            Array.from({ length: partCount }, (_, i) => getDoc(doc(cloudState.db, 'plato_offers', `part${i}`)))
        );
        const items = [];
        parts.forEach(snap => {
            const list = snap.exists() && Array.isArray(snap.data().items) ? snap.data().items : [];
            list.forEach(it => { if (it && it.id) items.push(it); });
        });
        platoState.meta = meta;
        platoState.items = items;
        platoState.byId = new Map(items.map(it => [String(it.id), it]));
        platoState.loaded = true;
        render();
    } catch (err) {
        // Geen ramp: de rest van de app werkt gewoon door.
        console.warn('Kon Plato-aanbiedingen niet laden:', err);
    }
}

function updatePlatoIndicators() {
    const row = document.getElementById('plato-menu-row');
    const text = document.getElementById('plato-menu-text');
    const sub = document.getElementById('plato-menu-sub');
    const menuDot = document.getElementById('plato-menu-dot');
    const headerDot = document.getElementById('plato-new-dot');
    const plainRow = document.getElementById('plato-menu-row-plain');
    const plainSub = document.getElementById('plato-menu-plain-sub');
    if (!row) return;

    if (!platoState.loaded || cloudState.sharedViewUid) {
        row.classList.add('hidden');
        if (plainRow) plainRow.classList.add('hidden');
        if (headerDot) headerDot.classList.add('hidden');
        return;
    }

    const newCount = getNewPlatoItems().length;
    const total = platoState.items.length;
    const wishCount = platoState.wishMatches.size;
    const unseenWish = getUnseenWishCount();
    row.classList.remove('hidden');
    text.classList.toggle('text-burnt', unseenWish > 0);
    text.classList.toggle('text-ink', unseenWish === 0);
    if (wishCount > 0) {
        // Platen van je verlanglijst gaan voor.
        text.textContent = `${wishCount} ${wishCount === 1 ? 'plaat' : 'platen'} van je verlanglijst in de aanbieding bij Plato`;
        sub.textContent = newCount > 0
            ? `En ${newCount} ${newCount === 1 ? 'nieuwe aanbieding' : 'nieuwe aanbiedingen'} • ${total} in totaal`
            : `${total} aanbiedingen in totaal`;
    } else if (newCount > 0) {
        text.textContent = `${newCount} ${newCount === 1 ? 'nieuwe plaat' : 'nieuwe platen'} in de aanbieding bij Plato`;
        sub.textContent = `Bekijk ze en zet ze in je Gezocht-bak • ${total} aanbiedingen in totaal`;
    } else {
        text.textContent = 'Aanbiedingen bij Plato';
        sub.textContent = `${total} platen in de aanbieding • geen nieuwe sinds je laatste bezoek`;
    }
    const showDot = unseenWish > 0 || newCount > 0;
    menuDot.classList.toggle('hidden', !showDot);
    if (headerDot) headerDot.classList.toggle('hidden', !showDot);
    // Bovenaan alleen als er iets nieuws is; anders een gewone regel onder Mijn bak.
    row.classList.toggle('hidden', !showDot);
    if (plainRow) plainRow.classList.toggle('hidden', showDot);
    if (plainSub) {
        plainSub.textContent = wishCount > 0
            ? `${wishCount} van je verlanglijst · ${total} in totaal`
            : `${total} platen in de aanbieding`;
    }
}

function openPlatoModal() {
    if (!platoState.loaded) return;
    const newItems = getNewPlatoItems();
    // Wat nu nieuw is, blijft tijdens dit bezoek als "Nieuw" zichtbaar.
    platoState.newIdsAtOpen = new Set(newItems.map(it => String(it.id)));
    const unseenWish = getUnseenWishCount();
    platoState.filter = unseenWish > 0 || (platoState.wishMatches.size > 0 && newItems.length === 0)
        ? 'wish'
        : (newItems.length > 0 ? 'new' : 'all');
    platoState.query = '';
    document.getElementById('plato-search-input').value = '';

    // Gezien: het bolletje verdwijnt.
    if (platoState.meta && platoState.meta.runDate) {
        localStorage.setItem(PLATO_SEEN_KEY, platoState.meta.runDate);
    }
    markWishMatchesSeen();
    updatePlatoIndicators();

    document.getElementById('auth-modal').classList.add('hidden');
    document.getElementById('plato-modal').classList.remove('hidden');
    renderPlatoModal();
    document.getElementById('plato-modal-body').scrollTop = 0;
}

function closePlatoModal() {
    const modal = document.getElementById('plato-modal');
    if (modal) modal.classList.add('hidden');
}

function formatEuro(value) {
    if (typeof value !== 'number' || !isFinite(value)) return '';
    return '€ ' + value.toFixed(2).replace('.', ',');
}

function formatPlatoDate(isoDate) {
    if (!isoDate) return '';
    const [y, m, d] = isoDate.split('-').map(Number);
    if (!y || !m || !d) return '';
    return new Date(y, m - 1, d).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' }).replace('.', '');
}

function renderPlatoModal() {
    const body = document.getElementById('plato-modal-body');
    const bar = document.getElementById('plato-filter-bar');
    const sub = document.getElementById('plato-modal-sub');
    if (!body || !bar) return;

    const newIds = platoState.newIdsAtOpen || new Set();
    const matchIndex = buildRecordMatchIndex();
    const inBakMap = new Map();
    platoState.items.forEach(it => {
        const rec = findRecordForOffer(it, matchIndex);
        if (rec) inBakMap.set(String(it.id), rec);
    });
    const wishOfferIds = new Set([...platoState.wishMatches.values()].map(it => String(it.id)));

    const updated = platoState.meta && platoState.meta.updatedAt
        ? new Date(platoState.meta.updatedAt).toLocaleString('nl-NL', { weekday: 'long', hour: '2-digit', minute: '2-digit' })
        : '';
    sub.textContent = `${platoState.items.length} platen${updated ? ' • bijgewerkt ' + updated : ''}`;

    const filters = [
        { key: 'new', label: `Nieuw (${newIds.size})` },
        ...(wishOfferIds.size ? [{ key: 'wish', label: `Verlanglijst (${wishOfferIds.size})` }] : []),
        { key: 'all', label: `Alle (${platoState.items.length})` }
    ];
    if (!filters.some(f => f.key === platoState.filter)) platoState.filter = 'all';
    bar.innerHTML = filters.map(f => `
                <button type="button" data-action="plato-filter" data-filter="${f.key}"
                    class="px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${platoState.filter === f.key ? 'bg-walnut text-paper' : 'text-walnut hover:bg-walnut/10'}">
                    ${escapeHtml(f.label)}
                </button>`).join('');

    let list = platoState.items;
    if (platoState.filter === 'new') list = list.filter(it => newIds.has(String(it.id)));
    if (platoState.filter === 'wish') list = list.filter(it => wishOfferIds.has(String(it.id)));
    const q = normalizeForMatch(platoState.query);
    if (q) list = list.filter(it => normalizeForMatch(`${it.a} ${it.t}`).includes(q));

    if (list.length === 0) {
        const msg = platoState.filter === 'new' && !q
            ? 'Geen nieuwe aanbiedingen sinds je laatste bezoek. Kijk bij "Alle" voor het hele aanbod.'
            : 'Geen aanbiedingen gevonden.';
        body.innerHTML = `<p class="py-10 text-center text-sm text-walnut/80">${msg}</p>`;
        return;
    }

    const MAX_SHOWN = 120;
    const shown = list.slice(0, MAX_SHOWN);
    body.innerHTML = `
                <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    ${shown.map(it => renderPlatoCard(it, newIds.has(String(it.id)), inBakMap.get(String(it.id)) || null)).join('')}
                </div>
                ${list.length > MAX_SHOWN ? `<p class="mt-4 text-center text-xs text-walnut/80">Nog ${list.length - MAX_SHOWN} platen. Gebruik het zoekveld om verder te zoeken.</p>` : ''}
            `;
}

function renderPlatoCard(it, isNew, record) {
    const cover = sanitizeImageUrl(it.img);
    const platoUrl = sanitizeAudioUrl(PLATO_BASE + String(it.u || `/article/${it.id}`));
    const meta = [it.f, it.y].filter(Boolean).join(' · ');
    const statusLabel = record ? getRecordStatusBadge(record).label : '';
    const addButton = record
        ? `<button type="button" data-action="plato-open-record" data-id="${escapeHtml(record.id)}" class="w-full py-1.5 px-2 rounded-lg text-[11px] font-bold bg-olive/15 text-olive border border-olive/30 cursor-pointer">✓ In je bak (${escapeHtml(statusLabel)})</button>`
        : `<button type="button" data-action="plato-add" data-id="${escapeHtml(String(it.id))}" class="w-full py-1.5 px-2 rounded-lg text-[11px] font-bold bg-burnt hover:bg-burnt-hover text-paper transition cursor-pointer">+ Gezocht</button>`;

    return `
                <div data-hoes-kaart class="flex flex-col bg-cardboard/60 border border-walnut/20 rounded-2xl overflow-hidden min-w-0">
                    <a href="${escapeHtml(platoUrl)}" target="_blank" rel="noopener" class="relative block aspect-square bg-vinyl" title="Bekijk bij Plato">
                        <img src="${escapeHtml(cover)}" alt="" loading="lazy" referrerpolicy="no-referrer" class="w-full h-full object-cover" onerror="this.onerror=null;this.src=FALLBACK_COVER;">
                        ${isNew ? '<span class="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-burnt text-paper font-mono text-[10px] font-bold uppercase">Nieuw</span>' : ''}
                        ${it.p ? `<span class="absolute bottom-2 right-2 px-2 py-0.5 rounded-lg bg-paper text-ink font-mono text-xs font-bold shadow">${escapeHtml(formatEuro(it.p))}</span>` : ''}
                    </a>
                    <div class="p-2.5 flex flex-col gap-2 flex-1">
                        <div class="min-w-0 flex-1">
                            <p class="text-sm font-bold text-ink leading-tight line-clamp-2" title="${escapeHtml(it.t)}">${escapeHtml(it.t)}</p>
                            <p class="text-xs text-walnut truncate mt-0.5" title="${escapeHtml(it.a)}">${escapeHtml(it.a)}</p>
                            <p class="text-[10px] font-mono text-walnut/75 mt-0.5 truncate">
                                ${escapeHtml(meta)}${it.op ? ` · <span class="line-through">${escapeHtml(formatEuro(it.op))}</span>` : ''}
                                ${isNew && it.fs ? ` · sinds ${escapeHtml(formatPlatoDate(it.fs))}` : ''}
                            </p>
                        </div>
                        ${addButton}
                    </div>
                </div>`;
}

// Zoekt de plaat in iTunes (met tracklist): eerst op barcode, dan op artiest en titel.
// Staat hij daar niet, dan komt hij met de gegevens en de hoes van Plato in je bak.
async function addPlatoOffer(offerId, btn) {
    if (cloudState.sharedViewUid) { showToast('Dit is een alleen-lezen weergave.', 'info'); return; }
    const offer = platoState.byId.get(String(offerId));
    if (!offer) return;

    const existing = findRecordForOffer(offer);
    if (existing) {
        closePlatoModal();
        openDetailModal(existing.id);
        return;
    }

    if (btn) { btn.disabled = true; btn.textContent = 'Zoeken...'; }

    let itunesAlbum = null;
    if (/^\d{8,14}$/.test(offer.ean || '')) {
        for (const country of ['NL', 'US']) {
            try {
                const data = await fetchItunesData(`https://itunes.apple.com/lookup?upc=${offer.ean}&country=${country}`);
                const hit = Array.isArray(data.results) ? data.results.find(r => r.wrapperType === 'collection' && r.collectionId) : null;
                if (hit) { itunesAlbum = hit; break; }
            } catch (e) { /* volgende proberen */ }
        }
    }

    // Geen barcode: zoek op artiest en titel en neem alleen een exacte match.
    // Plato kapt lange titels af ("... to Fleetwood M"); dan is een gelijk begin genoeg.
    if (!itunesAlbum) {
        const titel = cleanSearchText(offer.t) || offer.t;
        const wantArtist = normalizeArtist(offer.a);
        const wantTitle = normalizeForMatch(titel);
        const afgekapt = String(offer.t).length >= 50;
        // Bij een afgekapte titel houdt het laatste, halve woord de zoekopdracht tegen.
        const zoekTitel = afgekapt ? titel.replace(/\s+\S+$/, '') : titel;
        const term = encodeURIComponent(wantArtist === 'various' ? zoekTitel : `${offer.a} ${zoekTitel}`);
        const past = (r) => {
            if (!r.collectionId || normalizeArtist(r.artistName) !== wantArtist) return false;
            const gevonden = normalizeForMatch(r.collectionName);
            return gevonden === wantTitle || (afgekapt && gevonden.startsWith(wantTitle));
        };
        try {
            for (const country of ['NL', 'US']) {
                const data = await fetchItunesData(`https://itunes.apple.com/search?term=${term}&country=${country}&entity=album&limit=15`);
                itunesAlbum = (Array.isArray(data.results) ? data.results : []).find(past) || null;
                if (itunesAlbum) break;
            }
        } catch (e) { /* dan met de gegevens van Plato */ }
    }

    const already = itunesAlbum && state.records.find(r => String(r.collectionId) === String(itunesAlbum.collectionId));
    if (already) {
        closePlatoModal();
        openDetailModal(already.id);
        showToast('Deze LP staat al in je platenbak.', 'info');
        return;
    }

    const details = itunesAlbum
        ? await fetchSearchResultDetails({ ...itunesAlbum, source: 'itunes' })
        : {
            collectionId: '',
            artist: offer.a || 'Onbekende artiest',
            album: offer.t || 'Onbekend album',
            artwork: offer.img,
            releaseDate: '',
            releaseYear: offer.y ? String(offer.y) : '',
            genre: '',
            copyright: '',
            totalDurationMs: 0,
            explicit: false,
            tracks: []
        };
    const priceNote = offer.p ? `Plato-aanbieding ${formatEuro(offer.p)} (${formatPlatoDate(platoState.meta && platoState.meta.runDate)})` : '';
    const newRecord = {
        id: 'lp-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
        collectionId: details.collectionId,
        artist: details.artist,
        album: details.album,
        artwork: sanitizeImageUrl(details.artwork),
        releaseDate: details.releaseDate,
        releaseYear: details.releaseYear,
        genre: details.genre,
        copyright: details.copyright,
        note: priceNote,
        totalDurationMs: details.totalDurationMs,
        explicit: details.explicit,
        tracks: stripTracksForStorage(details.tracks),
        purchased: false,
        borrowed: false,
        borrowedFrom: '',
        addedAt: Date.now()
    };

    const opslaan = zetInBakMetVlucht(newRecord, hoesBijKnop(btn));
    renderPlatoModal();
    await opslaan;
}

function searchPlatoOffer(offerId) {
    const offer = platoState.byId.get(String(offerId));
    if (!offer) return;
    closePlatoModal();
    searchAlbums(`${offer.a} - ${cleanSearchText(offer.t) || offer.t}`);
}
