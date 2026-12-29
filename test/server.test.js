const test = require('node:test'), assert = require('node:assert/strict');
const { maakGoogle, PLEKKEN } = require('./nepgoogle.js');

test('eerste keer: tabbladen met de tarieven van de website en twee weekdoelen', () => {
  const g = maakGoogle(PLEKKEN), a = g.api('laadAlles');
  assert.equal(a.activiteiten.find((x) => x.id === 'groep').prijs, 25.25); assert.equal(a.activiteiten.find((x) => x.id === 'ind60').prijs, 41.5);
  assert.deepEqual(a.activiteiten.filter((x) => x.doelen.length).map((x) => x.id), ['sporten', 'paardrijden']);
  assert.equal(a.instellingen.toeslag, '15.5'); assert.equal(a.klanten.length, 0); g.api('laadAlles'); assert.equal(g.api('laadAlles').activiteiten.length, 8);
});

test('bewaren en teruglezen, ook met rare tekens', () => {
  const g = maakGoogle(PLEKKEN), k = g.api('bewaar', 'Klanten', { naam: "=O'Brien & \"Zn\" <b>", adres: 'x', telefoon: '0612345678', km: 4.2, notitie: '', actief: true });
  const terug = g.api('laadAlles').klanten[0]; assert.equal(terug.naam, "=O'Brien & \"Zn\" <b>"); assert.equal(terug.km, 4.2); assert.equal(terug.telefoon, '0612345678');
  assert.ok(!g.bladen.Klanten.rijen[1].some((c) => c.startsWith('=')), 'nooit een formule');
  g.api('bewaar', 'Klanten', { ...k, naam: 'Nieuw' }); assert.deepEqual(g.api('laadAlles').klanten.map((x) => x.naam), ['Nieuw']);
  assert.throws(() => g.api('bewaar', 'Instellingen', {})); assert.throws(() => g.api('verwijder_', 'Klanten')); assert.throws(() => g.api('constructor'));
});

test('kan niet samen met: beide honden worden bijgewerkt', () => {
  const g = maakGoogle(), h = (naam, nietMet = []) => ({ klantId: 'k', naam, activiteitId: 'groep', vasteDagen: ['ma', 'do'], nietMet, actief: true });
  const a = g.api('bewaarHond', h('A'))[0]; let l = g.api('bewaarHond', h('B', [a.id])); const b = l.find((x) => x.naam === 'B');
  assert.deepEqual(l.find((x) => x.naam === 'A').nietMet, [b.id]); assert.deepEqual(b.vasteDagen, ['ma', 'do']);
  l = g.api('bewaarHond', { ...l.find((x) => x.naam === 'A'), nietMet: [] }); assert.deepEqual(l.map((x) => x.nietMet), [[], []]);
});

test('afvinken twee keer telt één keer, ongedaan maken haalt alleen die ronde weg', () => {
  const g = maakGoogle(), r = (hondId, minuten = 60) => ({ hondId, hond: hondId, klantId: 'k', klant: 'K', status: 'mee', rekenen: true, minuten, prijs: 25.25 });
  g.api('bewaarDag', '2027-01-07', { start: '09:00', blokken: [{ id: 'b1', type: 'ronde', naam: 'Groep' }, { id: 'b2', type: 'ronde', naam: 'Los' }, { id: 'p', type: 'prive', activiteitId: 'sporten', gedaan: true }] });
  g.api('vinkAf', '2027-01-07', 'b1', [r('a'), r('b')]); g.api('vinkAf', '2027-01-07', 'b1', [r('a', 70)]);
  let m = g.api('laadMaand', '2027-01'); assert.deepEqual(m.wandelingen.map((w) => [w.hondId, w.minuten]), [['a', 70]]); assert.deepEqual(m.open, [{ datum: '2027-01-07', naam: 'Los' }]);
  g.api('vinkAf', '2027-01-07', 'b2', [r('c')]); assert.deepEqual(g.api('maakOngedaan', '2027-01-07', 'b1').map((w) => w.hondId), ['c']);
  assert.equal(g.api('laadMaand', '2027-02').wandelingen.length, 0);
  assert.deepEqual(g.api('laadMomenten'), [{ datum: '2027-01-07', activiteitId: 'sporten', gedaan: true }]);
});

