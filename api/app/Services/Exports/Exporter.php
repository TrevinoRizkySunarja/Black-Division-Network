<?php

namespace App\Services\Exports;

interface Exporter
{
    /** @return list<string> Dutch column headers */
    public function headers(): array;

    /** @return iterable<list<int|string>> rows; text cells already passed through CellSanitizer */
    public function rows(ExportRange $range): iterable;
}
