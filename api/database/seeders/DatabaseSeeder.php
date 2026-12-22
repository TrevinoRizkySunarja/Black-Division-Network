<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        // The company register is not demo data: it runs in every environment.
        $this->call(CompanySeeder::class);

        // The demo owner has a published password: never create it in production.
        if (app()->isProduction()) {
            $this->command?->warn('Skipping DemoSeeder in production. Create the first owner with: php artisan blackdivision:owner');

            return;
        }

        $this->call(DemoSeeder::class);
    }
}
