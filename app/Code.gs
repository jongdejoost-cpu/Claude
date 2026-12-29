/**
 * Dagplanner voor een hondenuitlaatservice.
 *
 * Dit is het deel dat bij Google draait. Het bewaart alles in de spreadsheet
 * waar dit script bij hoort en vraagt reistijden op bij Google Maps.
 * Het scherm staat in Index.html.
 */

// Eén tabblad per tabel. Soort: t = tekst, n = getal, b = ja/nee, l = lijst.
var TABELLEN = {
  Klanten: { id: 't', naam: 't', adres: 't', telefoon: 't', km: 'n', notitie: 't', actief: 'b' },
  Honden: { id: 't', klantId: 't', naam: 't', activiteitId: 't', vasteDagen: 'l', nietMet: 'l', eerstNaarHuis: 'b', nietInGroep: 'b', tijdSoort: 't', tijd: 't', notitie: 't', actief: 'b' },
  Activiteiten: { id: 't', naam: 't', soort: 't', minuten: 'n', prijs: 'n', adres: 't', vasteDagen: 'l', doelen: 'l', actief: 'b' },
  Instellingen: { id: 't', waarde: 't' },
  Dagen: { id: 't', plan: 't' },
  Wandelingen: {
    id: 't', datum: 't', blokId: 't', klantId: 't', klant: 't', hondId: 't', hond: 't', activiteitId: 't', product: 't',
    status: 't', rekenen: 'b', gepland: 'n', minuten: 'n', regel: 't', prijs: 'n', toeslag: 'n', km: 'n', reiskosten: 'n', notitie: 't'
  },
  Gefactureerd: { id: 't', op: 't', bedrag: 'n' }
};

var ICOON = 'https://primary.jwwb.nl/public/l/c/h/temp-xnphoipykpxvetminelm/image-high-e8h34i.png' +
  '?enable-io=true&crop=652%2C652%2Cx600%2Cy245%2Csafe&width=192&height=192&type=.png';

// Ophogen als er kolommen bij komen; bestaande spreadsheets worden dan vanzelf aangevuld.
var VERSIE = '2';

// Tarieven zoals ze op de website staan; het laatste getal is het doel per week. Alles is in de app aan te passen.
var START_ACTIVITEITEN = [
  ['groep', 'Groepswandeling', 'groep', 60, 25.25],
  ['ind30', 'Individueel 30 min', 'individueel', 30, 30],
  ['ind45', 'Individueel 45 min', 'individueel', 45, 36],
  ['ind60', 'Individueel 60 min', 'individueel', 60, 41.5],
  ['kort15', 'Kort pups/senioren 15 min', 'individueel', 15, 19],
  ['sporten', 'Sporten', 'prive', 60, 0, 2],
  ['paarden', 'Paarden verzorgen', 'prive', 45, 0],
  ['paardrijden', 'Paardrijden', 'prive', 60, 0, 1]
];
var START_INSTELLINGEN = {
  thuisadres: '', start: '09:00', marge: '20', spits: '20', stopMinuten: '5', maxHonden: '5',
  extraHond: '13', extraBijGroep: 'ja', toeslag: '15.5', toeslagPer: 'klant', kmPrijs: '0.3'
};

function doGet() {
  var pagina = HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Dogs&Co. planner')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  // Het logo van de website als icoon. Weigert Google het plaatje, dan werkt de app gewoon zonder.
  try { pagina.setFaviconUrl(ICOON); } catch (e) { console.warn('Icoon niet gelukt: ' + e); }
  return pagina;
}

/** Eén keer uitvoeren na het plakken: maakt de tabbladen en vraagt om toestemming. */
function installeren() {
  zorgVoorTabellen_();
  Maps.newGeocoder().setRegion('nl').geocode('Zwolle');
  return 'Klaar. Ga verder met Implementeren.';
}

/** Alles wat het scherm vraagt komt hier binnen. Gaat heen en weer als JSON-tekst. */
function api(naam, argumenten) {
  var functies = {
    laadAlles: laadAlles_, bewaar: bewaar_, bewaarHond: bewaarHond_, bewaarInstellingen: bewaarInstellingen_,
    laadDag: laadDag_, laadDagen: laadDagen_, bewaarDag: bewaarDag_, laadMomenten: laadMomenten_, vinkAf: vinkAf_, maakOngedaan: maakOngedaan_,
    laadMaand: laadMaand_, zetGefactureerd: zetGefactureerd_,
    zoekAdressen: zoekAdressen_, route: route_
  };
  if (!Object.prototype.hasOwnProperty.call(functies, naam)) throw new Error('Onbekende opdracht: ' + naam);
  var resultaat = functies[naam].apply(null, JSON.parse(argumenten || '[]'));
  return JSON.stringify(resultaat === undefined ? null : resultaat);
}

