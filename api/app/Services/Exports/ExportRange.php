<?php

namespace App\Services\Exports;

use Illuminate\Support\Carbon;

/** An inclusive range of local (Europe/Amsterdam) days, with its UTC bounds [since, until). */
class ExportRange
{
    public function __construct(
        public readonly string $from,
        public readonly string $to,
        public readonly string $tz,
    ) {}

    public function firstDay(): Carbon
    {
        return Carbon::parse($this->from, $this->tz)->startOfDay();
    }

    public function since(): Carbon
    {
        return $this->firstDay()->utc();
    }

    /** Start of the day after `to`, exclusive upper bound. */
    public function until(): Carbon
    {
        return Carbon::parse($this->to, $this->tz)->startOfDay()->addDay()->utc();
    }

    public function days(): int
    {
        return (int) $this->firstDay()->diffInDays(Carbon::parse($this->to, $this->tz)->startOfDay()) + 1;
    }

    public function format(?\DateTimeInterface $utc): string
    {
        return $utc === null ? '' : Carbon::instance($utc)->setTimezone($this->tz)->format('d-m-Y H:i');
    }
}
