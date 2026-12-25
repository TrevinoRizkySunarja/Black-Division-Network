<?php

use App\Models\Action;
use App\Models\Agent;
use App\Models\AgentEvent;
use App\Models\KnowledgeEntry;
use App\Models\User;
use App\Services\Company\CompanySync;
use App\Services\Reports\Sections\CompanySection;
use Illuminate\Support\Facades\Schema;

function companyUser(string $role): User
{
    return User::factory()->create(['role' => $role]);
}

function companyService(): array
{
    return ['X-Service-Token' => 'test-service-token'];
}

beforeEach(function () {
    config(['blackdivision.company_data' => base_path('tests/Fixtures/company.php')]);
    app(CompanySync::class)->run();
});

it('viewer reads company, department and agent', function () {
    $this->getJson('/api/company')->assertUnauthorized();

    $this->actingAs(companyUser('viewer'), 'sanctum');

    $this->getJson('/api/company')->assertOk()
        ->assertJsonStructure([
            'tools' => [['key', 'name', 'status', 'note']],
            'claude' => ['agents_total', 'agents_enabled', 'agents_running'],
            'departments' => [['key', 'name', 'mission', 'accent', 'for_sale', 'total', 'enabled', 'status' => ['running', 'ready', 'needs_tool'], 'pending_approvals']],
            'knowledge' => ['faq', 'sop', 'pricing', 'brand_voice', 'policy', 'contract'],
        ])
        ->assertJsonPath('tools.0.key', 'inbox')
        ->assertJsonPath('departments.0.key', 'customer')
        ->assertJsonPath('departments.1.key', 'trading')
        ->assertJsonPath('departments.1.accent', '#3DDC97')
        ->assertJsonPath('departments.0.for_sale', true)
        ->assertJsonPath('departments.1.for_sale', false);

    $this->getJson('/api/departments/trading')->assertOk()
        ->assertJsonPath('department', ['key' => 'trading', 'name' => 'Trading (papier)', 'mission' => 'Oefenen met nepgeld.'])
        ->assertJsonCount(3, 'agents')
        ->assertJsonPath('agents.0.key', 'trading.entry')
        ->assertJsonPath('agents.0.slug', 'entry')
        ->assertJsonPath('agents.0.role', 'specialist')
        ->assertJsonPath('agents.0.status', 'running')
        ->assertJsonPath('agents.0.enabled', true)
        ->assertJsonPath('agents.0.last_run_at', null)
        ->assertJsonPath('agents.1.locked', true)
        ->assertJsonPath('agents.1.locked_reason', 'veiligheid')
        ->assertJsonMissingPath('agents.0.workflow');

    $this->getJson('/api/agents/trading.entry')->assertOk()
        ->assertJsonPath('agent.key', 'trading.entry')
        ->assertJsonPath('agent.department', 'trading')
        ->assertJsonPath('agent.tools', []);
});

it('company counts agents per status and pending approvals per department', function () {
    Action::create(['type' => 'chat_handoff', 'proposed_by' => 'commander', 'payload' => ['question' => 'q']]);
    Action::create(['type' => 'chat_handoff', 'proposed_by' => 'commander', 'payload' => ['question' => 'q'], 'status' => 'approved']);
    Action::create(['type' => 'kb_suggestion', 'proposed_by' => 'api', 'payload' => ['title' => 't']]);
    Agent::where('key', 'trading.entry')->update(['enabled' => false]);
    KnowledgeEntry::create(['title' => 'Open', 'body' => 'Ma-vr', 'category' => 'faq']);
    KnowledgeEntry::create(['title' => 'NDA', 'body' => 'Tekst', 'category' => 'contract']);
    KnowledgeEntry::create(['title' => 'Oud', 'body' => 'Weg', 'category' => 'faq', 'is_active' => false]);

    $this->actingAs(companyUser('viewer'), 'sanctum');
    $response = $this->getJson('/api/company')->assertOk();

    expect($response->json('departments.0'))->toMatchArray([
        'key' => 'customer', 'name' => 'Klant', 'total' => 3, 'enabled' => 3,
        'status' => ['running' => 2, 'ready' => 1, 'needs_tool' => 0], 'pending_approvals' => 1,
    ]);
    expect($response->json('departments.1'))->toMatchArray([
        'key' => 'trading', 'total' => 3, 'enabled' => 2,
        'status' => ['running' => 2, 'ready' => 0, 'needs_tool' => 1], 'pending_approvals' => 0,
    ]);
    expect($response->json('claude'))->toBe(['agents_total' => 6, 'agents_enabled' => 5, 'agents_running' => 3])
        ->and($response->json('knowledge'))->toBe(['faq' => 1, 'sop' => 0, 'pricing' => 0, 'brand_voice' => 0, 'policy' => 0, 'contract' => 1])
        ->and($response->json('tools'))->toHaveCount(3);
});

