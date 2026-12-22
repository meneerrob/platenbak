/* De Platenbak: Starten, platen bewaren, inloggen via Firebase, reviews en uitloggen. */

// =====================================================================
// INITIALISATIE & DATA-OPSLAG
// =====================================================================
function initApp() {
    const urlParams = new URLSearchParams(window.location.search);
    const sharedUid = urlParams.get('deel');
    if (sharedUid && sharedUid.trim()) {
        cloudState.sharedViewUid = sharedUid.trim();
    } else {
        const followUid = (urlParams.get('volg') || '').trim();
        if (isValidUid(followUid)) cloudState.pendingFollowUid = followUid;
    }

    syncReadOnlyShellUI();
    loadInitialRecords();
    bindEvents();
    bindFollowEvents();
    bindActionDelegation();
    bindAppDialog();
    initAudioPlayer();
    setFeedbackRating(5);
    setAccountTab('share');
    render();
    initFirebaseCloud();
}

function syncReadOnlyShellUI() {
    const isReadOnly = Boolean(cloudState.sharedViewUid);
    const apiSearchForm = document.getElementById('api-search-form');
    const openManualBtn = document.getElementById('open-manual-btn');
    const importLabelBtn = document.getElementById('import-label-btn');
    const importInput = document.getElementById('import-input');

    if (apiSearchForm) apiSearchForm.classList.toggle('hidden', isReadOnly);
    const openAddBtn = document.getElementById('open-add-btn');
    if (openAddBtn) openAddBtn.classList.toggle('hidden', isReadOnly);
    if (openManualBtn) openManualBtn.classList.toggle('hidden', isReadOnly);
    if (importLabelBtn) importLabelBtn.classList.toggle('hidden', isReadOnly);
    if (importInput) importInput.disabled = isReadOnly;
}

function loadInitialRecords() {
    if (cloudState.sharedViewUid) {
        state.records = [];
        return;
    }
    try {
        const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('de_platenbak_vinyl_wishlist_v1');
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                state.records = parsed.map(normalizeImportedRecord).filter(Boolean);
                cloudState.localBackupRecords = state.records.slice();
                return;
            }
        }
    } catch (e) {
        console.warn('Kon opgeslagen gegevens niet lezen:', e);
    }
    state.records = [];
    cloudState.localBackupRecords = [];
}

function getUserDisplayName(user) {
    if (!user) return '';
    if (user.displayName && user.displayName.trim()) {
        return user.displayName.trim();
    }
    return user.email ? user.email.split('@')[0] : 'Gebruiker';
}

function isAdminUser(user = cloudState.user) {
    return Boolean(user && ADMIN_UID && user.uid === ADMIN_UID);
}

