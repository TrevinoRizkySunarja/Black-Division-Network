<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Models\Department;
use App\Models\DepartmentAccess;
use App\Models\User;
use App\Services\Departments\Access;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Who may do what in a department. Owner and director only; they lead everywhere themselves. */
class AccessController extends Controller
{
    public function index(Department $department): JsonResponse
    {
        $levels = DepartmentAccess::where('department', $department->key)->pluck('level', 'user_id');

        return response()->json(['data' => User::orderBy('name')->orderBy('id')->get()
            ->map(fn (User $user) => $this->present($user, $levels[$user->id] ?? null))->all()]);
    }

    public function update(Request $request, Department $department, User $user): JsonResponse
    {
        $data = $request->validate(['level' => ['present', 'nullable', 'string', Rule::in(Access::LEVELS)]]);
        if (Access::isFixed($user)) {
            throw ValidationException::withMessages(['level' => 'Eigenaar en directie leiden elke afdeling. Dat hoort bij hun rol.']);
        }
        Access::give($user, $department->key, $data['level'], $request->user());

        return response()->json(['data' => $this->present($user, $data['level'])]);
    }

    private function present(User $user, ?string $level): array
    {
        $fixed = Access::isFixed($user);

        return [
            'user_id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role,
            'level' => $fixed ? 'lead' : $level,
            'fixed' => $fixed,
        ];
    }
}
