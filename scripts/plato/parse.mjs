// Leest één pagina van https://www.platomania.nl/vinyl-aanbiedingen uit.
// De opzet is bewust ruim: we zoeken links naar /article/<nummer>/ en kijken
// per aanbieding naar het kleinste blok eromheen waarin alleen die plaat staat.
import * as cheerio from 'cheerio';

const BASE = 'https://www.platomania.nl';

// Woorden die in hoofdletters horen te blijven.
const KEEP_UPPER = new Set(['LP', 'EP', 'CD', 'DJ', 'MC', 'UK', 'USA', 'TV', 'OST', 'II', 'III', 'IV', 'VI', 'VII', 'VIII', 'IX', 'XI', 'XII', 'AC/DC', 'ABBA', 'UB40', 'REM', 'R.E.M.', 'INXS', 'DNA', 'BBC', 'MTV', 'XTC', 'UFO', 'ELO', 'NWA', 'AM', 'BTS', 'U2', 'MGMT', 'LCD', 'DMX', 'TLC', 'OMD', 'IDLES', 'ZZ', 'HQ']);
const KEEP_LOWER = new Set(['a', 'an', 'and', 'of', 'the', 'in', 'on', 'at', 'to', 'for', 'or', 'de', 'het', 'een', 'en', 'van', 'op', 'vs', 'vs.', 'feat', 'feat.', 'x']);

