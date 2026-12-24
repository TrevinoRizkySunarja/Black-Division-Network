<?php

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use App\Models\DocumentVersion;
use App\Services\Documents\ProposalPdf;
use App\Services\Documents\Proposals;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/** What a client sees behind their secret link. The token travels in a header, never in a URL or a log. */
class DocumentController extends Controller
{
    public function __construct(private readonly Proposals $proposals) {}

    public function show(Request $request): JsonResponse
    {
        if (! $version = $this->version($request)) {
            return $this->gone();
        }
        if ($version->state === 'superseded') {
            return $this->answer(['data' => ['status' => 'superseded']]);
        }
        $version->assertIntact();

        return $this->answer(['data' => [
            'status' => $version->document->status,
            'content' => $version->content,
            'sha256' => $version->sha256,
            'agreed' => $version->acceptance?->only(['name', 'accepted_at']),
            'kickoff' => $version->document->kickoff(),
        ]]);
    }

    public function pdf(Request $request, ProposalPdf $pdf): Response|JsonResponse
    {
        $version = $this->version($request);
        $bytes = $version && $version->state === 'frozen' ? $pdf->read($version) : null;
        if ($bytes === null) {
            return $this->gone();
        }

        return response($bytes, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="voorstel-'.substr($version->document->uuid, 0, 8).'.pdf"',
            'Cache-Control' => 'no-store, private',
            'X-Robots-Tag' => 'noindex',
        ]);
    }

    public function agree(Request $request): JsonResponse
    {
        if (! $version = $this->version($request)) {
            return $this->gone();
        }
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'company' => ['required', 'string', 'max:160'],
            'sha256' => ['required', 'string', 'size:64'],
            'confirm' => ['accepted'],
        ]);
        $acceptance = $this->proposals->agree($version, $data, $request->ip(), $request->userAgent());

        return $this->answer(['data' => $acceptance->only(['name', 'company', 'accepted_at'])]);
    }

    private function version(Request $request): ?DocumentVersion
    {
        return $this->proposals->open((string) $request->header('X-Document-Token'));
    }

    private function gone(): JsonResponse
    {
        return $this->answer(['message' => 'Deze link werkt niet (meer).'], 404);
    }

    private function answer(array $body, int $status = 200): JsonResponse
    {
        return response()->json($body, $status, ['Cache-Control' => 'no-store, private', 'X-Robots-Tag' => 'noindex']);
    }
}
