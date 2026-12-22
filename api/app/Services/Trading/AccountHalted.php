<?php

namespace App\Services\Trading;

use Carbon\CarbonInterface;
use Illuminate\Contracts\Debug\ShouldntReport;
use Illuminate\Http\JsonResponse;
use RuntimeException;

/** Risk halted new entries (daily loss limit). Exits and stops keep running. */
class AccountHalted extends RuntimeException implements ShouldntReport
{
    public function __construct(public readonly CarbonInterface $until)
    {
        parent::__construct('The paper account is halted for new entries.');
    }

    public function render(): JsonResponse
    {
        return response()->json([
            'message' => 'The paper account is halted for new entries.',
            'halted_until' => $this->until->toJSON(),
        ], 422);
    }
}
