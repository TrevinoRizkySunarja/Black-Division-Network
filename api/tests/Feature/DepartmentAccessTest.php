<?php

use App\Models\Agent;
use App\Models\AgentEvent;
use App\Models\Department;
use App\Models\DepartmentAccess;
use App\Models\KnowledgeEntry;
use App\Models\Report;
use App\Models\TeamRun;
use App\Models\User;
use App\Services\Company\CompanySync;
use App\Services\Departments\Access;
use App\Services\Reports\ReportService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

const NINE = ['chatbots', 'software', 'growth', 'admin', 'ads', 'faceless', 'data', 'books', 'trading'];

function person(string $role = 'viewer', array $levels = []): User
{
    return withLevels(User::factory()->create(['role' => $role]), $levels);
}

function reviewRun(string $department): TeamRun
{
    $run = TeamRun::create(['uuid' => (string) Str::uuid(), 'department' => $department, 'title' => "Titel {$department}", 'brief' => 'b', 'status' => 'review', 'heard_at' => now()]);
    $run->forceFill(['result' => 'concept'])->save();

    return $run;
}

beforeEach(function () {
    Http::fake();
    config(['blackdivision.company_data' => database_path('seeders/data/company.php')]);
    app(CompanySync::class)->run();
});

it('the migration gives managers lead and viewers view on all nine, and owners nothing', function () {
    $people = collect(User::ROLES)->mapWithKeys(fn (string $role) => [$role => person($role)]);
    Schema::drop('department_access');

    (require database_path('migrations/2026_12_26_100001_create_department_access_table.php'))->up();

    $levels = fn (string $role) => DepartmentAccess::where('user_id', $people[$role]->id)->pluck('level', 'department')->all();
    expect($levels('manager'))->toEqual(array_fill_keys(NINE, 'lead'))
        ->and($levels('viewer'))->toEqual(array_fill_keys(NINE, 'view'))
        ->and($levels('owner'))->toBe([])->and($levels('director'))->toBe([])
        ->and(Department::orderBy('sort')->pluck('key')->all())->toBe(NINE);
});

it('the migration places old events at their department', function () {
    AgentEvent::record('ads_maker', 'team.step', 'x', ['department' => 'books']);
    AgentEvent::record('owner', 'agent.updated', 'x', ['agent' => 'data.data_maker']);
    AgentEvent::record('smoke', 'trading.opened', 'x');
    AgentEvent::record('archivist', 'archive.pruned', 'x');
    AgentEvent::record('owner', 'user.created', 'x');
    $expected = ['books', 'data', 'trading', 'admin', null];
    expect(AgentEvent::orderBy('id')->pluck('department')->all())->toBe($expected);

    // The same rules, once for new events (above) and once for the ones that were there already.
    DB::table('agent_events')->update(['department' => null]);
    $migration = require database_path('migrations/2026_12_26_100002_create_department_sections.php');
    (new ReflectionMethod($migration, 'placeOldEvents'))->invoke($migration);
    expect(AgentEvent::orderBy('id')->pluck('department')->all())->toBe($expected);
});

it('owner and director always lead, a new person has nothing', function () {
    foreach (['owner', 'director'] as $role) {
        $user = User::factory()->create(['role' => $role]);
        expect(Access::levels($user))->toBe(array_fill_keys(NINE, 'lead'))->and(Access::level($user, 'ads'))->toBe('lead');
    }
    foreach (['manager', 'viewer'] as $role) {
        $user = User::factory()->create(['role' => $role]);
        expect(Access::levels($user))->toBe([])->and(Access::level($user, 'ads'))->toBeNull();
    }
});

it('every level includes the ones before it, and nothing crosses over to another department', function () {
    foreach (['view' => ['view'], 'edit' => ['view', 'edit'], 'lead' => ['view', 'edit', 'lead']] as $level => $may) {
        $user = person(levels: ['ads' => $level]);
        foreach (Access::LEVELS as $needed) {
            expect($user->can("{$needed}-department", 'ads'))->toBe(in_array($needed, $may, true), "{$level} asks {$needed}")
                ->and($user->can("{$needed}-department", 'books'))->toBeFalse()
                ->and($user->can("{$needed}-department", 'bestaat-niet'))->toBeFalse()
                ->and($user->can("{$needed}-department"))->toBeFalse();
        }
    }
});