function updateAdminFeedbackUI() {
    const badge = document.getElementById('admin-unread-badge');
    const inboxSection = document.getElementById('admin-feedback-inbox');
    const totalEl = document.getElementById('admin-feedback-total');
    const unreadPill = document.getElementById('admin-feedback-unread-pill');
    const listEl = document.getElementById('admin-feedback-list');

    if (!isAdminUser()) {
        if (badge) badge.classList.add('hidden');
        if (inboxSection) inboxSection.classList.add('hidden');
        if (typeof renderMenu === 'function') renderMenu();
        return;
    }

    if (inboxSection) inboxSection.classList.remove('hidden');

    const items = cloudState.adminFeedbackItems || [];
    const unreadCount = items.filter(item => !item.read).length;

    if (badge) {
        if (unreadCount > 0) {
            badge.textContent = String(unreadCount);
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    }

    if (typeof renderMenu === 'function') renderMenu();
    if (totalEl) totalEl.textContent = String(items.length);
    if (unreadPill) {
        if (unreadCount > 0) {
            unreadPill.textContent = `${unreadCount} nieuw`;
            unreadPill.classList.remove('hidden');
        } else {
            unreadPill.classList.add('hidden');
        }
    }

    if (!listEl) return;

    if (items.length === 0) {
        listEl.innerHTML = `<p class="text-xs text-walnut/80 italic">Nog geen reviews of tips ontvangen.</p>`;
        return;
    }

    listEl.innerHTML = items.map(item => {
        const stars = '★'.repeat(Math.max(1, Math.min(5, Math.round(Number(item.rating) || 5)))) +
                      '☆'.repeat(5 - Math.max(1, Math.min(5, Math.round(Number(item.rating) || 5))));
        const dateStr = item.createdAt
            ? new Date(item.createdAt).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
            : '';
        const safeAuthor = escapeHtml(item.userName || item.userEmail || 'Gebruiker');
        const safeEmail = escapeHtml(item.userEmail || '');
        const safeMsg = escapeHtml(item.message || '');

        return `
                    <div class="p-3 rounded-xl border transition space-y-1.5 ${
                item.read
                    ? 'bg-paper/75 border-walnut/15 opacity-80'
                    : 'bg-paper border-burnt/40 shadow-2xs'
            }">
                        <div class="flex items-start justify-between gap-2">
                            <div class="min-w-0">
                                <div class="flex items-center gap-1.5">
                                    ${!item.read ? `<span class="w-2 h-2 rounded-full bg-burnt shrink-0" title="Ongelezen"></span>` : ''}
                                    <span class="text-xs font-bold text-ink truncate">${safeAuthor}</span>
                                </div>
                                <p class="text-[10px] font-mono text-walnut/75 truncate">${safeEmail}${dateStr ? ' • ' + dateStr : ''}</p>
                            </div>
                            <span class="text-xs text-mustard font-bold tracking-tight shrink-0">${stars}</span>
                        </div>
                        <p class="text-xs text-ink whitespace-pre-wrap break-words leading-relaxed">${safeMsg}</p>
                        <div class="pt-1 flex items-center justify-end gap-2">
                            <button type="button" data-action="feedback-toggle-read" data-id="${escapeHtml(item.id)}" data-read="${!item.read}" class="px-2 py-1 rounded-lg text-[11px] font-semibold border border-walnut/25 bg-cardboard/70 hover:bg-cardboard text-ink transition cursor-pointer">
                                ${item.read ? 'Markeer ongelezen' : '✓ Afgehandeld'}
                            </button>
                            <button type="button" data-action="feedback-delete" data-id="${escapeHtml(item.id)}" class="px-2 py-1 rounded-lg text-[11px] font-semibold text-burnt hover:bg-burnt/10 transition cursor-pointer">
                                Verwijder
                            </button>
                        </div>
                    </div>
                `;
    }).join('');
}

function setFeedbackRating(rating) {
    const intRating = Math.max(1, Math.min(5, Math.round(Number(rating) || 5)));
    cloudState.feedbackRating = intRating;
    const label = document.getElementById('feedback-rating-label');
    if (label) label.textContent = `${intRating} / 5`;
    document.querySelectorAll('.feedback-star-btn').forEach(btn => {
        const val = Number(btn.getAttribute('data-star'));
        btn.classList.toggle('text-mustard', val <= intRating);
        btn.classList.toggle('text-walnut/25', val > intRating);
    });
}

async function handleFeedbackSubmit(e) {
    e.preventDefault();
    if (!cloudState.user || !cloudState.db || !cloudState.firestoreApi) {
        showToast('Log eerst in om feedback te versturen.', 'info');
        return;
    }
    const msgInput = document.getElementById('feedback-message');
    const submitBtn = document.getElementById('feedback-submit-btn');
    const message = msgInput.value.trim();
    if (!message) return;

    submitBtn.disabled = true;
    const origText = submitBtn.textContent;
    submitBtn.textContent = 'Versturen...';

    try {
        const { collection, addDoc } = cloudState.firestoreApi;
        const ratingInt = Math.max(1, Math.min(5, Math.round(Number(cloudState.feedbackRating) || 5)));
        await addDoc(collection(cloudState.db, 'app_reviews'), {
            uid: cloudState.user.uid,
            userName: getUserDisplayName(cloudState.user).slice(0, 80),
            userEmail: String(cloudState.user.email || '').slice(0, 120),
            rating: ratingInt,
            message: message.slice(0, 600),
            read: false,
            createdAt: Date.now()
        });
        msgInput.value = '';
        setFeedbackRating(5);
        showToast('Bedankt! Je review is verstuurd.');
    } catch (err) {
        console.error('Kon feedback niet opslaan:', err);
        showToast('Versturen mislukt. Controleer de Firestore-regels voor app_reviews.', 'error');
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = origText;
    }
}

async function toggleFeedbackRead(docId, readState) {
    if (!isAdminUser() || !cloudState.db || !cloudState.firestoreApi) return;
    try {
        const { doc, updateDoc } = cloudState.firestoreApi;
        await updateDoc(doc(cloudState.db, 'app_reviews', docId), { read: Boolean(readState) });
    } catch (err) {
        console.error('Kon status van feedback niet wijzigen:', err);
        showToast('Bijwerken mislukt.', 'error');
    }
}

async function deleteFeedbackItem(docId) {
    if (!isAdminUser() || !cloudState.db || !cloudState.firestoreApi) return;
    try {
        const { doc, deleteDoc } = cloudState.firestoreApi;
        await deleteDoc(doc(cloudState.db, 'app_reviews', docId));
        showToast('Bericht verwijderd.');
    } catch (err) {
        console.error('Kon bericht niet verwijderen:', err);
        showToast('Verwijderen mislukt.', 'error');
    }
}

function saveLocalRecordsOnly() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state.records));
        cloudState.localBackupRecords = state.records.slice();
    } catch (e) {
        console.error('Opslaan in localStorage mislukt:', e);
    }
}

