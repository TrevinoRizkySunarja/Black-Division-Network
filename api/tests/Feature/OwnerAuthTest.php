<?php

use App\Models\User;

beforeEach(function () {
    $this->owner = User::factory()->create(['email' => 'owner@example.test', 'password' => 'password']);
});

it('issues a token for valid credentials', function () {
    $token = $this->postJson('/api/auth/token', ['email' => 'owner@example.test', 'password' => 'password', 'device_name' => 'phone'])
        ->assertOk()->json('token');

    expect($token)->toBeString()->not->toBeEmpty();
    $this->withToken($token)->getJson('/api/me')->assertOk()->assertJson(['email' => 'owner@example.test']);
});

it('returns 422 for bad credentials', function () {
    $this->postJson('/api/auth/token', ['email' => 'owner@example.test', 'password' => 'wrong', 'device_name' => 'phone'])
        ->assertUnprocessable()->assertJsonValidationErrors('email');
});

it('session login works for the spa', function () {
    $spa = ['Referer' => 'http://localhost:5173/portal', 'Origin' => 'http://localhost:5173'];

    $this->withHeaders($spa)->postJson('/login', ['email' => 'owner@example.test', 'password' => 'password'])->assertNoContent();
    $this->withHeaders($spa)->getJson('/api/me')->assertOk()->assertJson(['id' => $this->owner->id, 'name' => $this->owner->name]);

    $this->withHeaders($spa)->postJson('/logout')->assertNoContent();
});

it('session login rejects bad credentials', function () {
    $this->postJson('/login', ['email' => 'owner@example.test', 'password' => 'nope'])->assertUnprocessable();
});

it('owner routes require auth', function () {
    foreach (['/api/me', '/api/knowledge', '/api/conversations', '/api/contact-submissions', '/api/events'] as $url) {
        $this->getJson($url)->assertUnauthorized();
    }
});

it('throttles token login after 5 attempts per minute (OWASP A07)', function () {
    foreach (range(1, 5) as $i) {
        $this->postJson('/api/auth/token', ['email' => 'owner@example.test', 'password' => 'wrong', 'device_name' => 'p'])->assertUnprocessable();
    }

    $this->postJson('/api/auth/token', ['email' => 'owner@example.test', 'password' => 'password', 'device_name' => 'p'])->assertTooManyRequests();
});

it('throttles session login after 5 attempts per minute (OWASP A07)', function () {
    foreach (range(1, 5) as $i) {
        $this->postJson('/login', ['email' => 'owner@example.test', 'password' => 'wrong'])->assertUnprocessable();
    }

    $this->postJson('/login', ['email' => 'owner@example.test', 'password' => 'password'])->assertTooManyRequests();
});

it('regenerates the session id on login (session fixation)', function () {
    $spa = ['Referer' => 'http://localhost:5173/portal'];
    $before = session()->getId();

    $this->withHeaders($spa)->postJson('/login', ['email' => 'owner@example.test', 'password' => 'password'])->assertNoContent();

    expect(session()->getId())->not->toBe($before);
});
