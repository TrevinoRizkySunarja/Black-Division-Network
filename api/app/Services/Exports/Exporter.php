<?php

namespace App\Services\Exports;

use OpenSpout\Common\Entity\Cell;

interface Exporter
{
    /** @return list<string> Dutch column headers */
    public function headers(): array;

    /** @return iterable<list<int|string|Cell>> rows; text cells already passed through CellSanitizer, dates as ExportRange cells */
    public function rows(ExportRange $range): iterable;
}
