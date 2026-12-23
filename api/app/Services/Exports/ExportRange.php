<?php

namespace App\Services\Exports;

use DateTimeImmutable;
use DateTimeInterface;
use Illuminate\Support\Carbon;
use OpenSpout\Common\Entity\Cell;
use OpenSpout\Common\Entity\Cell\DateTimeCell;
use OpenSpout\Common\Entity\Style\Style;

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

    /**
     * A real Excel date-time cell (sortable and filterable in Excel), in local time because Excel has no
     * time zones, shown as 31-12-2026 23:59. An empty cell when there is no date.
     */
    public function dateTimeCell(?DateTimeInterface $utc): Cell
    {
        if ($utc === null) {
            return Cell::fromValue(null);
        }

        return new DateTimeCell(Carbon::instance($utc)->setTimezone($this->tz)->toDateTimeImmutable(), new Style(format: 'dd-mm-yyyy hh:mm'));
    }

    /** A real Excel date cell for a local day (Y-m-d), shown as 31-12-2026. */
    public function dayCell(string $date): Cell
    {
        return new DateTimeCell(new DateTimeImmutable($date), new Style(format: 'dd-mm-yyyy'));
    }
}
