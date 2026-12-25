<?php

/**
 * Writes web/src/demo/data.json: made-up example data in the exact shapes of the API, for the static demo on
 * GitHub Pages. It runs on a throwaway in-memory database, so nothing from a real database can end up online.
 *
 *     php scripts/demo_snapshot.php [other file to write to]
 */

use App\Models\Action;
use App\Models\AgentEvent;
use App\Models\ChatMessage;
use App\Models\ContactSubmission;
use App\Models\Conversation;
use App\Models\KnowledgeEntry;
use App\Models\PaperEquityPoint;
use App\Models\Report;
use App\Models\User;
use App\Services\Trading\Ledger;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;

// A cached config (artisan config:cache) would ignore all of this, so it is pointed at a file that does not exist.
foreach (['APP_CONFIG_CACHE' => 'bootstrap/cache/demo-snapshot-has-no-config-cache.php', 'APP_ENV' => 'local', 'DB_CONNECTION' => 'sqlite', 'DB_DATABASE' => ':memory:', 'DB_URL' => '', 'CACHE_STORE' => 'array', 'SESSION_DRIVER' => 'array', 'QUEUE_CONNECTION' => 'sync', 'MAIL_MAILER' => 'array'] as $key => $value) {
    putenv("$key=$value");
    $_ENV[$key] = $_SERVER[$key] = $value;
}

$api = dirname(__DIR__).'/api';
require "$api/vendor/autoload.php";
$app = require "$api/bootstrap/app.php";
$kernel = $app->make(Kernel::class);
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

// This script fills tables and rewrites the event log, so it asks the open connection itself, not only the config:
// SQLite reports an empty file name for a database in memory. Called before the first write and before the delete.
$onlyInMemory = function (bool $empty = false) {
    $db = Illuminate\Support\Facades\DB::connection();
    if ($db->getDriverName() !== 'sqlite' || $db->getDatabaseName() !== ':memory:'
        || array_filter(array_column($db->select('PRAGMA database_list'), 'file'))
        || ($empty && $db->select("select 1 from sqlite_master where type = 'table'"))) {
        fwrite(STDERR, "Refused: this is not an empty in-memory database. Nothing was changed.\n");
        exit(1);
    }
};
$onlyInMemory(empty: true);

// Sending a proposal stores its PDF: here in a throwaway folder.
$files = sys_get_temp_dir().'/bd-demo-'.bin2hex(random_bytes(4));
config(['filesystems.disks.local.root' => $files]);
register_shutdown_function(fn () => Illuminate\Support\Facades\File::deleteDirectory($files));

$now = Carbon::parse('2026-12-23 08:00:00', 'UTC');
Carbon::setTestNow($now);
$at = function (int $minutesAgo, callable $make) use ($now) {
    Carbon::setTestNow($now->copy()->subMinutes($minutesAgo));
    $result = $make();
    Carbon::setTestNow($now);

    return $result;
};

Artisan::call('migrate', ['--force' => true]);
Artisan::call('blackdivision:sync-company');
$owner = User::create(['name' => 'Demo-eigenaar', 'email' => 'eigenaar@example.test', 'password' => bin2hex(random_bytes(16)), 'role' => 'owner']);
User::create(['name' => 'Sanne (voorbeeld)', 'email' => 'sanne@example.test', 'password' => bin2hex(random_bytes(16)), 'role' => 'manager']);
User::create(['name' => 'Milan (voorbeeld)', 'email' => 'milan@example.test', 'password' => bin2hex(random_bytes(16)), 'role' => 'viewer']);