export function niceCase(text) {
    const raw = String(text || '').replace(/\s+/g, ' ').trim();
    if (!raw) return '';
    // Alleen omzetten als de tekst helemaal in hoofdletters staat.
    if (raw !== raw.toUpperCase()) return raw;
    const words = raw.split(' ');
    return words.map((word, i) => {
        const core = word.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '');
        if (KEEP_UPPER.has(word) || KEEP_UPPER.has(core)) return word;
        const lower = word.toLowerCase();
        if (i > 0 && i < words.length - 1 && KEEP_LOWER.has(lower)) return lower;
        // Hoofdletter na begin, koppelteken, haakje, aanhalingsteken of slash.
        return lower.replace(/(^|[-(\[/"'“‘.])(\p{L})/gu, (m, pre, ch) => pre + ch.toUpperCase())
            // geen hoofdletter na een apostrof in het woord (don't, it's)
            .replace(/(\p{L})'(\p{Lu})/gu, (m, a, b) => `${a}'${b.toLowerCase()}`);
    }).join(' ');
}

// Plato zet extra's tussen streepjes: "ANGELS & QUEENS -PART II- -COLOURED-".
// Dat wordt "ANGELS & QUEENS (PART II) (COLOURED)".
export function cleanTitle(text) {
    return String(text || '')
        .replace(/(^|\s)-([^-]+?)-(?=\s|$)/g, '$1($2)')
        .replace(/\s+/g, ' ')
        .trim();
}

// Plato schrijft solo-artiesten als "SPRINGSTEEN, BRUCE". Dat draaien we om naar
// "BRUCE SPRINGSTEEN", maar niet bij bands als "EARTH, WIND & FIRE".
export function cleanArtist(text) {
    const raw = String(text || '').replace(/\s+/g, ' ').trim();
    const parts = raw.split(',');
    if (parts.length !== 2) return raw;
    const last = parts[0].trim();
    const first = parts[1].trim();
    if (!last || !first) return raw;
    if (/[&+/]|\bAND\b|\bEN\b/i.test(first) || first.split(' ').length > 2) return raw;
    // "BEATLES, THE" wordt "THE BEATLES"
    return `${first} ${last}`;
}

function absoluteUrl(href) {
    if (!href) return '';
    try { return new URL(href, BASE).toString(); } catch { return ''; }
}

function parsePrice(text) {
    const matches = [...String(text).matchAll(/€\s*(\d{1,4}(?:\.\d{3})*,\d{2}|\d{1,4})(?:,-)?/g)];
    const values = matches.map(m => Number(m[1].replace(/\./g, '').replace(',', '.'))).filter(n => n > 0);
    if (!values.length) return { price: null, oldPrice: null };
    const price = Math.min(...values);
    const oldPrice = values.length > 1 && Math.max(...values) > price ? Math.max(...values) : null;
    return { price, oldPrice };
}

function slugToText(slug) {
    return decodeURIComponent(String(slug || '')).replace(/[_-]+/g, ' ').trim().toUpperCase();
}

// Elke aanbieding in de lijst is een link met data-select-item: een JSON-blok met
// artiest, titel, prijs en formaat. Daarbinnen staan de hoes en "LP · 2013".
function parseStructuredRows($) {
    const offers = new Map();
    let rows = $('[data-testid="article-list-rows"] a[data-select-item]');
    if (!rows.length) rows = $('a[data-select-item]');
    rows.each((_, a) => {
        const el = $(a);
        const m = String(el.attr('href') || '').match(/\/article\/(\d+)(?:\/([^/?#]*))?(?:\/([^/?#]*))?/);
        if (!m || offers.has(m[1])) return;
        let data = {};
        try { data = JSON.parse(el.attr('data-select-item') || '{}'); } catch { return; }
        const listName = String(data.itemListName || '');
        if (listName && !/aanbieding/i.test(listName)) return;

        const img = el.find('img').first();
        const imgSrc = absoluteUrl(img.attr('src') || img.attr('data-src') || '');
        const text = el.text().replace(/\s+/g, ' ').trim();
        const yearMatch = text.match(/·\s*((?:19|20)\d{2})\b/);
        const price = Number(String(data.price || '').replace(',', '.'));
        const discount = Number(data.discount) || 0;
        const eanMatch = imgSrc.match(/article-(?:big|small|medium)?-?(\d{8,14})\./);
        const artist = String(data.artist || '').trim() || slugToText(m[3]);
        const title = String(data.title || '').trim() || slugToText(m[2]);
        if (!artist && !title) return;
        offers.set(m[1], {
            id: m[1],
            a: niceCase(cleanArtist(artist)),
            t: niceCase(cleanTitle(title)),
            p: price > 0 ? price : null,
            ...(discount > 0 && discount < 100 && price > 0 ? { op: Math.round(price / (1 - discount / 100) * 100) / 100 } : {}),
            f: String(data.format || '').trim(),
            y: yearMatch ? Number(yearMatch[1]) : null,
            img: imgSrc,
            ean: eanMatch ? eanMatch[1] : '',
            u: `/article/${m[1]}${m[2] ? '/' + m[2] : ''}${m[3] ? '/' + m[3] : ''}`
        });
    });
    return [...offers.values()];
}

function pageInfo($) {
    const totalMatch = $('body').text().match(/Resultaat\s+\d+\s+tot\s+\d+\s+van\s+(\d+)/i);
    const lastPage = Math.max(1, ...$('a[href*="page="]').map((_, a) => {
        const m = String($(a).attr('href')).match(/[?&]page=(\d+)/);
        return m ? Number(m[1]) : 1;
    }).get());
    return { total: totalMatch ? Number(totalMatch[1]) : null, lastPage };
}

export function parseOffersPage(html) {
    const $ = cheerio.load(html);
    const structured = parseStructuredRows($);
    if (structured.length) return { offers: structured, ...pageInfo($) };
    return { offers: parseLooseBlocks($), ...pageInfo($) };
}

// Reserve: als Plato de JSON-blokken ooit weghaalt, lezen we de blokken los uit.
function parseLooseBlocks($) {
    const idOf = (href) => {
        const m = String(href || '').match(/\/article\/(\d+)(?:\/([^/?#]*))?(?:\/([^/?#]*))?/);
        return m ? { id: m[1], titleSlug: m[2] || '', artistSlug: m[3] || '' } : null;
    };

    const byId = new Map();
    $('a[href*="/article/"]').each((_, a) => {
        const info = idOf($(a).attr('href'));
        if (!info) return;
        if (!byId.has(info.id)) byId.set(info.id, { info, anchors: [] });
        byId.get(info.id).anchors.push(a);
    });

    const idsIn = (el) => {
        const ids = new Set();
        $(el).find('a[href*="/article/"]').each((_, a) => {
            const info = idOf($(a).attr('href'));
            if (info) ids.add(info.id);
        });
        return ids;
    };

    const offers = [];
    for (const [id, { info, anchors }] of byId) {
        // Kleinste blok rond de link waarin alleen deze plaat staat, maar wel met een prijs.
        let block = $(anchors[0]);
        let best = block;
        while (block.parent().length && block.parent()[0].type !== 'root' && block[0].tagName !== 'body') {
            const parent = block.parent();
            const ids = idsIn(parent);
            if (ids.size > 1) break;
            block = parent;
            best = block;
        }
        const text = best.text().replace(/\s+/g, ' ').trim();

        const img = best.find('img').filter((_, el) => {
            const src = $(el).attr('data-src') || $(el).attr('src') || '';
            return /images\/|upload\//.test(src);
        }).first();
        const imgSrc = absoluteUrl(img.attr('data-src') || img.attr('src') || '');
        const alt = (img.attr('alt') || '').trim();

        let artist = '';
        let title = '';
        const artistLink = best.find('a[href*="/artiest/"]').first();
        if (artistLink.length) artist = artistLink.text().replace(/\s+/g, ' ').trim();

        // Titel: de linktekst naar de plaat die niet alleen een plaatje is.
        best.find('a[href*="/article/"]').each((_, a) => {
            const t = $(a).text().replace(/\s+/g, ' ').trim();
            if (t && !title && t.toUpperCase() !== artist.toUpperCase()) title = t;
        });

        // Alt-tekst "ARTIEST - TITEL" als aanvulling of controle.
        if (alt.includes(' - ')) {
            const [altArtist, ...rest] = alt.split(' - ');
            if (!artist) artist = altArtist.trim();
            const altTitle = rest.join(' - ').trim();
            if (!title || title.length > altTitle.length + 40) title = altTitle;
        }
        if (!artist) artist = slugToText(info.artistSlug);
        if (!title) title = slugToText(info.titleSlug);
        // "ARTIEST - TITEL" in één link: splitsen.
        if (title.toUpperCase().startsWith(artist.toUpperCase() + ' - ')) title = title.slice(artist.length + 3);

        const { price, oldPrice } = parsePrice(text);
        const yearMatch = text.match(/·\s*((?:19|20)\d{2})\b/) || text.match(/\b((?:19|20)\d{2})\b/);
        const formatMatch = text.match(/\b(\d?\s?LP|\d+\s?x\s?LP|12"|10"|7"|Box ?set|Picture disc)\b/i);
        const eanMatch = imgSrc.match(/article-(?:big|small|medium)?-?(\d{8,14})\./);
        const path = `/article/${id}${info.titleSlug ? '/' + info.titleSlug : ''}${info.artistSlug ? '/' + info.artistSlug : ''}`;

        if (!artist && !title) continue;
        offers.push({
            id,
            a: niceCase(artist),
            t: niceCase(title),
            p: price,
            ...(oldPrice ? { op: oldPrice } : {}),
            f: formatMatch ? formatMatch[1].replace(/\s+/g, '') : '',
            y: yearMatch ? Number(yearMatch[1]) : null,
            img: imgSrc,
            ean: eanMatch ? eanMatch[1] : '',
            u: path
        });
    }

    return offers;
}