it('company map serves the real catalogue', function () {
    config(['blackdivision.company_data' => database_path('seeders/data/company.php')]);
    app(CompanySync::class)->run();

    $this->actingAs(companyUser('viewer'), 'sanctum');
    $response = $this->getJson('/api/company')->assertOk()
        ->assertJsonCount(8, 'tools')
        ->assertJsonCount(9, 'departments');

    // Running: the live chat (3), the archivist, the paper desk (6) and the daily lab (5).
    expect($response->json('claude'))->toBe(['agents_total' => 52, 'agents_enabled' => 52, 'agents_running' => 15])
        ->and(collect($response->json('departments'))->sum('total'))->toBe(52)
        ->and(collect($response->json('departments'))->where('for_sale', false)->pluck('key')->all())->toBe(['trading']);

    $trading = $this->getJson('/api/departments/trading')->assertOk();
    expect(collect($trading->json('agents'))->pluck('role')->all())
        ->toBe(['tracker', 'predictor', 'commander', 'maker', 'reflector', ...array_fill(0, 6, 'specialist')]);
    $this->getJson('/api/agents/trading.risk')->assertOk()->assertJsonPath('agent.locked_reason', 'veiligheid');
    $this->getJson('/api/agents/admin.archivist')->assertOk()->assertJsonPath('agent.locked_reason', 'wettelijk');
});

it('archived departments and agents are out of sight everywhere', function () {
    Agent::where('key', 'customer.triage')->update(['enabled' => false, 'workflow_edited_at' => now()]);
    Action::create(['type' => 'kb_suggestion', 'proposed_by' => 'triage', 'payload' => ['title' => 't']]);
    $data = require base_path('tests/Fixtures/company.php');
    array_shift($data['departments']);
    app(CompanySync::class)->run($data);
    $this->actingAs(companyUser('owner'), 'sanctum');

    $company = $this->getJson('/api/company')->assertOk()->assertJsonCount(1, 'departments');
    expect($company->json('claude.agents_total'))->toBe(3)->and($company->json('claude.agents_enabled'))->toBe(3);
    $this->getJson('/api/departments/customer')->assertNotFound();
    $this->getJson('/api/agents/customer.triage')->assertNotFound();
    $this->patchJson('/api/agents/customer.triage', ['enabled' => true])->assertNotFound();
    $this->getJson('/api/service/agents', companyService())->assertOk()->assertJsonCount(3, 'data');
    expect(app(CompanySection::class)->lines(now()->subDay()->toImmutable(), now()->toImmutable()))->toBe([]);
});

it('company does not depend on the trading tables', function () {
    foreach (['paper_equity_points', 'paper_positions', 'paper_accounts'] as $table) {
        Schema::dropIfExists($table);
    }

    $this->actingAs(companyUser('viewer'), 'sanctum');
    $this->getJson('/api/company')->assertOk()->assertJsonPath('claude.agents_total', 6);
});

it('agent detail includes workflow and last 20 events', function () {
    for ($i = 1; $i <= 22; $i++) {
        AgentEvent::record('entry', 'trading.opened', "positie {$i}", ['email' => 'never@shown.test']);
    }
    AgentEvent::record('risk', 'trading.closed', 'van een ander');

    $this->actingAs(companyUser('viewer'), 'sanctum');
    $response = $this->getJson('/api/agents/trading.entry')->assertOk()
        ->assertJsonPath('agent.workflow', fn ($w) => str_starts_with($w, "## Doel\nInstappen."))
        ->assertJsonPath('agent.workflow_edited_at', null)
        ->assertJsonCount(20, 'events')
        ->assertJsonPath('events.0.summary', 'positie 22')
        ->assertJsonStructure(['events' => [['id', 'type', 'summary', 'created_at']]]);

    expect($response->json('events.0'))->not->toHaveKey('payload')
        ->and(collect($response->json('events'))->pluck('summary'))->not->toContain('van een ander');
});

it('viewer and manager cannot patch an agent (403)', function () {
    foreach (['viewer', 'manager'] as $role) {
        $this->actingAs(companyUser($role), 'sanctum')
            ->patchJson('/api/agents/trading.entry', ['enabled' => false])
            ->assertForbidden();
    }

    expect(Agent::where('key', 'trading.entry')->value('enabled'))->toBeTrue();
});

it('director toggles enabled and edits workflow', function () {
    $this->actingAs(companyUser('director'), 'sanctum');

    $this->patchJson('/api/agents/trading.entry', ['enabled' => false])->assertOk()
        ->assertJsonPath('agent.enabled', false)
        ->assertJsonPath('agent.workflow_edited_at', null);
    expect(Agent::where('key', 'trading.entry')->first()->workflow_edited_at)->toBeNull();

    // Sending the same workflow text back is not an edit.
    $same = Agent::where('key', 'trading.entry')->value('workflow');
    $this->patchJson('/api/agents/trading.entry', ['workflow' => $same])->assertOk();
    expect(Agent::where('key', 'trading.entry')->first()->workflow_edited_at)->toBeNull();

    $this->patchJson('/api/agents/trading.entry', ['workflow' => "## Doel\nMijn versie.", 'enabled' => true])->assertOk()
        ->assertJsonPath('agent.workflow', "## Doel\nMijn versie.")
        ->assertJsonPath('agent.enabled', true);

    $entry = Agent::where('key', 'trading.entry')->first();
    expect($entry->workflow_edited_at)->not->toBeNull()
        ->and(AgentEvent::where('type', 'agent.updated')->count())->toBe(2)
        ->and(AgentEvent::where('type', 'agent.updated')->latest('id')->first()->payload)
        ->toMatchArray(['agent' => 'trading.entry', 'changed' => ['enabled', 'workflow']]);
});

