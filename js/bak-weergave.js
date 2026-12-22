/* De Platenbak: Bak-weergave: bladeren door een kist met hoezen. */

// =====================================================================
// BAK-WEERGAVE: BLADEREN DOOR EEN KIST MET HOEZEN
// Er staan nooit meer dan elf hoezen in de pagina, dus ook een grote bak blijft soepel.
// =====================================================================
const BAK_ACHTER = 7; // zoveel hoezen steken er achter de voorste uit
const BAK_VOOR = 2;   // zoveel omgeklapte hoezen liggen er voor
const BAK_TIP_KEY = 'platenbak_bak_tip_gezien';
const bak = { vak: null, kist: null, pool: [], lijst: [], pos: 0, doel: 0, frame: 0, getoond: '', kenmerk: '' };
const klem = (x, min, max) => Math.max(min, Math.min(max, x));

function bakVoorste() {
    const nu = klem(Math.round(bak.pos), 0, bak.lijst.length - 1);
    return bak.pool.find(el => !el.hidden && el.nr === nu) || null;
}

function toonBakWeergave(grid, records) {
    if (!bak.vak) maakBakWeergave();
    if (!grid.contains(bak.vak)) {
        grid.className = '';
        grid.replaceChildren(bak.vak);
    }
    // Zelfde filter en volgorde: blijf bij de plaat waar je was. Anders weer vooraan beginnen.
    const facetten = Object.values(huidigeFacetKeuze()).map(set => [...set]);
    const kenmerk = JSON.stringify([cloudState.sharedViewUid, state.statusFilter, state.sortBy, state.localQuery, facetten]);
    const huidige = bak.lijst[klem(Math.round(bak.doel), 0, Math.max(0, bak.lijst.length - 1))];
    let plek = 0;
    if (kenmerk === bak.kenmerk && huidige) {
        const zelfde = records.findIndex(r => r.id === huidige.id);
        plek = zelfde >= 0 ? zelfde : klem(Math.round(bak.doel), 0, records.length - 1);
    }
    const bezig = bak.frame && plek === bak.doel;
    bak.kenmerk = kenmerk;
    bak.lijst = records;
    bak.getoond = '';
    const schuif = bak.vak.querySelector('.bak-schuif');
    schuif.max = records.length - 1;
    if (!bezig && !bak.sleep) { bakStop(); bak.pos = bak.doel = plek; }
    tekenBak();
}

function tekenBak() {
    const n = bak.pool.length;
    const begin = Math.ceil(bak.pos) - BAK_VOOR - 1;
    for (let i = begin; i < begin + n; i++) {
        const el = bak.pool[((i % n) + n) % n];
        const record = bak.lijst[i];
        const d = i - bak.pos;
        if (!record || d < -BAK_VOOR || d > BAK_ACHTER + 1) { el.hidden = true; continue; }
        el.hidden = false;
        el.nr = i;
        el.style.zIndex = 5000 - i;
        el.dataset.id = record.id;
        const src = sanitizeImageUrl(record.artwork);
        if (el.src !== src) {
            // Nieuw plaatje in plaats van een andere src: anders zie je even de vorige hoes.
            el.src = src;
            const img = document.createElement('img');
            img.alt = '';
            img.draggable = false;
            img.decoding = 'async';
            img.onerror = () => { img.onerror = null; img.src = FALLBACK_COVER; };
            img.src = src;
            el.firstElementChild.replaceChildren(img);
        }
        if (d >= 0) {
            // Staat achter de voorste: iets kleiner, de bovenrand steekt erboven uit
            el.style.transform = `perspective(1100px) translateY(${-Math.min(d, 1) * 14 - Math.max(0, d - 1) * 15 - d * 4}px) scale(${1 - Math.min(d, 8) * 0.028}) rotateX(${4 + Math.min(d, 1) * 3}deg)`;
            el.style.opacity = klem(BAK_ACHTER + 1 - d, 0, 1);
        } else {
            // Klapt naar je toe en zakt achter de voorkant van de kist
            const k = -d;
            el.style.transform = `perspective(1100px) translateY(${Math.min(k, 2) * 20}px) scale(${1 - Math.min(k, 1) * 0.2}) rotateX(${4 - Math.min(k, 1) * 76 - Math.max(0, k - 1) * 8}deg)`;
            el.style.opacity = klem((BAK_VOOR - k) * 1.4, 0, 1);
        }
    }
    const nu = klem(Math.round(bak.pos), 0, bak.lijst.length - 1);
    const record = bak.lijst[nu];
    const sleutel = record ? `${nu}/${bak.lijst.length}/${record.id}` : '';
    if (!record || sleutel === bak.getoond) return;
    bak.getoond = sleutel;
    const badge = getRecordStatusBadge(record);
    bak.vak.querySelector('.bak-info').innerHTML = `
                <p class="text-sm sm:text-base font-bold text-ink line-clamp-1">${escapeHtml(record.artist)}</p>
                <h3 class="font-serif font-normal text-lg sm:text-xl text-walnut leading-snug line-clamp-1">${escapeHtml(record.album)}</h3>
                <div class="mt-1.5 flex items-center justify-center gap-2 text-xs">
                    <span class="inline-block px-2 py-0.5 rounded-md font-mono font-bold text-[11px] uppercase ${badge.stampClass}">${badge.label}</span>
                    ${renderPlatoRecordTag(record, 'list')}
                </div>`;
    bak.vak.querySelector('.bak-stand').textContent = `${nu + 1}/${bak.lijst.length}`;
    const schuif = bak.vak.querySelector('.bak-schuif');
    if (!bak.schuift) schuif.value = nu;
    schuif.setAttribute('aria-valuetext', `${record.artist}, ${record.album}`);
}

