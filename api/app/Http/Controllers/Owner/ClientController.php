<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Models\Client;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ClientController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(Client::withCount('documents')->orderBy('company')->paginate(500));
    }

    public function store(Request $request): JsonResponse
    {
        return response()->json(['data' => Client::create($this->valid($request))], 201);
    }

    public function update(Request $request, Client $client): JsonResponse
    {
        $client->update($this->valid($request));

        return response()->json(['data' => $client]);
    }

    private function valid(Request $request): array
    {
        return $request->validate([
            'company' => ['required', 'string', 'max:160'],
            'contact_name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:190'],
            'address' => ['nullable', 'string', 'max:160'],
            'postcode' => ['nullable', 'string', 'max:12'],
            'city' => ['nullable', 'string', 'max:80'],
            'kvk' => ['nullable', 'digits:8'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);
    }
}
