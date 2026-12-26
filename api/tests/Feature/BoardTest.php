<?php

use App\Models\AgentEvent;
use App\Models\BoardItem;
use App\Models\User;
use App\Rules\BoardFile;
use App\Services\Departments\Board;
use Database\Seeders\DemoSeeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Writer\XLSX\Writer;

function boardUser(string $level = 'edit', string $department = 'ads'): User
{
    return withLevels(User::factory()->create(['role' => 'viewer', 'name' => 'Mila']), [$department => $level]);
}

function boardAdd(array $data = [], string $department = 'ads'): array
{
    return test()->postJson("/api/departments/{$department}/items", $data + ['kind' => 'note', 'title' => 'Idee'])->assertCreated()->json('data');
}

function upload(string $name, string $bytes): UploadedFile
{
    return UploadedFile::fake()->createWithContent($name, $bytes);
}

/** Real files, the smallest that are still what they say. */
function sample(string $type): string
{
    $zip = function (array $entries) {
        $path = tempnam(sys_get_temp_dir(), 'bd');
        $zip = new ZipArchive;
        $zip->open($path, ZipArchive::OVERWRITE);
        foreach ($entries as $entry) {
            $zip->addFromString($entry, '<x/>');
        }
        $zip->close();
        $bytes = file_get_contents($path);
        unlink($path);

        return $bytes;
    };

    return match ($type) {
        'pdf' => "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF",
        'png' => base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='),
        'jpg' => base64_decode('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='),
        'webp' => base64_decode('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'),
        'txt', 'md' => "# Één plan\r\n\r\n- stap 1\n",
        'csv' => "datum;klikken\n2026-12-01;12\n",
        'docx' => $zip(['[Content_Types].xml', '_rels/.rels', 'word/document.xml']),
        'xlsx' => $zip(['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml']),
        'docm' => $zip(['[Content_Types].xml', 'word/document.xml', 'word/vbaProject.bin']),
        'zip' => $zip(['virus.exe']),
    };
}

beforeEach(fn () => Storage::fake(Board::DISK));

it('notes and links go on the board in the shape of the contract', function () {
    $this->actingAs(boardUser(), 'sanctum');

    $note = boardAdd(['title' => 'Plan', 'body' => "Regel 1\nRegel 2"]);
    expect($note)->toBe(['id' => $note['id'], 'kind' => 'note', 'title' => 'Plan', 'body' => "Regel 1\nRegel 2", 'url' => null, 'file' => null,
        'status' => 'idea', 'position' => 0, 'created_by' => 'Mila', 'updated_at' => $note['updated_at']]);
    $link = boardAdd(['kind' => 'link', 'title' => 'Bron', 'url' => 'https://example.test/a?b=1', 'status' => 'busy']);
    expect($link)->toMatchArray(['kind' => 'link', 'url' => 'https://example.test/a?b=1', 'status' => 'busy', 'position' => 0])
        ->and(boardAdd()['position'])->toBe(1);

    $this->getJson('/api/departments/ads/items')->assertOk()->assertJsonCount(3, 'data');
});

it('refuses what is not plain text, too long, or not a normal link', function (array $data, string $field) {
    $this->actingAs(boardUser(), 'sanctum');
    $this->postJson('/api/departments/ads/items', $data + ['kind' => 'note', 'title' => 'Idee'])->assertJsonValidationErrors($field);
    expect(BoardItem::count())->toBe(0)->and(AgentEvent::count())->toBe(0);
})->with([
    'no title' => [['title' => ''], 'title'],
    'long title' => [['title' => str_repeat('a', 161)], 'title'],
    'title with a line break' => [['title' => "a\nb"], 'title'],
    'control character' => [['title' => "a\x07b"], 'title'],
    'text that runs backwards' => [['title' => "a\u{202E}fdp.exe"], 'title'],
    'control character in the text' => [['body' => "a\x00b"], 'body'],
    'long text' => [['body' => str_repeat('a', 5001)], 'body'],
    'unknown kind' => [['kind' => 'html'], 'kind'],
    'unknown status' => [['status' => 'weg'], 'status'],
    'link without address' => [['kind' => 'link'], 'url'],
    'script as link' => [['kind' => 'link', 'url' => 'javascript:alert(1)'], 'url'],
    'data as link' => [['kind' => 'link', 'url' => 'data:text/html,x'], 'url'],
    'file address' => [['kind' => 'link', 'url' => 'file:///etc/passwd'], 'url'],
    'long address' => [['kind' => 'link', 'url' => 'https://example.test/'.str_repeat('a', 2048)], 'url'],
    'address on a note' => [['url' => 'https://example.test'], 'url'],
    'file without a file' => [['kind' => 'file'], 'file'],
    'a path as file' => [['kind' => 'file', 'file' => '../../.env'], 'file'],
]);

