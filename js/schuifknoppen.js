/* De Platenbak: Schuivende markering in de knoppenrijen. */

(function () {
    var ACTIEF = ':scope > :is(.bg-walnut, .bg-wanted, .bg-olive, .bg-mustard, [aria-selected="true"], [aria-checked="true"], [aria-pressed="true"])';
    var KLEUR = [['bg-wanted', '--c-wanted'], ['bg-olive', '--c-olive'], ['bg-mustard', '--c-mustard']];
    // Laatste plek per rij: als een rij opnieuw getekend wordt (zoals bij de plaatstatus), schuift hij vanaf daar verder.
    var geheugen = {};
    var gepland = false;
    // Rij wordt zichtbaar of verandert van maat (menu open, schermbreedte): markering meteen goed zetten, zonder schuiven.
    var ro = window.ResizeObserver ? new ResizeObserver(function (items) {
        var anders = false;
        items.forEach(function (it) {
            if (!it.target.isConnected) { ro.unobserve(it.target); return; }
            var maat = Math.round(it.contentRect.width) + 'x' + Math.round(it.contentRect.height);
            if (it.target._segMaat !== undefined && it.target._segMaat !== maat) anders = true;
            it.target._segMaat = maat;
        });
        if (anders) plan(false);
    }) : null;
    var gezien = new WeakSet();

    function kleurVan(knop) {
        for (var i = 0; i < KLEUR.length; i++) if (knop.classList.contains(KLEUR[i][0])) return 'rgb(var(' + KLEUR[i][1] + '))';
        return 'rgb(var(--c-walnut))';
    }
    function zet(thumb, p) {
        thumb.style.width = p.w + 'px';
        thumb.style.height = p.h + 'px';
        thumb.style.transform = 'translate(' + p.x + 'px, ' + p.y + 'px)';
        thumb.style.borderRadius = p.r;
        thumb.style.backgroundColor = p.kleur;
    }
    function werkBij(rij, animeer) {
        var knop = rij.querySelector(ACTIEF);
        var thumb = rij.querySelector(':scope > .seg-thumb');
        var nieuw = false;
        if (!thumb) {
            thumb = document.createElement('span');
            thumb.className = 'seg-thumb seg-direct';
            thumb.setAttribute('aria-hidden', 'true');
            rij.insertBefore(thumb, rij.firstChild);
            nieuw = true;
        }
        if (ro && !gezien.has(rij)) { gezien.add(rij); ro.observe(rij); }
        if (!knop) {
            // Niets gekozen: geen markering
            thumb.style.opacity = '0';
            rij.classList.remove('seg-klaar');
            return;
        }
        if (!rij.offsetWidth) {
            // Rij is verborgen (bijv. menu dicht): bij zichtbaar worden direct op de goede plek zetten
            thumb.dataset.verborgen = '1';
            return;
        }
        var p = {
            x: knop.offsetLeft, y: knop.offsetTop, w: knop.offsetWidth, h: knop.offsetHeight,
            r: getComputedStyle(knop).borderRadius, kleur: kleurVan(knop)
        };
        var naam = rij.getAttribute('data-seg') + '|' + (rij.getAttribute('data-seg-id') || '');
        var oud = geheugen[naam];
        var vers = oud && (Date.now() - oud.t) < 1500;
        var waarVandaan = nieuw && vers ? oud.p : null;
        var direct = !animeer || thumb.dataset.verborgen === '1' || (nieuw && !waarVandaan) || thumb.style.opacity === '0';
        delete thumb.dataset.verborgen;
        if (waarVandaan) {
            thumb.classList.add('seg-direct');
            zet(thumb, waarVandaan);
            void thumb.offsetWidth;
            direct = false;
        }
        thumb.classList.toggle('seg-direct', direct);
        if (direct) void thumb.offsetWidth;
        thumb.style.opacity = '1';
        zet(thumb, p);
        if (direct) requestAnimationFrame(function () { thumb.classList.remove('seg-direct'); });
        rij.classList.add('seg-klaar');
        geheugen[naam] = { p: p, t: Date.now() };
    }
    var animeerVolgende = true;
    function plan(animeer) {
        if (animeer === false) animeerVolgende = false;
        if (gepland) return;
        gepland = true;
        requestAnimationFrame(function () {
            gepland = false;
            var a = animeerVolgende;
            animeerVolgende = true;
            document.querySelectorAll('[data-seg]').forEach(function (rij) { werkBij(rij, a); });
        });
    }
    function start() {
        plan(false);
        new MutationObserver(function (lijst) {
            for (var i = 0; i < lijst.length; i++) {
                var m = lijst[i];
                var doel = m.target.nodeType === 1 ? m.target : m.target.parentElement;
                if (!doel) continue;
                if (m.type === 'attributes' && m.target.classList && m.target.classList.contains('seg-thumb')) continue;
                if (m.type === 'attributes' && m.attributeName === 'class' && m.target.matches && m.target.matches('[data-seg]')) continue;
                if (doel.closest('[data-seg]') || (m.type === 'childList' && doel.querySelector && doel.querySelector('[data-seg]'))) { plan(true); return; }
            }
        }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'aria-selected', 'aria-checked', 'aria-pressed'] });
        window.addEventListener('resize', function () { plan(false); });
        // Klik in een rij: de app tekent zo'n rij soms opnieuw. Ververs dan de bewaarde plek,
        // zodat de nieuwe markering vanaf de oude knop schuift.
        document.addEventListener('click', function (e) {
            var rij = e.target.closest && e.target.closest('[data-seg]');
            if (!rij) return;
            var g = geheugen[rij.getAttribute('data-seg') + '|' + (rij.getAttribute('data-seg-id') || '')];
            if (g) g.t = Date.now();
        }, true);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { plan(false); });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
