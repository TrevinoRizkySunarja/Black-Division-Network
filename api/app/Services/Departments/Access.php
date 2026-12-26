<?php

namespace App\Services\Departments;

use App\Models\Agent;
use App\Models\AgentEvent;
use App\Models\Department;
use App\Models\DepartmentAccess;
use App\Models\TeamRun;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * The one place that decides what a person may do inside a department. The routes ask through the Gates
 * view-department, edit-department and lead-department (AppServiceProvider); lists go through onlyVisible().
 *
 * Nothing is cached: a level that is taken away is gone at the next request.
 */
class Access
{
    /** From least to most; every level includes the ones before it. */
    public const LEVELS = ['view', 'edit', 'lead'];

    /** These roles lead everywhere, always, and hand out the levels. */
    public const FIXED_ROLES = ['director', 'owner'];

    public static function isFixed(User $user): bool
    {
        return in_array($user->role, self::FIXED_ROLES, true);
    }

    /** @return array<string, string> department key => level, only departments that exist and have a level */
    public static function levels(User $user): array
    {
        $keys = Department::orderBy('sort')->orderBy('id')->pluck('key');
        if (self::isFixed($user)) {
            return $keys->mapWithKeys(fn (string $key) => [$key => 'lead'])->all();
        }
        $given = DepartmentAccess::where('user_id', $user->id)->whereIn('level', self::LEVELS)->pluck('level', 'department');

        return $keys->filter(fn (string $key) => isset($given[$key]))->mapWithKeys(fn (string $key) => [$key => $given[$key]])->all();
    }

    public static function level(User $user, ?string $department): ?string
    {
        // Also for what is left of a department that was archived: the history stays with owner and director.
        return self::isFixed($user) ? 'lead' : (self::levels($user)[$department ?? ''] ?? null);
    }

    /** May this person do what needs $needed at the department of $subject? */
    public static function reaches(User $user, string $needed, Department|Agent|TeamRun|string|null $subject): bool
    {
        $level = self::level($user, match (true) {
            $subject instanceof Department => $subject->key,
            $subject instanceof Agent => $subject->department?->key,
            $subject instanceof TeamRun => $subject->department,
            default => $subject,
        });

        return $level !== null && array_search($level, self::LEVELS, true) >= array_search($needed, self::LEVELS, true);
    }

    public static function seesEverything(User $user): bool
    {
        return self::isFixed($user) || (($levels = self::levels($user)) !== [] && count($levels) === Department::count());
    }

    /** Leaves the rows of locked departments out. Rows without a department are about the whole company and stay. */
    public static function onlyVisible(Builder $query, User $user, string $column = 'department'): Builder
    {
        return self::isFixed($user) ? $query
            : $query->where(fn (Builder $q) => $q->whereNull($column)->orWhereIn($column, array_keys(self::levels($user))));
    }

    /** Gives, changes or (null) takes away a level. False when it already was like that. */
    public static function give(User $to, string $department, ?string $level, User $by): bool
    {
        return DB::transaction(function () use ($to, $department, $level, $by) {
            $row = DepartmentAccess::where(['user_id' => $to->id, 'department' => $department])->lockForUpdate()->first();
            $before = $row?->level;
            if ($before === $level) {
                return false;
            }
            $level === null ? $row->delete()
                : DepartmentAccess::updateOrCreate(['user_id' => $to->id, 'department' => $department], ['level' => $level]);

            AgentEvent::record('owner', 'access.changed',
                self::name($department).": toegang van gebruiker #{$to->id} ".($before ?? 'geen').' -> '.($level ?? 'geen'),
                ['department' => $department, 'user_id' => $by->id, 'for_user_id' => $to->id, 'from' => $before, 'to' => $level]);

            return true;
        });
    }

    public static function name(string $department): string
    {
        return Department::withoutGlobalScope('archived')->where('key', $department)->value('name') ?? $department;
    }
}
