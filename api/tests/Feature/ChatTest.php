<?php

use App\Models\Action;
use App\Models\AgentEvent;
use App\Models\ChatMessage;
use App\Models\Conversation;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

const SESSION = 'session-abcdef-123456';

function chat(string $message, string $session = SESSION, string $key = 'test-widget-key')
{
    return test()->postJson('/api/chat', ['key' => $key, 'session_id' => $session, 'message' => $message]);
}

function agentsAnswer(string $reply = 'We zijn open van 09:00 tot 18:00.'): void
{
    Http::fake(['agents.test/v1/chat' => Http::response(['decision' => 'answer', 'reply' => $reply, 'confidence' => 0.9, 'flags' => [], 'suggested_reply' => null])]);
}

function agentsHandoff(): void
{
    Http::fake(['agents.test/v1/chat' => Http::response(['decision' => 'handoff', 'reply' => 'Een collega kijkt mee.', 'confidence' => 0.1, 'flags' => ['refund'], 'suggested_reply' => 'Hoi, we regelen het.'])]);
}

test('test_chat_answers_when_agents_answer', function () {
    agentsAnswer();

    $response = chat('Wanneer zijn jullie open?')->assertOk();

    $response->assertJson(['status' => 'answered', 'reply' => 'We zijn open van 09:00 tot 18:00.', 'show_handoff_form' => false]);
    $conversation = Conversation::sole();
    expect($response->json('conversation_id'))->toBe($conversation->id)
        ->and($conversation->messages()->pluck('role')->all())->toBe(['visitor', 'bot'])
        ->and($conversation->message_count)->toBe(1)
        ->and(Action::count())->toBe(0);
});

test('test_chat_hands_off_and_creates_action', function () {
    agentsHandoff();

    chat('Ik wil mijn geld terug')->assertOk()->assertJson(['status' => 'handoff', 'reply' => 'Een collega kijkt mee.', 'show_handoff_form' => true]);

    $conversation = Conversation::sole();
    $action = Action::sole();
    expect($conversation->status)->toBe('handoff')
        ->and($action->type)->toBe('chat_handoff')
        ->and($action->reason)->toBe('refund')
        ->and($action->payload)->toBe(['conversation_id' => $conversation->id, 'question' => 'Ik wil mijn geld terug', 'suggested_reply' => 'Hoi, we regelen het.']);
});

test('test_chat_falls_back_to_handoff_when_agents_unreachable', function () {
    Http::fake(fn () => throw new ConnectionException('down'));

    chat('Hallo?')->assertOk()->assertJson(['status' => 'handoff', 'reply' => __('chat.handoff', [], 'nl'), 'show_handoff_form' => true]);

    expect(Action::sole()->reason)->toBe('agents unavailable');
});

test('test_chat_rejects_empty_and_too_long', function () {
    Http::fake();

    chat('   ')->assertUnprocessable()->assertJsonValidationErrors('message');
    chat(str_repeat('a', 1001))->assertUnprocessable()->assertJsonValidationErrors('message');
    Http::assertNothingSent();
});

test('test_chat_rejects_bad_session_ids', function () {
    Http::fake();

    chat('hoi', 'short')->assertUnprocessable();
    chat('hoi', 'bad session id with spaces!!')->assertUnprocessable();
});

test('test_chat_rejects_wrong_widget_key', function () {
    Http::fake();

    chat('hoi', SESSION, 'wrong')->assertForbidden();
});

test('test_thirty_message_limit_skips_agents', function () {
    $this->withoutMiddleware(\Illuminate\Routing\Middleware\ThrottleRequests::class);
    agentsAnswer();
    foreach (range(1, 30) as $i) {
        chat("vraag {$i}")->assertJson(['status' => 'answered']);
    }

    Http::fake();
    chat('vraag 31')->assertOk()->assertJson(['status' => 'handoff', 'reply' => __('chat.limit', [], 'nl')]);

    Http::assertNothingSent();
    expect(Action::sole()->reason)->toBe('message limit reached');
});

test('test_already_handed_off_conversation_creates_no_second_action', function () {
    agentsHandoff();
    chat('Ik wil mijn geld terug');

    Http::fake();
    chat('Hallo??')->assertOk()->assertJson(['status' => 'handoff', 'reply' => __('chat.already_handed_off', [], 'nl'), 'show_handoff_form' => true]);

    Http::assertNothingSent();
    expect(Action::count())->toBe(1)
        ->and(ChatMessage::where('role', 'visitor')->count())->toBe(2);
});

