<?php

namespace App\Services\Reports\Sections;

use Carbon\CarbonImmutable;

/** A fixed section of the morning report, built by Laravel and appended after the Commander text. */
interface ReportSection
{
    /** Names several departments, so only for who may look into all of them. */
    public const EVERY_DEPARTMENT = '*';

    public function title(): string;

    /** Whose section this is: a department key, EVERY_DEPARTMENT, or null when it holds nothing about a department. */
    public function about(): ?string;

    /** @return list<string> markdown lines; an empty list leaves the section out */
    public function lines(CarbonImmutable $from, CarbonImmutable $to): array;
}