foreach ([
    ['faq', 'Wat doet Black Division', 'Black Division bouwt en beheert AI-klantenservice voor kleine bedrijven. Een team van drie AI-agents beantwoordt vragen in de chat op je website, vat het contactformulier samen en zet antwoorden klaar die jij goedkeurt.'],
    ['faq', 'Hoe werkt de chatbot', 'De chatbot antwoordt alleen met informatie uit jouw eigen kennisbank, zoals je prijzen, openingstijden en voorwaarden. Weet de chatbot iets niet zeker, dan neemt een medewerker het gesprek over.'],
    ['faq', 'Goedkeuren van antwoorden', 'Er gaat geen e-mail naar een klant zonder dat jij of je team het antwoord hebt goedgekeurd. Goedkeuren kan in het portaal of in de app op je telefoon.'],
    ['faq', 'Ochtendrapport', 'Elke ochtend om 07:00 krijg je een rapport van één pagina met wat er is binnengekomen en wat op jouw goedkeuring wacht.'],
    ['pricing', 'Prijzen', 'De inrichting kost eenmalig € 250 tot € 500 en het abonnement kost € 49 tot € 99 per maand. Deze prijzen zijn indicatief en inclusief btw: na een gratis kennismaking krijg je een vaste prijs voor de inrichting en een vast bedrag per maand.'],
    ['policy', 'Privacy', 'Gegevens uit de chat en het contactformulier gebruiken we alleen om je vraag te beantwoorden. We verwijderen ze na 90 dagen.'],
    ['brand_voice', 'Toon', 'We schrijven kort, zakelijk en eerlijk. We beloven nooit iets wat niet in de kennisbank staat.'],
    ['sop', 'Nieuwe klant', 'Eerst de verwerkersovereenkomst, dan pas gegevens laden. Daarna kennisbank vullen, chat testen en live zetten.'],
] as [$category, $title, $body]) {
    KnowledgeEntry::create(compact('category', 'title', 'body') + ['is_active' => true]);
}

$talks = [
    [40, 'answered', 'Voorbeeldklant Noor', [['visitor', 'Kan de chat ook in het weekend antwoorden?'], ['bot', 'Ja. De chat werkt dag en nacht en antwoordt vanuit je eigen kennisbank. Weet hij iets niet zeker, dan neemt een medewerker het over.']]],
    [190, 'handoff', 'Voorbeeldklant Daan', [['visitor', 'Ik ben niet tevreden over de laatste factuur.'], ['bot', 'Dat laat ik graag door een medewerker bekijken. Mag ik je naam en e-mailadres?']]],
    [1500, 'answered', null, [['visitor', 'Wat kost het per maand?'], ['bot', 'De prijs hangt af van je bedrijf en het aantal gesprekken. Na een gratis kennismaking krijg je een vaste prijs.']]],
    [2900, 'answered', null, [['visitor', 'Hoe lang bewaren jullie mijn gegevens?'], ['bot', 'We verwijderen gegevens uit de chat na 90 dagen.']]],
    [4400, 'answered', 'Voorbeeldklant Iris', [['visitor', 'Kan ik antwoorden zelf nog aanpassen?'], ['bot', 'Ja. Je kunt elk voorstel aanpassen voordat je het goedkeurt.']]],
];
$made = [];
foreach ($talks as $i => [$ago, $status, $name, $lines]) {
    $made[] = $at($ago, function () use ($i, $status, $name, $lines) {
        $c = Conversation::create(['session_id' => "demo-$i", 'status' => $status, 'visitor_name' => $name, 'visitor_email' => $name ? 'bezoeker'.$i.'@example.test' : null, 'consent_at' => $name ? now() : null, 'message_count' => count($lines)]);
        foreach ($lines as [$role, $text]) {
            ChatMessage::create(['conversation_id' => $c->id, 'role' => $role, 'text' => $text]);
        }
        AgentEvent::record('tracker', $status === 'handoff' ? 'chat.handed_off' : 'chat.answered', $status === 'handoff' ? 'Klacht herkend, gesprek overgedragen' : 'Vraag beantwoord vanuit de kennisbank');

        return $c;
    });
}

$forms = [
    [75, 'Fietsenzaak De Spaak (voorbeeld)', 'despaak@example.test', 'Wij krijgen elke avond dezelfde vragen over openingstijden en reparaties. Kunnen jullie dat automatiseren?', 'new', null],
    [320, 'Kapsalon Lok (voorbeeld)', 'lok@example.test', 'Graag een offerte voor de chat op onze website, twee vestigingen.', 'in_progress', $owner->id],
    [1700, 'Garage Van Dam (voorbeeld)', 'vandam@example.test', 'Kan de chat ook afspraken voor een APK aannemen?', 'answered', $owner->id],
    [3100, 'Schoonmaakbedrijf Glans (voorbeeld)', 'glans@example.test', 'Hoe werkt het goedkeuren op de telefoon precies?', 'closed', null],
];
$submissions = [];
foreach ($forms as [$ago, $name, $email, $message, $status, $assigned]) {
    $row = compact('name', 'email', 'message', 'status');
    $submissions[] = $at($ago, fn () => ContactSubmission::create($row + ['consent_at' => now(), 'form' => 'contact', 'assigned_to' => $assigned]));
}

