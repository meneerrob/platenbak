// Snelle controle van de uitleesfunctie met een nagebouwd stukje Plato-pagina.
import assert from 'node:assert/strict';
import { parseOffersPage, niceCase } from './parse.mjs';

const item = (id, t, ts, a, as, ean, price) => `
  <div class="product">
    <a href="/article/${id}/${ts}/${as}"><img src="/images/alt_articles/article-big-${ean}.jpg" alt="${a} - ${t}"></a>
    <div class="info">
      <a href="/artiest/${as}">${a}</a>
      <a href="/article/${id}/${ts}/${as}">${t}</a>
      <span>LP · 2013 · Op voorraad</span>
      <span class="price">€ ${price}</span>
    </div>
  </div>`;

const html = `<html><body><p>Resultaat 1 tot 50 van 408</p><div class="list">
  ${item('2299666', 'AM', 'am', 'ARCTIC MONKEYS', 'arctic_monkeys', '0887828031719', '19,99')}
  ${item('129423', 'FAVOURITE WORST NIGHTMARE', 'favourite_worst_nightmare', 'ARCTIC MONKEYS', 'arctic_monkeys', '5034202019718', '19,99')}
  </div><a href="/vinyl-aanbiedingen?page=2">2</a><a href="/vinyl-aanbiedingen?page=9">9</a></body></html>`;

// Zoals Plato het nu opbouwt: JSON in data-select-item.
const row = (id, ts, as, json, img, meta, price) => `<a href="/article/${id}/${ts}/${as}" data-select-item="${json.replace(/"/g, '&quot;')}">
  <div><img src="${img}" alt="x"></div><div>${meta} <span>· Op voorraad</span></div><div data-testid="article-price">€ ${price}</div></a>`;
const real = `<html><body><p>Resultaat 1 tot 50 van 408</p>
  <a href="/article/17516567/sonido_concreto/new_cool_collective" data-testid="nav-image-grid-tile">Nav</a>
  <div data-testid="article-list-rows">
  ${row('2299666', 'am', 'arctic_monkeys', '{"artist":"ARCTIC MONKEYS","discount":"0","format":"LP","itemListName":"Aanbiedingen vinyl","price":"19.99","title":"AM"}', '/images/alt_articles/article-big-0887828031719.jpg', 'LP · 2013', '19,99')}
  ${row('1744801', 'humbug', 'arctic_monkeys', '{"artist":"ARCTIC MONKEYS","discount":"20","format":"2LP","itemListName":"Aanbiedingen vinyl","price":"16.00","title":"HUMBUG"}', '/images/articles/201/202/f8cr6463.j31', '2LP · 2009', '16,00')}
  </div><a href="/vinyl-aanbiedingen?page=9">9</a></body></html>`;
const s1 = parseOffersPage(real);
assert.equal(s1.total, 408);
assert.equal(s1.lastPage, 9);
assert.equal(s1.offers.length, 2);
assert.deepEqual(s1.offers[1], {
  id: '1744801', a: 'Arctic Monkeys', t: 'Humbug', p: 16, op: 20, f: '2LP', y: 2009,
  img: 'https://www.platomania.nl/images/articles/201/202/f8cr6463.j31', ean: '', u: '/article/1744801/humbug/arctic_monkeys'
});
assert.equal(s1.offers[0].ean, '0887828031719');

// Reserve-uitlezing zonder JSON-blokken.
const r = parseOffersPage(html);
assert.equal(r.total, 408);
assert.equal(r.lastPage, 9);
assert.equal(r.offers.length, 2);
assert.deepEqual(r.offers[1], {
  id: '129423', a: 'Arctic Monkeys', t: 'Favourite Worst Nightmare', p: 19.99, f: 'LP', y: 2013,
  img: 'https://www.platomania.nl/images/alt_articles/article-big-5034202019718.jpg',
  ean: '5034202019718', u: '/article/129423/favourite_worst_nightmare/arctic_monkeys'
});
assert.equal(r.offers[0].t, 'AM');
assert.equal(niceCase("THE DARK SIDE OF THE MOON"), 'The Dark Side of the Moon');
assert.equal(niceCase("DON'T STOP ME NOW (LIVE)"), "Don't Stop Me Now (Live)");
assert.equal(niceCase('AC/DC'), 'AC/DC');
assert.equal(niceCase('Mixed Case'), 'Mixed Case');
import { cleanArtist, cleanTitle } from './parse.mjs';
assert.equal(niceCase(cleanArtist('SPRINGSTEEN, BRUCE')), 'Bruce Springsteen');
assert.equal(niceCase(cleanArtist('BEATLES, THE')), 'The Beatles');
assert.equal(niceCase(cleanArtist('EARTH, WIND & FIRE')), 'Earth, Wind & Fire');
assert.equal(niceCase(cleanArtist('CROSBY, STILLS, NASH & YOUNG')), 'Crosby, Stills, Nash & Young');
assert.equal(niceCase(cleanTitle('ANGELS & QUEENS -PART II- -COLOURED-')), 'Angels & Queens (Part II) (Coloured)');
assert.equal(niceCase(cleanTitle('TWO-HEADED FREAP')), 'Two-Headed Freap');
console.log('Alle tests geslaagd');
