# AI-chatbots: werkwijze

Status: draait. Prijs: eenmalig € 250 tot € 500, daarna € 49 tot € 99 per maand, inclusief btw, indicatief.

## Wat erbij hoort

Een chat op de website van de klant die alleen antwoordt uit diens goedgekeurde kennisbank. Vragen die de chat niet mag
of kan beantwoorden, gaan met een concept naar een mens. Niet inbegrepen: telefoon, WhatsApp, bestellingen wijzigen of
in systemen van de klant kijken.

## De eerste opdracht

1. Kennismaking: welke tien vragen komen elke week terug, en welke mag een chat nooit zelf beantwoorden?
2. Verwerkersovereenkomst tekenen, met Anthropic als subverwerker (`docs/privacy.md`).
3. De klant levert prijslijst, openingstijden, voorwaarden en oude antwoorden aan. Namen en adressen gaan eruit.
4. Het team maakt kennisbankitems (zie "Kennisbank vullen"). De klant leest elk item na.
5. Eén regel code op de website, daarna twintig proefvragen, waaronder een klacht, een terugbetaling en een vraag
   waarop geen antwoord bestaat.
6. Na een maand: welke vragen gingen naar een mens, en welk item ontbreekt dus?

## Een livegesprek

| Rol | Stap |
| --- | --- |
| Tracker | Registreert het bericht en telt onbeantwoorde vragen. |
| Predictor | Zoekt bronnen in de openbare kennisbank, geeft een zekerheid en zet risicovlaggen: klacht, terugbetaling, juridisch, persoonsgegevens. |
| Commander | Antwoordt alleen bij een passende bron en zonder vlag. Anders draagt hij over en schrijft hij een concept. |
| Mens | Keurt het antwoord per e-mail goed, past het aan of wijst het af. |

Maker en Reflector doen niet mee aan het livegesprek.

## Kennisbank vullen (teamopdracht)

1. **Tracker** maakt een lijst van onderwerpen uit de aangeleverde stukken. Per onderwerp: letterlijke bron, en wat ontbreekt.
2. **Predictor** wijst tegenstrijdigheden aan (twee prijzen voor hetzelfde), verouderde data en onderwerpen die altijd
   naar een mens moeten.
3. **Commander** bepaalt welke items er komen en in welke volgorde. Een onderwerp zonder bron wordt een vraag aan de klant.
4. **Maker** schrijft per onderwerp één item: de vraag zoals een klant die stelt, daaronder het antwoord in hooguit
   vier zinnen. Bedragen en tijden worden letterlijk overgenomen.
5. **Reflector** legt elk item naast de bron. Eén afwijkend getal is genoeg om het terug te sturen.

## Grenzen

- Nooit een bedrag, tijd of termijn noemen die niet in de kennisbank staat.
- Nooit zelf beslissen over geld terug, klachten of juridische vragen.
- Vanaf het eerste bericht zeggen dat de bezoeker met AI praat.
- Geen bijzondere persoonsgegevens opvragen, zoals gezondheid of een burgerservicenummer.

## Controle voor oplevering

- [ ] Elk getal in de kennisbank staat ook in een stuk van de klant.
- [ ] De begroeting noemt dat het een AI-assistent is.
- [ ] Klacht, terugbetaling en onbekende vraag gaan alle drie naar een mens.
- [ ] Toestemmingsvakje en bewaartermijn van 90 dagen kloppen met de privacyverklaring van de klant.
- [ ] De klant heeft elk item gelezen en akkoord gegeven.

## Bronnen (bekeken op 24 december 2026)

- Mensen moeten vanaf het begin van het eerste contact weten dat ze met AI praten, sinds 2 augustus 2026:
  [Europese Commissie, FAQ artikel 50 AI-verordening](https://digital-strategy.ec.europa.eu/en/faqs/transparency-obligations-under-article-50-ai-act).
- Wat in een verwerkersovereenkomst hoort:
  [Autoriteit Persoonsgegevens](https://www.autoriteitpersoonsgegevens.nl/en/themes/basic-gdpr/gdpr-basics/processing-agreement).
- Prijzen en ochtendrapport: `docs/business-model-canvas.md`. Bewaartermijn: `docs/privacy.md`.
