/* De Platenbak: FEESTDAGEN 2026: openingsscherm met vuurwerk. Dit bestand mag vanaf 02-01-2027 weg (zie CLAUDE.md). */

// Te zien bij het openen van de app, tot en met 1 januari 2027. Tikken of een toets slaat het over.
// Staat direct na <body>, zodat het er al is voordat de bak zelf in beeld komt. Laadt de bak ondertussen gewoon door.
(function () {
    var TOT = new Date(2027, 0, 2).getTime(); // 2 januari 00:00 lokale tijd = einde
    var GEZIEN = 'platenbak-feest-2026';      // per keer openen: niet nog eens bij verversen
    var NACHT = 0.45, EINDE = 4.6;            // seconden

    if (Date.now() >= TOT || /[?&]deel=/.test(location.search)) return;
    try { if (sessionStorage.getItem(GEZIEN)) return; } catch (e) { /* geen opslag: gewoon tonen */ }

    var el = document.createElement('div');
    el.id = 'feest';
    el.innerHTML = '<canvas aria-hidden="true"></canvas><div class="f-midden"><img src="icon-512.png" alt="">' +
        '<p class="f-naam">De Platenbak</p><p class="f-wens">Fijne feestdagen</p></div>';
    document.body.appendChild(el);

    // Als app op de iPhone begint de pagina onder de statusbalk; het vaste opstartscherm vult het hele scherm.
    // Schuif het logo zoveel op dat het bij de overgang niet verspringt.
    if (navigator.standalone && screen.height > innerHeight && innerHeight > innerWidth) {
        el.querySelector('.f-midden').style.top = (screen.height / 2 - 102 - (screen.height - innerHeight)) + 'px';
    }

    var canvas = el.querySelector('canvas'), ctx = canvas.getContext('2d');
    var b = 0, h = 0;
    function meet() {
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        b = innerWidth; h = innerHeight;
        canvas.width = Math.round(b * dpr); canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    meet();
    window.addEventListener('resize', meet);

    function themakleur(naam) { return getComputedStyle(document.documentElement).getPropertyValue(naam).trim().split(/\s+/).map(Number); }
    function zetStatusbalk(naam) {
        var meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', '#' + themakleur(naam).map(function (n) { return (n + 256).toString(16).slice(1); }).join(''));
    }

    // Vuurpijlen: [vertrek (s), x en y van de knal (deel van het scherm), grootte, kleur, soort].
    // De knallen zitten boven en onder het logo, zodat de tekst leesbaar blijft. 'plaat' = ringen, als de groeven van een LP.
    var PIJLEN = [
        [0.35, 0.28, 0.20, 1.00, 0, 'bol'], [0.75, 0.76, 0.15, 1.10, 1, 'plaat'], [1.15, 0.50, 0.26, 0.80, 2, 'bol'],
        [1.45, 0.16, 0.76, 0.80, 1, 'bol'], [1.75, 0.84, 0.30, 0.90, 0, 'bol'], [2.00, 0.24, 0.13, 1.15, 2, 'plaat'],
        [2.30, 0.80, 0.80, 0.85, 2, 'bol'], [2.50, 0.58, 0.12, 1.05, 0, 'bol'], [2.70, 0.14, 0.32, 0.85, 1, 'bol'],
        [2.80, 0.86, 0.17, 1.00, 1, 'bol'], [2.90, 0.40, 0.20, 1.20, 0, 'plaat']
    ];
    var STIJG = 0.6;
    var vonken = [], knallen = [], volgende = 0, onderweg = [], kleuren = [];

    function knal(p) {
        var x = p[1] * b, y = p[2] * h, kleur = kleuren[p[4]];
        var straal = Math.min(Math.max(Math.min(b, h) * 0.30, 105), 210) * p[3];
        knallen.push({ x: x, y: y, r: straal, kleur: kleur, t: 0 });
        var ringen = p[5] === 'plaat' ? [[1, 40], [0.68, 28], [0.36, 16]] : null;
        function vonk(hoek, afstand, k) {
            // Met wrijving 2,6 komt een vonk ongeveer snelheid / 2,6 ver
            vonken.push({ x: x, y: y, vx: Math.cos(hoek) * afstand * 2.6, vy: Math.sin(hoek) * afstand * 2.6, t: 0, duur: 1.15 + Math.random() * 0.5, kleur: k });
        }
        if (ringen) {
            ringen.forEach(function (ring, r) {
                for (var i = 0; i < ring[1]; i++) vonk(i / ring[1] * Math.PI * 2, straal * ring[0], r === 2 ? kleuren[2] : kleur);
            });
        } else {
            for (var i = 0; i < 80; i++) vonk(Math.random() * Math.PI * 2, straal * Math.sqrt(Math.random()) * 1.05, Math.random() < 0.2 ? kleuren[2] : kleur);
        }
    }

    function streep(x1, y1, x2, y2, dikte, kleur, zicht) {
        ctx.strokeStyle = 'rgba(' + kleur + ',' + zicht + ')';
        ctx.lineWidth = dikte;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }

    function teken(dt) {
        ctx.clearRect(0, 0, b, h);
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        while (volgende < PIJLEN.length && PIJLEN[volgende][0] <= klok) onderweg.push(PIJLEN[volgende++]);
        onderweg = onderweg.filter(function (p) {
            var d = (klok - p[0]) / STIJG;
            if (d >= 1) { knal(p); return false; }
            var hoogte = function (v) { return h + 10 - (h + 10 - p[2] * h) * (1 - Math.pow(1 - Math.max(v, 0), 2)); };
            var baan = function (v) { return p[1] * b + (0.5 - p[1]) * b * 0.12 * (1 - Math.max(v, 0)); };
            streep(baan(d - 0.10), hoogte(d - 0.10), baan(d), hoogte(d), 2, kleuren[p[4]], 0.45);
            streep(baan(d - 0.03), hoogte(d - 0.03), baan(d), hoogte(d), 2.6, '255,246,227', 0.95);
            return true;
        });
        knallen = knallen.filter(function (k) {
            k.t += dt;
            var over = 1 - k.t / 0.45;
            if (over <= 0) return false;
            var gloed = ctx.createRadialGradient(k.x, k.y, 0, k.x, k.y, k.r);
            gloed.addColorStop(0, 'rgba(' + k.kleur + ',' + 0.45 * over + ')');
            gloed.addColorStop(1, 'rgba(' + k.kleur + ',0)');
            ctx.fillStyle = gloed;
            ctx.fillRect(k.x - k.r, k.y - k.r, k.r * 2, k.r * 2);
            return true;
        });
        var rem = Math.exp(-2.6 * dt);
        vonken = vonken.filter(function (v) {
            v.t += dt;
            var over = 1 - v.t / v.duur;
            if (over <= 0) return false;
            v.vx *= rem; v.vy = v.vy * rem + 60 * dt;
            v.x += v.vx * dt; v.y += v.vy * dt;
            var zicht = Math.min(1, over * 1.6) * (over < 0.4 ? 0.6 + Math.random() * 0.4 : 1);
            streep(v.x - v.vx * 0.07, v.y - v.vy * 0.07, v.x, v.y, 1 + 1.4 * over, v.kleur, zicht.toFixed(2));
            return true;
        });
    }

    // Eigen klok met kleine stappen: hapert de telefoon even omdat de bak laadt, dan slaat het vuurwerk niets over.
    var klok = 0, vorige = 0, klaar = false;
    function stap(nu) {
        if (klaar && !el.isConnected) return;
        var dt = vorige ? Math.min((nu - vorige) / 1000, 0.05) : 0;
        vorige = nu;
        klok += dt;
        if (klok >= NACHT && !kleuren.length) {
            // Kleuren van het thema, iets lichter zodat ze op de nachtlucht goed oplichten
            kleuren = ['--c-burnt', '--c-mustard'].map(function (n) {
                return themakleur(n).map(function (c) { return Math.round(c + (255 - c) * 0.15); }).join(',');
            }).concat('255,240,210');
            el.classList.add('nacht');
            zetStatusbalk('--c-vinyl');
        }
        if (kleuren.length) teken(dt);
        if (klok >= EINDE) sluit();
        requestAnimationFrame(stap);
    }

    function sluit() {
        if (klaar) return;
        klaar = true;
        clearTimeout(noodstop);
        try { sessionStorage.setItem(GEZIEN, '1'); } catch (e) { /* geen opslag */ }
        document.removeEventListener('keydown', sluit);
        window.removeEventListener('resize', meet);
        zetStatusbalk('--c-paper');
        el.classList.add('weg');
        setTimeout(function () { el.remove(); }, 480);
    }
    el.addEventListener('click', sluit);
    document.addEventListener('keydown', sluit);
    var noodstop = setTimeout(sluit, 9000); // wat er ook gebeurt: de bak komt altijd in beeld
    requestAnimationFrame(stap);
})();
