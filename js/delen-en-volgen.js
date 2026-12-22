/* De Platenbak: Privacy, de openbare kopie, bakken volgen en je bak delen. */

// =====================================================================
// PRIVACY, VOLGEN & MELDINGEN BIJ WIJZIGINGEN
// =====================================================================
function isValidUid(uid) {
    return typeof uid === 'string' && /^[A-Za-z0-9_-]{6,128}$/.test(uid);
}

function clearFollowParamFromUrl() {
    try {
        window.history.replaceState(null, '', window.location.pathname);
    } catch (e) { /* negeren */ }
}

function extractUidFromShareInput(text) {
    const raw = String(text || '').trim();
    if (!raw) return '';
    try {
        const url = new URL(raw);
        return (url.searchParams.get('deel') || url.searchParams.get('volg') || '').trim();
    } catch (e) {
        return raw;
    }
}

async function loadPrivacySettings(uid) {
    // Veilig uitgangspunt: zolang de instelling niet gelezen is, wordt er niets gedeeld of verwijderd.
    cloudState.sharingEnabled = false;
    cloudState.shareNotes = false;
    cloudState.privacyKnown = false;
    try {
        const { doc, getDoc } = cloudState.firestoreApi;
        const snap = await getDoc(doc(cloudState.db, 'users', uid, 'settings', 'privacy'));
        if (snap.exists()) {
            const data = snap.data();
            cloudState.sharingEnabled = data.sharingEnabled !== false;
            cloudState.shareNotes = data.shareNotes === true;
        } else {
            // Nog nooit ingesteld: bestaande links blijven werken (delen aan, notities niet).
            cloudState.sharingEnabled = true;
        }
        cloudState.privacyKnown = true;
    } catch (err) {
        console.warn('Privacy-instelling kon niet worden gelezen; er wordt niets gedeeld of verwijderd:', err);
    }
}

// Openbare kopie: namen bij geleende platen worden nooit gedeeld, notities alleen na toestemming.
// De gedeelde kopie bevat geen tracklists: volgen en vergelijken hebben die niet nodig,
// en voor iTunes-platen haalt de detailweergave de tracklist zelf op.
function buildPublicRecords(records) {
    return (Array.isArray(records) ? records : []).map(r => ({
        id: r.id,
        collectionId: r.collectionId || '',
        artist: r.artist,
        album: r.album,
        artwork: r.artwork,
        releaseDate: r.releaseDate || '',
        releaseYear: r.releaseYear || '',
        genre: r.genre || '',
        copyright: r.copyright || '',
        note: cloudState.shareNotes ? (r.note || '') : '',
        totalDurationMs: Number(r.totalDurationMs) || 0,
        explicit: Boolean(r.explicit),
        purchased: Boolean(r.purchased),
        borrowed: Boolean(r.borrowed),
        borrowedFrom: '',
        addedAt: Number(r.addedAt) || 0
    }));
}

async function syncSharedCopy(displayName, deleteWhenDisabled) {
    if (!cloudState.privacyKnown) return;
    const { doc, setDoc, deleteDoc } = cloudState.firestoreApi;
    const ref = doc(cloudState.db, 'shared_wishlists', cloudState.user.uid);
    const cleanOwnerName = String(displayName || getUserDisplayName(cloudState.user) || 'Gebruiker').slice(0, 60);
    if (cloudState.sharingEnabled) {
        if (state.records.length > MAX_CLOUD_RECORDS) return;
        await setDoc(ref, {
            records: buildPublicRecords(state.records),
            ownerName: cleanOwnerName,
            updatedAt: Date.now()
        });
    } else if (deleteWhenDisabled) {
        try {
            await deleteDoc(ref);
        } catch (err) {
            console.warn('Kon gedeelde kopie niet verwijderen:', err);
        }
    }
}

