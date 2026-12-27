<?php

namespace App\Services\Trading;

use App\Models\User;
use Illuminate\Support\Facades\DB;

/** The learning material (api/resources/trading, one JSON file per subject) and who finished which assignment. */
class Library
{
    /** The only names there are; a name never becomes a path before it is found here. */
    public const NAMES = ['basics', 'candles', 'strategies', 'prices', 'rugpulls', 'brokers', 'courses', 'videos', 'ai', 'services', 'assignments'];

    /** The file as it is, or null. */
    public function read(string $name): ?string
    {
        $path = config('blackdivision.trading_library')."/{$name}.json";

        return in_array($name, self::NAMES, true) && is_file($path) ? (string) file_get_contents($path) : null;
    }

    public function hasAssignment(string $key): bool
    {
        $items = json_decode((string) $this->read('assignments'), true)['items'] ?? [];

        return in_array($key, array_column($items, 'key'), true);
    }

    /** @return list<string> */
    public function done(User $user): array
    {
        return DB::table('trading_assignments')->where('user_id', $user->id)->orderBy('id')->pluck('key')->all();
    }

    public function mark(User $user, string $key, bool $done): void
    {
        $done
            ? DB::table('trading_assignments')->insertOrIgnore(['user_id' => $user->id, 'key' => $key, 'done_at' => now()])
            : DB::table('trading_assignments')->where(['user_id' => $user->id, 'key' => $key])->delete();
    }
}