test('gefactureerd aan en uit', () => {
  const g = maakGoogle(); g.api('zetGefactureerd', '2027-01', 'k1', '2027-02-01', 316.08); assert.deepEqual(g.api('laadMaand', '2027-01').gefactureerd, { k1: { op: '2027-02-01', bedrag: 316.08 } });
  g.api('zetGefactureerd', '2027-01', 'k1', '', 0); assert.deepEqual(g.api('laadMaand', '2027-01').gefactureerd, {});
});

test('route: één vraag per dag, daarna uit het geheugen, en lange ritten in stukken', () => {
  const g = maakGoogle(PLEKKEN), a = Object.keys(PLEKKEN); const r = g.api('route', a); assert.equal(r.length, a.length - 1); assert.ok(r.every((x) => x.s > 0)); assert.equal(g.teller.route, 1);
  g.api('route', a); assert.equal(g.teller.route, 1);
  const lang = Array.from({ length: 60 }, (_, i) => a[(i * 3) % a.length]); assert.ok(g.api('route', lang).every((x) => x && x.s >= 0));
  assert.deepEqual(g.api('route', ['Nergens', a[0]]), [null]); assert.equal(g.api('zoekAdressen', ['Nergens']).Nergens, null);
});

test('meer dan duizend regels passen', () => {
  const g = maakGoogle(); g.api('laadAlles'); g.bladen.Wandelingen.max = 3;
  for (let i = 0; i < 6; i++) g.api('vinkAf', '2027-01-0' + (i + 1), 'b', [{ hondId: 'a', klantId: 'k', status: 'mee', rekenen: true }]);
  assert.equal(g.api('laadMaand', '2027-01').wandelingen.length, 6);
});

test('de pagina opent ook als Google het icoon weigert', () => {
  const g = maakGoogle(); assert.match(g.context.doGet().icoon, /^https:.*png$/);
  g.staat.icoonStuk = true; assert.equal(g.context.doGet().bestand, 'Index');
});

test('een spreadsheet van een oudere versie krijgt er kolommen bij en houdt zijn gegevens', () => {
  const g = maakGoogle(), nieuw = ['tijdSoort', 'tijd']; g.api('bewaarHond', { klantId: 'k', naam: 'Bo', activiteitId: 'groep', vasteDagen: ['ma'], nietMet: [], notitie: 'lief', actief: true });
  const blad = g.bladen.Honden, weg = nieuw.map((k) => blad.rijen[0].indexOf(k)); blad.rijen = blad.rijen.map((r) => r.filter((_, i) => !weg.includes(i))); g.eigenschappen.versie = '1';
  let bo = g.api('laadAlles').honden[0]; assert.equal(bo.notitie, 'lief'); assert.equal(bo.tijd, ''); assert.equal(bo.actief, true); assert.deepEqual(blad.rijen[0].slice(-2), nieuw);
  g.api('bewaarHond', { ...bo, tijdSoort: 'voor', tijd: '10:00' }); bo = g.api('laadAlles').honden[0]; assert.deepEqual([bo.tijdSoort, bo.tijd, bo.notitie, bo.vasteDagen], ['voor', '10:00', 'lief', ['ma']]);
  assert.equal(blad.rijen[0].length, new Set(blad.rijen[0]).size, 'geen dubbele kolommen');
});

test('een week in één keer laden, en een route weer helemaal weghalen', () => {
  const g = maakGoogle(), plan = { start: '09:00', blokken: [{ id: 'b1', type: 'prive', activiteitId: 'sporten', minuten: 60 }] };
  g.api('bewaarDag', '2027-01-05', plan); g.api('vinkAf', '2027-01-06', 'b2', [{ datum: '2027-01-06', blokId: 'b2', hond: 'Bo', status: 'mee', minuten: 60 }]);
  const w = g.api('laadDagen', ['2027-01-04', '2027-01-05', '2027-01-06']); assert.equal(w['2027-01-04'].plan, null); assert.deepEqual(w['2027-01-05'].plan, plan); assert.equal(w['2027-01-06'].wandelingen.length, 1);
  g.api('bewaarDag', '2027-01-05', null); assert.equal(g.api('laadDag', '2027-01-05').plan, null); assert.deepEqual(g.api('laadMomenten'), []); g.api('laadMaand', '2027-01');
});