async function persistPrivacy(next) {
    const { doc, setDoc } = cloudState.firestoreApi;
    await setDoc(doc(cloudState.db, 'users', cloudState.user.uid, 'settings', 'privacy'), {
        sharingEnabled: next.sharingEnabled,
        shareNotes: next.shareNotes
    });
    cloudState.sharingEnabled = next.sharingEnabled;
    cloudState.shareNotes = next.shareNotes;
    cloudState.privacyKnown = true;
    await syncSharedCopy(getUserDisplayName(cloudState.user), true);
}

function syncPrivacyCheckboxes() {
    const sharing = document.getElementById('privacy-share-toggle');
    const notes = document.getElementById('privacy-notes-toggle');
    if (sharing) sharing.checked = cloudState.sharingEnabled;
    if (typeof renderMenu === 'function') renderMenu();
    if (notes) {
        notes.checked = cloudState.shareNotes;
        notes.disabled = !cloudState.sharingEnabled;
    }
}

async function handlePrivacyToggle(e) {
    const checkbox = e.target;
    if (!cloudState.user || !cloudState.db || !cloudState.firestoreApi) {
        syncPrivacyCheckboxes();
        return;
    }
    const previous = { sharingEnabled: cloudState.sharingEnabled, shareNotes: cloudState.shareNotes, known: cloudState.privacyKnown };
    const wanted = checkbox.checked;
    try {
        await persistPrivacy({ sharingEnabled: wanted, shareNotes: cloudState.shareNotes });
        syncPrivacyCheckboxes();
        showToast(wanted
            ? 'Je platenbak is weer deelbaar en volgbaar.'
            : 'Delen uitgezet: je deellink werkt niet meer.', 'info');
    } catch (err) {
        console.error('Privacy-instelling opslaan mislukt:', err);
        cloudState.sharingEnabled = previous.sharingEnabled;
        cloudState.shareNotes = previous.shareNotes;
        cloudState.privacyKnown = previous.known;
        syncPrivacyCheckboxes();
        showToast('Instelling opslaan mislukt. Controleer de Firestore-regels.', 'error');
    }
}

async function handleNotesToggle(e) {
    const checkbox = e.target;
    if (!cloudState.user || !cloudState.db || !cloudState.firestoreApi) {
        syncPrivacyCheckboxes();
        return;
    }
    const previous = { sharingEnabled: cloudState.sharingEnabled, shareNotes: cloudState.shareNotes, known: cloudState.privacyKnown };
    const wanted = checkbox.checked;
    try {
        await persistPrivacy({ sharingEnabled: cloudState.sharingEnabled, shareNotes: wanted });
        syncPrivacyCheckboxes();
        showToast(wanted
            ? 'Je notities zijn nu zichtbaar in de gedeelde bak.'
            : 'Je notities worden niet meer gedeeld.', 'info');
    } catch (err) {
        console.error('Notitie-instelling opslaan mislukt:', err);
        cloudState.sharingEnabled = previous.sharingEnabled;
        cloudState.shareNotes = previous.shareNotes;
        cloudState.privacyKnown = previous.known;
        syncPrivacyCheckboxes();
        showToast('Instelling opslaan mislukt. Controleer de Firestore-regels.', 'error');
    }
}

function buildSnapshot(records) {
    const seen = new Set();
    const out = [];
    (Array.isArray(records) ? records : []).forEach(r => {
        if (!r || !r.artist || !r.album) return;
        const k = recordIdentityKey(r);
        if (seen.has(k)) return;
        seen.add(k);
        out.push({
            k,
            a: String(r.artist).slice(0, 120),
            b: String(r.album).slice(0, 120),
            p: r.purchased ? 1 : 0
        });
    });
    return out;
}

function computeFollowDiff(snapshot, records) {
    const oldMap = new Map((Array.isArray(snapshot) ? snapshot : []).map(e => [e.k, e]));
    const curMap = new Map();
    (Array.isArray(records) ? records : []).forEach(r => {
        if (!r || !r.artist || !r.album) return;
        const k = recordIdentityKey(r);
        if (!curMap.has(k)) curMap.set(k, r);
    });
    const diff = { added: [], removed: [], nowPurchased: [], backToWanted: [] };
    curMap.forEach((r, k) => {
        const old = oldMap.get(k);
        if (!old) {
            diff.added.push(r);
        } else {
            const p = r.purchased ? 1 : 0;
            if (p && !old.p) diff.nowPurchased.push(r);
            else if (!p && old.p) diff.backToWanted.push(r);
        }
    });
    oldMap.forEach((old, k) => {
        if (!curMap.has(k)) diff.removed.push(old);
    });
    return diff;
}

