<?php

use App\Models\User;
use Database\Seeders\DemoSeeder;

it('makes the local owner from the settings, able to log in', function () {
    config(['blackdivision.local_owner' => ['email' => 'mij@example.test', 'password' => 'een-lokaal-wachtwoord']]);
    $this->seed(DemoSeeder::class);

    expect(User::firstWhere('email', 'mij@example.test')->role)->toBe('owner');
    $this->postJson('/api/auth/token', ['email' => 'mij@example.test', 'password' => 'een-lokaal-wachtwoord', 'device_name' => 'test'])->assertSuccessful();
});

it('makes no extra owner without settings or in production', function (string $env, ?string $email) {
    app()->detectEnvironment(fn () => $env);
    config(['blackdivision.local_owner' => ['email' => $email, 'password' => $email ? 'een-lokaal-wachtwoord' : null]]);
    (new DemoSeeder)->run();

    expect(User::pluck('email')->all())->toBe(['owner@example.test']);
})->with([['testing', null], ['production', 'mij@example.test']]);
