/* De Platenbak: Vaste waarden, de toestand van de app (state, cloudState) en opschonen van platen en nummers. */

const STORAGE_KEY = 'de_platenbak_vinyl_wishlist_v2';
const VIEW_MODE_KEY = 'de_platenbak_view_mode';
const ADMIN_UID = 'uCyGKXboPATU7S3vfnKpEBSfueD3';
const MAX_CLOUD_RECORDS = 2000;

const FIREBASE_CONFIG = {
    apiKey: "AIzaSyAfMzDswqHCp66__pWYjNUQn1v7l4KCbVk",
    authDomain: "de-platenbak.firebaseapp.com",
    projectId: "de-platenbak",
    storageBucket: "de-platenbak.firebasestorage.app",
    messagingSenderId: "392907013031",
    appId: "1:392907013031:web:4fa6153f7f6573dfce9482"
};

const FALLBACK_COVER = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='400' viewBox='0 0 400 400'%3E%3Crect width='400' height='400' fill='%23231D1A'/%3E%3Ccircle cx='200' cy='200' r='155' fill='%23161412' stroke='%233A2E28' stroke-width='4'/%3E%3Ccircle cx='200' cy='200' r='115' fill='none' stroke='%23292421' stroke-width='2'/%3E%3Ccircle cx='200' cy='200' r='80' fill='none' stroke='%23292421' stroke-width='2'/%3E%3Ccircle cx='200' cy='200' r='48' fill='%23D95D39'/%3E%3Ccircle cx='200' cy='200' r='12' fill='%23F7F2E7'/%3E%3C/svg%3E";

let state = {
    records: [],
    statusFilter: 'all',
    localQuery: '',
    sortBy: 'newest',
    viewMode: localStorage.getItem(VIEW_MODE_KEY) || 'grid',
    playingRecordId: null,
    playingTrackIndex: null,
    activeDetailRecordId: null
};

let cloudState = {
    enabled: false,
    user: null,
    db: null,
    auth: null,
    authApi: null,
    firestoreApi: null,
    unsubscribeSnapshot: null,
    unsubscribeFeedback: null,
    isApplyingRemote: false,
    authMode: 'login',
    accountTab: 'share',
    justRegistered: false,
    localBackupRecords: [],
    sharedViewUid: null,
    sharedOwnerName: '',
    feedbackRating: 5,
    adminFeedbackItems: [],
    sharingEnabled: false,
    privacyKnown: false,
    shareNotes: false,
    sharedLoaded: false,
    following: false,
    pendingFollowUid: '',
    followUpdates: {},
    followedList: [],
    activeFollowUid: ''
};

let lastApiSearchResults = [];
let lastDeletedBackup = null;
const previewAudio = new Audio();
// Preview-links en tracklists uit iTunes worden niet opgeslagen (scheelt veel ruimte in Firestore),
// maar opgehaald zodra iemand de details van een plaat opent. Per sessie in dit geheugen bewaard.
const itunesTrackCache = new Map();

function sanitizeImageUrl(url) {
    const raw = String(url || '').trim();
    if (!raw) return FALLBACK_COVER;
    if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(raw)) {
        return raw;
    }
    if (raw.startsWith('data:image/svg+xml,')) {
        return raw;
    }
    try {
        const parsed = new URL(raw);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
            return parsed.toString();
        }
    } catch (e) { /* ongeldige URL */ }
    return FALLBACK_COVER;
}

function sanitizeAudioUrl(url) {
    const raw = String(url || '').trim();
    if (!raw) return '';
    try {
        const parsed = new URL(raw);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
            return parsed.toString();
        }
    } catch (e) { /* ongeldige URL */ }
    return '';
}

// Tracks zoals ze worden opgeslagen: alleen titel en duur, geen preview-links.
function stripTracksForStorage(tracks) {
    return (Array.isArray(tracks) ? tracks : [])
        .filter(t => t && t.title)
        .map(t => ({
            title: String(t.title),
            durationMs: Number(t.durationMs) || 0
        }));
}

function isItunesCollectionId(collectionId) {
    return /^\d+$/.test(String(collectionId || ''));
}

function rememberItunesTracks(collectionId, tracks) {
    if (!isItunesCollectionId(collectionId) || !Array.isArray(tracks) || tracks.length === 0) return;
    itunesTrackCache.set(String(collectionId), tracks.map(t => ({
        title: String(t.title || ''),
        durationMs: Number(t.durationMs) || 0,
        previewUrl: sanitizeAudioUrl(t.previewUrl || '')
    })));
}

async function fetchItunesTracks(collectionId) {
    const key = String(collectionId || '');
    if (!isItunesCollectionId(key)) return null;
    if (itunesTrackCache.has(key)) return itunesTrackCache.get(key);
    const data = await fetchItunesData(`https://itunes.apple.com/lookup?id=${key}&entity=song`);
    const songs = (Array.isArray(data && data.results) ? data.results : [])
        .filter(entry => entry.wrapperType === 'track' && entry.trackName)
        .sort((a, b) => (a.discNumber - b.discNumber) || (a.trackNumber - b.trackNumber))
        .map(t => ({
            title: t.trackName,
            durationMs: Number(t.trackTimeMillis) || 0,
            previewUrl: sanitizeAudioUrl(t.previewUrl || '')
        }));
    itunesTrackCache.set(key, songs);
    return songs;
}

// Zoekt de preview bij een opgeslagen nummer: eerst op titel, anders op positie.
function findCachedPreviewUrl(record, trackIndex) {
    if (!record) return '';
    const cached = itunesTrackCache.get(String(record.collectionId || ''));
    if (!cached || cached.length === 0) return '';
    const track = Array.isArray(record.tracks) ? record.tracks[trackIndex] : null;
    if (track && track.title) {
        const wanted = String(track.title).toLowerCase();
        const byTitle = cached.find(t => t.title.toLowerCase() === wanted);
        if (byTitle) return byTitle.previewUrl;
    }
    const byIndex = cached[trackIndex];
    return byIndex ? byIndex.previewUrl : '';
}

// Haalt tracklist en previews op als de details openstaan, en tekent het venster opnieuw.
async function loadTracksForDetail(record) {
    const key = String(record && record.collectionId || '');
    if (!isItunesCollectionId(key) || itunesTrackCache.has(key)) return;
    try {
        await fetchItunesTracks(key);
    } catch (err) {
        console.warn('Kon previews niet ophalen:', err);
        itunesTrackCache.set(key, []);
        return;
    }
    const modal = document.getElementById('detail-modal');
    if (state.activeDetailRecordId === record.id && modal && !modal.classList.contains('hidden')) {
        openDetailModal(record.id);
    }
}

function recordsContainPreviewUrls(records) {
    return (Array.isArray(records) ? records : []).some(r =>
        r && Array.isArray(r.tracks) && r.tracks.some(t => t && (t.previewUrl || t.duration)));
}
