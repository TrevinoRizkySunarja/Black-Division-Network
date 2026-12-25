<?php

use App\Models\Action;
use App\Models\Conversation;
use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;

function userWithRole(string $role): User
{
    return User::factory()->create(['role' => $role]);
}

function pendingHandoff(): Action
{
    $conversation = Conversation::create(['session_id' => 'session-roles-000001', 'status' => 'handoff']);

    return Action::create(['type' => 'chat_handoff', 'proposed_by' => 'commander',
        'payload' => ['conversation_id' => $conversation->id, 'question' => 'q', 'suggested_reply' => 'Hoi']]);
}

beforeEach(function () {
    Mail::fake();
    Http::fake(['agents.test/v1/report' => Http::response(['markdown' => '# Rapport'])]);
});

it('new users default to viewer', function () {
    expect(User::factory()->create()->fresh()->role)->toBe('viewer');
});

it('me returns the role and the abilities', function () {
    $this->actingAs(userWithRole('manager'), 'sanctum')
        ->getJson('/api/me')
        ->assertOk()
        ->assertJsonPath('role', 'manager')
        ->assertJsonPath('abilities', ['approve-actions', 'manage-knowledge', 'manage-forms', 'run-teams']);

    $this->actingAs(userWithRole('director'), 'sanctum')->getJson('/api/me')
        ->assertJsonPath('abilities', ['approve-actions', 'manage-knowledge', 'manage-forms', 'generate-reports', 'export-data', 'manage-agents', 'send-documents', 'run-teams']);
    $this->actingAs(userWithRole('owner'), 'sanctum')->getJson('/api/me')
        ->assertJsonPath('abilities', ['approve-actions', 'manage-knowledge', 'manage-forms', 'generate-reports', 'manage-users', 'export-data', 'manage-agents', 'send-documents', 'run-teams']);
});

it('viewer can read but not act', function () {
    $action = pendingHandoff();
    $this->actingAs(userWithRole('viewer'), 'sanctum');

    $this->getJson('/api/actions?status=pending')->assertOk();
    $this->getJson('/api/knowledge')->assertOk();
    $this->getJson('/api/reports')->assertOk();
    $this->postJson("/api/actions/{$action->id}/approve")->assertForbidden();
    $this->postJson("/api/actions/{$action->id}/reject", ['reason' => 'x'])->assertForbidden();
    $this->postJson('/api/knowledge', ['title' => 't', 'body' => 'b', 'category' => 'faq'])->assertForbidden();
    $this->postJson('/api/reports/generate')->assertForbidden();
    $this->getJson('/api/users')->assertForbidden();
    expect($action->fresh()->status)->toBe('pending');
});

it('manager can approve and edit knowledge but not generate reports or manage users', function () {
    $action = pendingHandoff();
    $this->actingAs(userWithRole('manager'), 'sanctum');

    $this->postJson("/api/actions/{$action->id}/approve")->assertOk();
    $this->postJson('/api/knowledge', ['title' => 't', 'body' => 'b', 'category' => 'faq'])->assertCreated();
    $this->postJson('/api/reports/generate')->assertForbidden();
    $this->getJson('/api/users')->assertForbidden();
});

it('director can generate reports but not manage users', function () {
    $this->actingAs(userWithRole('director'), 'sanctum');

    $this->postJson('/api/reports/generate')->assertOk();
    $this->getJson('/api/users')->assertForbidden();
});

it('owner manages users and roles', function () {
    $this->actingAs(userWithRole('owner'), 'sanctum');

    $id = $this->postJson('/api/users', ['name' => 'Mila', 'email' => 'mila@example.test', 'password' => 'Lange-Wachtzin-2026', 'role' => 'manager'])
        ->assertCreated()->assertJsonPath('data.role', 'manager')->assertJsonMissingPath('data.password')->json('data.id');

    $this->patchJson("/api/users/{$id}", ['role' => 'director'])->assertOk()->assertJsonPath('data.role', 'director');
    $this->getJson('/api/users')->assertOk()->assertJsonCount(2, 'data');
});

it('rejects weak passwords and unknown roles', function () {
    $this->actingAs(userWithRole('owner'), 'sanctum');

    $this->postJson('/api/users', ['name' => 'X', 'email' => 'x@example.test', 'password' => 'short1', 'role' => 'manager'])->assertJsonValidationErrors('password');
    $this->postJson('/api/users', ['name' => 'X', 'email' => 'x@example.test', 'password' => 'Lange-Wachtzin-2026', 'role' => 'god'])->assertJsonValidationErrors('role');
});

it('the last owner cannot be demoted', function () {
    $owner = userWithRole('owner');
    $this->actingAs($owner, 'sanctum');

    $this->patchJson("/api/users/{$owner->id}", ['role' => 'viewer'])->assertUnprocessable()->assertJsonValidationErrors('role');
    expect($owner->fresh()->role)->toBe('owner');
});

it('manage-agents is granted to director and owner only', function () {
    foreach (['viewer' => false, 'manager' => false, 'director' => true, 'owner' => true] as $role => $allowed) {
        expect(Gate::forUser(userWithRole($role))->allows('manage-agents'))->toBe($allowed, $role);
    }
});

it('the demo seed owner has the owner role', function () {
    $this->seed(DemoSeeder::class);

    expect(User::where('email', 'owner@example.test')->value('role'))->toBe('owner');
});
