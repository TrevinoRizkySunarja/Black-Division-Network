<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Models\Action;
use App\Services\Approvals\ActionExecutor;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ActionController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $request->validate(['status' => ['nullable', Rule::in(['pending', 'approved', 'rejected', 'done'])]]);

        return response()->json(
            Action::query()
                ->when($request->query('status'), fn ($q, $status) => $q->where('status', $status))
                ->latest('id')
                ->paginate(20)
        );
    }

    public function approve(Request $request, Action $action, ActionExecutor $executor): JsonResponse
    {
        $data = $request->validate([
            'text' => ['nullable', 'string', 'max:5000'],
            'title' => ['nullable', 'string', 'max:200'],
        ]);

        return response()->json(['data' => $executor->approve($action, $request->user(), $data['text'] ?? null, $data['title'] ?? null)]);
    }

    public function reject(Request $request, Action $action, ActionExecutor $executor): JsonResponse
    {
        $data = $request->validate(['reason' => ['required', 'string', 'max:255']]);

        return response()->json(['data' => $executor->reject($action, $request->user(), $data['reason'])]);
    }
}