function bakStop() {
    cancelAnimationFrame(bak.frame);
    bak.frame = 0;
}

function bakStap() {
    const rest = bak.doel - bak.pos;
    if (Math.abs(rest) < 0.002) {
        bak.pos = bak.doel;
        bak.frame = 0;
        tekenBak();
        return;
    }
    bak.pos += rest * 0.17;
    tekenBak();
    bak.frame = requestAnimationFrame(bakStap);
}

function bakNaar(plek) {
    bak.doel = klem(Math.round(plek), 0, bak.lijst.length - 1);
    if (!canAnimateCover()) { bakStop(); bak.pos = bak.doel; tekenBak(); return; }
    // Grote sprong: niet langs alle hoezen ertussen, die zouden allemaal geladen worden.
    const rest = bak.doel - bak.pos;
    if (Math.abs(rest) > 16) bak.pos = bak.doel - Math.sign(rest) * 8;
    if (!bak.frame) bak.frame = requestAnimationFrame(bakStap);
}

function bakTipWeg() {
    const tip = bak.vak.querySelector('.bak-tip');
    if (!tip || tip.style.opacity === '0') return;
    tip.style.opacity = '0';
    try { localStorage.setItem(BAK_TIP_KEY, '1'); } catch (e) { /* dan volgende keer nog eens */ }
}

