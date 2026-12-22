/* De Platenbak: Koppelt knoppen en velden aan de functies en start de app. Als laatste van de app-bestanden laden. */

// =====================================================================
// EVENT LISTENERS & HULPFUNCTIES
// =====================================================================
function syncBorrowedInputVisibility() {
    const cb = document.getElementById('manual-borrowed');
    const wrap = document.getElementById('manual-borrowed-from-wrap');
    if (!cb || !wrap) return;
    wrap.classList.toggle('hidden', !cb.checked);
}

function bindEvents() {
    const apiInput = document.getElementById('api-search-input');
    const clearApiBtn = document.getElementById('clear-api-search-btn');

    apiInput.addEventListener('input', (e) => {
        clearApiBtn.classList.toggle('hidden', e.target.value.length === 0);
    });

    clearApiBtn.addEventListener('click', () => {
        apiInput.value = '';
        clearApiBtn.classList.add('hidden');
        apiInput.focus();
    });

    // ---- Toevoegscherm: zoeken tijdens het typen ----
    const addInput = document.getElementById('add-search-input');
    const clearAddBtn = document.getElementById('clear-add-search-btn');
    const addModal = document.getElementById('search-modal');
    let liveTimer = null;
    let laatsteLive = '';
    const LIVE_PAUZE = 500;   // ms na de laatste letter
    const LIVE_MIN = 3;       // pas zoeken vanaf 3 tekens

    const openToevoegScherm = (tekst = '') => {
        if (cloudState.sharedViewUid) { showToast('Zoeken & toevoegen is uitgeschakeld in een gedeelde bak.', 'info'); return false; }
        const wasDicht = addModal.classList.contains('hidden');
        addModal.classList.remove('hidden');
        if (tekst) addInput.value = tekst;
        clearAddBtn.classList.toggle('hidden', !addInput.value);
        if (!addInput.value.trim()) toonToevoegUitleg();
        // Direct in de tik focussen, anders komt het toetsenbord op de iPhone niet omhoog
        addInput.focus();
        const eind = addInput.value.length;
        if (wasDicht && !tekst && eind) addInput.select();
        else addInput.setSelectionRange(eind, eind);
        return true;
    };
    const liveZoeken = () => {
        clearTimeout(liveTimer);
        const q = addInput.value.trim();
        clearAddBtn.classList.toggle('hidden', addInput.value.length === 0);
        if (!q) { laatsteLive = ''; toonToevoegUitleg(); return; }
        if (q.length < LIVE_MIN) return;
        liveTimer = setTimeout(() => {
            if (q === laatsteLive || addModal.classList.contains('hidden')) return;
            laatsteLive = q;
            searchAlbums(q, { live: true });
        }, LIVE_PAUZE);
    };

    document.getElementById('open-add-btn').addEventListener('click', () => openToevoegScherm());
    addInput.addEventListener('input', liveZoeken);
    clearAddBtn.addEventListener('click', () => {
        addInput.value = '';
        laatsteLive = '';
        clearTimeout(liveTimer);
        clearAddBtn.classList.add('hidden');
        toonToevoegUitleg();
        addInput.focus();
    });
    document.getElementById('add-search-form').addEventListener('submit', (e) => {
        e.preventDefault();
        clearTimeout(liveTimer);
        const q = addInput.value.trim();
        if (!q) { showToast('Typ eerst een artiest of albumnaam.', 'info'); return; }
        addInput.blur();   // toetsenbord weg, zodat je de resultaten ziet
        const body = document.getElementById('search-results-body');
        if (q === laatsteLive && body.dataset.zoekterm === q) return;
        laatsteLive = q;
        searchAlbums(q);
    });

    // Computer: typ je in het veld bovenin, dan gaat het toevoegscherm open en typ je daar verder
    let kopTimer = null;
    const naarToevoegScherm = () => {
        const q = apiInput.value;
        apiInput.value = '';
        clearApiBtn.classList.add('hidden');
        if (openToevoegScherm(q)) liveZoeken();
    };
    apiInput.addEventListener('input', () => {
        clearTimeout(kopTimer);
        if (apiInput.value.trim().length >= LIVE_MIN) kopTimer = setTimeout(naarToevoegScherm, LIVE_PAUZE);
    });
    document.getElementById('api-search-form').addEventListener('submit', (e) => {
        e.preventDefault();
        clearTimeout(kopTimer);
        if (cloudState.sharedViewUid) { showToast('Zoeken & toevoegen is uitgeschakeld in een gedeelde bak.', 'info'); return; }
        const query = apiInput.value.trim();
        if (!query) {
            showToast('Typ eerst een artiest of albumnaam.', 'info');
            apiInput.focus();
            return;
        }
        apiInput.value = '';
        clearApiBtn.classList.add('hidden');
        laatsteLive = query;
        searchAlbums(query);
    });

    document.querySelectorAll('.status-tab').forEach(btn => {
        btn.addEventListener('click', () => {
            // Nog eens tikken op de tab waar je al bent: lijst schuift in één beweging naar boven
            if (btn.getAttribute('data-status') === state.statusFilter) {
                const rustig = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: rustig ? 'auto' : 'smooth' });
                return;
            }
            state.statusFilter = btn.getAttribute('data-status');
            render();
        });
    });

    const localInput = document.getElementById('local-filter-input');
    // Op de telefoon is de zoekbalk smal naast de Filter-knop: daar een korte hint
    const zoekHint = window.matchMedia ? window.matchMedia('(min-width: 640px)') : null;
    const zetZoekHint = () => { localInput.placeholder = 'Zoek in je bak'; };
    zetZoekHint();
    if (zoekHint && zoekHint.addEventListener) zoekHint.addEventListener('change', zetZoekHint);
    const clearLocalBtn = document.getElementById('clear-local-filter-btn');

    localInput.addEventListener('input', (e) => {
        state.localQuery = e.target.value;
        clearLocalBtn.classList.toggle('hidden', e.target.value.length === 0);
        render();
    });

    clearLocalBtn.addEventListener('click', () => {
        localInput.value = '';
        state.localQuery = '';
        clearLocalBtn.classList.add('hidden');
        render();
        localInput.focus();
    });

    document.getElementById('view-grid-btn').addEventListener('click', () => {
        state.viewMode = 'grid';
        localStorage.setItem(VIEW_MODE_KEY, 'grid');
        render();
    });
    document.getElementById('view-bak-btn').addEventListener('click', () => {
        state.viewMode = 'bak';
        localStorage.setItem(VIEW_MODE_KEY, 'bak');
        render();
    });
    document.getElementById('view-list-btn').addEventListener('click', () => {
        state.viewMode = 'list';
        localStorage.setItem(VIEW_MODE_KEY, 'list');
        render();
    });

    document.getElementById('sort-select').addEventListener('change', (e) => {
        state.sortBy = e.target.value;
        render();
    });

    // Filterpaneel
    document.getElementById('facet-filter-btn').addEventListener('click', openFacetPanel);
    document.getElementById('facet-close-btn').addEventListener('click', closeFacetPanel);
    document.getElementById('facet-apply-btn').addEventListener('click', closeFacetPanel);
    document.getElementById('facet-modal').addEventListener('click', (e) => {
        if (e.target.id === 'facet-modal') { closeFacetPanel(); return; }
        const chip = e.target.closest('.facet-chip');
        if (!chip) return;
        const set = huidigeFacetKeuze()[chip.dataset.facetSoort];
        const waarde = chip.dataset.facetWaarde;
        if (set.has(waarde)) set.delete(waarde); else set.add(waarde);
        render();
        // Focus terug op dezelfde knop na het opnieuw tekenen
        const zelfde = [...document.querySelectorAll('#facet-body .facet-chip')]
            .find(c => c.dataset.facetSoort === chip.dataset.facetSoort && c.dataset.facetWaarde === waarde);
        if (zelfde) zelfde.focus({ preventScroll: true });
    });
    document.addEventListener('click', (e) => {
        if (e.target.closest('[data-facet-clear]')) clearFacets();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeFacetPanel();
    });

    document.getElementById('reset-filters-btn').addEventListener('click', () => {
        state.statusFilter = 'all';
        state.localQuery = '';
        localInput.value = '';
        clearLocalBtn.classList.add('hidden');
        render();
    });

    document.querySelectorAll('.account-tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            setAccountTab(btn.getAttribute('data-account-tab'));
        });
    });

    document.getElementById('manual-borrowed').addEventListener('change', syncBorrowedInputVisibility);

    const closeAuthModal = () => document.getElementById('auth-modal').classList.add('hidden');
    const closeSearchModal = () => document.getElementById('search-modal').classList.add('hidden');
    const closeDetailModalNow = () => {
        stopAudioPreview();
        state.activeDetailRecordId = null;
        const headerActions = document.getElementById('detail-header-actions');
        if (headerActions) headerActions.classList.add('hidden');
        document.getElementById('detail-modal').classList.add('hidden');
    };
    const closeDetailModal = () => closeDetailAnimated(closeDetailModalNow);
    const closeManualModal = () => document.getElementById('manual-modal').classList.add('hidden');

    document.getElementById('detail-edit-header-btn').addEventListener('click', () => {
        if (state.activeDetailRecordId) {
            openEditRecordModal(state.activeDetailRecordId);
        }
    });

    document.getElementById('detail-delete-header-btn').addEventListener('click', () => {
        if (state.activeDetailRecordId) {
            deleteRecord(state.activeDetailRecordId, true);
        }
    });

    document.getElementById('open-auth-btn').addEventListener('click', () => {
        if (cloudState.sharedViewUid) {
            window.location.href = `${window.location.origin}${window.location.pathname}`;
            return;
        }
        openMenu('main');
    });
    document.getElementById('close-auth-modal').addEventListener('click', closeAuthModal);
    document.getElementById('tab-login-btn').addEventListener('click', () => setAuthModalTab('login'));
    document.getElementById('tab-register-btn').addEventListener('click', () => setAuthModalTab('register'));
    document.getElementById('auth-form').addEventListener('submit', handleAuthFormSubmit);
    document.getElementById('profile-name-form').addEventListener('submit', handleUpdateDisplayName);
    document.getElementById('app-feedback-form').addEventListener('submit', handleFeedbackSubmit);
    document.querySelectorAll('.feedback-star-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            setFeedbackRating(Number(btn.getAttribute('data-star')) || 5);
        });
    });
    if (navigator.share) {
        const setLabel = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
        setLabel('copy-share-link-label', 'Deel deellink');
        setLabel('copy-whatsapp-list-label', 'Deel mijn lijst');
        setLabel('copy-whatsapp-guest-label', 'Deel huidige lijst');
    }
    document.getElementById('copy-share-link-btn').addEventListener('click', copyShareLink);
    document.getElementById('copy-whatsapp-list-btn').addEventListener('click', copyWhatsAppList);
    document.getElementById('copy-whatsapp-guest-btn').addEventListener('click', copyWhatsAppList);
    document.getElementById('logout-btn').addEventListener('click', handleLogout);
    document.getElementById('merge-local-to-cloud-btn').addEventListener('click', async () => {
        if (cloudState.localBackupRecords.length > 0) {
            state.records = cloudState.localBackupRecords.slice();
            await saveRecords();
            render();
            updateCloudStatusUI('Gesynchroniseerd');
            showToast('Lokale platen overgezet naar je cloud-account!');
        }
    });

    document.getElementById('close-search-modal').addEventListener('click', closeSearchModal);
    document.getElementById('close-plato-modal').addEventListener('click', closePlatoModal);
    document.getElementById('plato-menu-row').addEventListener('click', openPlatoModal);
    document.getElementById('plato-menu-row-plain').addEventListener('click', openPlatoModal);
    document.getElementById('plato-search-input').addEventListener('input', (e) => {
        platoState.query = e.target.value;
        renderPlatoModal();
    });
    document.getElementById('close-detail-modal').addEventListener('click', closeDetailModal);
    document.getElementById('close-manual-modal').addEventListener('click', closeManualModal);
    document.getElementById('cancel-manual-btn').addEventListener('click', closeManualModal);

    ['auth-modal', 'search-modal', 'detail-modal', 'manual-modal', 'plato-modal'].forEach(id => {
        const el = document.getElementById(id);
        el.addEventListener('click', (e) => {
            if (e.target === el) {
                if (id === 'detail-modal') closeDetailModal();
                else el.classList.add('hidden');
            }
        });
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeAuthModal();
            closePlatoModal();
            closeSearchModal();
            closeDetailModal();
            closeManualModal();
        }
    });

    const openManualModal = () => {
        if (cloudState.sharedViewUid) { showToast('Dit is een alleen-lezen weergave.', 'info'); return; }
        closeSearchModal();
        document.getElementById('manual-edit-id').value = '';
        document.getElementById('manual-modal-title').textContent = 'LP Handmatig Toevoegen';
        document.getElementById('manual-submit-btn').textContent = 'Zet in platenbak';
        document.getElementById('manual-add-form').reset();
        syncBorrowedInputVisibility();
        document.getElementById('manual-modal').classList.remove('hidden');
        document.getElementById('manual-artist').focus();
    };

    document.getElementById('open-manual-btn').addEventListener('click', openManualModal);
    document.getElementById('switch-to-manual-btn').addEventListener('click', openManualModal);

    document.getElementById('manual-add-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        if (cloudState.sharedViewUid) { showToast('Dit is een alleen-lezen weergave.', 'info'); return; }
        const editId = document.getElementById('manual-edit-id').value.trim();
        const artist = document.getElementById('manual-artist').value.trim();
        const album = document.getElementById('manual-album').value.trim();
        const year = document.getElementById('manual-year').value.trim();
        const genre = document.getElementById('manual-genre').value.trim();
        const copyright = document.getElementById('manual-copyright').value.trim();
        const note = document.getElementById('manual-note').value.trim();
        const cover = document.getElementById('manual-cover').value.trim();
        const rawTracks = document.getElementById('manual-tracks').value;
        const isPurchased = document.getElementById('manual-purchased').checked;
        const isBorrowed = document.getElementById('manual-borrowed').checked;
        const borrowedFrom = isBorrowed ? document.getElementById('manual-borrowed-from').value.trim().slice(0, 120) : '';

        if (!artist || !album) return;

        const safeCover = sanitizeImageUrl(cover);

        const parsedTrackTitles = rawTracks
            .split('\n')
            .map(line => line.trim())
            .filter(Boolean);

        if (editId) {
            const existing = state.records.find(r => r.id === editId);
            if (existing) {
                const oldTracks = Array.isArray(existing.tracks) ? existing.tracks : [];
                const updatedTracks = parsedTrackTitles.map((title, idx) => {
                    const prevMatch = oldTracks.find(t => t.title.toLowerCase() === title.toLowerCase()) || oldTracks[idx];
                    const sameTitle = prevMatch && prevMatch.title.toLowerCase() === title.toLowerCase();
                    return {
                        title,
                        durationMs: sameTitle ? (prevMatch.durationMs || 0) : 0
                    };
                });

                existing.artist = artist;
                existing.album = album;
                existing.releaseYear = year || '';
                existing.releaseDate = year ? `${year}-01-01` : '';
                existing.genre = genre;
                existing.copyright = copyright;
                existing.note = note;
                existing.artwork = safeCover;
                existing.tracks = updatedTracks;
                if (Boolean(existing.purchased) !== isPurchased || Boolean(existing.borrowed) !== isBorrowed) existing.statusAt = Date.now();
                existing.purchased = isPurchased;
                existing.borrowed = isBorrowed;
                existing.borrowedFrom = borrowedFrom;

                await saveRecords();
                render();
                closeManualModal();
                openDetailModal(editId);
                showToast(`"${album}" bijgewerkt!`);
                return;
            }
        }

        const tracks = parsedTrackTitles.map(title => ({ title, durationMs: 0 }));

        const newRecord = {
            id: 'manual-' + Date.now(),
            artist,
            album,
            artwork: safeCover,
            releaseDate: year ? `${year}-01-01` : '',
            releaseYear: year || '',
            genre: genre,
            copyright: copyright,
            note: note,
            totalDurationMs: 0,
            explicit: false,
            tracks,
            purchased: isPurchased,
            borrowed: isBorrowed,
            borrowedFrom,
            addedAt: Date.now()
        };

        state.records.unshift(newRecord);
        await saveRecords();
        render();

        e.target.reset();
        syncBorrowedInputVisibility();
        closeManualModal();
        showToast(`"${album}" handmatig toegevoegd!`);
    });

    document.getElementById('export-btn').addEventListener('click', exportWishlist);
    document.getElementById('import-input').addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
            importWishlist(e.target.files[0]);
            e.target.value = '';
        }
    });
}

