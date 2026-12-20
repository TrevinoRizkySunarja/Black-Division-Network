<?php

namespace App\Services\Exports;

use Illuminate\Support\Facades\File;
use OpenSpout\Writer\XLSX\Options;
use OpenSpout\Writer\XLSX\Writer;

/**
 * OpenSpout needs a writable temp folder. The system default is not reliable (under `php artisan serve`
 * on Windows it resolves to C:\WINDOWS), so exports always use a folder inside storage/.
 */
final class XlsxWriterFactory
{
    public static function make(): Writer
    {
        $folder = storage_path('app/export-tmp');
        File::ensureDirectoryExists($folder);

        return new Writer(new Options(tempFolder: $folder));
    }
}
