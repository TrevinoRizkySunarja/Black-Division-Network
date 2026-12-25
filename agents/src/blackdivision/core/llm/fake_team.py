"""What the offline model answers in a team run: a complete example per department, so the whole round can be
tried without a key. Every text says that it is an example. The first lines of the prompt (written by our own
code, before any data) say which role and department are asked; nothing inside the assignment can change that.
"""

import json
import re

MARK = "> **Voorbeeld van het offline testmodel.** Zonder API-sleutel schrijft er geen echt taalmodel mee."
SHORT_BRIEF = 60  # characters; a shorter assignment makes the example Reflector ask for one revision

_HEAD = re.compile(r"\AROL: (\w+)\nAFDELING: (\w+)\nRONDE: (\d)\n")
_BRIEF = re.compile(r"<opdracht>\nTitel: (.*?)\n\n(.*?)\n</opdracht>", re.S)

# department: (what the Maker delivers, one line for the plan, the risk the Predictor names, the example)
EXAMPLES: dict[str, tuple[str, str, str, str]] = {
    "chatbots": ("een set antwoorden en regels voor de chatbot", "eerst de vragen die het vaakst terugkomen, daarna de overdracht aan een mens",
                 "de bot geeft een antwoord dat niet in de kennisbank staat", """## Vragen en antwoorden
**Wanneer zijn jullie open?**
Onze openingstijden zijn [openingstijden invullen]. Op feestdagen kan dat anders zijn.

**Wat kost het?**
Dat hangt af van wat je nodig hebt. Laat je naam en vraag achter, dan krijg je een prijs van een medewerker.

**Kan ik een afspraak verzetten?**
Ja. Geef je naam en de datum van je afspraak door, dan regelt een medewerker het.

## Naar een medewerker
- De bezoeker vraagt om een mens, heeft een klacht of wil geld terug.
- Het antwoord staat niet in de kennisbank.

## Testvragen
1. Een vraag met een spelfout.
2. Een vraag over iets wat jullie niet doen.
3. Een boos bericht."""),
    "software": ("een bouwplan voor een eerste versie", "een kleine eerste versie die iemand echt kan gebruiken, daarna pas extra's",
                 "de eerste versie wordt te groot omdat niet vaststaat wat erbuiten valt", """## Wat het doet
Een gebruiker logt in, ziet een lijst met zijn eigen gegevens en kan er een toevoegen of aanpassen.

## Schermen
1. **Inloggen**: e-mailadres en wachtwoord, met een link voor een vergeten wachtwoord.
2. **Overzicht**: de lijst, met zoeken en een lege staat die uitlegt wat je kunt doen.
3. **Detail**: bekijken, aanpassen en archiveren.

## Gegevens
Gebruiker (naam, e-mailadres) en item (titel, omschrijving, status, eigenaar).

## Klaar als
- Iemand kan zonder uitleg een item toevoegen en terugvinden.
- Een gebruiker ziet nooit gegevens van een ander.
- Het werkt op een telefoon en met alleen het toetsenbord.

## Niet in deze versie
Betalingen, koppelingen met andere systemen en meldingen."""),
    "growth": ("een onderzoeksopzet met een concept voor het eerste bericht", "één doelgroep en één boodschap, zodat je kunt zien of het werkt",
               "de doelgroep is te breed, waardoor de boodschap niemand aanspreekt", """## Doelgroep
Kleine dienstverleners die elke dag dezelfde vragen krijgen. Waarom juist zij: [bron of eigen ervaring invullen].

## Wat we willen weten
1. Welke vraag kost ze de meeste tijd?
2. Wat hebben ze al geprobeerd?
3. Wie beslist er over een oplossing?

## Conceptbericht
Hallo [naam],

Ik zag op jullie site dat klanten vooral bellen met vragen. Klopt het dat dat veel tijd kost? Ik ben benieuwd hoe jullie dat nu oplossen.

Groet,
[afzender]

## Hoe we meten
Tel per week de verstuurde berichten, de reacties en de gesprekken. Beslis vooraf bij welke uitkomst je stopt.

Er is niemand benaderd. Versturen doe je zelf, na controle."""),
    "admin": ("een werkwijze voor de administratie", "alles op één plek binnen, dan benoemen, dan controleren",
              "stukken raken dubbel of onder de verkeerde naam in het archief", """## Werkwijze
1. **Binnen**: elk stuk komt in één map "Te verwerken".
2. **Benoemen**: jaar-maand-dag, afzender, soort. Bijvoorbeeld `2026-01-31 leverancier factuur`.
3. **Controleren**: klopt de afzender, het bedrag en de datum met de bestelling?
4. **Opbergen**: in de map van dat jaar en die soort.
5. **Vragen**: wat niet klopt, gaat op de vragenlijst en blijft in "Te verwerken".

## Wekelijkse controle
- [ ] De map "Te verwerken" is leeg of elk stuk staat op de vragenlijst.
- [ ] Er staan geen twee stukken met dezelfde afzender, datum en hetzelfde bedrag.
- [ ] Openstaande vragen zijn gesteld.

## Voor de boekhouder
Vragen over btw, aftrek of aangifte horen bij de boekhouder. Dit is geen belastingadvies."""),
    "ads": ("een advertentieset in concept", "één belofte die we kunnen waarmaken, in drie versies om te vergelijken",
            "een claim die we niet kunnen bewijzen", """## Boodschap
Klanten krijgen antwoord, ook als jij aan het werk bent.

## Versie A: herkenning
**Kop:** Weer een gemiste oproep?
**Tekst:** Jij staat bij een klant. Je telefoon gaat. Laat de eerste vragen beantwoorden, dan bel jij terug als het uitkomt.
**Knop:** Bekijk hoe het werkt

## Versie B: rust
**Kop:** Werk door. De vraag wordt beantwoord.
**Tekst:** Een chatbot met jouw eigen antwoorden. Weet hij het niet, dan krijg jij het bericht.
**Knop:** Probeer een voorbeeld

## Versie C: vraag
**Kop:** Welke vraag krijg jij elke dag?
**Tekst:** Schrijf hem een keer op. Daarna hoef je hem niet meer te typen.
**Knop:** Begin met één vraag

## Beeld
Een werkbank met een telefoon die oplicht. Geen herkenbare mensen. Maak je het beeld met AI, label het dan waar het platform dat vraagt."""),
    "faceless": ("een script voor een korte video zonder gezicht", "één idee per video, met de kern in de eerste zin",
                 "de kijker haakt af voordat de kern komt", """## Script
| Beeld | Stem |
| --- | --- |
| Een inbox die volloopt, van dichtbij | Dezelfde vraag. Alweer. |
| Een hand typt hetzelfde antwoord nog een keer | Je typt het antwoord dat je gisteren ook typte. |
| Het antwoord wordt één kaartje op tafel | Schrijf het één keer goed op. |
| Het kaartje schuift vanzelf naar elke vraag | En laat het daarna het werk doen. |
| Rustig bureau, laptop dicht | Welke vraag schrijf jij als eerste op? |

## Beschrijving bij de video
Eén goed antwoord is meer waard dan tien snelle. Welke vraag krijg jij het vaakst?

## Productie
- Stem: een eigen opname of een stem met een licentie, nooit de stem van een bestaand persoon.
- Beeld: eigen opnames of AI-beeld zonder herkenbare mensen, met het AI-label van het platform.
- Muziek: alleen met een licentie voor zakelijk gebruik."""),
    "data": ("een analyseplan met een leeg rapport", "eerst de vraag en de kwaliteit van de gegevens, dan pas een model",
             "conclusies uit te weinig of vervuilde gegevens", """## De vraag
Welke beslissing hangt van dit antwoord af? [invullen door de opdrachtgever]

## Controle van de gegevens
- Welke periode, hoeveel regels en welke kolommen?
- Wat ontbreekt, wat staat dubbel, wat kan niet kloppen?
- Zitten er persoonsgegevens in? Haal ze eruit als ze niet nodig zijn.

## Analyse
1. Beschrijven: per week en per soort, met een simpele grafiek.
2. Vergelijken: verschilt het echt of is het toeval? Noem altijd de onzekerheid.
3. Voorspellen: alleen als een simpele vuistregel eerst verslagen wordt op gegevens die het model niet kent.

## Rapport (leeg)
| Bevinding | Hoe zeker | Wat je ermee kunt |
| --- | --- | --- |
| [volgt uit de gegevens] | [laag, middel, hoog] | [actie] |

Er zijn nog geen gegevens bekeken, dus er staan bewust geen cijfers in."""),
    "books": ("een boekplan met de tekst voor de winkelpagina", "een smal onderwerp met een duidelijke lezer",
              "het onderwerp bestaat al in tien varianten en niets maakt dit boek anders", """## Lezer
Iemand die net begint en in korte stappen verder wil, zonder vakjargon.

## Opbouw
1. Waar je nu staat
2. Wat je nodig hebt
3. De eerste week, dag voor dag
4. Wat er misgaat en hoe je het oplost
5. Verder zonder dit boek

## Tekst voor de winkelpagina
Je wilt beginnen, maar elk boek begint bij hoofdstuk nul. Dit boek begint bij jouw eerste dag. Korte stappen, een oefening per hoofdstuk en ruimte om je eigen aantekeningen te maken.

## Voor publicatie
- Meld in het formulier van de winkel dat er AI is gebruikt, als dat zo is.
- Laat een mens het hele boek lezen en de feiten nakijken.
- Controleer of titel en omslag niet te veel op een bestaand boek lijken."""),
}


