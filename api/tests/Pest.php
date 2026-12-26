<?php

use App\Models\Department;
use App\Models\DepartmentAccess;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/*
|--------------------------------------------------------------------------
| Test Case
|--------------------------------------------------------------------------
|
| The closure you provide to your test functions is always bound to a specific PHPUnit test
| case class. By default, that class is "PHPUnit\Framework\TestCase". Of course, you may
| need to change it using the "pest()" function to bind different classes or traits.
|
*/

pest()->extend(TestCase::class)
    ->use(RefreshDatabase::class)
    ->in('Feature');

/*
|--------------------------------------------------------------------------
| Expectations
|--------------------------------------------------------------------------
|
| When you're writing tests, you often need to check that values meet certain conditions. The
| "expect()" function gives you access to a set of "expectations" methods that you can use
| to assert different things. Of course, you may extend the Expectation API at any time.
|
*/

expect()->extend('toBeOne', function () {
    return $this->toBe(1);
});

/*
|--------------------------------------------------------------------------
| Functions
|--------------------------------------------------------------------------
|
| While Pest is very powerful out-of-the-box, you may have some testing code specific to your
| project that you don't want to repeat in every file. Here you can also expose helpers as
| global functions to help you to reduce the number of lines of code in your test files.
|
*/

/**
 * Gives somebody a level: withLevels($user, ['ads' => 'edit']), or the same level everywhere: withLevels($user, 'view').
 * A department that a test did not make is made here.
 */
function withLevels(User $user, array|string $levels): User
{
    $levels = is_array($levels) ? $levels : (Department::pluck('key')->flip()->map(fn () => $levels)->all() ?: ['trading' => $levels]);
    foreach ($levels as $key => $level) {
        Department::firstOrCreate(['key' => $key], ['name' => ucfirst($key), 'mission' => 'Test', 'accent' => '#A6CF6A']);
        DepartmentAccess::updateOrCreate(['user_id' => $user->id, 'department' => $key], ['level' => $level]);
    }

    return $user;
}

/** Somebody who had an account before the levels: the migration gave managers lead and viewers view, everywhere. */
function oldTeamMember(string $role): User
{
    $user = User::factory()->create(['role' => $role]);

    return match ($role) {
        'manager' => withLevels($user, 'lead'),
        'viewer' => withLevels($user, 'view'),
        default => $user,
    };
}