test('test_handoff_contact_requires_consent_and_stores_name_email', function () {
    agentsHandoff();
    $id = chat('Ik wil mijn geld terug')->json('conversation_id');
    $url = "/api/chat/{$id}/contact";
    $body = ['key' => 'test-widget-key', 'session_id' => SESSION, 'name' => 'Sam', 'email' => 'sam@example.test'];

    $this->postJson($url, $body + ['consent' => false])->assertUnprocessable()->assertJsonValidationErrors('consent');
    $this->postJson($url, $body + ['consent' => true])->assertOk()->assertExactJson(['ok' => true]);

    $conversation = Conversation::find($id);
    expect($conversation->visitor_name)->toBe('Sam')
        ->and($conversation->visitor_email)->toBe('sam@example.test')
        ->and($conversation->consent_at)->not->toBeNull();

    Http::fake();
    chat('nog iets')->assertJson(['show_handoff_form' => false]);
});

test('test_handoff_contact_with_wrong_session_returns_404', function () {
    agentsHandoff();
    $id = chat('Ik wil mijn geld terug')->json('conversation_id');

    $this->postJson("/api/chat/{$id}/contact", ['key' => 'test-widget-key', 'session_id' => 'other-session-0000001', 'name' => 'X', 'email' => 'x@example.test', 'consent' => true])
        ->assertNotFound();
});

test('test_polling_returns_only_bot_and_owner_messages_after_id', function () {
    agentsHandoff();
    $id = chat('Ik wil mijn geld terug')->json('conversation_id');
    $conversation = Conversation::find($id);
    $botId = $conversation->messages()->where('role', 'bot')->value('id');
    $owner = $conversation->messages()->create(['role' => 'owner', 'text' => 'Hoi Sam, we lossen het op.']);

    $query = http_build_query(['key' => 'test-widget-key', 'session_id' => SESSION, 'after_id' => $botId]);

    $this->getJson("/api/chat/{$id}/messages?{$query}")
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $owner->id)
        ->assertJsonPath('data.0.role', 'owner')
        ->assertJsonPath('data.0.text', 'Hoi Sam, we lossen het op.');

    $all = http_build_query(['key' => 'test-widget-key', 'session_id' => SESSION]);
    $roles = collect($this->getJson("/api/chat/{$id}/messages?{$all}")->json('data'))->pluck('role')->all();
    expect($roles)->toBe(['bot', 'owner']);
});

test('test_polling_with_wrong_session_returns_404', function () {
    agentsHandoff();
    $id = chat('Ik wil mijn geld terug')->json('conversation_id');
    $query = http_build_query(['key' => 'test-widget-key', 'session_id' => 'someone-else-000000001']);

    $this->getJson("/api/chat/{$id}/messages?{$query}")->assertNotFound();
    $this->getJson("/api/chat/999999/messages?{$query}")->assertNotFound();
});

test('test_chat_is_throttled_after_20_messages_per_minute', function () {
    agentsAnswer();
    foreach (range(1, 20) as $i) {
        chat("vraag {$i}")->assertOk();
    }

    chat('vraag 21')->assertTooManyRequests();
});

test('test_chat_records_answered_event', function () {
    agentsAnswer();

    chat('Wanneer zijn jullie open?')->assertOk();

    $event = AgentEvent::where('type', 'chat.answered')->sole();
    expect($event->agent)->toBe('api')
        ->and($event->payload)->toBe(['conversation_id' => Conversation::sole()->id])
        ->and($event->summary)->not->toContain('open')
        ->and(AgentEvent::where('type', 'chat.handed_off')->count())->toBe(0);
});

test('test_chat_records_handed_off_event_for_handoff_unavailable_and_limit', function () {
    agentsHandoff();
    chat('Ik wil mijn geld terug', 'session-handoff-000001')->assertOk();

    Http::fake(['agents.test/v1/chat' => Http::response('boom', 500)]);
    chat('Hallo', 'session-unavail-000001')->assertOk();

    config(['blackdivision.max_messages_per_session' => 0]);
    chat('Hallo', 'session-limit-0000001')->assertOk();

    expect(AgentEvent::where('type', 'chat.handed_off')->count())->toBe(3)
        ->and(AgentEvent::where('type', 'chat.answered')->count())->toBe(0)
        ->and(AgentEvent::where('type', 'chat.handed_off')->pluck('payload')->pluck('conversation_id')->sort()->values()->all())
        ->toBe(Conversation::orderBy('id')->pluck('id')->all());
});

test('test_chat_records_nothing_for_already_handed_off_conversation', function () {
    agentsHandoff();
    chat('Ik wil mijn geld terug')->assertOk();
    expect(AgentEvent::count())->toBe(1);

    chat('Hallo?')->assertOk()->assertJson(['status' => 'handoff']);

    expect(AgentEvent::count())->toBe(1);
});
