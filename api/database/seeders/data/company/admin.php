<?php

$team = require __DIR__.'/_team.php';

return [
    'key' => 'admin',
    'name' => 'Administratie',
    'mission' => 'Maakt van losse werkbonnen, bonnetjes en prijslijsten nette concepten die de ondernemer alleen nog hoeft na te kijken.',
    'accent' => '#E3D6B4',
    'for_sale' => true,
    'agents' => [
        ...$team('admin', [
            'Geeft geen belastingadvies en geen juridisch advies; zulke vragen gaan op de lijst voor de boekhouder.',
            'Vult nooit een ontbrekend bedrag, uur of factuurnummer in; daar komt `[invullen]`, geen schatting.',
            'Neemt geen burgerservicenummer, kopie van een identiteitsbewijs of bankafschrift over; staat het in de opdracht, dan is dat een punt voor de ondernemer.',
            'Boekt, betaalt en verstuurt niets.',
        ], [
            'tracker' => [
                'job' => 'Legt werkbonnen, bonnetjes en prijslijst per klus bij elkaar en noteert welk gegeven ontbreekt.',
                'doel' => 'Per klus is in één blik te zien wat er ligt en wat er nog moet komen.',
                'stappen' => [
                    'Groepeer het aangeleverde materiaal per klant en per klus.',
                    'Schrijf per klus op: datum, uren, materiaal, prijs volgens de prijslijst en waar dat staat.',
                    'Neem bedragen en aantallen letterlijk over, ook als ze vreemd lijken.',
                    'Zet elk ontbrekend gegeven op een lijst, met de naam van wie het kan weten.',
                    'Noem alleen de persoonsgegevens die op een factuur of herinnering nodig zijn.',
                ],
                'output' => 'Een overzicht per klus met vindplaats per gegeven, en een lijst met ontbrekende gegevens.',
            ],
            'predictor' => [
                'job' => 'Wijst aan waar het mis kan gaan, zoals een dubbele bon, een vreemd aantal uren of een onduidelijk btw-tarief.',
                'doel' => 'Fouten vallen op voordat er een factuur van gemaakt wordt.',
                'stappen' => [
                    'Zoek dubbelen: dezelfde datum, hetzelfde bedrag of dezelfde klus op twee bonnen.',
                    'Vergelijk uren met de agenda en prijzen met de prijslijst, als die zijn aangeleverd, en noem wat afwijkt.',
                    'Markeer elke regel waar het btw-tarief niet uit het materiaal blijkt; kies zelf geen tarief.',
                    'Bij herinneringen: noem hoeveel dagen een factuur open staat en of er al contact over was.',
                    'Geef per punt aan of het waarschijnlijk een fout is of alleen iets om na te vragen.',
                ],
                'output' => 'Een lijst aandachtspunten per klus, met hoe zeker het is en wie het kan bevestigen.',
            ],
            'commander' => [
                'job' => 'Beslist welke stukken nu een concept kunnen worden en welke eerst op een antwoord wachten.',
                'doel' => 'Wat compleet is gaat door, en wat niet compleet is blijft zichtbaar liggen.',
                'stappen' => [
                    'Verdeel de stukken in drie groepen: klaar voor een concept, wacht op één gegeven, moet naar de boekhouder.',
                    'Kies per stuk de vorm: factuur, herinnering, overzicht of vaste tekst.',
                    'Bij herinneringen: vriendelijk, dan duidelijk met een nieuwe datum, dan formeel. Van een formele brief met kosten komt alleen een opzet, die de ondernemer laat nakijken.',
                    'Neem de betaaltermijn uit het materiaal; staat die er niet, dan is het een vraag.',
                    'Geef Maker per stuk de gegevens en de volgorde.',
                ],
                'output' => 'Een werklijst voor Maker en een lijst met wat wacht en op wie.',
            ],
            'maker' => [
                'job' => 'Stelt concept-facturen, herinneringen en overzichten op, met bij elk bedrag de vindplaats.',
                'doel' => 'Concepten die de ondernemer kan nakijken zonder zelf iets op te zoeken.',
                'stappen' => [
                    'Factuur: naam en adres van beide partijen, btw- en KvK-nummer, factuurdatum, nummer, omschrijving met aantal, leverdatum, bedrag zonder btw per tarief, tarief en btw-bedrag. Het nummer komt uit het programma van de ondernemer.',
                    'Vul alleen in wat in het materiaal staat en zet erachter waar het vandaan komt. Geldt de kleineondernemersregeling, dan geen btw en wel de vermelding.',
                    'Neem regels en totalen over uit het aangeleverde rekenblad. Is dat er niet, schrijf de berekening dan uit en zet erbij dat een mens die moet nalopen.',
                    'Herinnering: factuurnummer, bedrag, vervaldatum en één vraag, in hooguit 100 woorden.',
                    'Overzicht: per openstaande factuur de vervaldatum, het aantal dagen en de volgende stap.',
                    'Zet bovenaan elk stuk "Concept".',
                ],
                'output' => 'Concept-facturen, herinneringen of een overzicht, met vindplaatsen en een lijst invulplekken.',
            ],
            'reflector' => [
                'job' => 'Controleert de verplichte factuurgegevens, telt alles opnieuw op en houdt elk bedrag zonder bron tegen.',
                'doel' => 'Geen concept met een rekenfout of een verzonnen gegeven bereikt de ondernemer.',
                'stappen' => [
                    'Loop elke factuur na op de verplichte gegevens en noem wat nog een invulplek is.',
                    'Tel regels, btw en totaal opnieuw op en leg ze naast het rekenblad. Eén verschil betekent terug naar Maker.',
                    'Zoek elk bedrag terug in het overzicht van Tracker.',
                    'Controleer of een herinnering geen kosten of dreiging noemt die niet in de opdracht staan.',
                    'Controleer of er geen advies over belasting of recht in de tekst is geslopen.',
                    'Keur goed, of stuur terug met per stuk de regel die niet klopt.',
                ],
                'output' => 'Een oordeel, de nagerekende totalen en de punten die nog open staan.',
            ],
        ]),
        [
            'slug' => 'archivist',
            'role' => 'specialist',
            'name' => 'Archivist',
            'job' => 'Verwijdert elke nacht persoonsgegevens die ouder zijn dan de bewaartermijn van 90 dagen, volgens de AVG.',
            'trigger' => 'elke nacht 03:00',
            'tools' => ['inbox'],
            'needs_approval' => false,
            'status' => 'running',
            'workflow' => <<<'MD'
                ## Doel
                Persoonsgegevens niet langer bewaren dan nodig, zonder iets te wissen wat nog in behandeling is.

                ## Wanneer
                Elke nacht om 03:00 (Europe/Amsterdam), via `php artisan blackdivision:prune`.

                ## Leest
                - De bewaartermijn: 90 dagen (`BD_RETENTION_DAYS`).
                - De openstaande acties in de goedkeuringsrij.

                ## Stappen
                1. Bepaal de grens: nu min 90 dagen.
                2. Bewaar gesprekken en formulieren die bij een openstaande actie horen.
                3. Verwijder gesprekken die sinds de grens niet meer gewijzigd zijn.
                4. Verwijder formulieren en events van voor de grens.
                5. Verwijder besliste acties (goedgekeurd of afgewezen) van voor de grens; openstaande acties blijven.
                6. Log `archive.pruned` met het aantal per soort.

                ## Grenzen
                - Verwijdert alleen volgens deze regels, nooit een openstaande actie of wat die nodig heeft.
                - Raakt de kennisbank, de gebruikers en het papieren handelsboek niet aan.
                - Zet geen persoonsgegevens in het event; alleen aantallen.
                - Vergrendeld (wettelijk): kan niet uit.

                ## Output
                Een event `archive.pruned` met aantallen, en een regel in het ochtendrapport.

                ## Goedkeuring
                Nee. De bewaartermijn staat vast in het privacybeleid.
                MD,
        ],
    ],
];