it('keeps html as text, never cleans it quietly', function () {
    $this->actingAs(boardUser(), 'sanctum');
    expect(boardAdd(['title' => 'a <b>b</b> & 1 < 2'])['title'])->toBe('a <b>b</b> & 1 < 2');
});

it('takes every allowed kind of file and gives it back as a download', function (string $type, string $mime) {
    $this->actingAs(boardUser(), 'sanctum');
    $bytes = sample($type);

    $item = $this->post('/api/departments/ads/items', ['kind' => 'file', 'title' => 'Bestand', 'file' => upload("Mijn bestand é.{$type}", $bytes)], ['Accept' => 'application/json'])
        ->assertCreated()->json('data');
    expect($item['file'])->toBe(['name' => "Mijn bestand é.{$type}", 'size' => strlen($bytes), 'mime' => $mime])->and($item)->not->toHaveKey('file_path');

    // The stored name is random and says nothing.
    $path = BoardItem::sole()->file_path;
    expect($path)->toMatch('/^[0-9a-f-]{36}$/')->and(Storage::disk(Board::DISK)->allFiles())->toBe([$path]);

    $response = $this->get("/api/departments/ads/items/{$item['id']}/file")->assertOk();
    expect($response->streamedContent())->toBe($bytes)
        ->and($response->headers->get('Content-Disposition'))->toStartWith('attachment;')
        ->and($response->headers->get('X-Content-Type-Options'))->toBe('nosniff')
        ->and($response->headers->get('Content-Type'))->toStartWith($mime)
        ->and($response->headers->get('Cache-Control'))->toContain('no-store');
})->with(fn () => collect(BoardFile::TYPES)->except('jpeg')->map(fn ($mime, $type) => [$type, $mime])->values()->all());

it('takes a real spreadsheet as Excel writes it', function () {
    $path = tempnam(sys_get_temp_dir(), 'bd');
    $writer = new Writer;
    $writer->openToFile($path);
    $writer->addRow(Row::fromValues(['a', 1]));
    $writer->close();
    expect(Validator::make(['f' => upload('cijfers.XLSX', file_get_contents($path))], ['f' => new BoardFile])->passes())->toBeTrue();
    unlink($path);
});

it('refuses a file whose content is something else, or that is not on the list', function (string $name, string|Closure $bytes) {
    $this->actingAs(boardUser(), 'sanctum');
    $bytes = $bytes instanceof Closure ? $bytes() : $bytes;
    $this->post('/api/departments/ads/items', ['kind' => 'file', 'title' => 'x', 'file' => upload($name, $bytes)], ['Accept' => 'application/json'])
        ->assertJsonValidationErrors('file');
    expect(BoardItem::count())->toBe(0)->and(Storage::disk(Board::DISK)->allFiles())->toBe([]);
})->with([
    'html as pdf' => ['factuur.pdf', '<!doctype html><script>alert(1)</script>'],
    'html as png' => ['foto.png', '<html><script>alert(1)</script></html>'],
    'html as text' => ['notitie.txt', '<!doctype html><html><script>alert(1)</script></html>'],
    'php as text' => ['notitie.md', '<?php system($_GET["c"]);'],
    'script as csv' => ['cijfers.csv', "#!/bin/sh\nrm -rf /"],
    'program as text' => ['notitie.txt', "MZ\x90\x00\x03\x00\x00"],
    'program as pdf' => ['notitie.pdf', "MZ\x90\x00\x03\x00\x00"],
    'png as jpg' => ['foto.jpg', fn () => sample('png')],
    'any zip as docx' => ['brief.docx', fn () => sample('zip')],
    'xlsx as docx' => ['brief.docx', fn () => sample('xlsx')],
    'macros as docx' => ['brief.docx', fn () => sample('docm')],
    'svg' => ['logo.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>'],
    'html' => ['pagina.html', '<p>hoi</p>'],
    'exe behind a pdf name' => ['factuur.pdf.exe', '%PDF-1.4'],
    'no extension' => ['factuur', '%PDF-1.4'],
    'empty' => ['leeg.txt', ''],
    'name that runs backwards' => ["a\u{202E}fdp.pdf", fn () => sample('pdf')],
    'long name' => [str_repeat('a', 200).'.pdf', fn () => sample('pdf')],
]);

