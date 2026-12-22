/* De Platenbak: Je eigen bak vergelijken met een bak die je volgt. */

// =====================================================================
// VERGELIJKEN: WAT ZOEKEN / HEBBEN JULLIE BEIDEN
// =====================================================================
function compareKey(rec) {
    const norm = (text) => {
        const raw = String(text || '');
        const cleaned = raw.toLowerCase()
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
            .replace(/\s+-\s+.*$/, ' ')
            .replace(/[^a-z0-9]+/g, '');
        return cleaned || raw.toLowerCase().trim();
    };
    return norm(rec.artist) + '|' + norm(rec.album);
}

function computeCompare(ownRecords, friendRecords) {
    const ownMap = new Map();
    ownRecords.forEach(r => {
        const k = compareKey(r);
        if (!ownMap.has(k)) ownMap.set(k, r);
    });
    const result = { bothWant: [], friendHasIWant: [], iHaveFriendWants: [], bothHave: [] };
    const seen = new Set();
    friendRecords.forEach(f => {
        const k = compareKey(f);
        if (seen.has(k)) return;
        seen.add(k);
        const mine = ownMap.get(k);
        if (!mine) return;
        const friendWants = isWantedRecord(f);
        const friendHas = Boolean(f.purchased);
        const iWant = isWantedRecord(mine);
        const iHave = Boolean(mine.purchased);
        if (friendWants && iWant) result.bothWant.push(mine);
        else if (friendHas && iWant) result.friendHasIWant.push(mine);
        else if (iHave && friendWants) result.iHaveFriendWants.push(mine);
        else if (friendHas && iHave) result.bothHave.push(mine);
    });
    return result;
}

async function loadOwnRecordsForCompare() {
    if (!cloudState.sharedViewUid) return state.records;
    const { doc, getDoc } = cloudState.firestoreApi;
    const snap = await getDoc(doc(cloudState.db, 'users', cloudState.user.uid, 'wishlist', 'data'));
    if (!snap.exists() || !Array.isArray(snap.data().records)) return [];
    return snap.data().records.map(normalizeImportedRecord).filter(Boolean);
}

async function loadFriendRecordsForCompare(uid) {
    if (cloudState.sharedViewUid === uid) {
        return { name: cloudState.sharedOwnerName || 'Vriend', records: state.records };
    }
    const { doc, getDoc } = cloudState.firestoreApi;
    const snap = await getDoc(doc(cloudState.db, 'shared_wishlists', uid));
    if (!snap.exists() || !Array.isArray(snap.data().records)) {
        throw new Error('niet gedeeld');
    }
    return {
        name: String(snap.data().ownerName || 'Vriend').slice(0, 60),
        records: snap.data().records.map(normalizeImportedRecord).filter(Boolean)
    };
}

function compareRowHtml(rec) {
    const art = escapeHtml(sanitizeImageUrl(rec.artwork));
    const year = rec.releaseYear || extractYear(rec.releaseDate);
    return `
                <div class="flex items-center gap-3 p-2.5 bg-cardboard/60 border border-walnut/15 rounded-2xl">
                    <div class="w-12 h-12 rounded-lg overflow-hidden bg-vinyl shrink-0">
                        <img src="${art}" alt="" loading="lazy" onerror="this.onerror=null;this.src=FALLBACK_COVER" class="w-full h-full object-contain">
                    </div>
                    <div class="flex-1 min-w-0">
                        <p class="text-xs sm:text-sm font-bold text-ink truncate">${escapeHtml(rec.artist)}</p>
                        <p class="font-serif text-sm text-walnut truncate">${escapeHtml(rec.album)}${year ? ` <span class="font-mono text-[11px] text-walnut/70">(${escapeHtml(year)})</span>` : ''}</p>
                    </div>
                </div>
            `;
}

function renderCompareBody(name, ownCount, friendCount, cmp) {
    const safeName = escapeHtml(name);
    const section = (title, hint, list) => list.length === 0 ? '' : `
                <div class="mb-5">
                    <h4 class="font-mono text-xs font-bold uppercase tracking-wider text-walnut">${title} (${list.length})</h4>
                    <p class="text-[11px] text-walnut/75 mb-2">${hint}</p>
                    <div class="space-y-2">${list.map(compareRowHtml).join('')}</div>
                </div>
            `;
    const total = cmp.bothWant.length + cmp.friendHasIWant.length + cmp.iHaveFriendWants.length + cmp.bothHave.length;
    const html =
        section('Jullie zoeken allebei', 'Samen op zoek, of tip elkaar als je ze ergens ziet.', cmp.bothWant) +
        section(`${safeName} heeft, jij zoekt`, 'Misschien kun je ze lenen of vragen waar hij ze kocht.', cmp.friendHasIWant) +
        section(`Jij hebt, ${safeName} zoekt`, 'Een goed cadeau-idee, of je kunt ze uitlenen.', cmp.iHaveFriendWants) +
        section('Jullie hebben allebei', 'Dezelfde smaak.', cmp.bothHave);

    return `
                <p class="text-xs text-walnut mb-4">Jouw bak: <strong>${ownCount}</strong> platen &bull; ${safeName}: <strong>${friendCount}</strong> platen &bull; in beide bakken: <strong>${total}</strong></p>
                ${html || '<p class="text-sm text-walnut/80 italic text-center py-6">Geen overlap gevonden: jullie hebben nog geen platen gemeen.</p>'}
                <p class="text-[11px] text-walnut/60 pt-2 border-t border-walnut/15">Platen worden gelijkgesteld op artiest en albumtitel. Geleende platen tellen niet mee.</p>
            `;
}

function closeCompareModal() {
    document.getElementById('compare-modal').classList.add('hidden');
}

async function openCompareModal(friendUid) {
    if (!cloudState.user || !cloudState.db || !cloudState.firestoreApi) {
        showToast('Log eerst in om te vergelijken.', 'info');
        return;
    }
    if (!isValidUid(friendUid) || friendUid === cloudState.user.uid) return;

    const modal = document.getElementById('compare-modal');
    const body = document.getElementById('compare-modal-body');
    document.getElementById('auth-modal').classList.add('hidden');
    document.getElementById('compare-modal-title').textContent = 'Vergelijken';
    body.innerHTML = '<p class="text-sm text-walnut text-center py-10">Bakken vergelijken...</p>';
    modal.classList.remove('hidden');

    try {
        const [own, friend] = await Promise.all([
            loadOwnRecordsForCompare(),
            loadFriendRecordsForCompare(friendUid)
        ]);
        document.getElementById('compare-modal-title').textContent = `Jij en ${friend.name}`;
        body.innerHTML = renderCompareBody(friend.name, own.length, friend.records.length, computeCompare(own, friend.records));
    } catch (err) {
        console.warn('Vergelijken mislukt:', err);
        body.innerHTML = '<p class="text-sm text-burnt text-center py-10">Vergelijken is niet gelukt. Deze bak wordt misschien niet (meer) gedeeld.</p>';
    }
}
