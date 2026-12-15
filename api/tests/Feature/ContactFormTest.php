<?php

use App\Models\Action;
use App\Models\AgentEvent;
use App\Models\ContactSubmission;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;

function contactPayload(array $overrides = []): array
{
    return array_merge([
        'name' => 'Sam Test', 'email' => 'sam@example.test', 'message' => 'Kunnen jullie mijn remmen nakijken?', 'consent' => true,
    ], $overrides);
}

it('requires consent', function () {
    Http::fake();

    $this->postJson('/api/contact', contactPayload(['consent' => false]))->assertUnprocessable()->assertJsonValidationErrors('consent');
    $this->postJson('/api/contact', array_diff_key(contactPayload(), ['consent' => 1]))->assertUnprocessable();

    expect(ContactSubmission::count())->toBe(0);
});

it('validates name, email and message', function () {
    Http::fake();

    $this->postJson('/api/contact', contactPayload(['email' => 'geen-mail']))->assertJsonValidationErrors('email');
    $this->postJson('/api/contact', contactPayload(['name' => '']))->assertJsonValidationErrors('name');
    $this->postJson('/api/contact', contactPayload(['message' => str_repeat('a', 5001)]))->assertJsonValidationErrors('message');
});

it('stores the submission and creates a pending email_reply action', function () {
    Http::fake(['agents.test/v1/contact' => Http::response(['suggested_reply' => 'Hoi Sam, dat kan.', 'flags' => []])]);

    $this->postJson('/api/contact', contactPayload())->assertCreated()->assertExactJson(['ok' => true]);

    $submission = ContactSubmission::sole();
    expect($submission->consent_at)->not->toBeNull();

    $action = Action::sole();
    expect($action->type)->toBe('email_reply')
        ->and($action->status)->toBe('pending')
        ->and($action->proposed_by)->toBe('commander')
        ->and($action->payload)->toMatchArray([
            'contact_submission_id' => $submission->id,
            'to' => 'sam@example.test',
            'subject' => 'Re: je bericht aan '.config('blackdivision.business_name'),
            'suggested_reply' => 'Hoi Sam, dat kan.',
        ]);
    expect(AgentEvent::where('type', 'contact.submitted')->exists())->toBeTrue();
});

it('still creates an action when agents are down', function () {
    Http::fake(fn () => throw new ConnectionException('down'));

    $this->postJson('/api/contact', contactPayload())->assertCreated();

    $action = Action::sole();
    expect($action->payload['suggested_reply'])->toBe('')
        ->and($action->reason)->toBe('agents unavailable, write reply manually');
});

it('sends no mail on submit', function () {
    Mail::fake();
    Http::fake(['agents.test/*' => Http::response(['suggested_reply' => 'x', 'flags' => []])]);

    $this->postJson('/api/contact', contactPayload())->assertCreated();

    Mail::assertNothingSent();
    Mail::assertNothingQueued();
});

it('throttles the contact endpoint after 5 requests per minute', function () {
    Http::fake(['agents.test/*' => Http::response(['suggested_reply' => 'x', 'flags' => []])]);

    foreach (range(1, 5) as $i) {
        $this->postJson('/api/contact', contactPayload())->assertCreated();
    }

    $this->postJson('/api/contact', contactPayload())->assertTooManyRequests();
});
