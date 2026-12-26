<?php

namespace Database\Seeders;

use App\Models\BoardItem;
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
            KnowledgeEntry::updateOrCreate(['title' => $title, 'department' => null], ['category' => $category, 'body' => $body, 'is_active' => true]);
        }

        $this->board(User::where('email', 'owner@example.test')->value('id'));
    }

    /** Made-up examples, and they say so. One that was changed, moved or deleted stays as it is. */
    private function board(int $by): void
    {
        $items = [
            ['ads', 'note', 'idea', 'Voorbeeld: herfstactie voor Fietsenmaker De Ketting', "Verzonnen bedrijf. Twee invalshoeken: 'klaar terwijl je wacht' en 'zonder afspraak'. Eerst het bewijs per belofte opvragen."],
            ['ads', 'note', 'busy', 'Voorbeeld: testplan voor twee advertenties', 'Eén verschil per test: alleen de kop. Stoppen na 14 dagen of 30 bestellingen per versie.'],
            ['ads', 'link', 'done', 'Regels voor reclame (Ondernemersplein)', null, 'https://ondernemersplein.overheid.nl/wetten-en-regels/regels-voor-reclame/'],
            ['books', 'note', 'busy', 'Voorbeeld: flaptekst voor "De stille haven"', 'Verzonnen roman van een verzonnen schrijver. Versie 2 mist nog de pagina bij de belofte over de afloop.'],
            ['books', 'note', 'idea', 'Voorbeeld: zeven trefwoorden kiezen', 'Eerst kijken waar vergelijkbare boeken staan, dan pas woorden kiezen.'],
            ['chatbots', 'note', 'idea', 'Voorbeeld: kennisbank voor Bakkerij Morgenrood', 'Verzonnen bedrijf. Nodig: openingstijden, bestellen van taarten en wat er bij allergieën gezegd mag worden.'],
            ['data', 'note', 'done', 'Voorbeeld: vragenlijst voor een eerste gesprek', 'Welke beslissing hangt van de cijfers af? Wie levert de export aan, en hoe vaak?'],
            ['trading', 'note', 'idea', 'Voorbeeld: vraag voor het lab', 'Papier, geen echt geld, geen advies. Zou een kostendrempel voor Entry het aantal trades omlaag brengen?'],
        ];
        $places = [];
        foreach ($items as $item) {
            [$department, $kind, $status, $title, $body] = $item;
            $position = $places["{$department}.{$status}"] = ($places["{$department}.{$status}"] ?? -1) + 1;
            BoardItem::withTrashed()->firstOrCreate(['department' => $department, 'title' => $title],
                ['kind' => $kind, 'status' => $status, 'body' => $body, 'url' => $item[5] ?? null, 'position' => $position, 'created_by' => $by]);
        }
    }
}
