<?php

use App\Models\User;

it('api responses carry the security headers', function () {
    $response = $this->getJson('/api/widget/config?key=test-widget-key');

    $response->assertHeader('X-Content-Type-Options', 'nosniff')
        ->assertHeader('X-Frame-Options', 'DENY')
        ->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
        ->assertHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
        ->assertHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
});

it('error responses carry the security headers too', function () {
    $this->getJson('/api/widget/config?key=wrong')->assertForbidden()->assertHeader('X-Frame-Options', 'DENY');
});

it('sends hsts only over https', function () {
    $this->getJson('/api/widget/config?key=test-widget-key')->assertHeaderMissing('Strict-Transport-Security');
    $this->getJson('https://localhost/api/widget/config?key=test-widget-key')
        ->assertHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
});

it('owner endpoints never leak password or remember_token', function () {
    $owner = User::factory()->create(['role' => 'owner']);
    $this->actingAs($owner, 'sanctum');

    foreach (['/api/me', '/api/users'] as $url) {
        $body = $this->getJson($url)->assertOk()->getContent();
        expect($body)->not->toContain('password')->not->toContain('remember_token');
    }
});

it('does not expose stack traces when debug is off', function () {
    config(['app.debug' => false]);
    $this->actingAs(User::factory()->create(['role' => 'owner']), 'sanctum');

    $response = $this->getJson('/api/conversations/999999')->assertNotFound();

    expect($response->json())->not->toHaveKey('trace')->not->toHaveKey('exception')->not->toHaveKey('file');
});

it('keeps the widget key and the service token apart', function () {
    $this->getJson('/api/service/knowledge', ['X-Service-Token' => 'test-widget-key'])->assertUnauthorized();
    $this->getJson('/api/widget/config?key=test-service-token')->assertForbidden();
});

it('rejects cross-site origins not on the allow-list', function () {
    $response = $this->withHeaders(['Origin' => 'https://evil.example'])->options('/api/chat', [], ['Access-Control-Request-Method' => 'POST']);

    expect($response->headers->get('Access-Control-Allow-Origin'))->not->toBe('https://evil.example');
});
