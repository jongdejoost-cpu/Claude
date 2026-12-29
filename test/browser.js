// Opent de app in een echte browser op telefoonformaat, met de nagemaakte Google-omgeving erachter.
const assert = require('node:assert/strict');
const { html } = require('./nepgoogle.js');
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { /* zonder browser worden deze tests overgeslagen */ }
const FOTO = process.env.FOTO;

async function openApp(t, g, tijdstip, breed = 390) {
  const browser = await chromium.launch(), fouten = [], staat = { stuk: false }; t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: breed, height: 800 }, deviceScaleFactor: FOTO ? 2 : 1, hasTouch: true, isMobile: true, locale: 'nl-NL', timezoneId: 'Europe/Amsterdam' });
  await context.exposeFunction('__api', async (n, a) => { await new Promise((r) => setTimeout(r, 30)); if (staat.stuk) throw new Error('storing'); return g.context.api(n, a); });
  await context.addInitScript(() => { window.google = { script: { run: { withSuccessHandler: (ok) => ({ withFailureHandler: (f) => ({ api: (n, a) => { window.__api(n, a).then(ok, f); } }) }) } } }; });
  await context.route('**/*', (r) => r.request().url() === 'https://app.test/' ? r.fulfill({ contentType: 'text/html', body: html() }) : r.abort());
  const p = await context.newPage(); p.setDefaultTimeout(5000);
  p.on('pageerror', (e) => fouten.push(e.message)); await p.clock.setFixedTime(new Date(tijdstip));
  const past = async (n) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'schuift opzij bij ' + n);
  const foto = async (n, heel) => { if (FOTO) { await p.waitForTimeout(700); await p.screenshot({ path: `${FOTO}/${n}.png`, fullPage: !!heel }); } await past(n); };
  const knop = (naam, extra = {}) => p.getByRole('button', { name: naam, ...extra }), tab = (naam) => p.locator('nav').getByRole('button', { name: naam }).click(), tekst = () => p.locator('#app').innerText();
  await p.goto('https://app.test/');
  return { p, fouten, staat, foto, knop, tab, tekst };
}
module.exports = { openApp, zonder: !chromium && 'Playwright ontbreekt' };
