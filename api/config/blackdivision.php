<?php

return [
    'business_name' => env('BD_BUSINESS_NAME', 'Black Division'),
    'greeting' => env('BD_GREETING', 'Waarmee kan Black Division je helpen?'),
    'primary_color' => env('BD_PRIMARY_COLOR', '#3F6212'),
    'language' => env('BD_LANGUAGE', 'nl'),
    'widget_key' => env('BD_WIDGET_KEY'),
    'allowed_origins' => array_values(array_filter(array_map('trim', explode(',', (string) env('BD_ALLOWED_ORIGINS', 'http://localhost:5173'))))),
    'agents_url' => rtrim((string) env('BD_AGENTS_URL', 'http://127.0.0.1:8100'), '/'),
    'service_token' => env('BD_SERVICE_TOKEN'),
    'agents_timeout' => (int) env('BD_AGENTS_TIMEOUT', 45), // agents: bus hop 20 s incl. one Claude call of max 15 s, plus the answer call
    'max_messages_per_session' => (int) env('BD_MAX_MESSAGES_PER_SESSION', 30),
    'retention_days' => (int) env('BD_RETENTION_DAYS', 90),
    // All files of one department together, deleted ones included until the prune removes them.
    'board_max_bytes' => (int) env('BD_BOARD_MAX_MB', 500) * 1024 * 1024,
    // Where clients open the site; the link to a proposal is built from it.
    'site_url' => env('BD_SITE_URL', 'http://localhost:5173'),
    'report_time' => env('BD_REPORT_TIME', '07:00'),
    'timezone' => env('BD_TIMEZONE', 'Europe/Amsterdam'),
    // The company register catalogue (departments, agents, tools) read by blackdivision:sync-company.
    'company_data' => database_path('seeders/data/company.php'),
    // The learning material about trading, one JSON file per subject (App\Services\Trading\Library).
    'trading_library' => resource_path('trading'),

    // Local development only: an extra owner account made by the demo seeder. Leave empty to skip it.
    'local_owner' => ['email' => env('BD_LOCAL_OWNER_EMAIL'), 'password' => env('BD_LOCAL_OWNER_PASSWORD')],
];