function openEditRecordModal(recordId) {
    if (cloudState.sharedViewUid) { showToast('Dit is een alleen-lezen weergave.', 'info'); return; }
    const record = state.records.find(r => r.id === recordId);
    if (!record) return;

    stopAudioPreview();
    document.getElementById('detail-modal').classList.add('hidden');
    document.getElementById('manual-edit-id').value = record.id;
    document.getElementById('manual-modal-title').textContent = 'LP Bewerken';
    document.getElementById('manual-submit-btn').textContent = 'Wijzigingen opslaan';

    document.getElementById('manual-artist').value = record.artist || '';
    document.getElementById('manual-album').value = record.album || '';
    document.getElementById('manual-year').value = record.releaseYear || extractYear(record.releaseDate) || '';
    document.getElementById('manual-genre').value = record.genre || '';
    document.getElementById('manual-copyright').value = record.copyright || '';
    document.getElementById('manual-note').value = record.note || '';
    document.getElementById('manual-cover').value = (record.artwork && record.artwork !== FALLBACK_COVER) ? record.artwork : '';
    document.getElementById('manual-tracks').value = Array.isArray(record.tracks)
        ? record.tracks.map(t => t.title).join('\n')
        : '';
    document.getElementById('manual-purchased').checked = Boolean(record.purchased);
    document.getElementById('manual-borrowed').checked = Boolean(record.borrowed);
    document.getElementById('manual-borrowed-from').value = record.borrowedFrom || '';
    syncBorrowedInputVisibility();

    document.getElementById('manual-modal').classList.remove('hidden');
    document.getElementById('manual-artist').focus();
}

window.addEventListener('DOMContentLoaded', initApp);
