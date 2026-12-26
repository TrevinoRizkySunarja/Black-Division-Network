<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Http\Requests\KnowledgeRequest;
use App\Models\AgentEvent;
use App\Models\KnowledgeEntry;
use App\Models\User;
use App\Services\Departments\Access;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/** General knowledge (no department) by role, the knowledge of a department by level. The two are never mixed in a list. */
class KnowledgeController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $department = $request->validate(['department' => ['nullable', 'string', 'max:40']])['department'] ?? null;
        if ($department !== null) {
            Gate::authorize('view-department', $department);
        }

        return response()->json(KnowledgeEntry::where('department', $department)->orderBy('category')->orderBy('id')
            ->paginate(100)->withQueryString());
    }

    public function store(KnowledgeRequest $request): JsonResponse
    {
        $entry = KnowledgeEntry::create($request->validated())->fresh();
        $this->event($entry, 'knowledge.added', 'toegevoegd', $request->user());

        return response()->json(['data' => $entry], 201);
    }

    public function update(KnowledgeRequest $request, KnowledgeEntry $knowledge): JsonResponse
    {
        $from = $knowledge->department;
        $knowledge->update($request->validated());
        if ($knowledge->wasChanged()) {
            $this->event($knowledge, 'knowledge.updated', 'aangepast', $request->user());
            if ($from !== $knowledge->department && $from !== null) {
                $this->event($knowledge, 'knowledge.moved', 'verplaatst', $request->user(), $from);
            }
        }

        return response()->json(['data' => $knowledge->fresh()]);
    }

    public function destroy(Request $request, KnowledgeEntry $knowledge): Response
    {
        $knowledge->department === null ? Gate::authorize('manage-knowledge') : Gate::authorize('edit-department', $knowledge->department);
        $knowledge->delete();
        $this->event($knowledge, 'knowledge.removed', 'verwijderd', $request->user());

        return response()->noContent();
    }

    private function event(KnowledgeEntry $entry, string $type, string $what, User $by, ?string $department = null): void
    {
        $department ??= $entry->department;
        AgentEvent::record('owner', $type, ($department === null ? 'Kennisbank' : Access::name($department).', kennis').": artikel #{$entry->id} {$what}",
            ['department' => $department, 'knowledge_id' => $entry->id, 'user_id' => $by->id]);
    }
}
