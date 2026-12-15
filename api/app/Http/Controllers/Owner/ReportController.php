<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Models\Report;
use App\Services\Reports\ReportService;
use Illuminate\Http\JsonResponse;

class ReportController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(Report::latest('date')->paginate(30));
    }

    public function show(string $date): JsonResponse
    {
        abort_unless(preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) === 1, 404);

        return response()->json(['data' => Report::whereDate('date', $date)->firstOrFail()]);
    }

    public function generate(ReportService $reports): JsonResponse
    {
        return response()->json(['data' => $reports->generate($reports->today())]);
    }
}
