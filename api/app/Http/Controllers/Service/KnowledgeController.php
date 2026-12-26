<?php

namespace App\Http\Controllers\Service;

use App\Http\Controllers\Controller;
use App\Models\Department;
use App\Models\KnowledgeEntry;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class KnowledgeController extends Controller
{
    /**
     * ?audience=public is what the website chatbot reads: general faq, pricing and policy only, never internal SOPs,
     * brand voice or contracts, and never knowledge of a department. ?department=ads is for the team of ads: the same
     * general entries plus everything ads wrote down itself. A team's text goes to the model provider, so a general
     * contract or SOP only goes along when somebody puts it with the department. Without either: every active general entry. The two together, or an
     * unknown or empty value, are refused, so a typo cannot open more than was meant.
     */
    public function index(Request $request): JsonResponse
    {
        $request->validate([
            'audience' => ['sometimes', 'required', 'in:public', 'prohibits:department'],
            'department' => ['sometimes', 'required', 'string', function (string $attribute, mixed $value, Closure $fail) {
                if (Department::where('key', $value)->doesntExist()) {
                    $fail('This department does not exist.');
                }
            }],
        ]);
        $department = $request->query('department');

        return response()->json([
            'data' => KnowledgeEntry::where('is_active', true)
                ->where(fn ($q) => $q
                    ->where(fn ($q) => $q->whereNull('department')->when(
                        $department || $request->query('audience') === 'public',
                        fn ($q) => $q->whereIn('category', KnowledgeEntry::PUBLIC_CATEGORIES),
                    ))
                    ->when($department, fn ($q) => $q->orWhere('department', $department)))
                ->orderBy('id')
                ->get(['id', 'title', 'body', 'category']),
        ]);
    }
}
