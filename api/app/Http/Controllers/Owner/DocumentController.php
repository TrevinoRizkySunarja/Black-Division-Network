<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Http\Requests\ProposalRequest;
use App\Models\Client;
use App\Models\Document;
use App\Services\Documents\ProposalPdf;
use App\Services\Documents\Proposals;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class DocumentController extends Controller
{
    public function __construct(private readonly Proposals $proposals) {}

    public function index(): JsonResponse
    {
        $page = Document::with(['client:id,company,contact_name', 'currentVersion.acceptance'])->latest('id')->paginate(20);
        $page->getCollection()->transform(fn (Document $d) => $this->present($d));

        return response()->json($page);
    }

    public function show(Request $request, Document $document): JsonResponse
    {
        return response()->json(['data' => $this->present($document) + [
            'content' => $document->currentVersion->content,
            // Why a price differs is between director and owner.
            'log' => $document->log()->when(! $request->user()->can('send-documents'), fn ($q) => $q->where('type', '!=', 'price.changed'))->latest('id')->limit(50)->get(['type', 'summary', 'created_at']),
        ]]);
    }

    public function pdf(Document $document, ProposalPdf $pdf): Response
    {
        $bytes = $pdf->read($document->currentVersion) ?? abort(404, 'Dit voorstel is nog een concept.');

        return response($bytes, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="voorstel-'.substr($document->uuid, 0, 8).'.pdf"',
            'Cache-Control' => 'no-store, private',
            'X-Robots-Tag' => 'noindex',
        ]);
    }

    public function store(ProposalRequest $request, Client $client): JsonResponse
    {
        return response()->json(['data' => $this->present($this->proposals->draft($client, $request->validated(), $request->user()))], 201);
    }

    public function revise(ProposalRequest $request, Document $document): JsonResponse
    {
        return response()->json(['data' => $this->present($this->proposals->revise($document, $request->validated(), $request->user()))], 201);
    }

    /** The token is in this answer only: the owner shares the link, and the database keeps just the hash. */
    public function send(Request $request, Document $document): JsonResponse
    {
        return $this->link($this->proposals->send($document, $request->user()));
    }

    public function relink(Request $request, Document $document): JsonResponse
    {
        return $this->link($this->proposals->relink($document, $request->user()));
    }

    private function link(string $token): JsonResponse
    {
        $url = rtrim((string) config('blackdivision.site_url'), '/')."/d#{$token}";

        return response()->json(['data' => ['token' => $token, 'url' => $url]])->header('Cache-Control', 'no-store');
    }

    public function withdraw(Request $request, Document $document): JsonResponse
    {
        $this->proposals->withdraw($document, $request->user());

        return response()->json(['data' => $this->present($document->fresh())]);
    }

    public function kickoff(Request $request, Document $document): JsonResponse
    {
        $data = $request->validate([
            'at' => ['required', 'date_format:Y-m-d\TH:i:sP,Y-m-d\TH:i:s.v\Z', 'after:now', 'before:+1 year'],
            'minutes' => ['required', 'integer', 'min:10', 'max:240'],
        ]);
        $this->proposals->planKickoff($document, CarbonImmutable::parse($data['at']), $data['minutes'], $request->user());

        return response()->json(['data' => $this->present($document->fresh())]);
    }

    private function present(Document $document): array
    {
        $version = $document->currentVersion;

        return [
            'uuid' => $document->uuid,
            'kind' => $document->kind,
            'status' => $document->status,
            'client' => $document->client->only(['id', 'company', 'contact_name']),
            'version' => $version->number,
            'totals' => $version->content['totals'],
            'valid_until' => $version->valid_until->toDateString(),
            'agreed' => $version->acceptance?->only(['name', 'company', 'accepted_at']),
            'kickoff' => $document->kickoff(),
            'created_at' => $document->created_at,
        ];
    }
}