// ---------- Spreadsheet ----------

function zorgVoorTabellen_() {
  var boek = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABELLEN).forEach(function (naam) {
    var blad = boek.getSheetByName(naam);
    var kolommen = Object.keys(TABELLEN[naam]);
    if (blad) {
      var kop = blad.getDataRange().getValues()[0].map(String).filter(String);
      var extra = kolommen.filter(function (k) { return kop.indexOf(k) < 0; });
      if (extra.length) {
        if (kop.length + extra.length > blad.getMaxColumns()) blad.insertColumnsAfter(blad.getMaxColumns(), extra.length);
        blad.getRange(1, kop.length + 1, blad.getMaxRows(), extra.length).setNumberFormat('@');
        blad.getRange(1, kop.length + 1, 1, extra.length).setValues([extra]).setFontWeight('bold');
      }
      return;
    }
    blad = boek.insertSheet(naam);
    // Tekstopmaak, anders maakt Google van "2027-01-07" en "09:00" een datum.
    blad.getRange(1, 1, blad.getMaxRows(), kolommen.length).setNumberFormat('@');
    blad.getRange(1, 1, 1, kolommen.length).setValues([kolommen]).setFontWeight('bold');
    blad.setFrozenRows(1);
    if (naam === 'Activiteiten') {
      schrijf_(naam, START_ACTIVITEITEN.map(function (a) {
        return { id: a[0], naam: a[1], soort: a[2], minuten: a[3], prijs: a[4], adres: '', vasteDagen: [], doelen: a[5] ? ['2000-01-03=' + a[5]] : [], actief: true };
      }));
    }
    if (naam === 'Instellingen') {
      schrijf_(naam, Object.keys(START_INSTELLINGEN).map(function (k) { return { id: k, waarde: START_INSTELLINGEN[k] }; }));
    }
  });
}

function blad_(naam) {
  var blad = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(naam);
  if (!blad) { zorgVoorTabellen_(); blad = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(naam); }
  return blad;
}

function naarCel_(soort, waarde) {
  if (waarde === null || waarde === undefined) return '';
  if (soort === 'b') return waarde ? 'ja' : 'nee';
  if (soort === 'l') return (waarde || []).join(',');
  if (soort === 'n') return waarde === '' ? '' : String(waarde);
  // Een tekst die met = begint zou een formule worden.
  return String(waarde).replace(/^=/, ' =');
}

function uitCel_(soort, cel) {
  var tekst = String(cel === null || cel === undefined ? '' : cel).trim();
  if (soort === 'b') return tekst === 'ja' || tekst === 'true';
  if (soort === 'l') return tekst ? tekst.split(',').map(function (x) { return x.trim(); }).filter(String) : [];
  if (soort === 'n') { var getal = Number(tekst.replace(',', '.')); return tekst === '' || isNaN(getal) ? 0 : getal; }
  return tekst;
}

function lees_(naam) {
  var waarden = blad_(naam).getDataRange().getValues();
  var kop = waarden[0].map(String);
  var schema = TABELLEN[naam];
  return waarden.slice(1).filter(function (rij) { return String(rij[kop.indexOf('id')]).trim() !== ''; }).map(function (rij) {
    var object = {};
    Object.keys(schema).forEach(function (kolom) { object[kolom] = uitCel_(schema[kolom], rij[kop.indexOf(kolom)]); });
    return object;
  });
}

/** Voegt toe of overschrijft op id. */
function schrijf_(naam, objecten) {
  if (!objecten.length) return;
  var blad = blad_(naam);
  var schema = TABELLEN[naam];
  var waarden = blad.getDataRange().getValues();
  var kop = waarden[0].map(String);
  var ids = waarden.map(function (rij) { return String(rij[kop.indexOf('id')]).trim(); });
  objecten.forEach(function (object) {
    var rij = kop.map(function (kolom) { return schema[kolom] ? naarCel_(schema[kolom], object[kolom]) : ''; });
    var plek = ids.indexOf(object.id);
    if (plek < 1) { plek = ids.length; ids.push(object.id); }
    if (plek + 1 > blad.getMaxRows()) blad.insertRowsAfter(blad.getMaxRows(), 100);
    blad.getRange(plek + 1, 1, 1, kop.length).setNumberFormat('@').setValues([rij]);
  });
}

