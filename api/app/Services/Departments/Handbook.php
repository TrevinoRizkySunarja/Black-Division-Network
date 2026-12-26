<?php

namespace App\Services\Departments;

use App\Models\AgentEvent;
use App\Models\Department;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/** How a department works, in markdown. It starts from resources/handbooks/<key>.md. */
class Handbook
{
    public const MAX = 20000;

    /** @return array{body: string, updated_at: ?string, updated_by: ?string}|null */
    public function read(Department $department): ?array
    {
        return $department->handbook === null ? null : [
            'body' => $department->handbook,
            'updated_at' => $this->stamp($department),
            'updated_by' => $department->handbookEditor?->name,
        ];
    }

    /**
     * @param  bool  $check  refuse the save when the handbook is not the one from $seen any more
     * @param  ?string  $seen  the updated_at the person started from; null when there was no handbook yet
     */
    public function write(Department $department, string $body, bool $check, ?string $seen, User $by): array
    {
        return DB::transaction(function () use ($department, $body, $check, $seen, $by) {
            $department = Department::whereKey($department->id)->lockForUpdate()->firstOrFail();
            if ($check && ! $this->same($seen, $this->stamp($department))) {
                throw new EditConflict;
            }
            if ($department->handbook !== $body) {
                $before = $department->getRawOriginal('handbook_updated_at');
                // The condition catches a save between the read above and this one on databases without row locks.
                $saved = DB::table('departments')->where('id', $department->id)->where('handbook_updated_at', $before)
                    ->update(['handbook' => $body, 'handbook_updated_at' => now()->format('Y-m-d H:i:s.u'), 'handbook_updated_by' => $by->id]);
                if ($saved !== 1) {
                    throw new EditConflict;
                }
                AgentEvent::record('owner', 'handbook.updated', "{$department->name}: handboek aangepast",
                    ['department' => $department->key, 'user_id' => $by->id]);
            }

            return $this->read($department->refresh());
        });
    }

    /** Puts the text that comes with the app in an empty handbook. A handbook with text is never touched. */
    public function fillWhenEmpty(Department $department): void
    {
        $path = resource_path("handbooks/{$department->key}.md");
        if (trim((string) $department->handbook) === '' && is_file($path)) {
            DB::table('departments')->where('id', $department->id)->update([
                'handbook' => trim(str_replace("\r\n", "\n", (string) file_get_contents($path)))."\n",
                'handbook_updated_at' => now()->format('Y-m-d H:i:s.u'), 'handbook_updated_by' => null,
            ]);
        }
    }

    private function stamp(Department $department): ?string
    {
        return $department->handbook_updated_at?->toJSON();
    }

    private function same(?string $a, ?string $b): bool
    {
        return $a === null || $b === null ? $a === $b : Carbon::parse($a)->equalTo(Carbon::parse($b));
    }
}
