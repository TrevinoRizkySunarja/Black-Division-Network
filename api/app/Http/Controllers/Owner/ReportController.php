<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Models\Report;
use App\Services\Reports\ReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReportController extends Controller
{
    public function __construct(private readonly ReportService $reports) {}

    public function index(Request $request): JsonResponse
    {
        $page = Report::latest('date')->paginate(30);
        $page->setCollection($this->reports->visibleTo($request->user(), $page->getCollection()));

        return response()->json($page);
    }

    public function show(Request $request, string $date): JsonResponse
    {
        abort_unless(preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) === 1, 404);
        $report = Report::whereDate('date', $date)->firstOrFail();

        return response()->json(['data' => $this->reports->visibleTo($request->user(), collect([$report]))->first()]);
    }

    /** Director and owner only, and they see every part. */
    public function generate(): JsonResponse
    {
        return response()->json(['data' => $this->reports->generate($this->reports->today())]);
    }
}