function diffTotal(diff) {
    return diff.added.length + diff.removed.length + diff.nowPurchased.length + diff.backToWanted.length;
}

function followDiffSummary(diff) {
    const parts = [];
    if (diff.added.length) parts.push(`${diff.added.length} nieuw`);
    if (diff.nowPurchased.length) parts.push(`${diff.nowPurchased.length} gekocht`);
    if (diff.backToWanted.length) parts.push(`${diff.backToWanted.length} weer gezocht`);
    if (diff.removed.length) parts.push(`${diff.removed.length} verwijderd`);
    return parts.join(' • ');
}

async function refreshSharedFollowState() {
    cloudState.following = false;
    const uid = cloudState.sharedViewUid;
    if (!cloudState.user || !isValidUid(uid) || cloudState.user.uid === uid) return;
    try {
        const { doc, getDoc } = cloudState.firestoreApi;
        const snap = await getDoc(doc(cloudState.db, 'users', cloudState.user.uid, 'following', uid));
        cloudState.following = snap.exists();
    } catch (err) {
        console.warn('Kon volgstatus niet ophalen:', err);
    }
}

function updateFollowBar() {
    const bar = document.getElementById('follow-bar');
    const text = document.getElementById('follow-bar-text');
    const btn = document.getElementById('follow-bar-btn');
    const unfollowBtn = document.getElementById('unfollow-bar-btn');
    if (!bar) return;

    const uid = cloudState.sharedViewUid;
    if (!uid || !cloudState.sharedLoaded || !isValidUid(uid) || (cloudState.user && cloudState.user.uid === uid)) {
        bar.classList.add('hidden');
        return;
    }

    bar.classList.remove('hidden');
    text.textContent = `Je bekijkt de platenbak van ${cloudState.sharedOwnerName || 'een vriend'} (alleen lezen).`;
    const compareBtn = document.getElementById('compare-bar-btn');
    if (compareBtn) compareBtn.classList.toggle('hidden', !cloudState.user);

    if (!cloudState.user) {
        btn.textContent = 'Log in om te volgen';
        btn.disabled = false;
        btn.className = 'flex-1 sm:flex-none whitespace-nowrap px-3.5 py-2 rounded-xl bg-burnt hover:bg-burnt-hover text-paper font-semibold text-xs transition cursor-pointer';
        unfollowBtn.classList.add('hidden');
    } else if (cloudState.following) {
        btn.textContent = '✓ Je volgt deze bak';
        btn.disabled = true;
        btn.className = 'flex-1 sm:flex-none whitespace-nowrap px-3.5 py-2 rounded-xl bg-olive/20 text-olive border border-olive/30 font-semibold text-xs cursor-default';
        unfollowBtn.classList.remove('hidden');
    } else {
        btn.textContent = '+ Volg deze bak';
        btn.disabled = false;
        btn.className = 'flex-1 sm:flex-none whitespace-nowrap px-3.5 py-2 rounded-xl bg-burnt hover:bg-burnt-hover text-paper font-semibold text-xs transition cursor-pointer';
        unfollowBtn.classList.add('hidden');
    }
}

