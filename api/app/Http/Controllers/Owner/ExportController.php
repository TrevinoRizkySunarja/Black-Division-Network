<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Http\Requests\ExportRequest;
use App\Models\AgentEvent;
use App\Services\Exports\ActionsExport;
use App\Services\Exports\ConversationsExport;
use App\Services\Exports\Exporter;
use App\Services\Exports\ExportRange;
use App\Services\Exports\FormsExport;
use App\Services\Exports\KpisExport;
use App\Services\Exports\XlsxWriterFactory;
use Illuminate\Support\Facades\File;
use OpenSpout\Common\Entity\Cell;
use OpenSpout\Common\Entity\Row;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

/** Excel exports (ability export-data). Rows are streamed, so memory stays flat for big ranges. */
class ExportController extends Controller
{
    private const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

    public function __invoke(ExportRequest $request): StreamedResponse
    {
        $type = $request->type();
        $range = $request->range();
        $exporter = $this->exporter($type);
        $userId = $request->user()->id;
        $filename = "black-division-{$type}-{$range->from}-{$range->to}.xlsx";

        return response()->stream(function () use ($exporter, $range, $type, $userId) {
            // A closed tab must not stop the script halfway: the temp folder and the audit event still need to happen.
            ignore_user_abort(true);
            $tmp = XlsxWriterFactory::tempFolder();
            try {
                $rows = $this->write($exporter, $range, $tmp);
            } finally {
                // OpenSpout only removes its files after a successful close(); this also covers a failed query.
                File::deleteDirectory($tmp);
            }

            // Ids and counts only: no names, emails or message text.
            AgentEvent::record('owner', 'export.created', "Export {$type}: {$rows} rows by user #{$userId}",
                ['type' => $type, 'rows' => $rows, 'user_id' => $userId]);
        }, 200, ['Content-Type' => self::MIME, 'Content-Disposition' => "attachment; filename=\"{$filename}\""]);
    }

    /** Writes the sheet and returns the number of data rows. */
    private function write(Exporter $exporter, ExportRange $range, string $tmp): int
    {
        $writer = XlsxWriterFactory::make($tmp);
        $writer->openToFile('php://output');
        try {
            $writer->addRow($this->row($exporter->headers()));
            $rows = 0;
            foreach ($exporter->rows($range) as $values) {
                $writer->addRow($this->row($values));
                $rows++;
            }
            $writer->close();

            return $rows;
        } catch (Throwable $e) {
            // Drop the writer so its open file handles are released before the folder is deleted (Windows locks open files).
            unset($writer);
            gc_collect_cycles();
            throw $e;
        }
    }

    /**
     * Text never becomes a formula, not even a value that somehow skipped CellSanitizer
     * (second line of defence against formula injection).
     *
     * @param  list<int|string|Cell|null>  $values
     */
    private function row(array $values): Row
    {
        return new Row(array_map(fn ($value) => $value instanceof Cell ? $value : Cell::fromValue($value, detectFormulas: false), $values));
    }

    private function exporter(string $type): Exporter
    {
        // Resolved through the container so a test can swap in a failing exporter.
        return app(match ($type) {
            'conversations' => ConversationsExport::class,
            'forms' => FormsExport::class,
            'actions' => ActionsExport::class,
            'kpis' => KpisExport::class,
        });
    }
}
