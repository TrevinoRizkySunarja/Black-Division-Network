<?php

namespace App\Http\Requests;

use App\Services\Exports\ExportRange;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/** GET /api/exports/{type}?from=YYYY-MM-DD&to=YYYY-MM-DD (Europe/Amsterdam, inclusive, default last 30 days with today). */
class ExportRequest extends FormRequest
{
    public const TYPES = ['conversations', 'forms', 'actions', 'kpis'];

    private const MAX_DAYS = 366;

    public function validationData(): array
    {
        // The route's {type} wins: a ?type= query parameter must never validate a different type than the one exported.
        return ['type' => $this->route('type')] + $this->query();
    }

    public function rules(): array
    {
        return [
            'type' => ['required', Rule::in(self::TYPES)],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator) {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }
            $range = $this->range();
            if ($range->from > $range->to) {
                $validator->errors()->add('from', 'De startdatum mag niet na de einddatum liggen.');
            } elseif ($range->days() > self::MAX_DAYS) {
                $validator->errors()->add('to', 'Het bereik mag maximaal '.self::MAX_DAYS.' dagen zijn.');
            }
        }];
    }

    public function type(): string
    {
        return (string) $this->route('type');
    }

    public function range(): ExportRange
    {
        $tz = (string) config('blackdivision.timezone', 'Europe/Amsterdam');
        $today = Carbon::now($tz)->startOfDay();
        $to = $this->query('to') ?: $today->toDateString();
        // 30 days including `to` itself, the same as the portal's "30 dagen" preset.
        $from = $this->query('from') ?: Carbon::parse($to, $tz)->subDays(29)->toDateString();

        return new ExportRange($from, $to, $tz);
    }
}
