<?php

/**
 * Writes web/src/demo/data.json: made-up example data in the exact shapes of the API, for the static demo on
 * GitHub Pages. It runs on a throwaway in-memory database, so nothing from a real database can end up online.
 *
 *     php scripts/demo_snapshot.php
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

foreach (['APP_ENV' => 'local', 'DB_CONNECTION' => 'sqlite', 'DB_DATABASE' => ':memory:', 'DB_URL' => '', 'CACHE_STORE' => 'array', 'SESSION_DRIVER' => 'array', 'QUEUE_CONNECTION' => 'sync', 'MAIL_MAILER' => 'array'] as $key => $value) {
    putenv("$key=$value");
    $_ENV[$key] = $_SERVER[$key] = $value;
}

$api = dirname(__DIR__).'/api';
require "$api/vendor/autoload.php";
$app = require "$api/bootstrap/app.php";
$kernel = $app->make(Kernel::class);
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
if (config('database.connections.sqlite.database') !== ':memory:') {
    exit("Refused: this is not the in-memory database.\n");
}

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

$token = $owner->createToken('demo')->plainTextToken;
$get = function (string $path) use ($kernel, $token, $app, $publicToken) {
    $app->make('auth')->forgetGuards();
    $response = $kernel->handle(Request::create($path, 'GET', server: ['HTTP_AUTHORIZATION' => "Bearer $token", 'HTTP_ACCEPT' => 'application/json', 'HTTP_X_DOCUMENT_TOKEN' => $publicToken]));
    if ($response->getStatusCode() !== 200) {
        exit("$path gave {$response->getStatusCode()}: ".substr($response->getContent(), 0, 300)."\n");
    }

    return json_decode($response->getContent(), true);
};

$paths = ['/api/me', '/api/actions?status=pending', '/api/company', '/api/conversations', '/api/events', '/api/forms', '/api/forms/assignees', '/api/knowledge', '/api/reports', '/api/stats', '/api/trading', '/api/users', '/api/documents', '/api/clients', '/api/prices', '/api/public/document'];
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
file_put_contents(dirname(__DIR__).'/web/src/demo/data.json', $json."\n");
echo count($data).' responses, '.round(strlen($json) / 1024)." KB\n";
