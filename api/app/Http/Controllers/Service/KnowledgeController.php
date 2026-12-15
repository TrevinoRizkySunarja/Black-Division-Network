<?php

namespace App\Http\Controllers\Service;

use App\Http\Controllers\Controller;
use App\Models\KnowledgeEntry;
use Illuminate\Http\JsonResponse;

class KnowledgeController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json([
            'data' => KnowledgeEntry::where('is_active', true)->orderBy('id')->get(['id', 'title', 'body', 'category']),
        ]);
    }
}
