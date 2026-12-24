<?php

use App\Models\KnowledgeEntry;
use Database\Seeders\DemoSeeder;

it('lets the chat answer what it costs, with the same indicative prices as the website', function () {
    $this->seed(DemoSeeder::class);
    $prices = KnowledgeEntry::where('category', 'pricing')->sole();
    $site = file_get_contents(base_path('../web/src/site/sections/Prices.tsx'));

    // The chat finds entries by their words, so the visitor's own word has to be in it.
    expect($prices->title.' '.$prices->body)->toContain('kost')->toContain('indicatief')->toContain('inclusief btw');
    foreach (['250', '500', '49', '99'] as $amount) {
        expect($site)->toContain($amount)->and($prices->body)->toContain("€ {$amount}");
    }
});