it('owner may patch an agent too', function () {
    $this->actingAs(companyUser('owner'), 'sanctum')
        ->patchJson('/api/agents/customer.triage', ['enabled' => false])
        ->assertOk()->assertJsonPath('agent.enabled', false);
});

it('workflow over 5000 chars is rejected', function () {
    $this->actingAs(companyUser('director'), 'sanctum');

    $this->patchJson('/api/agents/trading.entry', ['workflow' => str_repeat('a', 5001)])->assertJsonValidationErrors('workflow');
    $this->patchJson('/api/agents/trading.entry', ['workflow' => ''])->assertJsonValidationErrors('workflow');
    $this->patchJson('/api/agents/trading.entry', ['enabled' => 'misschien'])->assertJsonValidationErrors('enabled');
    $this->patchJson('/api/agents/trading.entry', [])->assertUnprocessable();
    $this->patchJson('/api/agents/trading.entry', ['locked' => false, 'status' => 'ready'])->assertUnprocessable();

    $entry = Agent::where('key', 'trading.entry')->first();
    expect($entry->locked)->toBeFalse()->and($entry->status)->toBe('running')
        ->and(AgentEvent::where('type', 'agent.updated')->count())->toBe(0);
});

it('switching off a locked agent returns 422', function () {
    $this->actingAs(companyUser('owner'), 'sanctum');

    $this->patchJson('/api/agents/trading.risk', ['enabled' => false])->assertUnprocessable()->assertJsonValidationErrors('enabled');
    expect(Agent::where('key', 'trading.risk')->value('enabled'))->toBeTrue();

    // A locked agent's workflow can still be edited.
    $this->patchJson('/api/agents/trading.risk', ['workflow' => "## Doel\nStrenger."])->assertOk();
});

it('unknown department or agent returns 404', function () {
    $this->actingAs(companyUser('director'), 'sanctum');

    $this->getJson('/api/departments/kdp')->assertNotFound();
    $this->getJson('/api/agents/trading.moon')->assertNotFound();
    $this->getJson('/api/agents/entry')->assertNotFound();
    $this->patchJson('/api/agents/trading.moon', ['enabled' => false])->assertNotFound();
});

it('public knowledge excludes sop and contract', function () {
    foreach (KnowledgeEntry::CATEGORIES as $category) {
        KnowledgeEntry::create(['title' => $category, 'body' => 'x', 'category' => $category]);
    }
    KnowledgeEntry::create(['title' => 'oud', 'body' => 'x', 'category' => 'faq', 'is_active' => false]);

    $public = $this->getJson('/api/service/knowledge?audience=public', companyService())->assertOk();
    expect(collect($public->json('data'))->pluck('category')->sort()->values()->all())->toBe(['faq', 'policy', 'pricing']);

    $all = $this->getJson('/api/service/knowledge', companyService())->assertOk();
    expect($all->json('data'))->toHaveCount(6);

    // A typo must not fall back to the full (internal) base.
    $this->getJson('/api/service/knowledge?audience=publc', companyService())->assertUnprocessable();
    $this->getJson('/api/service/knowledge?audience=', companyService())->assertUnprocessable();
});

it('service registry lists every agent with enabled', function () {
    Agent::where('key', 'trading.entry')->update(['enabled' => false]);

    $this->getJson('/api/service/agents')->assertUnauthorized();

    $response = $this->getJson('/api/service/agents', companyService())->assertOk()->assertJsonCount(6, 'data');

    expect(collect($response->json('data'))->firstWhere('key', 'trading.entry'))
        ->toBe(['key' => 'trading.entry', 'slug' => 'entry', 'enabled' => false, 'status' => 'running'])
        ->and(collect($response->json('data'))->firstWhere('slug', 'risk')['enabled'])->toBeTrue();
});

it('sync-company keeps what the owner changed in the app', function () {
    $this->actingAs(companyUser('owner'), 'sanctum');
    $this->patchJson('/api/agents/trading.entry', ['enabled' => false, 'workflow' => '## Doel mijn eigen tekst'])->assertOk();
    $this->patchJson('/api/agents/customer.triage', ['enabled' => false])->assertOk();

    $this->artisan('blackdivision:sync-company')->assertSuccessful();

    $this->getJson('/api/agents/trading.entry')->assertJsonPath('agent.enabled', false)->assertJsonPath('agent.workflow', '## Doel mijn eigen tekst');
    $this->getJson('/api/agents/customer.triage')->assertJsonPath('agent.enabled', false);
});
