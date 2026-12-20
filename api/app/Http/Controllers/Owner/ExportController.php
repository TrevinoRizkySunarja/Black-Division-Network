<?php

namespace App\Http\Controllers\Owner;

use App\Http\Controllers\Controller;
use App\Http\Requests\ExportRequest;
use App\Models\AgentEvent;
use App\Services\Exports\ActionsExport;
use App\Services\Exports\ConversationsExport;
use App\Services\Exports\Exporter;
use App\Services\Exports\FormsExport;
use App\Services\Exports\KpisExport;
use OpenSpout\Common\Entity\Row;
use App\Services\Exports\XlsxWriterFactory;
use Symfony\Component\HttpFoundation\StreamedResponse;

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
            $writer = XlsxWriterFactory::make();
            $writer->openToFile('php://output');
            $writer->addRow(Row::fromValues($exporter->headers()));

            $rows = 0;
            foreach ($exporter->rows($range) as $values) {
                $writer->addRow(Row::fromValues($values));
                $rows++;
            }
            $writer->close();

            // Ids and counts only: no names, emails or message text.
            AgentEvent::record('owner', 'export.created', "Export {$type}: {$rows} rows by user #{$userId}",
                ['type' => $type, 'rows' => $rows, 'user_id' => $userId]);
        }, 200, ['Content-Type' => self::MIME, 'Content-Disposition' => "attachment; filename=\"{$filename}\""]);
    }

    private function exporter(string $type): Exporter
    {
        return match ($type) {
            'conversations' => new ConversationsExport,
            'forms' => new FormsExport,
            'actions' => new ActionsExport,
            'kpis' => new KpisExport,
        };
    }
}
