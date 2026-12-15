<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Http\Requests\KnowledgeRequest;
use App\Models\KnowledgeEntry;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;

class KnowledgeController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(KnowledgeEntry::orderBy('category')->orderBy('id')->paginate(100));
    }

    public function store(KnowledgeRequest $request): JsonResponse
    {
        return response()->json(['data' => KnowledgeEntry::create($request->validated())->fresh()], 201);
    }

    public function update(KnowledgeRequest $request, KnowledgeEntry $knowledge): JsonResponse
    {
        $knowledge->update($request->validated());

        return response()->json(['data' => $knowledge->fresh()]);
    }

    public function destroy(KnowledgeEntry $knowledge): Response
    {
        $knowledge->delete();

        return response()->noContent();
    }
}
