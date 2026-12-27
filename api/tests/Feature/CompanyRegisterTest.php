<?php

use App\Models\Agent;
use App\Models\CompanyTool;
use App\Models\Department;
use App\Models\KnowledgeEntry;
use App\Services\Company\CompanySync;
use Database\Seeders\CompanySeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

const COMPANY_HEADINGS = ['Doel', 'Wanneer', 'Leest', 'Stappen', 'Grenzen', 'Output', 'Goedkeuring'];

function companyFixture(): array
{
    return require base_path('tests/Fixtures/company.php');
}

function catalogueFile(): string
{
    return database_path('seeders/data/company.php');
}

/** The real catalogue; fails the test (instead of a fatal require) while the file is missing. */
function catalogue(): array
{
    expect(file_exists(catalogueFile()))->toBeTrue('database/seeders/data/company.php is missing');

    return require catalogueFile();
}

/** Every agent of a data file as [department key, agent row]. */
function catalogueAgents(array $data): array
{
    $agents = [];
    foreach ($data['departments'] as $department) {
        foreach ($department['agents'] as $agent) {
            $agents[] = [$department['key'], $agent];
        }
    }

    return $agents;
}

beforeEach(function () {
    config(['blackdivision.company_data' => base_path('tests/Fixtures/company.php')]);
});

// --- The real catalogue (database/seeders/data/company.php) ---

it('seeds 9 departments in site order, 53 agents and 8 tools', function () {
    config(['blackdivision.company_data' => catalogueFile()]);

    $this->seed(CompanySeeder::class);

    expect(Department::count())->toBe(9)
        ->and(Agent::count())->toBe(53)
        ->and(CompanyTool::count())->toBe(8)
        ->and(Department::orderBy('sort')->pluck('key')->all())
        ->toBe(['chatbots', 'software', 'growth', 'admin', 'ads', 'faceless', 'data', 'books', 'trading'])
        ->and(CompanyTool::pluck('key')->sort()->values()->all())
        ->toBe(['books', 'calendar', 'calls', 'chat', 'crm', 'files', 'inbox', 'payments']);
});

it('every agent job is one sentence of at most 160 characters', function () {
    foreach (catalogueAgents(catalogue()) as [, $agent]) {
        expect(mb_strlen($agent['job']))->toBeLessThanOrEqual(160, "{$agent['slug']}: job too long")
            ->and(str_ends_with($agent['job'], '.'))->toBeTrue("{$agent['slug']}: job must end with a full stop")
            ->and(str_contains(rtrim($agent['job'], '.'), '. '))->toBeFalse("{$agent['slug']}: job must be one sentence");
    }
});

it('every workflow has the seven headings', function () {
    foreach (catalogueAgents(catalogue()) as [, $agent]) {
        $last = -1;
        foreach (COMPANY_HEADINGS as $heading) {
            $found = preg_match('/^## '.$heading.'[ \t]*$/m', $agent['workflow'], $match, PREG_OFFSET_CAPTURE);
            expect($found)->toBe(1, "{$agent['slug']}: missing ## {$heading}")
                ->and($match[0][1])->toBeGreaterThan($last, "{$agent['slug']}: ## {$heading} out of order");
            $last = $match[0][1];
        }
        expect(mb_strlen($agent['workflow']))->toBeLessThanOrEqual(5000);
    }
});

it('slugs are unique across the company', function () {
    $slugs = array_map(fn ($row) => $row[1]['slug'], catalogueAgents(catalogue()));

    expect($slugs)->toHaveCount(53)
        ->and(array_unique($slugs))->toHaveCount(count($slugs));
});

