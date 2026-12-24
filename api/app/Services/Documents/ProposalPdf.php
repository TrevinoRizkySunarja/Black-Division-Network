<?php

namespace App\Services\Documents;

use App\Models\DocumentVersion;
use Dompdf\Dompdf;
use Dompdf\Options;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use LogicException;

/**
 * The PDF of a proposal: made once, when the version is fixed, and served byte for byte afterwards.
 *
 * dompdf only gets our own escaped template. It may not fetch anything remote, run PHP or JavaScript, or read
 * files outside its font folder.
 */
class ProposalPdf
{
    public function options(): Options
    {
        $work = storage_path('app/pdf');
        File::ensureDirectoryExists($work);

        $options = new Options;
        $options->setIsRemoteEnabled(false);
        $options->setIsPhpEnabled(false);
        $options->setIsJavascriptEnabled(false);
        $options->setChroot([$work]);
        $options->setFontCache($work);
        $options->setTempDir($work);
        $options->setIsFontSubsettingEnabled(true);
        $options->setDefaultFont('DejaVu Sans');

        return $options;
    }

    public function html(array $content): string
    {
        return view('pdf.proposal', ['c' => $content])->render();
    }

    /** @return array{pdf_path: string, pdf_sha256: string} */
    public function store(DocumentVersion $version, string $uuid): array
    {
        $dompdf = new Dompdf($this->options());
        $dompdf->setPaper('A4');
        $dompdf->loadHtml($this->html($version->content), 'UTF-8');
        $dompdf->render();
        $font = $dompdf->getFontMetrics()->getFont('DejaVu Sans');
        $dompdf->getCanvas()->page_text(57, 800, 'Voorstel '.substr($uuid, 0, 8).", versie {$version->number}, pagina {PAGE_NUM} van {PAGE_COUNT}", $font, 7.5, [0.35, 0.37, 0.35]);
        $bytes = (string) $dompdf->output();

        $path = "documents/{$uuid}/v{$version->number}.pdf";
        if (! Storage::disk('local')->put($path, $bytes)) {
            throw new LogicException('The PDF could not be stored.');
        }

        return ['pdf_path' => $path, 'pdf_sha256' => hash('sha256', $bytes)];
    }

    /** The stored bytes, or null when this version was never sent. Never re-rendered. */
    public function read(DocumentVersion $version): ?string
    {
        if ($version->pdf_path === null) {
            return null;
        }
        $bytes = Storage::disk('local')->get($version->pdf_path);
        if ($bytes === null || ! hash_equals($version->pdf_sha256, hash('sha256', $bytes))) {
            throw new LogicException("The PDF of document version {$version->id} is missing or was changed.");
        }

        return $bytes;
    }
}
