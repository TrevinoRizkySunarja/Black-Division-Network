<?php

it('returns branding for the right key', function () {
    $this->getJson('/api/widget/config?key=test-widget-key')
        ->assertOk()
        ->assertExactJson([
            'business_name' => config('blackdivision.business_name'),
            'greeting' => config('blackdivision.greeting'),
            'primary_color' => config('blackdivision.primary_color'),
            'language' => 'nl',
        ]);
});

it('returns 403 for a wrong or missing key', function () {
    $this->getJson('/api/widget/config?key=nope')->assertForbidden();
    $this->getJson('/api/widget/config')->assertForbidden();
});

it('returns 403 when no widget key is configured', function () {
    config(['blackdivision.widget_key' => null]);

    $this->getJson('/api/widget/config?key=')->assertForbidden();
});
