<?php

namespace App\Http\Controllers\Service;

use App\Http\Controllers\Controller;
use App\Models\KnowledgeEntry;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class KnowledgeController extends Controller
{
    /**
     * ?audience=public is what the website chatbot reads: faq, pricing and policy only, never internal SOPs,
     * brand voice or contracts. Without it, internal agents get every active entry. Any other or empty
     * audience is rejected, so a typo cannot fall back to the full base.
     */
    public function index(Request $request): JsonResponse
    {
        $request->validate(['audience' => ['sometimes', 'required', 'in:public']]);

        return response()->json([
            'data' => KnowledgeEntry::where('is_active', true)
                ->when($request->query('audience') === 'public', fn ($q) => $q->whereIn('category', KnowledgeEntry::PUBLIC_CATEGORIES))
                ->orderBy('id')
                ->get(['id', 'title', 'body', 'category']),
        ]);
    }
}
