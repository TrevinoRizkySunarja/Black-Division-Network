<?php

use App\Models\Client;
use App\Models\Document;
use App\Models\PriceItem;
use App\Models\User;
use App\Services\Documents\ProposalPdf;
use Illuminate\Support\Facades\Storage;

beforeEach(function () {
    Storage::fake('local');
    $this->owner = User::factory()->create(['role' => 'owner']);
    PriceItem::create(['key' => 'setup', 'name' => 'Installatie en één kennisbank', 'unit' => 'once', 'cents' => 35000, 'vat_bp' => 2100]);
    $this->client = Client::create(['company' => 'Café De Spaak & Zn.', 'contact_name' => 'Zoë', 'email' => 'zoe@example.test']);
});

/** @return array{0: Document, 1: string} */
function sentWithPdf($test, array $extra = []): array
{
    $uuid = $test->actingAs($test->owner)->postJson("/api/clients/{$test->client->id}/proposals", $extra + ['items' => [['key' => 'setup']], 'valid_days' => 14])->json('data.uuid');
    $token = $test->actingAs($test->owner)->postJson("/api/documents/{$uuid}/send")->assertOk()->json('data.token');

    return [Document::firstWhere('uuid', $uuid), $token];
}

it('stores one pdf when a proposal is fixed, and always serves those exact bytes', function () {
    [$document, $token] = sentWithPdf($this);
    $version = $document->currentVersion;
    $stored = Storage::disk('local')->get($version->pdf_path);
    expect($stored)->toStartWith('%PDF-')->and(hash('sha256', $stored))->toBe($version->pdf_sha256);

    PriceItem::query()->update(['cents' => 1, 'name' => 'Iets anders']);
    $owner = $this->actingAs($this->owner)->get("/api/documents/{$document->uuid}/pdf")->assertOk()->assertHeader('Content-Type', 'application/pdf');
    app('auth')->forgetGuards();
    $client = $this->withHeaders(['X-Document-Token' => $token])->get('/api/public/document/pdf')->assertOk()->assertHeader('X-Robots-Tag', 'noindex');
    expect($owner->getContent())->toBe($stored)->and($client->getContent())->toBe($stored)
        ->and($client->headers->get('Content-Disposition'))->toContain('voorstel-')
        ->and($client->headers->get('Cache-Control'))->toContain('no-store');
});

it('has no pdf for a draft, a bad link or a replaced version', function () {
    $uuid = $this->actingAs($this->owner)->postJson("/api/clients/{$this->client->id}/proposals", ['items' => [['key' => 'setup']], 'valid_days' => 14])->json('data.uuid');
    $this->actingAs($this->owner)->getJson("/api/documents/{$uuid}/pdf")->assertNotFound();
    $this->getJson('/api/public/document/pdf')->assertNotFound();

    [$document, $token] = sentWithPdf($this);
    $this->actingAs($this->owner)->postJson("/api/documents/{$document->uuid}/versions", ['items' => [['key' => 'setup']], 'valid_days' => 14])->assertCreated();
    app('auth')->forgetGuards();
    $this->withHeaders(['X-Document-Token' => $token])->getJson('/api/public/document/pdf')->assertNotFound();
});

it('refuses to serve a pdf that was changed on disk', function () {
    [$document] = sentWithPdf($this);
    Storage::disk('local')->put($document->currentVersion->pdf_path, '%PDF-tampered');
    $this->actingAs($this->owner)->getJson("/api/documents/{$document->uuid}/pdf")->assertStatus(500);
});

it('shows hostile text as text: no remote files, no local files, no php', function () {
    $evil = '<img src="file:///C:/Windows/win.ini"><img src="http://169.254.169.254/x"><script type="text/php">system("whoami");</script><link rel="stylesheet" href="http://evil.test/a.css">';
    $html = app(ProposalPdf::class)->html(['supplier' => 'BD', 'client' => ['company' => $evil, 'contact_name' => 'x'], 'intro' => $evil, 'lines' => [['name' => $evil, 'unit' => 'once', 'quantity' => 1, 'cents' => 1, 'vat_bp' => 2100]], 'totals' => ['once' => ['net' => 1, 'vat' => 0, 'gross' => 1], 'month' => ['net' => 0, 'vat' => 0, 'gross' => 0]], 'valid_until' => '2027-01-06']);
    expect($html)->not->toContain('<img')->not->toContain('<script')->not->toContain('<link')->toContain('&lt;img');

    $options = app(ProposalPdf::class)->options();
    expect($options->isRemoteEnabled())->toBeFalse()->and($options->isPhpEnabled())->toBeFalse()->and($options->isJavascriptEnabled())->toBeFalse();
});

it('spreads a long proposal over pages', function () {
    [$document] = sentWithPdf($this, ['intro' => str_repeat("Een regel met uitleg over het voorstel.\n", 48)]);
    $pdf = Storage::disk('local')->get($document->currentVersion->pdf_path);
    expect(preg_match_all('/\/Type\s*\/Page\b/', $pdf))->toBeGreaterThanOrEqual(2);
});
