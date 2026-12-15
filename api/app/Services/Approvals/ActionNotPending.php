<?php

namespace App\Services\Approvals;

use Illuminate\Http\JsonResponse;
use RuntimeException;

class ActionNotPending extends RuntimeException
{
    public function render(): JsonResponse
    {
        return response()->json(['message' => 'This action was already handled.'], 409);
    }
}
