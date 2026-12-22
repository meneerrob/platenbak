/* De Platenbak: Platen wijzigen, verwijderen, exporteren en importeren. */

// =====================================================================
// CRUD ACTIES (GEKOCHT / VERWIJDEREN MET BEVESTIGING & UNDO / EXPORT / IMPORT)
// =====================================================================
async function togglePurchased(recordId, refreshDetailModal = false) {
    if (cloudState.sharedViewUid) { showToast('Dit is een alleen-lezen weergave.', 'info'); return; }
    const record = state.records.find(r => r.id === recordId);
    if (!record) return;

    record.purchased = !record.purchased;
    record.statusAt = Date.now();
    await saveRecords();
    render();

    if (refreshDetailModal) {
        openDetailModal(recordId);
    }

    showToast(
        record.purchased
            ? `"${record.album}" gemarkeerd als gekocht!`
            : `"${record.album}" teruggezet naar gezocht.`
    );
}

// Zet een plaat op Gezocht, Gekocht of Geleend vanuit de schakelaar in de details.
async function setRecordStatus(recordId, status) {
    if (cloudState.sharedViewUid) { showToast('Dit is een alleen-lezen weergave.', 'info'); return; }
    const record = state.records.find(r => r.id === recordId);
    if (!record || !['wanted', 'purchased', 'borrowed'].includes(status)) return;
    const current = record.purchased ? 'purchased' : (record.borrowed ? 'borrowed' : 'wanted');
    if (current === status) return;

    record.purchased = status === 'purchased';
    record.borrowed = status === 'borrowed';
    record.statusAt = Date.now();
    if (!record.borrowed) record.borrowedFrom = '';

    const scroller = document.getElementById('detail-modal-body');
    const scrollTop = scroller ? scroller.scrollTop : 0;
    render();
    openDetailModal(recordId);
    if (scroller) scroller.scrollTop = scrollTop;
    await saveRecords();

    const messages = {
        wanted: `"${record.album}" staat weer op gezocht.`,
        purchased: `"${record.album}" gemarkeerd als gekocht!`,
        borrowed: `"${record.album}" gemarkeerd als geleend. Van wie, vul je in via bewerken.`
    };
    showToast(messages[status]);
}

async function deleteRecord(recordId, closeDetailAfter = false) {
    if (cloudState.sharedViewUid) { showToast('Dit is een alleen-lezen weergave.', 'info'); return; }
    const index = state.records.findIndex(r => r.id === recordId);
    if (index === -1) return;

    const removed = state.records[index];
    const confirmed = await appConfirm(
        'Plaat verwijderen?',
        `"${removed.album}" van ${removed.artist} wordt uit je platenbak gehaald.`,
        'Verwijderen',
        true
    );
    if (!confirmed) return;
    // De lijst kan veranderd zijn terwijl het venster openstond.
    const currentIndex = state.records.findIndex(r => r.id === recordId);
    if (currentIndex === -1) return;

    lastDeletedBackup = { record: removed, index: currentIndex };

    if (state.playingRecordId === recordId) {
        stopAudioPreview();
    }

    state.records.splice(currentIndex, 1);
    await saveRecords();
    render();

    if (closeDetailAfter) {
        document.getElementById('detail-modal').classList.add('hidden');
        state.activeDetailRecordId = null;
    }

    showToast(`"${removed.album}" verwijderd.`, 'info', {
        undoCallback: async () => {
            if (!lastDeletedBackup) return;
            const insertAt = Math.min(lastDeletedBackup.index, state.records.length);
            state.records.splice(insertAt, 0, lastDeletedBackup.record);
            await saveRecords();
            render();
            showToast(`"${lastDeletedBackup.record.album}" hersteld!`);
            lastDeletedBackup = null;
        }
    });
}

