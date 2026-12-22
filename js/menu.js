/* De Platenbak: Het menu met subpagina's, en de keuze voor licht/donker en thema. */

// ===== Menu: hoofdmenu met subpagina's =====
const MENU_TITELS = {
    main: 'Menu', account: 'Account', delen: 'Delen en privacy', volgen: 'Bakken die ik volg',
    backup: 'Back-up', weergave: 'Weergave', review: 'Review of tip', inbox: 'Ingestuurde reviews', nieuw: 'Wat is er nieuw', login: 'Inloggen'
};
const THEMA_NAMEN = { platenbak: 'Platenbak', bon: 'Koffiebar', jazz: 'Jazzclub', wutang: 'Wu Tang' };
const MODUS_NAMEN = { auto: 'Automatisch', licht: 'Licht', donker: 'Donker' };
let menuPagina = 'main';

function renderReleaseNotes() {
    const doel = document.getElementById('release-notes');
    if (!doel || doel.childElementCount) return;
    RELEASES.forEach((r) => {
        const blok = document.createElement('div');
        blok.className = 'p-3.5 rounded-2xl bg-cardboard/70 border border-walnut/15';
        const kop = document.createElement('p');
        kop.className = 'font-mono text-xs text-walnut font-bold';
        kop.textContent = 'Release ' + r.versie;
        const lijst = document.createElement('ul');
        lijst.className = 'mt-1.5 space-y-1 text-sm text-ink list-disc pl-5';
        r.regels.forEach((t) => { const li = document.createElement('li'); li.textContent = t; lijst.appendChild(li); });
        blok.append(kop, lijst);
        doel.appendChild(blok);
    });
}

function menuGo(pagina, richting = 'fwd') {
    if (!MENU_TITELS[pagina]) pagina = 'main';
    if (pagina === 'login' && cloudState.user) pagina = 'main';
    if (pagina === 'nieuw') renderReleaseNotes();
    menuPagina = pagina;
    document.querySelectorAll('#auth-modal .menu-page').forEach((sec) => {
        const actief = sec.dataset.menuPage === pagina;
        sec.classList.toggle('hidden', !actief);
        sec.classList.remove('menu-in-fwd', 'menu-in-back');
        if (actief && richting !== 'geen') {
            void sec.offsetWidth;
            sec.classList.add(richting === 'back' ? 'menu-in-back' : 'menu-in-fwd');
        }
    });
    const titel = document.getElementById('menu-title');
    if (titel) titel.textContent = MENU_TITELS[pagina];
    const terug = document.getElementById('menu-back-btn');
    if (terug) terug.classList.toggle('hidden', pagina === 'main');
    const pages = document.getElementById('menu-pages');
    if (pages) pages.scrollTop = 0;
    if (pagina === 'login') setAuthModalTab(cloudState.authMode === 'register' ? 'register' : 'login');
    if (richting !== 'geen' && titel) titel.focus({ preventScroll: true });
}

function openMenu(pagina = 'main') {
    updateCloudStatusUI();
    renderWeergaveControl();
    renderMenu();
    document.getElementById('auth-modal').classList.remove('hidden');
    menuGo(pagina, 'geen');
    const titel = document.getElementById('menu-title');
    if (titel) titel.focus({ preventScroll: true });
}

function setMenuButton(soort, tekst = '') {
    const btn = document.getElementById('open-auth-btn');
    const face = document.getElementById('menu-btn-face');
    const label = document.getElementById('auth-btn-label');
    if (!btn || !face || !label) return;
    if (soort === 'tekst') {
        btn.className = 'relative min-h-[44px] px-1 flex items-center transition cursor-pointer shrink-0';
        face.className = 'px-3.5 py-2 rounded-xl bg-cardboard hover:bg-mustard/25 border border-walnut/30 text-ink font-semibold text-xs';
        label.textContent = tekst;
        btn.setAttribute('aria-label', 'Naar je eigen bak');
        return;
    }
    // Altijd dezelfde hamburgerknop; je initiaal staat in het menu bij je profiel.
    btn.className = 'relative w-11 h-11 flex items-center justify-center transition cursor-pointer shrink-0';
    face.className = 'w-11 h-11 rounded-xl bg-cardboard text-walnut border border-walnut/30 hover:bg-mustard/25 hover:text-ink flex items-center justify-center transition';
    label.innerHTML = '<svg class="w-[22px] h-[22px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-width="2.2" d="M4 7h16M4 12h16M4 17h16"/></svg>';
    btn.setAttribute('aria-label', soort === 'initiaal' ? `Menu openen (ingelogd als ${tekst})` : 'Menu openen');
}

