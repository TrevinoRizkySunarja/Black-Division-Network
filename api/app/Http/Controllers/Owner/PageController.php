<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Http\Requests\SiteTextRequest;
use App\Models\Department;
use App\Services\Departments\SiteText;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** The website text of a department: edit saves the draft, lead publishes it or goes back to the built-in text. */
class PageController extends Controller
{
    public function __construct(private readonly SiteText $texts) {}

    public function show(Department $department): JsonResponse
    {
        return response()->json($this->texts->read($department));
    }

    public function update(SiteTextRequest $request, Department $department): JsonResponse
    {
        return response()->json($this->texts->save($department, $request->text(), $this->seen($request), $request->user()));
    }

    public function publish(Request $request, Department $department): JsonResponse
    {
        return response()->json($this->texts->publish($department, $this->seen($request), $request->user()));
    }

    public function revert(Request $request, Department $department): JsonResponse
    {
        return response()->json($this->texts->revert($department, $this->seen($request), $request->user()));
    }

    /** The version the person had on the screen; without one there is no check. */
    private function seen(Request $request): ?int
    {
        $version = $request->validate(['version' => ['sometimes', 'required', 'integer', 'min:0']])['version'] ?? null;

        return $version === null ? null : (int) $version;
    }
}