async function saveRecords() {
    if (cloudState.sharedViewUid) return;
    saveLocalRecordsOnly();

    if (cloudState.enabled && cloudState.user && cloudState.db && !cloudState.isApplyingRemote) {
        if (state.records.length > MAX_CLOUD_RECORDS) {
            showToast(`Maximaal ${MAX_CLOUD_RECORDS} LP's in de cloud; lokaal wel opgeslagen.`, 'info');
            return;
        }
        const { doc, setDoc } = cloudState.firestoreApi;
        const displayName = getUserDisplayName(cloudState.user).slice(0, 60);
        const userDocRef = doc(cloudState.db, 'users', cloudState.user.uid, 'wishlist', 'data');
        // Firestore zet de wijziging meteen in de offline-opslag, maar het wachten duurt tot de server hem heeft.
        // Zonder (goed) internet wachten we daar niet op: de app gaat door en verstuurt het later vanzelf.
        const verstuur = (async () => {
            await setDoc(userDocRef, {
                records: state.records,
                updatedAt: Date.now(),
                email: cloudState.user.email || '',
                displayName: displayName
            });
            if (!cloudState.privacyKnown) await loadPrivacySettings(cloudState.user.uid);
            await syncSharedCopy(displayName, false);
            updateCloudStatusUI('Gesynchroniseerd');
            return 'klaar';
        })().catch((err) => {
            console.error('Kon niet opslaan in Cloud Firestore:', err);
            updateCloudStatusUI('Sync-fout');
            showToast('Opslaan in de cloud mislukt; lokaal bewaard.', 'error');
            return 'fout';
        });
        const wachtTijd = navigator.onLine === false ? 0 : 4000;
        const uitkomst = await Promise.race([verstuur, new Promise(r => setTimeout(() => r('wacht'), wachtTijd))]);
        if (uitkomst === 'wacht') updateCloudStatusUI('Offline: wordt verstuurd zodra je online bent');
    }
}

function setAccountTab(tabName) {
    const validTabs = ['share', 'follow', 'backup'];
    const target = validTabs.includes(tabName) ? tabName : 'share';
    cloudState.accountTab = target;

    document.querySelectorAll('.account-tab-btn').forEach(btn => {
        const isActive = btn.getAttribute('data-account-tab') === target;
        btn.className = isActive
            ? 'account-tab-btn py-1.5 px-2 rounded-lg text-xs font-bold bg-walnut text-paper transition cursor-pointer truncate'
            : 'account-tab-btn py-1.5 px-2 rounded-lg text-xs font-bold text-walnut hover:bg-walnut/10 transition cursor-pointer truncate';
    });

    document.querySelectorAll('.account-panel').forEach(panel => {
        panel.classList.toggle('hidden', panel.id !== `account-panel-${target}`);
    });
}

