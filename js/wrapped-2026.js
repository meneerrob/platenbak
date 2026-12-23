/* De Platenbak: WRAPPED 2026: dit bestand mag op 31-12-2026 weg (zie CLAUDE.md). */

// Platenbak Wrapped 2026: eenmalig jaaroverzicht, te zien tot en met 30 december 2026.
// "Gezien" staat in het account (users/{uid}/settings/wrapped2026), zonder account op dit apparaat.
(function () {
    var JAAR = 2026;
    var TOT = new Date(2026, 11, 31).getTime(); // 31 december 00:00 lokale tijd = einde
    // Op 23-12 op Robs verzoek nog één keer voor iedereen: wie Wrapped daarvoor al zag, ziet hem nog eens.
    var OPNIEUW = Date.UTC(2026, 11, 23, 10, 45);
    var LOKAAL_KEY = 'platenbak_wrapped_2026_gezien_2';
    var MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
    var gebruiker = null;
    var open = false;

    function actief() { return Date.now() < TOT; }
    function esc(t) { return escapeHtml(String(t == null ? '' : t)); }
    function platen2026() {
        return (state.records || []).filter(function (r) { return r.addedAt && new Date(r.addedAt).getFullYear() === JAAR; });
    }
    function jaarVan(r) { var j = parseInt(r.releaseYear || extractYear(r.releaseDate), 10); return j >= 1900 ? j : 0; }
    function telOp(lijst, sleutel) {
        var m = new Map();
        lijst.forEach(function (r) { var k = sleutel(r); if (k) m.set(k, (m.get(k) || 0) + 1); });
        return Array.from(m.entries()).sort(function (a, b) { return b[1] - a[1]; });
    }

    function lokaalGezien() { try { return localStorage.getItem(LOKAAL_KEY) === '1'; } catch (e) { return false; } }
    function zetGezien() {
        try { localStorage.setItem(LOKAAL_KEY, '1'); } catch (e) {}
        if (gebruiker && cloudState.db && cloudState.firestoreApi) {
            var api = cloudState.firestoreApi;
            api.setDoc(api.doc(cloudState.db, 'users', gebruiker.uid, 'settings', 'wrapped2026'), { gezien: true, gezienOp: Date.now() })
                .catch(function (e) { console.warn('Wrapped: kon gezien niet opslaan', e); });
        }
    }
    async function accountGezien(uid) {
        try {
            var api = cloudState.firestoreApi;
            var snap = await api.getDoc(api.doc(cloudState.db, 'users', uid, 'settings', 'wrapped2026'));
            return snap.exists() && snap.data().gezien === true && Number(snap.data().gezienOp || 0) >= OPNIEUW;
        } catch (e) { return lokaalGezien(); }
    }

    function dias() {
        var lijst = platen2026();
        var naam = gebruiker ? String(getUserDisplayName(gebruiker) || '').split(/[\s@]/)[0] : '';
        var uit = [];
        uit.push('<p class="w-k">De Platenbak · ' + JAAR + '</p><h2>Fijne feestdagen' + (naam ? ', ' + esc(naam) : '') + '!</h2>' +
            '<div class="w-plaat" aria-hidden="true"></div><p>Tijd om terug te kijken. Dit was jouw Platenbak in ' + JAAR + '.</p>');

        var gekocht = lijst.filter(function (r) { return r.purchased; }).length;
        var geleend = lijst.filter(function (r) { return !r.purchased && r.borrowed; }).length;
        var gezocht = lijst.length - gekocht - geleend;
        uit.push('<p class="w-k">Jouw ' + JAAR + ' in cijfers</p><h2>Je zette er ' + lijst.length + ' platen in</h2><div style="display:grid;gap:12px;margin-top:6px">' +
            '<div class="w-rij"><strong style="color:rgb(var(--c-olive))">' + gekocht + '</strong><p><span class="w-stempel" style="color:rgb(var(--c-olive))">GEKOCHT</span><br>in je kast beland</p></div>' +
            '<div class="w-rij"><strong style="color:rgb(var(--c-mustard))">' + geleend + '</strong><p><span class="w-stempel" style="color:rgb(var(--c-mustard))">GELEEND</span><br>van vrienden</p></div>' +
            '<div class="w-rij"><strong style="color:rgb(var(--c-burnt))">' + gezocht + '</strong><p><span class="w-stempel" style="color:rgb(var(--c-burnt))">GEZOCHT</span><br>nog op je verlanglijst</p></div></div>');

        var artiesten = telOp(lijst, function (r) { return String(r.artist || '').trim(); });
        if (artiesten.length && artiesten[0][1] >= 2) {
            var top = artiesten[0][0];
            var hoes = lijst.find(function (r) { return r.artist.trim() === top && r.artwork; });
            var daarna = artiesten.slice(1, 3).filter(function (a) { return a[1] >= 2; })
                .map(function (a) { return esc(a[0]) + ' (' + a[1] + ')'; }).join(' en ');
            uit.push('<p class="w-k">Jouw topartiest</p>' +
                (hoes ? '<img class="w-hoes" alt="" src="' + esc(hoes.artwork) + '">' : '<div class="w-plaat" aria-hidden="true"></div>') +
                '<h2>' + esc(top) + '</h2><p>' + artiesten[0][1] + ' platen in je bak. Niemand kwam er vaker in.</p>' +
                (daarna ? '<p class="w-klein">Daarna: ' + daarna + '</p>' : ''));
        }

        var decennia = telOp(lijst, function (r) { var j = jaarVan(r); return j ? String(Math.floor(j / 10) * 10) : ''; }).slice(0, 5);
        var genres = telOp(lijst, function (r) { return String(r.genre || '').trim(); });
        if (decennia.length) {
            var max = decennia[0][1];
            var dec = decennia[0][0];
            uit.push('<p class="w-k">Je smaak</p><h2>Jij bent een jaren \'' + dec.slice(2) + '-mens</h2><div style="display:grid;gap:10px;margin-top:6px">' +
                decennia.map(function (d, i) {
                    return '<div class="w-staaf"><b>' + d[0].slice(2) + 's</b><span class="' + (i ? '' : 'top') + '" style="width:' + Math.max(6, d[1] / max * 100) + '%"></span><small>' + d[1] + '</small></div>';
                }).join('') + '</div>' +
                (genres.length ? '<p style="margin-top:8px">Favoriete genre: <b style="color:rgb(var(--c-burnt))">' + esc(genres[0][0]) + '</b>' +
                    (genres[1] ? ', met ' + esc(genres[1][0]) + ' daarachter.' : '.') + '</p>' : ''));
        }

        var metJaar = lijst.filter(jaarVan).sort(function (a, b) { return jaarVan(a) - jaarVan(b); });
        var uren = Math.round(lijst.reduce(function (t, r) { return t + (Number(r.totalDurationMs) || 0); }, 0) / 3600000);
        if (metJaar.length >= 2) {
            var oud = metJaar[0], nieuw = metJaar[metJaar.length - 1];
            var span = jaarVan(nieuw) - jaarVan(oud);
            uit.push('<p class="w-k">Oud en nieuw</p><h2>' + (span > 1 ? 'Je bak overspant ' + span + ' jaar muziek' : 'Van oud tot nieuw') + '</h2><div class="w-paar">' +
                '<div><span class="w-k">Oudste</span><b>' + jaarVan(oud) + '</b><p>' + esc(oud.album) + '<br><small class="w-klein">' + esc(oud.artist) + '</small></p></div>' +
                '<div><span class="w-k">Nieuwste</span><b>' + jaarVan(nieuw) + '</b><p>' + esc(nieuw.album) + '<br><small class="w-klein">' + esc(nieuw.artist) + '</small></p></div></div>' +
                (uren >= 1 ? '<div class="w-rij"><strong>' + uren + '</strong><p>uur muziek ' + (uren >= 24 ? 'zit er in deze platen. Dat is ' + (Math.round(uren / 24 * 10) / 10).toString().replace('.', ',') + ' dag non-stop draaien.' : 'zit er in deze platen.') + '</p></div>' : ''));
        }

        var perMaand = new Array(12).fill(0);
        lijst.forEach(function (r) { perMaand[new Date(r.addedAt).getMonth()]++; });
        var hoogste = Math.max.apply(null, perMaand);
        var drukste = perMaand.indexOf(hoogste);
        var maandenMet = perMaand.filter(Boolean).length;
        if (maandenMet >= 2) {
            uit.push('<p class="w-k">Je drukste maand</p><h2>In ' + MAANDEN[drukste] + ' ging het los</h2><div class="w-maanden">' +
                perMaand.map(function (v, i) {
                    return '<div class="' + (i === drukste ? 'top' : '') + '"><span style="height:' + (v / hoogste * 120) + 'px"></span>' + 'JFMAMJJASOND'[i] + '</div>';
                }).join('') + '</div><p>' + hoogste + (hoogste === 1 ? ' plaat' : ' platen') + ' toegevoegd in één maand.</p>');
        }

        var plato = (typeof platoState !== 'undefined' && platoState.wishMatches) ? platoState.wishMatches.size : 0;
        if (plato > 0) {
            uit.push('<p class="w-k">Plato</p><h2>' + (plato === 1 ? '1 plaat' : plato + ' platen') + ' van je verlanglijst ' + (plato === 1 ? 'ligt' : 'liggen') + ' nu bij Plato</h2>' +
                '<p class="w-groot">' + plato + '</p><p>Misschien een cadeautje voor jezelf? Je ziet ze aan het mosterdkleurige Plato-label in je bak.</p>');
        }

        uit.push('<p class="w-k">Tot volgend jaar</p><h2>Op naar een mooi ' + (JAAR + 1) + ' vol vinyl</h2><div class="w-plaat" aria-hidden="true"></div>' +
            '<p>Je kunt dit overzicht tot en met 30 december terugzien in het menu.</p>');
        return uit;
    }

    function toon() {
        if (open) return;
        var lijst = dias();
        open = true;
        var el = document.createElement('div');
        el.id = 'wrapped26';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.setAttribute('aria-label', 'Platenbak Wrapped ' + JAAR);
        el.innerHTML = '<div class="w-kaart"><div class="w-balk">' + lijst.map(function () { return '<i></i>'; }).join('') + '</div>' +
            '<button type="button" class="w-sluit" aria-label="Sluiten">×</button><div class="w-tik"><i data-w="terug"></i><i data-w="verder"></i></div>' +
            lijst.map(function (h) { return '<section class="w-dia">' + h + '</section>'; }).join('') +
            '<div class="w-voet"><button type="button" class="w-terug" data-w="terug">Terug</button><button type="button" class="w-verder" data-w="verder">Verder</button></div></div>';
        document.body.appendChild(el);
        var secties = el.querySelectorAll('.w-dia');
        var streepjes = el.querySelectorAll('.w-balk i');
        var verderKnop = el.querySelector('.w-verder');
        var terugKnop = el.querySelector('.w-terug');
        var nu = 0;
        function ga(i) {
            nu = Math.max(0, Math.min(secties.length - 1, i));
            secties.forEach(function (s, k) { s.classList.toggle('aan', k === nu); });
            streepjes.forEach(function (s, k) { s.classList.toggle('af', k <= nu); });
            verderKnop.textContent = nu === secties.length - 1 ? 'Sluiten' : 'Verder';
            terugKnop.style.visibility = nu ? 'visible' : 'hidden';
        }
        function sluit() {
            zetGezien();
            document.removeEventListener('keydown', toets);
            el.remove();
            open = false;
        }
        function toets(e) {
            if (e.key === 'Escape') sluit();
            else if (e.key === 'ArrowRight') verder();
            else if (e.key === 'ArrowLeft') ga(nu - 1);
        }
        function verder() { if (nu === secties.length - 1) sluit(); else ga(nu + 1); }
        el.addEventListener('click', function (e) {
            if (e.target.closest('.w-sluit') || e.target === el) { sluit(); return; }
            var w = e.target.closest('[data-w]');
            if (!w) return;
            if (w.dataset.w === 'verder') verder(); else ga(nu - 1);
        });
        document.addEventListener('keydown', toets);
        ga(0);
        el.tabIndex = -1;
        el.style.outline = 'none';
        el.focus({ preventScroll: true });
    }

    function zetMenuRij() {
        if (document.getElementById('wrapped-menu-rij') || !actief()) return;
        var nieuw = document.querySelector('[data-menu-go="nieuw"]');
        if (!nieuw) return;
        var rij = document.createElement('button');
        rij.type = 'button';
        rij.id = 'wrapped-menu-rij';
        rij.className = nieuw.className.replace('hidden', '');
        rij.innerHTML = '<span class="w-9 h-9 rounded-xl bg-burnt/15 text-burnt flex items-center justify-center shrink-0"><svg class="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke-width="2"/><circle cx="12" cy="12" r="2.5" stroke-width="2"/></svg></span>' +
            '<span class="min-w-0 flex-1"><span class="block text-[15px] font-semibold text-ink leading-snug">Platenbak Wrapped ' + JAAR + '</span><span class="block text-xs text-walnut/85 mt-0.5">Jouw jaar in cijfers, tot en met 30 december</span></span>';
        rij.addEventListener('click', function () {
            document.getElementById('auth-modal').classList.add('hidden');
            toon();
        });
        nieuw.parentNode.insertBefore(rij, nieuw);
    }

    window.PlatenbakWrapped = {
        toon: toon,
        check: async function (user) {
            gebruiker = user || null;
            if (!actief() || cloudState.sharedViewUid) return;
            zetMenuRij();
            if (platen2026().length < 3) return;
            var gezien = lokaalGezien() || (user ? await accountGezien(user.uid) : false);
            if (gezien || open) return;
            // Even wachten, zodat de bak (en Plato) eerst geladen is.
            setTimeout(function () { if (!open) toon(); }, 1200);
        }
    };
})();
