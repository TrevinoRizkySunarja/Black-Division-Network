<?php

namespace App\Services\Reports\Sections;

use Carbon\CarbonImmutable;

/** A fixed section of the morning report, built by Laravel and appended after the Commander text. */
interface ReportSection
{
    public function title(): string;

    /** @return list<string> markdown lines; an empty list leaves the section out */
    public function lines(CarbonImmutable $from, CarbonImmutable $to): array;
}