it('takes text as Excel and Kladblok write it in UTF-16', function (string $bom, string $encoding) {
    $this->actingAs(boardUser(), 'sanctum');
    $bytes = $bom.mb_convert_encoding("naam\tprijs\r\nEén\t€ 5\r\n", $encoding, 'UTF-8');
    $id = $this->post('/api/departments/ads/items', ['kind' => 'file', 'title' => 'x', 'file' => upload('cijfers.txt', $bytes)], ['Accept' => 'application/json'])->assertCreated()->json('data.id');
    expect($this->get("/api/departments/ads/items/{$id}/file")->streamedContent())->toBe($bytes);
})->with([["\xFF\xFE", 'UTF-16LE'], ["\xFE\xFF", 'UTF-16BE']]);

it('looks through UTF-16 for what it refuses in other text', function (string $bytes, string $message) {
    $this->actingAs(boardUser(), 'sanctum');
    $this->post('/api/departments/ads/items', ['kind' => 'file', 'title' => 'x', 'file' => upload('a.txt', $bytes)], ['Accept' => 'application/json'])
        ->assertJsonValidationErrors(['file' => $message]);
})->with([
    'html' => ["\xFF\xFE".mb_convert_encoding('<!doctype html><html><script>alert(1)</script></html>', 'UTF-16LE'), 'past niet bij de naam'],
    'script' => ["\xFE\xFF".mb_convert_encoding("#!/bin/sh\nls", 'UTF-16BE'), 'past niet bij de naam'],
    'html after a UTF-8 mark' => ["\xEF\xBB\xBF<!doctype html><html><script>alert(1)</script></html>", 'past niet bij de naam'],
    'control character' => ["\xFF\xFE".mb_convert_encoding("a\x07b", 'UTF-16LE'), 'UTF-8'],
    'half a character' => ["\xFF\xFEa\x00b", 'UTF-8'],
    'UTF-16 without a mark' => [mb_convert_encoding('gewone tekst', 'UTF-16LE'), 'bewaar het dan als UTF-8'],
]);

it('refuses a file over 8 MB and takes one of exactly 8 MB', function () {
    $this->actingAs(boardUser(), 'sanctum');
    $send = fn (int $bytes) => $this->post('/api/departments/ads/items', ['kind' => 'file', 'title' => 'x', 'file' => upload('groot.txt', str_repeat('a', $bytes))], ['Accept' => 'application/json']);
    $send(8 * 1024 * 1024 + 1)->assertJsonValidationErrors(['file' => 'Een bestand mag hooguit 8 MB zijn.']);
    $send(8 * 1024 * 1024)->assertCreated();
});

it('ignores a path in the name of an upload', function () {
    $this->actingAs(boardUser(), 'sanctum');
    $this->post('/api/departments/ads/items', ['kind' => 'file', 'title' => 'x', 'file' => upload('../../../public/shell.txt', 'hoi')], ['Accept' => 'application/json'])->assertCreated();
    expect(BoardItem::sole()->file_name)->toBe('shell.txt')->and(Storage::disk(Board::DISK)->allFiles())->toHaveCount(1);
});

it('leaves no file behind when the row cannot be stored', function () {
    $this->actingAs(boardUser(), 'sanctum');
    BoardItem::creating(fn () => throw new RuntimeException('vol'));
    try {
        $this->post('/api/departments/ads/items', ['kind' => 'file', 'title' => 'x', 'file' => upload('a.txt', 'hoi')], ['Accept' => 'application/json'])->assertServerError();
    } finally {
        BoardItem::flushEventListeners();
    }
    expect(Storage::disk(Board::DISK)->allFiles())->toBe([]);
});

it('files are on a private disk without an address', function () {
    expect(config('filesystems.disks.board'))->toMatchArray(['driver' => 'local', 'serve' => false])->not->toHaveKey('url')
        ->and(config('filesystems.disks.board.root'))->toBe(storage_path('app/private/board'));
});

