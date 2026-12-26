<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Models\AgentEvent;
use App\Models\Department;
use App\Models\DepartmentAccess;
use App\Models\User;
use App\Services\Departments\Access;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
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
            'departments' => ['sometimes', 'array', function (string $attribute, mixed $value, Closure $fail) {
                if (array_diff(array_keys((array) $value), Department::pluck('key')->all()) !== []) {
                    $fail('Een van deze afdelingen bestaat niet.');
                }
            }],
            'departments.*' => ['required', Rule::in(Access::LEVELS)],
        ]);

        $user = DB::transaction(function () use ($data, $request) {
            $user = User::create(Arr::except($data, 'departments'));
            AgentEvent::record('owner', 'user.created', "{$user->email} added as {$user->role}", ['user_id' => $user->id]);
            // Owner and director lead everywhere, so there is nothing to store for them.
            foreach (Access::isFixed($user) ? [] : $data['departments'] ?? [] as $department => $level) {
                Access::give($user, $department, $level, $request->user());
            }

            return $user;
        });

        return response()->json(['data' => $user->only(['id', 'name', 'email', 'role'])], 201);
    }

    /** Removing someone also revokes their phone tokens and portal sessions. */
    public function destroy(Request $request, User $user): Response
    {
        if ($user->is($request->user())) {
            throw ValidationException::withMessages(['user' => 'You cannot remove yourself.']);
        }
        if ($user->role === 'owner' && User::where('role', 'owner')->count() === 1) {
            throw ValidationException::withMessages(['user' => 'There must always be at least one owner.']);
        }

        $user->tokens()->delete();
        DB::table('sessions')->where('user_id', $user->id)->delete();
        $email = $user->email;
        $user->delete();
        AgentEvent::record('owner', 'user.removed', "{$email} removed", null);

        return response()->noContent();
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
        $wasFixed = Access::isFixed($user);
        $user->update($data);
        if ($before !== $user->role) {
            if ($wasFixed || Access::isFixed($user)) {
                // Owner and director lead by role. Old levels must not come back unseen when that role ends.
                DepartmentAccess::where('user_id', $user->id)->delete();
            }
            AgentEvent::record('owner', 'user.role_changed', "{$user->email}: {$before} -> {$user->role}", ['user_id' => $user->id]);
        }

        return response()->json(['data' => $user->only(['id', 'name', 'email', 'role'])]);
    }
}
