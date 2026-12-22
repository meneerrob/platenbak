/* De Platenbak: Fragmenten afspelen. */

// =====================================================================
// AUDIO PREVIEW SPELER (ZONDER SCROLL-RESET IN DETAIL MODAL)
// =====================================================================
function initAudioPlayer() {
    previewAudio.addEventListener('ended', () => {
        state.playingRecordId = null;
        state.playingTrackIndex = null;
        syncPlayStateUI();
    });
    previewAudio.addEventListener('pause', () => {
        syncPlayStateUI();
    });
    previewAudio.addEventListener('play', () => {
        syncPlayStateUI();
    });
}

function toggleTrackPreview(recordId, trackIndex, directPreviewUrl = '') {
    let safeUrl = sanitizeAudioUrl(directPreviewUrl);
    if (!safeUrl && recordId) {
        const record = state.records.find(r => r.id === recordId);
        safeUrl = sanitizeAudioUrl(findCachedPreviewUrl(record, trackIndex));
    }
    if (!safeUrl) {
        showToast('Geen audio-preview beschikbaar voor dit nummer.', 'info');
        return;
    }

    const isSameTrack = state.playingRecordId === recordId && state.playingTrackIndex === trackIndex;

    if (isSameTrack && !previewAudio.paused) {
        previewAudio.pause();
        state.playingRecordId = null;
        state.playingTrackIndex = null;
        syncPlayStateUI();
        return;
    }

    previewAudio.pause();
    previewAudio.src = safeUrl;
    state.playingRecordId = recordId;
    state.playingTrackIndex = trackIndex;
    previewAudio.play().catch(err => {
        console.warn('Afspelen geblokkeerd:', err);
        showToast('Kon audio-preview niet starten.', 'error');
    });
    syncPlayStateUI();
}

function stopAudioPreview() {
    previewAudio.pause();
    previewAudio.currentTime = 0;
    state.playingRecordId = null;
    state.playingTrackIndex = null;
    syncPlayStateUI();
}

function syncPlayStateUI() {
    const activeContainers = [];
    const detailModal = document.getElementById('detail-modal');
    if (detailModal && !detailModal.classList.contains('hidden')) {
        activeContainers.push({ container: detailModal, scopeId: state.activeDetailRecordId });
    }

    activeContainers.forEach(({ container, scopeId }) => {
        const trackRows = container.querySelectorAll('[data-track-row]');
        trackRows.forEach(row => {
            const idx = Number(row.getAttribute('data-track-index'));
            const rowScope = row.getAttribute('data-track-scope') || scopeId;
            const isPlaying = (
                state.playingRecordId === rowScope &&
                state.playingTrackIndex === idx &&
                !previewAudio.paused
            );
            const btn = row.querySelector('[data-track-btn]');
            const titleEl = row.querySelector('[data-track-title]');

            row.classList.toggle('bg-burnt/10', isPlaying);
            if (titleEl) {
                titleEl.classList.toggle('font-bold', isPlaying);
                titleEl.classList.toggle('text-burnt', isPlaying);
                titleEl.classList.toggle('text-ink', !isPlaying);
            }
            if (btn) {
                btn.className = `w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer ${
                    isPlaying
                        ? 'bg-burnt text-paper animate-pulse'
                        : 'bg-paper border border-walnut/25 text-walnut hover:bg-burnt hover:text-paper'
                }`;
                btn.innerHTML = isPlaying
                    ? '<svg class="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>'
                    : '<svg class="w-3.5 h-3.5 ml-0.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';
            }
        });
    });
}