$at(74, fn () => Action::create(['type' => 'email_reply', 'status' => 'pending', 'proposed_by' => 'commander', 'reason' => 'answer to contact form', 'payload' => ['contact_submission_id' => $submissions[0]->id, 'to' => 'despaak@example.test', 'subject' => 'Je vraag aan Black Division', 'suggested_reply' => "Hoi,\n\nDank je voor je bericht. Openingstijden en reparaties zijn precies de vragen die de chat goed aankan, zolang ze in je kennisbank staan. Zullen we een kennismaking van 30 minuten plannen?\n\nGroet,\nBlack Division"]]));
$at(188, fn () => Action::create(['type' => 'chat_handoff', 'status' => 'pending', 'proposed_by' => 'commander', 'reason' => 'complaint', 'payload' => ['conversation_id' => $made[1]->id, 'question' => 'Ik ben niet tevreden over de laatste factuur.', 'suggested_reply' => 'Vervelend om te horen, Daan. Ik kijk de factuur vandaag na en kom er morgen op terug.']]));
$at(600, fn () => Action::create(['type' => 'kb_suggestion', 'status' => 'pending', 'proposed_by' => 'commander', 'reason' => 'asked 3 times without an answer', 'payload' => ['title' => 'Werkt de chat ook op mijn telefoon?', 'body' => 'Ja. De chat past zich aan het scherm van je telefoon aan.', 'question' => 'Werkt de chat ook op mijn telefoon?']]));
foreach ([[1690, 'done'], [2000, 'done'], [3000, 'rejected'], [4300, 'done']] as [$ago, $status]) {
    $at($ago, fn () => Action::create(['type' => 'email_reply', 'status' => $status, 'proposed_by' => 'commander', 'reason' => 'answer to contact form', 'payload' => ['contact_submission_id' => $submissions[2]->id, 'to' => 'vandam@example.test', 'subject' => 'Je vraag', 'suggested_reply' => 'Voorbeeldantwoord.'], 'decided_by' => $owner->id, 'decided_at' => now()]));
}

// The paper desk: invented prices, a few small losses and wins, never a flattering result.
$ledger = $app->make(Ledger::class);
$ledger->account()->forceFill(['reset_at' => $now->copy()->subDays(6)])->save();
$trade = function (int $ago, int $length, string $agent, string $pair, string $side, string $size, string $entry, string $stop, string $exit, string $why, string $end) use ($at, $ledger) {
    $fee = fn (string $price) => (string) round((float) $price * (float) $size * 0.0025, 4);
    $row = compact('agent', 'pair', 'side', 'size');
    $p = $at($ago, fn () => $ledger->open($row + ['entry_price' => $entry, 'stop_price' => $stop, 'fee' => $fee($entry), 'reason' => $why]));
    if ($length) {
        $at($ago - $length, fn () => $ledger->close($p->fresh(), $exit, $fee($exit), $end));
    }
};
$cross = 'EMA20 kruist boven EMA50, RSI 58, stop 1,5×ATR';
$trade(7000, 240, 'entry', 'BTC/EUR', 'long', '0.030', '55200', '54700', '54700', $cross, 'stop geraakt');
$trade(5200, 310, 'entry', 'ETH/EUR', 'long', '0.900', '1905', '1880', '1941', $cross, 'momentum valt stil');
$trade(3300, 150, 'entry', 'BTC/EUR', 'short', '0.030', '55900', '56380', '56380', 'EMA20 kruist onder EMA50, RSI 41, stop 1,5×ATR', 'stop geraakt');
$trade(1400, 420, 'entry', 'BTC/EUR', 'long', '0.030', '55400', '54950', '56150', $cross, 'momentum valt stil');
$trade(130, 0, 'entry', 'ETH/EUR', 'long', '0.800', '1932', '1904', '0', $cross, '');
foreach ([[8000, 0], [6700, -56.4], [4850, -41.9], [3100, -72.7], [1900, -72.7], [900, -58.5], [120, -62.0], [5, -55.3]] as [$ago, $delta]) {
    PaperEquityPoint::create(['account_id' => $ledger->account()->id, 'at' => $now->copy()->subMinutes($ago), 'equity' => 10000 + $delta]);
}
$ledger->storeSnapshot(['marks' => ['BTC/EUR' => 56010, 'ETH/EUR' => 1941], 'news' => ['state' => 'quiet', 'since' => $now->copy()->subMinutes(200)->toIso8601String(), 'reason' => null, 'headlines' => [['title' => 'Voorbeeldkop: rustige ochtend op de cryptomarkt', 'url' => '', 'at' => $now->copy()->subMinutes(45)->toIso8601String()]]], 'risk' => ['daily_loss_used' => 0.001, 'exposure' => 0.155]]);
AgentEvent::record('scalper', 'trading.scalper_blocked', 'Scalper: kosten te hoog voor scalpen');

