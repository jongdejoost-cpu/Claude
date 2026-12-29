# Dogs&Co. planner

Planning, route en maandoverzicht voor een hondenuitlaatservice, met ruimte voor eigen activiteiten en weekdoelen.
De app draait in het Google-account van de gebruiker: gegevens in een Google-spreadsheet, reistijden via Google Maps. Er is geen server en er zijn geen vaste kosten.

- **Installeren:** zie [INSTALLEREN.md](INSTALLEREN.md)
- `app/Code.gs`: het deel dat bij Google draait (spreadsheet en Google Maps)
- `app/Index.html`: de schermen, met het rekenwerk in `<script id="logica">`
- `test/`: tests met een nagemaakte Google-omgeving. Draaien met `npm test`; de schermtests hebben Playwright nodig en worden anders overgeslagen.

## Hoe het rekent

- **Rondes:** zo min mogelijk groepen, waarbij honden die niet samen kunnen uit elkaar blijven. Zijn er meer rondes nodig, dan komen honden die bij elkaar in de buurt wonen samen.
- **Tijdafspraken:** per hond ophalen rond een tijd (een kwartier speling), ophalen vóór een tijd of weer thuis vóór een tijd. Dat gaat boven de kortste route. Lukt het niet, dan staat er een waarschuwing.
- **Volgorde:** gekozen op geschatte afstand (hemelsbreed). Daarna haalt één vraag aan Google Maps de echte rijtijden op.
- **Reistijd:** tijd van Google plus 20%, in de spits nog 20% extra, naar boven afgerond op 5 minuten. Aan te passen bij Instellingen.
- **Weekoverzicht:** dagen zonder route tonen een schets van de vaste honden. Voor een open weekdoel stelt de app alleen een dag voor als erom gevraagd wordt: de rustigste, liever niet pal naast dezelfde activiteit.
- **Maandoverzicht:** telt alleen wat is afgevinkt, met de prijzen van dat moment. Facturen maken gebeurt in het boekhoudprogramma.
- **Weekdoelen:** een week loopt van maandag tot en met zondag. De lopende week kan een reeks niet breken.