it('every department has the team of five first, in order, and only the known specialists', function () {
    $specialists = [];
    foreach (catalogue()['departments'] as $department) {
        $key = $department['key'];
        $agents = collect($department['agents']);
        expect($agents->take(5)->pluck('role')->all())->toBe(Agent::TEAM_ROLES, $key)
            ->and($agents->take(5)->pluck('slug')->all())->toBe($key === 'chatbots'
                ? ['tracker', 'predictor', 'commander', 'chatbots_maker', 'chatbots_reflector']
                : array_map(fn (string $role) => "{$key}_{$role}", Agent::TEAM_ROLES));
        $rest = $agents->skip(5);
        expect($rest->pluck('role')->unique()->values()->all())->toBe($rest->isEmpty() ? [] : ['specialist']);
        $specialists = [...$specialists, ...$rest->map(fn (array $a) => "{$key}.{$a['slug']}")->all()];
    }

    expect($specialists)->toBe(['admin.archivist', 'trading.entry', 'trading.scalper', 'trading.hedge', 'trading.risk', 'trading.exit', 'trading.news', 'trading.pilot']);
});

it('no agent claims to search the web, send or publish', function () {
    foreach (catalogueAgents(catalogue()) as [, $agent]) {
        $steps = str($agent['workflow'])->between('## Stappen', '## Grenzen')->lower();
        expect(preg_match('/zoek op internet|googel|publiceer|verstuur|plaats de (post|advertentie|video)|upload het/u', $steps))->toBe(0, $agent['slug']);
    }
});

it('the workflows of the teams are their own texts', function () {
    $steps = array_map(fn ($row) => str($row[1]['workflow'])->between('## Stappen', '## Grenzen')->toString(), catalogueAgents(catalogue()));

    expect(array_unique($steps))->toHaveCount(53);
});

it('locked agents are tracker, predictor, commander, risk, news, archivist', function () {
    config(['blackdivision.company_data' => catalogueFile()]);
    app(CompanySync::class)->run();

    $locked = Agent::where('locked', true)->get()->map->slug()->sort()->values()->all();

    expect($locked)->toBe(['archivist', 'commander', 'news', 'predictor', 'risk', 'tracker']);
});

// --- Sync behaviour (fixture data) ---

it('sync writes departments, agents and tools from the data file', function () {
    $counts = app(CompanySync::class)->run();

    expect($counts)->toMatchArray(['departments' => 2, 'agents' => 6, 'tools' => 3]);

    $entry = Agent::where('key', 'trading.entry')->first();
    expect($entry->slug())->toBe('entry')
        ->and($entry->department->key)->toBe('trading')
        ->and($entry->enabled)->toBeTrue()
        ->and($entry->locked)->toBeFalse()
        ->and($entry->tools)->toBe([])
        ->and($entry->workflow_edited_at)->toBeNull();
    expect(Agent::where('key', 'trading.risk')->value('locked'))->toBeTrue()
        ->and(Agent::where('key', 'customer.commander')->value('needs_approval'))->toBeTrue()
        ->and(CompanyTool::where('key', 'calendar')->value('status'))->toBe('not_connected');
});

it('sync keeps a workflow that has workflow_edited_at set', function () {
    app(CompanySync::class)->run();
    Agent::where('key', 'trading.entry')->update(['workflow' => '## Doel mijn eigen tekst', 'workflow_edited_at' => now()]);

    $data = companyFixture();
    $data['departments'][1]['agents'][0]['workflow'] = '## Doel nieuwe tekst uit het bestand';
    $data['departments'][1]['agents'][0]['job'] = 'Opent papieren posities.';
    app(CompanySync::class)->run($data);

    $entry = Agent::where('key', 'trading.entry')->first();
    expect($entry->workflow)->toBe('## Doel mijn eigen tekst')
        ->and($entry->job)->toBe('Opent papieren posities.');
});

it('sync updates an unedited workflow even after an enabled toggle', function () {
    app(CompanySync::class)->run();
    $this->travel(5)->minutes();
    Agent::where('key', 'trading.entry')->first()->update(['enabled' => false]);

    $data = companyFixture();
    $data['departments'][1]['agents'][0]['workflow'] = "## Doel\nNieuw.";
    app(CompanySync::class)->run($data);

    expect(Agent::where('key', 'trading.entry')->value('workflow'))->toBe("## Doel\nNieuw.");
});

it('sync never changes enabled', function () {
    app(CompanySync::class)->run();
    Agent::where('key', 'trading.entry')->update(['enabled' => false]);

    app(CompanySync::class)->run();

    expect(Agent::where('key', 'trading.entry')->value('enabled'))->toBeFalse()
        ->and(Agent::where('key', 'customer.triage')->value('enabled'))->toBeTrue();
});