Report::create(['date' => $now->toDateString(), 'body' => "# Ochtendrapport (voorbeeld)\n\n## Klantenservice\n\n- 2 nieuwe gesprekken, waarvan 1 overgedragen aan een medewerker\n- 1 nieuw contactformulier\n- 3 voorstellen wachten op jouw goedkeuring\n\n## Trading (papier)\n\n- Waarde: € 9.944,70 van € 10.000,00\n- 1 open positie, dagverlies ruim onder de grens van 3%\n\nPapier, geen echt geld, geen advies\n"]);

// Two proposals with example amounts: one waiting for the client, one agreed.
App\Models\PriceItem::create(['key' => 'installatie', 'name' => 'Installatie en kennisbank (voorbeeld)', 'unit' => 'once', 'cents' => 35000, 'vat_bp' => 2100]);
App\Models\PriceItem::create(['key' => 'abonnement', 'name' => 'Abonnement chat en formulieren (voorbeeld)', 'unit' => 'month', 'cents' => 7900, 'vat_bp' => 2100]);
$proposals = $app->make(App\Services\Documents\Proposals::class);
$offer = ['items' => [['key' => 'installatie'], ['key' => 'abonnement']], 'intro' => 'Hoi, zoals besproken: een chat die vanuit je eigen kennisbank antwoordt, en jij keurt alles goed wat naar een klant gaat.', 'valid_days' => 14];
$garage = App\Models\Client::create(['company' => 'Garage Van Dam (voorbeeld)', 'contact_name' => 'Iris', 'email' => 'vandam@example.test']);
$shop = App\Models\Client::create(['company' => 'Fietsenzaak De Spaak (voorbeeld)', 'contact_name' => 'Jan', 'email' => 'despaak@example.test']);
$at(1600, function () use ($proposals, $garage, $offer, $owner) {
    $version = $proposals->open($proposals->send($proposals->draft($garage, $offer, $owner), $owner));
    $proposals->agree($version, ['name' => 'Iris van Dam', 'company' => $garage->company, 'sha256' => $version->sha256], null, null);
});
$publicToken = $at(90, fn () => $proposals->send($proposals->draft($shop, $offer, $owner), $owner));
$proposals->draft($shop, ['items' => [['key' => 'abonnement']], 'intro' => null, 'valid_days' => 14], $owner);

// Three assignments that went round a team, for made-up companies. The agents service is not called.
Illuminate\Support\Facades\Http::fake(['*/v1/team-runs' => Illuminate\Support\Facades\Http::response(['status' => 'accepted'], 202)]);
$teams = $app->make(App\Services\Teams\TeamRuns::class);
$round = function (int $ago, array $job, array $texts, string $result) use ($at, $teams, $owner) {
    $run = $at($ago, fn () => $teams->start($job, $owner));
    foreach (array_values($texts) as $i => $text) {
        $role = $teams::ORDER[$i + 1];
        $step = ['role' => $role, 'agent' => $run->steps->firstWhere('role', $role)->agent];
        $at($ago - $i, fn () => $teams->step($run, $i + 1, $step + ['status' => 'running']));
        [$output, $verdict] = is_array($text) ? $text : [$text, null];
        $at($ago - $i - 1, fn () => $teams->step($run, $i + 1, $step + ['status' => 'done', 'output' => $output, 'verdict' => $verdict]));
    }

    return $at($ago - count($texts), fn () => $teams->report($run, 'review', $result));
};

