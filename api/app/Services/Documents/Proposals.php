<?php

namespace App\Services\Documents;

use App\Models\Client;
use App\Models\Document;
use App\Models\DocumentAcceptance;
use App\Models\DocumentLink;
use App\Models\DocumentVersion;
use App\Models\PriceItem;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * The life of a proposal: draft -> sent -> agreed, or withdrawn.
 *
 * Every step is one conditional UPDATE on the document's status inside a transaction, so two people (or two
 * taps) can never both win. Sending freezes the content; a change afterwards is a new version.
 */
class Proposals
{
    public const LINK_DAYS = 30;

    public function __construct(private readonly ProposalPdf $pdf) {}

    /** @param  array{items: list<array>, intro?: ?string, valid_days: int}  $input */
    public function draft(Client $client, array $input, User $by): Document
    {
        return DB::transaction(function () use ($client, $input, $by) {
            $document = Document::create(['uuid' => (string) Str::uuid(), 'client_id' => $client->id, 'kind' => 'proposal', 'status' => 'draft']);
            $this->write($document, 1, $input, $by);
            $this->log($document, 'drafted', "Voorstel voor {$client->company} opgesteld", $by);

            return $document->fresh(['client', 'currentVersion']);
        });
    }

    /** Freezes the content and makes the link. The token is returned once and stored only as a hash. */
    public function send(Document $document, User $by): string
    {
        return DB::transaction(function () use ($document, $by) {
            $this->move($document, ['draft'], 'sent', 'Dit voorstel is al verstuurd of ingetrokken.');
            $version = $document->currentVersion()->firstOrFail();
            $version->assertIntact();
            if ($version->openUntil()->isPast()) {
                throw new DocumentConflict('De einddatum van dit concept is voorbij. Maak een nieuwe versie.');
            }
            $version->update(['state' => 'frozen', 'frozen_at' => now()] + $this->pdf->store($version, $document->uuid));

            $token = $this->link($version);
            $this->log($document, 'sent', "Versie {$version->number} vastgezet en klaar om te delen", $by);

            return $token;
        });
    }

    /** The owner lost the link: a new one for the same content. The old link stops working at once. */
    public function relink(Document $document, User $by): string
    {
        return DB::transaction(function () use ($document, $by) {
            // Takes the row lock, so two taps cannot both hand out a working link.
            if (Document::whereKey($document->id)->whereIn('status', ['sent', 'agreed'])->update(['updated_at' => now()]) !== 1) {
                throw new DocumentConflict('Alleen een voorstel dat bij de klant ligt heeft een link.');
            }
            $version = $document->refresh()->currentVersion()->firstOrFail();
            $token = $this->link($version);
            $this->log($document, 'relinked', 'Nieuwe link gemaakt; de oude werkt niet meer', $by);

            return $token;
        });
    }

    /** One link per version: writing a new token replaces the old one. */
    private function link(DocumentVersion $version): string
    {
        $token = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
        DocumentLink::updateOrCreate(['version_id' => $version->id], [
            'token_hash' => hash('sha256', $token), 'expires_at' => now()->addDays(self::LINK_DAYS)->max($version->openUntil()), 'revoked_at' => null,
        ]);

        return $token;
    }

    /** @param  array{items: list<array>, intro?: ?string, valid_days: int}  $input */
    public function revise(Document $document, array $input, User $by): Document
    {
        return DB::transaction(function () use ($document, $input, $by) {
            $this->move($document, ['draft', 'sent', 'withdrawn'], 'draft', 'Een voorstel met akkoord verandert niet meer. Maak een nieuw voorstel.');
            $old = $document->currentVersion()->firstOrFail();
            $old->update(['state' => 'superseded']);
            $this->write($document, $old->number + 1, $input, $by);
            $this->log($document, 'revised', 'Versie '.($old->number + 1).' gemaakt', $by);

            return $document->fresh(['client', 'currentVersion']);
        });
    }

    public function withdraw(Document $document, User $by): void
    {
        DB::transaction(function () use ($document, $by) {
            $this->move($document, ['draft', 'sent'], 'withdrawn', 'Dit voorstel kan niet meer worden ingetrokken.');
            DocumentLink::whereIn('version_id', $document->versions()->select('id'))->whereNull('revoked_at')->update(['revoked_at' => now()]);
            $this->log($document, 'withdrawn', 'Voorstel ingetrokken', $by);
        });
    }

    /** The version behind a token, or null for every link that does not work: unknown, expired or withdrawn. */
    public function open(string $token): ?DocumentVersion
    {
        if (strlen($token) < 40 || strlen($token) > 100) {
            return null;
        }

        return DocumentLink::with('version.document', 'version.acceptance')
            ->where('token_hash', hash('sha256', $token))
            ->whereNull('revoked_at')
            // After an agreement the client keeps access to what they agreed to.
            ->where(fn ($q) => $q->where('expires_at', '>', now())->orWhereHas('version.acceptance'))
            ->first()?->version;
    }

