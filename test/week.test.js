// Tijdafspraken per hond en het weekoverzicht, in een echte browser.
const test = require('node:test'), assert = require('node:assert/strict');
const { maakGoogle, PLEKKEN } = require('./nepgoogle.js'), { openApp, zonder } = require('./browser.js');

function gevuld() {
  const g = maakGoogle(PLEKKEN); g.api('bewaarInstellingen', { thuisadres: 'Thuis 1, Zwolle' });
  const acts = g.api('laadAlles').activiteiten; for (const [id, adres] of [['groep', 'Bospad 1, Zwolle'], ['sporten', 'Sportlaan 5, Zwolle'], ['paardrijden', 'Stalweg 9, Zwolle']]) g.api('bewaar', 'Activiteiten', { ...acts.find((x) => x.id === id), adres });
  for (const [naam, adres, honden] of [['Jansen', 'Jansstraat 1, Zwolle', [['Tokkie', 'ma di do vr'], ['Tikkie', 'ma di do vr']]], ['De Vries', 'Vriesweg 2, Zwolle', [['Peppy', 'ma wo do']]], ['Bakker', 'Bakkerlaan 3, Zwolle', [['Bo', 'wo do']]]]) {
    const k = g.api('bewaar', 'Klanten', { naam, adres, km: 3, actief: true }); for (const [n, d] of honden) g.api('bewaarHond', { klantId: k.id, naam: n, activiteitId: 'groep', vasteDagen: d.split(' '), nietMet: [], actief: true });
  }
  return g;
}

test('tijdafspraak en ruzie instellen, ook vanuit de route', { skip: zonder, timeout: 60000 }, async (t) => {
  const g = gevuld(), { p, fouten, foto, knop, tab, tekst } = await openApp(t, g, '2027-01-07T08:00:00+01:00'), blad = p.locator('dialog'), hond = (n) => g.api('laadAlles').honden.find((x) => x.naam === n);
  await tab('Beheer'); await p.locator('main').getByRole('button', { name: /Bakker/ }).click(); await blad.getByRole('button', { name: /^Bo/ }).click();
  assert.equal(await p.getByLabel('Hoe laat?').isVisible(), false); await p.getByLabel('Tijdafspraak').selectOption('om'); await p.getByLabel('Hoe laat?').fill('11:00'); await blad.locator('.chips label', { hasText: 'Peppy' }).locator('input').check({ force: true }); await foto('30-hond');
  await blad.getByRole('button', { name: 'Bewaar', exact: true }).click(); await blad.getByText(/Ophalen rond 11:00\. Niet met Peppy/).waitFor(); await foto('31-klant'); await p.getByLabel('Sluiten').click();
  assert.deepEqual([hond('Bo').tijdSoort, hond('Bo').tijd, hond('Peppy').nietMet.length], ['om', '11:00', 1]);
  await tab('Plannen'); assert.match(await tekst(), /ophalen rond 11:00/); await knop('Maak een voorstel').click(); await p.getByText(/^Klaar om/).waitFor(); await p.waitForFunction(() => !/rijden\*/.test(document.body.innerText)); await foto('32-route', true);
  assert.equal(await knop('Groepswandeling aanpassen').count(), 2); assert.match(await tekst(), /rond 11:00/); assert.doesNotMatch(await tekst(), /maar dat wordt/);
  // Een afspraak die niet kan: vanuit de route ingesteld, dan een waarschuwing, en eerder vertrekken lost het op.
  await p.locator('.gebeurt.wandeling', { hasText: 'Peppy' }).locator('.open').click(); await blad.getByRole('button', { name: 'Peppy' }).click(); await p.getByLabel('Tijdafspraak').selectOption('voor'); await p.getByLabel('Hoe laat?').fill('08:30'); await blad.getByRole('button', { name: 'Bewaar', exact: true }).click();
  await blad.getByText('Volgorde ophalen').waitFor(); await p.getByLabel('Sluiten').click(); assert.match(await tekst(), /Peppy moet vóór 08:30 opgehaald worden, maar dat wordt/); await foto('33-lukt-niet');
  await knop('Vertrek van huis').click(); await p.getByLabel('Vanaf hoe laat').fill('08:00'); await p.getByLabel('Vanaf hoe laat').dispatchEvent('change'); await blad.getByRole('button', { name: 'Klaar', exact: true }).click(); assert.doesNotMatch(await tekst(), /maar dat wordt/);
  // Bo naar voren halen past niet: de app wacht dan op Bo en is te laat voor Peppy. De zoekknop zet het goed.
  await p.locator('.gebeurt.wandeling', { hasText: 'uur, Bo' }).locator('.open').click(); await blad.getByRole('button', { name: 'Eerder', exact: true }).first().click(); await p.getByLabel('Sluiten').click(); assert.match(await tekst(), /Peppy moet vóór 08:30 opgehaald worden, maar dat wordt/);
  await knop('Zoek een volgorde die wel past').click(); await p.getByText('Alle tijdafspraken lukken nu.').waitFor(); assert.doesNotMatch(await tekst(), /maar dat wordt/);
  // Weer weghalen
  await tab('Beheer'); await p.locator('main').getByRole('button', { name: /Bakker/ }).click(); await blad.getByRole('button', { name: /^Bo/ }).click(); await p.getByLabel('Tijdafspraak').selectOption(''); await blad.getByRole('button', { name: 'Bewaar', exact: true }).click(); await blad.locator('#bladtitel', { hasText: 'Bakker' }).waitFor();
  assert.deepEqual([hond('Bo').tijdSoort, hond('Bo').tijd], ['', '']); assert.deepEqual(fouten, []);
});

