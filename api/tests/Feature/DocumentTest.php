<?php

use App\Models\Client;
use App\Models\Document;
use App\Models\DocumentAcceptance;
use App\Models\DocumentVersion;
use App\Models\PriceItem;
use App\Models\User;
use App\Services\Documents\Money;
use Illuminate\Support\Facades\DB;

beforeEach(function () {
    Illuminate\Support\Facades\Storage::fake('local');
    $this->owner = User::factory()->create(['role' => 'owner']);
    PriceItem::create(['key' => 'setup', 'name' => 'Installatie', 'unit' => 'once', 'cents' => 35000, 'vat_bp' => 2100]);
    PriceItem::create(['key' => 'monthly', 'name' => 'Abonnement', 'unit' => 'month', 'cents' => 7900, 'vat_bp' => 2100]);
    $this->client = Client::create(['company' => 'De Spaak', 'contact_name' => 'Jan', 'email' => 'jan@example.test']);
});

function draftProposal($test, array $extra = []): Document
{
    $uuid = $test->actingAs($test->owner)->postJson("/api/clients/{$test->client->id}/proposals", $extra + [
        'items' => [['key' => 'setup'], ['key' => 'monthly']], 'valid_days' => 14,
    ])->assertCreated()->json('data.uuid');

    return Document::firstWhere('uuid', $uuid);
}

/** @return array{0: Document, 1: string, 2: string} document, token, hash */
function sentProposal($test): array
{
    $document = draftProposal($test);
    $sent = $test->actingAs($test->owner)->postJson("/api/documents/{$document->uuid}/send")->assertOk()->json('data');

    return [$document->fresh(), $sent['token'], $document->fresh()->currentVersion->sha256];
}

function agree($test, string $token, string $hash, array $extra = [])
{
    app('auth')->forgetGuards();

    return $test->withHeaders(['X-Document-Token' => $token])->postJson('/api/public/document/agree', $extra + [
        'name' => 'Jan de Vries', 'company' => 'De Spaak', 'sha256' => $hash, 'confirm' => true,
    ]);
}

it('computes vat once per rate, rounded half up', function () {
    expect(Money::totals([['cents' => 5, 'quantity' => 1, 'vat_bp' => 1000]]))->toBe(['net' => 5, 'vat' => 1, 'gross' => 6])
        ->and(Money::totals([['cents' => 33, 'quantity' => 1, 'vat_bp' => 2100], ['cents' => 33, 'quantity' => 1, 'vat_bp' => 2100], ['cents' => 34, 'quantity' => 1, 'vat_bp' => 2100]]))->toBe(['net' => 100, 'vat' => 21, 'gross' => 121])
        ->and(Money::totals([['cents' => 1000, 'quantity' => 2, 'vat_bp' => 2100], ['cents' => 1000, 'quantity' => 1, 'vat_bp' => 900]]))->toBe(['net' => 3000, 'vat' => 510, 'gross' => 3510]);
});

it('takes the amounts from the price book, split into once and per month', function () {
    $content = draftProposal($this)->currentVersion->content;

    expect($content['totals']['once'])->toBe(['net' => 35000, 'vat' => 7350, 'gross' => 42350])
        ->and($content['totals']['month'])->toBe(['net' => 7900, 'vat' => 1659, 'gross' => 9559])
        ->and($content['client']['company'])->toBe('De Spaak');
});

it('refuses another price without a reason and keeps the reason when there is one', function () {
    $this->actingAs($this->owner)->postJson("/api/clients/{$this->client->id}/proposals", ['items' => [['key' => 'setup', 'cents' => 100]], 'valid_days' => 14])
        ->assertUnprocessable()->assertJsonValidationErrors('items.0.reason');

    $document = draftProposal($this, ['items' => [['key' => 'setup', 'cents' => 25000, 'reason' => 'Eerste klant']]]);
    expect($document->currentVersion->content['totals']['once']['net'])->toBe(25000)
        ->and($document->log()->where('type', 'price.changed')->value('summary'))->toContain('Eerste klant')
        ->and(json_encode($document->currentVersion->content))->not->toContain('Eerste klant');
});

it('lets only director and owner draft or send', function (string $role, int $status) {
    $document = draftProposal($this);
    $user = User::factory()->create(['role' => $role]);
    $this->actingAs($user)->postJson("/api/documents/{$document->uuid}/send")->assertStatus($status);
    $this->actingAs($user)->getJson('/api/documents')->assertOk();
})->with([['viewer', 403], ['manager', 403], ['director', 200]]);

it('freezes what was sent: nobody can change or delete it any more', function () {
    [$document] = sentProposal($this);
    $version = $document->currentVersion;

    expect($version->state)->toBe('frozen')
        ->and(fn () => $version->update(['content' => ['x' => 1]]))->toThrow(LogicException::class)
        ->and(fn () => $version->fresh()->delete())->toThrow(LogicException::class);
});

it('cannot be sent twice', function () {
    [$document] = sentProposal($this);
    $this->actingAs($this->owner)->postJson("/api/documents/{$document->uuid}/send")->assertConflict();
    expect(DB::table('document_links')->count())->toBe(1);
});