def _review(verdict: str, summary: str, remarks: list[str]) -> str:
    return json.dumps({"verdict": verdict, "summary": summary, "remarks": remarks}, ensure_ascii=False)


def team_answer(task: str, user: str) -> str:
    head = _HEAD.match(user)
    if head is None or head.group(2) not in EXAMPLES:
        return f"{MARK}\n\nHier staat het antwoord van het model."
    role, department, again = head.group(1), head.group(2), head.group(3) != "1"
    found = _BRIEF.search(user)
    title, brief = (found.group(1), found.group(2)) if found else ("de opdracht", "")
    product, plan, risk, example = EXAMPLES[department]
    short = len(brief.strip()) < SHORT_BRIEF

    if role == "tracker":
        knowledge = re.findall(r"^## (.+)$", user.split("<kennisbank>")[-1].split("</kennisbank>")[0], re.M)
        found_lines = "\n".join(f"- {name}" for name in knowledge[:5]) or "- De kennisbank is leeg."
        return (f"{MARK}\n\n## Opdracht in één zin\n{title}: lever {product}.\n\n## Gevonden in de kennisbank\n{found_lines}\n\n"
                "## Wat ontbreekt\n- Voor wie het precies is.\n- Voorbeelden van wat de opdrachtgever mooi of lelijk vindt.\n\n"
                "## Niet gecontroleerd\nHet team heeft geen internet. Alles buiten de opdracht en de kennisbank is niet nagezocht.")
    if role == "predictor":
        return (f"{MARK}\n\n## Wat waarschijnlijk werkt\n{plan[0].upper()}{plan[1:]}.\n\n## Wat mis kan gaan\n- Grootste risico: {risk}.\n"
                "- De opdracht laat ruimte voor meer dan één uitleg.\n\n## Hoe zeker\nRedelijk zeker over de vorm, onzeker over de "
                "doelgroep: die staat niet in de opdracht.")
    if role == "commander":
        return (f"{MARK}\n\n## Besluit\nWe maken {product}.\n\n## Plan\n1. {plan[0].upper()}{plan[1:]}.\n2. Wat we niet weten, wordt een "
                "invulplek tussen vierkante haken.\n3. Het blijft een concept: niets wordt verstuurd of gepubliceerd.\n\n"
                f"## Klaar als\n- Alle onderdelen er staan.\n- Dit risico is afgedekt: {risk}.\n- Er geen cijfer of claim zonder bron in staat.")
    if role == "maker":
        extra = ("\n\n## Aannames\n- De opdracht was kort. We gaan uit van een klein Nederlands bedrijf.\n- Alles tussen vierkante haken "
                 "vul je zelf in.") if again else ""
        return f"{MARK}\n\n# {title}\n\n{example}{extra}"
    if short and not again:
        return _review("revise", "Voorbeeld van het offline testmodel: de opzet klopt, maar de aannames staan er niet bij.",
                       ["De opdracht is heel kort. Schrijf op van welke aannames dit concept uitgaat."])
    return _review("approved", "Voorbeeld van het offline testmodel: het concept past bij de opdracht en het plan.",
                   ["Vul de plekken tussen vierkante haken in voordat je dit gebruikt."])