function renderFollowedList() {
    const box = document.getElementById('followed-list');
    if (!box) return;
    const list = (cloudState.followedList || []).slice()
        .sort((a, b) => a.name.localeCompare(b.name, 'nl'));
    if (typeof renderMenu === 'function') renderMenu();
    if (list.length === 0) {
        box.classList.add('hidden');
        box.innerHTML = '';
        return;
    }
    box.classList.remove('hidden');
    box.innerHTML = `
                <p class="ml-1.5 font-mono text-[11px] uppercase tracking-wider text-walnut font-bold">Je volgt (${list.length})</p>
                ${list.map(item => `
                    <div class="flex flex-col gap-2 p-3 bg-cardboard/70 border border-walnut/15 rounded-2xl">
                        <div class="min-w-0">
                            <p class="text-sm font-bold text-ink truncate">${escapeHtml(item.name)}</p>
                            ${item.unshared ? '<p class="text-[10px] font-mono text-walnut/70">Deelt zijn bak niet meer</p>' : ''}
                        </div>
                        <div class="flex items-stretch gap-2">
                            ${item.unshared ? '' : `
                                <button type="button" data-action="compare-open" data-uid="${escapeHtml(item.uid)}"
                                    class="flex-1 px-2 py-1.5 rounded-lg bg-paper border border-walnut/30 text-walnut font-semibold text-[11px] hover:bg-walnut/10 transition cursor-pointer whitespace-nowrap">Vergelijk</button>
                                <a href="${escapeHtml(window.location.pathname)}?deel=${encodeURIComponent(item.uid)}" target="_blank" rel="noopener"
                                   class="flex-1 px-2 py-1.5 rounded-lg bg-walnut hover:bg-ink text-paper font-semibold text-[11px] transition text-center whitespace-nowrap">Bekijk bak</a>
                            `}
                            <button type="button" data-followed-unfollow="${escapeHtml(item.uid)}"
                                class="flex-1 px-2 py-1.5 rounded-lg border border-walnut/30 text-walnut font-semibold text-[11px] hover:bg-walnut/10 transition cursor-pointer whitespace-nowrap">Ontvolgen</button>
                        </div>
                    </div>
                `).join('')}
            `;
}

async function followUser(targetUid) {
    if (!cloudState.user || !cloudState.db || !cloudState.firestoreApi) {
        showToast('Log eerst in om een platenbak te volgen.', 'info');
        return false;
    }
    if (!isValidUid(targetUid)) {
        showToast('Dit lijkt geen geldige deellink.', 'error');
        return false;
    }
    if (targetUid === cloudState.user.uid) {
        showToast('Je kunt je eigen platenbak niet volgen.', 'info');
        return false;
    }
    try {
        const { doc, getDoc, setDoc } = cloudState.firestoreApi;
        const sharedSnap = await getDoc(doc(cloudState.db, 'shared_wishlists', targetUid));
        if (!sharedSnap.exists()) {
            showToast('Deze platenbak bestaat niet of wordt niet (meer) gedeeld.', 'error');
            return false;
        }
        const data = sharedSnap.data();
        const name = String(data.ownerName || 'Vriend').slice(0, 60);
        await setDoc(doc(cloudState.db, 'users', cloudState.user.uid, 'following', targetUid), {
            name,
            snapshot: buildSnapshot(data.records),
            seenUpdatedAt: Number(data.updatedAt) || 0,
            followedAt: Date.now()
        });
        if (cloudState.sharedViewUid === targetUid) cloudState.following = true;
        cloudState.followedList = cloudState.followedList.filter(x => x.uid !== targetUid);
        cloudState.followedList.push({ uid: targetUid, name, unshared: false });
        renderFollowedList();
        showToast(`Je volgt nu de platenbak van ${name}.`);
        return true;
    } catch (err) {
        console.error('Volgen mislukt:', err);
        showToast('Volgen mislukt. Controleer de Firestore-regels voor "following".', 'error');
        return false;
    }
}

async function unfollowUser(targetUid, skipConfirm = false) {
    if (!cloudState.user || !cloudState.db || !isValidUid(targetUid)) return false;
    const known = cloudState.followUpdates[targetUid]
        || cloudState.followedList.find(x => x.uid === targetUid);
    const name = (known && known.name) || cloudState.sharedOwnerName || 'deze bak';
    if (!skipConfirm && !(await appConfirm(
        'Niet meer volgen?',
        `Je ziet dan geen wijzigingen meer in de platenbak van ${name}.`,
        'Ontvolgen',
        true
    ))) return false;
    try {
        const { doc, deleteDoc } = cloudState.firestoreApi;
        await deleteDoc(doc(cloudState.db, 'users', cloudState.user.uid, 'following', targetUid));
        delete cloudState.followUpdates[targetUid];
        cloudState.followedList = cloudState.followedList.filter(x => x.uid !== targetUid);
        if (cloudState.sharedViewUid === targetUid) cloudState.following = false;
        renderFollowUpdates();
        renderFollowedList();
        updateFollowBar();
        showToast('Je volgt deze platenbak niet meer.', 'info');
        return true;
    } catch (err) {
        console.error('Ontvolgen mislukt:', err);
        showToast('Ontvolgen mislukt.', 'error');
        return false;
    }
}