it('a level at an archived department opens nothing, and the owner keeps its history', function () {
    $user = person(levels: ['ads' => 'lead']);
    $run = reviewRun('ads');
    Department::where('key', 'ads')->update(['archived_at' => now()]);

    $this->actingAs($user, 'sanctum')->getJson('/api/me')->assertOk()->assertJsonPath('departments', []);
    $this->getJson("/api/team-runs/{$run->uuid}")->assertForbidden();
    $this->getJson('/api/departments/ads')->assertNotFound();
    $this->actingAs(person('owner'), 'sanctum')->getJson("/api/team-runs/{$run->uuid}")->assertOk();
});

it('a stored level that is not a level opens nothing', function () {
    $user = person(levels: ['ads' => 'alles']);
    expect(Access::levels($user))->toBe([])->and($user->can('view-department', 'ads'))->toBeFalse();
});

it('me lists only departments with a level, and is an object when empty', function () {
    $this->actingAs(person(levels: ['books' => 'view', 'ads' => 'lead']), 'sanctum');
    expect($this->getJson('/api/me')->assertOk()->json('departments'))->toBe(['ads' => 'lead', 'books' => 'view']);

    $this->actingAs(person('manager'), 'sanctum');
    expect($this->getJson('/api/me')->assertOk()->getContent())->toContain('"departments":{}');
});

it('company shows a locked department by name and colour only, and leaves it out of the totals', function () {
    $this->actingAs(person(levels: ['ads' => 'edit']), 'sanctum');
    $company = $this->getJson('/api/company')->assertOk()->assertJsonCount(9, 'departments')->json();
    $departments = collect($company['departments'])->keyBy('key');

    expect($departments['books'])->toBe(['key' => 'books', 'name' => $departments['books']['name'], 'accent' => $departments['books']['accent'], 'for_sale' => true, 'access' => null])
        ->and($departments['ads'])->toMatchArray(['access' => 'edit', 'total' => 5])
        ->and($company['claude']['agents_total'])->toBe(5);
});

it('the feed and the runs leave out what belongs to a locked department', function () {
    AgentEvent::record('ads_maker', 'team.step', 'van ads');
    AgentEvent::record('books_maker', 'team.step', 'van books');
    AgentEvent::record('risk', 'trading.closed', 'van trading');
    AgentEvent::record('owner', 'report.made', 'van het bedrijf');
    $ads = reviewRun('ads');
    $books = reviewRun('books');
    $this->actingAs(person('manager', ['ads' => 'view']), 'sanctum');

    expect(collect($this->getJson('/api/events')->assertOk()->json('data'))->pluck('summary')->all())->toBe(['van het bedrijf', 'van ads']);
    $this->getJson('/api/team-runs')->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.uuid', $ads->uuid);
    $this->getJson('/api/team-runs?department=books')->assertForbidden();
    $this->getJson("/api/team-runs/{$books->uuid}")->assertForbidden();
    $this->getJson("/api/team-runs/{$ads->uuid}")->assertOk();

    // The role no longer decides inside a department: this manager only looks.
    $this->postJson('/api/team-runs', ['department' => 'ads', 'title' => 't', 'brief' => 'b'])->assertForbidden();
    $this->postJson("/api/team-runs/{$ads->uuid}/approve")->assertForbidden();
});

it('edit starts an assignment, lead decides, also for somebody with the viewer role', function () {
    $run = reviewRun('ads');
    $this->actingAs(person('viewer', ['ads' => 'edit']), 'sanctum');
    $this->postJson('/api/team-runs', ['department' => 'ads', 'title' => 't', 'brief' => 'b'])->assertCreated();
    $this->postJson('/api/team-runs', ['department' => 'books', 'title' => 't', 'brief' => 'b'])->assertForbidden();
    $this->postJson("/api/team-runs/{$run->uuid}/approve")->assertForbidden();
    $this->postJson("/api/team-runs/{$run->uuid}/reject", ['reason' => 'nee'])->assertForbidden();

    $this->actingAs(person('viewer', ['ads' => 'lead']), 'sanctum');
    $this->postJson("/api/team-runs/{$run->uuid}/approve")->assertOk();
});

