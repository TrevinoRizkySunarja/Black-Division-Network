<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Models\AgentEvent;
use App\Services\Departments\Access;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class EventController extends Controller
{
    /** The activity feed, without the events of departments this person has no level at. */
    public function index(Request $request): JsonResponse
    {
        return response()->json(Access::onlyVisible(AgentEvent::query(), $request->user())->latest('id')->paginate(50));
    }
}