function verwijder_(naam, magWeg) {
  var blad = blad_(naam);
  var alles = lees_(naam);
  var kop = blad.getDataRange().getValues();
  var kolom = kop[0].map(String).indexOf('id');
  var weg = {};
  alles.filter(magWeg).forEach(function (o) { weg[o.id] = true; });
  for (var i = kop.length - 1; i >= 1; i--) if (weg[String(kop[i][kolom]).trim()]) blad.deleteRow(i + 1);
}

function opSlot_(werk) {
  var slot = LockService.getScriptLock();
  slot.waitLock(20000);
  try { return werk(); } finally { SpreadsheetApp.flush(); slot.releaseLock(); }
}

function nieuwId_(voorvoegsel) { return voorvoegsel + Utilities.getUuid().replace(/-/g, '').slice(0, 10); }

// ---------- Klanten, honden, activiteiten, instellingen ----------

function laadAlles_() {
  var eigenschappen = PropertiesService.getScriptProperties();
  if (eigenschappen.getProperty('versie') !== VERSIE) {
    opSlot_(zorgVoorTabellen_);
    eigenschappen.setProperty('versie', VERSIE);
  }
  var instellingen = {};
  Object.keys(START_INSTELLINGEN).forEach(function (k) { instellingen[k] = START_INSTELLINGEN[k]; });
  lees_('Instellingen').forEach(function (r) { instellingen[r.id] = r.waarde; });
  return { klanten: lees_('Klanten'), honden: lees_('Honden'), activiteiten: lees_('Activiteiten'), instellingen: instellingen };
}

function bewaar_(tabel, object) {
  if (tabel !== 'Klanten' && tabel !== 'Activiteiten') throw new Error('Onbekende tabel: ' + tabel);
  return opSlot_(function () {
    if (!object.id) object.id = nieuwId_(tabel === 'Klanten' ? 'k' : 'a');
    schrijf_(tabel, [object]);
    return object;
  });
}

/** "Kan niet samen met" geldt altijd twee kanten op, dus de andere hond wordt bijgewerkt. */
function bewaarHond_(hond) {
  return opSlot_(function () {
    if (!hond.id) hond.id = nieuwId_('h');
    var anderen = lees_('Honden').filter(function (h) {
      if (h.id === hond.id) return false;
      var staat = h.nietMet.indexOf(hond.id) >= 0, moet = hond.nietMet.indexOf(h.id) >= 0;
      if (staat === moet) return false;
      h.nietMet = moet ? h.nietMet.concat(hond.id) : h.nietMet.filter(function (x) { return x !== hond.id; });
      return true;
    });
    schrijf_('Honden', [hond].concat(anderen));
    return lees_('Honden');
  });
}

function bewaarInstellingen_(instellingen) {
  return opSlot_(function () {
    schrijf_('Instellingen', Object.keys(START_INSTELLINGEN).filter(function (k) { return k in instellingen; })
      .map(function (k) { return { id: k, waarde: instellingen[k] }; }));
    return laadAlles_().instellingen;
  });
}

// ---------- Dagen en wandelingen ----------

function laadDag_(datum) {
  var dag = lees_('Dagen').filter(function (d) { return d.id === datum; })[0];
  return {
    plan: dag && dag.plan ? JSON.parse(dag.plan) : null,
    wandelingen: lees_('Wandelingen').filter(function (w) { return w.datum === datum; })
  };
}

/** Alle opgegeven dagen in één keer, voor het weekoverzicht. */
function laadDagen_(datums) {
  var uit = {};
  datums.forEach(function (d) { uit[d] = { plan: null, wandelingen: [] }; });
  lees_('Dagen').forEach(function (d) { if (uit[d.id] && d.plan) uit[d.id].plan = JSON.parse(d.plan); });
  lees_('Wandelingen').forEach(function (w) { if (uit[w.datum]) uit[w.datum].wandelingen.push(w); });
  return uit;
}

function bewaarDag_(datum, plan) {
  return opSlot_(function () { schrijf_('Dagen', [{ id: datum, plan: plan ? JSON.stringify(plan) : '' }]); });
}

/** Wanneer er iets voor zichzelf gepland of gedaan is, voor de weekdoelen. */
function laadMomenten_() {
  var momenten = [];
  lees_('Dagen').forEach(function (d) {
    if (!d.plan) return;
    JSON.parse(d.plan).blokken.forEach(function (b) {
      if (b.type === 'prive') momenten.push({ datum: d.id, activiteitId: b.activiteitId, gedaan: !!b.gedaan });
    });
  });
  return momenten;
}

