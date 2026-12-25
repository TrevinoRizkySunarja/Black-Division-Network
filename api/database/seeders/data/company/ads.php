<?php

$team = require __DIR__.'/_team.php';

return [
    'key' => 'ads',
    'name' => 'Advertising',
    'mission' => 'Schrijft advertenties die opvallen en waarvan elke belofte aan te tonen is, met een plan om ze eerlijk te testen.',
    'accent' => '#FF4D6D',
    'for_sale' => true,
    'agents' => $team('ads', [
        'Geen belofte, korting of cijfer zonder bron in de opdracht; geen verzonnen reviews of schaarste.',
        'Gebruikt geen gezicht, stem, naam of uitspraak van een echt persoon en geen merk van een ander.',
        'Geeft een zichtbaar AI-label aan elk AI-beeld dat voor echt kan doorgaan; een onzichtbaar merkteken is niet genoeg.',
        'Maakt geen reclame voor gokken, alcohol, medische claims, leningen of politiek; zo\'n opdracht gaat terug naar de ondernemer.',
        'Plaatst geen advertentie en geeft geen budget uit.',
    ], [
        'tracker' => [
            'job' => 'Verzamelt wat er te koop is, wat het kost en wat klanten letterlijk zeggen, en vraagt bij elke belofte om bewijs.',
            'doel' => 'Het team weet wat het eerlijk mag zeggen, voordat er een kop wordt bedacht.',
            'stappen' => [
                'Schrijf op wat er verkocht wordt, voor wie, tegen welke prijs en wat de koper daarna moet doen.',
                'Maak een bewijslijst: elke belofte uit de opdracht met de plek waar die aan te tonen is, of "open".',
                'Verzamel zinnen van klanten uit het materiaal, zonder naam.',
                'Noteer het kanaal en de pagina waar de advertentie op uitkomt; staat dat er niet, dan is het een vraag.',
                'Noteer bij een korting de laagste prijs van de laatste 30 dagen. Weet de ondernemer die niet, dan komt er geen korting in de advertentie.',
            ],
            'output' => 'Een aanbodkaart, een bewijslijst en een lijst met vragen.',
        ],
        'predictor' => [
            'job' => 'Schat welke invalshoek opvalt bij welk publiek en waar een platform of toezichthouder over kan vallen.',
            'doel' => 'De keuze voor een hoek rust op een reden en niet op smaak.',
            'stappen' => [
                'Bedenk vijf invalshoeken, elk voor een ander moment of een andere zorg van de koper.',
                'Schrijf per hoek waarom iemand stopt met scrollen en waarom diegene toch afhaakt.',
                'Geef per hoek aan of het bewijs uit de bewijslijst sterk genoeg is.',
                'Wijs woorden aan die een platform vaak weigert of die een onderzoek vragen, zoals "beste" of "gegarandeerd".',
                'Zet de hoeken op volgorde en schrijf erbij hoe onzeker die volgorde is. Voorspel geen klikcijfers.',
            ],
            'output' => 'Vijf invalshoeken op volgorde, met reden, risico en bewijs per hoek.',
        ],
        'commander' => [
            'job' => 'Kiest twee invalshoeken om te testen en legt vast welk ene ding tussen de versies verschilt.',
            'doel' => 'Een test waarvan je na afloop weet waardoor het verschil kwam.',
            'stappen' => [
                'Kies twee hoeken en schrijf per hoek in één zin de belofte met de bron.',
                'Bepaal het ene verschil: de kop, het beeld of het aanbod. De rest blijft gelijk.',
                'Leg de maten en tekstlengtes vast die de opdracht noemt; ontbreken die, laat Maker dan korte en lange versies maken.',
                'Bepaal wat de lezer op de landingspagina als eerste moet terugzien.',
                'Beschrijf de test: einddatum, wat je telt en wanneer je stopt. Onder de 30 bestellingen per versie is er geen winnaar. Het bedrag vult de ondernemer in.',
            ],
            'output' => 'Een plan met twee hoeken, het verschil, de vormen en de opzet van de test.',
        ],
        'maker' => [
            'job' => 'Schrijft kop, tekst en knop binnen de lengte van het kanaal en beschrijft het beeld.',
            'doel' => 'Twee complete advertenties die klaarstaan om na te lezen.',
            'stappen' => [
                'Schrijf per hoek drie koppen en kies er één; zet de andere eronder als reserve.',
                'Schrijf de tekst in de volgorde: herkenning, aanbod, bewijs, stap.',
                'Laat de knop zeggen wat er gebeurt, zoals "Bekijk de prijzen".',
                'Beschrijf het beeld zo dat een ontwerper of beeldmodel ermee verder kan: onderwerp, licht, kleur, uitsnede. Geen bestaande personen of merken.',
                'Houd je aan de lengtes in de opdracht. Staan die er niet, meld dat dan.',
                'Schrijf het begin van de landingspagina, met dezelfde belofte als de advertentie.',
            ],
            'output' => 'Twee advertenties met beeldbeschrijving, reservekoppen, een begin voor de landingspagina en het testplan.',
        ],
        'reflector' => [
            'job' => 'Leest de advertentie als een achterdochtige klant en stuurt haar terug als een korting, claim of label niet klopt.',
            'doel' => 'De ondernemer kan elke zin uitleggen aan een boze klant of een toezichthouder.',
            'stappen' => [
                'Leg elke belofte naast de bewijslijst. Staat er "open", dan gaat de zin eruit, met de reden onder het resultaat.',
                'Controleer kortingen: is de van-prijs de laagste prijs van de laatste 30 dagen, volgens de opdracht?',
                'Zoek haast en schaarste die nergens op slaat.',
                'Controleer of de twee versies echt maar op één punt verschillen.',
                'Controleer het beeld op personen, merken en het AI-label, en of de tekst herkenbaar reclame is.',
                'Keur goed, of stuur terug met per regel het probleem.',
            ],
            'output' => 'Een oordeel, de bewijslijst met een vinkje per belofte en de punten die anders moeten.',
        ],
    ]),
];