function exportWishlist() {
    const dataStr = JSON.stringify(state.records, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateSlug = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `platenbak-wishlist-${dateSlug}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Wishlist geëxporteerd als JSON-bestand.');
}

function normalizeImportedRecord(item) {
    if (!item || typeof item !== 'object') return null;
    const artist = String(item.artist || '').trim();
    const album = String(item.album || '').trim();
    if (!artist || !album) return null;

    const tracks = stripTracksForStorage(item.tracks);

    const rawId = String(item.id || '');
    const id = /^[A-Za-z0-9_-]{1,64}$/.test(rawId)
        ? rawId
        : 'imp-' + Date.now() + '-' + Math.random().toString(36).substring(2, 8);

    const borrowed = Boolean(item.borrowed);
    const borrowedFrom = borrowed ? String(item.borrowedFrom || '').trim().slice(0, 120) : '';

    return {
        id,
        collectionId: item.collectionId != null ? String(item.collectionId) : '',
        artist,
        album,
        artwork: sanitizeImageUrl(item.artwork),
        releaseDate: String(item.releaseDate || ''),
        releaseYear: String(item.releaseYear || extractYear(item.releaseDate) || ''),
        genre: String(item.genre || ''),
        copyright: String(item.copyright || ''),
        note: String(item.note || '').trim().slice(0, 240),
        totalDurationMs: Number(item.totalDurationMs) || 0,
        explicit: Boolean(item.explicit),
        tracks,
        purchased: Boolean(item.purchased),
        borrowed,
        borrowedFrom,
        addedAt: Number(item.addedAt) || Date.now(),
        // Wanneer de status (gezocht/gekocht/geleend) voor het laatst wijzigde; 0 = onbekend.
        statusAt: Number(item.statusAt) || 0
    };
}

function recordIdentityKey(rec) {
    if (rec.collectionId) return 'c|' + rec.collectionId;
    return 'm|' + (rec.artist || '').toLowerCase().trim() + '|' + (rec.album || '').toLowerCase().trim();
}

function importWishlist(file) {
    if (cloudState.sharedViewUid) {
        showToast('Importeren kan niet in een gedeelde, alleen-lezen weergave.', 'info');
        return;
    }
    const reader = new FileReader();
    reader.onload = async (e) => {
        let validItems;
        try {
            const imported = JSON.parse(e.target.result);
            if (!Array.isArray(imported)) throw new Error('Ongeldig formaat');
            validItems = imported.map(normalizeImportedRecord).filter(Boolean);
            if (validItems.length === 0) throw new Error('Geen geldige platen in bestand');
        } catch (err) {
            showToast('Kon bestand niet importeren. Controleer of het een geldig JSON-bestand is.', 'error');
            return;
        }

        const existingKeys = new Set(state.records.map(recordIdentityKey));
        const newItems = validItems.filter(r => !existingKeys.has(recordIdentityKey(r)));
        const hasExisting = state.records.length > 0;

        if (!hasExisting) {
            state.records = validItems;
            await saveRecords();
            render();
            showToast(`${validItems.length} platen geïmporteerd!`);
            return;
        }

        const choice = await showAppDialog({
            title: 'Back-up herstellen',
            message: `Het bestand bevat ${validItems.length} platen, waarvan ${newItems.length} nieuw.\n\n` +
                `Wil je de nieuwe platen toevoegen aan je huidige bak (${state.records.length} platen), ` +
                `of je hele bak vervangen door het bestand?`,
            buttons: [
                { label: 'Annuleren', value: null, style: 'cancel' },
                { label: 'Alles vervangen', value: 'replace', style: 'secondary' },
                { label: 'Nieuwe toevoegen', value: 'merge', style: 'primary' }
            ]
        });

        if (!choice) {
            showToast('Import geannuleerd.', 'info');
            return;
        }

        if (choice === 'merge') {
            if (newItems.length === 0) {
                showToast('Alle platen uit het bestand staan al in je bak.', 'info');
                return;
            }
            state.records = [...newItems, ...state.records];
            await saveRecords();
            render();
            showToast(`${newItems.length} nieuwe platen toegevoegd!`);
            return;
        }

        const replaceOk = await appConfirm(
            'Hele bak vervangen?',
            `Je ${state.records.length} platen worden vervangen door de ${validItems.length} platen uit het bestand. ` +
            `Dit overschrijft ook je cloud-opslag en je deellink.`,
            'Vervangen',
            true
        );
        if (!replaceOk) {
            showToast('Import geannuleerd.', 'info');
            return;
        }
        const previous = state.records.slice();
        state.records = validItems;
        await saveRecords();
        render();
        showToast(`Bak vervangen door ${validItems.length} platen.`, 'info', {
            undoCallback: async () => {
                state.records = previous;
                await saveRecords();
                render();
                showToast('Vorige bak hersteld.');
            }
        });
    };
    reader.readAsText(file);
}