it('an item is edited and moved, and its column is numbered again', function () {
    $this->actingAs(boardUser(), 'sanctum');
    [$a, $b, $c] = array_map(fn ($title) => boardAdd(['title' => $title])['id'], ['a', 'b', 'c']);
    $busy = boardAdd(['title' => 'bezig', 'status' => 'busy'])['id'];
    $patch = fn (int $id, array $data) => $this->patchJson("/api/departments/ads/items/{$id}", $data)->assertOk();
    $order = fn (string $status) => collect($this->getJson('/api/departments/ads/items')->json('data'))->where('status', $status)
        ->mapWithKeys(fn ($i) => [$i['title'] => $i['position']])->all();

    $patch($c, ['position' => 0])->assertJsonPath('data.position', 0);
    expect($order('idea'))->toBe(['c' => 0, 'a' => 1, 'b' => 2]);
    $patch($a, ['status' => 'busy', 'position' => 0])->assertJsonPath('data.status', 'busy');
    expect($order('busy'))->toBe(['a' => 0, 'bezig' => 1]);
    $patch($b, ['status' => 'busy'])->assertJsonPath('data.position', 2);
    $patch($busy, ['position' => 99])->assertJsonPath('data.position', 2);
    expect($order('busy'))->toBe(['a' => 0, 'b' => 1, 'bezig' => 2]);

    $patch($c, ['title' => 'c2', 'body' => 'tekst'])->assertJsonPath('data.title', 'c2')->assertJsonPath('data.body', 'tekst');
    $patch($c, ['body' => null])->assertJsonPath('data.body', null)->assertJsonPath('data.title', 'c2');
    $events = AgentEvent::count();
    $patch($c, ['title' => 'c2']);
    $patch($c, ['position' => 0]);
    expect(AgentEvent::count())->toBe($events);
});

it('an item keeps its kind, and a link keeps an address', function () {
    $this->actingAs(boardUser(), 'sanctum');
    $note = boardAdd()['id'];
    $link = boardAdd(['kind' => 'link', 'url' => 'https://example.test'])['id'];
    $this->patchJson("/api/departments/ads/items/{$note}", ['url' => 'https://example.test'])->assertJsonValidationErrors('url');
    $this->patchJson("/api/departments/ads/items/{$link}", ['url' => null])->assertJsonValidationErrors('url');
    $this->patchJson("/api/departments/ads/items/{$link}", ['url' => 'javascript:alert(1)'])->assertJsonValidationErrors('url');
    $this->patchJson("/api/departments/ads/items/{$note}", ['title' => ''])->assertJsonValidationErrors('title');
    $this->patchJson("/api/departments/ads/items/{$note}", ['position' => -1])->assertJsonValidationErrors('position');
    $this->patchJson("/api/departments/ads/items/{$note}", ['kind' => 'file', 'department' => 'books', 'file_path' => '../.env', 'created_by' => 99])->assertOk();
    expect(BoardItem::find($note))->kind->toBe('note')->department->toBe('ads')->file_path->toBeNull();
});

it('an item is only reachable through its own department', function () {
    $this->actingAs(boardUser('lead', 'books'), 'sanctum');
    $books = boardAdd([], 'books')['id'];
    $this->actingAs(boardUser('lead'), 'sanctum');
    $this->patchJson("/api/departments/ads/items/{$books}", ['title' => 'x'])->assertNotFound();
    $this->deleteJson("/api/departments/ads/items/{$books}")->assertNotFound();
    $this->postJson("/api/departments/ads/items/{$books}/restore")->assertNotFound();
    $this->getJson("/api/departments/ads/items/{$books}/file")->assertNotFound();
    $this->getJson("/api/departments/books/items/{$books}/file")->assertForbidden();
    expect(BoardItem::sole()->title)->toBe('Idee');
});

it('who only looks can read and download, and change nothing', function () {
    $this->actingAs(boardUser(), 'sanctum');
    $id = $this->post('/api/departments/ads/items', ['kind' => 'file', 'title' => 'x', 'file' => upload('a.txt', 'hoi')], ['Accept' => 'application/json'])->json('data.id');
    $this->actingAs(boardUser('view'), 'sanctum');
    $this->getJson('/api/departments/ads/items')->assertOk()->assertJsonCount(1, 'data');
    $this->get("/api/departments/ads/items/{$id}/file")->assertOk();
    $this->postJson('/api/departments/ads/items', ['kind' => 'note', 'title' => 'x'])->assertForbidden();
    $this->patchJson("/api/departments/ads/items/{$id}", ['title' => 'x'])->assertForbidden();
    $this->deleteJson("/api/departments/ads/items/{$id}")->assertForbidden();
    $this->postJson("/api/departments/ads/items/{$id}/restore")->assertForbidden();
});