async function checkFollowedUpdates() {
    if (!cloudState.user || !cloudState.db || !cloudState.firestoreApi || cloudState.sharedViewUid) return;
    const { collection, getDocs, doc, getDoc, setDoc } = cloudState.firestoreApi;
    const myUid = cloudState.user.uid;
    let followSnap;
    try {
        followSnap = await getDocs(collection(cloudState.db, 'users', myUid, 'following'));
    } catch (err) {
        console.warn('Kon gevolgde bakken niet ophalen:', err);
        return;
    }

    const results = {};
    const listEntries = {};
    const docs = followSnap.docs;
    const batchSize = 10;

    for (let i = 0; i < docs.length; i += batchSize) {
        const batch = docs.slice(i, i + batchSize);
        await Promise.all(batch.map(async (followDoc) => {
            const friendUid = followDoc.id;
            const f = followDoc.data() || {};
            listEntries[friendUid] = { uid: friendUid, name: String(f.name || 'Vriend').slice(0, 60), unshared: false };
            try {
                const sharedSnap = await getDoc(doc(cloudState.db, 'shared_wishlists', friendUid));
                if (!sharedSnap.exists()) {
                    listEntries[friendUid].unshared = true;
                    return;
                }
                const data = sharedSnap.data();
                listEntries[friendUid].name = String(data.ownerName || f.name || 'Vriend').slice(0, 60);
                const updatedAt = Number(data.updatedAt) || 0;
                if (updatedAt <= (Number(f.seenUpdatedAt) || 0)) return;

                const records = Array.isArray(data.records) ? data.records : [];
                const diff = computeFollowDiff(f.snapshot, records);
                const name = String(data.ownerName || f.name || 'Vriend').slice(0, 60);

                if (diffTotal(diff) === 0) {
                    await setDoc(doc(cloudState.db, 'users', myUid, 'following', friendUid), {
                        name,
                        seenUpdatedAt: updatedAt
                    }, { merge: true });
                    return;
                }
                results[friendUid] = { uid: friendUid, name, diff, records, updatedAt };
            } catch (err) {
                console.warn('Kon gevolgde bak niet controleren:', friendUid, err);
            }
        }));
    }

    cloudState.followUpdates = results;
    cloudState.followedList = Object.values(listEntries);
    renderFollowUpdates();
    renderFollowedList();
}

function renderFollowUpdates() {
    const box = document.getElementById('follow-updates');
    if (!box) return;
    const items = Object.values(cloudState.followUpdates || {});
    if (items.length === 0) {
        box.classList.add('hidden');
        box.innerHTML = '';
        return;
    }
    box.classList.remove('hidden');
    box.innerHTML = items.map(item => `
                <div class="p-3 sm:p-3.5 rounded-2xl bg-mustard/20 border border-mustard/70 flex flex-wrap items-center justify-between gap-2.5">
                    <div class="min-w-0 flex items-start gap-2.5">
                        <span class="w-2.5 h-2.5 mt-1.5 rounded-full bg-burnt shrink-0"></span>
                        <div class="min-w-0">
                            <p class="text-sm font-bold text-ink">${escapeHtml(item.name)} heeft wijzigingen in de platenbak</p>
                            <p class="text-xs font-mono text-walnut/85 mt-0.5">${escapeHtml(followDiffSummary(item.diff))}</p>
                        </div>
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                        <button type="button" data-follow-view="${escapeHtml(item.uid)}" class="px-3 py-1.5 rounded-xl bg-walnut hover:bg-ink text-paper font-semibold text-xs transition cursor-pointer">Bekijk wijzigingen</button>
                        <button type="button" data-follow-seen="${escapeHtml(item.uid)}" class="px-3 py-1.5 rounded-xl border border-walnut/30 text-walnut font-semibold text-xs hover:bg-walnut/10 transition cursor-pointer">Gezien</button>
                    </div>
                </div>
            `).join('');
}

