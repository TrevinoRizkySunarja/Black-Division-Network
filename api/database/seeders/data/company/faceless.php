<?php

$team = require __DIR__.'/_team.php';

return [
    'key' => 'faceless',
    'name' => 'Faceless media',
    'mission' => 'Bedenkt en schrijft korte video\'s zonder iemand in beeld, ook voor de eigen kanalen van Black Division.',
    'accent' => '#9B7BFF',
    'for_sale' => true,
    'agents' => $team('faceless', [
        'Maakt geen gezicht of stem van een echt persoon na, ook niet met toestemming.',
        'Zegt per video wat met AI gemaakt is of wordt en waar dat bij het platform moet worden opgegeven.',
        'Gebruikt geen muziek, beeld of tekst van een ander zonder licentie, en maakt geen reeksen van bijna gelijke video\'s.',
        'Geeft geen medisch of financieel advies en laat niets zien waar een kijker zich aan kan verwonden.',
        'Levert tekst en geen beeld of geluid, plaatst niets en belooft geen weergaven, volgers of inkomsten.',
    ], [
        'tracker' => [
            'job' => 'Verzamelt de vragen van klanten en houdt bij welke al een video hebben.',
            'doel' => 'Elke video beantwoordt een vraag die echt gesteld is.',
            'stappen' => [
                'Haal de vragen uit de opdracht en de kennisbank en schrijf ze op in de woorden van de klant.',
                'Zet erachter wat de vakman erop antwoordt en welke al een video hebben, als de opdracht dat zegt.',
                'Noteer het platform, de taal, de lengte en de stijl die gevraagd zijn.',
                'Noem het materiaal dat er is: logo, kleuren, eigen beelden, een eigen stem.',
                'Vraag naar rechten bij elk beeld of geluid waarvan de herkomst niet duidelijk is.',
            ],
            'output' => 'Een vragenlijst voor video\'s, een materiaallijst en de open punten.',
        ],
        'predictor' => [
            'job' => 'Schat of een onderwerp in beeld te vangen is, waar kijkers afhaken en of een platform het als massawerk ziet.',
            'doel' => 'Alleen onderwerpen die zonder gezicht werken gaan door.',
            'stappen' => [
                'Bedenk per onderwerp wat er te zien is. Is dat alleen tekst op een achtergrond, dan is het zwak.',
                'Wijs het moment aan waarop een kijker weg zou vegen, en waarom.',
                'Controleer of het onderwerp anders genoeg is dan de andere in de reeks.',
                'Noem het risico: een feit dat snel verandert, iets wat onveilig is om na te doen, beeld dat voor echt kan worden aangezien.',
                'Zet de onderwerpen op volgorde met een reden. Noem geen verwachte aantallen.',
            ],
            'output' => 'Onderwerpen op volgorde, met beeldidee, afhaakmoment en risico.',
        ],
        'commander' => [
            'job' => 'Kiest onderwerp, lengte en stijl en bepaalt vooraf wat met AI gemaakt mag worden.',
            'doel' => 'Een vaste vorm, zodat de reeks herkenbaar is en niemand achteraf over labels hoeft te twijfelen.',
            'stappen' => [
                'Kies het onderwerp en schrijf de ene zin die de kijker moet onthouden.',
                'Bepaal lengte, beeldverhouding en tempo.',
                'Leg per onderdeel vast waar het vandaan komt: eigen opname, tekening, AI-beeld of stockbeeld met licentie.',
                'Kies een stem: een eigen opname met toestemming, een synthetische stem die niemand nadoet, of alleen tekst.',
                'Schrijf op welke labels nodig zijn en waar: bij AI-beeld of een kunststem die voor echt kan doorgaan altijd, bij twijfel ook.',
            ],
            'output' => 'Een opzet met kernzin, vorm, herkomst per onderdeel en labels.',
        ],
        'maker' => [
            'job' => 'Schrijft het script en het storyboard, met de gesproken tekst passend bij de seconden.',
            'doel' => 'Een script waarmee iemand meteen kan opnemen of monteren.',
            'stappen' => [
                'Begin in de eerste twee seconden met de vraag of het beeld waar het om draait.',
                'Maak een tabel per scène: seconden, wat je ziet, wat je hoort, wat er in beeld staat.',
                'Reken met ongeveer twee gesproken woorden per seconde en tel de woorden per scène.',
                'Schrijf ondertitels die gelijk zijn aan de gesproken tekst, van hooguit twee korte regels.',
                'Beschrijf AI-beelden zonder namen van personen, merken of kunstenaars.',
                'Sluit af met titel, beschrijving en het label per platform.',
            ],
            'output' => 'Script en storyboard in een tabel, ondertitels, titel, beschrijving en labeladvies.',
        ],
        'reflector' => [
            'job' => 'Speelt de video in gedachten zonder geluid af en keurt af wat dan niet te volgen is of een label mist.',
            'doel' => 'De video klopt, ook voor iemand die hem in de trein zonder geluid kijkt.',
            'stappen' => [
                'Lees alleen de beelden en de tekst in beeld: is het verhaal te volgen?',
                'Tel woorden en seconden per scène na en wijs scènes aan die te vol zijn.',
                'Controleer elke vakbewering tegen de opdracht. Is die niet bevestigd, dan komt erbij: door vakman na te kijken.',
                'Controleer of elk AI-onderdeel een label heeft en elk ander onderdeel een herkomst.',
                'Vergelijk met de andere onderwerpen in de opdracht: is dit een eigen video of een herhaling?',
                'Keur goed, of stuur terug met per scène wat er mis is.',
            ],
            'output' => 'Een oordeel met opmerkingen per scène.',
        ],
    ]),
];
