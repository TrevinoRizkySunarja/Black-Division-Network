<?php

namespace Database\Seeders;

use App\Services\Company\CompanySync;
use Illuminate\Database\Seeder;

/** The company register catalogue. Same code as `php artisan blackdivision:sync-company`. */
class CompanySeeder extends Seeder
{
    // Resolved here, not injected: DatabaseSeeder may run without a container (see ReviewFixesTest).
    public function run(): void
    {
        app(CompanySync::class)->run();
    }
}
