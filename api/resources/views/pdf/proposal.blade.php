@php
    use App\Services\Documents\Money;
    $date = \Carbon\CarbonImmutable::parse($c['valid_until'])->locale('nl')->isoFormat('D MMMM YYYY');
@endphp
<!doctype html>
<html lang="nl">
<head>
<meta charset="utf-8">
<title>Voorstel voor {{ $c['client']['company'] }}</title>
<style>
    @page { margin: 22mm 20mm 24mm; }
    body { font-family: "DejaVu Sans", sans-serif; font-size: 10pt; line-height: 1.5; color: #17191a; margin: 0; }
    .supplier { font-size: 11pt; font-weight: bold; border-bottom: 1.5pt solid #17191a; padding-bottom: 4mm; margin-bottom: 14mm; }
    h1 { font-size: 21pt; line-height: 1.2; margin: 0 0 3mm; }
    h2 { font-size: 11pt; margin: 9mm 0 2mm; }
    .muted { color: #5a5f58; }
    .intro { margin: 7mm 0; white-space: pre-line; }
    table { width: 100%; border-collapse: collapse; }
    th { text-align: left; font-size: 8.5pt; color: #5a5f58; font-weight: normal; padding: 0 0 2mm; }
    td { padding: 2.5mm 0; border-top: 0.5pt solid #c9ccc4; vertical-align: top; }
    .right { text-align: right; white-space: nowrap; }
    .totals { page-break-inside: avoid; margin-top: 8mm; }
    .totals td { border-top: 0.5pt solid #c9ccc4; }
    .totals .gross td { font-weight: bold; border-top: 1pt solid #17191a; }
</style>
</head>
<body>
    <div class="supplier">{{ $c['supplier'] }}</div>
    <h1>Voorstel voor {{ $c['client']['company'] }}</h1>
    <div class="muted">Ter attentie van {{ $c['client']['contact_name'] }}<br>Geldig tot en met {{ $date }}</div>
    @if ($c['intro'])<div class="intro">{{ $c['intro'] }}</div>@endif

    <h2>Wat je krijgt</h2>
    <table>
        <thead><tr><th>Onderdeel</th><th class="right">Aantal</th><th class="right">Prijs</th><th class="right">Totaal excl. btw</th></tr></thead>
        <tbody>
        @foreach ($c['lines'] as $line)
            <tr>
                <td>{{ $line['name'] }}</td>
                <td class="right">{{ $line['quantity'] }}</td>
                <td class="right">{{ Money::euro($line['cents']) }}</td>
                <td class="right">{{ Money::euro($line['cents'] * $line['quantity']) }}{{ $line['unit'] === 'month' ? ' per maand' : '' }}</td>
            </tr>
        @endforeach
        </tbody>
    </table>

    @foreach (['once' => 'Eenmalig', 'month' => 'Per maand'] as $unit => $label)
        @if (collect($c['lines'])->contains('unit', $unit))
            <table class="totals">
                <tr><td>{{ $label }}, excl. btw</td><td class="right">{{ Money::euro($c['totals'][$unit]['net']) }}</td></tr>
                <tr><td>Btw</td><td class="right">{{ Money::euro($c['totals'][$unit]['vat']) }}</td></tr>
                <tr class="gross"><td>{{ $label }}, incl. btw</td><td class="right">{{ Money::euro($c['totals'][$unit]['gross']) }}</td></tr>
            </table>
        @endif
    @endforeach
</body>
</html>
