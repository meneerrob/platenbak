/* De Platenbak: Als app op het beginscherm: tabbalk, vegen, verversen, offline en het opstartscherm. */

(function () {
    var minder = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    function rustig() { return !!(minder && minder.matches); }
    var losseApp = (window.navigator.standalone === true) ||
        (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);

    /* ---------- 1. Tabbalk: iconen bij Alles / Gezocht / Gekocht / Geleend ---------- */
    var ICONEN = {
        all: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.6"/><path d="M12 6.2a5.8 5.8 0 0 0-5.8 5.8" stroke-linecap="round" stroke-opacity=".6"/>',
        wanted: '<path stroke-linejoin="round" d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/>',
        purchased: '<path stroke-linejoin="round" d="M5.5 8h13l-1 12h-11z"/><path stroke-linecap="round" d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
        borrowed: '<path stroke-linecap="round" stroke-linejoin="round" d="M5 8h13M15 5l3 3-3 3M19 16H6M9 13l-3 3 3 3"/>'
    };
    function zetIconen() {
        document.querySelectorAll('[data-seg="status"] > .status-tab').forEach(function (knop) {
            if (knop.querySelector('.tab-icoon')) return;
            var pad = ICONEN[knop.getAttribute('data-status')];
            if (!pad) return;
            knop.insertAdjacentHTML('afterbegin', '<svg class="tab-icoon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">' + pad + '</svg>');
        });
    }
    // Tijdens typen de balk wegzetten (anders zweeft hij boven het toetsenbord)
    function isTypveld(el) {
        if (!el || !el.tagName) return false;
        if (el.tagName === 'TEXTAREA' || el.isContentEditable) return true;
        if (el.tagName !== 'INPUT') return false;
        return !/^(checkbox|radio|button|submit|range|file|color)$/i.test(el.type || '');
    }
    document.addEventListener('focusin', function (e) { if (isTypveld(e.target)) document.body.classList.add('typt'); });
    document.addEventListener('focusout', function () {
        setTimeout(function () { if (!isTypveld(document.activeElement)) document.body.classList.remove('typt'); }, 60);
    });

    // Naar beneden scrollen: tabbalk krimpt iets; omhoog scrollen of bovenaan: weer normaal formaat
    (function () {
        var vorige = window.scrollY, klein = false, bezig = false;
        function zet(aan) { if (aan !== klein) { klein = aan; document.body.classList.toggle('tab-klein', aan); } }
        function kijk() {
            bezig = false;
            var y = Math.max(0, window.scrollY);
            var onderkant = y + window.innerHeight >= document.documentElement.scrollHeight - 4;
            if (y < 40) zet(false);
            else if (y - vorige > 6) zet(true);
            else if (vorige - y > 6 && !onderkant) zet(false);
            else return; // kleine beweging: nog niets doen, wel optellen
            vorige = y;
        }
        window.addEventListener('scroll', function () {
            if (!bezig) { bezig = true; requestAnimationFrame(kijk); }
        }, { passive: true });
    })();

    /* ---------- 2. Vegen om te sluiten: venster omlaag vegen sluit het ---------- */
    var VENSTERS = [
        ['detail-modal', 'close-detail-modal'],
        ['auth-modal', 'close-auth-modal'],
        ['facet-modal', 'facet-close-btn'],
        ['search-modal', 'close-search-modal'],
        ['plato-modal', 'close-plato-modal'],
        ['follow-modal', 'close-follow-modal'],
        ['compare-modal', 'close-compare-modal']
    ];
    var veeg = null;
    function paneelVan(modal) {
        if (modal.id === 'detail-modal') return modal.querySelector('.detail-panel');
        return modal.firstElementChild;
    }
    function scrollerBoven(doel, paneel) {
        // Staat de lijst in het venster helemaal bovenaan? Anders is omlaag vegen gewoon scrollen.
        for (var el = doel; el && el !== paneel.parentNode; el = el.parentNode) {
            if (el.nodeType !== 1) continue;
            var oy = getComputedStyle(el).overflowY;
            if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 1 && el.scrollTop > 0) return false;
        }
        return true;
    }
    document.addEventListener('touchstart', function (e) {
        veeg = null;
        if (e.touches.length !== 1) return;
        for (var i = 0; i < VENSTERS.length; i++) {
            var modal = document.getElementById(VENSTERS[i][0]);
            if (!modal || modal.classList.contains('hidden') || modal.classList.contains('expanding')) continue;
            var paneel = paneelVan(modal);
            if (!paneel || !paneel.contains(e.target)) continue;
            if (e.target.closest('input[type="range"], textarea, select, [data-geen-veeg]')) return;
            if (!scrollerBoven(e.target, paneel)) return;
            var t = e.touches[0];
            veeg = { modal: modal, paneel: paneel, knop: VENSTERS[i][1], x: t.clientX, y: t.clientY, dy: 0, bezig: false, tijden: [] };
            return;
        }
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
        if (!veeg) return;
        var t = e.touches[0];
        var dx = t.clientX - veeg.x, dy = t.clientY - veeg.y;
        if (!veeg.bezig) {
            if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { veeg = null; return; }
            if (dy < 8) { if (dy < -8) veeg = null; return; }
            veeg.bezig = true;
            veeg.paneel.style.transition = 'none';
        }
        e.preventDefault();
        veeg.dy = dy > 0 ? dy : dy / 4;
        veeg.paneel.style.transform = 'translateY(' + veeg.dy + 'px)';
        veeg.modal.style.backgroundColor = 'rgb(var(--c-vinyl) / ' + (0.65 * Math.max(0.25, 1 - veeg.dy / 600)).toFixed(3) + ')';
        veeg.tijden.push([Date.now(), dy]);
        if (veeg.tijden.length > 5) veeg.tijden.shift();
    }, { passive: false });
    function zetTerug(v) {
        v.paneel.style.transition = rustig() ? 'none' : 'transform .28s cubic-bezier(.22, 1, .36, 1)';
        v.paneel.style.transform = '';
        v.modal.style.backgroundColor = '';
        setTimeout(function () { v.paneel.style.transition = ''; }, 320);
    }
    function ruimOp(v) {
        // Pas als het venster echt dicht is de verschuiving weghalen, anders springt het terug omhoog
        var pogingen = 0;
        (function kijk() {
            if (v.modal.classList.contains('hidden') || ++pogingen > 40) {
                v.paneel.style.transition = ''; v.paneel.style.transform = ''; v.paneel.style.opacity = '';
                v.modal.style.backgroundColor = ''; v.modal.style.opacity = '';
                return;
            }
            setTimeout(kijk, 50);
        })();
    }
    document.addEventListener('touchend', function () {
        var v = veeg; veeg = null;
        if (!v || !v.bezig) return;
        var snel = 0;
        if (v.tijden.length > 1) {
            var a = v.tijden[0], b = v.tijden[v.tijden.length - 1];
            snel = (b[1] - a[1]) / Math.max(1, b[0] - a[0]);
        }
        if (v.dy < 110 && snel < 0.6) { zetTerug(v); return; }
        var knop = document.getElementById(v.knop);
        if (v.modal.id === 'detail-modal' || rustig()) {
            // Detailvenster: krimpt vanaf hier terug naar de kaart (bestaande animatie)
            if (knop) knop.click();
            ruimOp(v);
            return;
        }
        v.paneel.style.transition = 'transform .22s ease-in';
        v.paneel.style.transform = 'translateY(' + Math.max(window.innerHeight, v.paneel.offsetHeight + 40) + 'px)';
        v.modal.style.transition = 'opacity .22s ease-in';
        v.modal.style.opacity = '0';
        setTimeout(function () {
            if (knop) knop.click();
            v.modal.style.transition = '';
            ruimOp(v);
        }, 220);
    });
    document.addEventListener('touchcancel', function () { if (veeg && veeg.bezig) zetTerug(veeg); veeg = null; });

    /* ---------- 3. Omlaag trekken om te verversen (alleen als app op het beginscherm; Safari heeft het zelf al) ---------- */
    var VERS_DREMPEL = 80;
    var trek = null, bezigMetVerversen = false, plaat = null;
    function maakPlaat() {
        if (plaat) return plaat;
        plaat = document.createElement('div');
        plaat.id = 'ververs-plaat';
        plaat.setAttribute('aria-hidden', 'true');
        plaat.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.8" fill="currentColor"/><path d="M12 5.6A6.4 6.4 0 0 0 5.6 12" stroke-linecap="round"/></svg>';
        document.body.appendChild(plaat);
        return plaat;
    }
    function kopOnder() {
        var kop = document.querySelector('header.sticky');
        return kop ? kop.getBoundingClientRect().bottom : 0;
    }
    function erIsEenVensterOpen() {
        return !!document.querySelector('.fixed.inset-0:not(.hidden)');
    }
    function toonPlaat(afstand) {
        var p = maakPlaat();
        var deel = Math.min(1, afstand / VERS_DREMPEL);
        p.classList.remove('terug');
        p.style.top = (kopOnder() - 30) + 'px';
        p.style.opacity = String(deel);
        p.style.transform = 'translateY(' + Math.min(afstand * 0.6, 70) + 'px) rotate(' + Math.round(afstand * 3) + 'deg) scale(' + (0.6 + 0.4 * deel) + ')';
    }
    function verbergPlaat() {
        if (!plaat) return;
        plaat.classList.add('terug');
        plaat.classList.remove('draait');
        plaat.style.opacity = '0';
        plaat.style.transform = 'translateY(0) scale(.6)';
    }
    if (losseApp) {
        document.addEventListener('touchstart', function (e) {
            trek = null;
            if (bezigMetVerversen || e.touches.length !== 1 || window.scrollY > 0 || erIsEenVensterOpen()) return;
            if (e.target.closest('header, [data-seg="status"], .bak-kist, .bak-schuif')) return;
            trek = { y: e.touches[0].clientY, x: e.touches[0].clientX, afstand: 0 };
        }, { passive: true });
        document.addEventListener('touchmove', function (e) {
            if (!trek) return;
            var dy = e.touches[0].clientY - trek.y, dx = e.touches[0].clientX - trek.x;
            if (window.scrollY > 0 || (trek.afstand === 0 && Math.abs(dx) > Math.abs(dy))) { trek = null; verbergPlaat(); return; }
            trek.afstand = Math.max(0, dy);
            if (trek.afstand > 6) toonPlaat(trek.afstand);
        }, { passive: true });
        document.addEventListener('touchcancel', function () { trek = null; verbergPlaat(); });
        document.addEventListener('touchend', function () {
            var t = trek; trek = null;
            if (!t) return;
            // Niet verversen als er intussen een venster openging of je aan het typen bent (2026-12-21f)
            var el = document.activeElement;
            if (t.afstand < VERS_DREMPEL || erIsEenVensterOpen() || (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) { verbergPlaat(); return; }
            bezigMetVerversen = true;
            var p = maakPlaat();
            p.classList.add('terug', 'draait');
            p.style.opacity = '1';
            p.style.transform = 'translateY(48px)';
            var begin = Date.now();
            verversBak().finally(function () {
                // Even laten zien dat er iets gebeurde, ook als het heel snel ging
                setTimeout(function () { bezigMetVerversen = false; verbergPlaat(); }, Math.max(0, 600 - (Date.now() - begin)));
            });
        });
    }

    async function verversBak() {
        if (navigator.onLine === false) {
            showToast('Geen internet. Je ziet je bak zoals hij was.', 'info');
            return;
        }
        try {
            var api = cloudState.firestoreApi;
            var haal = api && (api.getDocFromServer || api.getDoc);
            if (!cloudState.enabled || !api) {
                render();
            } else if (cloudState.sharedViewUid) {
                var gedeeld = await haal(api.doc(cloudState.db, 'shared_wishlists', cloudState.sharedViewUid));
                if (gedeeld.exists() && Array.isArray(gedeeld.data().records)) {
                    state.records = gedeeld.data().records.map(normalizeImportedRecord).filter(Boolean);
                    render();
                }
            } else if (cloudState.user) {
                var snap = await haal(api.doc(cloudState.db, 'users', cloudState.user.uid, 'wishlist', 'data'));
                if (snap.exists() && Array.isArray(snap.data().records)) {
                    var vers = snap.data().records.map(normalizeImportedRecord).filter(Boolean);
                    if (JSON.stringify(vers) !== JSON.stringify(state.records)) {
                        cloudState.isApplyingRemote = true;
                        state.records = vers;
                        saveLocalRecordsOnly();
                        cloudState.isApplyingRemote = false;
                    }
                }
                render();
                updateCloudStatusUI('Gesynchroniseerd');
                await Promise.allSettled([checkFollowedUpdates(), loadPlatoOffers()]);
            } else {
                render();
            }
            showToast('Bijgewerkt.', 'info');
        } catch (err) {
            console.warn('Verversen mislukt:', err);
            showToast('Verversen lukte niet. Probeer het zo nog eens.', 'error');
        }
    }

    /* ---------- 3b. Zoekpagina "Plaat toevoegen" op de telefoon (2026-12-21g) ----------
       De pagina krijgt precies de hoogte van het zichtbare deel boven het toetsenbord en staat daar vast.
       Scrol je door de resultaten, dan gaat het toetsenbord weg zodat je meer ziet. */
    (function () {
        var vv = window.visualViewport;
        var modal = document.getElementById('search-modal');
        var invoer = document.getElementById('add-search-input');
        if (!modal || !invoer) return;
        var telefoon = window.matchMedia('(max-width: 639px)');
        // Alleen aanpassen als het echt anders is: anders ziet de MutationObserver een wijziging en blijft hij rondgaan
        function zetKlasse(aan) { if (modal.classList.contains('toetsenbord-open') !== aan) modal.classList.toggle('toetsenbord-open', aan); }
        function pas() {
            var open = !modal.classList.contains('hidden') && telefoon.matches;
            var paneel = modal.firstElementChild;
            if (!open || !vv) { modal.style.top = ''; modal.style.height = ''; modal.style.bottom = ''; if (paneel) paneel.style.height = ''; zetKlasse(false); return; }
            // De pagina zelf is zo hoog als het zichtbare deel; de effen achtergrond loopt door tot achter het
            // (doorzichtige) toetsenbord, zodat je bak daar niet doorheen schemert (2026-12-21h).
            modal.style.top = vv.offsetTop + 'px';
            modal.style.height = (window.innerHeight + 400) + 'px';
            modal.style.bottom = 'auto';
            if (paneel) paneel.style.height = vv.height + 'px';
            zetKlasse(window.innerHeight - vv.height > 80);
        }
        if (vv) { vv.addEventListener('resize', pas); vv.addEventListener('scroll', pas); }
        new MutationObserver(pas).observe(modal, { attributes: true, attributeFilter: ['class'] });
        invoer.addEventListener('focus', function () { setTimeout(pas, 50); setTimeout(pas, 350); });
        invoer.addEventListener('blur', function () { setTimeout(pas, 50); setTimeout(pas, 350); });
        document.getElementById('cancel-add-search').addEventListener('click', function () {
            invoer.blur();
            document.getElementById('close-search-modal').click();
        });
        document.getElementById('search-results-body').addEventListener('touchmove', function () {
            if (document.activeElement === invoer) invoer.blur();
        }, { passive: true });
    })();

    /* ---------- 4. Werken zonder internet: service worker + meldingen ---------- */
    window.addEventListener('offline', function () {
        showToast('Je bent offline. Je bak blijft werken; wijzigingen worden later verstuurd.', 'info');
    });
    window.addEventListener('online', function () {
        showToast('Weer online.', 'info');
    });
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
        var nieuweVersieGemeld = false;
        var geopendOm = Date.now();
        // Bezig = er staat een venster open of je typt ergens: dan niet zomaar verversen, maar een melding.
        var bezig = function () {
            var el = document.activeElement;
            return !!document.querySelector('.fixed.inset-0:not(.hidden)') || !!(el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
        };
        var nieuweVersie = function () {
            if (nieuweVersieGemeld) return;
            nieuweVersieGemeld = true;
            var vorige = Number(sessionStorage.getItem('platenbak-ververst') || 0);
            if ((!bezig() || Date.now() - geopendOm < 8000) && Date.now() - vorige > 60000) {
                sessionStorage.setItem('platenbak-ververst', String(Date.now()));
                location.reload();
                return;
            }
            showToast('Er is een nieuwe versie van De Platenbak.', 'info', {
                actionLabel: 'Verversen',
                undoCallback: function () { location.reload(); }
            });
        };
        navigator.serviceWorker.addEventListener('message', function (e) {
            if (e.data && e.data.type === 'nieuwe-versie') nieuweVersie();
        });
        // Bij openen en bij terugkomen naar de app: kijk op internet of er een nieuwere versie is (hooguit eens per 30 s).
        var hierVersie = (document.getElementById('app-version') || {}).textContent || '';
        var laatsteCheck = 0;
        var kijkNaarNieuweVersie = function () {
            if (!navigator.onLine || Date.now() - laatsteCheck < 30000) return;
            laatsteCheck = Date.now();
            navigator.serviceWorker.getRegistration().then(function (reg) { if (reg) reg.update().catch(function () {}); });
            fetch('./?nc=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) {
                var m = t.match(/id="app-version"[^>]*>versie ([0-9a-z-]+)/);
                var hier = hierVersie.match(/versie ([0-9a-z-]+)/);
                // Alleen bij een echt nieuwere versie (de versienamen lopen op), nooit bij een oude kopie.
                if (m && hier && m[1] > hier[1]) nieuweVersie();
            }).catch(function () {});
        };
        document.addEventListener('visibilitychange', function () {
            if (document.visibilityState === 'visible') kijkNaarNieuweVersie();
        });
        window.addEventListener('pageshow', function (e) { if (e.persisted) kijkNaarNieuweVersie(); });
        window.addEventListener('load', function () {
            navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(function (err) {
                console.warn('Offline-werking niet gestart:', err);
            });
            setTimeout(kijkNaarNieuweVersie, 1500);
        });
    }

    /* ---------- 5. Eigen opstartscherm (iPhone): gemaakt in de kleuren van je thema ---------- */
    function maakOpstartscherm() {
        try {
            var dpr = window.devicePixelRatio || 1;
            var bw = Math.min(screen.width, screen.height), bh = Math.max(screen.width, screen.height);
            var stijl = getComputedStyle(document.documentElement);
            var rgb = function (naam) { return 'rgb(' + stijl.getPropertyValue(naam).trim().split(/\s+/).join(',') + ')'; };
            var achter = rgb('--c-paper'), tekst = rgb('--c-ink');
            var letter = (stijl.getPropertyValue('--font-serif') || 'serif').trim();
            var icoon = new Image();
            icoon.onload = function () {
                var c = document.createElement('canvas');
                c.width = Math.round(bw * dpr); c.height = Math.round(bh * dpr);
                var ctx = c.getContext('2d');
                ctx.fillStyle = achter; ctx.fillRect(0, 0, c.width, c.height);
                var maat = 120 * dpr, x = (c.width - maat) / 2, y = c.height / 2 - maat * 0.85;
                ctx.save();
                ctx.beginPath(); ctx.roundRect(x, y, maat, maat, 27 * dpr); ctx.clip();
                ctx.drawImage(icoon, x, y, maat, maat);
                ctx.restore();
                ctx.fillStyle = tekst;
                ctx.textAlign = 'center'; ctx.textBaseline = 'top';
                ctx.font = '700 ' + Math.round(30 * dpr) + 'px ' + letter;
                ctx.fillText('De Platenbak', c.width / 2, y + maat + 22 * dpr);
                var oud = document.getElementById('opstartscherm-link');
                if (oud) oud.remove();
                var link = document.createElement('link');
                link.id = 'opstartscherm-link';
                link.rel = 'apple-touch-startup-image';
                link.media = '(device-width: ' + bw + 'px) and (device-height: ' + bh + 'px) and (-webkit-device-pixel-ratio: ' + dpr + ') and (orientation: portrait)';
                link.href = c.toDataURL('image/png');
                document.head.appendChild(link);
            };
            icoon.src = 'icon-512.png';
        } catch (e) { /* geen opstartscherm: iOS toont dan een effen vlak */ }
    }

    function start() {
        zetIconen();
        // Alleen op een iPhone of iPad die de app nog niet als losse app draait is het opstartscherm nodig
        if (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
            var bouw = function () { (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(maakOpstartscherm); };
            bouw();
            document.addEventListener('weergave-gewijzigd', bouw);
        }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
