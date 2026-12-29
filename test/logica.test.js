const test = require('node:test'), assert = require('node:assert/strict');
const { logica, maakGoogle, html, PLEKKEN } = require('./nepgoogle.js');
const L = logica();

const hond = (id, klantId, extra = {}) => ({ id, klantId, naam: id.toUpperCase(), activiteitId: 'groep', vasteDagen: [], nietMet: [], eerstNaarHuis: false, nietInGroep: false, notitie: '', actief: true, ...extra });
function wereld(honden, instellingen = {}, datum = '2027-01-07') {
  const alles = maakGoogle().api('laadAlles');
  alles.klanten = [['jan', 'Jansstraat 1, Zwolle', 4.2], ['vri', 'Vriesweg 2, Zwolle', 3], ['bak', 'Bakkerlaan 3, Zwolle', 5]].map(([id, adres, km]) => ({ id, naam: id, adres, km, actief: true }));
  alles.honden = honden;
  alles.activiteiten.find((a) => a.id === 'groep').adres = 'Bospad 1, Zwolle';
  alles.activiteiten.find((a) => a.id === 'sporten').adres = 'Sportlaan 5, Zwolle';
  alles.activiteiten.find((a) => a.id === 'paardrijden').adres = 'Stalweg 9, Zwolle';
  Object.assign(alles.instellingen, { thuisadres: 'Thuis 1, Zwolle' }, instellingen);
  return L.maakCtx(alles, datum, Object.fromEntries(Object.entries(PLEKKEN).map(([a, [lat, lng]]) => [a, { lat, lng }])));
}
const groepen = (r) => r.map((x) => [...x.honden].sort().join('+')).sort();
const kies = (honden, prive = [], vast) => ({ honden: Object.fromEntries(honden.map((h) => [h.id, h.activiteitId])), prive, vast });

test('honden die niet samen kunnen komen in aparte rondes, ook als maar één kant het zegt', () => {
  const h = [hond('a', 'jan', { nietMet: ['c'] }), hond('b', 'vri'), hond('c', 'bak')];
  const r = L.maakRondes(wereld(h), kies(h).honden);
  assert.equal(r.length, 2);
  for (const x of r) assert.ok(!(x.honden.includes('a') && x.honden.includes('c')));
});

test('verdeelt over zo min mogelijk rondes en nooit boven het maximum', () => {
  const h = Array.from({ length: 11 }, (_, i) => hond('h' + i, 'k' + i));
  const g = L.verdeel(h, 5);
  assert.equal(g.length, 3); assert.ok(g.every((x) => x.length <= 5)); assert.equal(g.flat().length, 11);
  // a-b, b-c, c-d ruzie: past in twee groepen.
  const r = [hond('a', '1', { nietMet: ['b'] }), hond('b', '2', { nietMet: ['c'] }), hond('c', '3', { nietMet: ['d'] }), hond('d', '4')];
  assert.equal(L.verdeel(r, 5).length, 2);
});

test('twee rondes worden op buurt verdeeld, zonder ruzie en zonder een adres te splitsen', () => {
  const c = wereld([]), plek = { n: [52.545, 6.09], z: [52.485, 6.09] }, h = [];
  // Om en om noord en zuid, zodat verdelen op volgorde verkeerd zou uitpakken.
  for (let i = 0; i < 8; i++) { const b = i % 2 ? 'z' : 'n', id = b + i; c.klanten[id] = { id, naam: id, adres: id, km: 1 }; c.plekken[id] = { lat: plek[b][0] + i * 0.0004, lng: plek[b][1] + i * 0.0004 }; h.push(hond('h' + id, id)); }
  h.push(hond('hn0b', 'n0')); h.forEach((x) => { c.honden[x.id] = x; });
  const g = groepen(L.maakRondes(c, kies(h).honden)); assert.deepEqual(g, ['hn0+hn0b+hn2+hn4+hn6', 'hz1+hz3+hz5+hz7']);
  h.find((x) => x.id === 'hn2').nietMet = ['hn4'];
  for (const r of L.maakRondes(c, kies(h).honden)) { assert.ok(!(r.honden.includes('hn2') && r.honden.includes('hn4'))); assert.equal(r.honden.includes('hn0'), r.honden.includes('hn0b')); }
});

test('individueel gaat per adres, een loopse teef niet mee in de groep', () => {
  const h = [hond('a', 'jan', { activiteitId: 'ind30' }), hond('b', 'jan', { activiteitId: 'ind30' }), hond('c', 'vri', { activiteitId: 'ind30' }), hond('d', 'vri', { nietInGroep: true }), hond('e', 'bak')];
  assert.deepEqual(groepen(L.maakRondes(wereld(h), kies(h).honden)), ['a+b', 'c', 'd', 'e']);
});