async function markFollowSeen(uid, silent = false) {
    const item = cloudState.followUpdates[uid];
    if (!item || !cloudState.user) return;
    try {
        const { doc, setDoc } = cloudState.firestoreApi;
        await setDoc(doc(cloudState.db, 'users', cloudState.user.uid, 'following', uid), {
            name: item.name,
            snapshot: buildSnapshot(item.records),
            seenUpdatedAt: item.updatedAt
        }, { merge: true });
        delete cloudState.followUpdates[uid];
        renderFollowUpdates();
        if (cloudState.activeFollowUid === uid) closeFollowModal();
        if (!silent) showToast('Gemarkeerd als gezien.');
    } catch (err) {
        console.error('Markeren als gezien mislukt:', err);
        showToast('Opslaan mislukt. Probeer het opnieuw.', 'error');
    }
}

function closeFollowModal() {
    cloudState.activeFollowUid = '';
    document.getElementById('follow-modal').classList.add('hidden');
}

function openFollowModal(uid) {
    const item = cloudState.followUpdates[uid];
    if (!item) return;
    cloudState.activeFollowUid = uid;

    document.getElementById('follow-modal-title').textContent = `Wijzigingen van ${item.name}`;
    const body = document.getElementById('follow-modal-body');
    const ownKeys = new Set(state.records.map(recordIdentityKey));
    const diff = item.diff;

    const recordRow = (r, withAdd) => {
        const key = recordIdentityKey(r);
        const inOwn = ownKeys.has(key);
        const year = r.releaseYear || extractYear(r.releaseDate);
        const safeArt = escapeHtml(sanitizeImageUrl(r.artwork));
        return `
                    <div class="flex items-center gap-3 p-2.5 bg-cardboard/60 border border-walnut/15 rounded-2xl">
                        <div class="w-12 h-12 rounded-lg overflow-hidden bg-vinyl shrink-0">
                            <img src="${safeArt}" alt="" onerror="this.onerror=null;this.src=FALLBACK_COVER" class="w-full h-full object-contain">
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="text-xs sm:text-sm font-bold text-ink truncate">${escapeHtml(r.artist)}</p>
                            <p class="font-serif text-sm text-walnut truncate">${escapeHtml(r.album)}${year ? ` <span class="font-mono text-[11px] text-walnut/70">(${escapeHtml(year)})</span>` : ''}</p>
                        </div>
                        ${withAdd ? `
                            <button type="button" ${inOwn ? 'disabled' : ''} data-follow-add="${escapeHtml(key)}"
                                class="px-2.5 py-1.5 rounded-xl text-xs font-bold shrink-0 transition ${
                            inOwn ? 'bg-olive/20 text-olive border border-olive/30 cursor-default' : 'bg-burnt hover:bg-burnt-hover text-paper cursor-pointer'
                        }">${inOwn ? '✓ In jouw bak' : '+ Zet in mijn bak'}</button>
                        ` : ''}
                    </div>
                `;
    };

    const section = (title, html) => html ? `
                <div class="mb-5">
                    <h4 class="font-mono text-xs font-bold uppercase tracking-wider text-walnut mb-2">${title}</h4>
                    <div class="space-y-2">${html}</div>
                </div>
            ` : '';

    const removedHtml = diff.removed.map(e => `
                <div class="px-3 py-2 bg-cardboard/40 border border-walnut/10 rounded-xl text-xs">
                    <span class="font-bold text-ink">${escapeHtml(e.a)}</span> — <span class="text-walnut">${escapeHtml(e.b)}</span>
                </div>
            `).join('');

    body.innerHTML = `
                ${section(`Nieuw toegevoegd (${diff.added.length})`, diff.added.map(r => recordRow(r, true)).join(''))}
                ${section(`Nu gekocht (${diff.nowPurchased.length})`, diff.nowPurchased.map(r => recordRow(r, false)).join(''))}
                ${section(`Weer op gezocht gezet (${diff.backToWanted.length})`, diff.backToWanted.map(r => recordRow(r, false)).join(''))}
                ${section(`Verwijderd (${diff.removed.length})`, removedHtml)}

                <div class="pt-4 mt-2 border-t border-walnut/15 flex flex-wrap items-center gap-2">
                    <button type="button" data-follow-modal-seen class="px-4 py-2 rounded-xl bg-burnt hover:bg-burnt-hover text-paper font-bold text-sm transition shadow-sm cursor-pointer">Markeer als gezien</button>
                    <a href="${escapeHtml(window.location.pathname)}?deel=${encodeURIComponent(uid)}" target="_blank" rel="noopener" class="px-3 py-2 rounded-xl border border-walnut/30 text-walnut font-semibold text-xs hover:bg-walnut/10 transition">Bekijk hele bak</a>
                    <button type="button" data-follow-modal-unfollow class="ml-auto px-3 py-2 rounded-xl text-xs font-semibold text-walnut hover:text-burnt hover:bg-burnt/10 transition cursor-pointer">Stop met volgen</button>
                </div>
            `;
    document.getElementById('follow-modal').classList.remove('hidden');
}

