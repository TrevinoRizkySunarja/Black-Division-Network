<?php

namespace App\Http\Requests;

use App\Rules\PlainText;
use Illuminate\Foundation\Http\FormRequest;

/**
 * PUT /api/departments/{key}/page. Exactly the parts of a Text and nothing else: a status, a price or the trading
 * disclaimer is refused, not ignored, so nobody can think it was saved.
 */
class SiteTextRequest extends FormRequest
{
    public function rules(): array
    {
        $line = fn (int $max) => ['required', 'string', "max:{$max}", new PlainText(noHtml: true)];

        return [
            'text' => ['required', 'array:line,facts,intro,get,steps,need'],
            'text.line' => $line(160),
            'text.facts' => ['required', 'list', 'size:3'],
            'text.facts.*' => $line(120),
            'text.intro' => $line(800),
            'text.get' => ['required', 'list', 'between:3,8'],
            'text.get.*' => $line(200),
            'text.steps' => ['required', 'list', 'size:3'],
            'text.steps.*' => ['required', 'array:title,text'],
            'text.steps.*.title' => $line(120),
            'text.steps.*.text' => $line(1000),
            'text.need' => ['required', 'list', 'between:1,8'],
            'text.need.*' => $line(200),
        ];
    }

    /** In a fixed order, only the known parts. */
    public function text(): array
    {
        $text = $this->validated('text');

        return [
            'line' => $text['line'],
            'facts' => $text['facts'],
            'intro' => $text['intro'],
            'get' => $text['get'],
            'steps' => array_map(fn (array $step) => ['title' => $step['title'], 'text' => $step['text']], $text['steps']),
            'need' => $text['need'],
        ];
    }
}
