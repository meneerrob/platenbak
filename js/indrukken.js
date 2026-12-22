/* De Platenbak: Knoppen en kaarten veren kort in bij een tik. */

(function () {
    var DOEL = 'button, a[href], [role="button"], [data-action], [data-menu-go], [data-menu-back], label[for], summary';
    var minder = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var ingedrukt = null;

    function vind(el) {
        var d = el && el.closest ? el.closest(DOEL) : null;
        if (!d) return null;
        if (d.disabled || d.getAttribute('aria-disabled') === 'true') return null;
        // Knoppen in een knoppenrij hebben al de schuivende markering
        if (d.parentElement && d.parentElement.hasAttribute('data-seg')) return null;
        // Grote vlakken (zoals de achtergrond van een venster) niet laten indrukken
        if (d.offsetWidth > 700 || d.offsetHeight > 500) return null;
        return d;
    }
    function zacht(d) {
        return d.matches('[data-action="open-detail"]') || d.offsetWidth > 260 || d.offsetHeight > 120;
    }
    function los(d) {
        if (!d) return;
        d.classList.remove('druk-in');
        d.classList.remove('druk-uit');
        void d.offsetWidth;
        d.classList.add('druk-uit');
    }
    function in_(d) {
        if (minder && minder.matches) return;
        d.classList.remove('druk-uit');
        d.classList.toggle('druk-zacht', zacht(d));
        d.classList.add('druk-in');
        ingedrukt = d;
    }
    document.addEventListener('pointerdown', function (e) {
        if (e.button !== 0) return;
        var d = vind(e.target);
        if (d) in_(d);
    }, true);
    function eind(e) {
        if (!ingedrukt) return;
        var d = ingedrukt;
        ingedrukt = null;
        if (e && e.type === 'pointercancel') { d.classList.remove('druk-in'); return; }
        los(d);
    }
    document.addEventListener('pointerup', eind, true);
    document.addEventListener('pointercancel', eind, true);
    // Toetsenbord (Enter/spatie): alleen het terugveren laten zien
    document.addEventListener('click', function (e) {
        if (e.detail !== 0 || (minder && minder.matches)) return;
        var d = vind(e.target);
        if (d) { d.classList.toggle('druk-zacht', zacht(d)); los(d); }
    }, true);
    document.addEventListener('animationend', function (e) {
        if (e.animationName.indexOf('drukUit') === 0) e.target.classList.remove('druk-uit', 'druk-zacht');
    });
})();
