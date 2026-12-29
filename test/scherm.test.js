// Loopt de app door in een echte browser op telefoonformaat, met de nagemaakte Google-omgeving erachter.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs');
const { maakGoogle, html, PLEKKEN } = require('./nepgoogle.js');
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { /* zonder browser wordt deze test overgeslagen */ }
const FOTO = process.env.FOTO;

test('van lege app tot maandoverzicht', { skip: !chromium && 'Playwright ontbreekt', timeout: 120000 }, async (t) => {
  const g = maakGoogle(PLEKKEN), browser = await chromium.launch(), fouten = []; t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: FOTO ? 2 : 1, hasTouch: true, isMobile: true, locale: 'nl-NL', timezoneId: 'Europe/Amsterdam' });
  let stuk = false;
  await context.exposeFunction('__api', async (n, a) => { await new Promise((r) => setTimeout(r, 30)); if (stuk) throw new Error('storing'); return g.context.api(n, a); });
  await context.addInitScript(() => { window.google = { script: { run: { withSuccessHandler: (ok) => ({ withFailureHandler: (f) => ({ api: (n, a) => { window.__api(n, a).then(ok, f); } }) }) } } }; });
  await context.route('**/*', (r) => r.request().url() === 'https://app.test/' ? r.fulfill({ contentType: 'text/html', body: html() }) : r.abort());
  const p = await context.newPage(); p.setDefaultTimeout(5000);
  p.on('pageerror', (e) => fouten.push(e.message)); await p.clock.setFixedTime(new Date('2027-01-07T08:00:00+01:00'));
  const foto = async (n) => { if (FOTO) { await p.waitForTimeout(700); await p.screenshot({ path: `${FOTO}/${n}.png` }); } assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'schuift opzij bij ' + n); };
  const knop = (naam, extra = {}) => p.getByRole('button', { name: naam, ...extra }), tab = (naam) => p.locator('nav').getByRole('button', { name: naam }).click(), tekst = () => p.locator('#app').innerText();
  const bewaar = async (naam = 'Bewaar') => { await p.locator('dialog').getByRole('button', { name: naam, exact: true }).click(); };

  await p.goto('https://app.test/'); await knop('Je thuisadres').waitFor(); await foto('01-leeg');
  // Thuisadres
  await knop('Je thuisadres').click(); await p.getByLabel('Thuisadres').fill('Thuis 1, Zwolle'); await p.getByLabel('Meestal vertrek').focus();
  await p.getByText('Gevonden: Thuis 1').waitFor(); await bewaar(); await p.locator('dialog').waitFor({ state: 'hidden' });
  // Klanten met honden
  const klant = async (naam, adres, honden) => {
    await tab('Beheer'); await knop('Nieuwe klant').click(); await p.getByLabel('Naam').fill(naam); await p.getByLabel('Adres', { exact: true }).fill(adres); await p.getByLabel('Telefoon').focus();
    await p.getByText('Gevonden: ' + adres).waitFor(); await p.waitForFunction(() => document.querySelector('[name=km]').value !== '');
    if (naam === 'Jansen') await foto('02-klant');
    await bewaar('Bewaar en voeg hond toe');
    for (const [i, h] of honden.entries()) {
      if (i) await knop('Hond toevoegen').click();
      await p.getByRole('heading', { name: 'Nieuwe hond' }).waitFor(); await p.getByLabel('Naam').fill(h.naam); if (h.soort) await p.getByLabel('Gaat meestal').selectOption(h.soort);
      for (const d of ['do', 'za']) await p.locator(`[name=dag][value=${d}]`).check({ force: true });
      if (h.niet) await p.locator('dialog .chips label', { hasText: h.niet }).locator('input').check({ force: true });
      if (h.eerst) await p.getByLabel('Moet als eerste naar huis').check();
      if (h.naam === 'Peppy') await foto('03-hond');
      await bewaar(); await p.locator('#bladtitel', { hasText: naam }).waitFor();
    }
    await p.getByLabel('Sluiten').click();
  };
  await klant('Jansen', 'Jansstraat 1, Zwolle', [{ naam: 'Tokkie' }, { naam: 'Tikkie' }]);
  await klant('De Vries', 'Vriesweg 2, Zwolle', [{ naam: 'Peppy', eerst: true }]);
  await klant('Bakker', 'Bakkerlaan 3, Zwolle', [{ naam: 'Bo', niet: 'Peppy' }]);
  // Adressen bij activiteiten
  for (const [naam, label, adres] of [['Groepswandeling', 'Wandelplek', 'Bospad 1, Zwolle'], ['Sporten', 'Adres', 'Sportlaan 5, Zwolle'], ['Paarden verzorgen', 'Adres', 'Stalweg 9, Zwolle'], ['Paardrijden', 'Adres', 'Stalweg 9, Zwolle']]) {
    await p.locator('main').getByRole('button', { name: naam }).click(); await p.getByLabel(label, { exact: true }).fill(adres); await bewaar(); await p.locator('dialog').waitFor({ state: 'hidden' });
  }
  await foto('04-beheer');

  // Plannen
  await tab('Plannen'); assert.match(await tekst(), /Bo en Peppy kunnen niet samen/); assert.match(await tekst(), /Nog 2 keer deze week/);
  await p.getByRole('checkbox', { name: /^Bo/ }).uncheck(); await p.getByRole('checkbox', { name: /^Sporten/ }).check(); await p.getByRole('checkbox', { name: /^Paarden verzorgen/ }).check(); await p.getByRole('checkbox', { name: /^Paardrijden/ }).check(); await foto('05-plannen');
  await knop('Maak een voorstel').click(); await p.getByText(/^Klaar om/).waitFor(); await p.waitForFunction(() => !/rijden\*/.test(document.body.innerText)); await foto('06-route');
  let r = await tekst(); assert.match(r, /Peppy naar huis/); assert.ok(r.indexOf('Peppy naar huis') < r.indexOf('Tikkie en Tokkie naar huis')); assert.match(r, /Tikkie en Tokkie ophalen/);
  assert.equal(await p.getByLabel('Navigeer naar Peppy').first().getAttribute('href'), 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=Vriesweg%202%2C%20Zwolle');
  assert.equal(g.teller.route <= 6, true, 'weinig vragen aan Google Maps: ' + g.teller.route);

  // Slepen: Peppy als eerste ophalen, en weer terug
  const rijen = async () => (await p.locator('.gebeurt b').allInnerTexts()), sleep = async (van, naar) => {
    const g = p.locator('.gebeurt', { hasText: van }).locator('.greep'); await g.scrollIntoViewIfNeeded(); const a = await g.boundingBox(), b = await p.locator('.gebeurt', { hasText: naar }).boundingBox();
    await p.mouse.move(a.x + 20, a.y + 20); await p.mouse.down(); await p.mouse.move(a.x + 20, (a.y + b.y) / 2, { steps: 4 }); await p.mouse.move(a.x + 20, b.y + (b.y < a.y ? 4 : b.height), { steps: 4 }); if (van === 'Peppy ophalen') await foto('06b-slepen'); await p.mouse.up();
  };
  const eerst = await rijen(); await sleep('Peppy ophalen', 'Tikkie en Tokkie ophalen'); const na = await rijen(); assert.ok(na.indexOf('Peppy ophalen') < na.indexOf('Tikkie en Tokkie ophalen')); assert.ok(na.indexOf('Peppy naar huis') < na.indexOf('Tikkie en Tokkie naar huis'));
  await knop('Zet terug').click(); assert.deepEqual(await rijen(), eerst);
  await sleep('Paardrijden', 'Paarden verzorgen'); const om = (r) => r.indexOf('Paardrijden') < r.indexOf('Paarden verzorgen'); assert.notEqual(om(await rijen()), om(eerst)); await knop('Zet terug').click(); assert.deepEqual(await rijen(), eerst);

  // Route aanpassen: Tikkie een eigen ronde, volgorde schuiven, vaste tijd
  await knop('Groepswandeling aanpassen').click(); await foto('07-aanpassen'); await p.getByLabel('Ronde voor Tikkie').selectOption('nieuw'); await p.getByLabel('Sluiten').click();
  assert.equal(await knop('Groepswandeling aanpassen').count(), 2);
  await knop('Groepswandeling aanpassen').first().click(); await p.getByLabel('Hond erbij').selectOption({ label: 'Bo' }); await p.locator('dialog').getByText(/kunnen niet samen/).waitFor(); await p.getByLabel('Ronde voor Bo').selectOption('weg');
  await p.getByLabel('Ronde voor Tokkie').selectOption({ index: 1 }); await p.getByLabel('Sluiten').click();
  await knop('Sporten aanpassen').click(); await p.getByLabel('Vaste begintijd').fill('09:30'); await p.getByLabel('Vaste begintijd').dispatchEvent('change'); await p.getByLabel('Sluiten').click(); assert.match(await tekst(), /vaste tijd/);
  // Terug naar één ronde
  await tab('Plannen'); await knop('Maak een nieuw voorstel').click(); await p.getByText(/^Klaar om/).waitFor();
  assert.equal(await knop('Groepswandeling aanpassen').count(), 1); assert.match(await tekst(), /09:30[\s\S]*Sporten/);
  await p.waitForTimeout(900);
  const opgeslagen = g.api('laadDag', '2027-01-07').plan; assert.equal(opgeslagen.blokken.length, 4);

  // Afvinken, met een storing onderweg
  await tab('Afvinken'); await knop('5 minuten langer').click(); await knop('5 minuten langer').click(); await p.locator('[id$="-nietthuis"]').last().click(); await foto('08-afvinken');
  stuk = true; await knop('Klaar', { exact: true }).click(); await p.getByText('Dat lukte niet').waitFor(); assert.match(await tekst(), /70 min/); stuk = false; await knop('Probeer opnieuw').click();
  await knop('Maak ongedaan').waitFor(); assert.equal(g.api('laadDag', '2027-01-07').wandelingen.length, 3);
  // Doelen: sporten gedaan (1 van 2), paardrijden gehaald
  const gedaan = (naam) => p.locator('.doel', { hasText: naam }).getByRole('button').click();
  await gedaan('Sporten'); await p.getByText('Nog 1 keer sporten').waitFor(); await foto('09-hartje'); await gedaan('Paardrijden'); await p.getByText('Paardrijden: 1 van de 1!').waitFor(); await foto('10-gehaald'); await knop('Fijn!').click();
  await tab('Plannen'); assert.match(await tekst(), /Nog 1 keer deze week/); assert.match(await tekst(), /Gehaald!/); await foto('11-week');
  await knop('Mijn doelen').click(); assert.match(await p.locator('dialog').innerText(), /Eerste week gehaald/); await foto('12-doelen');
  await knop('Doel toevoegen').click(); await p.getByLabel('Wat wil je vaker doen?').selectOption(''); await p.getByLabel('Naam').fill('Yoga'); await p.getByLabel('Hoe vaak').selectOption('3'); await bewaar(); await p.locator('dialog h2', { hasText: 'Yoga' }).waitFor(); await p.getByLabel('Sluiten').click();
  assert.match(await tekst(), /Yoga\s+Nog 3 keer deze week/);
  // Een nieuw voorstel laat staan wat al gedaan is
  await p.getByRole('checkbox', { name: /^Bo/ }).check(); await knop('Maak een nieuw voorstel').click(); await p.getByText(/^Klaar om/).waitFor(); r = await tekst(); assert.match(r, /gedaan/); assert.match(r, /afgevinkt/); assert.match(r, /Bo ophalen/);
  assert.equal(g.api('laadDag', '2027-01-07').wandelingen.length, 3);

  // Maand
  await tab('Maand'); await p.getByText('Jansen').waitFor(); r = await tekst(); assert.match(r, /1 wandeling nog niet afgevinkt/); assert.match(r, /Groepswandeling \(niet thuis\)/); assert.match(r, /Extra hond/);
  await p.getByText('Per hond en per dag').first().click(); await foto('13-maand'); await knop('Kopieer').first().click(); await p.getByText('Gekopieerd').waitFor();
  await knop('Nog factureren').first().click(); await knop('Gefactureerd', { exact: true }).waitFor(); assert.equal(Object.keys(g.api('laadMaand', '2027-01').gefactureerd).length, 1);
  // Op een ander moment openen: alles staat er nog
  await p.reload(); await p.getByText('Jouw week').waitFor(); assert.match(await tekst(), /Gehaald!/);
  g.staat.mapsStuk = true; await knop('Volgende dag').click(); await p.getByText('Geen vaste honden op deze dag').waitFor(); await p.getByText('Andere honden').click(); await p.getByRole('checkbox', { name: /^Tokkie/ }).check(); await knop('Maak een voorstel').click(); await p.getByText(/^Klaar om/).waitFor();
  assert.deepEqual(fouten, []);
});
