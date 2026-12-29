// Nagemaakte Google-omgeving, zodat app/Code.gs hier echt kan draaien.
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const APP = path.join(__dirname, '..', 'app');

class Blad {
  constructor(naam) { this.naam = naam; this.rijen = []; this.max = 1000; }
  getMaxRows() { return this.max; }
  insertRowsAfter(_, n) { this.max += n; }
  getMaxColumns() { return this.breed || 26; }
  insertColumnsAfter(_, n) { this.breed = this.getMaxColumns() + n; }
  setFrozenRows() {}
  deleteRow(n) { this.rijen.splice(n - 1, 1); }
  getDataRange() { const b = Math.max(1, ...this.rijen.map((r) => r.length)); return { getValues: () => (this.rijen.length ? this.rijen : [['']]).map((r) => Array.from({ length: b }, (_, i) => r[i] ?? '')) }; }
  getRange(r, k, hoog, breed) {
    const bereik = {
      setNumberFormat: () => bereik, setFontWeight: () => bereik,
      setValues: (w) => {
        if (w.length !== hoog || w.some((x) => x.length !== breed)) throw new Error('Afmeting klopt niet');
        if (r + hoog - 1 > this.max) throw new Error('Buiten het blad');
        w.forEach((rij, i) => { const doel = (this.rijen[r - 1 + i] ||= []); rij.forEach((v, j) => { if (typeof v !== 'string') throw new Error('Geen tekst: ' + v); doel[k - 1 + j] = v; }); });
        return bereik;
      }
    };
    return bereik;
  }
}

/** plekken: { adres: [lat, lng] }. Rijtijd is hemelsbreed x 1,3 bij 30 km/u. */
function maakGoogle(plekken = {}) {
  const bladen = {}, cache = {}, teller = { geocode: 0, route: 0 }, staat = { mapsStuk: false };
  const eigenschappen = {};
  const boek = { getSheetByName: (n) => bladen[n] || null, insertSheet: (n) => (bladen[n] = new Blad(n)) };
  const afstand = (a, b) => { const p = plekken[a], q = plekken[b]; return Math.round(Math.hypot((p[0] - q[0]) * 111000, (p[1] - q[1]) * 67600) * 1.3); };
  const context = {
    console, JSON,
    SpreadsheetApp: { getActiveSpreadsheet: () => boek, flush() {} },
    HtmlService: { createHtmlOutputFromFile: (n) => { const o = { bestand: n, setTitle: (x) => { o.titel = x; return o; }, addMetaTag: () => o, setFaviconUrl: (u) => { if (staat.icoonStuk) throw new Error('niet ondersteund'); o.icoon = u; return o; } }; return o; } },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => eigenschappen[k] ?? null, setProperty: (k, v) => { eigenschappen[k] = v; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache[k] ?? null, put: (k, v) => { if (k.length > 250) throw new Error('Sleutel te lang'); cache[k] = v; } }) },
    Utilities: {
      getUuid: () => crypto.randomUUID(), DigestAlgorithm: { MD5: 'md5' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (_, t) => [...crypto.createHash('md5').update(t).digest()], base64Encode: (b) => Buffer.from(b).toString('base64')
    },
    Maps: {
      DirectionFinder: { Mode: { DRIVING: 'driving' } },
      newGeocoder() {
        const g = { setRegion: () => g, setLanguage: () => g, geocode: (adres) => {
          if (staat.mapsStuk) throw new Error('Service invoked too many times'); teller.geocode++;
          const p = plekken[adres]; if (!p) return { status: 'ZERO_RESULTS', results: [] };
          return { status: 'OK', results: [{ formatted_address: adres + ', Nederland', geometry: { location: { lat: p[0], lng: p[1] } } }] };
        } }; return g;
      },
      newDirectionFinder() {
        const punten = []; let eind;
        const d = { setRegion: () => d, setMode: () => d, setOrigin: (a) => { punten.unshift(a); return d; }, setDestination: (a) => { eind = a; return d; }, addWaypoint: (a) => { punten.push(a); return d; }, getDirections: () => {
          if (staat.mapsStuk) throw new Error('Service invoked too many times'); teller.route++;
          const alle = [...punten, eind]; if (alle.length > 25) throw new Error('Te veel stops');
          if (alle.some((a) => !plekken[a])) return { status: 'NOT_FOUND', routes: [] };
          return { status: 'OK', routes: [{ legs: alle.slice(1).map((b, i) => { const m = afstand(alle[i], b); return { duration: { value: Math.round(m / 8.33) }, distance: { value: m } }; }) }] };
        } }; return d;
      }
    }
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(APP, 'Code.gs'), 'utf8'), context);
  return { api: (naam, ...a) => JSON.parse(context.api(naam, JSON.stringify(a))), context, bladen, teller, staat, eigenschappen };
}

const html = () => fs.readFileSync(path.join(APP, 'Index.html'), 'utf8');
const logica = () => vm.runInThisContext(`(()=>{${html().match(/<script id="logica">([\s\S]*?)<\/script>/)[1]};return L;})()`);

const PLEKKEN = {
  'Thuis 1, Zwolle': [52.5168, 6.083], 'Jansstraat 1, Zwolle': [52.525, 6.095], 'Vriesweg 2, Zwolle': [52.53, 6.11], 'Bakkerlaan 3, Zwolle': [52.5, 6.07],
  'Bospad 1, Zwolle': [52.545, 6.13], 'Sportlaan 5, Zwolle': [52.51, 6.09], 'Stalweg 9, Zwolle': [52.49, 6.14]
};
module.exports = { maakGoogle, logica, html, PLEKKEN };
