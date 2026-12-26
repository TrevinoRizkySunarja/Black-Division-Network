<?php

use App\Models\AgentEvent;
use App\Models\Department;
use App\Models\DepartmentPage;
use App\Models\KnowledgeEntry;
use App\Models\User;
use App\Services\Company\CompanySync;

function sectionUser(string $level, string $department = 'ads', string $role = 'viewer'): User
{
    return withLevels(User::factory()->create(['role' => $role]), [$department => $level]);
}

function siteText(array $overrides = []): array
{
    return $overrides + [
        'line' => 'Een zin over de dienst.',
        'facts' => ['Feit één', 'Feit twee', 'Feit drie'],
        'intro' => 'Wat je krijgt & wat het je scheelt.',
        'get' => ['Een', 'Twee', 'Drie'],
        'steps' => [['title' => 'Stap 1', 'text' => 'Uitleg 1'], ['title' => 'Stap 2', 'text' => 'Uitleg 2'], ['title' => 'Stap 3', 'text' => 'Uitleg 3']],
        'need' => ['Een halfuur'],
    ];
}

function publicPage(string $key = 'ads')
{
    return test()->getJson("/api/public/departments/{$key}/page")->assertOk()->json('data');
}

beforeEach(function () {
    config(['blackdivision.company_data' => database_path('seeders/data/company.php')]);
    app(CompanySync::class)->run();
});

// --- the section as a whole ---

it('a department shows access, handbook, counts and page', function () {
    KnowledgeEntry::create(['title' => 'A', 'body' => 'b', 'category' => 'faq', 'department' => 'ads']);
    KnowledgeEntry::create(['title' => 'B', 'body' => 'b', 'category' => 'faq']);
    $this->actingAs(sectionUser('edit'), 'sanctum');

    $json = $this->getJson('/api/departments/ads')->assertOk()->json();
    expect(array_keys($json))->toBe(['department', 'agents', 'access', 'handbook', 'counts', 'page'])
        ->and($json['access'])->toBe('edit')
        ->and(array_keys($json['handbook']))->toBe(['body', 'updated_at', 'updated_by'])
        ->and($json['handbook'])->updated_by->toBeNull()->body->toStartWith('# Advertising: werkwijze')
        ->and($json['counts'])->toBe(['board' => 0, 'files' => 0, 'knowledge' => 1, 'runs_review' => 0])
        ->and($json['page'])->toBeNull();

    $this->putJson('/api/departments/ads/page', ['text' => siteText()])->assertOk();
    $this->getJson('/api/departments/ads')->assertJsonPath('page', ['published_at' => null, 'has_draft' => true]);
});

// --- handbook ---

it('every department starts with the handbook that comes with the app', function () {
    foreach (Department::all() as $department) {
        expect($department->handbook)->toStartWith('# ')->toContain('## Grenzen')->not->toContain("\r")
            ->and(mb_strlen($department->handbook))->toBeLessThanOrEqual(20000);
    }
    expect(Department::where('key', 'trading')->value('handbook'))->toContain('Papier, geen echt geld, geen advies')->toContain('geen bewijs');
});

it('the sync fills an empty handbook and leaves a written one alone', function () {
    Department::where('key', 'ads')->update(['handbook' => 'Zelf geschreven']);
    Department::where('key', 'books')->update(['handbook' => null]);
    app(CompanySync::class)->run();
    expect(Department::where('key', 'ads')->value('handbook'))->toBe('Zelf geschreven')
        ->and(Department::where('key', 'books')->value('handbook'))->toStartWith('# Boekverkoop');
});