function updateCloudStatusUI(customNote = '') {
    const appTitleEl = document.getElementById('app-main-title');
    const statusLabel = document.getElementById('sync-status-label');
    const authBtnLabel = document.getElementById('auth-btn-label');
    const statusDot = document.getElementById('auth-status-dot');
    const footerInfo = document.getElementById('footer-storage-info');
    const loggedInView = document.getElementById('auth-logged-in-view');
    const loggedOutView = document.getElementById('auth-logged-out-view');
    const userEmailEl = document.getElementById('auth-user-email');
    const profileNameInput = document.getElementById('profile-display-name');
    const cloudStateEl = document.getElementById('auth-cloud-state');
    const mergePrompt = document.getElementById('local-merge-prompt');
    const mergeCountEl = document.getElementById('local-merge-count');

    syncReadOnlyShellUI();
    renderMenu();

    if (cloudState.sharedViewUid) {
        const owner = cloudState.sharedOwnerName || 'Gedeelde platenbak';
        if (appTitleEl) appTitleEl.textContent = `De Platenbak van ${owner}`;
        if (statusLabel) {
            statusLabel.textContent = 'Alleen-lezen weergave';
            statusLabel.classList.remove('hidden');
        }
        setMenuButton('tekst', 'Eigen bak');
        return;
    }

    if (cloudState.user) {
        const displayName = getUserDisplayName(cloudState.user);
        if (appTitleEl) appTitleEl.textContent = `De Platenbak van ${displayName}`;
        if (statusLabel) {
            statusLabel.textContent = '';
            statusLabel.classList.add('hidden');
        }
        setMenuButton('initiaal', displayName);
        if (footerInfo) {
            footerInfo.textContent = `De Platenbak • Gesynchroniseerd via Cloud Firestore (${displayName}) • iTunes & MusicBrainz`;
        }
        if (loggedInView && loggedOutView) {
            loggedInView.classList.remove('hidden');
            loggedOutView.classList.add('hidden');
            userEmailEl.textContent = cloudState.user.email || displayName;
            if (profileNameInput && document.activeElement !== profileNameInput) {
                profileNameInput.value = displayName;
            }
            cloudStateEl.textContent = customNote || 'Live gesynchroniseerd met Cloud Firestore';
            syncPrivacyCheckboxes();

            const localCount = cloudState.localBackupRecords.length;
            if (localCount > 0 && state.records.length === 0) {
                mergeCountEl.textContent = String(localCount);
                mergePrompt.classList.remove('hidden');
            } else {
                mergePrompt.classList.add('hidden');
            }
        }
        updateAdminFeedbackUI();
    } else {
        if (appTitleEl) appTitleEl.textContent = 'De Platenbak';
        if (statusLabel) {
            statusLabel.textContent = '';
            statusLabel.classList.add('hidden');
        }
        setMenuButton('gast');
        if (footerInfo) {
            footerInfo.textContent = 'De Platenbak • Gegevens worden lokaal & via Cloud Firestore bewaard • iTunes & MusicBrainz';
        }
        if (loggedInView && loggedOutView) {
            loggedInView.classList.add('hidden');
            loggedOutView.classList.remove('hidden');
        }
        updateAdminFeedbackUI();
    }
}

