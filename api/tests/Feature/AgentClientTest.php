<?php

use App\Models\ContactSubmission;
use App\Models\Conversation;
use App\Services\Agents\AgentClient;
use App\Services\Agents\AgentUnavailable;
use Carbon\CarbonImmutable;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

function conversation(): Conversation
{
    return Conversation::create(['session_id' => 'abcdefghijklmnop']);
}

it('maps a chat response', function () {
    Http::fake(['agents.test/v1/chat' => Http::response([
        'decision' => 'handoff', 'reply' => 'Een collega kijkt mee.', 'confidence' => 0.2,
        'flags' => ['refund'], 'suggested_reply' => 'Hoi, ...',
    ])]);

    $result = app(AgentClient::class)->chat(conversation(), 'geld terug');

    expect($result->decision)->toBe('handoff')
        ->and($result->reply)->toBe('Een collega kijkt mee.')
        ->and($result->confidence)->toBe(0.2)
        ->and($result->flags)->toBe(['refund'])
        ->and($result->suggestedReply)->toBe('Hoi, ...');
});

it('throws AgentUnavailable on 500', function () {
    Http::fake(['agents.test/*' => Http::response('boom', 500)]);

    app(AgentClient::class)->chat(conversation(), 'hoi');
})->throws(AgentUnavailable::class);

it('throws AgentUnavailable on connection error', function () {
    Http::fake(fn () => throw new ConnectionException('down'));

    app(AgentClient::class)->chat(conversation(), 'hoi');
})->throws(AgentUnavailable::class);

it('throws AgentUnavailable on a malformed answer', function () {
    Http::fake(['agents.test/*' => Http::response(['decision' => 'maybe'])]);

    app(AgentClient::class)->chat(conversation(), 'hoi');
})->throws(AgentUnavailable::class);

it('sends the service token header and the contract body', function () {
    Http::fake(['agents.test/*' => Http::response(['decision' => 'answer', 'reply' => 'ok', 'confidence' => 1, 'flags' => [], 'suggested_reply' => null])]);
    $conversation = conversation();

    app(AgentClient::class)->chat($conversation, 'hoi');

    Http::assertSent(fn (Request $r) => $r->hasHeader('X-Service-Token', 'test-service-token')
        && $r->url() === 'http://agents.test/v1/chat'
        && $r['conversation_id'] === $conversation->id
        && $r['session_id'] === 'abcdefghijklmnop'
        && $r['message'] === 'hoi');
});

it('contact returns the suggested reply and null on failure', function () {
    $submission = ContactSubmission::create(['name' => 'Sam', 'email' => 'sam@example.test', 'message' => 'Vraag', 'consent_at' => now()]);

    Http::fake(['agents.test/v1/contact' => Http::response(['suggested_reply' => 'Dag Sam', 'flags' => []])]);
    expect(app(AgentClient::class)->contact($submission))->toBe('Dag Sam');

    Http::fake(fn () => throw new ConnectionException('down'));
    expect(app(AgentClient::class)->contact($submission))->toBeNull();
});

it('report returns markdown', function () {
    Http::fake(['agents.test/v1/report' => Http::response(['markdown' => '# Rapport'])]);

    expect(app(AgentClient::class)->report(CarbonImmutable::parse('2026-12-15')))->toBe('# Rapport');
    Http::assertSent(fn (Request $r) => $r['date'] === '2026-12-15');
});

it('throws AgentUnavailable when the agents return JSON that is not an object', function () {
    Http::fake(['agents.test/*' => Http::response('"oops"', 200, ['Content-Type' => 'application/json'])]);

    app(AgentClient::class)->chat(conversation(), 'hoi');
})->throws(AgentUnavailable::class);