it('lead writes the handbook, edit cannot', function () {
    $this->actingAs(sectionUser('edit'), 'sanctum')->putJson('/api/departments/ads/handbook', ['body' => 'x'])->assertForbidden();

    $lead = sectionUser('lead');
    $this->actingAs($lead, 'sanctum');
    $this->putJson('/api/departments/ads/handbook', ['body' => "# Nieuw\n\nGEHEIM <b>tekst</b>"])->assertOk()
        ->assertJsonPath('handbook.body', "# Nieuw\n\nGEHEIM <b>tekst</b>")->assertJsonPath('handbook.updated_by', $lead->name);
    foreach (['', str_repeat('a', 20001), "a\x07"] as $body) {
        $this->putJson('/api/departments/ads/handbook', ['body' => $body])->assertJsonValidationErrors('body');
    }

    $event = AgentEvent::where('type', 'handbook.updated')->sole();
    expect($event->department)->toBe('ads')->and($event->payload['user_id'])->toBe($lead->id)->and($event->toJson())->not->toContain('GEHEIM');
});

it('a handbook that somebody else saved in between gives 409, also within the same second', function () {
    $this->actingAs(sectionUser('lead'), 'sanctum');
    $save = fn (string $body, array $more = []) => $this->putJson('/api/departments/ads/handbook', ['body' => $body] + $more);
    $start = $this->getJson('/api/departments/ads')->json('handbook.updated_at');

    $this->travel(5)->milliseconds();
    $mine = $save('eerste', ['updated_at' => $start])->assertOk()->json('handbook.updated_at');
    $this->travel(5)->milliseconds();
    $save('tweede', ['updated_at' => $start])->assertConflict()->assertJsonStructure(['message']);
    $save('tweede', ['updated_at' => null])->assertConflict();
    expect(Department::where('key', 'ads')->value('handbook'))->toBe('eerste');

    $save('derde', ['updated_at' => $mine])->assertOk();
    $save('zonder controle')->assertOk();
    $save('x', ['updated_at' => 'gisteren of zo'])->assertJsonValidationErrors('updated_at');
});

it('the first handbook of a department has no time to start from', function () {
    Department::where('key', 'ads')->update(['handbook' => null, 'handbook_updated_at' => null]);
    $this->actingAs(sectionUser('lead'), 'sanctum');
    $this->getJson('/api/departments/ads')->assertJsonPath('handbook', null);
    $this->putJson('/api/departments/ads/handbook', ['body' => 'eerste', 'updated_at' => null])->assertOk();
    $this->putJson('/api/departments/ads/handbook', ['body' => 'ook eerste', 'updated_at' => null])->assertConflict();
});

// --- site text ---

it('edit saves a draft, lead publishes it, the public route shows it, and a revert brings the site text back', function () {
    $edit = sectionUser('edit');
    $lead = sectionUser('lead');
    $empty = ['draft' => null, 'published' => null, 'published_at' => null, 'published_by' => null, 'version' => 0];
    $this->actingAs($edit, 'sanctum');
    $this->getJson('/api/departments/ads/page')->assertOk()->assertExactJson($empty);
    expect(publicPage())->toBeNull();

    $this->putJson('/api/departments/ads/page', ['text' => siteText()])->assertOk()
        ->assertJsonPath('draft', siteText())->assertJsonPath('published', null)->assertJsonPath('version', 1);
    expect(publicPage())->toBeNull(); // a draft is nobody else's business
    $this->postJson('/api/departments/ads/page/publish')->assertForbidden();
    $this->postJson('/api/departments/ads/page/revert')->assertForbidden();

    $this->actingAs($lead, 'sanctum');
    $this->postJson('/api/departments/ads/page/publish')->assertOk()->assertJsonPath('published', siteText())->assertJsonPath('draft', null)
        ->assertJsonPath('published_by', $lead->name)->assertJsonPath('version', 2)->assertJsonPath('published_at', fn ($at) => $at !== null);
    expect(publicPage())->toBe(siteText())->and(publicPage('books'))->toBeNull();
    $this->postJson('/api/departments/ads/page/publish')->assertJsonValidationErrors('text');

    $this->postJson('/api/departments/ads/page/revert')->assertOk()->assertExactJson(['version' => 3] + $empty);
    expect(publicPage())->toBeNull()
        ->and(DepartmentPage::sole()->previous['published'])->toBe(siteText()); // set aside, not thrown away
    $this->getJson('/api/departments/ads')->assertJsonPath('page', null);

    $events = AgentEvent::where('type', 'like', 'page.%')->orderBy('id')->get();
    expect($events->pluck('type')->all())->toBe(['page.saved', 'page.published', 'page.reverted'])
        ->and($events->pluck('department')->unique()->all())->toBe(['ads'])
        ->and($events->toJson())->not->toContain('Feit');
});

