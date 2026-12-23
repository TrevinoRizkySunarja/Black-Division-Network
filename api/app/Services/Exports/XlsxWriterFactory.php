<?php

namespace App\Services\Exports;

use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use OpenSpout\Writer\XLSX\Options;
use OpenSpout\Writer\XLSX\Writer;

/**
 * OpenSpout needs a writable temp folder. The system default is not reliable (under `php artisan serve`
 * on Windows it resolves to C:\WINDOWS), so exports always use a folder inside storage/.
 *
 * Each export gets its own folder, so the caller can delete it whatever happens to the request
 * (a failed query, a closed browser tab). The sheet XML in there holds names, emails and messages.
 */
final class XlsxWriterFactory
{
    public const ROOT = 'app/export-tmp';

    public static function tempFolder(): string
    {
        $folder = storage_path(self::ROOT.'/'.Str::uuid());
        File::ensureDirectoryExists($folder);

        return $folder;
    }

    public static function make(string $tempFolder): Writer
    {
        return new Writer(new Options(tempFolder: $tempFolder));
    }
}
