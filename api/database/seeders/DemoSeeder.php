<?php

namespace Database\Seeders;

use App\Models\KnowledgeEntry;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

/**
 * Black Division's own knowledge base, used by the chatbot on its own website.
 * Local-only owner credentials: owner@example.test / password (change before going live).
 * Review these texts: the bot only answers with what is written here.
 */
class DemoSeeder extends Seeder
{
    public function run(): void
    {
        User::updateOrCreate(
            ['email' => 'owner@example.test'],
            ['name' => 'Demo Owner', 'password' => Hash::make('password'), 'role' => 'owner'],
        );

        // Your own local login, from api/.env (never in the repo). DatabaseSeeder skips this seeder in production.
        ['email' => $email, 'password' => $password] = config('blackdivision.local_owner');
        if ($email && $password && ! app()->isProduction()) {
            User::updateOrCreate(['email' => $email], ['name' => 'Eigenaar', 'password' => Hash::make($password), 'role' => 'owner']);
        }

        $entries = [
            ['faq', 'Wat doet Black Division', 'Black Division bouwt en beheert AI-klantenservice voor kleine bedrijven. Een team van drie AI-agents beantwoordt vragen in de chat op je website, vat het contactformulier samen en zet antwoorden klaar die jij goedkeurt.'],
            ['faq', 'Hoe werkt de chatbot', 'De chatbot antwoordt alleen met informatie uit jouw eigen kennisbank, zoals je prijzen, openingstijden en voorwaarden. Weet de chatbot iets niet zeker, dan neemt een medewerker het gesprek over.'],
            ['faq', 'Goedkeuring van antwoorden', 'Er gaat geen e-mail naar een klant zonder dat jij of je team het antwoord hebt goedgekeurd. Goedkeuren kan in het portaal of in de app op je telefoon.'],
            ['faq', 'Ochtendrapport', 'Elke ochtend krijg je een rapport van één pagina met wat er de afgelopen nacht is binnengekomen en wat er nog op jouw goedkeuring wacht.'],
            ['faq', 'Rollen in het team', 'Je kunt teamleden toevoegen met een rol: kijker, manager, directie of eigenaar. Alleen managers en hoger mogen antwoorden goedkeuren.'],
            ['pricing', 'Prijzen', 'De inrichting kost eenmalig € 250 tot € 500 en het abonnement kost € 49 tot € 99 per maand. Deze prijzen zijn indicatief en inclusief btw: na een gratis kennismaking krijg je een vaste prijs voor de inrichting en een vast bedrag per maand.'],
            ['policy', 'Privacy', 'Gegevens uit de chat en het contactformulier gebruiken we alleen om je vraag te beantwoorden. We verwijderen ze na 90 dagen.'],
            ['brand_voice', 'Toon', 'We schrijven kort, zakelijk en eerlijk. We beloven nooit iets wat niet in de kennisbank staat.'],
            ['sop', 'Contact', 'Stel je vraag in de chat of vul het contactformulier in. We reageren binnen 1 werkdag per e-mail.'],
        ];

        foreach ($entries as [$category, $title, $body]) {
            KnowledgeEntry::updateOrCreate(['title' => $title], ['category' => $category, 'body' => $body, 'is_active' => true]);
        }
    }
}
