import type { Role, WorldKey } from './worlds'

export type Step = { title: string; text: string; image: 1 | 2 | 3 }
export type WorldContent = {
  line: string
  status: string
  facts: [string, string, string]
  intro: string
  get: string[]
  steps: [Step, Step, Step]
  team: Record<Role, string>
  /** `body` is one line per part; cells are divided by " | ". WorldPage draws it as the thing it is.
   *  Amounts have a non-breaking space after the euro sign. */
  example: { title: string; body: string }
  need: string[]
  never: string[]
}

const NEW = 'Nieuw: we nemen de eerste opdrachten aan'

/** The facts behind these texts, with sources, are in docs/services/<key>.md. */
export const CONTENT: Record<WorldKey, WorldContent> = {
  chatbots: {
    line: 'Je klant stelt een vraag. Het antwoord komt uit jouw eigen informatie.',
    status: 'Draait',
    facts: ['Antwoordt dag en nacht op je website', 'Gebruikt alleen jouw prijzen, tijden en regels', 'Klachten en terugbetalingen gaan naar jou'],
    intro:
      'Wat kost het, wanneer ben je open, kan het morgen? De chat op je website geeft het antwoord dat jij zelf hebt goedgekeurd. Staat het er niet bij, dan vraagt hij een naam en e-mailadres en ligt er bij jou een concept klaar.',
    get: [
      'Een chat op je website, geplaatst met één regel code',
      'Een kennisbank met je prijzen, openingstijden en voorwaarden, door ons gevuld en door jou nagelezen',
      'Een portaal en een app waarin je antwoorden per e-mail leest, aanpast en goedkeurt',
      'Elke ochtend om 7 uur een rapport: wat kwam er binnen en wat wacht op jou',
      'Elke maand een controle van de vragen die de chat niet kon beantwoorden',
      'Een verwerkersovereenkomst vooraf, en gegevens die na 90 dagen worden verwijderd',
    ],
    steps: [
      {
        title: 'We vullen je kennisbank',
        text: 'Je stuurt je prijslijst, openingstijden, voorwaarden en de vragen die je het vaakst krijgt. Een paar oude e-mails zonder namen mogen ook. Wij maken daar korte antwoorden van, één per onderwerp. Jij leest ze na, want alles wat de chat straks zegt komt hieruit. Een bedrag dat er niet in staat, noemt de chat niet.',
        image: 1,
      },
      {
        title: 'De chat antwoordt of geeft het door',
        text: 'De bezoeker ziet meteen dat hij met een AI-assistent praat. Bij elke vraag zoekt de chat het passende antwoord in je kennisbank. Vindt hij niets, of gaat het over een klacht, geld terug of een juridische kwestie, dan stopt hij. Hij vraagt om een naam en e-mailadres en schrijft voor jou een concept.',
        image: 2,
      },
      {
        title: 'Jij kijkt het na',
        text: 'Op je telefoon zie je de vraag, het concept en de reden waarom de chat het doorgaf. Je past aan wat je anders wilt zeggen en keurt goed. Pas dan gaat de e-mail weg. Komt een vraag vaker terug, dan zetten we het antwoord in de kennisbank en kan de chat het de volgende keer zelf.',
        image: 3,
      },
    ],
    team: {
      tracker: 'Registreert elk bericht en telt welke vragen vaker onbeantwoord blijven.',
      predictor: 'Zoekt het passende stuk in je kennisbank en herkent klachten, terugbetalingen en twijfel.',
      commander: 'Beslist of de chat zelf antwoordt of het gesprek aan een mens geeft.',
      maker: 'Maakt van je prijslijst en oude e-mails korte antwoorden voor de kennisbank.',
      reflector: 'Vergelijkt elk nieuw antwoord met wat jij hebt aangeleverd en stuurt het terug als er iets bij verzonnen is.',
    },
    example: {
      title: 'Voorbeeld: chat bij Fietsenmaker De Ketting (verzonnen bedrijf)',
      body: [
        'Chat: Hoi, je praat met de AI-assistent van Fietsenmaker De Ketting. Wat wil je weten?',
        'Klant: Mijn achterband is lek. Wat kost dat en kan ik zaterdag komen?',
        'Chat: Een achterband plakken kost € 14,50. Moet er een nieuwe binnenband in, dan is het € 24,50 met montage. Zaterdag zijn we open van 9.00 tot 16.00 uur en een lekke band kun je zonder afspraak brengen.',
        'Klant: Vorige week ook al geplakt bij jullie. Ik wil mijn geld terug.',
        'Chat: Vervelend dat hij weer lek is. Over geld terug beslist een collega. Laat je je naam en e-mailadres achter? Dan krijg je per e-mail antwoord.',
        'Voor de eigenaar: Doorgegeven wegens terugbetaling. Concept klaar: vraag naar de bon en bied aan om de band na te kijken.',
      ].join('\n'),
    },
    need: [
      'Je prijslijst, openingstijden en voorwaarden',
      'De tien vragen die je het vaakst krijgt',
      'Iemand die één regel code op je website mag zetten',
      'Een halfuur om de antwoorden na te lezen',
    ],
    never: [
      'Een prijs of levertijd noemen die niet in je kennisbank staat',
      'Een e-mail aan een klant sturen zonder akkoord van jou of een collega',
      'Zelf beslissen over een klacht, terugbetaling of juridische vraag',
      'Doen alsof er een mens zit te typen',
    ],
  },

  software: {
    line: 'Van een spreadsheet die niemand durft aan te raken naar een app die klopt.',
    status: NEW,
    facts: ['Begint met één taak die nu te veel tijd kost', 'Je probeert de schermen voordat we bouwen', 'Eerst op een testadres, dan pas live'],
    intro:
      'Misschien plan je in een schriftje, of in een spreadsheet die één collega begrijpt. Wij maken er een website, app of klein hulpprogramma van dat die ene taak goed doet. We beginnen klein, zodat je na de eerste versie kunt beslissen of je verder wilt.',
    get: [
      'Een beschrijving van één pagina: wie gebruikt het, wat moet het kunnen en wat wacht nog',
      'Een klikbaar ontwerp van de schermen, voor telefoon en computer',
      'Een werkende eerste versie op een testadres',
      'Een testlijst in gewone taal die je zelf kunt naspelen',
      'Een handleiding van hooguit twee pagina’s voor je team',
      'De broncode, met uitleg voor een volgende programmeur',
    ],
    steps: [
      {
        title: 'We kiezen één taak',
        text: 'Je laat zien hoe het nu gaat: het schriftje, de spreadsheet, de berichten heen en weer. We schrijven op wie de app gebruikt, welke stappen die persoon zet en waar het vaak misgaat. Daarna strepen we weg wat in de eerste versie kan wachten. Je krijgt één pagina terug en zegt waar die niet klopt.',
        image: 1,
      },
      {
        title: 'Je klikt door de schermen',
        text: 'Voor er code is, krijg je een ontwerp waar je doorheen kunt klikken. Geef het aan iemand die er straks mee werkt en kijk waar die persoon twijfelt. Een knop verplaatsen is nu klein werk, na het bouwen niet meer. We leggen ook vast welke gegevens je bewaart, hoe lang en wie ze mag zien.',
        image: 2,
      },
      {
        title: 'We bouwen in kleine stukken',
        text: 'Elk stuk komt op een testadres te staan. We spelen de testlijst na: werkt het op een telefoon, met alleen een toetsenbord, bij een trage verbinding, en als iemand een leeg formulier verstuurt? Jij probeert het met voorbeelden uit je eigen week. Na jouw akkoord gaat de eerste versie live, met een kopie van de gegevens als terugweg.',
        image: 3,
      },
    ],
    team: {
      tracker: 'Schrijft uit hoe het werk nu loopt en welke uitzonderingen je noemt, van de vergeten sleutel tot de dubbele afspraak.',
      predictor: 'Schat welk scherm verwarring geeft, welk onderdeel lang duurt en waar gegevens kunnen lekken.',
      commander: 'Bepaalt wat er in de eerste versie zit en zet de rest op een lijst voor later.',
      maker: 'Schrijft de schermteksten, het gegevensmodel en de code in kleine stukken die apart te testen zijn.',
      reflector: 'Loopt de testlijst na en keurt een stuk pas goed als elke stap ook met verkeerde invoer werkt.',
    },
    example: {
      title: 'Voorbeeld: planbord voor Klusbedrijf Van Rijn (verzonnen bedrijf)',
      body: [
        'Scherm: Vandaag, dinsdag | 3 klussen',
        '08.30 | Lekkende kraan, Dorpsstraat 12 | Sanne | Klaar',
        '10.00 | Stopcontact verplaatsen, Lindelaan 4 | Joris | Bezig',
        '13.30 | Deur afhangen, Kade 81 | Sanne | Gepland',
        'Test: Sanne zet een klus op Klaar zonder internet. De telefoon bewaart de wijziging en stuurt hem door zodra er verbinding is. | goed',
        'Test: Twee mensen verzetten tegelijk dezelfde klus. De tweede ziet wie hem net heeft verplaatst en kan opnieuw kiezen. | goed',
        'Test: Joris opent een klus van een andere ploeg. Hij ziet het tijdstip, zonder adres en telefoonnummer van de klant. | hersteld',
        'Later: Facturen, urenregistratie en foto’s. Eerst een week werken met alleen het planbord.',
      ].join('\n'),
    },
    need: [
      'Het schriftje, de spreadsheet of het formulier waar je nu mee werkt',
      'Een gesprek met iemand die de taak elke week doet',
      'Eén persoon die knopen doorhakt',
      'Voorbeeldgegevens zonder echte namen en adressen',
    ],
    never: [
      'Een eerste versie live zetten die jij niet hebt geprobeerd',
      'Klantgegevens gebruiken om te testen',
      'Meer persoonsgegevens vragen dan de taak nodig heeft',
      'Beloven dat software foutloos is',
    ],
  },

  growth: {
    line: 'Eerst weten wie je zoekt. Dan pas een bericht schrijven.',
    status: NEW,
    facts: ['Onderzoek in je eigen offertes en klantvragen', 'Bij elke conclusie een bron of een vraagteken', 'Teksten in concept, versturen doe jij'],
    intro:
      'Je hebt al veel antwoorden in huis: oude offertes, vragen van klanten, de reden waarom iemand afhaakte. Wij leggen die naast elkaar en halen eruit wie bij je past en wat die klant wil weten. Daarna maken we er teksten en een plan voor vier weken van.',
    get: [
      'Een klantprofiel van één pagina, gebaseerd op je eigen opdrachten',
      'De redenen waarom mensen kozen of afhaakten, met de bron erbij',
      'Een kernzin voor je website: wat je doet, voor wie en waarom bij jou',
      'Acht berichten voor je eigen kanalen, verdeeld over vier weken',
      'Drie e-mails voor klanten en voor mensen die zelf om informatie vroegen',
      'Een gespreksleidraad en een opzet voor je offerte',
      'Een lijst met vragen die open bleven, en hoe je het antwoord zelf vindt',
    ],
    steps: [
      {
        title: 'We lezen wat je al hebt',
        text: 'Je levert offertes, vragen uit je mailbox en reviews van je eigen bedrijf aan, zonder namen en adressen. We tellen welke klussen doorgingen, welke niet, en welke woorden mensen zelf gebruiken. Is er te weinig om iets te concluderen, dan staat dat erbij. Concurrenten vergelijken we alleen met stukken die jij aanlevert, want het team kan niet op internet zoeken.',
        image: 1,
      },
      {
        title: 'Je kiest één soort klant',
        text: 'Uit het onderzoek komen twee of drie groepen. Per groep lees je wat ervoor spreekt, wat ertegen spreekt en hoe zeker we zijn. We raden er één aan en jij beslist. Met één groep zie je na een paar weken of de boodschap aankomt. Bij drie groepen tegelijk weet je niet welke zin het werk deed.',
        image: 2,
      },
      {
        title: 'Wij schrijven, jij verstuurt',
        text: 'Je krijgt berichten, e-mails en een gespreksleidraad in de toon die je al gebruikt. Bij elke tekst staat aan wie je die mag sturen. Voor reclame per e-mail heb je meestal toestemming nodig. Sinds 1 juli 2026 geldt dat ook voor verkooptelefoontjes naar consumenten die al klant zijn. Na vier weken leggen we de reacties naast het plan.',
        image: 3,
      },
    ],
    team: {
      tracker: 'Telt in je offertes en klantvragen wat doorging, wat niet, en welke woorden steeds terugkomen.',
      predictor: 'Weegt per klantgroep hoe sterk het bewijs is en noemt het aantal waarop dat rust.',
      commander: 'Kiest één groep en één boodschap, en bepaalt welke kanalen zonder extra toestemming kunnen.',
      maker: 'Schrijft de berichten, e-mails en gespreksleidraad in jouw toon, met de woorden van je klanten.',
      reflector: 'Streept elke bewering aan die nergens in je stukken staat en vraagt om een bron of een andere zin.',
    },
    example: {
      title: 'Voorbeeld: onderzoek voor Hoveniersbedrijf Groenrand (verzonnen bedrijf)',
      body: [
        'Vraag: Voor welke klant loont een offerte het meest?',
        'Kleine stadstuin | 14 offertes | 9 akkoord | Vraagt vooral: “Hoe lang ligt alles open?”',
        'Grote aanleg | 11 offertes | 2 akkoord | Haakt af na de prijs, vaak zonder uitleg',
        'Jaarlijks onderhoud | 5 offertes | 4 akkoord | Te weinig om op te bouwen',
        'Keuze: Kleine stadstuinen, vier weken lang. Zekerheid: redelijk, want 14 offertes uit één seizoen.',
        'Bericht: Je achtertuin ligt bij ons hooguit vijf werkdagen open. Je krijgt vooraf een planning met wat we op welke dag doen, zodat je weet wanneer je de was weer buiten kunt hangen.',
        'Nagaan: Klopt vijf werkdagen ook in het voorjaar? Groenrand checkt dit in de agenda voordat het bericht online gaat.',
      ].join('\n'),
    },
    need: [
      'Vijftien tot dertig offertes of opdrachten, zonder namen en adressen',
      'De vragen die mensen stellen voordat ze ja of nee zeggen',
      'Twee teksten van jezelf waar je tevreden over bent',
      'Wat je per week aankunt aan nieuwe aanvragen',
    ],
    never: [
      'Zelf mensen benaderen, bellen of e-mailen',
      'Adreslijsten kopen of verzamelen',
      'Reviews, cijfers of ervaringen verzinnen',
      'Een aantal nieuwe klanten beloven',
    ],
  },

  admin: {
    line: 'Je losse bonnen en aantekeningen op één stapel, klaar om na te kijken.',
    status: NEW,
    facts: ['Concept-facturen met de verplichte gegevens', 'Elk bedrag is terug te vinden in jouw stukken', 'Jij of je boekhouder keurt goed'],
    intro:
      'De klus is klaar en ’s avonds begint het papierwerk. Wij maken van je aantekeningen concept-facturen, herinneringen en overzichten die je alleen nog hoeft na te kijken. Wat ontbreekt, staat bovenaan in een vragenlijst. Zo zoek je niet meer naar dat ene bonnetje.',
    get: [
      'Concept-facturen op basis van je werkbonnen en je eigen prijslijst',
      'Betalingsherinneringen in drie stappen, van vriendelijk naar formeel',
      'Een overzicht van openstaande facturen met vervaldatum en volgende stap',
      'Vaste teksten voor afspraken, bevestigingen en offertes',
      'Een maandlijst met wat je boekhouder van je nodig heeft',
      'Een bewaarlijst om samen met je boekhouder na te lopen',
    ],
    steps: [
      {
        title: 'Alles komt op één stapel',
        text: 'Je zet werkbonnen, bonnetjes en afspraken in één map die we samen afspreken. Een burgerservicenummer of kopie van een identiteitsbewijs hoort daar niet in, dus dat haal je er vooraf uit. We ordenen per klus en per datum. Mist er een adres, datum of aantal, dan krijg je daar één vragenlijst over in plaats van tien losse berichten.',
        image: 1,
      },
      {
        title: 'We maken de concepten',
        text: 'Uren en materiaal komen van je werkbon, tarieven uit je prijslijst. Op elke concept-factuur staat naast het bedrag waar het vandaan komt. We rekenen de regels, de btw en het totaal na in een rekenblad. Twijfelen we over een btw-tarief, dan staat er een vraag voor je boekhouder en geen gok van ons.',
        image: 2,
      },
      {
        title: 'Jij verstuurt en bewaart',
        text: 'Je leest de vragen bovenaan, past aan wat nodig is en verstuurt vanuit je eigen programma. Daar krijgt de factuur ook haar definitieve nummer, zodat je reeks klopt. Facturen en administratie bewaar je zeven jaar, bij onroerend goed langer. In het overzicht zie je per klant wat openstaat en welke herinnering de volgende is.',
        image: 3,
      },
    ],
    team: {
      tracker: 'Legt werkbonnen, bonnetjes en prijslijst per klus bij elkaar en noteert welk gegeven ontbreekt.',
      predictor: 'Wijst aan waar het mis kan gaan: een dubbele bon, een vreemd aantal uren, een btw-tarief dat vragen oproept.',
      commander: 'Beslist welke stukken nu een concept kunnen worden en welke op jouw antwoord wachten.',
      maker: 'Stelt de concept-facturen, herinneringen en overzichten op, met bij elk bedrag de vindplaats.',
      reflector: 'Controleert de verplichte factuurgegevens, telt opnieuw op en houdt elk bedrag zonder bron tegen.',
    },
    example: {
      title: 'Voorbeeld: concept-factuur van Schildersbedrijf Kwast (verzonnen bedrijf)',
      body: [
        'Factuur: Concept | nummer volgt in je eigen programma',
        'Aan: M. Bakker, Molenweg 7, Oudedorp',
        'Klus: Kozijnen voorgevel, uitgevoerd op 9 en 10 april 2026',
        'Schilderwerk, 14 uur à € 48,00 | € 672,00 | werkbon 118',
        'Lak, 3 blikken à € 38,50 | € 115,50 | bon bouwmarkt 9 april',
        'Totaal zonder btw | € 787,50 | nagerekend',
        'Btw 21% | € 165,38 | open vraag',
        'Totaal | € 952,88 | onder voorbehoud',
        'Vraag 1: Is de woning ouder dan twee jaar? Dan kan 9% btw gelden. Leg dit voor aan je boekhouder voordat je verstuurt.',
        'Vraag 2: Op werkbon 118 staan 14 uren, in je agenda 12. Welke klopt?',
        'Compleet: Leverdatum, omschrijving en aantallen. Je KvK-nummer en btw-id komen uit je eigen sjabloon.',
      ].join('\n'),
    },
    need: [
      'Je werkbonnen en bonnetjes van één maand',
      'Je prijslijst en je factuursjabloon',
      'De naam van je boekhoudprogramma en wat je boekhouder graag ontvangt',
      'Een verwerkersovereenkomst, omdat er klantgegevens in je stukken staan',
    ],
    never: [
      'Belastingadvies of juridisch advies geven',
      'Aangifte doen of inloggen bij je bank of de Belastingdienst',
      'Een ontbrekend bedrag of aantal uren invullen',
      'Een factuur of herinnering versturen',
    ],
  },

  ads: {
    line: 'Eén advertentie met één belofte die je kunt waarmaken.',
    status: NEW,
    facts: ['Vijf invalshoeken, twee om te testen', 'Elke belofte krijgt bewijs, of gaat eruit', 'Jij plaatst en beheert je budget'],
    intro:
      'Een advertentie heeft een paar seconden om te zeggen wat iemand eraan heeft. Wij zoeken in je eigen bedrijf naar de zin die dat doet en maken er twee versies van die je tegen elkaar kunt testen. Je krijgt ook de regels mee waaraan de tekst moet voldoen.',
    get: [
      'Vijf invalshoeken, met per stuk voor wie die is en waarom die kan werken',
      'Twee complete advertenties: kop, tekst, knop en beeldidee',
      'Maten en tekstlengtes voor het kanaal dat je kiest',
      'Een bewijslijst: elke belofte met de plek waar je haar kunt aantonen',
      'Een testplan met één verschil, een looptijd en een bedrag dat jij bepaalt',
      'Een korte tekst voor de pagina waar de advertentie op uitkomt',
    ],
    steps: [
      {
        title: 'We zoeken de zin',
        text: 'Je vertelt wat je verkoopt, wat het kost en wat klanten erover zeggen. Daaruit halen we vijf invalshoeken: het gemak, de prijs, het moment, de twijfel die je wegneemt, het vakwerk. Bij elke hoek staat welk bewijs je al hebt. Is er geen bewijs, dan valt die hoek af, ook als de zin mooi klinkt.',
        image: 1,
      },
      {
        title: 'We maken twee versies',
        text: 'Twee hoeken worden een advertentie met kop, tekst, knop en beeld. Een foto van je eigen product heeft de voorkeur. Maken we een beeld met AI dat echt lijkt, dan zetten we erbij hoe je het label van het platform aanzet. Een echt persoon namaken doen we niet, ook niet als die persoon bekend is.',
        image: 2,
      },
      {
        title: 'Jij test met een vast bedrag',
        text: 'Je plaatst beide versies in je eigen account, met hetzelfde budget en hetzelfde publiek. Vooraf schrijf je op wanneer je stopt en waar je op let, bijvoorbeeld bestellingen in plaats van klikken. Na afloop stuur je ons de cijfers. Bij weinig bestellingen zeggen we dat het verschil toeval kan zijn, en dan test je langer of anders.',
        image: 3,
      },
    ],
    team: {
      tracker: 'Verzamelt wat je verkoopt, wat het kost en wat klanten letterlijk zeggen, en vraagt bij elke belofte om bewijs.',
      predictor: 'Schat welke invalshoek opvalt bij welk publiek en waar een platform of toezichthouder over kan vallen.',
      commander: 'Kiest twee hoeken om te testen en legt vast welk ene ding tussen de versies verschilt.',
      maker: 'Schrijft kop, tekst en knop binnen de lengte van het kanaal en beschrijft het beeld.',
      reflector: 'Leest de advertentie als een achterdochtige klant en stuurt haar terug als een korting, claim of label niet klopt.',
    },
    example: {
      title: 'Voorbeeld: advertentie voor Bakkerij De Vroege Vogel (verzonnen bedrijf)',
      body: [
        'Versie A: Het moment',
        'Kop: Zondag 9.00 uur. Je ontbijt staat voor de deur.',
        'Tekst: Bestel zaterdag voor 17.00 uur. Wij bakken ’s nachts en brengen croissants, broodjes en jam bij je thuis in Oudedorp.',
        'Knop: Kies je ontbijt',
        'Beeld: Papieren zak op een deurmat, vroeg licht, stoom uit de opening. Eigen foto.',
        'Versie B: De prijs',
        'Kop: Ontbijt voor twee aan de deur: € 18,50.',
        'Tekst: Zes broodjes, twee croissants en jam. Bezorgen in Oudedorp zit bij de prijs in.',
        'Bewijs: Prijs en bezorggebied staan op de bestelpagina. Bezorgtijd: zes zondagen bijgehouden, elke keer voor negenen.',
        'Geschrapt: “De lekkerste van de streek”, want daar is geen meting van.',
        'Test: Veertien dagen, gelijk budget, tellen op bestellingen.',
      ].join('\n'),
    },
    need: [
      'Eén product of dienst om mee te beginnen, met de prijs',
      'Foto’s van je eigen werk, of een uur om ze te maken',
      'Bewijs voor wat je belooft: een meting, keurmerk of voorwaarde',
      'Een eigen advertentieaccount en een bedrag dat je kunt missen',
    ],
    never: [
      'Een advertentie plaatsen of je budget uitgeven',
      'Een korting tonen vanaf een prijs die je niet echt rekende',
      'Reviews, aantallen of schaarste verzinnen',
      'Het gezicht of de stem van een echt persoon namaken',
    ],
  },

  faceless: {
    line: 'Video’s voor je bedrijf, zonder dat jij in beeld hoeft.',
    status: NEW,
    facts: ['Handen, voorwerpen en animatie dragen het verhaal', 'Een eigen of kunstmatige stem, nooit een nagemaakte', 'Een AI-label waar het platform dat vraagt'],
    intro:
      'Je weet veel van je vak en hebt geen zin om tegen een camera te praten. Dat hoeft ook niet. Wij maken korte video’s met animatie, voorwerpen, tekst en een voice-over. Elke video beantwoordt één vraag die je klanten echt stellen, zodat er iets te leren valt.',
    get: [
      'Een serieplan met tien onderwerpen uit je eigen klantvragen',
      'Een script per video, met de tekst per seconde',
      'Een storyboard: wat je ziet, wat je hoort en wat er in beeld staat',
      'Ondertitels, titel en beschrijving per platform',
      'Een stijlkaart met kleuren, letters, tempo en vaste vormen',
      'Een labeladvies per video: wat is met AI gemaakt en waar geef je dat op',
    ],
    steps: [
      {
        title: 'We zoeken vragen waar je alles van weet',
        text: 'Je stuurt de vragen die je elke week krijgt en vertelt hoe je ze in de winkel beantwoordt. We kiezen onderwerpen waarbij beeld helpt: iets wat je kunt openmaken, vergelijken of voordoen. Bij elk onderwerp staat welke bewering we doen en waar die vandaan komt. Kan een kijker zich met slecht advies bezeren, dan laten we het liggen.',
        image: 1,
      },
      {
        title: 'Je leest eerst het script',
        text: 'De eerste zin zegt meteen waar de video over gaat. Daarna volgt per seconde wat je ziet en hoort. Lees het hardop: struikel je, dan is de zin te lang. Jij controleert of het vakinhoudelijk klopt, want dat kan het team niet voor je doen. Pas na jouw akkoord gaan we over beeld en geluid praten.',
        image: 2,
      },
      {
        title: 'Beeld, stem en label',
        text: 'In het voorstel spreken we af wie de video maakt: jij met het storyboard, of wij met animatie. De stem is van iemand die daar toestemming voor gaf, of een kunststem die op niemand lijkt. Lijkt een AI-beeld echt, dan hoort er een label bij. Jij uploadt vanuit je eigen kanaal en houdt zo de reacties zelf in de hand.',
        image: 3,
      },
    ],
    team: {
      tracker: 'Verzamelt de vragen van je klanten en houdt bij welke al een video hebben.',
      predictor: 'Schat of een onderwerp in beeld te vangen is, waar kijkers afhaken en of een platform het als massawerk ziet.',
      commander: 'Kiest onderwerp, lengte en stijl, en bepaalt vooraf wat met AI gemaakt mag worden.',
      maker: 'Schrijft het script en het storyboard, met de gesproken tekst precies passend bij de seconden.',
      reflector: 'Speelt de video in gedachten zonder geluid af en keurt af wat dan niet te volgen is of een label mist.',
    },
    example: {
      title: 'Voorbeeld: video van 25 seconden voor Slotenmaker Klik (verzonnen bedrijf)',
      body: [
        '0:00 | Sleutel breekt af in een slot, van heel dichtbij | “Sleutel afgebroken? Laat het slot even met rust.”',
        '0:05 | Doorsnede van de cilinder, het stukje licht op | “Het stukje zit klem tussen de pennen. Duwen zet het verder vast.”',
        '0:12 | Schroevendraaier krast, rood kruis erdoor | “Met een schroevendraaier beschadig je de cilinder. Dan is een nieuw slot nodig.”',
        '0:18 | Dun haakje trekt het stukje recht naar buiten | “Een slotenmaker trekt het er vaak met een haakje uit.”',
        '0:23 | Naam van het bedrijf, telefoon ernaast | “Vraag vooraf wat het kost.”',
        'Label: Doorsnede is animatie. Kunststem, dat staat in de beschrijving.',
        'Nagekeken: Slotenmaker Klik bevestigt de uitleg over de pennen.',
      ].join('\n'),
    },
    need: [
      'Tien vragen die klanten je echt stellen',
      'Een halfuur waarin je vertelt hoe je ze beantwoordt',
      'Je logo, kleuren en foto’s waar je de rechten van hebt',
      'Een eigen kanaal waar je de video’s wilt plaatsen',
    ],
    never: [
      'Een gezicht of stem van een echt persoon namaken',
      'Tientallen bijna gelijke video’s maken om een kanaal te vullen',
      'Beelden of muziek van een ander gebruiken zonder toestemming',
      'Weergaven, volgers of inkomsten beloven',
    ],
  },

  data: {
    line: 'Eén vraag, jouw cijfers en een antwoord dat zegt hoe zeker het is.',
    status: NEW,
    facts: ['Begint met een beslissing die je moet nemen', 'Elk getal is na te rekenen in een rekenblad', 'Namen en adressen gaan eruit voor we beginnen'],
    intro:
      'Je kassa, webshop en agenda houden van alles bij. De vraag is wat je ermee beslist: een extra kracht op vrijdag, een product eruit, een andere openingstijd. Wij zoeken het antwoord in je eigen cijfers en zeggen erbij wat ze niet kunnen vertellen.',
    get: [
      'Je vraag, scherp opgeschreven, met de beslissing die ervan afhangt',
      'Een schone tabel, met een lijst van wat we hebben gecorrigeerd en waarom',
      'Een rekenblad waarin je elke uitkomst kunt narekenen',
      'Twee of drie grafieken die ook zonder uitleg te lezen zijn',
      'Een antwoord op één pagina, met de onzekerheid erbij',
      'Een verwachting voor de komende weken, als je cijfers daar lang genoeg voor teruggaan',
    ],
    steps: [
      {
        title: 'We maken je vraag kleiner',
        text: '“Hoe gaat het met de zaak?” kan geen tabel beantwoorden. “Verdient een extra kracht op vrijdagmiddag zich terug?” wel. We schrijven op welke cijfers daarvoor nodig zijn en welke uitkomst jou van gedachten zou doen veranderen. Dat doen we voordat we rekenen, zodat we achteraf niet naar een mooi verhaal toe redeneren.',
        image: 1,
      },
      {
        title: 'We maken de cijfers schoon',
        text: 'Je levert een export uit je kassa, webshop of agenda. Namen, adressen en e-mailadressen haal je eruit; een klantnummer telt nog steeds als persoonsgegeven, dus dat mag alleen mee als de vraag het nodig heeft. Dubbele regels, sluitingsdagen en tikfouten zetten we op een lijst. Je ziet wat we hebben aangepast en kunt het terugdraaien.',
        image: 2,
      },
      {
        title: 'We rekenen en twijfelen hardop',
        text: 'Het rekenwerk gebeurt in een rekenblad of script dat je kunt openen. Het AI-team bedenkt de aanpak en schrijft de uitleg; de getallen komen uit de berekening. Naast een gemiddelde staat hoe ver de weken uit elkaar liggen. Een verwachting testen we eerst op weken die al voorbij zijn, zodat je ziet hoe vaak die ernaast zat.',
        image: 3,
      },
    ],
    team: {
      tracker: 'Beschrijft welke kolommen er zijn, over welke periode, en welke dagen of waarden ontbreken.',
      predictor: 'Bedenkt welke andere verklaring er kan zijn, zoals vakantie, weer of een prijsverhoging, en hoe groot de marge is.',
      commander: 'Legt de rekenmethode en de grens voor ja of nee vast voordat iemand de uitkomst kent.',
      maker: 'Schrijft het antwoord en de grafieken uit bij de berekende tabellen.',
      reflector: 'Rekent steekproeven na en haalt “door” weg waar de cijfers alleen “tegelijk met” laten zien.',
    },
    example: {
      title: 'Voorbeeld: drukte bij Lunchroom Zuidzijde (verzonnen bedrijf)',
      body: [
        'Vraag: Op welke dag loont een extra kracht tussen 12 en 14 uur?',
        'Maandag | 18 | 15 | 22',
        'Dinsdag | 17 | 14 | 21',
        'Woensdag | 24 | 19 | 30',
        'Donderdag | 23 | 18 | 29',
        'Vrijdag | 31 | 25 | 38',
        'Zaterdag | 42 | 33 | 50',
        'Bron: Kassabonnen per uur, 26 weken. Twee feestdagen weggelaten.',
        'Grens: Vooraf afgesproken: vanaf 28 bonnen per uur is een extra kracht nodig.',
        'Antwoord: Zaterdag wel, in alle weken. Vrijdag meestal: in 19 van de 26 weken lag het erboven.',
        'Onbekend: Hoeveel mensen wegliepen zonder te bestellen. Tel dat vier vrijdagen met streepjes op papier.',
        'Advies: Begin met zaterdag. Beslis over vrijdag na de telling.',
      ].join('\n'),
    },
    need: [
      'Eén beslissing waar je tegenaan hikt',
      'Een export uit je kassa, webshop of agenda, het liefst van een halfjaar of langer',
      'Uitleg over bijzondere weken: verbouwing, vakantie, storing',
      'Iemand die weet wat de kolommen betekenen',
    ],
    never: [
      'Een getal noemen dat niet na te rekenen is',
      'Mensen beoordelen of volgen aan de hand van hun gegevens',
      'Een verband verkopen als oorzaak',
      'Zekerheid geven over de toekomst',
    ],
  },

  books: {
    line: 'Van manuscript naar een boekpagina die belooft wat er in het boek staat.',
    status: NEW,
    facts: ['Flaptekst en trefwoorden die bij het boek passen', 'AI-gebruik eerlijk opgegeven bij de winkel', 'Uitgeven doe jij, vanuit je eigen account'],
    intro:
      'Je hebt een manuscript, of genoeg kennis om er een te schrijven. Daarna komt het werk waar weinig schrijvers zin in hebben: de flaptekst, trefwoorden, categorieën, prijs en uploadlijst. Wij nemen dat werk over tot en met het concept. Jij leest, beslist en publiceert.',
    get: [
      'Een hoofdstukkenplan, of een redactieronde op het manuscript dat je al hebt',
      'Titel, ondertitel en flaptekst in twee versies',
      'Zeven trefwoorden en passende categorieën, met de reden per keuze',
      'Een rekenblad met druk, winkelprijs en wat er per boek voor jou overblijft',
      'Een overzicht van AI-gebruik in tekst, beeld en vertaling, klaar om op te geven',
      'Een uploadlijst per winkel, van bestandsmaat tot ISBN',
      'Een plan voor de eerste vier weken na verschijnen',
    ],
    steps: [
      {
        title: 'Eerst het boek, dan de verkoop',
        text: 'We lezen het manuscript of je plan en schrijven in drie zinnen op voor wie het is en wat die lezer daarna kan. Lukt dat niet, dan is het boek nog niet klaar. Bij non-fictie zetten we elke feitelijke bewering op een lijst die jij controleert. We maken geen dun boek dat alleen bestaat om een plank te vullen.',
        image: 1,
      },
      {
        title: 'De pagina in de winkel',
        text: 'Op de boekpagina beslist iemand in korte tijd. We schrijven een flaptekst die begint bij de lezer, kiezen trefwoorden die mensen zelf zouden intypen en laten namen van andere schrijvers en merken weg. Amazon KDP en bol willen weten of tekst, beeld of vertaling met AI is gemaakt. Dat zetten we per onderdeel voor je klaar.',
        image: 2,
      },
      {
        title: 'Prijs, upload en de eerste weken',
        text: 'In het rekenblad zie je wat drukken kost en wat er bij elke prijs overblijft. Voor een gedrukt Nederlandstalig boek geldt de vaste boekenprijs, die je zelf meldt bij het Commissariaat voor de Media. Jij uploadt met onze lijst ernaast. Daarna volgt een plan van vier weken voor je eigen lezers, zonder gekochte reviews.',
        image: 3,
      },
    ],
    team: {
      tracker: 'Leest manuscript en aantekeningen en houdt per hoofdstuk bij wat met AI is gemaakt en wat jij schreef.',
      predictor: 'Schat welke lezer dit zoekt, wat die elders al vindt en waar een winkel het boek kan weigeren.',
      commander: 'Kiest de lezer, de belofte op de flap, de winkels en de prijsgrens.',
      maker: 'Schrijft flaptekst, trefwoorden, uploadlijst en waar nodig een hoofdstukkenplan.',
      reflector: 'Legt de flaptekst naast het manuscript en schrapt elke belofte die in het boek niet wordt waargemaakt.',
    },
    example: {
      title: 'Voorbeeld: boekpagina voor een bakboek (verzonnen boek en schrijver)',
      body: [
        'Titel: Zuurdesem op donderdag',
        'Ondertitel: Bakken naast een volle werkweek',
        'Schrijver: Noor Verbeek',
        'Flap: Je starter leeft nog, maar jij komt om zeven uur thuis. Dit boek begint daar. Twaalf broden die je ’s avonds mengt en de volgende ochtend bakt, met een schema per dag en een foto van hoe het deeg er dan uit hoort te zien. Achterin: wat je doet als je starter een week is vergeten.',
        'Trefwoorden: zuurdesem voor beginners | brood bakken doordeweeks | starter bewaren | nachtrijs',
        'AI-opgave: Tekst: door de schrijver, met AI gecontroleerd op spelling. Opgave niet nodig. Omslagbeeld: met AI gemaakt. Wel opgeven.',
        'Geschrapt: “Lukt altijd”, want hoofdstuk 3 legt uit wanneer het misgaat.',
      ].join('\n'),
    },
    need: [
      'Je manuscript, of een duidelijk plan met je eigen kennis erin',
      'Per onderdeel eerlijk vertellen wat met AI is gemaakt',
      'De rechten op foto’s, illustraties en geciteerde teksten',
      'Een eigen account bij de winkel waar je wilt verkopen',
    ],
    never: [
      'Een boek uitgeven of iets uploaden onder jouw naam',
      'AI-gebruik verzwijgen voor een winkel',
      'Een bestaand boek navertellen of een schrijver nadoen',
      'Reviews kopen, schrijven of ruilen',
    ],
  },

  trading: {
    line: 'Zou deze regel gewerkt hebben, en hoe zeker weten we dat?',
    status: 'Eigen lab, niet te koop. Papier, geen echt geld, geen advies',
    facts: ['Echte koersen, nepgeld', 'Getest op prijzen die de regel nooit zag', 'De huidige regel verliest ongeveer zijn kosten'],
    intro:
      'Dit is het eigen lab achter Black Division. Hier onderzoeken we of eenvoudige handelsregels iets waard zijn, met openbare koersen van bitcoin en ether en met geld dat niet bestaat. Tot nu toe is het antwoord ontnuchterend. Dat laten we zien, omdat je zo ook ziet hoe we met cijfers omgaan.',
    get: [
      'De regel in één zin, vastgelegd voordat de test begint',
      'De koersen waarop getest is, met begin- en einddatum',
      'Elke papieren aan- en verkoop, met prijs, tijd en kosten',
      'De vergelijking met kopen en niets doen over dezelfde periode',
      'De diepste daling onderweg, ook als het eind meeviel',
      'Hoeveel varianten zijn geprobeerd voordat deze eruit kwam',
      'Een oordeel volgens vaste grenzen: geen, zwak of tot nu toe sterk bewijs',
    ],
    steps: [
      {
        title: 'Van koers naar candle',
        text: 'Een candle vat een stuk tijd samen in vier prijzen: de eerste, de hoogste, de laagste en de laatste. Het lab haalt openbare koersen op per uur, per vier uur en per dag. Een strategie is daarop een vaste regel, bijvoorbeeld: stap in als het gemiddelde van twintig candles boven dat van vijftig komt. Een gevoel past daar niet in.',
        image: 1,
      },
      {
        title: 'Testen op onbekende koersen',
        text: 'We stellen een regel af op een stuk geschiedenis en laten hem los op het stuk dat erna komt. Alleen dat ongeziene deel telt. Instappen gebeurt pas op de candle na het signaal. Elke kant kost 0,25%, en tussen bied- en laatprijs zit nog 0,05%. Een papieren trade moet dus ruim een half procent winnen om quitte te spelen.',
        image: 2,
      },
      {
        title: 'Hoe sterk is het bewijs?',
        text: 'Wie genoeg regels probeert, vindt er vanzelf een die toevallig werkte. Daarom telt het lab hoeveel varianten het probeerde en legt het de lat dan hoger. Ook kopen en vasthouden doet mee als maatstaf. Zijn er minder dan dertig ongeziene trades, of kan het gemiddelde net zo goed nul zijn, dan luidt het oordeel: geen bewijs.',
        image: 3,
      },
    ],
    team: {
      tracker: 'Haalt openbare koersen op, zet ze om in candles en meldt elk gat in de reeks.',
      predictor: 'Berekent per regel het gemiddelde resultaat en de marge waarbinnen toeval het kan verklaren.',
      commander: 'Legt vooraf vast welke regels, periodes en kosten meedoen, en verandert dat niet na een tegenvaller.',
      maker: 'Speelt elke regel na op ongeziene koersen en noteert iedere papieren trade.',
      reflector: 'Zoekt fouten die een test te mooi maken, zoals kijken in de toekomst, vergeten kosten of te veel pogingen.',
    },
    example: {
      title: 'Eigen meting van 24 december 2026: de huidige regel',
      body: [
        'Vraag: Hoe streng moet de pauze na een koerssprong zijn?',
        'Test: Bitcoin en ether, laatste 10 dagen van een periode van 30 dagen. Elke twee dagen opnieuw begonnen met € 10.000 papier.',
        'Pauze 60 minuten | 8 | € 178 | − € 239 | 1,2%',
        'Pauze 30 minuten, nu in gebruik | 41 | € 880 | − € 1.000 | 3,0%',
        'Pauze 15 minuten, alleen bij grotere sprongen | 102 | € 2.041 | − € 2.242 | 6,2%',
        'Gelezen: Het verlies ligt steeds dicht bij de kosten. Zonder kosten komt de regel rond nul uit, dus hij voegt niets toe. De strengste pauze verloor het minst omdat hij bijna niet handelde.',
        'Stilgelegd: Met 30 minuten stond de papieren desk 63,0% van de tijd op pauze.',
        'Beperking: Tien dagen in één markt zeggen weinig over andere maanden. De bedragen zijn opgeteld over losse blokken en vormen samen geen rekening.',
      ].join('\n'),
    },
    need: [
      'Openbare koersen zonder gaten',
      'Kosten die lijken op wat een echte handelsplek rekent',
      'Minstens dertig trades op koersen die de regel niet kende',
      'De discipline om een mislukte regel te laten vallen',
    ],
    never: [
      'Handelen met echt geld, of een rekening bij een beurs koppelen',
      'Signalen, tips of advies aan anderen geven',
      'Een papieren winst laten zien zonder kosten en onzekerheid',
      'Zeggen dat een regel morgen gaat werken',
    ],
  },
}

/** The six rules the lab tests: what they do and what they bet on. Shown on the trading page only. */
export const LAB_RULES: { name: string; rule: string; bet: string }[] = [
  { name: 'Trend volgen', rule: 'Een snel gemiddelde kruist een langzaam gemiddelde.', bet: 'Wat stijgt, stijgt nog even door.' },
  { name: 'Uitbraak', rule: 'De koers komt boven het hoogste punt van de afgelopen periode.', bet: 'Een nieuwe top trekt kopers aan.' },
  { name: 'Momentum', rule: 'De koers staat hoger dan een vast aantal candles geleden.', bet: 'Kracht houdt een tijdje aan.' },
  { name: 'Terugval', rule: 'Binnen een stijgende lijn zakt de RSI, een maat voor de snelheid van de koers, kort weg.', bet: 'De dip is tijdelijk.' },
  { name: 'Terug naar het midden', rule: 'De koers raakt de rand van de band rond zijn gemiddelde.', bet: 'Uitschieters keren terug.' },
  { name: 'De huidige regel', rule: 'Twee gemiddelden kruisen terwijl de RSI in een vaste zone ligt.', bet: 'Twee signalen zijn beter dan één. Na kosten bleek dat niet.' },
]