    /** @param  array{name: string, company: string, sha256: string}  $input */
    public function agree(DocumentVersion $version, array $input, ?string $ip, ?string $agent): DocumentAcceptance
    {
        return DB::transaction(function () use ($version, $input, $ip, $agent) {
            // A second tap, or a second device, gets the first agreement back.
            if ($first = DocumentAcceptance::firstWhere('version_id', $version->id)) {
                return $first;
            }
            $version = DocumentVersion::findOrFail($version->id);
            $version->assertIntact();
            if ($version->state !== 'frozen') {
                throw new DocumentConflict('Er is een nieuwere versie van dit voorstel.', 410);
            }
            if ($version->openUntil()->isPast()) {
                throw new DocumentConflict('Dit voorstel is verlopen. Vraag een nieuw voorstel aan.', 410);
            }
            if (! hash_equals($version->sha256, $input['sha256'])) {
                throw new DocumentConflict('Het voorstel is veranderd. Laad de pagina opnieuw.');
            }

            $document = $version->document;
            if (Document::whereKey($document->id)->where('status', 'sent')->update(['status' => 'agreed', 'updated_at' => now()]) !== 1) {
                return DocumentAcceptance::firstWhere('version_id', $version->id) ?? throw new DocumentConflict('Dit voorstel staat niet meer open.', 410);
            }
            $acceptance = DocumentAcceptance::create([
                'version_id' => $version->id, 'sha256' => $version->sha256, 'name' => $input['name'], 'company' => $input['company'],
                'accepted_at' => now(), 'ip' => $ip, 'user_agent' => mb_substr((string) $agent, 0, 255),
            ]);
            $this->log($document, 'agreed', "Akkoord van {$input['name']} op versie {$version->number}");

            return $acceptance;
        });
    }

    /** Plans (or moves) the first meeting. Only after an agreement; both sides see it on their page. */
    public function planKickoff(Document $document, CarbonInterface $at, int $minutes, User $by): void
    {
        DB::transaction(function () use ($document, $at, $minutes, $by) {
            $values = ['kickoff_at' => $at->utc(), 'kickoff_minutes' => $minutes, 'updated_at' => now()];
            if (Document::whereKey($document->id)->where('status', 'agreed')->update($values) !== 1) {
                throw new DocumentConflict('Een kickoff plan je pas na het akkoord.');
            }
            $this->log($document, 'kickoff', 'Kickoff op '.$at->tz(config('blackdivision.timezone'))->format('d-m-Y H:i'), $by);
        });
    }

    private function move(Document $document, array $from, string $to, string $refusal): void
    {
        if (Document::whereKey($document->id)->whereIn('status', $from)->update(['status' => $to, 'updated_at' => now()]) !== 1) {
            throw new DocumentConflict($refusal);
        }
        $document->refresh();
    }

    private function write(Document $document, int $number, array $input, User $by): void
    {
        $book = PriceItem::where('is_active', true)->get()->keyBy('key');
        $lines = [];
        foreach ($input['items'] as $item) {
            $price = $book[$item['key']];
            $cents = $item['cents'] ?? $price->cents;
            $lines[] = ['key' => $price->key, 'name' => $price->name, 'unit' => $price->unit, 'quantity' => $item['quantity'] ?? 1, 'cents' => $cents, 'vat_bp' => $price->vat_bp];
            if ($cents !== $price->cents) {
                // Only for the owner's own trail; the client never sees this reason.
                $this->log($document, 'price.changed', mb_substr("{$price->name}: ".Money::euro($price->cents).' werd '.Money::euro($cents).". Reden: {$item['reason']}", 0, 255), $by);
            }
        }
        $of = fn (string $unit) => Money::totals(array_values(array_filter($lines, fn ($l) => $l['unit'] === $unit)));
        $validUntil = now(config('blackdivision.timezone'))->addDays($input['valid_days'])->toDateString();
        $content = [
            'supplier' => config('blackdivision.business_name'),
            'client' => $document->client->only(['company', 'contact_name']),
            'intro' => $input['intro'] ?? null,
            'lines' => $lines,
            'totals' => ['once' => $of('once'), 'month' => $of('month')],
            'valid_until' => $validUntil,
        ];
        $version = DocumentVersion::create([
            'document_id' => $document->id, 'number' => $number, 'state' => 'draft', 'content' => $content,
            'sha256' => DocumentVersion::fingerprint($content), 'valid_until' => $validUntil,
        ]);
        $document->update(['current_version_id' => $version->id]);
    }

    private function log(Document $document, string $type, string $summary, ?User $by = null): void
    {
        $document->log()->create(['type' => $type, 'summary' => $summary, 'user_id' => $by?->id]);
    }
}
