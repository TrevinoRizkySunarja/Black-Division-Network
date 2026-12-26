<?php

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use App\Models\Department;
use App\Services\Departments\SiteText;
use Illuminate\Http\JsonResponse;

/** The published site text of a department for every visitor, or null when the site keeps its own. Never a draft. */
class PageController extends Controller
{
    public function __invoke(Department $department, SiteText $texts): JsonResponse
    {
        return response()->json(['data' => $texts->published($department)])
            ->setPublic()->setMaxAge(60);
    }
}
