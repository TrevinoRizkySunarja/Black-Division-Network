<?php

// Small stand-in for database/seeders/data/company.php (same shape), used by the register tests.

$workflow = fn (string $goal) => "## Doel\n{$goal}\n\n## Wanneer\nElke minuut.\n\n## Leest\nDe kennisbank.\n\n"
    ."## Stappen\n1. Lezen.\n2. Doen.\n\n## Grenzen\nNooit echte orders; alleen papier.\n\n"
    ."## Output\nEen event.\n\n## Goedkeuring\nNee.\n";

return [
    'tools' => [
        ['key' => 'inbox', 'name' => 'Inbox', 'status' => 'internal', 'note' => 'Chat en formulieren van de website'],
        ['key' => 'crm', 'name' => 'CRM', 'status' => 'internal', 'note' => 'Wordt in de app gebouwd'],
        ['key' => 'calendar', 'name' => 'Agenda', 'status' => 'not_connected', 'note' => null],
    ],
    'departments' => [
        [
            'key' => 'customer', 'name' => 'Klant', 'mission' => 'Elke klant krijgt snel antwoord.', 'accent' => '#A6CF6A', 'for_sale' => true, 'sort' => 4,
            'agents' => [
                ['slug' => 'tracker', 'role' => 'tracker', 'name' => 'Tracker', 'job' => 'Volgt elk websitegesprek.', 'trigger' => 'nieuw gesprek',
                    'tools' => ['inbox'], 'needs_approval' => false, 'status' => 'running', 'workflow' => $workflow('Gesprekken volgen.')],
                ['slug' => 'commander', 'role' => 'commander', 'name' => 'Commander', 'job' => 'Stelt antwoorden voor die wachten op goedkeuring.', 'trigger' => 'vraag zonder antwoord',
                    'tools' => ['inbox'], 'needs_approval' => true, 'status' => 'running', 'workflow' => $workflow('Antwoorden voorstellen.')],
                ['slug' => 'triage', 'role' => 'specialist', 'name' => 'Triage', 'job' => 'Sorteert klantvragen uit het formulier.', 'trigger' => 'nieuw formulier',
                    'tools' => ['inbox', 'crm'], 'needs_approval' => false, 'status' => 'ready', 'workflow' => $workflow('Vragen sorteren.')],
            ],
        ],
        [
            'key' => 'trading', 'name' => 'Trading (papier)', 'mission' => 'Oefenen met nepgeld.', 'accent' => '#3DDC97', 'for_sale' => false, 'sort' => 8,
            'agents' => [
                ['slug' => 'entry', 'role' => 'specialist', 'name' => 'Entry', 'job' => 'Opent papieren posities op een EMA-kruising.', 'trigger' => 'elke minuut',
                    'tools' => [], 'needs_approval' => false, 'status' => 'running', 'workflow' => $workflow('Instappen.')],
                ['slug' => 'risk', 'role' => 'specialist', 'name' => 'Risk', 'job' => 'Bewaakt de limieten en heeft een veto.', 'trigger' => 'elke minuut',
                    'tools' => [], 'needs_approval' => false, 'status' => 'running', 'workflow' => $workflow('Risico bewaken.')],
                ['slug' => 'prospect', 'role' => 'specialist', 'name' => 'Prospect', 'job' => 'Wacht op een zoekmachine.', 'trigger' => 'elke week',
                    'tools' => ['crm'], 'needs_approval' => false, 'status' => 'needs_tool', 'workflow' => $workflow('Zoeken.')],
            ],
        ],
    ],
];
