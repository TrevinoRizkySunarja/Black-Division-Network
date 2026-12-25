<?php

namespace App\Http\Controllers\Service;

use App\Http\Controllers\Controller;
use App\Services\Trading\StrategyLab;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class LabController extends Controller
{
    public function __invoke(Request $request, StrategyLab $lab): JsonResponse
    {
        return response()->json(['data' => ['results' => $lab->replace($request->json()->all())]]);
    }
}