it('sync takes the locked list from code, not from the data file', function () {
    $data = companyFixture();
    $data['departments'][1]['agents'][1]['locked'] = false; // risk
    $data['departments'][1]['agents'][0]['locked'] = true;  // entry
    app(CompanySync::class)->run($data);

    expect(Agent::where('key', 'trading.risk')->value('locked'))->toBeTrue()
        ->and(Agent::where('key', 'trading.entry')->value('locked'))->toBeFalse();
});

it('a department or agent that left the file is archived, not deleted, and comes back as it was', function () {
    app(CompanySync::class)->run();
    $triage = Agent::where('key', 'customer.triage')->first();
    $triage->update(['enabled' => false, 'workflow' => '## Doel mijn eigen tekst', 'workflow_edited_at' => now()]);

    $data = companyFixture();
    array_shift($data['departments']);
    app(CompanySync::class)->run($data);
    app(CompanySync::class)->run($data); // again: the time of archiving does not move

    expect(Department::pluck('key')->all())->toBe(['trading'])->and(Agent::count())->toBe(3);
    $row = Agent::withoutGlobalScope('archived')->find($triage->id);
    expect($row->archived_at)->not->toBeNull()->and($row->workflow)->toBe('## Doel mijn eigen tekst')
        ->and(Department::withoutGlobalScope('archived')->count())->toBe(2);

    app(CompanySync::class)->run();

    expect(Agent::where('key', 'customer.triage')->sole())->id->toBe($triage->id)->enabled->toBeFalse()
        ->workflow->toBe('## Doel mijn eigen tekst')->archived_at->toBeNull()
        ->and(Department::count())->toBe(2)->and(Agent::count())->toBe(6);
});

it('an agent that moves to another department keeps its row, its switch and its edited workflow', function () {
    app(CompanySync::class)->run();
    $before = Agent::where('key', 'customer.triage')->first();
    $before->update(['enabled' => false, 'workflow' => '## Doel mijn eigen tekst', 'workflow_edited_at' => now()]);

    $data = companyFixture();
    $data['departments'][1]['agents'][] = array_pop($data['departments'][0]['agents']);
    app(CompanySync::class)->run($data);

    expect(Agent::where('key', 'trading.triage')->sole())->id->toBe($before->id)->enabled->toBeFalse()
        ->workflow->toBe('## Doel mijn eigen tekst')->department->key->toBe('trading')
        ->and(Agent::withoutGlobalScope('archived')->count())->toBe(6);
});

it('the old register becomes the nine departments without a second chat, desk or archivist', function () {
    // The register as it was on 2026-12-23: these ten move or stay, the others are archived.
    $old = ['customer' => ['tracker', 'predictor', 'commander', 'triage'], 'backoffice' => ['archivist', 'invoicer'],
        'trading' => ['entry', 'scalper', 'hedge', 'risk', 'exit', 'news'], 'sales' => ['opener']];
    foreach ($old as $key => $slugs) {
        $department = Department::create(['key' => $key, 'name' => $key, 'mission' => 'm']);
        foreach ($slugs as $slug) {
            $department->agents()->create(['key' => "{$key}.{$slug}", 'name' => $slug, 'job' => 'j', 'trigger' => 't', 'tools' => [],
                'status' => 'running', 'enabled' => $slug !== 'scalper', 'workflow' => 'oud', 'workflow_edited_at' => $slug === 'commander' ? now() : null]);
        }
    }
    $ids = Agent::get()->mapWithKeys(fn (Agent $a) => [$a->slug() => $a->id]);

    app(CompanySync::class)->run(catalogue());

    $now = Agent::get()->keyBy(fn (Agent $a) => $a->slug());
    foreach (['tracker' => 'chatbots', 'predictor' => 'chatbots', 'commander' => 'chatbots', 'archivist' => 'admin', 'entry' => 'trading', 'news' => 'trading'] as $slug => $department) {
        expect($now[$slug])->id->toBe($ids[$slug])->key->toBe("{$department}.{$slug}");
    }
    expect($now)->toHaveCount(53)
        ->and($now['scalper']->enabled)->toBeFalse()
        ->and($now['commander']->workflow)->toBe('oud')
        ->and($now['tracker']->workflow)->not->toBe('oud')
        ->and($now->has('opener'))->toBeFalse()
        ->and(Agent::withoutGlobalScope('archived')->whereNotNull('archived_at')->count())->toBe(3)
        ->and(Department::withoutGlobalScope('archived')->whereNotNull('archived_at')->pluck('key')->sort()->values()->all())->toBe(['backoffice', 'customer', 'sales']);

    $this->artisan('blackdivision:prune')->assertSuccessful();
    expect(Agent::where('key', 'admin.archivist')->first()->last_run_at)->not->toBeNull();
});