it('an older version is refused with 409 for save, publish and revert', function () {
    $this->actingAs(sectionUser('lead'), 'sanctum');
    $save = fn (string $line, array $more = []) => $this->putJson('/api/departments/ads/page', ['text' => siteText(['line' => $line])] + $more);
    $save('eerste', ['version' => 0])->assertOk()->assertJsonPath('version', 1);
    $save('tweede', ['version' => 0])->assertConflict()->assertJsonStructure(['message']);
    $this->postJson('/api/departments/ads/page/publish', ['version' => 0])->assertConflict();
    $this->postJson('/api/departments/ads/page/revert', ['version' => 0])->assertConflict();
    $this->getJson('/api/departments/ads/page')->assertJsonPath('draft.line', 'eerste')->assertJsonPath('published', null)->assertJsonPath('version', 1);
    $save('tweede', ['version' => 1])->assertOk();
    $save('zonder controle')->assertOk();
    $save('x', ['version' => 'nieuw'])->assertJsonValidationErrors('version');
});

it('saving the same draft twice is one change', function () {
    $this->actingAs(sectionUser('edit'), 'sanctum');
    $this->putJson('/api/departments/ads/page', ['text' => siteText()])->assertJsonPath('version', 1);
    $this->putJson('/api/departments/ads/page', ['text' => siteText()])->assertOk()->assertJsonPath('version', 1);
    expect(AgentEvent::where('type', 'page.saved')->count())->toBe(1);
});

it('refuses a text with parts missing, too much, too long, html or stuff that is not a text', function (array $change, string $field) {
    $this->actingAs(sectionUser('edit'), 'sanctum');
    $this->putJson('/api/departments/ads/page', ['text' => siteText($change)])->assertJsonValidationErrors($field);
    expect(DepartmentPage::count())->toBe(0);
})->with([
    'empty line' => [['line' => ''], 'text.line'],
    'two facts' => [['facts' => ['a', 'b']], 'text.facts'],
    'facts with names' => [['facts' => ['a' => 'a', 'b' => 'b', 'c' => 'c']], 'text.facts'],
    'two things to get' => [['get' => ['a', 'b']], 'text.get'],
    'nine things to get' => [['get' => array_fill(0, 9, 'a')], 'text.get'],
    'two steps' => [['steps' => [['title' => 'a', 'text' => 'b'], ['title' => 'a', 'text' => 'b']]], 'text.steps'],
    'step without text' => [['steps' => array_fill(0, 3, ['title' => 'a'])], 'text.steps.0.text'],
    'step with a picture' => [['steps' => array_fill(0, 3, ['title' => 'a', 'text' => 'b', 'image' => 1])], 'text.steps.0'],
    'nothing needed' => [['need' => []], 'text.need'],
    'long line' => [['line' => str_repeat('a', 161)], 'text.line'],
    'html' => [['intro' => 'Klik <a href="https://example.test">hier</a>'], 'text.intro'],
    'script' => [['need' => ['<script>alert(1)</script>']], 'text.need.0'],
    'line break' => [['intro' => "a\nb"], 'text.intro'],
    'control character' => [['facts' => ['a', "b\x08", 'c']], 'text.facts.1'],
    'list as a line' => [['line' => ['a']], 'text.line'],
    'a status' => [['status' => 'Draait al jaren'], 'text'],
    'a price' => [['price' => '€ 1'], 'text'],
]);

