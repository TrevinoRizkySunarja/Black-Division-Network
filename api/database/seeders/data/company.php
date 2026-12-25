<?php

/*
 * Company catalogue: the 8 company tools, 9 departments and 52 agents of Black Division.
 *
 * Read by App\Services\Company\CompanySync (used by CompanySeeder and `php artisan blackdivision:sync-company`).
 * One file per department in company/, in site order. Shape of a department: key, name, mission, accent, for_sale and
 * agents: slug, role, name, job, trigger, tools, needs_approval, status, workflow.
 *
 * Rules (specs 2026-12-22 §2 and 2026-12-24 nine worlds):
 * - every department has a tracker, predictor, commander, maker and reflector, then its specialists;
 * - slugs are unique across the company and never reused; the agent key is "<department>.<slug>". Moving an agent to
 *   another department keeps its row; leaving one out archives it;
 * - job: one Dutch sentence, at most 160 characters, ending with a period;
 * - workflow: Dutch markdown with the seven headings Doel, Wanneer, Leest, Stappen, Grenzen, Output, Goedkeuring;
 * - no agent claims to search the web, send or publish;
 * - status: running | ready | needs_tool; tool status: connected | internal | not_connected;
 * - which agents are locked is decided in code: App\Models\Agent::LOCKED.
 * UI copy is Dutch; comments are English.
 */

return [
    'tools' => [
        ['key' => 'inbox', 'name' => 'Inbox', 'status' => 'internal', 'note' => 'Chat en formulieren van de website'],
        ['key' => 'crm', 'name' => 'CRM', 'status' => 'internal', 'note' => 'Wordt in de app gebouwd'],
        ['key' => 'calendar', 'name' => 'Agenda', 'status' => 'not_connected', 'note' => 'Niet gekoppeld; bedoeld voor Google Agenda'],
        ['key' => 'chat', 'name' => 'Teamchat', 'status' => 'not_connected', 'note' => 'Niet gekoppeld'],
        ['key' => 'payments', 'name' => 'Betalingen', 'status' => 'not_connected', 'note' => 'Niet gekoppeld; bedoeld voor Mollie'],
        ['key' => 'books', 'name' => 'Boekhouding', 'status' => 'not_connected', 'note' => 'Niet gekoppeld; bedoeld voor Moneybird'],
        ['key' => 'files', 'name' => 'Bestanden', 'status' => 'internal', 'note' => 'Wordt in de app gebouwd'],
        ['key' => 'calls', 'name' => 'Telefonie', 'status' => 'not_connected', 'note' => 'Niet gekoppeld'],
    ],

    'departments' => array_map(
        fn (string $key) => require __DIR__."/company/{$key}.php",
        ['chatbots', 'software', 'growth', 'admin', 'ads', 'faceless', 'data', 'books', 'trading'],
    ),
];