it('sync rejects a wrong role, accent or for_sale', function (Closure $break) {
    $data = companyFixture();
    $break($data['departments'][0]);

    expect(fn () => app(CompanySync::class)->run($data))->toThrow(InvalidArgumentException::class);
    expect(Agent::count())->toBe(0);
})->with([
    'unknown role' => [function (array &$d) {
        $d['agents'][0]['role'] = 'boss';
    }],
    'two makers' => [function (array &$d) {
        $d['agents'][0]['role'] = $d['agents'][1]['role'] = 'maker';
    }],
    'accent' => [function (array &$d) {
        $d['accent'] = 'green';
    }],
    'for_sale' => [function (array &$d) {
        unset($d['for_sale']);
    }],
]);

it('sync rejects an unknown agent or tool status', function () {
    $data = companyFixture();
    $data['departments'][0]['agents'][0]['status'] = 'sleeping';

    expect(fn () => app(CompanySync::class)->run($data))->toThrow(InvalidArgumentException::class);
    expect(Agent::count())->toBe(0);

    $data = companyFixture();
    $data['tools'][0]['status'] = 'maybe';
    expect(fn () => app(CompanySync::class)->run($data))->toThrow(InvalidArgumentException::class);
});

it('sync-company command is idempotent', function () {
    $this->artisan('blackdivision:sync-company')->assertSuccessful();
    $first = [Department::count(), Agent::count(), CompanyTool::count()];

    $this->artisan('blackdivision:sync-company')->assertSuccessful();

    expect([Department::count(), Agent::count(), CompanyTool::count()])->toBe($first)
        ->and($first)->toBe([2, 6, 3]);
});

it('sync-company command fails clearly when the data file is missing', function () {
    config(['blackdivision.company_data' => base_path('tests/Fixtures/does-not-exist.php')]);

    $this->artisan('blackdivision:sync-company')->assertFailed();
    expect(Department::count())->toBe(0);
});

it('company seeder runs the same sync', function () {
    $this->seed(CompanySeeder::class);

    expect(Agent::count())->toBe(6);
});

it('sync creates the one paper account if missing and never resets it', function () {
    expect(Schema::hasTable('paper_accounts'))->toBeTrue('the ledger migration is missing');

    expect(app(CompanySync::class)->run()['paper_account'])->toBeTrue();
    $account = DB::table('paper_accounts')->sole();
    expect($account->currency)->toBe('EUR')
        ->and(bccomp((string) $account->starting_equity, '10000', 2))->toBe(0)
        ->and(bccomp((string) $account->cash, '10000', 2))->toBe(0);

    DB::table('paper_accounts')->update(['cash' => '9876.54']);
    app(CompanySync::class)->run();

    expect(DB::table('paper_accounts')->count())->toBe(1)
        ->and(bccomp((string) DB::table('paper_accounts')->value('cash'), '9876.54', 2))->toBe(0);
});

it('sync skips the paper account while the ledger tables do not exist', function () {
    foreach (['paper_equity_points', 'paper_positions', 'paper_accounts'] as $table) {
        Schema::dropIfExists($table);
    }

    expect(app(CompanySync::class)->run())->toMatchArray(['agents' => 6, 'paper_account' => false]);
});

it('knowledge has a contract category and a public subset', function () {
    expect(KnowledgeEntry::CATEGORIES)->toContain('contract')
        ->and(KnowledgeEntry::PUBLIC_CATEGORIES)->toBe(['faq', 'pricing', 'policy']);
});