$flap = <<<'MD'
    # Flaptekst en opgave (voorbeeld)

    ## Titel

    **Groente op een balkon**: een moestuin in bakken, maand voor maand

    ## Flaptekst

    Je hebt een balkon en je wilt er groente op. In twaalf hoofdstukken neemt dit boek je mee, van de eerste bak tot de oogst. De zaaikalender laat per maand zien wat je kunt doen, zodat je niet te vroeg zaait en niet te laat begint.

    ## Trefwoorden

    zaaikalender, stadstuin, kleine tuin, tuinieren voor beginners, zelf oogsten, zaaien en oogsten, eetbaar terras

    ## Opgave van AI-gebruik

    | Onderdeel | Gemaakt |
    | --- | --- |
    | Tekst, hoofdstuk 1 tot en met 12 | Door de schrijver |
    | Zaaikalender | Met hulp van AI, nagekeken door de schrijver |
    | Omslag | Met AI |

    ## Nog zelf doen

    - Lees bij elke winkel na wat je over AI moet opgeven en waar.
    - Vul drukkosten en winkeldeel in: [bedrag] en [percentage].
    MD;
$books = $round(1560, [
    'department' => 'books', 'title' => 'Flaptekst voor een tuinboek (voorbeeld)',
    'brief' => "Een verzonnen schrijver heeft een manuscript af: Groente op een balkon, twaalf hoofdstukken, met een zaaikalender. De tekst is zelf geschreven, de zaaikalender is met hulp van AI gemaakt, de omslag met AI.\n\nMaak een flaptekst, trefwoorden en de opgave van AI-gebruik.",
], [
    "**Het boek:** twaalf hoofdstukken over groente op een balkon, met een zaaikalender.\n\n**AI-gebruik:** tekst zelf geschreven, zaaikalender met hulp van AI, omslag met AI.\n\n**Wat ontbreekt:** de winkels, een ISBN, drukkosten en het manuscript zelf. De inhoud per hoofdstuk is dus niet te controleren.",
    "De lezer woont in de stad, heeft weinig ruimte en is al eens mislukt. Sterk: een kalender maakt het bruikbaar. Zwak: er bestaan veel moestuinboeken, dus de flap moet meteen zeggen dat het om een balkon gaat. Een winkel kan vragen stellen over de omslag als het AI-gebruik niet is opgegeven. Hoe zeker: redelijk, op basis van alleen de opdracht.",
    "1. Lezer: beginner met een balkon.\n2. Belofte: weten wat je per maand doet. Die maakt de zaaikalender waar.\n3. Een titel, een flaptekst van hooguit 80 woorden en zeven trefwoorden.\n4. De opgave van AI-gebruik in een tabel, per onderdeel.\n5. Regels van winkels niet invullen, maar op de lijst om na te lezen.",
    str_replace('Met hulp van AI, nagekeken door de schrijver', 'Door de schrijver', $flap),
    ["Een punt is fout, dus het gaat terug.\n\n- De opgave zegt dat de zaaikalender door de schrijver is gemaakt. Volgens de opdracht is daar AI bij gebruikt.", 'revise'],
    $flap,
    ['De opgave klopt nu met de opdracht. De flaptekst belooft alleen wat er volgens de opdracht in het boek staat.', 'approved'],
], $flap);
$at(1500, fn () => $teams->approve($books, $owner));

$adv = <<<'MD'
    # Twee advertenties (voorbeeld)

    **Wat verschilt:** alleen de kop. Beeld, tekst en knop zijn gelijk.

    ## Versie A

    - **Kop:** Je fiets vandaag gebracht, morgen gemaakt
    - **Tekst:** Lekke band, versleten ketting of een rem die piept? Breng je fiets voor 17:00 langs. Je krijgt eerst een prijs, dan pas gaan we aan de slag.
    - **Knop:** Bekijk de prijzen

    ## Versie B

    - **Kop:** Eerst de prijs, dan pas sleutelen
    - **Tekst:** gelijk aan versie A
    - **Knop:** Bekijk de prijzen

    ## Beeld

    Een fiets aan een standaard in een lichte werkplaats, van opzij, met een hand die een ketting oplegt. Geen herkenbaar gezicht, geen merk. Is het beeld met AI gemaakt, zet dat er dan bij waar het kanaal daarom vraagt.

    ## Test

    Zet beide versies even lang naast elkaar. Tel hoeveel mensen op de knop drukken. Looptijd: [zelf invullen]. Bedrag: [zelf invullen].

    ## Bewijs per belofte

    | Belofte | Waar het vandaan komt |
    | --- | --- |
    | Voor 17:00 gebracht, volgende dag klaar | De opdracht |
    | Eerst een prijs | De opdracht |
    MD;
