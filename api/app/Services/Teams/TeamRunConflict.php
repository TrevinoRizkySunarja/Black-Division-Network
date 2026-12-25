<?php

namespace App\Services\Teams;

use Illuminate\Http\JsonResponse;
use RuntimeException;

/** The run has moved on: a second approval, or a late call about a run that already ended. */
class TeamRunConflict extends RuntimeException
{
    public function render(): JsonResponse
    {
        return response()->json(['message' => $this->getMessage()], 409);
    }
}
