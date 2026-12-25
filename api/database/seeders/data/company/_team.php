<?php

/*
 * Builds the agents of one team for the catalogue. What is the same for a role in every department (when it works,
 * what it reads, who approves) is written here once; a department file adds what is specific to its field.
 *
 * $build($key, $limits, $roles): $limits are the fixed limits of the department, shown with every role. Each role has
 * job, doel, stappen and output, plus optional leest, grenzen and slug. The other keys of $shared can be overridden.
 */

$shared = [
    'tracker' => [
        'name' => 'Tracker',
        'trigger' => 'nieuwe opdracht',
        'wanneer' => 'Bij elke nieuwe opdracht voor dit team, als eerste.',
        'basis' => ['De opdracht: titel en beschrijving.', 'De publieke kennisbank: faq, prijzen en beleid.'],
        'goedkeuring' => 'Nee. Dit is een tussenstap; de eigenaar leest hem terug bij de opdracht.',
    ],
    'predictor' => [
        'name' => 'Predictor',
        'trigger' => 'Tracker is klaar',
        'wanneer' => 'Bij elke opdracht, zodra Tracker klaar is.',
        'basis' => ['De opdracht en de publieke kennisbank.', 'Het overzicht van Tracker, met wat er ontbreekt.'],
        'goedkeuring' => 'Nee. Dit is een inschatting voor Commander; de eigenaar leest hem terug bij de opdracht.',
    ],
    'commander' => [
        'name' => 'Commander',
        'trigger' => 'Predictor is klaar',
        'wanneer' => 'Bij elke opdracht, zodra Predictor klaar is.',
        'basis' => ['De opdracht en de publieke kennisbank.', 'Het overzicht van Tracker en de weging van Predictor.'],
        'goedkeuring' => 'Nee. Het plan geldt binnen het team; de eigenaar beslist over het resultaat.',
    ],
    'maker' => [
        'name' => 'Maker',
        'trigger' => 'plan van Commander is klaar',
        'wanneer' => "- Bij elke opdracht, zodra Commander klaar is.\n- Nog één keer als Reflector het resultaat terugstuurt. Daarna niet meer.",
        'basis' => ['De opdracht en de publieke kennisbank.', 'Het plan van Commander en het overzicht van Tracker.', 'Bij een tweede ronde: de punten van Reflector.'],
        'goedkeuring' => 'Ja. Het resultaat is een concept dat op de eigenaar wacht. Ook na goedkeuring gaat er niets vanzelf naar buiten.',
        'needs_approval' => true,
    ],
    'reflector' => [
        'name' => 'Reflector',
        'trigger' => 'Maker is klaar',
        'wanneer' => 'Bij elke opdracht, zodra Maker klaar is, en nog één keer na de tweede ronde.',
        'basis' => ['De opdracht en de publieke kennisbank.', 'Het plan van Commander en het resultaat van Maker.'],
        'goedkeuring' => 'Nee. Reflector beslist of het concept naar de eigenaar kan; de eigenaar beslist over het concept zelf.',
    ],
];

$always = [
    'Werkt alleen met de opdracht en de kennisbank. Wat niet te controleren is, staat er als open punt en wordt niet ingevuld.',
    'Heeft geen internet en geen toegang tot andere systemen, en zegt nooit dat iets is opgezocht, verstuurd of geplaatst.',
];

$bullets = fn (array $lines) => implode("\n", array_map(fn (string $line) => "- {$line}", $lines));
$numbers = fn (array $lines) => implode("\n", array_map(fn (string $line, int $i) => ($i + 1).". {$line}", $lines, array_keys($lines)));

return function (string $key, array $limits, array $roles) use ($shared, $always, $bullets, $numbers): array {
    $agents = [];
    foreach ($roles as $role => $row) {
        $row += $shared[$role] + ['slug' => "{$key}_{$role}", 'leest' => [], 'grenzen' => [], 'needs_approval' => false, 'status' => 'ready', 'always' => $always];
        $agents[] = [
            'slug' => $row['slug'],
            'role' => $role,
            'name' => $row['name'],
            'job' => $row['job'],
            'trigger' => $row['trigger'],
            'tools' => [],
            'needs_approval' => $row['needs_approval'],
            'status' => $row['status'],
            'workflow' => implode("\n\n", [
                "## Doel\n{$row['doel']}",
                "## Wanneer\n{$row['wanneer']}",
                "## Leest\n".$bullets([...$row['basis'], ...$row['leest']]),
                "## Stappen\n".$numbers($row['stappen']),
                "## Grenzen\n".$bullets([...$row['grenzen'], ...$limits, ...$row['always']]),
                "## Output\n{$row['output']}",
                "## Goedkeuring\n{$row['goedkeuring']}",
            ]),
        ];
    }

    return $agents;
};