$round(420, [
    'department' => 'ads', 'title' => 'Advertentie voor de werkplaats (voorbeeld)',
    'brief' => "Fietsenzaak De Spaak (verzonnen bedrijf) wil meer reparaties. Fietsen die voor 17:00 binnen zijn, zijn de volgende dag klaar. De klant krijgt altijd eerst een prijs.\n\nMaak twee advertenties voor sociale media die we tegen elkaar kunnen testen.",
], [
    "**Wat we weten**\n\n- Dienst: reparaties, voor 17:00 gebracht is de volgende dag klaar.\n- De klant krijgt altijd eerst een prijs.\n\n**Wat ontbreekt**\n\n- De prijzen zelf en de pagina waar de advertentie op uitkomt.\n- Het kanaal: maten en lengtes zijn niet te controleren.\n- Of de volgende dag ook geldt als er een onderdeel besteld moet worden.",
    "1. **Snel weer fietsen.** Sterk: iedereen herkent het. Risico: bij een besteld onderdeel klopt het niet.\n2. **Geen verrassing bij de kassa.** Sterk: het bewijs staat in de opdracht.\n3. **Klaar voor de winter.** Zwakker: daar is geen aanbod voor.\n\nIk ben redelijk zeker over 1 en 2, omdat beide beloften in de opdracht staan. Welke beter werkt is niet te zeggen zonder test.",
    "1. Test hoek 1 tegen hoek 2. Alleen de kop verschilt.\n2. Kop hooguit 45 tekens, tekst hooguit 160.\n3. De knop gaat naar de prijzen.\n4. Geen \"altijd binnen een dag\": gebruik de belofte zoals die in de opdracht staat.\n5. Looptijd en bedrag vult de eigenaar in.",
    $adv,
    ['Elke belofte staat in de opdracht en de versies verschillen alleen in de kop. Een punt om na te gaan: zeg in de winkel erbij dat een besteld onderdeel langer duurt.', 'approved'],
], $adv);

$plan = <<<'MD'
    # Heeft de zaterdagopening geholpen? (voorbeeld)

    **Antwoord:** dat is met deze cijfers nog niet te zeggen.

    | | Voor (4 weken) | Na (4 weken) |
    | --- | --- | --- |
    | Klanten per week | 41, 38, 44, 40 | 46, 39, 47, 43 |
    | Gemiddeld | 40,75 | 43,75 |

    Het gemiddelde ligt 3 klanten per week hoger. Tussen gewone weken zit al een verschil van 6 tot 8. Een verschil van 3 kan dus ook toeval zijn.

    ## Wat dit niet zegt

    Er zijn maar vier weken voor en vier weken na. Vakantie, weer en een actie zijn niet meegerekend, want daar stond niets over in de opdracht.

    ## Wat er nodig is

    - Klanten per dag in plaats van per week, zodat te zien is of zaterdag erbij komt of de vrijdag leeghaalt.
    - Minstens acht weken na de verandering.
    - Dezelfde weken van vorig jaar, als die er zijn.
    MD;
$round(95, [
    'department' => 'data', 'title' => 'Helpt de zaterdagopening? (voorbeeld)',
    'brief' => "Kapsalon Lok (verzonnen bedrijf) is sinds vier weken op zaterdag open. Klanten per week ervoor: 41, 38, 44, 40. Erna: 46, 39, 47, 43. Ons rekenblad geeft een gemiddelde van 40,75 ervoor en 43,75 erna.\n\nHeeft de zaterdag extra klanten gebracht?",
], [
    "**Vraag:** brengt de zaterdag extra klanten? De beslissing: open blijven of niet.\n\n**Gegevens:** klanten per week, vier weken voor en vier weken na.\n\n**Wat ontbreekt:** aantallen per dag, omzet, vakanties, acties en vorig jaar.",
    "Andere verklaringen: seizoen, een actie, of klanten die van vrijdag naar zaterdag schuiven. Vier weken is weinig: de weken verschillen onderling al 6 tot 8 klanten. Een klein verschil is hier niet van toeval te onderscheiden. Daar ben ik vrij zeker van.",
    "1. Vergelijk de twee gemiddelden uit het rekenblad.\n2. Afspraak vooraf: pas een verschil dat groter is dan de gewone schommeling (8) telt als ja.\n3. Daaronder is het antwoord \"nog niet te zeggen\".\n4. Schrijf op welke cijfers de vraag wel kunnen beantwoorden.",
    $plan,
    ["Naast het rekenblad gelegd: 40,75 en 43,75 kloppen. Het verschil van 3 ligt onder de grens die vooraf is afgesproken, en het antwoord zegt dat ook.", 'approved'],
], $plan);

