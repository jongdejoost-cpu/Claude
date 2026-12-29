# De dagplanner installeren

Eén keer doen, op een computer, met het Google-account van degene die de app gaat gebruiken.
Reken op een kwartier. De app en alle gegevens staan daarna in dat account.

**Tip:** open een incognitovenster en log alleen in met dat ene account. Met meer accounts tegelijk raakt Google weleens in de war.

## 1. Maak de spreadsheet

1. Ga naar [sheets.new](https://sheets.new). Er opent een lege spreadsheet.
2. Noem hem linksboven **Dogs&Co. planner**.
3. Kies in het menu **Extensies → Apps Script**. Er opent een nieuw tabblad.

## 2. Plak de code

Je hebt twee bestanden nodig. Klik op de naam en daarna rechts boven de code op het icoontje met de twee vierkantjes (**Copy raw file**). Dan staat alles op je klembord.

- [Code.gs](app/Code.gs)
- [Index.html](app/Index.html)

1. Je ziet een bestand **Code.gs** met een paar regels. Haal alles weg en plak de hele inhoud van [Code.gs](app/Code.gs).
2. Klik naast **Bestanden** op **+** en kies **HTML**. Noem het bestand precies **Index** (met hoofdletter, zonder .html).
3. Haal ook daar alles weg en plak de hele inhoud van [Index.html](app/Index.html).
4. Klik op het diskette-icoon om op te slaan.

## 3. Geef toestemming

1. Kies bovenin, naast **Uitvoeren** en **Foutopsporing**, de functie **installeren** en klik op **Uitvoeren**.
2. Google vraagt om toestemming. Kies het account.
3. Google waarschuwt dat de app niet geverifieerd is. Dat klopt: hij is zelf gemaakt en niet door Google bekeken. Klik op **Geavanceerd**, dan op **Ga naar … (onveilig)** en dan op **Toestaan**.

De app vraagt toegang tot de spreadsheets in dat account. Hij gebruikt alleen deze ene.
In de spreadsheet zie je nu tabbladen zoals Klanten, Honden en Activiteiten.

## 4. Zet de app aan

1. Klik rechtsboven op **Implementeren → Nieuwe implementatie**.
2. Klik op het tandwiel en kies **Web-app**.
3. Vul in:
   - Uitvoeren als: **Ik**
   - Wie heeft toegang: **Alleen ikzelf**
4. Klik op **Implementeren** en kopieer de link van de web-app (eindigt op `/exec`).

## 5. Zet hem op de telefoon

1. Stuur de link naar de telefoon en open hem in **Chrome**, ingelogd met hetzelfde account.
2. Tik op de drie puntjes en kies **Toevoegen aan startscherm**.

## Daarna invullen

1. **Je thuisadres** (knop op het eerste scherm). Hier begint en eindigt de route.
2. **Klanten en honden** bij Beheer. Per hond: vaste dagen, een tijdafspraak (ophalen rond of vóór een tijd, of vóór een tijd weer thuis), met wie hij niet samen kan en of hij eerst naar huis moet.
3. **Adressen van je activiteiten** bij Beheer: de wandelplek van de groepswandeling, de sportschool en de stal.
4. **Instellingen** bij Beheer: klopt het aantal honden per ronde, en de regels voor extra hond en toeslag?

De tarieven van de website en de weekdoelen (2 keer sporten, 1 keer paardrijden) staan er al in.

## Als er iets is

- **"Het bestand kan niet worden geopend":** er zijn meer Google-accounts ingelogd in de browser. Open de link met het juiste account, of in incognito.
- **Oude versie terug:** open de spreadsheet en kies **Bestand → Versiegeschiedenis**.
- **Reservekopie:** kies **Bestand → Een kopie maken**.
- **Nieuwe versie van de app:** plak de nieuwe `Code.gs` én `Index.html`, sla op, voer **installeren** nog een keer uit en kies **Implementeren → Implementaties beheren → potlood → Versie: Nieuwe versie → Implementeren**. De link en de gegevens blijven hetzelfde.
- **Niet doen:** kolommen of tabbladen in de spreadsheet hernoemen of weghalen. Bekijken mag altijd.
