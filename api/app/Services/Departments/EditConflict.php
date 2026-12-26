<?php

namespace App\Services\Departments;

use Illuminate\Http\JsonResponse;
use RuntimeException;

/** Somebody else saved while this person was still writing. Nothing was changed. */
class EditConflict extends RuntimeException
{
    public function __construct()
    {
        parent::__construct('Iemand anders heeft dit intussen opgeslagen. Haal de nieuwste versie op en probeer het opnieuw.');
    }

    public function render(): JsonResponse
    {
        return response()->json(['message' => $this->getMessage()], 409);
    }
}