it('stores the link only as a hash', function () {
    [, $token] = sentProposal($this);
    expect(strlen($token))->toBeGreaterThanOrEqual(43)
        ->and(DB::table('document_links')->value('token_hash'))->toBe(hash('sha256', $token));
});

it('shows the client the proposal without private details, and opening it changes nothing', function () {
    [$document, $token] = sentProposal($this);
    app('auth')->forgetGuards();
    $response = $this->withHeaders(['X-Document-Token' => $token])->getJson('/api/public/document')->assertOk()
        ->assertHeader('X-Robots-Tag', 'noindex')->assertJsonPath('data.status', 'sent')->assertJsonPath('data.content.totals.once.net', 35000);

    expect($response->headers->get('Cache-Control'))->toContain('no-store')
        ->and($response->getContent())->not->toContain('jan@example.test')
        ->and($document->fresh()->status)->toBe('sent')
        ->and(DocumentAcceptance::count())->toBe(0);
});

it('answers every bad link the same way', function (string $case) {
    [$document, $token] = sentProposal($this);
    match ($case) {
        'unknown' => $token = str_repeat('a', 43),
        'empty' => $token = '',
        'expired' => $this->travel(31)->days(),
        'withdrawn' => $this->actingAs($this->owner)->postJson("/api/documents/{$document->uuid}/withdraw")->assertOk(),
    };
    app('auth')->forgetGuards();
    $this->withHeaders(['X-Document-Token' => $token])->getJson('/api/public/document')->assertNotFound()->assertExactJson(['message' => 'Deze link werkt niet (meer).']);
})->with(['unknown', 'empty', 'expired', 'withdrawn']);

it('records one agreement, however often the button is pressed', function () {
    [$document, $token, $hash] = sentProposal($this);
    $first = agree($this, $token, $hash)->assertOk()->json('data');
    $this->travel(5)->minutes();
    $again = agree($this, $token, $hash, ['name' => 'Iemand Anders'])->assertOk()->json('data');

    expect($again)->toBe($first)->and($first['name'])->toBe('Jan de Vries')
        ->and(DocumentAcceptance::count())->toBe(1)
        ->and($document->fresh()->status)->toBe('agreed');
});

it('refuses an agreement on other content, without the tick, or after the end date', function () {
    [, $token, $hash] = sentProposal($this);
    agree($this, $token, str_repeat('0', 64))->assertConflict();
    agree($this, $token, $hash, ['confirm' => false])->assertUnprocessable();
    $this->travel(15)->days();
    agree($this, $token, $hash)->assertStatus(410);
    expect(DocumentAcceptance::count())->toBe(0);
});

it('makes a change a new version and points the old link to it', function () {
    [$document, $old, $hash] = sentProposal($this);
    $this->actingAs($this->owner)->postJson("/api/documents/{$document->uuid}/versions", ['items' => [['key' => 'monthly']], 'valid_days' => 14])->assertCreated();
    expect($document->fresh()->currentVersion->number)->toBe(2)
        ->and(DocumentVersion::where('number', 1)->value('state'))->toBe('superseded');

    agree($this, $old, $hash)->assertStatus(410);
    app('auth')->forgetGuards();
    $this->withHeaders(['X-Document-Token' => $old])->getJson('/api/public/document')->assertOk()->assertJsonPath('data.status', 'superseded')->assertJsonMissingPath('data.content');
});

it('cannot change or withdraw a proposal that was agreed', function () {
    [$document, $token, $hash] = sentProposal($this);
    agree($this, $token, $hash)->assertOk();
    $this->actingAs($this->owner)->postJson("/api/documents/{$document->uuid}/withdraw")->assertConflict();
    $this->actingAs($this->owner)->postJson("/api/documents/{$document->uuid}/versions", ['items' => [['key' => 'monthly']], 'valid_days' => 14])->assertConflict();
});

it('notices stored content that was tampered with', function () {
    [$document, $token] = sentProposal($this);
    DB::table('document_versions')->where('id', $document->current_version_id)->update(['content' => json_encode(['totals' => 'x'])]);
    app('auth')->forgetGuards();
    $this->withHeaders(['X-Document-Token' => $token])->getJson('/api/public/document')->assertStatus(500);
});

it('survives the 90 day clean-up', function () {
    [$document, $token, $hash] = sentProposal($this);
    agree($this, $token, $hash)->assertOk();
    $this->travel(200)->days();
    $this->artisan('blackdivision:prune')->assertSuccessful();
    expect(DocumentAcceptance::count())->toBe(1)->and($document->log()->count())->toBeGreaterThanOrEqual(3);
});

