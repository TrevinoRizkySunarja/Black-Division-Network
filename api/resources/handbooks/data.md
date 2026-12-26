# Data-analyse en data science: werkwijze

Status: nieuw, eerste opdrachten. Prijs na kennismaking.

## Wat erbij hoort

Eén beslissing, beantwoord met cijfers van de klant: schone tabel, rekenblad, grafieken en een antwoord op één pagina. Een
verwachting alleen als er genoeg geschiedenis is. Niet inbegrepen: beoordelen van personeel of klanten, kredietscores,
gezondheidsgegevens en systemen die automatisch beslissen.

## De eerste opdracht

1. De beslissing opschrijven, met de grens die ja van nee scheidt. Dit gebeurt voordat iemand de cijfers bekijkt.
2. De klant exporteert de gegevens zonder namen, adressen en e-mailadressen.
3. Een mens maakt de tabel schoon en rekent, in een rekenblad of script.
4. De berekende tabellen gaan met de vraag naar het team.
5. Het team schrijft uitleg, twijfels en advies. Een mens vergelijkt elk getal met het rekenblad.

Het team kan geen code uitvoeren. Getallen komen altijd uit stap 3. Een getal in het resultaat dat niet in de aangeleverde
tabel staat, is een fout.

## Zo werkt het team

1. **Tracker** beschrijft kolommen, periode, aantal regels, gaten en bijzondere dagen. Meldt of de gegevens de vraag wel meten.
2. **Predictor** noemt minstens twee andere verklaringen en wat je zou moeten zien als die klopten. Geeft aan hoe breed de
   uitkomsten liggen.
3. **Commander** legt vraag, methode, grens en grafieken vast. Kiest de eenvoudigste methode die de vraag beantwoordt.
4. **Maker** schrijft in deze volgorde: antwoord, getallen, onzekerheid, wat we niet weten, volgende stap.
5. **Reflector** controleert drie getallen tegen de tabel, zoekt woorden als "door" en "zorgt voor" waar alleen samenhang is
   gemeten, en keurt een advies af dat verder gaat dan de cijfers.

## Rekenafspraken

- Naast een gemiddelde altijd de spreiding of laagste en hoogste waarde.
- Minder dan 8 vergelijkbare weken: beschrijven, niet voorspellen. Een jaarpatroon vraagt minstens twee jaar. Dit zijn onze
  eigen ondergrenzen.
- Een verwachting testen we op weken die al voorbij zijn en niet zijn gebruikt om haar te maken. De gemiddelde misser
  staat in het antwoord, naast die van een simpele regel ("zelfde als vorige week").
- Weggelaten regels staan met reden op een lijst.

## Grenzen

- Een klantnummer zonder naam is meestal nog een persoonsgegeven. De AVG blijft dan gelden.
- Hebben we toch persoonsgegevens nodig, dan eerst een verwerkersovereenkomst en alleen de kolommen die nodig zijn.
- Groepen kleiner dan 5 personen tonen we niet apart.
- Geen oorzaak beweren zonder proef.

## Controle voor oplevering

- [ ] Vraag en grens hebben een datum van voor de berekening.
- [ ] Elk getal in de tekst staat in het rekenblad.
- [ ] Assen beginnen op nul bij staven en eenheden staan erbij.
- [ ] "Onbekend" is ingevuld.
- [ ] Een tweede persoon of de klant heeft één uitkomst nagerekend.

## Bronnen (bekeken op 24 december 2026)

- Gepseudonimiseerde gegevens vallen onder de AVG, echt anonieme niet:
  [Autoriteit Persoonsgegevens](https://www.autoriteitpersoonsgegevens.nl/en/themes/security/security-of-personal-data/data-pseudonymisation).
- Inhoud verwerkersovereenkomst: [Autoriteit Persoonsgegevens](https://www.autoriteitpersoonsgegevens.nl/en/themes/basic-gdpr/gdpr-basics/processing-agreement).