async function initFirebaseCloud() {
    try {
        const [appMod, authMod, fsMod] = await Promise.all([
            import('https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js'),
            import('https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js'),
            import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js')
        ]);

        const app = appMod.initializeApp(FIREBASE_CONFIG);
        const auth = authMod.getAuth(app);
        // Offline-opslag: je bak staat ook op dit apparaat, zodat de app zonder internet opent.
        // Wijzigingen zonder internet worden bewaard en verstuurd zodra er weer verbinding is.
        let db;
        try {
            db = fsMod.initializeFirestore(app, {
                localCache: fsMod.persistentLocalCache({ tabManager: fsMod.persistentMultipleTabManager() })
            });
        } catch (cacheErr) {
            console.warn('Offline-opslag niet beschikbaar, gewone verbinding:', cacheErr);
            db = fsMod.getFirestore(app);
        }

        cloudState.auth = auth;
        cloudState.db = db;
        cloudState.authApi = authMod;
        cloudState.firestoreApi = fsMod;
        cloudState.enabled = true;

        if (!cloudState.sharedViewUid) loadPlatoOffers();

        if (cloudState.sharedViewUid) {
            const { doc, getDoc } = fsMod;
            try {
                const sharedSnap = await getDoc(doc(db, 'shared_wishlists', cloudState.sharedViewUid));
                if (sharedSnap.exists() && Array.isArray(sharedSnap.data().records)) {
                    state.records = sharedSnap.data().records.map(normalizeImportedRecord).filter(Boolean);
                    cloudState.sharedOwnerName = sharedSnap.data().ownerName || 'Vriend';
                    cloudState.sharedLoaded = true;
                    updateCloudStatusUI();
                    render();
                    showToast(`Platenbak van ${cloudState.sharedOwnerName} geopend (alleen lezen).`);
                } else {
                    showToast('Deze platenbak bestaat niet of wordt niet (meer) gedeeld.', 'error');
                }
            } catch (shareErr) {
                console.error('Fout bij laden gedeelde platenbak:', shareErr);
                showToast('Kon gedeelde lijst niet openen. Controleer Firestore-regels.', 'error');
            }

            authMod.onAuthStateChanged(auth, async (sharedViewer) => {
                cloudState.user = sharedViewer || null;
                // Wie een gedeelde bak bekijkt, ziet zijn eigen weergave
                if (sharedViewer) loadWeergaveFromAccount(sharedViewer.uid);
                else renderWeergaveControl();
                await refreshSharedFollowState();
                updateFollowBar();
            });
            updateFollowBar();
            return;
        }

        authMod.onAuthStateChanged(auth, async (user) => {
            if (typeof cloudState.unsubscribeSnapshot === 'function') {
                cloudState.unsubscribeSnapshot();
                cloudState.unsubscribeSnapshot = null;
            }
            if (typeof cloudState.unsubscribeFeedback === 'function') {
                cloudState.unsubscribeFeedback();
                cloudState.unsubscribeFeedback = null;
            }

            cloudState.user = user || null;
            cloudState.adminFeedbackItems = [];
            renderWeergaveControl();

            if (user) {
                updateCloudStatusUI('Laden...');
                const { doc, getDoc, setDoc, onSnapshot, collection } = cloudState.firestoreApi;
                const userDocRef = doc(cloudState.db, 'users', user.uid, 'wishlist', 'data');
                const displayName = getUserDisplayName(user).slice(0, 60);
                await loadPrivacySettings(user.uid);
                loadWeergaveFromAccount(user.uid);

                try {
                    const snap = await getDoc(userDocRef);
                    if (snap.exists() && Array.isArray(snap.data().records)) {
                        const needsSlimming = recordsContainPreviewUrls(snap.data().records);
                        cloudState.isApplyingRemote = true;
                        state.records = snap.data().records.map(normalizeImportedRecord).filter(Boolean);
                        saveLocalRecordsOnly();
                        cloudState.isApplyingRemote = false;
                        render();
                        if (needsSlimming) {
                            // Eenmalig: oude opslag met preview-links kleiner wegschrijven (doet ook de gedeelde kopie).
                            await saveRecords();
                            if (!cloudState.sharingEnabled) await syncSharedCopy(displayName, true);
                        } else {
                            await syncSharedCopy(displayName, true);
                        }
                    } else if (cloudState.justRegistered) {
                        cloudState.justRegistered = false;
                        const keepLocal = cloudState.localBackupRecords.slice();
                        cloudState.isApplyingRemote = true;
                        state.records = [];
                        saveLocalRecordsOnly();
                        cloudState.localBackupRecords = keepLocal;
                        cloudState.isApplyingRemote = false;
                        render();
                        await setDoc(userDocRef, {
                            records: [],
                            updatedAt: Date.now(),
                            email: user.email || '',
                            displayName: displayName
                        });
                        await syncSharedCopy(displayName, true);
                    } else {
                        cloudState.isApplyingRemote = true;
                        state.records = [];
                        cloudState.isApplyingRemote = false;
                        render();
                    }
                } catch (readErr) {
                    console.error('Fout bij ophalen uit Firestore:', readErr);
                    showToast('Kon cloud-lijst niet ophalen. Controleer Firestore-regels.', 'error');
                }

                cloudState.unsubscribeSnapshot = onSnapshot(userDocRef, (snapshot) => {
                    if (!snapshot.exists()) return;
                    const data = snapshot.data();
                    if (!Array.isArray(data.records)) return;

                    const normalizedRemote = data.records.map(normalizeImportedRecord).filter(Boolean);
                    const remoteJson = JSON.stringify(normalizedRemote);
                    const currentJson = JSON.stringify(state.records);
                    if (remoteJson !== currentJson) {
                        cloudState.isApplyingRemote = true;
                        state.records = normalizedRemote;
                        saveLocalRecordsOnly();
                        cloudState.isApplyingRemote = false;
                        render();
                        updateCloudStatusUI('Gesynchroniseerd');
                    }
                }, (snapErr) => {
                    console.warn('Realtime listener fout:', snapErr);
                });

                if (isAdminUser(user)) {
                    cloudState.unsubscribeFeedback = onSnapshot(collection(cloudState.db, 'app_reviews'), (querySnap) => {
                        const list = [];
                        querySnap.forEach(d => {
                            list.push({ id: d.id, ...d.data() });
                        });
                        list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
                        cloudState.adminFeedbackItems = list;
                        updateAdminFeedbackUI();
                    }, (fbErr) => {
                        console.warn('Kon feedback-inbox niet laden:', fbErr);
                    });
                }

                updateCloudStatusUI('Gesynchroniseerd');
                showToast(`Welkom terug, ${displayName}!`);

                if (cloudState.pendingFollowUid) {
                    const pendingUid = cloudState.pendingFollowUid;
                    cloudState.pendingFollowUid = '';
                    clearFollowParamFromUrl();
                    await followUser(pendingUid);
                }
                checkFollowedUpdates();
                if (window.PlatenbakWrapped) window.PlatenbakWrapped.check(user); // WRAPPED 2026: regel weg op 31-12
            } else {
                cloudState.followUpdates = {};
                cloudState.followedList = [];
                renderFollowUpdates();
                renderFollowedList();
                updateCloudStatusUI();
                if (window.PlatenbakWrapped) window.PlatenbakWrapped.check(null); // WRAPPED 2026: regel weg op 31-12
                if (cloudState.pendingFollowUid) {
                    openMenu('login');
                    showToast('Log in of maak een account om deze platenbak te volgen.', 'info');
                }
            }
        });

        updateCloudStatusUI();
    } catch (err) {
        console.error('Firebase initialisatie mislukt:', err);
        cloudState.enabled = false;
        updateCloudStatusUI('Offline / Lokale modus');
    }
}