it('plans a kickoff after the agreement, for both sides', function () {
    [$document, $token, $hash] = sentProposal($this);
    $when = now()->addDays(5)->setTime(9, 0)->toIso8601ZuluString('millisecond');
    $plan = fn (array $data) => $this->actingAs($this->owner)->putJson("/api/documents/{$document->uuid}/kickoff", $data);
    $plan(['at' => $when, 'minutes' => 30])->assertConflict();

    agree($this, $token, $hash)->assertOk();
    $plan(['at' => $when, 'minutes' => 30])->assertOk()->assertJsonPath('data.kickoff.minutes', 30);
    $plan(['at' => now()->subDay()->toIso8601ZuluString('millisecond'), 'minutes' => 30])->assertUnprocessable();
    $this->actingAs(User::factory()->create(['role' => 'manager']))->putJson("/api/documents/{$document->uuid}/kickoff", ['at' => $when, 'minutes' => 30])->assertForbidden();

    app('auth')->forgetGuards();
    $seen = $this->withHeaders(['X-Document-Token' => $token])->getJson('/api/public/document')->assertOk()->json('data.kickoff');
    expect(Illuminate\Support\Carbon::parse($seen['at'])->equalTo($when))->toBeTrue();
});

it('keeps the link of a client working after the agreement and past the kickoff', function () {
    [$document, $token, $hash] = sentProposal($this);
    agree($this, $token, $hash)->assertOk();
    $this->travel(300)->days();
    app('auth')->forgetGuards();
    $this->withHeaders(['X-Document-Token' => $token])->getJson('/api/public/document')->assertOk()->assertJsonPath('data.status', 'agreed');
});

it('keeps the link open until the end of the last valid day, in Dutch time', function () {
    $this->travelTo('2027-01-01 08:00:00');
    $document = draftProposal($this, ['valid_days' => 30]);
    $token = $this->actingAs($this->owner)->postJson("/api/documents/{$document->uuid}/send")->assertOk()->json('data.token');
    $open = function () use ($token) {
        app('auth')->forgetGuards();

        return $this->withHeaders(['X-Document-Token' => $token])->getJson('/api/public/document');
    };
    $this->travelTo('2027-01-31 22:30:00'); // 23:30 in the Netherlands
    $open()->assertOk();
    agree($this, $token, $document->fresh()->currentVersion->sha256)->assertOk();
});

it('refuses an agreement right after midnight Dutch time', function () {
    $this->travelTo('2027-01-01 08:00:00');
    $document = draftProposal($this, ['valid_days' => 1]);
    $token = $this->actingAs($this->owner)->postJson("/api/documents/{$document->uuid}/send")->assertOk()->json('data.token');
    $this->travelTo('2027-01-02 23:30:00'); // 00:30 on 3 January in the Netherlands
    agree($this, $token, $document->fresh()->currentVersion->sha256)->assertStatus(410);
});

it('does not send a draft whose end date has passed', function () {
    $document = draftProposal($this, ['valid_days' => 1]);
    $this->travel(4)->days();
    $this->actingAs($this->owner)->postJson("/api/documents/{$document->uuid}/send")->assertConflict();
    expect($document->fresh()->status)->toBe('draft');
});

it('keeps client details and internal reasons away from viewers and managers', function (string $role) {
    $document = draftProposal($this, ['items' => [['key' => 'setup', 'cents' => 100, 'reason' => 'Vriendenprijs']]]);
    $user = User::factory()->create(['role' => $role]);
    $this->actingAs($user)->getJson('/api/clients')->assertForbidden();
    expect($this->actingAs($user)->getJson("/api/documents/{$document->uuid}")->assertOk()->getContent())->not->toContain('Vriendenprijs');
})->with(['viewer', 'manager']);

it('takes the price key from the address, never from the body', function () {
    $this->actingAs($this->owner)->putJson('/api/prices/setup', ['key' => 'zzz', 'name' => 'Installatie', 'unit' => 'once', 'cents' => 40000, 'vat_bp' => 2100])->assertOk();
    expect(PriceItem::pluck('cents', 'key')->all())->toBe(['setup' => 40000, 'monthly' => 7900]);
});

it('gives a new link when the old one is lost, and stops the old one', function () {
    config(['blackdivision.site_url' => 'https://voorbeeld.test/site/']);
    [$document, $old, $hash] = sentProposal($this);
    $new = $this->actingAs($this->owner)->postJson("/api/documents/{$document->uuid}/link")->assertOk()->json('data');
    expect($new['url'])->toBe("https://voorbeeld.test/site/d#{$new['token']}")->and($new['token'])->not->toBe($old);
    agree($this, $old, $hash)->assertNotFound();
    agree($this, $new['token'], $hash)->assertOk();
    $this->actingAs(User::factory()->create(['role' => 'manager']))->postJson("/api/documents/{$document->uuid}/link")->assertForbidden();
});

it('has no link to renew for a draft or a withdrawn proposal', function () {
    $document = draftProposal($this);
    $this->actingAs($this->owner)->postJson("/api/documents/{$document->uuid}/link")->assertConflict();
    [$sent] = sentProposal($this);
    $this->actingAs($this->owner)->postJson("/api/documents/{$sent->uuid}/withdraw")->assertOk();
    $this->actingAs($this->owner)->postJson("/api/documents/{$sent->uuid}/link")->assertConflict();
});
