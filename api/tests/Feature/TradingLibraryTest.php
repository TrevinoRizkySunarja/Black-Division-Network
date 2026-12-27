<?php

use App\Models\User;
use App\Services\Trading\Library;
use Illuminate\Support\Facades\DB;

function reader(string $level = 'edit'): User
{
    return withLevels(User::factory()->create(['role' => 'viewer']), ['trading' => $level]);
}

beforeEach(fn () => config(['blackdivision.trading_library' => base_path('tests/Fixtures/trading')]));

it('gives a file of the library exactly as it is', function () {
    $this->getJson('/api/trading/library/basics')->assertUnauthorized();
    $this->actingAs(reader('view'), 'sanctum');

    $response = $this->getJson('/api/trading/library/basics')->assertOk()->assertHeader('Content-Type', 'application/json')->assertHeader('X-Content-Type-Options', 'nosniff');
    expect($response->getContent())->toBe(file_get_contents(base_path('tests/Fixtures/trading/basics.json')))
        ->and($response->headers->get('Cache-Control'))->toContain('private')->toContain('no-cache');
    $this->getJson('/api/trading/library/basics', ['If-None-Match' => $response->headers->get('ETag')])->assertStatus(304);
});

it('gives nothing else than the eleven names', function (string $name) {
    $this->actingAs(reader('lead'), 'sanctum')->getJson("/api/trading/library/{$name}")->assertNotFound();
})->with(['candles' /* no file yet */, 'company', 'basics.json', 'BASICS', '..', '%2e%2e%2f%2e%2e%2fcomposer', '..%5c..%5ccomposer', 'basics%00', '../../../composer', 'basics%2F..%2Fbasics', '%2Fetc%2Fpasswd']);

it('the reader itself refuses a path too', function () {
    foreach (['../trading/basics', '../company', 'basics.json', '', "basics\0"] as $name) {
        expect(app(Library::class)->read($name))->toBeNull();
    }
    expect(Library::NAMES)->toHaveCount(11);
});

it('everybody has a progress of their own', function () {
    $mila = reader();
    $noor = reader();
    $this->actingAs($mila, 'sanctum');
    $this->getJson('/api/trading/assignments')->assertOk()->assertExactJson(['done' => []]);
    $this->putJson('/api/trading/assignments/risico-1', ['done' => true, 'user_id' => $noor->id])->assertOk()->assertExactJson(['done' => ['risico-1']]);
    $this->putJson('/api/trading/assignments/risico-1', ['done' => true])->assertOk();
    $this->putJson('/api/trading/assignments/candle-1', ['done' => true])->assertOk()->assertExactJson(['done' => ['risico-1', 'candle-1']]);
    expect(DB::table('trading_assignments')->count())->toBe(2);

    $this->actingAs($noor, 'sanctum')->getJson('/api/trading/assignments')->assertExactJson(['done' => []]);
    $this->putJson('/api/trading/assignments/risico-1', ['done' => false])->assertOk();
    $this->actingAs($mila, 'sanctum')->putJson('/api/trading/assignments/candle-1', ['done' => false])->assertExactJson(['done' => ['risico-1']]);
});

it('refuses an unknown assignment, a missing answer and somebody who only reads', function () {
    $this->actingAs(reader(), 'sanctum');
    $this->putJson('/api/trading/assignments/verzonnen', ['done' => true])->assertNotFound();
    $this->putJson('/api/trading/assignments/risico-1', [])->assertJsonValidationErrors('done');
    $this->actingAs(reader('view'), 'sanctum')->putJson('/api/trading/assignments/risico-1', ['done' => true])->assertForbidden();
    config(['blackdivision.trading_library' => base_path('tests/Fixtures/none')]);
    $this->actingAs(reader(), 'sanctum')->putJson('/api/trading/assignments/risico-1', ['done' => true])->assertNotFound();
    expect(DB::table('trading_assignments')->count())->toBe(0);
});

it('the progress goes along when an account is removed', function () {
    $mila = reader();
    $this->actingAs($mila, 'sanctum')->putJson('/api/trading/assignments/risico-1', ['done' => true])->assertOk();
    $mila->delete();
    expect(DB::table('trading_assignments')->count())->toBe(0);
});

it('every file that comes with the app is valid JSON and says when it was checked', function () {
    config(['blackdivision.trading_library' => resource_path('trading')]);
    foreach (Library::NAMES as $name) {
        $json = app(Library::class)->read($name);
        if ($json !== null) {
            expect(json_decode($json, true))->toBeArray($name)->toHaveKey('checked_at');
        }
    }
})->skip(fn () => ! is_dir(resource_path('trading')), 'no library yet');
