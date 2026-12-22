<?php

namespace App\Http\Requests;

use App\Models\Agent;
use Illuminate\Foundation\Http\FormRequest;

/** PATCH /api/agents/{key}: only `enabled` and `workflow` can change. Locked agents cannot be switched off. */
class AgentUpdateRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'enabled' => ['required_without:workflow', 'boolean', function (string $attribute, mixed $value, \Closure $fail) {
                $agent = $this->route('agent');
                if ($agent instanceof Agent && $agent->locked && ! (bool) $value) {
                    $fail("Deze agent is vergrendeld ({$agent->lockedReason()}) en kan niet uit.");
                }
            }],
            'workflow' => ['required_without:enabled', 'string', 'max:'.Agent::WORKFLOW_MAX],
        ];
    }
}
