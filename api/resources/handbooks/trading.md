# Trading: werkwijze

Status: eigen lab, niet te koop. Papier, geen echt geld, geen advies.

## Wat erbij hoort

De papieren desk en het strategielab, op openbare koersen van BTC/EUR en ETH/EUR. Niet inbegrepen: handelen met echt geld,
een account bij een beurs, signalen of tips voor anderen, en opdrachten van klanten.

## Stand van zaken

- Lab, 25 december 2026: 72 tests op candles van 1 uur, 4 uur en 1 dag. Allemaal geen bewijs. Bij 69 waren er te weinig
  trades om te oordelen, bij 3 viel nul binnen de marge.
- Op candles van 5 minuten verloren alle 24 tests. Gemiddeld 0,53% per trade, terwijl een aan- en verkoop samen ongeveer
  0,55% kost.
- De Entry-regel van de desk verdient zijn kosten dus niet terug. Voor kosten komt hij rond nul uit.
- Geen bewijs is iets anders dan bewezen dat het nooit werkt. Met 5 tot 30 trades valt alleen een heel groot voordeel op.

## Zo werkt het lab

1. **Tracker** haalt candles op en meldt gaten in de reeks.
2. **Commander** gebruikt een vast plan: welke regels, periodes en kosten. Na een tegenvaller verandert dat niet.
3. **Maker** speelt elke regel na. Instellingen kiezen op 240 candles, handelen op de 60 daarna. Alleen die ongeziene
   candles tellen. Een signaal wordt pas uitgevoerd op de volgende openingskoers.
4. **Predictor** berekent de gemiddelde trade met een marge van 90%.
5. **Reflector** zoekt fouten die een test te mooi maken en geeft het oordeel volgens vaste grenzen.

Elke dag om 00:20 UTC draait het lab opnieuw als de desk aanstaat.

## Oordeel

| Oordeel | Wanneer |
| --- | --- |
| Geen bewijs | Minder dan 30 ongeziene trades, of nul ligt binnen de marge |
| Zwak bewijs | Boven nul, maar niet na correctie voor het aantal pogingen, of niet beter dan vasthouden |
| Tot nu toe sterk bewijs | Boven nul na correctie, beter dan vasthouden, en in beide helften positief |

Zwak bewijs kan geluk zijn. Zonder kosten kreeg ongeveer 5% van de toevallige reeksen met 30 of meer trades dat oordeel.

## Zo werkt de desk

- Begint met € 10.000 papier. Kosten: 0,25% per kant en 0,05% verschil tussen bied- en laatprijs.
- **Entry**, **Scalper** en **Hedge** openen posities, **Exit** sluit ze. **Risk** kijkt eerst en heeft een veto. **News**
  meldt of de markt luid is. Risk en News kunnen niet uit.
- Hooguit 1% van het papieren geld op het spel per trade, en hooguit de helft in posities. Een Hedge mag daar overheen.
- Bij 3% verlies op een dag stopt de desk met nieuwe posities. Stops en sluiten gaan door.
- Na een koerssprong opent de desk 30 minuten niets. In het onderzoek van 24 december haalde geen enkele versoepeling de
  grens die vooraf was gesteld. Deze stap is toch gezet om de desk te zien werken; met nepgeld kan dat.

## Grenzen

- Nooit echt geld, een beurssleutel of een opdracht aan een beurs. Er is geen code die dat kan.
- Nooit advies, een koersdoel of een voorspelling, ook niet als grap in een bericht.
- Cijfers alleen met kosten, aantal trades, marge en de zin "Papier, geen echt geld, geen advies".
- De desk opnieuw laten beginnen wist geen trades. Oude resultaten blijven staan.

## Controle voordat we iets laten zien

- [ ] Periode, markt en candle staan erbij.
- [ ] Kosten zijn afgetrokken en het aantal trades staat ernaast.
- [ ] Vergeleken met kopen en vasthouden over dezelfde periode.
- [ ] Het oordeel van het lab staat erbij, ook als het tegenvalt.
- [ ] Bij oude koersen staat de waarschuwing dat een verlies verborgen kan zijn.

## Open vraag

Moet Entry een kostendrempel krijgen, zoals Scalper die heeft: alleen handelen als de verwachte beweging een aantal keer
groter is dan de kosten? Eerst testen, daarna pas aanpassen.

## Beperkingen

- Eén beurs, twee munten die vaak samen bewegen, en een periode met vooral dalende prijzen.
- Short is gesimuleerd en betaalt geen financieringskosten, dus die uitkomsten zijn te gunstig.
- De regels zijn gekozen door mensen die al wisten hoe de markt was gelopen. Geen correctie haalt dat weg.

## Bronnen (bekeken op 26 december 2026)

- Eigen onderzoek: `docs/strategy-lab.md` (25 december 2026) en `docs/trading-rule-study.md` (24 december 2026).
- Koersen: openbare candles en trades van Kraken, zonder account.
