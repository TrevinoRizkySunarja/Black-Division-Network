<?php

use App\Models\Action;
use App\Models\AgentEvent;
use App\Models\ChatMessage;
use App\Models\ContactSubmission;
use App\Models\Conversation;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use OpenSpout\Reader\XLSX\Reader;

// "Now" is 2026-12-20 10:00 Amsterdam (09:00 UTC, winter time).
beforeEach(function () {
    Carbon::setTestNow(Carbon::parse('2026-12-20 09:00:00', 'UTC'));
    $this->director = User::factory()->create(['role' => 'director', 'name' => 'Dirk Director']);
});

afterEach(fn () => Carbon::setTestNow());

/** Reads the downloaded xlsx back: a list of rows (each a list of cell values). */
function xlsxRows($response): array
{
    $path = tempnam(sys_get_temp_dir(), 'xl');
    file_put_contents($path, $response->streamedContent());
    $reader = new Reader;
    $reader->open($path);
    $rows = [];
    foreach ($reader->getSheetIterator() as $sheet) {
        foreach ($sheet->getRowIterator() as $row) {
            $rows[] = $row->toArray();
        }
    }
    $reader->close();
    unlink($path);

    return $rows;
}

/** A cell that must be a real Excel date (so Excel sorts and filters it as a date), shown as text for readable assertions. */
function xlsxDate(mixed $cell, string $format = 'd-m-Y H:i'): string
{
    expect($cell)->toBeInstanceOf(DateTimeInterface::class);

    return $cell->format($format);
}

/** One raw XML part of the downloaded xlsx (a zip), e.g. xl/styles.xml. */
function xlsxPart($response, string $name): string
{
    $path = tempnam(sys_get_temp_dir(), 'xl');
    file_put_contents($path, $response->streamedContent());
    $zip = new ZipArchive;
    $zip->open($path);
    $xml = (string) $zip->getFromName($name);
    $zip->close();
    unlink($path);

    return $xml;
}

/** A kpis row with its first cell (the day) read as a date. */
function xlsxDayRow(array $row): array
{
    return [xlsxDate($row[0], 'd-m-Y'), ...array_slice($row, 1)];
}

function exportAt(string $utc, $model)
{
    $time = Carbon::parse($utc, 'UTC');
    $model->forceFill($model instanceof AgentEvent ? ['created_at' => $time] : ['created_at' => $time, 'updated_at' => $time])->saveQuietly();

    return $model;
}

function exportConversation(string $utc, array $attrs = []): Conversation
{
    return exportAt($utc, Conversation::create($attrs + ['session_id' => 'session-export-'.Str::random(12)]));
}

function exportForm(string $utc, array $attrs = []): ContactSubmission
{
    return exportAt($utc, ContactSubmission::create($attrs + ['name' => 'Piet', 'email' => 'piet@example.com', 'message' => 'Hallo', 'form' => 'contact', 'consent_at' => Carbon::parse('2026-12-01 00:00:00', 'UTC')]));
}

it('is forbidden for viewer and manager, allowed for director and owner', function (string $role, int $status) {
    $this->actingAs(User::factory()->create(['role' => $role]), 'sanctum')
        ->get('/api/exports/forms')->assertStatus($status);
})->with([['viewer', 403], ['manager', 403], ['director', 200], ['owner', 200]]);

it('needs authentication', function () {
    $this->getJson('/api/exports/forms')->assertUnauthorized();
});