/** Eerst schrijven, dan pas oude regels weghalen: zo raakt er bij een storing niets kwijt. */
function vinkAf_(datum, blokId, regels) {
  return opSlot_(function () {
    var nieuw = {};
    regels.forEach(function (r) { r.id = datum + '|' + blokId + '|' + r.hondId; r.datum = datum; r.blokId = blokId; nieuw[r.id] = true; });
    schrijf_('Wandelingen', regels);
    verwijder_('Wandelingen', function (w) { return w.datum === datum && w.blokId === blokId && !nieuw[w.id]; });
    return laadDag_(datum).wandelingen;
  });
}

function maakOngedaan_(datum, blokId) {
  return opSlot_(function () {
    verwijder_('Wandelingen', function (w) { return w.datum === datum && w.blokId === blokId; });
    return laadDag_(datum).wandelingen;
  });
}

function laadMaand_(maand) {
  var wandelingen = lees_('Wandelingen').filter(function (w) { return w.datum.slice(0, 7) === maand; });
  var klaar = {};
  wandelingen.forEach(function (w) { klaar[w.datum + '|' + w.blokId] = true; });
  var open = [];
  lees_('Dagen').filter(function (d) { return d.id.slice(0, 7) === maand && d.plan; }).forEach(function (d) {
    JSON.parse(d.plan).blokken.forEach(function (b) {
      if (b.type === 'ronde' && !klaar[d.id + '|' + b.id]) open.push({ datum: d.id, naam: b.naam });
    });
  });
  var gefactureerd = {};
  lees_('Gefactureerd').forEach(function (g) {
    if (g.id.slice(0, 7) === maand) gefactureerd[g.id.slice(8)] = { op: g.op, bedrag: g.bedrag };
  });
  return { wandelingen: wandelingen, open: open, gefactureerd: gefactureerd };
}

function zetGefactureerd_(maand, klantId, op, bedrag) {
  return opSlot_(function () {
    var id = maand + '|' + klantId;
    if (op) schrijf_('Gefactureerd', [{ id: id, op: op, bedrag: bedrag }]);
    else verwijder_('Gefactureerd', function (g) { return g.id === id; });
  });
}

// ---------- Google Maps ----------

var ZES_UUR = 21600;

function sleutel_(soort, tekst) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, tekst.toLowerCase(), Utilities.Charset.UTF_8);
  return soort + Utilities.base64Encode(bytes);
}

/** Geeft per adres de plek op de kaart, of null als Google het adres niet kent. */
function zoekAdressen_(adressen) {
  var cache = CacheService.getScriptCache();
  var uit = {};
  adressen.forEach(function (adres) {
    var sleutel = sleutel_('g', adres);
    var bekend = cache.get(sleutel);
    if (bekend) { uit[adres] = JSON.parse(bekend); return; }
    var antwoord = Maps.newGeocoder().setRegion('nl').setLanguage('nl').geocode(adres);
    if (antwoord.status !== 'OK' || !antwoord.results.length) { uit[adres] = null; return; }
    var beste = antwoord.results[0];
    uit[adres] = { lat: beste.geometry.location.lat, lng: beste.geometry.location.lng, gevonden: beste.formatted_address, precies: !beste.partial_match };
    cache.put(sleutel, JSON.stringify(uit[adres]), ZES_UUR);
  });
  return uit;
}

/**
 * Rijtijden tussen opeenvolgende adressen, in één vraag aan Google per 24 stops.
 * Geeft [{ s: seconden, m: meters }], of null voor een stuk dat niet lukte.
 */
function route_(adressen) {
  var cache = CacheService.getScriptCache();
  var benen = [];
  var compleet = true;
  for (var i = 0; i + 1 < adressen.length; i++) {
    var bekend = cache.get(sleutel_('r', adressen[i] + '>' + adressen[i + 1]));
    benen.push(bekend ? JSON.parse(bekend) : null);
    if (!bekend) compleet = false;
  }
  if (compleet) return benen;
  for (var start = 0; start + 1 < adressen.length; start += 23) {
    var deel = adressen.slice(start, start + 24);
    var vraag = Maps.newDirectionFinder().setRegion('nl').setMode(Maps.DirectionFinder.Mode.DRIVING)
      .setOrigin(deel[0]).setDestination(deel[deel.length - 1]);
    deel.slice(1, -1).forEach(function (adres) { vraag.addWaypoint(adres); });
    var antwoord = vraag.getDirections();
    if (antwoord.status !== 'OK' || !antwoord.routes || !antwoord.routes.length) continue;
    antwoord.routes[0].legs.forEach(function (been, n) {
      benen[start + n] = { s: been.duration.value, m: been.distance.value };
      cache.put(sleutel_('r', deel[n] + '>' + deel[n + 1]), JSON.stringify(benen[start + n]), ZES_UUR);
    });
  }
  return benen;
}