it('a deleted file is out of reach, comes back, and is gone for good after 30 days', function () {
    $this->actingAs(boardUser(), 'sanctum');
    $add = fn (string $name) => $this->post('/api/departments/ads/items', ['kind' => 'file', 'title' => $name, 'file' => upload($name, 'hoi')], ['Accept' => 'application/json'])->json('data.id');
    [$back, $old, $recent] = [$add('terug.txt'), $add('oud.txt'), $add('net.txt')];
    $disk = Storage::disk(Board::DISK);

    $this->deleteJson("/api/departments/ads/items/{$back}")->assertNoContent();
    $this->getJson("/api/departments/ads/items/{$back}/file")->assertNotFound();
    $this->deleteJson("/api/departments/ads/items/{$back}")->assertNotFound();
    $this->getJson('/api/departments/ads')->assertJsonPath('counts.board', 2)->assertJsonPath('counts.files', 2);
    $this->postJson("/api/departments/ads/items/{$back}/restore")->assertOk()->assertJsonPath('data.id', $back);
    $this->postJson("/api/departments/ads/items/{$back}/restore")->assertOk();
    $this->get("/api/departments/ads/items/{$back}/file")->assertOk();

    $this->deleteJson("/api/departments/ads/items/{$old}");
    $this->travel(2)->days();
    $this->deleteJson("/api/departments/ads/items/{$recent}");
    $this->travel(29)->days();
    $this->artisan('blackdivision:prune')->assertSuccessful();

    expect(BoardItem::withTrashed()->orderBy('id')->pluck('id')->all())->toBe([$back, $recent])
        ->and($disk->allFiles())->toHaveCount(2)
        ->and(AgentEvent::where('type', 'archive.pruned')->sole()->payload['board_items'])->toBe(1);
    $this->postJson("/api/departments/ads/items/{$old}/restore")->assertNotFound();
    $this->postJson("/api/departments/ads/items/{$recent}/restore")->assertOk();
});

it('every change is in the log, with who and where and without the text', function () {
    $user = boardUser();
    $this->actingAs($user, 'sanctum');
    $id = $this->post('/api/departments/ads/items', ['kind' => 'file', 'title' => 'GEHEIM titel', 'body' => 'GEHEIM tekst', 'file' => upload('GEHEIM.txt', 'GEHEIM inhoud')], ['Accept' => 'application/json'])->json('data.id');
    $this->patchJson("/api/departments/ads/items/{$id}", ['title' => 'GEHEIM 2']);
    $this->patchJson("/api/departments/ads/items/{$id}", ['status' => 'done']);
    $this->deleteJson("/api/departments/ads/items/{$id}");
    $this->postJson("/api/departments/ads/items/{$id}/restore");

    $events = AgentEvent::orderBy('id')->get();
    expect($events->pluck('type')->all())->toBe(['board.added', 'board.updated', 'board.moved', 'board.removed', 'board.restored'])
        ->and($events->pluck('department')->unique()->all())->toBe(['ads'])
        ->and($events->every(fn ($e) => $e->payload['user_id'] === $user->id && $e->payload['item_id'] === $id))->toBeTrue()
        ->and($events->toJson())->not->toContain('GEHEIM');
});

it('the deleted items are a list of their own, for who may put them back', function () {
    $this->actingAs(boardUser('lead', 'books'), 'sanctum');
    $this->deleteJson('/api/departments/books/items/'.boardAdd([], 'books')['id'])->assertNoContent();
    $this->actingAs(boardUser(), 'sanctum');
    [$first, $last, $kept] = array_map(fn ($title) => boardAdd(['title' => $title]), ['eerst', 'laatst', 'blijft']);
    $this->deleteJson("/api/departments/ads/items/{$last['id']}");
    $this->travel(1)->minutes();
    $this->deleteJson("/api/departments/ads/items/{$first['id']}");

    $deleted = $this->getJson('/api/departments/ads/items?deleted=1')->assertOk()->json('data');
    expect(array_column($deleted, 'title'))->toBe(['eerst', 'laatst'])
        ->and(array_keys($deleted[0]))->toBe([...array_keys($first), 'deleted_at'])
        ->and($deleted[0]['deleted_at'])->toBe(BoardItem::withTrashed()->find($first['id'])->deleted_at->toJSON());
    foreach (['', '?deleted=0'] as $query) {
        $list = $this->getJson("/api/departments/ads/items{$query}")->assertOk()->json('data');
        expect(array_column($list, 'id'))->toBe([$kept['id']])->and($list[0])->not->toHaveKey('deleted_at');
    }
    $this->getJson('/api/departments/ads/items?deleted=ja')->assertJsonValidationErrors('deleted');
    $this->getJson('/api/departments/books/items?deleted=1')->assertForbidden();

    $this->actingAs(boardUser('view'), 'sanctum');
    $this->getJson('/api/departments/ads/items?deleted=1')->assertForbidden();
    $this->getJson('/api/departments/ads/items')->assertOk();
});

