<?php

use App\Models\AgentEvent;
use App\Models\ContactSubmission;
use App\Models\Conversation;
use App\Models\KnowledgeEntry;
use App\Models\User;

beforeEach(function () {
    $this->actingAs(User::factory()->create(['role' => 'manager']), 'sanctum');
});

it('knowledge crud works and validates category', function () {
    $id = $this->postJson('/api/knowledge', ['title' => 'Parkeren', 'body' => 'Achter de winkel.', 'category' => 'faq'])
        ->assertCreated()->assertJsonPath('data.is_active', true)->json('data.id');

    $this->postJson('/api/knowledge', ['title' => 'X', 'body' => 'Y', 'category' => 'gossip'])->assertJsonValidationErrors('category');
    $this->postJson('/api/knowledge', ['title' => str_repeat('a', 201), 'body' => 'Y', 'category' => 'faq'])->assertJsonValidationErrors('title');

    $this->putJson("/api/knowledge/{$id}", ['title' => 'Parkeren', 'body' => 'Voor de deur.', 'category' => 'faq', 'is_active' => false])
        ->assertOk()->assertJsonPath('data.body', 'Voor de deur.')->assertJsonPath('data.is_active', false);

    $this->getJson('/api/knowledge')->assertOk()->assertJsonPath('data.0.id', $id);

    $this->deleteJson("/api/knowledge/{$id}")->assertNoContent();
    expect(KnowledgeEntry::count())->toBe(0);
});

it('conversations show messages in order and hide the session id', function () {
    $conversation = Conversation::create(['session_id' => 'secret-session-0001']);
    $conversation->messages()->create(['role' => 'visitor', 'text' => 'een']);
    $conversation->messages()->create(['role' => 'bot', 'text' => 'twee']);

    $response = $this->getJson("/api/conversations/{$conversation->id}")->assertOk();

    expect(collect($response->json('data.messages'))->pluck('text')->all())->toBe(['een', 'twee'])
        ->and($response->json('data'))->not->toHaveKey('session_id');
});

it('lists are paginated newest first', function () {
    foreach (range(1, 25) as $i) {
        Conversation::create(['session_id' => "session-{$i}-aaaaaaaa"]);
        ContactSubmission::create(['name' => "N{$i}", 'email' => "n{$i}@example.test", 'message' => 'm', 'consent_at' => now()]);
        AgentEvent::record('tracker', 'chat.received', "e{$i}");
    }

    $this->getJson('/api/conversations')->assertOk()->assertJsonCount(20, 'data')->assertJsonPath('total', 25)
        ->assertJsonPath('data.0.id', Conversation::max('id'));
    $this->getJson('/api/contact-submissions')->assertOk()->assertJsonPath('data.0.name', 'N25');
    $this->getJson('/api/events')->assertOk()->assertJsonPath('data.0.summary', 'e25');
    $this->getJson('/api/conversations?page=2')->assertJsonCount(5, 'data');
});
