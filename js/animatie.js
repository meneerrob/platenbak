/* De Platenbak: De hoes die van de bak naar de details vliegt en terug. */

// =====================================================================
// ANIMATIE: HOES GROEIT VAN DE BAK NAAR DE DETAILS EN WEER TERUG
// Een kopie van de hoes vliegt met transform (GPU) van de ene plek naar de andere,
// het venster vaagt in of uit. Uit bij 'minder beweging' en in oude browsers.
// =====================================================================
const COVER_EASING = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
let coverAnimation = null; // { finish: () => void } zolang er een animatie loopt

function canAnimateCover() {
    if (typeof Element === 'undefined' || typeof Element.prototype.animate !== 'function') return false;
    return !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

// Is het element (deels) zichtbaar, op het scherm en binnen een eventuele scrollcontainer?
function isElementVisible(el, clipEl) {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const c = clipEl
        ? clipEl.getBoundingClientRect()
        : { top: 0, left: 0, bottom: window.innerHeight, right: window.innerWidth };
    return r.bottom > c.top && r.top < c.bottom && r.right > c.left && r.left < c.right;
}

function getCardCover(cardEl) {
    if (!cardEl) return null;
    const sleeve = cardEl.querySelector('.album-sleeve');
    if (sleeve) return sleeve;
    const img = cardEl.querySelector('img');
    return img ? img.parentElement : null;
}

function findCardCover(recordId) {
    const cards = document.querySelectorAll('[data-action="open-detail"]');
    for (const card of cards) {
        if (card.dataset.id === recordId) return getCardCover(card);
    }
    return null;
}

function getDetailCover() {
    return document.querySelector('#detail-modal-body .hoes-voor') || document.querySelector('#detail-modal-body .detail-cover > div');
}

// Kopie van `source` op de plek `atRect`, die beweegt tussen `fromRect` en `toRect`.
function flyCover(source, atRect, fromRect, toRect, duration) {
    const clone = source.cloneNode(true);
    clone.removeAttribute('id');
    clone.classList.add('cover-flight');
    clone.setAttribute('aria-hidden', 'true');
    clone.style.position = 'fixed';
    clone.style.zIndex = '60';
    clone.style.margin = '0';
    clone.style.left = atRect.left + 'px';
    clone.style.top = atRect.top + 'px';
    clone.style.width = atRect.width + 'px';
    clone.style.height = atRect.height + 'px';
    document.body.appendChild(clone);
    const toTransform = (r) => `translate(${r.left - atRect.left}px, ${r.top - atRect.top}px) scale(${r.width / atRect.width})`;
    const anim = clone.animate(
        [{ transform: toTransform(fromRect) }, { transform: toTransform(toRect) }],
        { duration, easing: COVER_EASING, fill: 'forwards' }
    );
    return { clone, anim };
}

function finishCoverAnimation() {
    if (coverAnimation) coverAnimation.finish();
}

// ===== Uitklappende kaart =====
// Openen: de kaart groeit vanaf zijn plek tot het detailvenster, de hoes vliegt mee naar boven
// en de details verschijnen in de tweede helft. Sluiten: precies andersom. Alleen transform en opacity.
const EXPAND_OPEN_MS = 440;
const EXPAND_CLOSE_MS = 380;
const EXPAND_EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';

function findCard(recordId) {
    // In de bak-weergave krimpen de details terug naar de voorste hoes.
    const voorste = state.viewMode === 'bak' ? bakVoorste() : null;
    if (voorste) return voorste.dataset.id === recordId ? voorste : null;
    for (const card of document.querySelectorAll('[data-action="open-detail"]')) {
        if (card.dataset.id === recordId) return card;
    }
    return null;
}
function detailPanel(modal) {
    return modal.querySelector(':scope > .detail-panel');
}
function rectTransform(from, to) {
    return `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;
}
// Achtergrond en leeg vlak komen vóór het venster in de modal, zodat het venster er bovenop ligt.
function makeExpandLayers(modal, panel, atRect) {
    const backdrop = document.createElement('div');
    backdrop.className = 'detail-backdrop';
    backdrop.setAttribute('aria-hidden', 'true');
    modal.insertBefore(backdrop, panel);
    let shell = null;
    if (atRect) {
        shell = document.createElement('div');
        shell.className = 'detail-shell';
        shell.setAttribute('aria-hidden', 'true');
        shell.style.left = atRect.left + 'px';
        shell.style.top = atRect.top + 'px';
        shell.style.width = atRect.width + 'px';
        shell.style.height = atRect.height + 'px';
        shell.style.borderRadius = getComputedStyle(panel).borderRadius;
        modal.insertBefore(shell, panel);
    }
    modal.classList.add('expanding');
    return { backdrop, shell };
}

function openDetailAnimated(recordId, cardEl) {
    finishCoverAnimation();
    const modal = document.getElementById('detail-modal');
    const alreadyOpen = modal && !modal.classList.contains('hidden');
    if (!canAnimateCover() || alreadyOpen) {
        openDetailModal(recordId);
        return;
    }
    const card = cardEl && isElementVisible(cardEl) ? cardEl : null;
    // Haal het indruk-effect van de kaart weg, anders meten we een iets kleinere kaart
    if (card) card.classList.remove('druk-in', 'druk-uit', 'druk-zacht');
    const cardRect = card ? card.getBoundingClientRect() : null;
    const from = getCardCover(cardEl);
    const fromRect = card && isElementVisible(from) ? from.getBoundingClientRect() : null;

    openDetailModal(recordId);
    if (modal.classList.contains('hidden')) return;
    const body = document.getElementById('detail-modal-body');
    if (body) body.scrollTop = 0;
    const panel = detailPanel(modal);
    const panelRect = panel.getBoundingClientRect();
    // Eindplek van de hoes meten vóórdat het venster zelf beweegt, anders landt de vliegende hoes
    // net naast de echte en verspringt hij op het eind.
    const to = getDetailCover();
    const toRect = to ? to.getBoundingClientRect() : null;
    const { backdrop, shell } = makeExpandLayers(modal, panel, cardRect ? panelRect : null);

    const anims = [];
    anims.push(backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: EXPAND_OPEN_MS * 0.8, easing: 'ease-out', fill: 'forwards' }));
    let flight = null;
    if (shell) {
        // De kaart zelf maakt plaats voor het groeiende vlak
        card.style.visibility = 'hidden';
        anims.push(shell.animate(
            [{ transform: rectTransform(cardRect, panelRect) }, { transform: 'none' }],
            { duration: EXPAND_OPEN_MS, easing: EXPAND_EASING, fill: 'forwards' }
        ));
        anims.push(panel.animate(
            [
                { opacity: 0 },
                { opacity: 0, offset: 0.45 },
                { opacity: 1 }
            ],
            { duration: EXPAND_OPEN_MS, easing: 'ease-out', fill: 'forwards' }
        ));
        if (fromRect && to) {
            flight = flyCover(to, toRect, fromRect, toRect, EXPAND_OPEN_MS);
            modal.classList.add('cover-flying');
        }
    } else {
        // Kaart niet in beeld (bijv. geopend vanuit een melding): venster komt rustig tevoorschijn
        anims.push(panel.animate(
            [{ opacity: 0, transform: 'scale(0.96)' }, { opacity: 1, transform: 'none' }],
            { duration: EXPAND_OPEN_MS * 0.8, easing: EXPAND_EASING, fill: 'forwards' }
        ));
    }

    let done = false;
    const finish = () => {
        if (done) return;
        done = true;
        anims.forEach(a => a.cancel());
        if (flight) { flight.anim.cancel(); flight.clone.remove(); }
        backdrop.remove();
        if (shell) shell.remove();
        if (card) card.style.visibility = '';
        modal.classList.remove('cover-flying', 'expanding');
        if (coverAnimation && coverAnimation.finish === finish) coverAnimation = null;
    };
    coverAnimation = { finish };
    Promise.all(anims.map(a => a.finished)).then(finish, finish);
}

function closeDetailAnimated(closeNow) {
    const modal = document.getElementById('detail-modal');
    if (coverAnimation) {
        finishCoverAnimation();
        if (!modal || modal.classList.contains('hidden')) return;
    }
    if (!modal || modal.classList.contains('hidden') || !canAnimateCover()) {
        closeNow();
        return;
    }
    const panel = detailPanel(modal);
    const card = findCard(state.activeDetailRecordId);
    const cardVisible = isElementVisible(card);
    const from = getDetailCover();
    const to = cardVisible ? getCardCover(card) : null;
    const morph = to && isElementVisible(from, document.getElementById('detail-modal-body')) && isElementVisible(to);

    modal.style.pointerEvents = 'none';
    const panelRect = panel.getBoundingClientRect();
    const { backdrop, shell } = makeExpandLayers(modal, panel, cardVisible ? panelRect : null);
    const anims = [];
    anims.push(backdrop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: EXPAND_CLOSE_MS, easing: 'ease-in', fill: 'forwards' }));
    let flight = null;
    if (shell) {
        const cardRect = card.getBoundingClientRect();
        anims.push(panel.animate(
            [{ opacity: 1 }, { opacity: 0, offset: 0.35 }, { opacity: 0 }],
            { duration: EXPAND_CLOSE_MS, easing: 'ease-out', fill: 'forwards' }
        ));
        // Het vlak krimpt terug naar de kaart en lost op het laatst op in de echte kaart eronder
        anims.push(shell.animate(
            [
                { transform: 'none', opacity: 1 },
                { transform: rectTransform(cardRect, panelRect), opacity: 1, offset: 0.8 },
                { transform: rectTransform(cardRect, panelRect), opacity: 0 }
            ],
            { duration: EXPAND_CLOSE_MS, easing: EXPAND_EASING, fill: 'forwards' }
        ));
        if (morph) {
            flight = flyCover(from, from.getBoundingClientRect(), from.getBoundingClientRect(), to.getBoundingClientRect(), EXPAND_CLOSE_MS * 0.8);
            modal.classList.add('cover-flying');
        }
    } else {
        anims.push(panel.animate(
            [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(0.96)' }],
            { duration: EXPAND_CLOSE_MS * 0.7, easing: 'ease-in', fill: 'forwards' }
        ));
    }

    let done = false;
    const finish = () => {
        if (done) return;
        done = true;
        closeNow();
        anims.forEach(a => a.cancel());
        if (flight) { flight.anim.cancel(); flight.clone.remove(); }
        backdrop.remove();
        if (shell) shell.remove();
        modal.style.pointerEvents = '';
        modal.classList.remove('cover-flying', 'expanding');
        if (coverAnimation && coverAnimation.finish === finish) coverAnimation = null;
    };
    coverAnimation = { finish };
    Promise.all(anims.map(a => a.finished)).then(finish, finish);
}
