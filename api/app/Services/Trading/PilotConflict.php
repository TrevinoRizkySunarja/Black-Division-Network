<?php

namespace App\Services\Trading;

use Illuminate\Http\JsonResponse;
use RuntimeException;

/** The pilot or a job has moved on: a late report, or a second decision. Nothing was changed. */
class PilotConflict extends RuntimeException
{
    public function render(): JsonResponse
    {
        return response()->json(['message' => $this->getMessage()], 409);
    }
}