it('the list of deleted items stops at the newest 100', function () {
    BoardItem::insert(array_map(fn ($i) => ['department' => 'ads', 'kind' => 'note', 'title' => "n{$i}", 'deleted_at' => now()->subMinutes($i)], range(1, 105)));
    $this->actingAs(boardUser(), 'sanctum')->getJson('/api/departments/ads/items?deleted=1')->assertJsonCount(100, 'data')
        ->assertJsonPath('data.0.title', 'n1')->assertJsonPath('data.99.title', 'n100');
});

it('the files of a department have a limit together, deleted ones included', function () {
    config(['blackdivision.board_max_bytes' => 10]);
    $this->actingAs(boardUser('edit', 'books'), 'sanctum');
    $send = fn (string $bytes, string $department = 'ads') => $this->post("/api/departments/{$department}/items", ['kind' => 'file', 'title' => 'x', 'file' => upload('a.txt', $bytes)], ['Accept' => 'application/json']);
    $send('123456789', 'books')->assertCreated(); // another department does not count

    $this->actingAs(boardUser(), 'sanctum');
    $id = $send('123456')->assertCreated()->json('data.id');
    $this->deleteJson("/api/departments/ads/items/{$id}")->assertNoContent();
    $send('12345')->assertJsonValidationErrors(['file' => 'opslag van deze afdeling is vol']);
    expect(Storage::disk(Board::DISK)->allFiles())->toHaveCount(2)->and(BoardItem::withTrashed()->count())->toBe(2);
    $send('1234')->assertCreated();
    boardAdd(); // a note takes no room

    // What is there already may always come back: it was counted all along.
    $this->postJson("/api/departments/ads/items/{$id}/restore")->assertOk();
});

it('the limit is 500 MB unless the settings say otherwise', function () {
    expect(config('blackdivision.board_max_bytes'))->toBe(500 * 1024 * 1024);
});

it('writing is limited per person', function () {
    $this->actingAs(boardUser(), 'sanctum');
    foreach (range(1, 60) as $i) {
        $this->postJson('/api/departments/ads/items', ['kind' => 'note', 'title' => 'x'])->assertCreated();
    }
    $this->postJson('/api/departments/ads/items', ['kind' => 'note', 'title' => 'x'])->assertTooManyRequests();
    $this->getJson('/api/departments/ads/items')->assertOk();
});

it('a board holds 500 items', function () {
    $this->actingAs(boardUser(), 'sanctum');
    BoardItem::insert(array_fill(0, 500, ['department' => 'ads', 'kind' => 'note', 'title' => 'x', 'created_at' => now(), 'updated_at' => now()]));
    $this->postJson('/api/departments/ads/items', ['kind' => 'note', 'title' => 'x'])->assertJsonValidationErrors('title');

    // Also when one comes back.
    $id = BoardItem::first()->id;
    $this->deleteJson("/api/departments/ads/items/{$id}")->assertNoContent();
    $new = boardAdd()['id'];
    $this->postJson("/api/departments/ads/items/{$id}/restore")->assertJsonValidationErrors(['item' => 'Dit bord is vol']);
    expect(BoardItem::find($id))->toBeNull();
    $this->deleteJson("/api/departments/ads/items/{$new}");
    $this->postJson("/api/departments/ads/items/{$id}/restore")->assertOk();
    $this->postJson("/api/departments/ads/items/{$id}/restore")->assertOk(); // already back, so nothing to add
});

it('the demo board is made up, says so, and is not put back after a delete', function () {
    $this->seed(DemoSeeder::class);
    $count = BoardItem::count();
    expect($count)->toBeGreaterThan(5)
        ->and(BoardItem::where('kind', 'note')->where('title', 'not like', 'Voorbeeld:%')->count())->toBe(0);
    BoardItem::first()->delete();
    $this->seed(DemoSeeder::class);
    expect(BoardItem::count())->toBe($count - 1);
});
