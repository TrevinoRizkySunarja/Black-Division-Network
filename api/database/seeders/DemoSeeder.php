<?php

namespace Database\Seeders;

use App\Models\KnowledgeEntry;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

/**
 * Fictional demo business for local development. Local-only credentials:
 * owner@example.test / password
 */
class DemoSeeder extends Seeder
{
    public function run(): void
    {
        User::updateOrCreate(
            ['email' => 'owner@example.test'],
            ['name' => 'Demo Owner', 'password' => Hash::make('password'), 'role' => 'owner'],
        );

        $entries = [
            ['faq', 'Openingstijden', 'We zijn open van maandag tot en met vrijdag van 09:00 tot 18:00 en op zaterdag van 10:00 tot 16:00. Op zondag zijn we gesloten.'],
            ['faq', 'Reparatieduur', 'Een standaard reparatie is meestal binnen 2 werkdagen klaar. Een binnenband plakken kan vaak terwijl je wacht.'],
            ['faq', 'Afspraak maken', 'Je hoeft geen afspraak te maken voor kleine reparaties. Voor een onderhoudsbeurt plannen we je fiets graag in via de chat of het contactformulier.'],
            ['pricing', 'Prijzen reparaties', 'Binnenband plakken kost 12,50 euro. Een nieuwe binnenband inclusief montage kost 22,50 euro. Een kleine onderhoudsbeurt kost 45 euro en een grote onderhoudsbeurt kost 89 euro.'],
            ['policy', 'Garantie', 'Op onze reparaties geven we 3 maanden garantie. Is er iets mis met een reparatie, neem dan contact met ons op.'],
            ['policy', 'Betalen', 'Je kunt bij ons betalen met pin of contant. Betalen gebeurt bij het ophalen van de fiets.'],
            ['brand_voice', 'Toon', 'We praten vriendelijk, kort en duidelijk. We tutoyeren klanten en beloven nooit iets wat we niet zeker weten.'],
            ['sop', 'Contact', 'Klanten kunnen ons bereiken via de chat op de website of via het contactformulier. We reageren binnen 1 werkdag.'],
        ];

        foreach ($entries as [$category, $title, $body]) {
            KnowledgeEntry::updateOrCreate(['title' => $title], ['category' => $category, 'body' => $body, 'is_active' => true]);
        }
    }
}