test('wie eerst naar huis moet, gaat eerst naar huis', () => {
  for (const wie of ['a', 'b', 'c']) {
    const h = [hond('a', 'jan'), hond('b', 'vri'), hond('c', 'bak')].map((x) => ({ ...x, eerstNaarHuis: x.id === wie }));
    const c = wereld(h), [b] = L.maakVoorstel(c, kies(h), [], '09:00');
    assert.equal(b.thuis[0], c.honden[wie].klantId); assert.equal(b.thuis.length, 3); assert.equal(b.ophalen.length, 3);
  }
});

test('de gekozen volgorde is minstens zo kort als elke andere', () => {
  const h = [hond('a', 'jan'), hond('b', 'vri'), hond('c', 'bak')], c = wereld(h), plan = L.maakVoorstel(c, kies(h), [], '09:00'), b = plan[0];
  const adr = (k) => c.klanten[k].adres, lengte = (o, t) => { const p = [c.inst.thuis, ...o.map(adr), b.plek, ...t.map(adr), c.inst.thuis]; return p.slice(1).reduce((s, x, i) => s + L.schat(c, p[i], x), 0); };
  const alle = [['jan', 'vri', 'bak'], ['jan', 'bak', 'vri'], ['vri', 'jan', 'bak'], ['vri', 'bak', 'jan'], ['bak', 'jan', 'vri'], ['bak', 'vri', 'jan']], hier = lengte(b.ophalen, b.thuis);
  for (const o of alle) for (const t of alle) assert.ok(hier <= lengte(o, t) + 1e-6);
});

test('een vaste tijd wordt gehaald en geeft anders een waarschuwing', () => {
  const h = [hond('a', 'jan')], c = wereld(h), plan = L.maakVoorstel(c, kies(h, ['sporten', 'paardrijden'], { sporten: '13:00' }), [], '09:00');
  const t = L.tijdlijn(c, plan, '09:00'), sport = t.rijen.find((r) => r.soort === 'prive' && plan.find((b) => b.id === r.blokId).activiteitId === 'sporten');
  assert.equal(L.tijd(sport.tijd), '13:00'); assert.equal(sport.teLaat, 0);
  plan.find((b) => b.activiteitId === 'sporten').vast = '09:01';
  assert.ok(L.tijdlijn(c, [plan.find((b) => b.activiteitId === 'sporten')], '09:00').rijen.some((r) => r.teLaat > 0));
});

test('reistijd: 20% marge, spits extra, naar boven op 5 minuten, nooit nul', () => {
  const c = wereld([]), a = 'Thuis 1, Zwolle', b = 'Bospad 1, Zwolle'; c.benen[a + '>' + b] = { s: 500 };
  assert.equal(L.reisMinuten(c, a, b, 600), 10);           // 8,3 min + 20% = 10,0
  assert.equal(L.reisMinuten(c, a, b, 480), 15);           // + 40% in de spits = 11,7
  assert.equal(L.reisMinuten({ ...c, datum: '2027-01-09' }, a, b, 480), 10); // zaterdag
  c.benen[a + '>' + b] = { s: 20 }; assert.equal(L.reisMinuten(c, a, b, 600), 5);
  assert.equal(L.reisMinuten(c, a, a.toUpperCase(), 600), 0);
});

test('de tijdlijn telt precies op', () => {
  const h = [hond('a', 'jan'), hond('b', 'jan'), hond('c', 'vri')], c = wereld(h), plan = L.maakVoorstel(c, kies(h, ['sporten']), [], '09:00'), t = L.tijdlijn(c, plan, '09:00');
  let nu = 540; for (const r of t.rijen) { assert.equal(r.tijd, nu); nu += r.min || 0; }
  assert.equal(t.einde, nu); assert.equal(t.totaal, nu - 540);
  assert.equal(t.rijen.filter((r) => r.soort === 'ophalen').length, 2, 'twee honden op één adres is één stop');
});

const invoer = (h, s = {}) => ({ minuten: 60, toeslag: false, notitie: '', honden: Object.fromEntries(h.map((x) => [x.id, { status: 'mee', rekenen: true, ...s[x.id] }])) });

