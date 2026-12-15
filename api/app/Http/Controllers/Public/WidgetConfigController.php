<?php

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

class WidgetConfigController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return response()->json([
            'business_name' => config('blackdivision.business_name'),
            'greeting' => config('blackdivision.greeting'),
            'primary_color' => config('blackdivision.primary_color'),
            'language' => config('blackdivision.language'),
        ]);
    }
}
