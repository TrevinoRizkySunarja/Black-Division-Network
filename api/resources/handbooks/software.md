# Software en apps: werkwijze

Status: nieuw, eerste opdrachten. Prijs na kennismaking.

## Wat erbij hoort

Eén klein hulpmiddel dat één terugkerende taak overneemt: een website, webapp of app voor telefoon. De eerste versie is
klein genoeg om in een week te proberen. Niet inbegrepen: kassasystemen, betaalverkeer dat wij zelf verwerken, medische
toepassingen en alles waarbij een fout iemand kan verwonden.

## De eerste opdracht

1. Meekijken hoe de taak nu gaat, met het echte schriftje of de echte spreadsheet.
2. Eén pagina: gebruiker, stappen, gegevens, wat in versie 1 zit en wat later komt. De klant tekent die pagina af.
3. Klikbaar ontwerp, geprobeerd door iemand die de taak doet.
4. Bouwen in stukken op een testadres met verzonnen gegevens.
5. Testlijst naspelen, akkoord, back-up, live. Terugweg staat klaar.

Wie wat doet: het team schrijft ontwerp, gegevensmodel, code en tests als concept. Een mens draait de code, bekijkt haar,
test op een telefoon en zet haar live. Het team kan zelf niets uitvoeren en mag nooit schrijven dat een test is geslaagd.

## Zo werkt het team

Een opdracht past in 4.000 tekens. Langere stukken komen vooraf in de kennisbank.

1. **Tracker** beschrijft gebruiker, aanleiding, stappen en uitzonderingen. Levert een lijst "bekend" en een lijst
   "ontbreekt". Stopt als onduidelijk is wie de app gebruikt.
2. **Predictor** noemt per onderdeel het risico (gegevens, misbruik, onbegrip, tijd) met laag, midden of hoog en één zin
   waarom. Wijst aan welk onderdeel eerst getest moet worden.
3. **Commander** kiest wat in versie 1 zit. Regel: haalt de gebruiker zijn taak niet zonder dit onderdeel? Dan erin.
   Anders op de lijst voor later. Legt vast welke gegevens worden bewaard, hoe lang en wie ze ziet.
4. **Maker** levert per stuk: schermtekst, gegevens, code en testgevallen. Elk testgeval heeft een beginsituatie, een
   handeling en een verwachte uitkomst.
5. **Reflector** loopt na: lege invoer, dubbele klik, geen verbinding, verkeerde rol, lang woord, klein scherm. Schrijft
   "nog niet uitgevoerd" bij elke test die een mens moet doen.

## Grenzen

- Geen klantgegevens in opdrachten, voorbeelden of testomgevingen.
- Geen wachtwoorden of sleutels in code of tekst. De klant bewaart die zelf.
- Alleen gegevens opslaan die de taak nodig heeft.
- Geen belofte over foutloosheid, vindbaarheid of toelating in een appwinkel.

## Controle voor oplevering

- [ ] Elke test is door een mens uitgevoerd, met datum en apparaat.
- [ ] Alles is te bedienen met alleen een toetsenbord, tekst heeft genoeg contrast.
- [ ] Rechten getest met een tweede account.
- [ ] Back-up gemaakt en één keer teruggezet.
- [ ] Verwerkersovereenkomst getekend als wij de gegevens hosten.
- [ ] Licenties van gebruikte pakketten staan in de overdracht.

## Bronnen (bekeken op 24 december 2026)

- Toegankelijkheidsregels gelden bij consumentendiensten voor bedrijven met meer dan 10 mensen in dienst of meer dan
  € 2 miljoen omzet: [Ondernemersplein](https://ondernemersplein.overheid.nl/wetten-en-regels/regels-voor-digitale-toegankelijkheid/).
  Wij houden dezelfde punten aan voor kleinere bedrijven.
- Toezicht op webwinkels sinds 28 juni 2025:
  [ACM](https://www.acm.nl/nl/publicaties/acm-roept-bedrijven-op-zich-voor-te-bereiden-op-regels-toegankelijkheid-websites-en-apps).

Nog vastleggen in het voorstel: van wie de code is na betaling, en wat onderhoud kost.