it('a report leaves out the parts about locked departments and says so', function () {
    $body = "# Rapport 2026-12-26\n- Chats ontvangen: 3\n\n## Opdrachten\n\n- Concept wacht: 1 (Boekverkoop)\n\n## Trading (papier)\n\n- Equity: € 9.000,00\n\nPapier, geen echt geld, geen advies\n\n## Bedrijf\n\n- Uitgeschakeld: Maker (Boekverkoop)\n\n## Archief\n\n- Opgeschoond: 2 events";
    Report::create(['date' => '2026-12-26', 'body' => $body]);
    $read = fn () => $this->getJson('/api/reports/2026-12-26')->assertOk()->json('data.body');

    $this->actingAs(person('manager', ['trading' => 'view']), 'sanctum');
    expect($read())->toContain('Chats ontvangen: 3')->toContain('Equity')->toContain('Opgeschoond: 2')
        ->not->toContain('Boekverkoop')->not->toContain('## Bedrijf')->toEndWith('staan er niet bij._')
        ->and($this->getJson('/api/reports')->json('data.0.body'))->toBe($read());

    $this->actingAs(person('manager', ['ads' => 'lead']), 'sanctum');
    expect($read())->not->toContain('Equity')->not->toContain('Papier')->not->toContain('Boekverkoop');

    foreach ([person('manager', array_fill_keys(NINE, 'view')), person('owner')] as $all) {
        $this->actingAs($all, 'sanctum');
        expect($read())->toBe($body);
    }
    expect(Report::sole()->body)->toBe($body);
});

it('every fixed part of the report says whose it is', function () {
    $sections = (new ReflectionProperty(ReportService::class, 'sections'))->getValue(app(ReportService::class));
    expect(collect($sections)->mapWithKeys(fn ($s) => [$s->title() => $s->about()])->all())
        ->toBe(['Opdrachten' => '*', 'Trading (papier)' => 'trading', 'Bedrijf' => '*', 'Archief' => null]);
});

it('owner and director see and hand out the levels, others cannot', function () {
    $mila = person('manager');
    $director = person('director');
    foreach ([person('viewer', array_fill_keys(NINE, 'lead')), $mila] as $user) {
        $this->actingAs($user, 'sanctum');
        $this->getJson('/api/departments/ads/access')->assertForbidden();
        $this->putJson("/api/departments/ads/access/{$user->id}", ['level' => 'lead'])->assertForbidden();
    }

    $this->actingAs($director, 'sanctum');
    $this->putJson("/api/departments/ads/access/{$mila->id}", ['level' => 'edit'])->assertOk()
        ->assertExactJson(['data' => ['user_id' => $mila->id, 'name' => $mila->name, 'email' => $mila->email, 'role' => 'manager', 'level' => 'edit', 'fixed' => false]]);
    expect(Access::levels($mila))->toBe(['ads' => 'edit']);

    $rows = collect($this->getJson('/api/departments/ads/access')->assertOk()->assertJsonCount(3, 'data')->json('data'))->keyBy('user_id');
    expect($rows[$mila->id]['level'])->toBe('edit')
        ->and($rows[$director->id])->toMatchArray(['level' => 'lead', 'fixed' => true])
        ->and(collect($this->getJson('/api/departments/books/access')->json('data'))->keyBy('user_id')[$mila->id]['level'])->toBeNull();

    $event = AgentEvent::where('type', 'access.changed')->sole();
    expect($event->department)->toBe('ads')->and($event->payload)->toMatchArray(['user_id' => $director->id, 'for_user_id' => $mila->id, 'from' => null, 'to' => 'edit'])
        ->and($event->summary)->not->toContain($mila->name)->not->toContain($mila->email);

    $this->putJson("/api/departments/ads/access/{$mila->id}", ['level' => null])->assertOk()->assertJsonPath('data.level', null);
    $this->putJson("/api/departments/ads/access/{$mila->id}", ['level' => null])->assertOk();
    expect(Access::levels($mila))->toBe([])->and(AgentEvent::where('type', 'access.changed')->count())->toBe(2);
});

