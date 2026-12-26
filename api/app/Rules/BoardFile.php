<?php

namespace App\Rules;

use Closure;
use finfo;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Http\UploadedFile;

/**
 * A file for a board: at most 8 MB, and the content has to be what the name says. The type the browser sends along is
 * ignored. An Office file is a zip; it is never unpacked, only its table of contents (plain bytes) is looked at.
 */
class BoardFile implements ValidationRule
{
    public const MAX_BYTES = 8 * 1024 * 1024;

    public const NAME_MAX = 200;

    /** extension => the type we store and send, whatever the uploader claims */
    public const TYPES = [
        'pdf' => 'application/pdf',
        'png' => 'image/png',
        'jpg' => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'webp' => 'image/webp',
        'txt' => 'text/plain',
        'md' => 'text/markdown',
        'csv' => 'text/csv',
        'xlsx' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ];

    /** A part that every file of this kind has. */
    private const OFFICE_PART = ['xlsx' => 'xl/workbook.xml', 'docx' => 'word/document.xml'];

    /** Text that a browser or a computer would run. */
    private const ACTIVE_TEXT = ['text/html', 'text/xml', 'text/x-php', 'text/x-shellscript', 'text/x-msdos-batch', 'text/javascript'];

    public static function type(UploadedFile $file): ?string
    {
        return self::TYPES[self::extension($file)] ?? null;
    }

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! $value instanceof UploadedFile || ! $value->isValid()) {
            $fail('Stuur een bestand mee.');

            return;
        }
        if ($value->getSize() > self::MAX_BYTES) {
            $fail('Een bestand mag hooguit 8 MB zijn.');

            return;
        }
        if ($value->getSize() === 0) {
            $fail('Dit bestand is leeg.');

            return;
        }
        $name = $value->getClientOriginalName();
        $nameProblem = null;
        (new PlainText)->validate($attribute, $name, function () use (&$nameProblem) {
            $nameProblem = 'De bestandsnaam bevat tekens die niet mogen.';
        });
        if ($nameProblem !== null || mb_strlen($name) > self::NAME_MAX) {
            $fail($nameProblem ?? 'De bestandsnaam is te lang (hooguit '.self::NAME_MAX.' tekens).');

            return;
        }
        if (self::type($value) === null) {
            $fail('Dit soort bestand kan niet. Wel: pdf, png, jpg, webp, txt, md, csv, xlsx en docx.');

            return;
        }
        $bytes = (string) file_get_contents($value->getRealPath());
        if (! $this->contentFits(self::extension($value), (string) (new finfo(FILEINFO_MIME_TYPE))->buffer($bytes), $bytes)) {
            $fail('De inhoud van dit bestand past niet bij de naam.');
        }
    }

    private static function extension(UploadedFile $file): string
    {
        return strtolower(pathinfo($file->getClientOriginalName(), PATHINFO_EXTENSION));
    }

    /** @param  string  $detected  what PHP's fileinfo reads from the content */
    private function contentFits(string $extension, string $detected, string $bytes): bool
    {
        return match ($extension) {
            'pdf' => $detected === 'application/pdf' && str_starts_with($bytes, '%PDF-'),
            'png', 'jpg', 'jpeg', 'webp' => $detected === self::TYPES[$extension],
            'xlsx', 'docx' => str_starts_with($bytes, "PK\x03\x04")
                && str_contains($bytes, '[Content_Types].xml')
                && str_contains($bytes, self::OFFICE_PART[$extension])
                && ! str_contains($bytes, 'vbaProject.bin'), // macros belong in docm and xlsm, which are not allowed
            default => ! in_array($detected, self::ACTIVE_TEXT, true)
                && ! str_starts_with($bytes, '#!')
                && preg_match('/[\x00-\x08\x0B\x0E-\x1F\x7F]/', $bytes) === 0,
        };
    }
}
