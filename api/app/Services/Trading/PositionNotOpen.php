<?php

namespace App\Services\Trading;

use Illuminate\Contracts\Debug\ShouldntReport;
use Illuminate\Http\JsonResponse;
use RuntimeException;

/** Expected after a reset or a double close in one tick: the engine reloads its state on the 409. */
class PositionNotOpen extends RuntimeException implements ShouldntReport
{
    public function render(): JsonResponse
    {
        return response()->json(['message' => 'This position is no longer open.'], 409);
    }
}