// A small lab set on invented prices: a coin-flip walk, so the honest answer is "no evidence".
mt_srand(20261224);
$lab = function (string $strategy, string $name, string $rule, string $pair, string $timeframe, float $price, int $fast, int $slow) use ($now) {
    $width = ['1h' => 3600, '4h' => 14400, '1d' => 86400][$timeframe];
    $count = 160;
    $first = intdiv($now->getTimestamp(), $width) * $width - $count * $width;
    $candles = [];
    for ($i = 0; $i < $count; $i++) {
        $close = round($price * (1 + (mt_rand(-1000, 1000) / 1000) * 0.016), 1);
        $candles[] = [$first + $i * $width, $price, round(max($price, $close) * (1 + mt_rand(0, 60) / 10000), 1), round(min($price, $close) * (1 - mt_rand(0, 60) / 10000), 1), $close];
        $price = $close;
    }
    $mean = fn (int $end, int $n) => array_sum(array_map(fn ($c) => $c[4], array_slice($candles, $end - $n + 1, $n))) / $n;

    [$cost, $cash, $in, $trades, $equity] = [0.00275, 1.0, null, [], [[$first, 1, 1]]];
    foreach ($candles as $i => [$ts, $open, , , $close]) {
        // The signal of the previous close is traded on this open.
        $up = $i > $slow && $mean($i - 1, $fast) > $mean($i - 1, $slow);
        if ($up && $in === null) {
            $in = [$ts, $open];
        } elseif ($in !== null && (! $up || $i === $count - 1)) {
            $net = $open / $in[1] * (1 - $cost) ** 2 - 1;
            $trades[] = ['side' => 'long', 'in_ts' => $in[0], 'in_price' => $in[1], 'out_ts' => $ts, 'out_price' => $open, 'net' => round($net, 6)];
            $cash *= 1 + $net;
            $in = null;
        }
        $equity[] = [$ts + $width, round($in === null ? $cash : $cash * $close / $in[1] * (1 - $cost), 5), round($close / $candles[0][1], 5)];
    }
    $fall = function (int $k) use ($equity) {
        [$top, $worst] = [0, 0];
        foreach ($equity as $row) {
            $top = max($top, $row[$k]);
            $worst = max($worst, 1 - $row[$k] / $top);
        }

        return round($worst, 4);
    };
    $nets = array_column($trades, 'net');
    $n = count($nets);
    $avg = array_sum($nets) / $n;
    $sd = sqrt(array_sum(array_map(fn ($x) => ($x - $avg) ** 2, $nets)) / ($n - 1));
    $won = array_sum(array_filter($nets, fn ($x) => $x > 0));
    $lost = -array_sum(array_filter($nets, fn ($x) => $x < 0));

    return [
        'id' => "$strategy:".str_replace('/', '-', $pair).":$timeframe:long", 'strategy' => $strategy, 'name' => "$name (voorbeeld)", 'rule' => $rule,
        'pair' => $pair, 'timeframe' => $timeframe, 'side' => 'long',
        'from' => gmdate('Y-m-d\TH:i:s\Z', $first), 'to' => gmdate('Y-m-d\TH:i:s\Z', $first + $count * $width),
        'params' => ['fast' => $fast, 'slow' => $slow], 'combinations' => 1,
        'net_return' => round(end($equity)[1] - 1, 4), 'benchmark_return' => round(end($equity)[2] - 1, 4),
        'max_drawdown' => $fall(1), 'benchmark_drawdown' => $fall(2), 'trades' => $n,
        'win_rate' => round(count(array_filter($nets, fn ($x) => $x > 0)) / $n, 4), 'profit_factor' => $lost > 0 ? round($won / $lost, 3) : null,
        'sharpe' => round($avg / $sd * sqrt($n), 3), 'mean_trade' => round($avg, 6),
        'interval' => [round($avg - 1.645 * $sd / sqrt($n), 6), round($avg + 1.645 * $sd / sqrt($n), 6)], 'verdict' => 'none',
        'why' => "Voorbeeld met verzonnen koersen: $n trades is minder dan de 30 die nodig zijn voor een oordeel.",
        'candles' => $candles, 'trades_list' => $trades, 'equity' => $equity,
    ];
};
$app->make(App\Services\Trading\StrategyLab::class)->replace(['made_at' => $now->copy()->subMinutes(400)->toIso8601String(), 'results' => [
    $lab('ema_trend', 'EMA-trend', 'Koop als het snelle gemiddelde boven het trage komt, verkoop als het eronder zakt.', 'BTC/EUR', '1d', 52000.0, 5, 15),
    $lab('momentum', 'Momentum', 'Koop als de koers van de laatste dagen boven die van langer geleden ligt.', 'ETH/EUR', '4h', 1900.0, 4, 20),
    $lab('desk_entry', 'Instapregel van de desk', 'De regel waarmee Entry op papier instapt, over uurcandles.', 'BTC/EUR', '1h', 55500.0, 6, 18),
]]);