test('bedragen: extra hond, niet thuis, toeslag en reiskosten', () => {
  const h = [hond('a', 'jan'), hond('b', 'jan'), hond('c', 'vri')], c = wereld(h), [b] = L.maakVoorstel(c, kies(h), [], '09:00');
  let r = L.maakRegels(c, b, { ...invoer(h, { c: { status: 'nietthuis' } }), toeslag: true }).map((x) => ({ ...x, datum: '2027-01-09' }));
  let m = Object.fromEntries(L.maandoverzicht(r).map((k) => [k.klantId, k.totaal]));
  assert.equal(m.jan, 25.25 + 13 + 15.5 + 1.26); assert.equal(m.vri, 25.25 + 15.5 + 0.9);
  // Eerste hond op tijd afgezegd: de andere betaalt het volle tarief en de reiskosten.
  r = L.maakRegels(c, b, invoer(h, { a: { status: 'optijd', rekenen: false } })).map((x) => ({ ...x, datum: '2027-01-07' }));
  m = L.maandoverzicht(r).find((k) => k.klantId === 'jan');
  assert.equal(m.totaal, 26.51); assert.deepEqual(m.honden.map((x) => x.keer), [1, 0]);
  // Te laat afgezegd: wel rekenen, geen kilometers.
  r = L.maakRegels(c, b, invoer(h, { c: { status: 'telaat' } })).find((x) => x.hondId === 'c');
  assert.equal(r.prijs, 25.25); assert.equal(r.reiskosten, 0); assert.equal(r.minuten, 0);
});

test('bij een correctie blijft de oude prijs gelden', () => {
  const h = [hond('a', 'jan')], c = wereld(h), [b] = L.maakVoorstel(c, kies(h), [], '09:00'), oud = L.maakRegels(c, b, invoer(h));
  c.activiteiten.groep.prijs = 30; c.klanten.jan.km = 9;
  const nieuw = L.maakRegels(c, b, { ...invoer(h), minuten: 75 }, oud)[0];
  assert.equal(nieuw.prijs, 25.25); assert.equal(nieuw.km, 4.2); assert.equal(nieuw.minuten, 75);
  assert.equal(L.maakRegels(c, b, invoer(h))[0].prijs, 30);
});

test('feestdagen en weekend', () => {
  for (const [d, n] of [['2027-03-28', 'Eerste paasdag'], ['2027-03-29', 'Tweede paasdag'], ['2027-05-06', 'Hemelvaartsdag'], ['2027-05-17', 'Tweede pinksterdag'], ['2027-04-27', 'Koningsdag'], ['2031-04-26', 'Koningsdag'], ['2026-04-05', 'Eerste paasdag'], ['2028-04-16', 'Eerste paasdag']]) assert.equal(L.feestdag(d), n, d);
  assert.equal(L.toeslagDag('2027-01-07'), false); assert.equal(L.toeslagDag('2027-01-09'), true);
});

test('weekdoel: gedaan, gepland en nog te gaan', () => {
  const a = { id: 's', doelen: ['2000-01-03=2'] }, m = (datum, gedaan) => ({ datum, activiteitId: 's', gedaan });
  assert.equal(L.maandag('2027-01-10'), '2027-01-04'); assert.equal(L.maandag('2027-01-04'), '2027-01-04');
  let s = L.doelStand(a, [m('2027-01-05', true), m('2027-01-08', false), m('2027-01-11', true)], '2027-01-04', '2027-01-07');
  assert.deepEqual([s.gedaan, s.gepland, s.nog, s.gehaald], [1, 1, 0, false]);
  s = L.doelStand(a, [m('2027-01-05', false)], '2027-01-04', '2027-01-07');
  assert.deepEqual([s.gepland, s.nog, s.vergeten], [0, 2, ['2027-01-05']]);
});

test('weken op rij: de lopende week breekt niets, een gemiste week wel, medailles blijven', () => {
  const a = { id: 's', doelen: ['2000-01-03=1'] }, w = (...d) => d.map((datum) => ({ datum, activiteitId: 's', gedaan: true }));
  const vier = w('2027-01-05', '2027-01-12', '2027-01-19', '2027-01-26');
  assert.equal(L.reeks(a, vier, '2027-02-02').op, 4);
  const mis = L.reeks(a, vier, '2027-02-09'); assert.equal(mis.op, 0); assert.equal(mis.beste, 4); assert.equal(mis.medailles.length, 2);
  // Doel verhogen telt pas vanaf die week, dus oude weken blijven gehaald.
  const hoger = { id: 's', doelen: L.zetDoel(a, '2027-02-01', 2) };
  assert.equal(L.reeks(hoger, vier, '2027-02-02').op, 4); assert.equal(L.doelIn(hoger, '2027-01-25'), 1); assert.equal(L.doelIn(hoger, '2027-02-08'), 2);
  assert.deepEqual(L.zetDoel(hoger, '2027-02-01', 3), ['2000-01-03=1', '2027-02-01=3']);
});