it('trading has a text too, but not its status or its disclaimer', function () {
    $this->actingAs(sectionUser('lead', 'trading'), 'sanctum');
    $this->putJson('/api/departments/trading/page', ['text' => siteText()])->assertOk();
    foreach (['disclaimer' => 'Gegarandeerde winst', 'status' => 'Echt geld', 'never' => []] as $part => $value) {
        $this->putJson('/api/departments/trading/page', ['text' => siteText([$part => $value])])->assertJsonValidationErrors('text');
    }
    $this->postJson('/api/departments/trading/page/publish')->assertOk();
    expect(array_keys(publicPage('trading')))->toBe(['line', 'facts', 'intro', 'get', 'steps', 'need']);
});

it('the public page needs no login, sets no cookie, may be cached for a minute and is limited', function () {
    $response = $this->getJson('/api/public/departments/ads/page', ['Origin' => 'http://localhost:5173', 'Referer' => 'http://localhost:5173/'])->assertOk()->assertExactJson(['data' => null]);
    expect($response->headers->get('Cache-Control'))->toContain('public')->toContain('max-age=60')
        ->and($response->headers->getCookies())->toBe([]);
    $this->getJson('/api/public/departments/bestaat-niet/page')->assertNotFound();
    Department::where('key', 'books')->update(['archived_at' => now()]);
    $this->getJson('/api/public/departments/books/page')->assertNotFound();

    foreach (range(4, 120) as $i) {
        $this->getJson('/api/public/departments/ads/page')->assertOk();
    }
    $this->getJson('/api/public/departments/ads/page')->assertTooManyRequests();
});

// --- knowledge of a department ---

it('general knowledge goes by role and that of a department by level', function () {
    $general = KnowledgeEntry::create(['title' => 'Algemeen', 'body' => 'b', 'category' => 'faq'])->id;
    $books = KnowledgeEntry::create(['title' => 'Van books', 'body' => 'b', 'category' => 'faq', 'department' => 'books'])->id;
    $entry = ['title' => 't', 'body' => 'b', 'category' => 'sop'];

    $this->actingAs(sectionUser('edit'), 'sanctum'); // a viewer in the company, edit at ads
    $id = $this->postJson('/api/knowledge', $entry + ['department' => 'ads'])->assertCreated()->assertJsonPath('data.department', 'ads')->json('data.id');
    $this->postJson('/api/knowledge', $entry)->assertForbidden();
    $this->postJson('/api/knowledge', $entry + ['department' => null])->assertForbidden();
    $this->postJson('/api/knowledge', $entry + ['department' => 'books'])->assertForbidden();
    $this->putJson("/api/knowledge/{$general}", $entry)->assertForbidden();
    $this->putJson("/api/knowledge/{$general}", $entry + ['department' => 'ads'])->assertForbidden();
    $this->putJson("/api/knowledge/{$books}", $entry + ['department' => 'ads'])->assertForbidden();
    $this->deleteJson("/api/knowledge/{$books}")->assertForbidden();
    // Making it general would put it in front of the public chat.
    $this->putJson("/api/knowledge/{$id}", $entry + ['department' => null])->assertForbidden();
    $this->putJson("/api/knowledge/{$id}", $entry + ['department' => 'books'])->assertForbidden();
    $this->putJson("/api/knowledge/{$id}", ['title' => 'nieuw'] + $entry)->assertOk()->assertJsonPath('data.department', 'ads');

    $titles = fn (string $query = '') => collect($this->getJson("/api/knowledge{$query}")->assertOk()->json('data'))->pluck('title')->all();
    expect($titles())->toBe(['Algemeen'])->and($titles('?department=ads'))->toBe(['nieuw']);
    $this->getJson('/api/knowledge?department=books')->assertForbidden();
    $this->getJson('/api/knowledge?department[]=ads')->assertUnprocessable();
    $this->deleteJson("/api/knowledge/{$id}")->assertNoContent();

    // A manager may write general knowledge, and is still a stranger at a department.
    $this->actingAs(sectionUser('view', 'ads', 'manager'), 'sanctum');
    $this->postJson('/api/knowledge', $entry)->assertCreated()->assertJsonPath('data.department', null);
    $this->postJson('/api/knowledge', $entry + ['department' => 'ads'])->assertForbidden();

    $this->actingAs(User::factory()->create(['role' => 'owner']), 'sanctum');
    $this->postJson('/api/knowledge', $entry + ['department' => 'bestaat-niet'])->assertJsonValidationErrors('department');
    $this->postJson('/api/knowledge', $entry + ['department' => ['ads']])->assertJsonValidationErrors('department');
    $this->putJson("/api/knowledge/{$books}", $entry + ['department' => null])->assertOk()->assertJsonPath('data.department', null);
});