function setAuthModalTab(mode) {
    cloudState.authMode = mode;
    const loginTab = document.getElementById('tab-login-btn');
    const registerTab = document.getElementById('tab-register-btn');
    const submitBtn = document.getElementById('auth-submit-btn');
    const passwordInput = document.getElementById('auth-password');
    const usernameField = document.getElementById('register-username-field');
    const errorEl = document.getElementById('auth-error-msg');

    if (errorEl) errorEl.classList.add('hidden');

    if (mode === 'register') {
        loginTab.className = 'py-1.5 rounded-lg text-xs font-bold text-walnut hover:bg-walnut/10 transition cursor-pointer';
        registerTab.className = 'py-1.5 rounded-lg text-xs font-bold bg-walnut text-paper transition cursor-pointer';
        usernameField.classList.remove('hidden');
        submitBtn.textContent = 'Account aanmaken';
        passwordInput.setAttribute('autocomplete', 'new-password');
    } else {
        loginTab.className = 'py-1.5 rounded-lg text-xs font-bold bg-walnut text-paper transition cursor-pointer';
        registerTab.className = 'py-1.5 rounded-lg text-xs font-bold text-walnut hover:bg-walnut/10 transition cursor-pointer';
        usernameField.classList.add('hidden');
        submitBtn.textContent = 'Inloggen';
        passwordInput.setAttribute('autocomplete', 'current-password');
    }
}

function formatFirebaseAuthError(err) {
    const code = err && err.code ? err.code : '';
    if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) {
        return 'E-mailadres of wachtwoord klopt niet.';
    }
    if (code.includes('email-already-in-use')) {
        return 'Er bestaat al een account met dit e-mailadres.';
    }
    if (code.includes('weak-password')) {
        return 'Kies een wachtwoord van minimaal 6 tekens.';
    }
    if (code.includes('invalid-email')) {
        return 'Vul een geldig e-mailadres in.';
    }
    if (code.includes('unauthorized-domain') || code.includes('permission-denied-on-the-service')) {
        return 'Inloggen is op dit domein geblokkeerd. Open de app op je eigen domein (zoals GitHub Pages) of voeg dit domein toe bij Geautoriseerde domeinen in Firebase Authentication.';
    }
    return 'Inloggen mislukt. Controleer je gegevens en internetverbinding.';
}

