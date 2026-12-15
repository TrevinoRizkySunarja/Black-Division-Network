<?php

use App\Models\KnowledgeEntry;
use App\Models\User;
use Database\Seeders\DemoSeeder;

it('seeds a demo owner and knowledge base', function () {
    $this->seed(DemoSeeder::class);

    expect(User::where('email', 'owner@example.test')->exists())->toBeTrue();
    expect(KnowledgeEntry::where('is_active', true)->count())->toBeGreaterThanOrEqual(6);

    foreach (['faq', 'pricing', 'policy', 'brand_voice'] as $category) {
        expect(KnowledgeEntry::where('category', $category)->exists())->toBeTrue();
    }
});
