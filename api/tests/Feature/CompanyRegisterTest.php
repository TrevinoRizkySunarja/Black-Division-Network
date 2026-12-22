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

it('seeds 8 departments, 41 agents and 8 tools', function () {
    config(['blackdivision.company_data' => catalogueFile()]);

    $this->seed(CompanySeeder::class);

    expect(Department::count())->toBe(8)
        ->and(Agent::count())->toBe(41)
        ->and(CompanyTool::count())->toBe(8)
        ->and(Department::orderBy('sort')->pluck('key')->all())
        ->toBe(['sales', 'deals', 'marketing', 'customer', 'operations', 'backoffice', 'intelligence', 'trading'])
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

    expect($slugs)->toHaveCount(41)
        ->and(array_unique($slugs))->toHaveCount(count($slugs));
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