function addFollowedRecordToOwn(uid, key, btn) {
    const item = cloudState.followUpdates[uid];
    if (!item) return;
    const source = item.diff.added.find(r => recordIdentityKey(r) === key);
    if (!source) return;
    if (state.records.some(r => recordIdentityKey(r) === key)) {
        showToast('Deze LP staat al in je platenbak.', 'info');
        return;
    }
    const normalized = normalizeImportedRecord(source);
    if (!normalized) return;
    const newRecord = {
        ...normalized,
        id: 'lp-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
        purchased: false,
        borrowed: false,
        borrowedFrom: '',
        note: '',
        addedAt: Date.now()
    };
    state.records.unshift(newRecord);
    saveRecords();
    render();
    if (btn) {
        btn.disabled = true;
        btn.textContent = '✓ In jouw bak';
        btn.className = 'px-2.5 py-1.5 rounded-xl text-xs font-bold shrink-0 bg-olive/20 text-olive border border-olive/30 cursor-default';
    }
    showToast(`"${newRecord.album}" toegevoegd aan je platenbak!`);
}

function bindFollowEvents() {
    const updatesBox = document.getElementById('follow-updates');
    updatesBox.addEventListener('click', (e) => {
        const viewBtn = e.target.closest('[data-follow-view]');
        if (viewBtn) {
            openFollowModal(viewBtn.getAttribute('data-follow-view'));
            return;
        }
        const seenBtn = e.target.closest('[data-follow-seen]');
        if (seenBtn) {
            markFollowSeen(seenBtn.getAttribute('data-follow-seen'));
        }
    });

    const modal = document.getElementById('follow-modal');
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            closeFollowModal();
            return;
        }
        const addBtn = e.target.closest('[data-follow-add]');
        if (addBtn && !addBtn.disabled) {
            addFollowedRecordToOwn(cloudState.activeFollowUid, addBtn.getAttribute('data-follow-add'), addBtn);
            return;
        }
        if (e.target.closest('[data-follow-modal-seen]')) {
            markFollowSeen(cloudState.activeFollowUid);
            return;
        }
        if (e.target.closest('[data-follow-modal-unfollow]')) {
            const uid = cloudState.activeFollowUid;
            unfollowUser(uid).then(ok => { if (ok) closeFollowModal(); });
        }
    });
    document.getElementById('close-follow-modal').addEventListener('click', closeFollowModal);
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeFollowModal();
            closeCompareModal();
        }
    });

    const compareModal = document.getElementById('compare-modal');
    compareModal.addEventListener('click', (e) => {
        if (e.target === compareModal) closeCompareModal();
    });
    document.getElementById('close-compare-modal').addEventListener('click', closeCompareModal);
    document.getElementById('compare-bar-btn').addEventListener('click', () => {
        openCompareModal(cloudState.sharedViewUid);
    });

    document.getElementById('privacy-share-toggle').addEventListener('change', handlePrivacyToggle);
    document.getElementById('privacy-notes-toggle').addEventListener('change', handleNotesToggle);

    document.getElementById('followed-list').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-followed-unfollow]');
        if (btn) unfollowUser(btn.getAttribute('data-followed-unfollow'));
    });

    document.getElementById('follow-link-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = document.getElementById('follow-link-input');
        const uid = extractUidFromShareInput(input.value);
        if (!isValidUid(uid)) {
            showToast('Plak een geldige deellink van een platenbak.', 'error');
            return;
        }
        const ok = await followUser(uid);
        if (ok) input.value = '';
    });

    document.getElementById('follow-bar-btn').addEventListener('click', async () => {
        const uid = cloudState.sharedViewUid;
        if (!cloudState.user) {
            window.location.href = `${window.location.origin}${window.location.pathname}?volg=${encodeURIComponent(uid)}`;
            return;
        }
        if (cloudState.following) return;
        await followUser(uid);
        updateFollowBar();
    });
    document.getElementById('unfollow-bar-btn').addEventListener('click', async () => {
        await unfollowUser(cloudState.sharedViewUid);
    });
}