function renderMenu() {
    const ingelogd = Boolean(cloudState.user);
    document.querySelectorAll('#auth-modal .menu-in-only').forEach(el => el.classList.toggle('hidden', !ingelogd));
    document.querySelectorAll('#auth-modal .menu-out-only').forEach(el => el.classList.toggle('hidden', ingelogd));
    const zet = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
    if (ingelogd) {
        const naam = getUserDisplayName(cloudState.user);
        zet('menu-avatar', (naam.trim()[0] || '?').toUpperCase());
        zet('menu-profile-name', naam);
    }
    zet('menu-sub-delen', cloudState.privacyKnown
        ? `Deellink ${cloudState.sharingEnabled ? 'aan' : 'uit'} · notities ${cloudState.shareNotes ? 'zichtbaar' : 'verborgen'}`
        : 'Deellink en wie wat mag zien');
    const aantal = (cloudState.followedList || []).length;
    zet('menu-sub-volgen', aantal > 0 ? `Je volgt ${aantal} ${aantal === 1 ? 'bak' : 'bakken'}` : 'Volg de bak van een vriend');
    zet('follow-form-title', aantal > 0 ? 'Volg nog een bak' : 'Een bak volgen');
    zet('menu-sub-nieuw', 'Versie ' + RELEASES[0].versie);
    zet('menu-sub-review', ingelogd ? 'Laat weten wat je ervan vindt' : 'Kan na inloggen');
    const w = window.PlatenbakWeergave ? window.PlatenbakWeergave.get() : { modus: 'auto', thema: 'platenbak', heeftDonker: true };
    zet('menu-sub-weergave', w.heeftDonker
        ? `${MODUS_NAMEN[w.modus] || ''} · thema ${THEMA_NAMEN[w.thema] || ''}`
        : `Thema ${THEMA_NAMEN[w.thema] || ''} · altijd ${w.altijdDonker ? 'donker' : 'licht'}`);
    const adminRij = document.getElementById('admin-menu-row');
    if (adminRij) adminRij.classList.toggle('hidden', !isAdminUser());
    const adminBadge = document.getElementById('admin-menu-badge');
    if (adminBadge) {
        const ongelezen = (cloudState.adminFeedbackItems || []).filter(i => !i.read).length;
        adminBadge.textContent = String(ongelezen);
        adminBadge.classList.toggle('hidden', !isAdminUser() || ongelezen === 0);
    }
    if (!ingelogd && ['account', 'delen', 'volgen', 'inbox'].includes(menuPagina)) menuGo('main', 'geen');
    if (ingelogd && menuPagina === 'login') menuGo('main', 'geen');
}

document.addEventListener('click', (e) => {
    const naar = e.target.closest('[data-menu-go]');
    if (naar) { menuGo(naar.dataset.menuGo, 'fwd'); return; }
    if (e.target.closest('[data-menu-back]')) { menuGo('main', 'back'); return; }
    const login = e.target.closest('[data-menu-login]');
    if (login) {
        cloudState.authMode = login.dataset.menuLogin === 'register' ? 'register' : 'login';
        menuGo('login', 'fwd');
    }
});

// ===== Weergave (licht / donker / automatisch) =====
// De keuze zelf staat in window.PlatenbakWeergave (bovenin <head>). Hier: het menu en het account.
const WEERGAVE_UITLEG = {
    auto: 'Volgt de instelling van je telefoon of computer.',
    licht: 'Altijd licht, ook als je telefoon op donker staat.',
    donker: 'Altijd donker, ook als je telefoon op licht staat.'
};

