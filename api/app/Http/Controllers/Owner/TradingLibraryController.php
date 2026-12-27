<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Services\Trading\Library;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/** Learning material about trading, for people inside the company, and everybody's own progress. */
class TradingLibraryController extends Controller
{
    public function __construct(private readonly Library $library) {}

    public function show(Request $request, string $name): Response
    {
        $json = $this->library->read($name);
        abort_if($json === null, 404);

        $response = response($json, 200, ['Content-Type' => 'application/json', 'Cache-Control' => 'private, no-cache'])->setEtag(hash('xxh128', $json));
        $response->isNotModified($request);

        return $response;
    }

    public function progress(Request $request): JsonResponse
    {
        return response()->json(['done' => $this->library->done($request->user())]);
    }

    public function mark(Request $request, string $key): JsonResponse
    {
        $request->validate(['done' => ['required', 'boolean']]);
        abort_unless($this->library->hasAssignment($key), 404);
        $this->library->mark($request->user(), $key, $request->boolean('done'));

        return $this->progress($request);
    }
}