test('tijdafspraak: rond, vóór en weer thuis vóór worden gehaald', () => {
  for (const [soort, uur] of [['om', '11:00'], ['voor', '09:15'], ['thuis', '10:45']]) for (const wie of ['a', 'b', 'c']) {
    const h = [hond('a', 'jan'), hond('b', 'vri'), hond('c', 'bak')].map((x) => (x.id === wie ? { ...x, tijdSoort: soort, tijd: uur } : x)), c = wereld(h);
    const t = L.tijdlijn(c, L.maakVoorstel(c, kies(h, ['sporten', 'paardrijden']), [], '09:00'), '09:00'); if (soort === 'thuis' && t.wensen.length) continue;
    assert.deepEqual(t.wensen, [], `${wie} ${soort}`); const r = t.rijen.find((x) => x.soort === (soort === 'thuis' ? 'brengen' : 'ophalen') && x.honden.includes(wie)).tijd;
    if (soort === 'om') assert.ok(Math.abs(r - 660) <= 15, `${wie} om ${L.tijd(r)}`); else assert.ok(r <= L.min(uur));
  }
});

test('ver uiteenliggende tijden komen in aparte rondes, dichtbij elkaar in dezelfde', () => {
  const h = (x, y) => [hond('a', 'jan', { tijdSoort: 'om', tijd: x }), hond('b', 'vri', { tijdSoort: 'om', tijd: y }), hond('c', 'bak')];
  assert.equal(L.maakRondes(wereld(h('09:00', '13:00')), kies(h('09:00', '13:00')).honden).length, 2); assert.equal(L.maakRondes(wereld(h('09:30', '09:45')), kies(h('09:30', '09:45')).honden).length, 1);
});

test('voor een kwartiertje verschil wacht de app geen uren', () => {
  const h = [hond('a', 'jan'), hond('b', 'vri', { nietMet: ['c'] }), hond('c', 'bak', { tijdSoort: 'om', tijd: '11:00' })], c = wereld(h), t = L.tijdlijn(c, L.maakVoorstel(c, kies(h), [], '09:00'), '09:00');
  assert.deepEqual(t.wensen, []); assert.ok(t.wacht < 45, 'wacht ' + t.wacht); assert.ok(t.einde < 13 * 60 + 30, L.tijd(t.einde));
});

test('een tijd die niet kan wordt gemeld, en een half ingevulde tijd doet niets', () => {
  const h = [hond('a', 'jan', { tijdSoort: 'voor', tijd: '08:30' })], c = wereld(h), t = L.tijdlijn(c, L.maakVoorstel(c, kies(h), [], '09:00'), '09:00');
  assert.equal(t.wensen.length, 1); assert.equal(t.wensen[0].hondId, 'a'); assert.ok(t.wensen[0].wordt > 540);
  const l = [hond('a', 'jan', { tijdSoort: 'voor', tijd: '' })], d = wereld(l); assert.deepEqual(L.tijdlijn(d, L.maakVoorstel(d, kies(l), [], '09:00'), '09:00').wensen, []);
});

test('week: rustigste dag, liever niet pal naast dezelfde activiteit', () => {
  const d = (vol, heeft = false, mag = true) => ({ vol, heeft, mag });
  const w = [d(300), d(200), d(400, true), d(210), d(250), d(100, false, false)]; assert.equal(L.rustigsteDag(w), w[4]); assert.equal(L.rustigsteDag([d(1, true), d(1, false, false)]), null);
  assert.equal(L.weekTekst('2027-01-04'), '4 t/m 10 januari'); assert.equal(L.weekTekst('2026-12-28'), '28 december t/m 3 januari');
});

test('een activiteit erbij zetten verandert de rest niet en komt na wat al klaar is', () => {
  const h = [hond('a', 'jan'), hond('b', 'vri')], c = wereld(h), plan = L.maakVoorstel(c, kies(h, ['paardrijden']), [], '09:00'), nieuw = L.voegIn(c, plan, L.maakPrive(c.activiteiten.sporten), '09:00', 1);
  assert.equal(nieuw.length, 3); assert.equal(nieuw[0], plan[0]); assert.deepEqual(nieuw.filter((b) => b.activiteitId !== 'sporten'), plan);
});

test('geen // midden in een regel en geen <? in de pagina: daar struikelt Apps Script over', () => {
  for (const [, code] of html().matchAll(/<script id="\w+">([\s\S]*?)<\/script>/g)) for (const regel of code.split('\n')) assert.ok(!regel.includes('//') || regel.trim().startsWith('//'), regel);
  assert.ok(!html().includes('<?'));
});