function renderWeergaveControl() {
    const w = window.PlatenbakWeergave ? window.PlatenbakWeergave.get() : { modus: 'auto', kleur: 'licht' };
    document.querySelectorAll('[data-weergave-modus]').forEach((btn) => {
        const actief = btn.dataset.weergaveModus === w.modus;
        btn.setAttribute('aria-checked', actief ? 'true' : 'false');
        btn.tabIndex = actief ? 0 : -1;
        btn.classList.toggle('bg-walnut', actief);
        btn.classList.toggle('text-paper', actief);
        btn.classList.toggle('text-walnut', !actief);
        btn.classList.toggle('hover:bg-walnut/10', !actief);
    });
    document.querySelectorAll('[data-weergave-thema]').forEach((btn) => {
        const actief = btn.dataset.weergaveThema === w.thema;
        btn.setAttribute('aria-checked', actief ? 'true' : 'false');
        btn.tabIndex = actief ? 0 : -1;
    });
    const uitleg = document.getElementById('weergave-uitleg');
    if (uitleg) {
        uitleg.textContent = w.altijdDonker
            ? `Het thema ${THEMA_NAMEN[w.thema] || ''} is zelf donker, dus de app blijft donker. Je keuze hierboven geldt weer zodra je Platenbak of Koffiebar kiest.`
            : w.heeftDonker === false
            ? `Het thema ${THEMA_NAMEN[w.thema] || ''} heeft (nog) geen donkere modus, dus de app blijft licht. Je keuze hierboven geldt weer zodra je Platenbak of Koffiebar kiest.`
            : (WEERGAVE_UITLEG[w.modus] || '');
    }
    const opslag = document.getElementById('weergave-opslag');
    if (opslag) {
        opslag.textContent = cloudState.user
            ? 'Je keuze staat in je account en geldt op al je apparaten.'
            : 'Je keuze staat op dit apparaat. Log in om hem op al je apparaten te gebruiken.';
    }
    if (typeof renderMenu === 'function') renderMenu();
}

async function loadWeergaveFromAccount(uid) {
    renderWeergaveControl();
    if (!uid || !cloudState.firestoreApi || !window.PlatenbakWeergave) return;
    try {
        const { doc, getDoc } = cloudState.firestoreApi;
        const snap = await getDoc(doc(cloudState.db, 'users', uid, 'settings', 'weergave'));
        if (snap.exists()) {
            const data = snap.data() || {};
            const nu = window.PlatenbakWeergave.zet({ modus: data.modus, thema: data.thema });
            // Thema bestaat niet meer (zoals het oude Hoesarchief): het account krijgt meteen de nieuwe keuze.
            if (data.thema && data.thema !== nu.thema) await saveWeergaveToAccount();
        } else {
            // Nog niets in het account: neem de keuze van dit apparaat mee
            await saveWeergaveToAccount();
        }
    } catch (err) {
        console.warn('Weergave kon niet uit het account worden gelezen; de keuze van dit apparaat blijft gelden:', err);
    }
    renderWeergaveControl();
}

async function saveWeergaveToAccount() {
    if (!cloudState.user || !cloudState.firestoreApi || !window.PlatenbakWeergave) return;
    const w = window.PlatenbakWeergave.get();
    try {
        const { doc, setDoc } = cloudState.firestoreApi;
        await setDoc(doc(cloudState.db, 'users', cloudState.user.uid, 'settings', 'weergave'), {
            modus: w.modus,
            thema: w.thema,
            bijgewerkt: Date.now()
        });
    } catch (err) {
        console.warn('Weergave kon niet in het account worden bewaard (wel op dit apparaat):', err);
    }
}

function setWeergaveThema(thema) {
    if (!window.PlatenbakWeergave) return;
    window.PlatenbakWeergave.zet({ thema });
    renderWeergaveControl();
    saveWeergaveToAccount();
}

function setWeergaveModus(modus) {
    if (!window.PlatenbakWeergave) return;
    window.PlatenbakWeergave.zet({ modus });
    renderWeergaveControl();
    saveWeergaveToAccount();
}

document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-weergave-modus]');
    if (btn) setWeergaveModus(btn.dataset.weergaveModus);
    const tb = e.target.closest('[data-weergave-thema]');
    if (tb) setWeergaveThema(tb.dataset.weergaveThema);
});
// Pijltjestoetsen binnen de keuzegroep, zoals bij gewone keuzerondjes
document.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) || !e.target.closest) return;
    const stap = (e.key === 'ArrowLeft' || e.key === 'ArrowUp') ? -1 : 1;
    const modusBtn = e.target.closest('[data-weergave-modus]');
    const themaBtn = e.target.closest('[data-weergave-thema]');
    if (!modusBtn && !themaBtn) return;
    const sel = modusBtn ? '[data-weergave-modus]' : '[data-weergave-thema]';
    const alle = [...document.querySelectorAll(sel)];
    const volgende = alle[(alle.indexOf(modusBtn || themaBtn) + stap + alle.length) % alle.length];
    e.preventDefault();
    if (modusBtn) setWeergaveModus(volgende.dataset.weergaveModus);
    else setWeergaveThema(volgende.dataset.weergaveThema);
    volgende.focus();
});
document.addEventListener('weergave-gewijzigd', () => renderWeergaveControl());
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderWeergaveControl);
} else {
    renderWeergaveControl();
}