it('sends the xlsx content type and the contract filename', function () {
    $response = $this->actingAs($this->director, 'sanctum')->get('/api/exports/forms?from=2026-12-01&to=2026-12-10');

    $response->assertOk();
    expect($response->headers->get('Content-Type'))->toStartWith('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect($response->headers->get('Content-Disposition'))->toContain('attachment')
        ->toContain('filename="black-division-forms-2026-12-01-2026-12-10.xlsx"');
    expect(substr($response->streamedContent(), 0, 2))->toBe('PK');
});

it('defaults to the last 30 days in Amsterdam time, today included', function () {
    $response = $this->actingAs($this->director, 'sanctum')->get('/api/exports/conversations');

    expect($response->headers->get('Content-Disposition'))->toContain('black-division-conversations-2026-11-21-2026-12-20.xlsx');
});

it('rejects a bad type, bad dates, from after to and ranges over 366 days with 422', function (string $url) {
    $this->actingAs($this->director, 'sanctum')->getJson($url)->assertStatus(422);
})->with([
    'bad type' => '/api/exports/nope',
    'bad from' => '/api/exports/forms?from=20-12-2026&to=2026-12-20',
    'impossible date' => '/api/exports/forms?from=2026-02-30&to=2026-12-20',
    'bad to' => '/api/exports/forms?from=2026-12-01&to=morgen',
    'from after to' => '/api/exports/forms?from=2026-12-10&to=2026-12-01',
    'over 366 days' => '/api/exports/forms?from=2025-12-01&to=2026-12-20',
    'exactly 367 days' => '/api/exports/forms?from=2025-12-19&to=2026-12-20',
    'type in the query cannot override the route' => '/api/exports/nope?type=kpis',
]);

it('accepts exactly 366 days', function () {
    $this->actingAs($this->director, 'sanctum')->get('/api/exports/forms?from=2025-12-20&to=2026-12-20')->assertOk();
});

it('exports conversations with header and a data row', function () {
    $c = exportConversation('2026-12-19 10:30:00', ['status' => 'handoff', 'visitor_name' => 'Anna', 'visitor_email' => 'anna@example.com', 'message_count' => 2]);
    ChatMessage::create(['conversation_id' => $c->id, 'role' => 'visitor', 'text' => 'Eerste vraag']);
    ChatMessage::create(['conversation_id' => $c->id, 'role' => 'agent', 'text' => 'Antwoord']);
    ChatMessage::create(['conversation_id' => $c->id, 'role' => 'visitor', 'text' => 'Laatste vraag hier']);

    $rows = xlsxRows($this->actingAs($this->director, 'sanctum')->get('/api/exports/conversations?from=2026-12-19&to=2026-12-19'));

    expect($rows[0])->toBe(['Nr', 'Gestart', 'Status', 'Berichten', 'Naam bezoeker', 'E-mail bezoeker', 'Laatste vraag']);
    expect($rows)->toHaveCount(2);
    expect($rows[1][0])->toBe($c->id);
    expect(xlsxDate($rows[1][1]))->toBe('19-12-2026 11:30');
    expect($rows[1][2])->toBe('handoff');
    expect($rows[1][4])->toBe('Anna');
    expect($rows[1][5])->toBe('anna@example.com');
    expect($rows[1][6])->toBe('Laatste vraag hier');
});

it('exports forms with header, kind, assignee and a data row', function () {
    $f = exportForm('2026-12-18 08:05:00', ['form' => 'handoff', 'status' => 'in_progress', 'assigned_to' => $this->director->id]);
    exportForm('2026-12-18 08:06:00', ['form' => 'contact']);

    $rows = xlsxRows($this->actingAs($this->director, 'sanctum')->get('/api/exports/forms?from=2026-12-18&to=2026-12-18'));

    expect($rows[0])->toBe(['Nr', 'Ontvangen', 'Soort', 'Status', 'Naam', 'E-mail', 'Bericht', 'Toegewezen aan']);
    expect($rows)->toHaveCount(3);
    expect($rows[1][0])->toBe($f->id);
    expect(xlsxDate($rows[1][1]))->toBe('18-12-2026 09:05');
    expect($rows[1][2])->toBe('Chat');
    expect($rows[1][3])->toBe('in_progress');
    expect($rows[1][7])->toBe('Dirk Director');
    expect($rows[2][2])->toBe('Contact');
});

it('neutralises formula injection in text cells', function () {
    exportForm('2026-12-18 08:05:00', [
        'name' => '+SUM(1)', 'email' => 'x@example.com',
        'message' => '=HYPERLINK("http://evil.test","klik")',
    ]);
    exportForm('2026-12-18 08:06:00', ['name' => "\tTab", 'message' => '@cmd']);
    exportForm('2026-12-18 08:07:00', ['name' => '-1+1', 'message' => "\rCR"]);
    exportForm('2026-12-18 08:08:00', ['name' => 'Gewoon', 'message' => 'a=b']);

    $rows = xlsxRows($this->actingAs($this->director, 'sanctum')->get('/api/exports/forms?from=2026-12-18&to=2026-12-18'));

    expect($rows[1][6])->toBe('\'=HYPERLINK("http://evil.test","klik")');
    expect($rows[1][4])->toBe("'+SUM(1)");
    expect($rows[2][4])->toBe("'\tTab");
    expect($rows[2][6])->toBe("'@cmd");
    expect($rows[3][4])->toBe("'-1+1");
    expect($rows[3][6])->toStartWith("'"); // the xlsx XML layer normalises the CR itself
    expect($rows[4][6])->toBe('a=b');
});

it('filters the date range inclusively in Amsterdam time', function () {
    // Winter: Amsterdam = UTC+1. Day 2026-12-10 runs 2026-12-09 23:00 UTC .. 2026-12-10 22:59:59 UTC.
    $before = exportForm('2026-12-09 22:59:59', ['name' => 'before']);
    $first = exportForm('2026-12-09 23:00:00', ['name' => 'first']);
    $last = exportForm('2026-12-10 22:59:59', ['name' => 'last']);
    $after = exportForm('2026-12-10 23:00:00', ['name' => 'after']);

    $rows = xlsxRows($this->actingAs($this->director, 'sanctum')->get('/api/exports/forms?from=2026-12-10&to=2026-12-10'));

    expect(array_column(array_slice($rows, 1), 4))->toBe(['first', 'last']);
});

it('exports actions with the reason, never the decision note', function () {
    $a = exportAt('2026-12-17 12:00:00', Action::create([
        'type' => 'email_reply', 'proposed_by' => 'commander', 'payload' => ['x' => 1],
        'reason' => 'Klant vraagt om korting', 'decision_note' => 'GEHEIME NOTITIE', 'status' => 'done',
        'decided_by' => $this->director->id, 'decided_at' => Carbon::parse('2026-12-17 13:00:00', 'UTC'),
    ]));

    $response = $this->actingAs($this->director, 'sanctum')->get('/api/exports/actions?from=2026-12-17&to=2026-12-17');
    $rows = xlsxRows($response);

    expect($rows[0])->toBe(['Nr', 'Aangemaakt', 'Soort', 'Status', 'Reden', 'Besloten op', 'Besloten door']);
    expect($rows[1][0])->toBe($a->id);
    expect(xlsxDate($rows[1][1]))->toBe('17-12-2026 13:00');
    expect($rows[1][2])->toBe('email_reply');
    expect($rows[1][3])->toBe('done');
    expect($rows[1][4])->toBe('Klant vraagt om korting');
    expect(xlsxDate($rows[1][5]))->toBe('17-12-2026 14:00');
    expect($rows[1][6])->toBe('Dirk Director');
    expect(json_encode($rows))->not->toContain('GEHEIME');
});

it('exports one kpis row per day, including empty days', function () {
    exportConversation('2026-12-18 10:00:00');
    exportConversation('2026-12-18 11:00:00');
    exportForm('2026-12-18 10:00:00', ['form' => 'contact']);
    exportForm('2026-12-18 10:00:00', ['form' => 'handoff']); // not a contact form
    exportAt('2026-12-18 10:00:00', AgentEvent::record('api', 'chat.answered', 'x'));
    exportAt('2026-12-18 10:00:00', AgentEvent::record('api', 'chat.handed_off', 'x'));
    // 2026-12-17 23:30 UTC is already 2026-12-18 00:30 in Amsterdam
    exportAt('2026-12-17 23:30:00', AgentEvent::record('api', 'chat.answered', 'x'));
    foreach ([['done', 'extra'], ['rejected', 'extra2']] as [$status]) {
        exportAt('2026-12-18 09:00:00', Action::create(['type' => 'kb_suggestion', 'proposed_by' => 'a', 'payload' => [], 'status' => $status,
            'decided_by' => $this->director->id, 'decided_at' => Carbon::parse('2026-12-18 12:00:00', 'UTC')]));
    }

    $rows = xlsxRows($this->actingAs($this->director, 'sanctum')->get('/api/exports/kpis?from=2026-12-17&to=2026-12-19'));

    expect($rows[0])->toBe(['Datum', 'Gesprekken', 'Beantwoord', 'Overgedragen', 'Contactformulieren', 'Goedgekeurd', 'Afgewezen']);
    expect($rows)->toHaveCount(4);
    expect(xlsxDayRow($rows[1]))->toBe(['17-12-2026', 0, 0, 0, 0, 0, 0]);
    expect(xlsxDayRow($rows[2]))->toBe(['18-12-2026', 2, 2, 1, 1, 1, 1]);
    expect(xlsxDayRow($rows[3]))->toBe(['19-12-2026', 0, 0, 0, 0, 0, 0]);
});

it('logs an export.created event without personal data', function () {
    exportForm('2026-12-18 08:05:00', ['name' => 'Geheime Gerrit', 'email' => 'gerrit@example.com']);

    $this->actingAs($this->director, 'sanctum')->get('/api/exports/forms?from=2026-12-18&to=2026-12-18')->streamedContent();

    $event = AgentEvent::where('type', 'export.created')->sole();
    expect($event->payload)->toBe(['type' => 'forms', 'rows' => 1, 'user_id' => $this->director->id]);
    expect($event->summary)->toContain('forms')->not->toContain('Gerrit')->not->toContain('@')->not->toContain('Dirk');
});

it('rate limits to 10 exports per minute per user', function () {
    $this->actingAs($this->director, 'sanctum');

    foreach (range(1, 10) as $i) {
        $this->get('/api/exports/kpis?from=2026-12-18&to=2026-12-18')->assertOk();
    }
    $this->get('/api/exports/kpis?from=2026-12-18&to=2026-12-18')->assertStatus(429);

    // another user has their own budget
    $this->actingAs(User::factory()->create(['role' => 'owner']), 'sanctum')
        ->get('/api/exports/kpis?from=2026-12-18&to=2026-12-18')->assertOk();
});

it('writes its temporary files inside storage, not the system temp folder', function () {
    $tmp = \App\Services\Exports\XlsxWriterFactory::tempFolder();
    $other = \App\Services\Exports\XlsxWriterFactory::tempFolder();
    $writer = \App\Services\Exports\XlsxWriterFactory::make($tmp);
    $folder = (new ReflectionProperty($writer, 'options'))->getValue($writer)->tempFolder;
    \Illuminate\Support\Facades\File::deleteDirectory($tmp);
    \Illuminate\Support\Facades\File::deleteDirectory($other);

    expect($folder)->toBe($tmp)->toStartWith(storage_path('app/export-tmp/'))
        ->and($other)->not->toBe($tmp);
});

it('removes its temporary files when an export fails halfway', function () {
    $tmp = storage_path('app/export-tmp');
    \Illuminate\Support\Facades\File::ensureDirectoryExists($tmp);
    $before = glob($tmp.'/*');
    app()->bind(\App\Services\Exports\ConversationsExport::class, fn () => new class implements \App\Services\Exports\Exporter
    {
        public function headers(): array
        {
            return ['Nr'];
        }

        public function rows(\App\Services\Exports\ExportRange $range): iterable
        {
            yield [1];
            throw new RuntimeException('database went away');
        }
    });

    $response = $this->actingAs($this->director, 'sanctum')->get('/api/exports/conversations');

    expect(fn () => $response->streamedContent())->toThrow(RuntimeException::class, 'database went away');
    expect(glob($tmp.'/*'))->toBe($before);
});

it('leaves no temporary files after a successful export', function () {
    $tmp = storage_path('app/export-tmp');
    \Illuminate\Support\Facades\File::ensureDirectoryExists($tmp);
    $before = glob($tmp.'/*');

    $this->actingAs($this->director, 'sanctum')->get('/api/exports/forms')->streamedContent();

    expect(glob($tmp.'/*'))->toBe($before);
});

it('exports every conversation even when created_at is out of id order', function () {
    // 501 rows > one lazyById chunk of 500; the oldest id has the newest timestamp.
    $rows = [];
    for ($i = 0; $i < 501; $i++) {
        $at = Carbon::parse('2026-12-19 08:00:00', 'UTC')->addSeconds($i === 0 ? 3600 : $i);
        $rows[] = ['session_id' => 'session-order-'.$i.'-'.Str::random(8), 'created_at' => $at, 'updated_at' => $at];
    }
    Conversation::insert($rows);

    $sheet = xlsxRows($this->actingAs($this->director, 'sanctum')->get('/api/exports/conversations?from=2026-12-19&to=2026-12-19'));

    expect($sheet)->toHaveCount(1 + 501);
});

it('shows dates in the Dutch day-month-year format', function () {
    exportForm('2026-12-18 08:05:00');
    $forms = $this->actingAs($this->director, 'sanctum')->get('/api/exports/forms?from=2026-12-18&to=2026-12-18');
    $kpis = $this->actingAs($this->director, 'sanctum')->get('/api/exports/kpis?from=2026-12-18&to=2026-12-18');

    expect(xlsxPart($forms, 'xl/styles.xml'))->toContain('formatCode="dd-mm-yyyy hh:mm"');
    expect(xlsxPart($kpis, 'xl/styles.xml'))->toContain('formatCode="dd-mm-yyyy"');
});

it('never writes a formula, even if a text cell skipped the sanitizer', function () {
    app()->bind(\App\Services\Exports\FormsExport::class, fn () => new class implements \App\Services\Exports\Exporter
    {
        public function headers(): array
        {
            return ['Tekst'];
        }

        public function rows(\App\Services\Exports\ExportRange $range): iterable
        {
            yield ['=1+1'];
        }
    });

    $sheet = xlsxPart($this->actingAs($this->director, 'sanctum')->get('/api/exports/forms'), 'xl/worksheets/sheet1.xml');

    expect($sheet)->not->toContain('<f>')->toContain('=1+1');
});
