<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Models\AgentEvent;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

/** Team members and their roles. Owner only (route middleware can:manage-users). */
class UserController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(['data' => User::orderBy('id')->get(['id', 'name', 'email', 'role', 'created_at'])]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:190', 'unique:users,email'],
            'password' => ['required', 'string', Password::min(12)->letters()->numbers()],
            'role' => ['required', Rule::in(User::ROLES)],
        ]);

        $user = User::create($data);
        AgentEvent::record('owner', 'user.created', "{$user->email} added as {$user->role}", ['user_id' => $user->id]);

        return response()->json(['data' => $user->only(['id', 'name', 'email', 'role'])], 201);
    }

    public function update(Request $request, User $user): JsonResponse
    {
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'role' => ['sometimes', Rule::in(User::ROLES)],
        ]);

        if (isset($data['role']) && $user->role === 'owner' && $data['role'] !== 'owner'
            && User::where('role', 'owner')->count() === 1) {
            throw ValidationException::withMessages(['role' => 'There must always be at least one owner.']);
        }

        $before = $user->role;
        $user->update($data);
        if ($before !== $user->role) {
            AgentEvent::record('owner', 'user.role_changed', "{$user->email}: {$before} -> {$user->role}", ['user_id' => $user->id]);
        }

        return response()->json(['data' => $user->only(['id', 'name', 'email', 'role'])]);
    }
}