function copyShareLink() {
    if (!cloudState.user) {
        showToast('Log eerst in om een live deellink te maken.', 'info');
        return;
    }
    if (!cloudState.privacyKnown) {
        showToast('Je privacy-instelling kon niet geladen worden. Probeer het later opnieuw.', 'error');
        return;
    }
    if (!cloudState.sharingEnabled) {
        showToast('Zet eerst "Mijn platenbak is deelbaar en volgbaar" aan bij Privacy.', 'info');
        return;
    }
    const shareUrl = `${window.location.origin}${window.location.pathname}?deel=${encodeURIComponent(cloudState.user.uid)}`;
    shareOrCopy({ title: 'De Platenbak', text: 'Kijk in mijn platenbak:', url: shareUrl }, shareUrl, 'Alleen-lezen deellink gekopieerd!');
}

function copyWhatsAppList() {
    if (state.records.length === 0) {
        showToast('Je platenbak is nog leeg.', 'info');
        return;
    }
    const owner = cloudState.user ? getUserDisplayName(cloudState.user) : 'Mijn';
    const lines = [`🎵 *De Platenbak — ${owner}*`, ''];

    const wanted = state.records.filter(r => !r.purchased);
    const purchased = state.records.filter(r => r.purchased);
    const borrowed = state.records.filter(r => Boolean(r.borrowed));

    if (wanted.length > 0) {
        lines.push('*Gezocht:*');
        wanted.forEach(r => {
            const yr = r.releaseYear ? ` (${r.releaseYear})` : '';
            lines.push(`• *${r.artist}* — ${r.album}${yr}`);
        });
        lines.push('');
    }
    if (purchased.length > 0) {
        lines.push('*In bezit / Gekocht:*');
        purchased.forEach(r => {
            const yr = r.releaseYear ? ` (${r.releaseYear})` : '';
            lines.push(`✓ *${r.artist}* — ${r.album}${yr}`);
        });
        lines.push('');
    }
    if (borrowed.length > 0) {
        lines.push('*Geleend:*');
        borrowed.forEach(r => {
            const yr = r.releaseYear ? ` (${r.releaseYear})` : '';
            const fromTxt = r.borrowedFrom ? ` [${r.borrowedFrom}]` : '';
            lines.push(`↻ *${r.artist}* — ${r.album}${yr}${fromTxt}`);
        });
    }

    const listText = lines.join('\n').trim();
    shareOrCopy({ title: 'De Platenbak', text: listText }, listText, 'Lijst gekopieerd! Plak hem direct in WhatsApp.');
}
