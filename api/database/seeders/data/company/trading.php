<?php

$team = require __DIR__.'/_team.php';

// Trading takes no assignments: the five run the strategy lab, the specialists run the paper desk
// and the Pilot trades on its own, with settings of its own (also paper).
$lab = [
    'status' => 'running', // once a day, next to the desk
    'always' => ['Haalt alleen openbare koersen van Kraken op; elke andere host wordt geblokkeerd.'],
    'goedkeuring' => 'Nee. Alles is papier; er gaat niets naar een beurs of naar een klant.',
    'needs_approval' => false,
];

return [
    'key' => 'trading',
    'name' => 'Trading (papier)',
    'mission' => 'Oefent handelsregels op BTC/EUR en ETH/EUR met 10.000 euro nepgeld, en onderzoekt in het lab hoe sterk het bewijs is.',
    'accent' => '#3DDC97',
    'for_sale' => false,
    'agents' => [
        ...$team('trading', [
            'Nooit echte orders; alleen papier. Geeft geen signalen of advies: "Papier, geen echt geld, geen advies".',
            'Zegt nooit dat een regel winst gaat maken, alleen wat hij op oude koersen deed en hoe zeker dat is.',
        ], [
            'tracker' => $lab + [
                'job' => 'Haalt openbare koersen op, zet ze om in candles en meldt elk gat in de reeks.',
                'trigger' => 'dagelijks, eerste stap van het lab',
                'doel' => 'Het lab rekent met complete, echte koersen.',
                'wanneer' => 'Een keer per dag, als het lab draait.',
                'basis' => ['Openbare koersen van Kraken voor BTC/EUR en ETH/EUR: 720 candles van 1 uur, 4 uur en 1 dag.', 'De bied- en laatprijs, voor de spread.', 'De bewaarde 1-minutencandles, als die er zijn.'],
                'stappen' => [
                    'Haal per paar en per tijdvak de candles op en laat de nog lopende candle weg.',
                    'Controleer de volgorde, dubbele tijden en gaten.',
                    'Meld elk gat; vul nooit een koers in.',
                    'Bepaal de spread uit de bied- en laatprijs.',
                    'Geef de reeksen door aan Predictor, met de eerste en de laatste datum.',
                ],
                'output' => 'Zes reeksen candles met begin, einde, gaten en spread.',
            ],
            'predictor' => $lab + [
                'job' => 'Berekent per regel het gemiddelde resultaat en de marge waarbinnen toeval het kan verklaren.',
                'trigger' => 'na de proeven van Maker',
                'doel' => 'Bij elk resultaat staat hoe zeker het is, en niet alleen hoe mooi.',
                'wanneer' => 'Een keer per dag, na de proeven van Maker.',
                'basis' => ['De papieren trades uit de ongeziene periodes.', 'De koersen over dezelfde periode, voor kopen en vasthouden.'],
                'stappen' => [
                    'Reken per regel uit: rendement na kosten, grootste daling, aantal trades, deel met winst, winstfactor en Sharpe.',
                    'Bereken met een blok-bootstrap het interval van 90% voor de gemiddelde trade.',
                    'Corrigeer voor het aantal combinaties dat is geprobeerd.',
                    'Zet kopen en vasthouden over dezelfde periode ernaast.',
                    'Reken de twee helften van de test ook apart.',
                ],
                'grenzen' => ['Een smal interval is geen voorspelling; het gaat over oude koersen.'],
                'output' => 'Per regel de cijfers, het interval en de vergelijking met kopen en vasthouden.',
            ],
            'commander' => $lab + [
                'job' => 'Legt vooraf vast welke regels, periodes en kosten meedoen, en verandert dat niet na een tegenvaller.',
                'trigger' => 'vast plan, voor elke ronde',
                'doel' => 'De proef ligt vast voordat iemand de uitkomst kent.',
                'wanneer' => 'Voor elke ronde van het lab. Het plan staat vast in de code en verandert alleen met een nieuwe versie.',
                'basis' => ['De regels: EMA-trend, Donchian-uitbraak, momentum, RSI-terugval, Bollinger-terugkeer en de instapregel van de desk.', 'De kosten: 0,25% per kant plus de halve spread.'],
                'stappen' => [
                    'Kies per regel de combinaties die geprobeerd mogen worden en tel ze.',
                    'Verdeel de tijd in stukken: kiezen op het ene stuk, handelen op het volgende dat nog niet is gezien.',
                    'Bepaal dat een instap altijd op de open van de volgende candle is.',
                    'Test elke regel twee keer: alleen kopen, en kopen en verkopen (gesimuleerd).',
                    'Leg de grenzen voor het oordeel vast: geen, zwak of tot nu toe sterk bewijs.',
                ],
                'grenzen' => ['Laat geen regel weg omdat de uitkomst tegenvalt.'],
                'output' => 'Het proefplan: regels, combinaties, periodes, kosten en grenzen.',
            ],
            'maker' => $lab + [
                'job' => 'Speelt elke regel na op ongeziene koersen en noteert iedere papieren trade.',
                'trigger' => 'na Tracker',
                'doel' => 'Een resultaat dat is opgebouwd zoals het echt was gegaan, met kosten.',
                'wanneer' => 'Een keer per dag, zodra de koersen er zijn.',
                'basis' => ['Het proefplan van Commander.', 'De candles en de spread van Tracker.'],
                'stappen' => [
                    'Kies op het eerste stuk de beste instelling van de regel.',
                    'Handel met die instelling op het volgende, ongeziene stuk en schuif daarna op.',
                    'Stap in op de open van de candle na het signaal.',
                    'Reken bij elke aan- en verkoop 0,25% kosten en de halve spread.',
                    'Bewaar alleen de trades uit ongeziene stukken, met tijd, prijs en resultaat.',
                ],
                'output' => 'Een lijst papieren trades en een waardelijn per regel, naast kopen en vasthouden.',
            ],
            'reflector' => $lab + [
                'job' => 'Zoekt fouten die een test te mooi maken, zoals vergeten kosten of te veel pogingen, en geeft het oordeel.',
                'trigger' => 'laatste stap van het lab',
                'doel' => 'Een eerlijk oordeel per regel, ook als dat "geen bewijs" is.',
                'wanneer' => 'Een keer per dag, als laatste stap van het lab.',
                'basis' => ['De cijfers en intervallen van Predictor.', 'De trades van Maker en het proefplan van Commander.'],
                'stappen' => [
                    'Geen bewijs: het interval bevat nul, of er zijn minder dan 30 ongeziene trades.',
                    'Zwak bewijs: boven nul, maar niet meer na de correctie, of niet beter dan vasthouden na risico.',
                    'Tot nu toe sterk bewijs: boven nul na de correctie en beter dan vasthouden na risico, in beide helften.',
                    'Schrijf in één zin waarom.',
                    'Stuur de hele set naar de Trading-pagina; die vervangt de vorige.',
                ],
                'grenzen' => ['Verruimt nooit een grens om een regel te laten slagen.'],
                'output' => 'Per regel een oordeel met reden, en een regel in het ochtendrapport.',
            ],
        ]),

        // The paper desk.
        [
            'slug' => 'entry',
            'role' => 'specialist',
            'name' => 'Entry',
            'job' => 'Opent op 5-minutencandles een papieren positie als EMA20 en EMA50 kruisen en de RSI in de juiste band ligt.',
            'trigger' => 'elke minuut',
            'tools' => [],
            'needs_approval' => false,
            'status' => 'running',
            'workflow' => <<<'MD'
                ## Doel
                Trendomslagen op BTC/EUR en ETH/EUR op papier volgen, met een vaste stop en een vast risico.

                ## Wanneer
                Elke minuut na een nieuwe candle, als vierde stap: na Risk, Exit en News. Het signaal komt van afgesloten 5-minutencandles.

                ## Leest
                - 1-minutencandles van de publieke Kraken-data, samengevoegd tot 5-minutencandles.
                - De bied- en laatprijs uit de publieke Ticker van Kraken.
                - Equity en open posities uit het papieren handelsboek.

                ## Stappen
                1. Bereken EMA(20), EMA(50), RSI(14) en ATR(14) op de 5-minutencandles.
                2. Long: EMA(20) kruist boven EMA(50) en RSI(14) ligt tussen 50 en 70.
                3. Short (gesimuleerd): EMA(20) kruist onder EMA(50) en RSI(14) ligt tussen 30 en 50.
                4. Stop: 1,5×ATR(14) van de instapprijs.
                5. Grootte: 1% van de equity gedeeld door de stopafstand (equity 10.000, instap 100 en stop 98 geeft 50).
                6. Schrijf de reden, bijvoorbeeld "EMA20 kruist boven EMA50, RSI 58, stop 1,5×ATR".
                7. Leg het voorstel voor aan Risk; alleen bij akkoord gaat de positie open.
                8. Vul long tegen de laatprijs en short tegen de biedprijs, met 0,25% kosten over de nominale waarde.

                ## Grenzen
                - Nooit echte orders; alleen papier.
                - Opent niets als de nieuwste candle van het paar ouder is dan 3 minuten, als News "luid" meldt of als de dag gestopt is.
                - Uitgeschakeld: opent niets nieuws; open posities blijven onder Risk en Exit.
                - Geeft geen signalen of advies aan de eigenaar: "Papier, geen echt geld, geen advies".

                ## Output
                Een papieren positie met stop en reden, en een event in het activiteitenoverzicht.

                ## Goedkeuring
                Nee. Alles is papier en Risk heeft het veto.
                MD,
        ],
        [
            'slug' => 'scalper',
            'role' => 'specialist',
            'name' => 'Scalper',
            'job' => 'Zoekt op 1-minutencandles korte terugvallen naar de Bollingerband en handelt alleen als de kosten het toelaten.',
            'trigger' => 'elke minuut',
            'tools' => [],
            'needs_approval' => false,
            'status' => 'running',
            'workflow' => <<<'MD'
                ## Doel
                Korte terugvallen binnen een trend op papier testen, en eerlijk laten zien of de kosten dat toelaten.

                ## Wanneer
                Elke minuut na een nieuwe candle, als vijfde stap: na Entry.

                ## Leest
                - 1-minutencandles en 5-minutencandles van de publieke Kraken-data.
                - De bied- en laatprijs uit de publieke Ticker van Kraken.
                - Open scalps en het aantal nieuwe scalps in het laatste uur uit het handelsboek.
                - De nieuwsstatus van News.

                ## Stappen
                1. Bereken Bollinger (20, 2) en ATR(14) op de 1-minutencandles en EMA(50) op de 5-minutencandles.
                2. Long: de 1-minuutslot ligt onder de onderste band en de 5-minuten-EMA(50) loopt omhoog.
                3. Short (gesimuleerd): de slot ligt boven de bovenste band en de 5-minuten-EMA(50) loopt omlaag.
                4. Doel: de middelste band. Stop: 0,5×ATR(14).
                5. Kostenpoort: de verwachte beweging naar het doel moet minstens 3 × (2 × 0,25% kosten + spread) zijn. Zo niet, dan geen trade, met de reden "kosten te hoog voor scalpen".
                6. Grootte: 1% van de equity gedeeld door de stopafstand.
                7. Leg het voorstel voor aan Risk.
                8. Vul tegen de bied- of laatprijs, met 0,25% kosten per kant.

                ## Grenzen
                - Nooit echte orders; alleen papier.
                - Hooguit 3 open scalps en 6 nieuwe scalps per uur.
                - Handelt alleen als News "rustig" meldt.
                - Verlaagt de kosten nooit om toch te kunnen handelen; bij de standaardkosten handelt Scalper zelden, en dat is een uitkomst, geen fout.
                - Geeft geen signalen of advies aan de eigenaar: "Papier, geen echt geld, geen advies".

                ## Output
                Een papieren scalp met doel, stop en reden, of de blokkeerreden "kosten te hoog voor scalpen" op de Trading-pagina.

                ## Goedkeuring
                Nee. Alles is papier en Risk heeft het veto.
                MD,
        ],
        [
            'slug' => 'hedge',
            'role' => 'specialist',
            'name' => 'Hedge',
            'job' => 'Opent een tegenpositie op het andere paar als de netto blootstelling van de papieren portefeuille boven 30% komt.',
            'trigger' => 'elke minuut',
            'tools' => [],
            'needs_approval' => false,
            'status' => 'running',
            'workflow' => <<<'MD'
                ## Doel
                Te veel blootstelling in één richting terugbrengen, zonder twee keer spread te betalen op hetzelfde paar.

                ## Wanneer
                Elke minuut na een nieuwe candle, als zesde en laatste stap: na Scalper.

                ## Leest
                - Open posities en equity uit het papieren handelsboek.
                - De koersen van BTC/EUR en ETH/EUR, en ATR(14) op 5-minutencandles.

                ## Stappen
                1. Netto blootstelling = (BTC long - BTC short + 0,8 × (ETH long - ETH short)) gedeeld door de equity. ETH telt mee met een vaste correlatie van 0,8 (`TRADING_CORRELATION`).
                2. Boven 30% netto (long of short): open een positie in de tegenovergestelde richting op het andere paar dan het paar dat de blootstelling draagt.
                3. Grootte: zo dat de netto blootstelling terugkomt op 15%. De 1%-regel geldt niet voor hedges.
                4. Stop: 2×ATR(14) op 5-minutencandles; Risk bewaakt die stop.
                5. Leg het voorstel voor aan Risk. Risk staat een hedge alleen toe als die de netto blootstelling verlaagt en de bruto nominale waarde daarna hooguit 100% van de equity is.
                6. Sluit de eigen hedge als de netto blootstelling onder 10% zakt.
                7. Vul tegen de bied- of laatprijs, met 0,25% kosten per kant.

                ## Grenzen
                - Nooit echte orders; alleen papier.
                - Hedget nooit op hetzelfde paar.
                - De regels van Exit (stokken en +2R) en de break-evenregel van Risk gelden niet voor hedges; Hedge sluit ze zelf onder 10%, of Risk bij de stop.
                - Geeft geen signalen of advies aan de eigenaar: "Papier, geen echt geld, geen advies".

                ## Output
                Een papieren hedgepositie met stop en reden, of het sluiten ervan met reden.

                ## Goedkeuring
                Nee. Alles is papier en Risk heeft het veto.
                MD,
        ],
        [
            'slug' => 'risk',
            'role' => 'specialist',
            'name' => 'Risk',
            'job' => 'Bewaakt elke minuut de stops en limieten van het papieren handelsboek en heeft een veto over elke nieuwe positie.',
            'trigger' => 'elke minuut, als eerste',
            'tools' => [],
            'needs_approval' => false,
            'status' => 'running',
            'workflow' => <<<'MD'
                ## Doel
                Verlies begrenzen en eerlijke papieren resultaten afdwingen. Risk gaat voor alle andere agents.

                ## Wanneer
                Elke minuut na een nieuwe candle, als eerste stap, en bij elk voorstel van Entry, Scalper en Hedge.

                ## Leest
                - 1-minutencandles en de Ticker van de publieke Kraken-data.
                - Equity, open posities en de equity bij het begin van de dag (middernacht Europe/Amsterdam, ook rond de zomertijdwissel).
                - De nieuwsstatus van News.

                ## Stappen
                1. Stops: sluit een long als de low van de candle de stop raakt, een short als de high hem raakt. Vulling op de stopprijs, of op de open als de candle voorbij de stop opende; nooit beter.
                2. Break-even: staat een positie +1R in winst, zet de stop op de instapprijs. Niet voor hedges.
                3. Dagstop: bij 3% verlies (gerealiseerd plus ongerealiseerd, tegen het begin van de dag) stoppen nieuwe posities tot de volgende dag.
                4. Wijs een voorstel af, met reden, als:
                   - het meer dan 1% van de equity riskeert;
                   - de bruto open nominale waarde boven 50% van de equity komt (een hedge moet de netto blootstelling verlagen en bruto hooguit 100% blijven);
                   - de agent al 2 open posities op dat paar heeft;
                   - News "luid" meldt, de dag gestopt is, of de nieuwste candle van het paar ouder is dan 3 minuten.
                5. Willen Risk en een andere agent dezelfde positie in één minuut sluiten, dan sluit hij één keer, met de reden van Risk.
                6. Stuur elke minuut het gebruikte dagverlies en de blootstelling mee in de momentopname.

                ## Grenzen
                - Nooit echte orders; alleen papier.
                - Stops lopen altijd door, ook bij luid nieuws, een dagstop of een uitgeschakelde agent.
                - Verruimt nooit een stop; alleen naar break-even.
                - Vergrendeld (veiligheid): kan niet uit.

                ## Output
                Gesloten posities met reden, verplaatste stops, een dagstop (`halted_until`) en afwijzingen met reden.

                ## Goedkeuring
                Nee. Risk beslist zelf; de eigenaar kan de papieren rekening resetten.
                MD,
        ],
        [
            'slug' => 'exit',
            'role' => 'specialist',
            'name' => 'Exit',
            'job' => 'Neemt papieren winst als het momentum stokt vanaf +0,5R en sluit altijd bij +2R.',
            'trigger' => 'elke minuut',
            'tools' => [],
            'needs_approval' => false,
            'status' => 'running',
            'workflow' => <<<'MD'
                ## Doel
                Winst op papier vastzetten voordat een beweging omkeert, met vaste regels.

                ## Wanneer
                Elke minuut na een nieuwe candle, als tweede stap: direct na Risk.

                ## Leest
                - Open posities uit het papieren handelsboek.
                - 5-minutencandles en de Ticker van de publieke Kraken-data.

                ## Stappen
                1. Sla hedges over; die sluit Hedge zelf.
                2. R = de winst per eenheid gedeeld door de oorspronkelijke stopafstand.
                3. Bereken de helling van EMA(9) op de 5-minutencandles.
                4. Sluit als de positie minstens +0,5R staat en de EMA(9)-helling 2 candles op rij tegen de positie in loopt (dalend voor long, stijgend voor short).
                5. Sluit altijd bij +2R (het doel).
                6. Vul long tegen de biedprijs en short tegen de laatprijs, met 0,25% kosten over de nominale waarde.
                7. Heeft Risk dezelfde positie deze minuut al gesloten, dan doet Exit niets.

                ## Grenzen
                - Nooit echte orders; alleen papier.
                - Opent nooit een positie.
                - Sluit niet onder +0,5R; verlies loopt via de stop van Risk.
                - Sluit ook posities van een uitgeschakelde agent.
                - Geeft geen signalen of advies aan de eigenaar: "Papier, geen echt geld, geen advies".

                ## Output
                Gesloten posities met exitprijs, kosten, resultaat na kosten en reden.

                ## Goedkeuring
                Nee. Alles is papier.
                MD,
        ],
        [
            'slug' => 'news',
            'role' => 'specialist',
            'name' => 'News',
            'job' => 'Leest elke 5 minuten openbare nieuwsfeeds en meldt of de markt rustig of luid is, zonder iets te voorspellen.',
            'trigger' => 'elke 5 minuten',
            'tools' => [],
            'needs_approval' => false,
            'status' => 'running',
            'workflow' => <<<'MD'
                ## Doel
                De andere agents weten wanneer de markt onrustig is, zodat er dan geen nieuwe posities opengaan.

                ## Wanneer
                Elke 5 minuten (in te stellen). De engine leest de status elke minuut als derde stap.

                ## Leest
                - Twee openbare RSS-feeds, standaard CoinDesk en Cointelegraph (`TRADING_RSS_FEEDS`).
                - 1-minutencandles van BTC/EUR uit de publieke Kraken-data.

                ## Stappen
                1. Haal de feeds op en haal HTML uit de koppen; een kapotte feed geeft een lege lijst, geen crash.
                2. Luid als binnen de laatste 60 minuten een kop een van deze woorden bevat: hack, exploit, SEC, ETF, liquidation, halt, outage, ban, bankrupt, delist.
                3. Ook luid als binnen de laatste 30 minuten de range van een 1-minutencandle van BTC groter was dan 3× de mediaan van de 60 minuten daarvoor.
                4. Anders rustig.
                5. Log elke wissel als `trading.news_loud` of `trading.news_quiet`, met de kop in de payload.
                6. Geef de status, sinds wanneer, en de laatste 5 koppen mee aan de momentopname.

                ## Grenzen
                - Nooit echte orders; alleen papier.
                - Voorspelt niets, zegt niets over de richting en geeft geen advies: "Papier, geen echt geld, geen advies".
                - Haalt alleen de ingestelde feeds en de publieke Kraken-data op; elke andere host wordt geblokkeerd.
                - Vergrendeld (veiligheid): kan niet uit.

                ## Output
                De status rustig of luid, met sinds wanneer en de laatste 5 koppen, en een event bij elke wissel.

                ## Goedkeuring
                Nee. Alleen een status.
                MD,
        ],
        [
            'slug' => 'pilot',
            'role' => 'specialist',
            'name' => 'Pilot',
            'job' => 'Handelt zelfstandig met nepgeld binnen de ingestelde grenzen, kijkt terug op wat dat opleverde en stuurt zichzelf bij.',
            'trigger' => 'elke 5 minuten, als hij aanstaat',
            'tools' => [],
            'needs_approval' => false,
            'status' => 'running',
            'workflow' => <<<'MD'
                ## Doel
                Eerlijk uitzoeken of een regel werkt op koersen die hij nog niet kende, na kosten, en ondertussen het nepgeld beschermen.

                ## Wanneer
                Elke 5 minuten, alleen als de Pilot aanstaat. Er gebeurt pas iets als er een candle is gesloten.

                ## Leest
                - De instellingen van de Pilot: startbedrag, markten, stijl, regels en grenzen.
                - Gesloten candles uit de publieke Kraken-data.
                - De eigen posities, trades en eerdere bijsturingen.

                ## Stappen
                1. Kijken: neem alleen candles die gesloten zijn.
                2. Kiezen: neem per markt de regel die in de oefenperiode na kosten het best was voor het risico.
                3. Handelen: open op papier op de volgende openingskoers, altijd met een stop en nooit groter dan de instelling.
                4. Terugkijken: schrijf per dag of per week op wat het opleverde, wat het kostte en wat vasthouden had gedaan.
                5. Bijsturen: kies hooguit 2 aanpassingen uit de vaste lijst, met de cijfers die de reden zijn. Niets veranderen mag ook.
                6. Kijk bij de volgende keer of de vorige aanpassing hielp.

                ## Grenzen
                - Nooit echte orders, geen beurs, geen sleutels; alleen papier.
                - Gaat nooit over een instelling heen. Bij twijfel kiest hij de kleinere inzet.
                - Boven het dagverlies opent hij die dag niets meer. Boven de diepste daling sluit hij alles, tot iemand hem weer aanzet.
                - Verzint geen cijfers, voorspelt niets en geeft geen advies: "Papier, geen echt geld, geen advies".

                ## Output
                Korte zinnen in gewoon Nederlands: eerst het resultaat, dan de reden. Verlies staat er net zo duidelijk als winst.

                ## Goedkeuring
                Alleen als bijsturen op "vraag het eerst" staat: dan wacht elk voorstel op een ja of nee. Alles is papier.
                MD,
        ],
    ],
];