/** Bewaren gebeurt even na de laatste wijziging: probeer het een paar tellen. */
const wacht = async (kijk) => { for (let i = 0; ; i++) try { return kijk(); } catch (e) { if (i > 30) throw e; await new Promise((r) => setTimeout(r, 100)); } };

test('weekoverzicht: doelen een plek geven, de week plannen en terugzetten', { skip: zonder, timeout: 60000 }, async (t) => {
  const g = gevuld(), { p, fouten, foto, knop, tab, tekst } = await openApp(t, g, '2027-01-04T08:00:00+01:00'), dagen = () => Object.fromEntries(Object.entries(g.api('laadDagen', ['04', '05', '06', '07', '08', '09', '10'].map((d) => '2027-01-' + d))).filter(([, d]) => d.plan).map(([d, x]) => [d.slice(8), x.plan.blokken.map((b) => b.activiteitId).sort().join()]));
  await knop('Week', { exact: true }).click(); await p.getByText('4 t/m 10 januari').waitFor(); await p.getByText('Plan deze 5 dagen').waitFor(); await foto('40-week', true);
  let r = await tekst(); assert.match(r, /Nog geen route/); assert.doesNotMatch(r, /past het best|Zet op/); assert.match(r, /Tikkie, Tokkie en Peppy|Peppy, Tikkie en Tokkie|Tokkie, Tikkie en Peppy/); assert.deepEqual(dagen(), {});
  // Zelf een dag kiezen, en terugzetten
  await p.getByLabel('Kies een dag voor Sporten').selectOption({ label: 'Vrijdag' }); await p.getByText('Sporten staat op vrijdag.').waitFor(); assert.match(await tekst(), /Nog 1 keer deze week/); await wacht(() => assert.deepEqual(dagen(), { '08': 'groep,sporten' }));
  await knop('Zet terug').click(); await wacht(() => assert.deepEqual(dagen(), {})); assert.match(await tekst(), /Nog 2 keer deze week/);
  // Alleen op verzoek een voorstel, en alleen voor wat ze vraagt
  await knop('Welke dag past voor Paardrijden?').click(); r = await tekst(); assert.equal(r.split('past het best').length - 1, 1); await foto('42-advies'); await knop('Zet op zaterdag').click(); await wacht(() => assert.deepEqual(dagen(), { '09': 'paardrijden' })); assert.doesNotMatch(await tekst(), /past het best/);
  // De hele week: alleen de honden, geen doelen die ze niet zelf gekozen heeft
  await knop('Plan deze 5 dagen').click(); await p.getByText(/dagen gepland/).waitFor(); await wacht(() => assert.equal(Object.keys(dagen()).length, 6)); const w = dagen(), alles = Object.values(w).join();
  assert.equal(alles.split('paardrijden').length - 1, 1); assert.doesNotMatch(alles, /sporten/); for (const d of ['04', '05', '06', '07', '08']) assert.match(w[d], /groep/); r = await tekst(); assert.doesNotMatch(r, /Nog geen route/); assert.match(r, /Staat gepland/); await foto('41-gepland', true);
  await tab('Beheer'); await tab('Plannen'); await knop('Week', { exact: true }).click(); await p.locator('.weekdag').nth(3).click(); await p.getByText(/^Klaar om/).waitFor(); await p.waitForFunction(() => !/rijden\*/.test(document.body.innerText));
  // Andere weken: de vorige is leeg, en opnieuw openen laat alles staan
  await tab('Plannen'); await knop('Week', { exact: true }).click(); await knop('Vorige week').click(); await p.getByText('28 december t/m 3 januari').waitFor(); await p.getByText('Nog niets gepland').waitFor(); assert.equal(await p.getByText('Plan deze').count(), 0);
  await p.reload(); await knop('Week', { exact: true }).click(); await p.locator('.weekdag').nth(6).waitFor(); assert.doesNotMatch(await tekst(), /Nog geen route/); assert.deepEqual(fouten, []);
});

test('past ook op een smalle telefoon', { skip: zonder, timeout: 60000 }, async (t) => {
  const { p, foto, knop, tab } = await openApp(t, gevuld(), '2027-01-04T08:00:00+01:00', 320);
  await p.getByText('Vaste honden').waitFor(); await foto('50-smal-dag'); await knop('Week', { exact: true }).click(); await p.locator('.weekdag').first().waitFor(); await foto('51-smal-week'); for (const n of ['Afvinken', 'Maand', 'Beheer']) { await tab(n); await foto('52-' + n); }
});