it('refuses an unknown level, a missing one and a level for somebody who leads everywhere', function () {
    $mila = person();
    $this->actingAs(person('owner'), 'sanctum');
    $this->putJson("/api/departments/ads/access/{$mila->id}", ['level' => 'owner'])->assertJsonValidationErrors('level');
    $this->putJson("/api/departments/ads/access/{$mila->id}", [])->assertJsonValidationErrors('level');
    $this->putJson('/api/departments/ads/access/'.person('director')->id, ['level' => 'view'])->assertJsonValidationErrors('level');
    $this->putJson('/api/departments/ads/access/99999', ['level' => 'view'])->assertNotFound();
    $this->putJson("/api/departments/bestaat-niet/access/{$mila->id}", ['level' => 'view'])->assertNotFound();
    expect(DepartmentAccess::count())->toBe(0);
});

it('a new user can get levels at once', function () {
    $this->actingAs(person('owner'), 'sanctum');
    $new = fn (array $data) => $this->postJson('/api/users', $data + ['name' => 'Mila', 'email' => fake()->unique()->safeEmail(), 'password' => 'Lange-Wachtzin-2026', 'role' => 'viewer']);

    $id = $new(['departments' => ['ads' => 'edit', 'books' => 'view']])->assertCreated()->assertJsonMissingPath('data.password')->json('data.id');
    expect(Access::levels(User::find($id)))->toBe(['ads' => 'edit', 'books' => 'view']);

    $users = User::count();
    $new(['departments' => ['ads' => 'baas']])->assertJsonValidationErrors('departments.ads');
    $new(['departments' => ['bestaat-niet' => 'view']])->assertJsonValidationErrors('departments');
    expect(User::count())->toBe($users);

    $director = $new(['role' => 'director', 'departments' => ['ads' => 'view']])->assertCreated()->json('data.id');
    expect(DepartmentAccess::where('user_id', $director)->exists())->toBeFalse()->and(Access::level(User::find($director), 'ads'))->toBe('lead');
    $new([])->assertCreated();
});

it('levels go along with the person', function () {
    $mila = person('viewer', ['ads' => 'lead']);
    $this->actingAs(person('owner'), 'sanctum')->deleteJson("/api/users/{$mila->id}")->assertNoContent();
    expect(DepartmentAccess::count())->toBe(0);
});

it('a director who steps down starts without levels, also when there were some from before', function () {
    $mila = person('manager', ['ads' => 'lead']);
    $this->actingAs(person('owner'), 'sanctum');
    $this->patchJson("/api/users/{$mila->id}", ['role' => 'director'])->assertOk();
    $this->patchJson("/api/users/{$mila->id}", ['role' => 'manager'])->assertOk();
    expect(Access::levels($mila->fresh()))->toBe([]);

    // Between roles that both work with levels, nothing changes.
    Access::give($mila, 'ads', 'edit', $mila);
    $this->patchJson("/api/users/{$mila->id}", ['role' => 'viewer'])->assertOk();
    expect(Access::levels($mila->fresh()))->toBe(['ads' => 'edit']);
});

it('an agent is only for who may look into its department', function () {
    AgentEvent::record('books_maker', 'team.step', 'geheim');
    $this->actingAs(person('manager', ['ads' => 'lead']), 'sanctum');
    $this->getJson('/api/agents/books.books_maker')->assertForbidden();
    $this->getJson('/api/agents/ads.ads_maker')->assertOk();
    // Lead is not enough for the switch: that stays with owner and director.
    $this->patchJson('/api/agents/ads.ads_maker', ['enabled' => false])->assertForbidden();
    expect(Agent::where('key', 'ads.ads_maker')->value('enabled'))->toBeTrue();
});

it('a rollback does not put knowledge of a department in front of the public chat', function () {
    $entry = fn (string $title, ?string $department) => KnowledgeEntry::create(['title' => $title, 'body' => 'b', 'category' => 'faq', 'department' => $department]);
    $entry('algemeen', null);
    $entry('GEHEIM', 'ads');

    (require database_path('migrations/2026_12_26_100002_create_department_sections.php'))->down();

    expect(Schema::hasColumn('knowledge_entries', 'department'))->toBeFalse()
        ->and(DB::table('knowledge_entries')->orderBy('id')->pluck('is_active', 'title')->map(fn ($on) => (bool) $on)->all())->toBe(['algemeen' => true, 'GEHEIM' => false]);
});