it('company counts general knowledge only', function () {
    KnowledgeEntry::create(['title' => 'A', 'body' => 'b', 'category' => 'faq']);
    KnowledgeEntry::create(['title' => 'B', 'body' => 'b', 'category' => 'faq', 'department' => 'ads']);
    $this->actingAs(User::factory()->create(['role' => 'owner']), 'sanctum')->getJson('/api/company')->assertJsonPath('knowledge.faq', 1);
});

it('a change of knowledge is in the log of the right department, without the text', function () {
    $this->actingAs(User::factory()->create(['role' => 'owner']), 'sanctum');
    $entry = ['title' => 'GEHEIM', 'body' => 'GEHEIM', 'category' => 'sop'];
    $id = $this->postJson('/api/knowledge', $entry + ['department' => 'ads'])->json('data.id');
    $this->putJson("/api/knowledge/{$id}", $entry)->assertOk(); // nothing changed
    $this->putJson("/api/knowledge/{$id}", $entry + ['department' => null]);
    $this->deleteJson("/api/knowledge/{$id}");
    $events = AgentEvent::orderBy('id')->get();
    expect($events->map(fn ($e) => [$e->type, $e->department])->all())
        ->toBe([['knowledge.added', 'ads'], ['knowledge.updated', null], ['knowledge.moved', 'ads'], ['knowledge.removed', null]])
        ->and($events->toJson())->not->toContain('GEHEIM');
});

it('the agents get general knowledge, that of one department on request, and the public chat never', function () {
    $add = fn (string $title, ?string $department, string $category = 'faq', bool $active = true) => KnowledgeEntry::create(['title' => $title, 'body' => 'b', 'category' => $category, 'department' => $department, 'is_active' => $active]);
    $add('algemeen', null);
    $add('werkwijze', null, 'sop');
    foreach (['faq', 'pricing', 'policy'] as $category) {
        $add("ads {$category}", 'ads', $category);
    }
    $add('ads werkwijze', 'ads', 'sop');
    $add('ads uit', 'ads', 'faq', false);
    $add('books', 'books');
    $titles = fn (string $query) => collect($this->getJson("/api/service/knowledge{$query}", ['X-Service-Token' => 'test-service-token'])->assertOk()->json('data'))->pluck('title')->all();

    expect($titles('?audience=public'))->toBe(['algemeen'])
        ->and($titles(''))->toBe(['algemeen', 'werkwijze'])
        ->and($titles('?department=ads'))->toBe(['algemeen', 'ads faq', 'ads pricing', 'ads policy', 'ads werkwijze']);
    foreach (['?audience=public&department=ads', '?department=', '?department=bestaat-niet', '?department[]=ads', '?audience='] as $query) {
        $this->getJson("/api/service/knowledge{$query}", ['X-Service-Token' => 'test-service-token'])->assertUnprocessable();
    }
});
