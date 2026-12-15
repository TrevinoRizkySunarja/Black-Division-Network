<?php

use App\Models\Action;
use App\Models\AgentEvent;
use App\Models\Conversation;
use App\Models\KnowledgeEntry;

function service(): array
{
    return ['X-Service-Token' => 'test-service-token'];
}

it('rejects requests without the service token', function () {
    $conversation = Conversation::create(['session_id' => 'abcdefghijklmnop']);

    $this->getJson('/api/service/knowledge')->assertUnauthorized();
    $this->getJson('/api/service/events')->assertUnauthorized();
    $this->getJson("/api/service/conversations/{$conversation->id}")->assertUnauthorized();
    $this->postJson('/api/service/events', [])->assertUnauthorized();
    $this->postJson('/api/service/actions', [], ['X-Service-Token' => 'wrong'])->assertUnauthorized();
});

it('rejects everything when no service token is configured', function () {
    config(['blackdivision.service_token' => null]);

    $this->getJson('/api/service/knowledge', ['X-Service-Token' => ''])->assertUnauthorized();
});

it('lists only active knowledge', function () {
    KnowledgeEntry::create(['title' => 'Open', 'body' => 'Ma-vr', 'category' => 'faq']);
    KnowledgeEntry::create(['title' => 'Oud', 'body' => 'Weg', 'category' => 'faq', 'is_active' => false]);

    $this->getJson('/api/service/knowledge', service())
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.title', 'Open')
        ->assertJsonStructure(['data' => [['id', 'title', 'body', 'category']]]);
});

it('stores an event', function () {
    $this->postJson('/api/service/events', [
        'agent' => 'tracker', 'type' => 'chat.received', 'summary' => 'new chat', 'payload' => ['a' => 1],
    ], service())->assertCreated();

    expect(AgentEvent::where('type', 'chat.received')->first()->payload)->toBe(['a' => 1]);
});

it('filters events by since and type', function () {
    $old = AgentEvent::record('tracker', 'chat.unanswered', 'old');
    $old->forceFill(['created_at' => now()->subDays(10)])->save();
    AgentEvent::record('tracker', 'chat.unanswered', 'new');
    AgentEvent::record('tracker', 'chat.received', 'other');

    $since = urlencode(now()->subDays(7)->toIso8601String());

    $this->getJson("/api/service/events?since={$since}&type=chat.unanswered", service())
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.summary', 'new');
});

it('returns a conversation with messages in order', function () {
    $conversation = Conversation::create(['session_id' => 'abcdefghijklmnop']);
    $conversation->messages()->create(['role' => 'visitor', 'text' => 'eerst']);
    $conversation->messages()->create(['role' => 'bot', 'text' => 'daarna']);

    $this->getJson("/api/service/conversations/{$conversation->id}", service())
        ->assertOk()
        ->assertJsonPath('data.status', 'open')
        ->assertJsonPath('data.messages.0.text', 'eerst')
        ->assertJsonPath('data.messages.1.role', 'bot');
});

it('creates a kb_suggestion action with status pending', function () {
    $this->postJson('/api/service/actions', [
        'type' => 'kb_suggestion',
        'payload' => ['title' => 'Parkeren', 'body' => 'Waar kan ik parkeren?', 'question_key' => 'parkeren'],
        'proposed_by' => 'commander',
        'reason' => 'asked 3 times',
    ], service())->assertCreated();

    $action = Action::sole();
    expect($action->status)->toBe('pending')
        ->and($action->proposed_by)->toBe('commander')
        ->and($action->payload['question_key'])->toBe('parkeren');
});

it('rejects action types other than kb_suggestion', function () {
    $this->postJson('/api/service/actions', [
        'type' => 'email_reply', 'payload' => ['title' => 'x', 'body' => 'y', 'question_key' => 'z'], 'proposed_by' => 'commander', 'reason' => 'r',
    ], service())->assertUnprocessable();
});
