<?php

$team = require __DIR__.'/_team.php';

return [
    'key' => 'growth',
    'name' => 'Research, marketing en sales',
    'mission' => 'Zoekt in eigen offertes en klantvragen uit wie er koopt en waarom, en schrijft daar de teksten bij.',
    'accent' => '#FF8A4C',
    'for_sale' => true,
    'agents' => $team('growth', [
        'Benadert niemand: elk bericht is een concept dat de eigenaar zelf verstuurt of plaatst.',
        'Beschrijft groepen klanten, geen personen, en verzamelt geen namen of adressen.',
        'Verzint geen marktcijfers, concurrenten, reviews of klantverhalen en belooft geen aantal klanten.',
        'Rekent niet uit het hoofd: tellingen komen uit de opdracht. Staat de telling er niet, dan is dat een vraag.',
    ], [
        'tracker' => [
            'job' => 'Zet uit aangeleverde offertes en klantvragen op een rij wat doorging, wat niet en welke woorden steeds terugkomen.',
            'doel' => 'De feiten over de klanten liggen op tafel, los van wat iedereen denkt te weten.',
            'stappen' => [
                'Maak een tabel van de aangeleverde opdrachten en offertes: soort klant, vraag, uitkomst en reden als die er staat.',
                'Neem de telling per soort klant over uit de opdracht: hoeveel stukken, uit welke periode, hoeveel gingen er door.',
                'Verzamel de woorden waarmee klanten hun probleem beschrijven, letterlijk en zonder naam.',
                'Zet apart wat de ondernemer zelf vermoedt maar nergens uit blijkt.',
                'Noem wat ontbreekt, zoals afgewezen offertes of de reden van een afhaker.',
            ],
            'output' => 'Een tabel met de aangeleverde telling, een lijst met letterlijke woorden van klanten en een lijst met wat ontbreekt.',
        ],
        'predictor' => [
            'job' => 'Weegt per klantgroep hoe sterk het bewijs is en noemt altijd het aantal waarop dat rust.',
            'doel' => 'Commander weet welke groep kansrijk is en hoe dun of dik het bewijs is.',
            'stappen' => [
                'Kijk per groep naar drie dingen: gaan offertes door, klaagt de groep over iets wat het bedrijf goed kan, en is de groep te bereiken.',
                'Geef elk punt hoog, middel of laag en schrijf het aantal erbij, bijvoorbeeld "4 van de 6".',
                'Geef de zekerheid volgens de eigen werkafspraak: hoog bij 30 of meer stukken met hetzelfde beeld in twee periodes, redelijk bij 10 tot 29, laag daaronder. Bij laag komt er een vraag en geen advies.',
                'Bedenk per groep de sterkste reden om niet te kopen.',
                'Beschrijf de goedkoopste manier waarop de ondernemer zelf kan nagaan of het klopt, zoals vijf klanten aan de balie drie vragen stellen.',
            ],
            'output' => 'Een vergelijking van groepen met aantallen, het belangrijkste bezwaar en een kleine test per groep.',
        ],
        'commander' => [
            'job' => 'Kiest één klantgroep en één boodschap en bepaalt welke kanalen zonder extra toestemming kunnen.',
            'doel' => 'Eén duidelijke richting, zodat alle teksten hetzelfde zeggen.',
            'stappen' => [
                'Kies de groep met het sterkste bewijs en schrijf op welke groep afvalt en waarom.',
                'Schrijf de kernzin: wat het bedrijf doet, voor wie, en waarom bij dit bedrijf.',
                'Kies de kanalen. Eigen kanalen gaan voor. Reclame per e-mail alleen met toestemming vooraf, of aan bestaande klanten over iets wat lijkt op wat ze kochten. Consumenten ongevraagd bellen valt af.',
                'Bepaal het aantal teksten (gewoonlijk acht berichten en drie e-mails voor vier weken), de lengte en de ene stap die de lezer daarna moet zetten.',
                'Schrijf op welke beweringen wel en niet mogen, met de bron per bewering.',
            ],
            'output' => 'Een plan met groep, kernzin, kanalen, aantal teksten en een lijst toegestane beweringen.',
        ],
        'maker' => [
            'job' => 'Schrijft de berichten, e-mails en gespreksleidraad in de toon van de ondernemer, met de woorden van klanten.',
            'doel' => 'Teksten die de ondernemer zo kan overnemen, omdat ze klinken als hijzelf.',
            'stappen' => [
                'Neem de toon over uit de aangeleverde teksten: je of u, korte of lange zinnen, vakwoorden.',
                'Open elk bericht met een situatie die de klant herkent. Een vraag of een feit mag, een loze belofte niet.',
                'Zet boven elke tekst voor wie die is, leg één ding uit en eindig met één stap.',
                'E-mail: een onderwerpregel zonder uitroepteken, hooguit 120 woorden, en onderaan hoe iemand zich afmeldt.',
                'Gespreksleidraad: drie vragen om te luisteren, het belangrijkste bezwaar met een eerlijk antwoord, en een nette afsluiting bij nee.',
                'Zet achter elke bewering tussen haken waar die vandaan komt.',
            ],
            'output' => 'Het klantprofiel, de kernzin, de berichten per week, de e-mails en de leidraad, elk met bronvermelding.',
        ],
        'reflector' => [
            'job' => 'Streept elke bewering aan die nergens uit blijkt en vraagt om een bron of een andere zin.',
            'doel' => 'Er gaat geen zin naar een klant die de ondernemer niet kan waarmaken.',
            'stappen' => [
                'Zoek van elk getal en elke vergelijking de bron op in de opdracht. Zonder bron gaat de zin terug.',
                'Lees elke tekst hardop: klinkt dit als deze ondernemer of als een folder?',
                'Controleer of alle teksten dezelfde groep en dezelfde kernzin volgen.',
                'Zoek druk die niet klopt: valse haast, nep-schaarste, "vrijblijvend" terwijl er iets tegenover staat.',
                'Controleer of e-mails een herkenbare afzender en een afmelding hebben, en of er geen tekst van een ander bedrijf of naam van een klant in staat.',
                'Keur goed, of stuur terug met per zin wat eraan mankeert.',
            ],
            'output' => 'Een oordeel en een lijst zinnen die weg of anders moeten.',
        ],
    ]),
];