function maakBakWeergave() {
    const vak = document.createElement('div');
    const knop = 'shrink-0 w-11 h-11 flex items-center justify-center rounded-xl bg-cardboard border border-walnut/20 text-ink hover:bg-mustard/25 transition cursor-pointer';
    const pijl = (d) => `<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="${d}"/></svg>`;
    vak.innerHTML = `
                <div class="bak-kist rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-burnt" tabindex="0" role="group" aria-label="Bak met platen. Pijl omlaag is de volgende plaat, pijl omhoog de vorige, Enter opent de details.">
                    <div class="bak-bodem"></div><div class="bak-wand links"></div><div class="bak-wand rechts"></div>
                    <div class="bak-voorkant"></div>
                    <div class="bak-tip px-3.5 py-2 rounded-xl bg-ink text-paper text-xs font-semibold">Trek de hoes naar je toe</div>
                </div>
                <div class="bak-info pt-3 text-center min-h-[92px]" aria-live="polite"></div>
                <div class="mt-2 mx-auto max-w-lg flex items-center gap-2.5">
                    <button type="button" class="bak-vorige ${knop}" aria-label="Vorige plaat">${pijl('M5 15l7-7 7 7')}</button>
                    <input type="range" min="0" value="0" class="bak-schuif flex-1 min-w-0 h-11 cursor-pointer" aria-label="Snel door de bak">
                    <span class="bak-stand font-mono text-xs font-bold text-walnut text-center min-w-[4.5em]"></span>
                    <button type="button" class="bak-volgende ${knop}" aria-label="Volgende plaat">${pijl('M19 9l-7 7-7-7')}</button>
                </div>`;
    const kist = vak.querySelector('.bak-kist');
    bak.vak = vak;
    bak.kist = kist;
    for (let i = 0; i < BAK_ACHTER + BAK_VOOR + 2; i++) {
        const el = document.createElement('div');
        el.className = 'bak-plaat';
        el.hidden = true;
        el.innerHTML = '<div class="album-sleeve"></div>';
        kist.insertBefore(el, kist.querySelector('.bak-voorkant'));
        bak.pool.push(el);
    }
    try { if (localStorage.getItem(BAK_TIP_KEY)) vak.querySelector('.bak-tip').remove(); } catch (e) { /* tip blijft staan */ }

    // Slepen: omlaag = naar je toe = volgende plaat
    kist.addEventListener('pointerdown', (e) => {
        if (e.button || bak.sleep) return;
        bakStop();
        bak.sleep = { id: e.pointerId, y: e.clientY, pos: bak.pos, spoor: [[e.timeStamp, e.clientY]], ver: 0 };
        kist.setPointerCapture(e.pointerId);
    });
    kist.addEventListener('pointermove', (e) => {
        const g = bak.sleep;
        if (!g || e.pointerId !== g.id) return;
        const dy = e.clientY - g.y;
        g.ver = Math.max(g.ver, Math.abs(dy));
        if (g.ver < 6) return;
        bakTipWeg();
        g.spoor.push([e.timeStamp, e.clientY]);
        if (g.spoor.length > 6) g.spoor.shift();
        bak.pos = klem(g.pos + dy / (kist.clientHeight * 0.28), -0.3, bak.lijst.length - 0.7);
        tekenBak();
    });
    const los = (e) => {
        const g = bak.sleep;
        if (!g || e.pointerId !== g.id) return;
        bak.sleep = null;
        if (g.ver < 6 && e.type === 'pointerup') { tik(e); return; }
        const a = g.spoor[0], b = g.spoor[g.spoor.length - 1];
        const snel = e.timeStamp - b[0] > 80 ? 0 : (b[1] - a[1]) / Math.max(1, b[0] - a[0]); // px per ms
        let door = snel * Math.abs(snel) * 1.3 + snel * 0.8;
        if (Math.abs(snel) > 0.25 && Math.abs(door) < 0.55) door = 0.55 * Math.sign(snel);
        bakNaar(bak.pos + klem(door, -14, 14));
    };
    kist.addEventListener('pointerup', los);
    kist.addEventListener('pointercancel', los);
    kist.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

    const openVoorste = () => {
        bakStop();
        bak.pos = bak.doel = klem(Math.round(bak.pos), 0, bak.lijst.length - 1);
        tekenBak();
        const el = bakVoorste();
        if (el) openDetailAnimated(el.dataset.id, el);
    };
    const tik = (e) => {
        const el = bakVoorste();
        if (!el) return;
        const r = el.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right) { bakNaar(bak.pos); return; }
        // Tik op een hoes die erachter uitsteekt: die naar voren halen
        if (e.clientY < r.top) { bakNaar(Math.round(bak.pos) + klem(Math.ceil((r.top - e.clientY) / 16), 1, BAK_ACHTER)); return; }
        openVoorste();
    };

    // Muiswiel: pas aan het begin of eind van de bak scrolt de pagina weer
    let wiel = 0, wielKlok = 0;
    kist.addEventListener('wheel', (e) => {
        if (e.ctrlKey || (e.deltaY < 0 && bak.doel <= 0) || (e.deltaY > 0 && bak.doel >= bak.lijst.length - 1)) return;
        e.preventDefault();
        bakTipWeg();
        wiel += e.deltaMode ? e.deltaY * 30 : e.deltaY;
        clearTimeout(wielKlok);
        wielKlok = setTimeout(() => { wiel = 0; }, 160);
        const stappen = Math.trunc(wiel / 60);
        if (stappen) { wiel -= stappen * 60; bakNaar(bak.doel + stappen); }
    }, { passive: false });
    kist.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openVoorste(); return; }
        const stap = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, PageDown: 10, PageUp: -10, Home: -1e5, End: 1e5 }[e.key];
        if (stap) { e.preventDefault(); bakNaar(bak.doel + stap); }
    });
    vak.querySelector('.bak-vorige').addEventListener('click', () => bakNaar(bak.doel - 1));
    vak.querySelector('.bak-volgende').addEventListener('click', () => bakNaar(bak.doel + 1));
    const schuif = vak.querySelector('.bak-schuif');
    schuif.addEventListener('input', () => { bak.schuift = true; bakNaar(Number(schuif.value)); });
    schuif.addEventListener('change', () => { bak.schuift = false; });
}