// The feed is ordered by id, and the examples above were not made in order of time.
$events = AgentEvent::orderBy('created_at')->orderBy('id')->get();
$onlyInMemory();
AgentEvent::query()->delete();
$events->each(function (AgentEvent $event, int $i) {
    $row = $event->replicate()->forceFill(['id' => 1000 + $i, 'created_at' => $event->created_at]);
    $row->save();
});

$token = $owner->createToken('demo')->plainTextToken;
$get = function (string $path) use ($kernel, $token, $app, $publicToken) {
    $app->make('auth')->forgetGuards();
    $response = $kernel->handle(Request::create($path, 'GET', server: ['HTTP_AUTHORIZATION' => "Bearer $token", 'HTTP_ACCEPT' => 'application/json', 'HTTP_X_DOCUMENT_TOKEN' => $publicToken]));
    if ($response->getStatusCode() !== 200) {
        exit("$path gave {$response->getStatusCode()}: ".substr($response->getContent(), 0, 300)."\n");
    }

    return json_decode($response->getContent(), true);
};

$paths = ['/api/me', '/api/actions?status=pending', '/api/company', '/api/conversations', '/api/events', '/api/forms', '/api/forms/assignees', '/api/knowledge', '/api/reports', '/api/stats', '/api/team-runs', '/api/trading', '/api/trading/lab', '/api/users', '/api/documents', '/api/clients', '/api/prices', '/api/public/document'];
$data = [];
foreach ($paths as $path) {
    $data[$path] = $get($path);
}
foreach ($data['/api/company']['departments'] as $d) {
    $data["/api/departments/{$d['key']}"] = $detail = $get("/api/departments/{$d['key']}");
    foreach ($detail['agents'] as $a) {
        $data["/api/agents/{$a['key']}"] = $get("/api/agents/{$a['key']}");
    }
}
foreach ($data['/api/team-runs']['data'] as $run) {
    $data["/api/team-runs/{$run['uuid']}"] = $get("/api/team-runs/{$run['uuid']}");
}
foreach ($data['/api/trading/lab']['results'] as $result) {
    $data["/api/trading/lab/{$result['id']}"] = $get("/api/trading/lab/{$result['id']}");
}
foreach ($data['/api/conversations']['data'] as $c) {
    $data["/api/conversations/{$c['id']}"] = $get("/api/conversations/{$c['id']}");
}
foreach ($data['/api/forms']['data'] as $f) {
    $data["/api/forms/{$f['id']}"] = $get("/api/forms/{$f['id']}");
}

$json = json_encode(['made_at' => $now->toIso8601ZuluString(), 'responses' => $data], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
preg_match_all('/[\w.+-]+@[\w.-]+/', $json, $mails);
if ($bad = array_filter($mails[0], fn ($m) => ! str_ends_with($m, '@example.test'))) {
    exit('Refused: address that is not made up: '.implode(', ', $bad)."\n");
}
$json = str_replace('Trevino', 'de eigenaar', $json);
file_put_contents($argv[1] ?? dirname(__DIR__).'/web/src/demo/data.json', $json."\n");
echo count($data).' responses, '.round(strlen($json) / 1024)." KB\n";
