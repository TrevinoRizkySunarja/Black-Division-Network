<?php

namespace App\Services\Stats;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Day bucketing shared by the hub board and the kpis export: count rows per UTC hour in SQL,
 * then map the hours to local (Amsterdam) days. The offset of Europe/Amsterdam is a whole hour.
 */
class DayBuckets
{
    /** @return array<string, array<string, mixed>> one zeroed row per local day, oldest first */
    public static function emptyDays(Carbon $firstDayLocal, int $count, array $fields): array
    {
        $days = [];
        for ($i = 0; $i < $count; $i++) {
            $date = $firstDayLocal->copy()->addDays($i)->toDateString();
            $days[$date] = ['date' => $date] + array_fill_keys($fields, 0);
        }

        return $days;
    }

    /** Adds the per-day counts of $query (rows with $column >= $since and, if given, < $until) to $days[date][$field]. */
    public static function fill(array &$days, Builder $query, string $field, string $tz, Carbon $since, ?Carbon $until = null, string $column = 'created_at'): void
    {
        $hour = self::utcHour($column);
        $rows = $query->where($column, '>=', $since)
            ->when($until, fn (Builder $q) => $q->where($column, '<', $until))
            ->selectRaw("{$hour} as hour, count(*) as total")
            ->groupByRaw($hour)
            ->toBase()->get();

        foreach ($rows as $row) {
            $date = Carbon::parse($row->hour.':00:00', 'UTC')->setTimezone($tz)->toDateString();
            if (isset($days[$date])) {
                $days[$date][$field] += (int) $row->total;
            }
        }
    }

    public static function utcHour(string $column): string
    {
        return DB::getDriverName() === 'sqlite'
            ? "strftime('%Y-%m-%d %H', {$column})"
            : "DATE_FORMAT({$column}, '%Y-%m-%d %H')";
    }
}