async function handleAuthFormSubmit(e) {
    e.preventDefault();
    const usernameInput = document.getElementById('auth-username');
    const emailInput = document.getElementById('auth-email');
    const passwordInput = document.getElementById('auth-password');
    const submitBtn = document.getElementById('auth-submit-btn');
    const errorEl = document.getElementById('auth-error-msg');

    const username = usernameInput ? usernameInput.value.trim() : '';
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) return;
    if (!cloudState.enabled || !cloudState.auth || !cloudState.authApi) {
        errorEl.textContent = 'Firebase is nog niet verbonden. Probeer het over een paar seconden opnieuw.';
        errorEl.classList.remove('hidden');
        return;
    }

    errorEl.classList.add('hidden');
    submitBtn.disabled = true;
    const originalText = submitBtn.textContent;
    submitBtn.textContent = 'Even geduld...';

    try {
        const { signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile } = cloudState.authApi;
        if (cloudState.authMode === 'register') {
            cloudState.justRegistered = true;
            const cred = await createUserWithEmailAndPassword(cloudState.auth, email, password);
            if (username && cred.user) {
                await updateProfile(cred.user, { displayName: username });
            }
        } else {
            cloudState.justRegistered = false;
            await signInWithEmailAndPassword(cloudState.auth, email, password);
        }
        if (usernameInput) usernameInput.value = '';
        emailInput.value = '';
        passwordInput.value = '';
        updateCloudStatusUI('Gesynchroniseerd');
        document.getElementById('auth-modal').classList.add('hidden');
    } catch (err) {
        cloudState.justRegistered = false;
        console.error('Auth fout:', err);
        errorEl.textContent = formatFirebaseAuthError(err);
        errorEl.classList.remove('hidden');
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = originalText;
    }
}

async function handleUpdateDisplayName(e) {
    e.preventDefault();
    if (!cloudState.user || !cloudState.authApi) return;
    const input = document.getElementById('profile-display-name');
    const newName = input.value.trim();
    if (!newName) return;

    try {
        await cloudState.authApi.updateProfile(cloudState.user, { displayName: newName });
        updateCloudStatusUI('Gesynchroniseerd');
        await saveRecords();
        showToast(`Gebruikersnaam opgeslagen als "${newName}"!`);
    } catch (err) {
        console.error('Kon gebruikersnaam niet bijwerken:', err);
        showToast('Kon gebruikersnaam niet opslaan.', 'error');
    }
}

function copyTextToClipboard(text, successMessage) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
        document.execCommand('copy');
        showToast(successMessage);
    } catch (err) {
        showToast('Kopiëren mislukt.', 'error');
    }
    document.body.removeChild(textarea);
}

// Opent het deelmenu van de telefoon (WhatsApp, Berichten, mail...).
// Kan het toestel dat niet, of gaat er iets mis, dan kopieert hij zoals voorheen.
async function shareOrCopy({ title, text, url }, copyText, copiedMessage) {
    if (navigator.share) {
        try {
            const data = { title };
            if (text) data.text = text;
            if (url) data.url = url;
            await navigator.share(data);
            return;
        } catch (err) {
            if (err && err.name === 'AbortError') return; // zelf gesloten
        }
    }
    copyTextToClipboard(copyText, copiedMessage);
}

async function handleLogout() {
    if (!cloudState.auth || !cloudState.authApi) return;
    try {
        stopAudioPreview();
        if (typeof cloudState.unsubscribeSnapshot === 'function') {
            cloudState.unsubscribeSnapshot();
            cloudState.unsubscribeSnapshot = null;
        }
        if (typeof cloudState.unsubscribeFeedback === 'function') {
            cloudState.unsubscribeFeedback();
            cloudState.unsubscribeFeedback = null;
        }
        await cloudState.authApi.signOut(cloudState.auth);
        state.records = [];
        cloudState.localBackupRecords = [];
        cloudState.followUpdates = {};
        cloudState.followedList = [];
        cloudState.sharingEnabled = false;
        cloudState.shareNotes = false;
        cloudState.privacyKnown = false;
        cloudState.accountTab = 'share';
        setAccountTab('share');
        renderFollowUpdates();
        renderFollowedList();
        try {
            localStorage.removeItem(STORAGE_KEY);
            localStorage.removeItem('de_platenbak_vinyl_wishlist_v1');
        } catch (storageErr) {
            console.warn('Kon localStorage niet wissen bij uitloggen:', storageErr);
        }
        render();
        updateCloudStatusUI();
        document.getElementById('auth-modal').classList.add('hidden');
        showToast('Je bent uitgelogd en de sessie is gewist.');
    } catch (err) {
        console.error('Uitloggen mislukt:', err);
    }
}
